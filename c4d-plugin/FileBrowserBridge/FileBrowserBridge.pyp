"""
FileBrowserBridge.pyp — Lightweight Cinema 4D 2025 Bridge Plugin for FileBrowser.

Runs quietly inside your normal Cinema 4D 2025 session (works with custom studio launchers):
- Polls %APPDATA%/FileBrowser/bridge/requests/*.json on a 500ms timer (never touches your active scene).
- Supports:
  1. `ingest`: Loads a .c4d off-document, extracts embedded preview bitmap, extracts rich metadata
     (renderer, poly/object count, frame range, missing assets), runs native SaveProject into temp
     staging, deduplicates collected textures/HDRIs/IES into `<library>/_pool/<sha256_12>/<name>`,
     repaths both Standard shaders and Redshift Node Materials to `../../_pool/<sha256_12>/<name>`,
     verifies all asset paths (falling back to local `tex/` for any exotic un-repathable node),
     and writes the final `.c4d` + `thumb.png` + response JSON.
  2. `export_standalone`: Loads a library `.c4d` off-document and runs native SaveProject into a
     chosen destination directory to produce a 100% self-contained shareable project.
  3. Menu command `Extensions -> Send Active Scene to FileBrowser`: Sends the currently open
     Cinema 4D document straight into your FileBrowser library.
"""

import hashlib
import json
import os
import shutil
import tempfile
import time
import traceback
import uuid

import c4d

try:
    import maxon
except ImportError:
    maxon = None

# Unique local plugin IDs (safe private range)
PLUGIN_ID_BRIDGE = 1065481
PLUGIN_ID_SEND_ACTIVE = 1065482

REDSHIFT_RENDERER_ID = 1036219
PHYSICAL_RENDERER_ID = 1023342
STANDARD_RENDERER_ID = 0
OCTANE_RENDERER_ID = 1029525
ARNOLD_RENDERER_ID = 1029988

REDSHIFT_NODESPACE_STR = "com.redshift3d.redshift4c4d.class.nodespace"
STANDARD_NODESPACE_STR = "net.maxon.nodespace.standard"

MOGRAPH_TYPE_IDS = {
    1018544,  # Cloner
    1018545,  # Matrix
    1018791,  # Fracture
    1036557,  # Voronoi Fracture
    1018957,  # MoInstance
    1019268,  # MoText
    1018655,  # Tracer
    1019358,  # MoSpline
    1018881,  # Plain Effector
    1018643,  # Random Effector
    1018883,  # Shader Effector
    1018889,  # Step Effector
    1018885,  # Delay Effector
    1018891,  # Target Effector
    1018890,  # Time Effector
    1018888,  # Formula Effector
    1018886,  # Spline Effector
}

LIGHT_TYPE_IDS = {
    c4d.Olight,
    1036751,  # Redshift Light (RS Light / Dome / Area / IES / Sun)
    1036754,  # Redshift Sky / Sun
}


def get_bridge_root():
    appdata = os.environ.get("APPDATA") or os.path.expanduser("~")
    return os.path.join(appdata, "FileBrowser", "bridge")


def ensure_bridge_dirs():
    root = get_bridge_root()
    for sub in ("requests", "responses", "inbox"):
        os.makedirs(os.path.join(root, sub), exist_ok=True)
    return root


def atomic_write_json(path, data):
    tmp = f"{path}.{uuid.uuid4().hex[:8]}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)
    os.replace(tmp, path)


def sha256_file(filepath):
    h = hashlib.sha256()
    with open(filepath, "rb") as f:
        while True:
            chunk = f.read(1024 * 1024)
            if not chunk:
                break
            h.update(chunk)
    return h.hexdigest()


def iter_objects(obj):
    while obj:
        yield obj
        child = obj.GetDown()
        if child:
            for c in iter_objects(child):
                yield c
        obj = obj.GetNext()


def detect_renderer(doc):
    rd = doc.GetActiveRenderData()
    engine_id = STANDARD_RENDERER_ID
    if rd:
        try:
            engine_id = int(rd[c4d.RDATA_RENDERENGINE])
        except Exception:
            engine_id = STANDARD_RENDERER_ID

    if engine_id == REDSHIFT_RENDERER_ID:
        return "Redshift"
    if engine_id == PHYSICAL_RENDERER_ID:
        return "Physical"
    if engine_id == OCTANE_RENDERER_ID:
        return "Octane"
    if engine_id == ARNOLD_RENDERER_ID:
        return "Arnold"

    # Secondary check: Redshift node materials or Redshift VideoPost present
    if maxon is not None:
        rs_space = maxon.Id(REDSHIFT_NODESPACE_STR)
        mat = doc.GetFirstMaterial()
        while mat:
            try:
                nm = mat.GetNodeMaterialReference()
                if nm and nm.HasSpace(rs_space):
                    return "Redshift"
            except Exception:
                pass
            mat = mat.GetNext()

    if engine_id == STANDARD_RENDERER_ID:
        return "Standard"
    return f"Engine ({engine_id})"


def extract_scene_stats(doc):
    object_count = 0
    poly_count = 0
    light_count = 0
    camera_count = 0
    mograph_count = 0

    for obj in iter_objects(doc.GetFirstObject()):
        object_count += 1
        otype = obj.GetType()
        if otype in LIGHT_TYPE_IDS or "light" in obj.GetTypeName().lower():
            light_count += 1
        if otype == c4d.Ocamera or otype == 1057516:  # Standard or RS Camera
            camera_count += 1
        if otype in MOGRAPH_TYPE_IDS:
            mograph_count += 1
        if isinstance(obj, c4d.PolygonObject):
            poly_count += obj.GetPolygonCount()

    material_count = 0
    mat = doc.GetFirstMaterial()
    while mat:
        material_count += 1
        mat = mat.GetNext()

    fps = doc.GetFps() or 30
    min_frame = int(round(doc.GetMinTime().GetFrame(fps)))
    max_frame = int(round(doc.GetMaxTime().GetFrame(fps)))
    cur_frame = int(round(doc.GetTime().GetFrame(fps)))

    # Suggest an Asset Type based on scene composition
    suggested_type = "model"
    if mograph_count > 0:
        suggested_type = "mograph"
    elif light_count > 0 and poly_count < 2000:
        suggested_type = "light_setup"

    return {
        "renderer": detect_renderer(doc),
        "c4dVersion": str(c4d.GetC4DVersion()),
        "objectCount": object_count,
        "polygonCount": poly_count,
        "materialCount": material_count,
        "lightCount": light_count,
        "cameraCount": camera_count,
        "mographCount": mograph_count,
        "fps": fps,
        "minFrame": min_frame,
        "maxFrame": max_frame,
        "currentFrame": cur_frame,
        "suggestedAssetType": suggested_type,
    }


def save_embedded_preview(doc, dest_png_path):
    try:
        bmp = doc.GetDocPreviewBitmap()
        if bmp and bmp.GetBw() > 0 and bmp.GetBh() > 0:
            os.makedirs(os.path.dirname(dest_png_path), exist_ok=True)
            res = bmp.Save(dest_png_path, c4d.FILTER_PNG, c4d.BaseContainer(), c4d.SAVEBIT_NONE)
            if res == c4d.IMAGERESULT_OK and os.path.exists(dest_png_path):
                return True
    except Exception:
        pass
    return False


def _match_pool_path(raw_str, rel_map):
    """If raw_str references a collected filename in rel_map, return its new ../../_pool/... path."""
    if not raw_str or not isinstance(raw_str, str):
        return None
    normalized = raw_str.replace("\\", "/")
    if "/_pool/" in normalized or normalized.startswith("../../_pool/"):
        return None
    # Extract basename (also handles file:/// URLs)
    clean = normalized
    if clean.startswith("file:///"):
        clean = clean[8:]
    base = os.path.basename(clean).lower()
    if base in rel_map:
        return rel_map[base]
    return None


def _read_port_value(port):
    for getter_name in ("GetPortValue", "GetDefaultValue"):
        getter = getattr(port, getter_name, None)
        if getter is None:
            continue
        try:
            val = getter()
            if val is not None:
                return val
        except Exception:
            pass
    return None


def _write_port_value(port, old_val, new_rel):
    candidates = [maxon.Url(new_rel), new_rel] if isinstance(old_val, maxon.Url) else [new_rel, maxon.Url(new_rel)]
    for setter_name in ("SetPortValue", "SetDefaultValue"):
        setter = getattr(port, setter_name, None)
        if setter is None:
            continue
        for val in candidates:
            try:
                setter(val)
                return True
            except Exception:
                pass
    return False


def _repath_maxon_graph(graph, rel_map):
    """Traverse a Maxon Node Graph (Redshift or Standard) and repath any matching texture/asset ports."""
    if maxon is None or graph is None:
        return 0
    changed = 0

    def walk_ports(port_list):
        nonlocal changed
        children = []
        try:
            port_list.GetChildren(children)
        except Exception:
            return
        for port in children:
            # Recurse into nested port bundles (e.g. tex0 -> path)
            walk_ports(port)
            val = _read_port_value(port)
            if val is None:
                continue

            if isinstance(val, (maxon.Url, str)):
                new_rel = _match_pool_path(str(val), rel_map)
                if new_rel and _write_port_value(port, val, new_rel):
                    changed += 1

    try:
        with graph.BeginTransaction() as tx:
            root = graph.GetRoot()
            nodes = []
            try:
                root.GetChildren(nodes, maxon.NODE_KIND.NODE)
            except Exception:
                root.GetChildren(nodes)

            stack = list(nodes)
            while stack:
                node = stack.pop()
                try:
                    inputs = node.GetInputs()
                    if inputs:
                        walk_ports(inputs)
                except Exception:
                    pass
                # Also recurse into group nodes
                sub_nodes = []
                try:
                    node.GetChildren(sub_nodes, maxon.NODE_KIND.NODE)
                except Exception:
                    pass
                if sub_nodes:
                    stack.extend(sub_nodes)

            if changed > 0:
                tx.Commit()
    except Exception:
        pass
    return changed


def _try_set_owner_param(owner, param_id, new_rel):
    """Try setting a direct string/Url param OR a Redshift composed RSFileName sub-channel."""
    rs_file_path_id = getattr(c4d, "REDSHIFT_FILE_PATH", 1000)

    # Attempt 1: direct param_id via GetParameter / SetParameter
    try:
        cur_val = owner.GetParameter(param_id, c4d.DESCFLAGS_GET_NONE)
        if isinstance(cur_val, str):
            if owner.SetParameter(param_id, new_rel, c4d.DESCFLAGS_SET_NONE):
                return True
    except Exception:
        pass

    # Attempt 2: Redshift composed RSFileName parameter: owner[param_id, c4d.REDSHIFT_FILE_PATH]
    try:
        if isinstance(param_id, c4d.DescID) and param_id.GetDepth() >= 1:
            top_id = param_id[0].id
            composed = c4d.DescID(
                c4d.DescLevel(top_id, 0, 0),
                c4d.DescLevel(rs_file_path_id, c4d.DTYPE_STRING, 0),
            )
            cur_sub = owner.GetParameter(composed, c4d.DESCFLAGS_GET_NONE)
            if isinstance(cur_sub, str):
                if owner.SetParameter(composed, new_rel, c4d.DESCFLAGS_SET_NONE):
                    return True
            # Tuple indexing fallback
            try:
                sub_val = owner[top_id, rs_file_path_id]
                if isinstance(sub_val, str):
                    owner[top_id, rs_file_path_id] = new_rel
                    return True
            except Exception:
                pass
    except Exception:
        pass

    return False


def _repath_owner_via_description(owner, rel_map):
    """Fallback scan of a C4DAtom's Description to repath Redshift RSFileName and Filename slots."""
    changed = 0
    rs_file_path_id = getattr(c4d, "REDSHIFT_FILE_PATH", 1000)
    try:
        desc = owner.GetDescription(c4d.DESCFLAGS_DESC_NONE)
    except Exception:
        return 0
    if desc is None:
        return 0

    for _bc, pid, _groupid in desc:
        if pid is None or pid.GetDepth() == 0:
            continue

        # Check direct Filename / String parameter
        try:
            val = owner.GetParameter(pid, c4d.DESCFLAGS_GET_NONE)
            if isinstance(val, str):
                new_rel = _match_pool_path(val, rel_map)
                if new_rel:
                    if owner.SetParameter(pid, new_rel, c4d.DESCFLAGS_SET_NONE):
                        changed += 1
                        continue
        except Exception:
            pass

        # Check Redshift RSFileName composed parameter (pid[0].id, REDSHIFT_FILE_PATH)
        try:
            top_id = pid[0].id
            sub_val = owner[top_id, rs_file_path_id]
            if isinstance(sub_val, str):
                new_rel = _match_pool_path(sub_val, rel_map)
                if new_rel:
                    owner[top_id, rs_file_path_id] = new_rel
                    changed += 1
        except Exception:
            pass

    return changed


def repath_document_to_pool(doc, rel_map):
    """Repath both classic C4D elements (Standard shaders, Redshift lights/proxies/volumes) and Redshift/Standard node graphs."""
    repathed_count = 0

    # 1. Classic & C4DAtom elements discovered by GetAllAssetsNew
    assets = []
    try:
        c4d.documents.GetAllAssetsNew(doc, False, "", c4d.ASSETDATA_FLAG_NONE, assets)
    except Exception:
        assets = []

    visited_owners = set()
    for a in assets:
        owner = a.get("owner")
        param_id = a.get("paramId")
        assetname = a.get("assetname") or ""
        filename = a.get("filename") or ""
        new_rel = _match_pool_path(assetname, rel_map) or _match_pool_path(filename, rel_map)
        if not new_rel or owner is None:
            continue

        did_repath = False
        if param_id is not None:
            did_repath = _try_set_owner_param(owner, param_id, new_rel)
            if did_repath:
                repathed_count += 1

        # If paramId was missing or didn't match (common for Redshift Dome/Area/IES Lights & Proxies),
        # scan this owner's Description once to repath its RSFileName / Filename slots
        if not did_repath:
            oid = id(owner)
            if oid not in visited_owners:
                visited_owners.add(oid)
                repathed_count += _repath_owner_via_description(owner, rel_map)

    # 2. Maxon Node Materials (Redshift & Standard Node Spaces)
    if maxon is not None:
        spaces = [maxon.Id(REDSHIFT_NODESPACE_STR), maxon.Id(STANDARD_NODESPACE_STR)]
        mat = doc.GetFirstMaterial()
        while mat:
            try:
                nm = mat.GetNodeMaterialReference()
                if nm:
                    for sp in spaces:
                        if nm.HasSpace(sp):
                            graph = nm.GetGraph(sp)
                            repathed_count += _repath_maxon_graph(graph, rel_map)
            except Exception:
                pass
            mat = mat.GetNext()

    print(f"[FileBrowserBridge] Repathed {repathed_count} asset reference(s) to _pool/")
    return repathed_count


def handle_ingest_job(req):
    src_path = req["sourcePath"]
    library_path = req["libraryPath"]
    item_id = req["itemId"]
    scene_filename = req.get("sceneFilename") or os.path.basename(src_path)
    if not scene_filename.lower().endswith(".c4d"):
        scene_filename += ".c4d"
    max_cache_mb = float(req.get("maxAssetSizeMB", 500))
    skip_large_caches = bool(req.get("skipLargeCaches", False))

    if not os.path.isfile(src_path):
        raise FileNotFoundError(f"Source .c4d file not found: {src_path}")

    item_dir = os.path.join(library_path, "items", item_id)
    pool_dir = os.path.join(library_path, "_pool")
    os.makedirs(item_dir, exist_ok=True)
    os.makedirs(pool_dir, exist_ok=True)

    # Load source document off-document (does not disturb active C4D document)
    load_flags = (
        c4d.SCENEFILTER_OBJECTS
        | c4d.SCENEFILTER_MATERIALS
        | getattr(c4d, "SCENEFILTER_MERGESCENE", 0)
    )
    doc = c4d.documents.LoadDocument(
        src_path,
        c4d.SCENEFILTER_OBJECTS | c4d.SCENEFILTER_MATERIALS,
    )
    if doc is None:
        raise RuntimeError(f"Cinema 4D could not load document: {src_path}")

    stats = extract_scene_stats(doc)

    # Extract embedded preview bitmap to thumb_c4d.png
    thumb_png_path = os.path.join(item_dir, "thumb_c4d.png")
    has_c4d_preview = save_embedded_preview(doc, thumb_png_path)

    # Stage with SaveProject in local TEMP directory so C4D resolves & collects every asset
    staging_dir = tempfile.mkdtemp(prefix=f"fb_stage_{item_id[:8]}_")
    pool_assets = []
    missing_assets = []
    skipped_large = []
    dedup_saved_bytes = 0
    total_asset_bytes = 0

    try:
        save_flags = (
            c4d.SAVEPROJECT_ASSETS
            | c4d.SAVEPROJECT_SCENEFILE
            | getattr(c4d, "SAVEPROJECT_DONTFAILONMISSINGASSETS", 0)
            | getattr(c4d, "SAVEPROJECT_USEDOCUMENTNAMEASFILENAME", 0)
        )
        sp_assets = []
        sp_missing = []
        ok = c4d.documents.SaveProject(doc, save_flags, staging_dir, sp_assets, sp_missing)
        if not ok:
            raise RuntimeError("c4d.documents.SaveProject failed during staging.")

        # Collect missing asset names reported by SaveProject
        for m in sp_missing:
            if isinstance(m, dict):
                name = m.get("assetname") or m.get("filename") or str(m)
            else:
                name = str(m)
            if name and name not in missing_assets:
                missing_assets.append(name)

        # Find the staged .c4d file
        staged_c4d = None
        for entry in os.listdir(staging_dir):
            if entry.lower().endswith(".c4d"):
                staged_c4d = os.path.join(staging_dir, entry)
                break
        if not staged_c4d:
            raise RuntimeError("SaveProject completed but no staged .c4d file was found.")

        # Deduplicate every collected file in staging/tex/ into <library>/_pool/<sha12>/<filename>
        staging_tex_dir = os.path.join(staging_dir, "tex")
        rel_map = {}  # lowercase filename -> "../../_pool/<sha12>/<filename>"
        staged_file_lookup = {}  # lowercase filename -> full staged path

        if os.path.isdir(staging_tex_dir):
            for root_dir, _dirs, files in os.walk(staging_tex_dir):
                for fname in files:
                    fpath = os.path.join(root_dir, fname)
                    fsize = os.path.getsize(fpath)
                    ext = os.path.splitext(fname)[1].lower()
                    if skip_large_caches and ext in (".vdb", ".abc", ".bgeo", ".sim") and fsize > max_cache_mb * 1024 * 1024:
                        skipped_large.append({"filename": fname, "sizeBytes": fsize})
                        continue

                    full_hash = sha256_file(fpath)
                    hash12 = full_hash[:12]
                    pool_bucket = os.path.join(pool_dir, hash12)
                    os.makedirs(pool_bucket, exist_ok=True)
                    pool_target = os.path.join(pool_bucket, fname)

                    total_asset_bytes += fsize
                    reused = os.path.exists(pool_target)
                    if reused:
                        dedup_saved_bytes += fsize
                    else:
                        shutil.copy2(fpath, pool_target)

                    rel_pool_path = f"../../_pool/{hash12}/{fname}"
                    rel_map[fname.lower()] = rel_pool_path
                    staged_file_lookup[fname.lower()] = fpath
                    pool_assets.append(
                        {
                            "hash": hash12,
                            "fullHash": full_hash,
                            "filename": fname,
                            "poolRelPath": f"{hash12}/{fname}",
                            "sizeBytes": fsize,
                            "reused": reused,
                        }
                    )

        # Reload staged document, repath all assets to ../../_pool/<hash12>/<filename>, and save into items/<id>/
        staged_doc = c4d.documents.LoadDocument(
            staged_c4d,
            c4d.SCENEFILTER_OBJECTS | c4d.SCENEFILTER_MATERIALS,
        )
        if staged_doc is None:
            raise RuntimeError("Could not reload staged .c4d for repathing.")

        repathed_count = 0
        if rel_map:
            repathed_count = repath_document_to_pool(staged_doc, rel_map)

        # Save final document into library items/<id>/<scene_filename>
        final_c4d_path = os.path.join(item_dir, scene_filename)
        save_ok = c4d.documents.SaveDocument(
            staged_doc,
            final_c4d_path,
            c4d.SAVEDOCUMENTFLAGS_DONTADDTORECENTLIST,
            c4d.FORMAT_C4DEXPORT,
        )
        if not save_ok:
            raise RuntimeError(f"Failed to save repathed C4D document to {final_c4d_path}")

        # Safety verification pass: inspect final_c4d_path assets; for any collected asset
        # that an exotic node refused to repath to _pool/, keep a local fallback copy in items/<id>/tex/
        fallback_local_assets = []
        verify_assets = []
        try:
            c4d.documents.GetAllAssetsNew(staged_doc, False, "", c4d.ASSETDATA_FLAG_NONE, verify_assets)
        except Exception:
            verify_assets = []

        local_tex_dir = os.path.join(item_dir, "tex")
        for a in verify_assets:
            aname = (a.get("assetname") or "").replace("\\", "/")
            if "/_pool/" in aname or aname.startswith("../../_pool/"):
                continue
            base = os.path.basename(aname).lower()
            if base in staged_file_lookup and os.path.isfile(staged_file_lookup[base]):
                os.makedirs(local_tex_dir, exist_ok=True)
                orig_name = os.path.basename(staged_file_lookup[base])
                shutil.copy2(staged_file_lookup[base], os.path.join(local_tex_dir, orig_name))
                if orig_name not in fallback_local_assets:
                    fallback_local_assets.append(orig_name)

        c4d_size_bytes = os.path.getsize(final_c4d_path) if os.path.exists(final_c4d_path) else 0

        return {
            "ok": True,
            "jobId": req["jobId"],
            "itemId": item_id,
            "sceneFilename": scene_filename,
            "c4dSizeBytes": c4d_size_bytes,
            "hasC4dPreview": has_c4d_preview,
            "thumbC4dPath": thumb_png_path if has_c4d_preview else None,
            "stats": stats,
            "poolAssets": pool_assets,
            "missingAssets": missing_assets,
            "skippedLargeAssets": skipped_large,
            "fallbackLocalAssets": fallback_local_assets,
            "repathedCount": repathed_count,
            "totalAssetBytes": total_asset_bytes,
            "dedupSavedBytes": dedup_saved_bytes,
        }
    finally:
        shutil.rmtree(staging_dir, ignore_errors=True)


def handle_export_standalone_job(req):
    src_c4d = req["sourceC4dPath"]
    dest_dir = req["destinationDir"]
    if not os.path.isfile(src_c4d):
        raise FileNotFoundError(f"Library .c4d not found: {src_c4d}")
    os.makedirs(dest_dir, exist_ok=True)

    doc = c4d.documents.LoadDocument(
        src_c4d,
        c4d.SCENEFILTER_OBJECTS | c4d.SCENEFILTER_MATERIALS,
    )
    if doc is None:
        raise RuntimeError(f"Could not open library document for export: {src_c4d}")

    save_flags = (
        c4d.SAVEPROJECT_ASSETS
        | c4d.SAVEPROJECT_SCENEFILE
        | getattr(c4d, "SAVEPROJECT_DONTFAILONMISSINGASSETS", 0)
        | getattr(c4d, "SAVEPROJECT_USEDOCUMENTNAMEASFILENAME", 0)
    )
    assets = []
    missing = []
    ok = c4d.documents.SaveProject(doc, save_flags, dest_dir, assets, missing)
    if not ok:
        raise RuntimeError("SaveProject export failed.")

    return {
        "ok": True,
        "jobId": req["jobId"],
        "destinationDir": dest_dir,
        "assetCount": len(assets),
        "missingCount": len(missing),
    }


class FileBrowserBridgeMessage(c4d.plugins.MessageData):
    def __init__(self):
        super().__init__()
        self._busy = False
        self._last_heartbeat = 0.0
        self._bridge_root = ensure_bridge_dirs()

    def GetTimer(self):
        return 500  # Poll every 500ms

    def _write_heartbeat(self):
        now = time.time()
        if now - self._last_heartbeat < 2.0:
            return
        self._last_heartbeat = now
        try:
            hb_path = os.path.join(self._bridge_root, "heartbeat.json")
            atomic_write_json(
                hb_path,
                {
                    "pid": os.getpid(),
                    "c4dVersion": str(c4d.GetC4DVersion()),
                    "timestamp": int(now * 1000),
                    "pluginVersion": "1.0.0",
                },
            )
        except Exception:
            pass

    def CoreMessage(self, msg_id, bc):
        if msg_id != c4d.MSG_TIMER:
            return True

        self._write_heartbeat()
        if self._busy:
            return True

        req_dir = os.path.join(self._bridge_root, "requests")
        resp_dir = os.path.join(self._bridge_root, "responses")
        try:
            files = sorted(
                f for f in os.listdir(req_dir) if f.endswith(".json") and not f.endswith(".tmp")
            )
        except Exception:
            return True

        if not files:
            return True

        req_file = os.path.join(req_dir, files[0])
        self._busy = True
        job_id = os.path.splitext(files[0])[0]
        try:
            with open(req_file, "r", encoding="utf-8") as f:
                req = json.load(f)
            job_id = req.get("jobId") or job_id
            action = req.get("action")

            if action == "ingest":
                result = handle_ingest_job(req)
            elif action == "export_standalone":
                result = handle_export_standalone_job(req)
            elif action == "ping":
                result = {"ok": True, "jobId": job_id, "c4dVersion": str(c4d.GetC4DVersion())}
            else:
                result = {"ok": False, "jobId": job_id, "error": f"Unknown action: {action}"}

            atomic_write_json(os.path.join(resp_dir, f"{job_id}.json"), result)
        except Exception as exc:
            err_payload = {
                "ok": False,
                "jobId": job_id,
                "error": str(exc),
                "traceback": traceback.format_exc(),
            }
            try:
                atomic_write_json(os.path.join(resp_dir, f"{job_id}.json"), err_payload)
            except Exception:
                pass
        finally:
            try:
                if os.path.exists(req_file):
                    os.remove(req_file)
            except Exception:
                pass
            self._busy = False

        return True


class SendActiveSceneCommand(c4d.plugins.CommandData):
    def Execute(self, doc):
        if doc is None:
            c4d.gui.MessageDialog("No active Cinema 4D document to send.")
            return True

        doc_path = doc.GetDocumentPath()
        doc_name = doc.GetDocumentName()
        if not doc_path or not doc_name:
            c4d.gui.MessageDialog(
                "Please save this Cinema 4D scene first before sending it to FileBrowser."
            )
            return True

        full_path = os.path.join(doc_path, doc_name)
        if not os.path.isfile(full_path):
            c4d.gui.MessageDialog(f"Saved scene file not found on disk:\n{full_path}")
            return True

        root = ensure_bridge_dirs()
        inbox_file = os.path.join(root, "inbox", f"send_{uuid.uuid4().hex[:10]}.json")
        atomic_write_json(
            inbox_file,
            {
                "sourcePath": full_path,
                "title": os.path.splitext(doc_name)[0],
                "timestamp": int(time.time() * 1000),
            },
        )
        c4d.StatusSetText(f"FileBrowser: Sent '{doc_name}' to library queue!")
        return True


if __name__ == "__main__":
    c4d.plugins.RegisterMessagePlugin(
        id=PLUGIN_ID_BRIDGE,
        str="FileBrowser Bridge",
        info=0,
        dat=FileBrowserBridgeMessage(),
    )
    c4d.plugins.RegisterCommandPlugin(
        id=PLUGIN_ID_SEND_ACTIVE,
        str="Send Active Scene to FileBrowser",
        info=0,
        icon=None,
        help="Send the currently open Cinema 4D scene to your FileBrowser asset library",
        dat=SendActiveSceneCommand(),
    )
    print("[FileBrowserBridge] Loaded Cinema 4D 2025 Bridge Plugin v1.0.0")
