import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, Check, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, Clipboard, CornerDownLeft, Download,
  ExternalLink, FileBox, Folder, FolderOpen, FolderPlus, Grid2x2, ImagePlus, Images, LayoutDashboard, Link2, List, Maximize2, PanelLeft, PanelRight,
  Moon, Palette as PaletteIcon, Pencil, Plus, RefreshCw, Search, Settings, SlidersHorizontal, Sparkles, Sun, Tag, Trash2, Upload, X,
} from 'lucide-react';
import {
  FOLDER_COLORS, type AppSettings, type AssetType, type BridgeStatus, type IngestJobStatus, type LibraryFolder,
  type LibraryItem, type LibrarySummary, type PoolStats, type QueryFilters, type TaxonomyData,
} from '../types';
import { formatBytes, formatNumber, formatRelativeDate } from '../utils/format';
import { BoardCanvas, BoardsIndex, demoBoard, newBoard, useBoards } from './Board';
import { DEFAULT_THUMBNAIL_OPTIONS, Img, Status, Switch, TYPES, Tile, collectionColor, countLabel, hsl, isReferenceImage, polys, sizeOf, typeOf, useTints, type ThumbnailOptions, type TileState } from './ui';
import { Inspector, Navigator, extraMatch, type Extra } from './Panels';
import { referenceImageGroups } from '../referenceImages';

/* ── Routing (kept in the query string so every state has an address) ── */

type View =
  | { name: 'library' } | { name: 'collections' } | { name: 'collection'; id: string }
  | { name: 'color' } | { name: 'boards' } | { name: 'board'; id?: string } | { name: 'attention' };
type Panel = 'search' | 'settings' | null;
type Demo = 'drop' | 'importing' | 'welcome' | 'select' | null;

function readUrl() {
  const q = new URLSearchParams(window.location.search);
  const v = q.get('view');
  const id = q.get('id') ?? undefined;
  const view: View =
    v === 'collections' ? { name: 'collections' }
      : v === 'collection' && id ? { name: 'collection', id }
        : v === 'color' ? { name: 'color' }
          : v === 'boards' ? { name: 'boards' }
            : v === 'board' ? { name: 'board', id }
              : v === 'attention' ? { name: 'attention' }
                : { name: 'library' };
  const panel = (['search', 'settings'] as const).find((p) => p === q.get('panel')) ?? null;
  const demo = import.meta.env.DEV ? ((['drop', 'importing', 'welcome', 'select'] as const).find((d) => d === q.get('demo')) ?? null) : null;
  return { view, open: q.get('open'), edit: q.get('edit') === '1', panel, layout: q.get('layout') === 'list' ? 'list' as const : null, demo, sel: q.get('sel') };
}

function writeUrl(view: View, open: string | null, edit: boolean, panel: Panel, sel: string | null) {
  const q = new URLSearchParams(window.location.search);
  if (sel && view.name === 'library') q.set('sel', sel); else q.delete('sel');
  if (panel) q.set('panel', panel); else q.delete('panel');
  if (view.name === 'library') q.delete('view'); else q.set('view', view.name);
  if ('id' in view && view.id) q.set('id', view.id); else q.delete('id');
  if (open) q.set('open', open); else q.delete('open');
  if (open && edit) q.set('edit', '1'); else q.delete('edit');
  const next = `${window.location.pathname}${q.toString() ? `?${q}` : ''}`;
  if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, '', next);
}

const EMPTY_SUMMARY: LibrarySummary = {
  totalItems: 0, missingAssetsCount: 0, noThumbnailCount: 0, pendingRepathCount: 0, byAssetType: {}, byFolder: {}, byTag: {}, byRenderer: {},
};
const EMPTY_BRIDGE: BridgeStatus = {
  connected: false, c4dVersion: null, pid: null, lastSeenMs: null, pluginInstalled: false, pluginInstalledPath: '', bridgeRoot: '',
};
const isElectron = /Electron/i.test(navigator.userAgent);
const isTyping = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
};
const basename = (p: string) => p.split(/[\\/]/).pop() ?? p;
const THUMBNAIL_SIZES = [
  ['Tiny', 110, 0],
  ['Extra small', 145, 130],
  ['Small', 180, 165],
  ['Medium', 230, 210],
  ['Large', 300, 280],
] as const;
const MEDIUM_THUMBNAIL_SIZE = THUMBNAIL_SIZES[3][1];
const thumbnailSizeIndex = (cardSize: number) =>
  THUMBNAIL_SIZES.filter(([, , minimum]) => cardSize >= minimum).length - 1;
const colsFor = (cardSize: number) => THUMBNAIL_SIZES.length + 2 - Math.max(0, thumbnailSizeIndex(cardSize));
const VIEW_OPTIONS_KEY = 'filebrowser.libraryViewOptions';
const DEFAULT_SORT = 'created_desc';

function readLibraryOptions(): { options: ThumbnailOptions; sort: NonNullable<QueryFilters['sortBy']>; reverse: boolean } {
  try {
    const saved = JSON.parse(localStorage.getItem(VIEW_OPTIONS_KEY) ?? '{}');
    return { options: { ...DEFAULT_THUMBNAIL_OPTIONS, ...saved.options }, sort: saved.sort ?? DEFAULT_SORT, reverse: saved.reverse === true };
  } catch {
    return { options: DEFAULT_THUMBNAIL_OPTIONS, sort: DEFAULT_SORT, reverse: false };
  }
}

/* ── App ─────────────────────────────────────────────────────── */

export function GalleryApp({ centeredZoom = false }: { centeredZoom?: boolean }) {
  const initial = useMemo(readUrl, []);
  const [view, setView] = useState<View>(initial.view);
  const [openId, setOpenId] = useState<string | null>(initial.open);
  const [editing, setEditing] = useState(initial.edit);
  const [panel, setPanel] = useState<Panel>(initial.panel);
  const [savedOptions] = useState(readLibraryOptions);
  const [libraryLayout, setLibraryLayout] = useState<LibraryLayout>(() => {
    const saved = localStorage.getItem('filebrowser.layout');
    return initial.layout ?? (saved === 'list' || saved === 'waterfall' ? saved : 'grid');
  });
  const layout = libraryLayout === 'list' ? 'list' : 'grid';
  const waterfall = libraryLayout === 'waterfall';
  const [thumbnailOptions, setThumbnailOptions] = useState(savedOptions.options);
  const [reverseSort, setReverseSort] = useState(savedOptions.reverse);
  const wheelGesture = useRef<{ time: number; tile: HTMLElement | null }>({ time: -Infinity, tile: null });
  const [demo] = useState<Demo>(initial.demo);

  const [settings, setSettings] = useState<AppSettings | null>(null);
  const libraryScroller = useRef<HTMLDivElement>(null);
  const zoomStart = useRef<Map<HTMLElement, DOMRect> | null>(null);
  const zoomAnchor = useRef<{ tile: HTMLElement; y: number; fraction: number } | null>(null);
  const zoomAnimations = useRef(new Map<HTMLElement, Animation>());
  const [taxonomy, setTaxonomy] = useState<TaxonomyData>({ version: 1, folders: [], tagColors: {} });
  const [summary, setSummary] = useState<LibrarySummary>(EMPTY_SUMMARY);
  const [bridge, setBridge] = useState<BridgeStatus>(EMPTY_BRIDGE);
  const [jobs, setJobs] = useState<IngestJobStatus[]>([]);
  const [queried, setItems] = useState<LibraryItem[]>([]);
  const [allItems, setAllItems] = useState<LibraryItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [filters, setFilters] = useState<QueryFilters>({ smartView: 'all', assetType: 'all', folderId: null, tag: null, renderer: 'all', search: '', sortBy: savedOptions.sort });

  const [selectedId, setSelectedId] = useState<string | null>(initial.sel);
  const [extra, setExtra] = useState<Extra>(null);
  const [sides, setSides] = useState<{ left: boolean; right: boolean }>(() => {
    try { return { left: true, right: true, ...JSON.parse(localStorage.getItem('filebrowser.panels') ?? '{}') }; } catch { return { left: true, right: true }; }
  });
  useEffect(() => { localStorage.setItem('filebrowser.panels', JSON.stringify(sides)); }, [sides]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const anchor = useRef<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [dragFiles, setDragFiles] = useState(0);
  const dragDepth = useRef(0);
  const [welcomeDismissed, setWelcomeDismissed] = useState(() => localStorage.getItem('filebrowser.welcomed') === '1');
  const [boards, setBoards] = useBoards();

  const api = window.fileBrowser;
  const flash = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 3200);
  }, []);
  const report = useCallback((res: { ok: boolean; error?: string }, okMsg?: string) => {
    if (res.ok) { if (okMsg) flash(okMsg); } else if (res.error && res.error !== 'Canceled') flash(res.error);
  }, [flash]);

  /* Data */
  const refresh = useCallback(async () => {
    const [all, sum, init] = await Promise.all([api.queryItems({ sortBy: 'created_desc' }), api.getSummary(), api.getInitState()]);
    setAllItems(all);
    setSummary(sum);
    setTaxonomy(init.taxonomy);
    setBridge(init.bridgeStatus);
  }, [api]);

  useEffect(() => {
    void (async () => {
      const init = await api.getInitState();
      setSettings(init.settings);
      setTaxonomy(init.taxonomy);
      setSummary(init.summary);
      setBridge(init.bridgeStatus);
      setJobs(init.jobs);
      setAllItems(await api.queryItems({ sortBy: 'created_desc' }));
      setLoaded(true);
    })();
  }, [api]);

  const folderId = filters.folderId;
  useEffect(() => {
    let cancelled = false;
    const includeChildren = thumbnailOptions.showSubfolders && folderId;
    const allowed = new Set(includeChildren ? [includeChildren] : []);
    if (includeChildren) {
      let previousSize = 0;
      while (allowed.size !== previousSize) {
        previousSize = allowed.size;
        for (const folder of taxonomy.folders) {
          if (folder.parentId && allowed.has(folder.parentId)) allowed.add(folder.id);
        }
      }
    }
    void api.queryItems(includeChildren ? { ...filters, folderId: null } : filters).then((result) => {
      if (!cancelled) setItems(includeChildren ? result.filter((item) => item.folderId && allowed.has(item.folderId)) : result);
    });
    return () => { cancelled = true; };
  }, [api, filters, folderId, allItems, taxonomy.folders, thumbnailOptions.showSubfolders]);

  useEffect(() => {
    const offLib = api.onLibraryUpdated(() => void refresh());
    const offBridge = api.onBridgeStatus(setBridge);
    const offJobs = api.onJobsUpdated(setJobs);
    return () => { offLib(); offBridge(); offJobs(); };
  }, [api, refresh]);

  useEffect(() => { writeUrl(view, openId, editing, panel, selectedId); }, [view, openId, editing, panel, selectedId]);
  // A ?layout= in the address is a one-off view; only a real toggle becomes the saved preference.
  const changeLibraryLayout = (next: LibraryLayout) => {
    const url = new URL(window.location.href);
    if (url.searchParams.has('layout')) {
      url.searchParams.delete('layout');
      window.history.replaceState(null, '', url);
    }
    setLibraryLayout(next);
    localStorage.setItem('filebrowser.layout', next);
  };
  useEffect(() => {
    if (view.name === 'library') {
      localStorage.setItem(VIEW_OPTIONS_KEY, JSON.stringify({ options: thumbnailOptions, sort: filters.sortBy, reverse: reverseSort }));
    }
  }, [filters.sortBy, reverseSort, thumbnailOptions, view.name]);

  // A starter board in the dev preview so the whiteboard isn't empty on first look.
  useEffect(() => {
    if (import.meta.env.DEV && loaded && allItems.length && !boards.length && !localStorage.getItem('filebrowser.boards.seeded')) {
      localStorage.setItem('filebrowser.boards.seeded', '1');
      setBoards([demoBoard(allItems)]);
    }
  }, [loaded, allItems, boards.length, setBoards]);

  // Preview-only demo states, so the canvas can show flows that need a real file drag or a running import.
  useEffect(() => {
    if (!loaded || !allItems.length) return;
    if (demo === 'select') setPicked(new Set([1, 3, 5, 7].map((n) => allItems[n]?.id).filter(Boolean)));
    if (demo === 'drop') setDragFiles(3);
    if (demo === 'importing') {
      const [a, b, c] = allItems;
      setJobs([
        { jobId: 'd1', itemId: a.id, title: a.title, sourcePath: `D:/Projects/${a.sceneFilename}`, status: 'processing', stage: 'Rendering preview in Cinema 4D', mode: 'bridge' },
        { jobId: 'd2', itemId: b.id, title: b.title, sourcePath: `D:/Projects/${b.sceneFilename}`, status: 'processing', stage: 'Collecting textures · 14 of 18', mode: 'bridge' },
        { jobId: 'd3', itemId: c.id, title: c.title, sourcePath: `D:/Projects/${c.sceneFilename}`, status: 'queued', stage: 'Waiting', mode: 'bridge' },
        { jobId: 'd4', itemId: 'done', title: 'nightscape_v3', sourcePath: 'D:/Projects/nightscape_v3.c4d', status: 'done', stage: 'Imported · 18 textures pooled', mode: 'bridge' },
      ]);
    }
  }, [demo, loaded, allItems]);

  /* Derived */
  const theme = settings?.theme ?? 'dark';
  const items = useMemo(() => {
    const matching = queried.filter(extraMatch(extra));
    return reverseSort && view.name === 'library' ? matching.reverse() : matching;
  }, [queried, extra, reverseSort, view.name]);
  // The selection bar keeps showing its last item while it slides away after a deselect.
  const lastPeek = useRef<LibraryItem | null>(null);
  const sidesOn = view.name === 'library';
  const leftOn = sidesOn && sides.left;
  const rightOn = sidesOn && sides.right;
  const cols = Math.max(2, colsFor(settings?.cardSize ?? 230) - (leftOn && rightOn ? 1 : 0));
  const itemMap = useMemo(() => new Map(allItems.map((i) => [i.id, i])), [allItems]);
  const tintOf = useTints(allItems);
  const selected = (selectedId && itemMap.get(selectedId)) || null;
  const broken = useMemo(() => allItems.filter((i) => i.missingAssets.length), [allItems]);
  const busy = useMemo(() => new Map(jobs.filter((j) => j.status === 'queued' || j.status === 'processing').map((j) => [j.itemId, j.stage])), [jobs]);
  const activeBoard = view.name === 'board' ? boards.find((b) => b.id === view.id) ?? [...boards].sort((a, b) => b.updatedAt - a.updatedAt)[0] : undefined;
  const showWelcome = demo === 'welcome' || (loaded && summary.totalItems === 0 && !welcomeDismissed);

  /* Navigation */
  const go = useCallback((next: View) => {
    setView(next);
    setPicked(new Set());
    document.querySelector('.ga-view')?.scrollTo({ top: 0 });
  }, []);
  const openFocus = useCallback((id: string, edit = false) => { setOpenId(id); setEditing(edit); }, []);
  const closeFocus = useCallback(() => { setOpenId(null); setEditing(false); }, []);

  /* Actions */
  const openInC4d = useCallback(async (ids: string[]) => {
    for (const id of ids) {
      const item = itemMap.get(id);
      if (item && isReferenceImage(item)) openFocus(id);
      else report(await api.openInC4d(id));
    }
  }, [api, itemMap, openFocus, report]);

  const importPaths = useCallback(async (paths: string[], folderId: string | null) => {
    if (!paths.length) return;
    const created = await api.importFiles(paths.map((sourcePath) => ({ sourcePath, folderId })));
    if (created.length) {
      setSelectedId(created[0].id);
      flash(`Importing ${created.length} ${created.length === 1 ? 'scene' : 'scenes'}`);
    }
  }, [api, flash]);

  const pickAndImport = useCallback(async (folderId: string | null = view.name === 'collection' ? view.id : null) => {
    const paths = await api.pickC4dFiles();
    if (paths.length) await importPaths(paths, folderId);
    else if (!isElectron) flash('Importing scenes works in the FileBrowser desktop app');
  }, [api, flash, importPaths, view]);

  const deleteItems = useCallback(async (ids: string[]) => {
    for (const id of ids) await api.deleteItem(id);
    setPicked(new Set());
    setSelectedId((s) => (s && ids.includes(s) ? null : s));
    if (openId && ids.includes(openId)) closeFocus();
    flash(ids.length === 1 ? 'Moved to the Recycle Bin' : `Moved ${ids.length} scenes to the Recycle Bin`);
  }, [api, closeFocus, flash, openId]);

  const moveTo = useCallback(async (ids: string[], folderId: string | null) => {
    for (const id of ids) await api.updateItem(id, { folderId });
    const name = taxonomy.folders.find((f) => f.id === folderId)?.name;
    flash(name ? `Added ${ids.length} to ${name}` : 'Removed from collection');
  }, [api, flash, taxonomy.folders]);

  const createCollection = useCallback(async (name: string, ids: string[] = []) => {
    const color = FOLDER_COLORS[(taxonomy.folders.length + 1) % FOLDER_COLORS.length];
    const res = await api.createFolder(name, color);
    setTaxonomy(res.taxonomy);
    for (const id of ids) await api.updateItem(id, { folderId: res.folder.id });
    return res.folder;
  }, [api, taxonomy.folders.length]);

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    setSettings((s) => (s ? { ...s, ...patch } : s));
    setSettings(await api.updateSettings(patch));
  }, [api]);

  const zoomTo = useCallback((cardSize: number, anchor: typeof zoomAnchor.current = null) => {
    zoomAnchor.current = anchor;
    const scroller = libraryScroller.current;
    if (scroller && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const viewport = scroller.getBoundingClientRect();
      const positions = new Map<HTMLElement, DOMRect>();
      for (const tile of scroller.querySelectorAll<HTMLElement>('.gf-tile')) {
        const bounds = tile.getBoundingClientRect();
        if (bounds.bottom > viewport.top && bounds.top < viewport.bottom) positions.set(tile, bounds);
      }
      zoomStart.current = positions;
    }
    void updateSettings({ cardSize });
  }, [updateSettings]);

  const pasteThumb = useCallback(async (id: string) => {
    const res = await api.pasteThumbnailFromClipboard(id);
    flash(res ? 'Preview replaced from clipboard' : isElectron ? 'No image on the clipboard' : 'Replacing previews works in the desktop app');
  }, [api, flash]);

  const makeBoard = useCallback((name: string, list: LibraryItem[] = []) => {
    const b = newBoard(name, list);
    setBoards((bs) => [...bs, b]);
    go({ name: 'board', id: b.id });
  }, [go, setBoards]);

  /* Tile picking: click selects, Ctrl toggles, Shift selects a range */
  const pick = useCallback((list: LibraryItem[], id: string, e: React.MouseEvent | React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || (picked.size > 0 && !e.shiftKey)) {
      setPicked((s) => {
        const next = new Set(s);
        if (!s.size && selectedId && selectedId !== id) next.add(selectedId);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
      });
      anchor.current = id;
      return;
    }
    if (e.shiftKey && (anchor.current || selectedId)) {
      const from = list.findIndex((i) => i.id === (anchor.current ?? selectedId));
      const to = list.findIndex((i) => i.id === id);
      if (from >= 0 && to >= 0) {
        const [a, b] = from < to ? [from, to] : [to, from];
        setPicked(new Set(list.slice(a, b + 1).map((i) => i.id)));
        return;
      }
    }
    anchor.current = id;
    setSelectedId((s) => (s === id ? null : id));
  }, [picked.size, selectedId]);

  const onTileDrag = useCallback((id: string) => (e: React.DragEvent) => {
    e.dataTransfer.setData('application/x-fb-item', id);
    e.dataTransfer.effectAllowed = 'copy';
    if (isElectron) { e.preventDefault(); api.startDrag(id); } // native file drag straight into Cinema 4D
  }, [api]);

  const gridProps = (list: LibraryItem[]) => ({
    list, cols, tintOf, picked, selectedId, busy,
    onPick: (id: string, e: React.MouseEvent | React.KeyboardEvent) => pick(list, id, e),
    onOpen: (id: string) => void openInC4d([id]),
    onDetails: (id: string) => openFocus(id),
    onDrag: onTileDrag,
  });

  /* Global keys */
  const pointer = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const move = (e: PointerEvent) => { pointer.current = { x: e.clientX, y: e.clientY }; };
    window.addEventListener('pointermove', move);
    return () => window.removeEventListener('pointermove', move);
  }, []);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (document.querySelector('.ga-view-options:popover-open')) return;
      const mod = e.ctrlKey || e.metaKey;
      // Quick Look: Space opens the scene under the pointer (or the selected one); Space again closes it.
      if (e.key === ' ' && !mod && !isTyping(e.target)) {
        if (openId) {
          if (!editing) { e.preventDefault(); if (!e.repeat) closeFocus(); }
          return;
        }
        if (panel || view.name === 'board' || showWelcome) return;
        e.preventDefault();
        if (e.repeat) return;
        const p = pointer.current;
        const hoverEl = document.querySelector<HTMLElement>('[data-item-id]:hover')
          ?? (p ? document.elementFromPoint(p.x, p.y)?.closest<HTMLElement>('[data-item-id]') : null)
          ?? (e.target instanceof HTMLElement ? e.target.closest<HTMLElement>('[data-item-id]') : null);
        const id = hoverEl?.dataset.itemId ?? selectedId;
        if (id) openFocus(id);
        return;
      }
      if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); setPanel((p) => (p === 'search' ? null : 'search')); return; }
      if (mod && e.key === ',') { e.preventDefault(); setPanel('settings'); return; }
      if (e.key === 'Escape') {
        if (panel) setPanel(null);
        else if (openId && !isTyping(e.target)) closeFocus();
        else if (picked.size) setPicked(new Set());
        else if (view.name !== 'board') setSelectedId(null);
        return;
      }
      if (isTyping(e.target) || panel || openId || view.name === 'board' || showWelcome) return;
      if (!mod && !e.altKey && view.name === 'library' && layout === 'grid' && settings
        && (e.key === '-' || e.key === '=' || e.key === '+' || e.key === '0')) {
        e.preventDefault();
        if (e.key === '0') {
          if (settings.cardSize !== MEDIUM_THUMBNAIL_SIZE) void updateSettings({ cardSize: MEDIUM_THUMBNAIL_SIZE });
          return;
        }
        const index = Math.max(0, thumbnailSizeIndex(settings.cardSize));
        const next = THUMBNAIL_SIZES[index + (e.key === '-' ? -1 : 1)];
        if (next) void updateSettings({ cardSize: next[1] });
        return;
      }
      if (!mod && view.name === 'library' && (e.key === '[' || e.key === ']' || e.key === '\\')) {
        e.preventDefault();
        setSides((s) => (e.key === '[' ? { ...s, left: !s.left } : e.key === ']' ? { ...s, right: !s.right } : s.left || s.right ? { left: false, right: false } : { left: true, right: true }));
        return;
      }
      if (mod && e.key.toLowerCase() === 'i') { e.preventDefault(); void pickAndImport(); return; }
      if (mod && e.key.toLowerCase() === 'a' && view.name === 'library') { e.preventDefault(); setPicked(new Set(items.map((i) => i.id))); return; }
      if (mod && e.key.toLowerCase() === 'v' && selectedId) { e.preventDefault(); void pasteThumb(selectedId); return; }
      if (e.key === 'Enter' && selectedId) { e.preventDefault(); openFocus(selectedId); return; }
      if (e.key === 'Delete' && !picked.size && selectedId) { e.preventDefault(); void deleteItems([selectedId]); }
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [closeFocus, deleteItems, editing, items, layout, openFocus, openId, panel, pasteThumb, pickAndImport, picked.size, selectedId, settings, showWelcome, updateSettings, view.name]);

  /* File drops anywhere import scenes */
  const dropHandlers = {
    onDragEnter: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes('Files')) return;
      dragDepth.current += 1;
      setDragFiles(e.dataTransfer.items.length || 1);
    },
    onDragOver: (e: React.DragEvent) => { if (e.dataTransfer.types.includes('Files') && !openId) e.preventDefault(); },
    onDragLeave: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes('Files')) return;
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (!dragDepth.current) setDragFiles(0);
    },
    onDrop: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes('Files') || openId) return;
      e.preventDefault();
      dragDepth.current = 0;
      setDragFiles(0);
      const files = [...e.dataTransfer.files];
      const scenes = files.filter((f) => f.name.toLowerCase().endsWith('.c4d'));
      if (!scenes.length) { flash('Only Cinema 4D scenes (.c4d) can be imported'); return; }
      const paths = scenes.map((f) => api.getPathForFile(f)).filter(Boolean);
      if (!paths.length) { flash('Importing scenes works in the FileBrowser desktop app'); return; }
      void importPaths(paths, dropFolder);
    },
  };
  const [dropFolder, setDropFolder] = useState<string | null>(null);
  useEffect(() => { setDropFolder(view.name === 'collection' ? view.id : null); }, [view]);

  useLayoutEffect(() => {
    const scroller = libraryScroller.current;
    const start = zoomStart.current;
    const anchor = zoomAnchor.current;
    zoomStart.current = null;
    zoomAnchor.current = null;
    const animations = zoomAnimations.current;
    for (const animation of animations.values()) animation.cancel();
    animations.clear();
    if (!scroller) return;

    const tile = scroller?.querySelector('.gf-tile[aria-pressed="true"], .gf-tile[data-mark="check"]');
    const viewport = scroller.getBoundingClientRect();
    const inset = Math.min(32, viewport.height * 0.08);
    const top = viewport.top + inset;
    const bottom = viewport.bottom - inset;

    if (anchor && scroller.contains(anchor.tile)) {
      const bounds = anchor.tile.getBoundingClientRect();
      const targetY = centeredZoom ? (viewport.top + viewport.bottom) / 2 : anchor.y;
      const fraction = centeredZoom ? 0.5 : anchor.fraction;
      scroller.scrollTop += bounds.top + bounds.height * fraction - targetY;
    } else if (tile) {
      const bounds = tile.getBoundingClientRect();
      if (bounds.top < top || bounds.height > bottom - top) {
        scroller.scrollTop += bounds.top - top;
      } else if (bounds.bottom > bottom) {
        scroller.scrollTop += bounds.bottom - bottom;
      }
    }

    if (!start) return;
    const moves = [...start].map(([element, from]) => ({ element, from, to: element.getBoundingClientRect() }));
    for (const { element, from, to } of moves) {
      if (to.bottom <= viewport.top || to.top >= viewport.bottom || !to.width || !to.height) continue;
      const animation = element.animate([
        { transformOrigin: 'top left', transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})` },
        { transformOrigin: 'top left', transform: 'none' },
      ], { duration: 250, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
      animations.set(element, animation);
      animation.onfinish = () => { if (animations.get(element) === animation) animations.delete(element); };
    }
  }, [cols, centeredZoom]);

  const cardSize = settings?.cardSize;
  useEffect(() => {
    const scroller = libraryScroller.current;
    if (!scroller || cardSize === undefined || panel || openId || showWelcome) return;

    let distance = 0;
    let lastWheel = 0;
    let index = Math.max(0, thumbnailSizeIndex(cardSize));
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey || event.deltaY === 0) return;
      event.preventDefault();
      const hovered = event.target instanceof Element ? event.target.closest<HTMLElement>('.gf-tile') : null;
      if (event.timeStamp - wheelGesture.current.time > 300) wheelGesture.current.tile = hovered;
      wheelGesture.current.time = event.timeStamp;
      if (event.timeStamp - lastWheel > 180 || Math.sign(distance) !== Math.sign(event.deltaY)) distance = 0;
      lastWheel = event.timeStamp;
      distance += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? scroller.clientHeight : 1);
      if (Math.abs(distance) < 48) return;

      const next = index + (distance < 0 ? 1 : -1);
      distance = 0;
      if (!THUMBNAIL_SIZES[next]) return;
      index = next;
      const tile = centeredZoom ? wheelGesture.current.tile : hovered;
      const bounds = tile?.getBoundingClientRect();
      const anchor = tile && bounds?.height
        ? { tile, y: event.clientY, fraction: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)) }
        : null;
      zoomTo(THUMBNAIL_SIZES[index][1], anchor);
    };
    scroller.addEventListener('wheel', wheel, { passive: false });
    return () => scroller.removeEventListener('wheel', wheel);
  }, [cardSize, centeredZoom, layout, openId, panel, showWelcome, view.name, zoomTo]);

  useEffect(() => {
    const scroller = libraryScroller.current;
    const wall = scroller?.querySelector('.ga-wall');
    if (!scroller || !wall) return;

    const updateFades = () => {
      const bottomPadding = parseFloat(getComputedStyle(wall).paddingBottom) || 0;
      scroller.dataset.fadeTop = String(scroller.scrollTop > 1);
      scroller.dataset.fadeBottom = String(
        scroller.scrollHeight - bottomPadding - scroller.clientHeight - scroller.scrollTop > 1,
      );
    };
    const observer = new ResizeObserver(updateFades);
    observer.observe(scroller);
    observer.observe(wall);
    scroller.addEventListener('scroll', updateFades, { passive: true });
    updateFades();

    return () => {
      observer.disconnect();
      scroller.removeEventListener('scroll', updateFades);
      delete scroller.dataset.fadeTop;
      delete scroller.dataset.fadeBottom;
    };
  }, [view.name, layout, items.length, loaded, Boolean(settings)]);

  if (!settings) return <div className="gf" />;

  const peekOn = !picked.size && !!selected && ((view.name === 'library' && !rightOn) || view.name === 'collection') && !openId;
  if (peekOn) lastPeek.current = selected;
  const peekItem = peekOn ? selected : lastPeek.current && itemMap.get(lastPeek.current.id) ? itemMap.get(lastPeek.current.id)! : null;

  const top = (
    <Top
      view={view} filters={filters} setFilters={setFilters} layout={layout}
      setLayout={changeLibraryLayout}
      cardSize={settings.cardSize} onCardSize={zoomTo}
      viewOptions={view.name === 'library' && <LibraryViewOptions
        layout={libraryLayout}
        onLayout={changeLibraryLayout}
        sort={filters.sortBy ?? 'created_desc'} reverse={reverseSort}
        onSort={(sortBy) => { setFilters((f) => ({ ...f, sortBy })); setReverseSort(false); }}
        onReverse={() => setReverseSort((reverse) => !reverse)}
        options={thumbnailOptions} setOptions={setThumbnailOptions}
        sides={sides} onSide={(side) => setSides((value) => ({ ...value, [side]: !value[side] }))}
        onReset={() => {
          changeLibraryLayout('grid');
          setFilters((f) => ({ ...f, sortBy: DEFAULT_SORT }));
          setReverseSort(false);
          setThumbnailOptions(DEFAULT_THUMBNAIL_OPTIONS);
          setSides({ left: true, right: true });
        }}
      />}
      attention={broken.length} tint={tintOf(selected)} folders={taxonomy.folders}
      onGo={(v) => { if (v.name === 'library') setFilters((f) => ({ ...f, smartView: 'all' })); go(v); }}
      onImport={() => void pickAndImport()} onSearch={() => setPanel('search')} onSettings={() => setPanel('settings')}
      sides={view.name === 'library' ? sides : null} onToggleSide={(side) => setSides((s) => ({ ...s, [side]: !s[side] }))}
    />
  );

  const library = (
    <>
      {!leftOn && (filters.smartView !== 'all' || filters.tag || filters.folderId || (filters.renderer ?? 'all') !== 'all' || extra || filters.sortBy !== 'created_desc') && (
        <FilterChip filters={filters} setFilters={setFilters} extra={extra} folders={taxonomy.folders} onClear={() => setExtra(null)} />
      )}
      {items.length === 0 && loaded ? (
        <Empty
          title={filters.search ? `Nothing matches “${filters.search}”` : 'No scenes here yet'}
          body={filters.search ? 'Try another word, or clear the type filter.' : 'Drop .c4d files anywhere on this window to import them.'}
          action={filters.search ? <button className="gf-pill gf-soft" onClick={() => setFilters((f) => ({ ...f, search: '', assetType: 'all' }))}>Clear search</button>
            : <button className="gf-btn-white" onClick={() => void pickAndImport()}><Upload size={14} />Import scenes</button>}
        />
      ) : layout === 'grid' ? (
        <Grid {...gridProps(items)} options={thumbnailOptions} className={waterfall ? 'ga-waterfall' : ''} />
      ) : (
        <Table items={items} folders={taxonomy.folders} tintOf={tintOf} selectedId={selectedId} picked={picked} filters={filters} setFilters={setFilters}
          onPick={(id, e) => pick(items, id, e)} onOpen={(id) => openFocus(id)} />
      )}
    </>
  );

  return (
    <div className={`gf ga${theme === 'light' ? ' gf-light' : ''}`} data-library={view.name === 'library'} data-left={leftOn} data-right={rightOn}
      style={{ '--tint': tintOf(selected) } as React.CSSProperties} {...dropHandlers}>
      {view.name === 'board' ? (
        activeBoard ? (
          <BoardCanvas
            board={activeBoard} items={allItems} tintOf={tintOf} active={!openId && !panel}
            onBack={() => go({ name: 'boards' })}
            onChange={(nodes) => setBoards((bs) => bs.map((b) => (b.id === activeBoard.id ? { ...b, nodes, updatedAt: Date.now() } : b)))}
            onRename={(name) => setBoards((bs) => bs.map((b) => (b.id === activeBoard.id ? { ...b, name, updatedAt: Date.now() } : b)))}
            onOpenItem={(id) => openFocus(id)}
            onOpenInC4d={(ids) => void openInC4d(ids)}
            onCopy={(text) => { void api.copyToClipboard(text); flash(`Copied ${text}`); }}
          />
        ) : (
          <div className="ga-view">{top}<Empty title="No boards yet" body="A board is an open canvas for planning a look." action={<button className="gf-btn-white" onClick={() => makeBoard('Untitled board')}><Plus size={14} />New board</button>} /></div>
        )
      ) : (
        <>
          <div ref={view.name === 'library' && layout === 'grid' ? libraryScroller : undefined}
            className={`ga-view ga-view-${view.name}${view.name === 'library' && layout === 'list' ? ' ga-view-list' : ''}`}>
            {view.name === 'library' && library}
            {view.name === 'collections' && (
              <CollectionsView folders={taxonomy.folders} items={allItems} summary={summary}
                onOpen={(id) => go({ name: 'collection', id })} onCreate={(name) => void createCollection(name).then((f) => go({ name: 'collection', id: f.id }))}
                onSmart={(kind) => {
                  if (kind === 'missing') return go({ name: 'attention' });
                  setFilters((f) => ({ ...f, assetType: 'all', search: '', tag: null, smartView: kind === 'nopreview' ? 'no_thumbnail' : 'all', sortBy: kind === 'heavy' ? 'size_desc' : 'created_desc' }));
                  go({ name: 'library' });
                }} />
            )}
            {view.name === 'collection' && (
              <CollectionView
                folder={taxonomy.folders.find((f) => f.id === view.id)} items={allItems.filter((i) => i.folderId === view.id)}
                grid={gridProps(allItems.filter((i) => i.folderId === view.id))}
                onBack={() => go({ name: 'collections' })}
                onRename={async (name) => setTaxonomy(await api.renameFolder(view.id, name))}
                onDelete={async () => { setTaxonomy(await api.deleteFolder(view.id)); go({ name: 'collections' }); flash('Collection deleted — its scenes stay in the library'); }}
                onBoard={(f, list) => makeBoard(f.name, list.slice(0, 12))}
                onImport={() => void pickAndImport(view.id)}
              />
            )}
            {view.name === 'color' && <ColorView items={allItems} tintOf={tintOf} onOpen={(id) => openFocus(id)} />}
            {view.name === 'boards' && (
              <BoardsIndex boards={boards} items={allItems} onOpen={(id) => go({ name: 'board', id })}
                onCreate={() => makeBoard('Untitled board')} onDelete={(id) => setBoards((bs) => bs.filter((b) => b.id !== id))} />
            )}
            {view.name === 'attention' && (
              <AttentionView broken={broken} grid={gridProps(broken)} bridge={bridge}
                onReprocess={async (ids) => {
                  try { for (const id of ids) await api.reprocessItem(id); flash(ids.length > 1 ? `Re-collecting ${ids.length} scenes in Cinema 4D` : 'Re-collecting in Cinema 4D'); }
                  catch (err) { flash(err instanceof Error ? err.message : 'Could not reach Cinema 4D'); }
                }}
                onReveal={(id) => void api.revealInExplorer(id)} onOpen={(id) => void openInC4d([id])} onDetails={(id) => openFocus(id)} />
            )}
          </div>
          {top}
          {/* Panels stay mounted in the library so opening and closing can transition both ways. */}
          {sidesOn && (
            <Navigator open={leftOn} items={allItems} summary={summary} folders={taxonomy.folders} filters={filters} setFilters={setFilters}
              extra={extra} setExtra={setExtra} libraryName={basename(settings.libraryPath) || 'Library'}
              onCreateCollection={(name) => void createCollection(name).then((f) => { setFilters((x) => ({ ...x, folderId: f.id, tag: null, smartView: 'all', renderer: 'all' })); setExtra(null); })} />
          )}
          {sidesOn && (
            <Inspector open={rightOn} item={selected} picked={allItems.filter((i) => picked.has(i.id))} items={allItems} folders={taxonomy.folders}
              tagPool={Object.keys(summary.byTag)} libraryName={basename(settings.libraryPath) || 'Library'} tintOf={tintOf}
              onUpdate={(id, patch) => void api.updateItem(id, patch)}
              onOpen={(ids) => void openInC4d(ids)}
              onExport={async (id) => report(await api.exportStandalone(id), 'Exported a standalone project')}
              onReveal={(id) => void api.revealInExplorer(id)}
              onDelete={(ids) => void deleteItems(ids)}
              onPaste={(id) => void pasteThumb(id)}
              onPickImage={async (id) => {
                const path = await api.pickImageFile();
                if (path) { await api.setCustomThumbnailFile(id, path); flash('Preview replaced'); }
                else if (!isElectron) flash('Replacing previews works in the desktop app');
              }}
              onDetails={(id) => openFocus(id)}
              onCopy={(hex) => { void api.copyToClipboard(hex); flash(`Copied ${hex}`); }}
              onTag={(tag) => { setFilters((f) => ({ ...f, tag, folderId: null, renderer: 'all', smartView: 'all', search: '' })); setExtra(null); }} />
          )}
          {(view.name === 'library' || view.name === 'attention') && <Foot summary={summary} bridge={bridge} shown={view.name === 'library' ? items : broken} />}
        </>
      )}

      {picked.size > 0 ? (
        <BatchBar
          items={allItems.filter((i) => picked.has(i.id))} folders={taxonomy.folders}
          onClear={() => setPicked(new Set())}
          onMove={(fid) => void moveTo([...picked], fid)}
          onNewCollection={() => void createCollection(`New collection ${taxonomy.folders.length + 1}`, [...picked]).then((f) => { setPicked(new Set()); go({ name: 'collection', id: f.id }); })}
          onTag={async (tag) => {
            for (const id of picked) { const it = itemMap.get(id); if (it && !it.tags.includes(tag)) await api.updateItem(id, { tags: [...it.tags, tag] }); }
            flash(`Tagged ${picked.size} with “${tag}”`);
          }}
          onOpen={() => void openInC4d([...picked])}
          onBoard={() => makeBoard('Untitled board', allItems.filter((i) => picked.has(i.id)))}
          onDelete={() => void deleteItems([...picked])}
        />
      ) : null}
      {peekItem && (
        <Peek item={peekItem} open={peekOn} onOpen={() => void openInC4d([peekItem.id])} onDetails={() => openFocus(peekItem.id)} onClose={() => setSelectedId(null)} />
      )}

      <ImportQueue jobs={jobs} />

      {openId && itemMap.get(openId) && (
        <Focus
          item={itemMap.get(openId)!} list={items.some((i) => i.id === openId) ? items : allItems}
          folders={taxonomy.folders} tagPool={Object.keys(summary.byTag)} editing={editing} tintOf={tintOf}
          onNav={(id) => { setOpenId(id); setSelectedId(id); }}
          onClose={closeFocus} onEdit={setEditing}
          onSave={async (patch) => { await api.updateItem(openId, patch); setEditing(false); flash('Changes saved'); }}
          onOpen={() => void openInC4d([openId])}
          onReveal={() => void api.revealInExplorer(openId)}
          onExport={async () => report(await api.exportStandalone(openId), 'Exported a standalone project')}
          onDelete={() => void deleteItems([openId])}
          onReprocess={async () => { try { await api.reprocessItem(openId); flash('Re-collecting in Cinema 4D'); } catch (err) { flash(err instanceof Error ? err.message : 'Could not reach Cinema 4D'); } }}
          onPaste={() => void pasteThumb(openId)}
          onPickImage={async () => {
            const path = await api.pickImageFile();
            if (path) { await api.setCustomThumbnailFile(openId, path); flash('Preview replaced'); }
            else if (!isElectron) flash('Replacing previews works in the desktop app');
          }}
          onDropImage={async (file) => {
            const path = api.getPathForFile(file);
            const res = path ? await api.setCustomThumbnailFile(openId, path) : await api.setCustomThumbnailBuffer(openId, new Uint8Array(await file.arrayBuffer()));
            flash(res ? 'Preview replaced' : 'Replacing previews works in the desktop app');
          }}
          onTag={(tag) => { setFilters((f) => ({ ...f, tag, search: '', assetType: 'all' })); closeFocus(); go({ name: 'library' }); }}
        />
      )}

      {panel === 'search' && (
        <SearchPalette
          items={allItems} summary={summary} theme={theme}
          onClose={() => setPanel(null)}
          onOpenItem={(id) => { setPanel(null); setSelectedId(id); openFocus(id); }}
          onLaunch={(id) => { setPanel(null); void openInC4d([id]); }}
          onTag={(tag) => { setPanel(null); setFilters((f) => ({ ...f, tag, search: '', assetType: 'all' })); go({ name: 'library' }); }}
          onAction={(a) => {
            setPanel(a === 'settings' ? 'settings' : null);
            if (a === 'import') void pickAndImport();
            if (a === 'attention') go({ name: 'attention' });
            if (a === 'collections') go({ name: 'collections' });
            if (a === 'boards') go({ name: 'boards' });
            if (a === 'color') go({ name: 'color' });
            if (a === 'theme') void updateSettings({ theme: theme === 'light' ? 'dark' : 'light' });
          }}
        />
      )}

      {panel === 'settings' && (
        <SettingsSheet settings={settings} bridge={bridge} onClose={() => setPanel(null)} onUpdate={(p) => void updateSettings(p)} flash={flash} />
      )}

      {dragFiles > 0 && (
        <DropOverlay count={dragFiles} folders={taxonomy.folders} folderId={dropFolder} setFolderId={setDropFolder}
          skipLarge={settings.skipLargeCaches} setSkipLarge={(v) => void updateSettings({ skipLargeCaches: v })} />
      )}

      {showWelcome && (
        <Welcome items={allItems} settings={settings} bridge={bridge}
          onFolder={async () => { const dir = await api.pickDirectory(settings.libraryPath); if (dir) await updateSettings({ libraryPath: dir }); }}
          onPlugin={async () => { const res = await api.installC4dPlugin(); report(res, 'Cinema 4D plugin installed'); setBridge(await api.getBridgeStatus()); }}
          onImport={() => void pickAndImport(null)}
          onDone={() => { localStorage.setItem('filebrowser.welcomed', '1'); setWelcomeDismissed(true); }} />
      )}

      {toast && <div className="ga-toast gf-glass" role="status">{toast}</div>}
    </div>
  );
}

/* ── Chrome ──────────────────────────────────────────────────── */

const VIEW_LABEL: Record<View['name'], string> = {
  library: '', collections: 'Collections', collection: 'Collections', color: 'By color', boards: 'Boards', board: 'Boards', attention: 'Needs attention',
};

type LibraryLayout = 'grid' | 'waterfall' | 'list';

function LibraryViewOptions({ layout, onLayout, sort, reverse, onSort, onReverse, options, setOptions, sides, onSide, onReset }: {
  layout: LibraryLayout; onLayout: (layout: LibraryLayout) => void;
  sort: NonNullable<QueryFilters['sortBy']>; reverse: boolean;
  onSort: (sort: NonNullable<QueryFilters['sortBy']>) => void; onReverse: () => void;
  options: ThumbnailOptions; setOptions: React.Dispatch<React.SetStateAction<ThumbnailOptions>>;
  sides: { left: boolean; right: boolean }; onSide: (side: 'left' | 'right') => void;
  onReset: () => void;
}) {
  const id = React.useId();
  const atDefaults = layout === 'grid' && sort === DEFAULT_SORT && !reverse && sides.left && sides.right
    && (Object.keys(DEFAULT_THUMBNAIL_OPTIONS) as (keyof ThumbnailOptions)[]).every((key) => options[key] === DEFAULT_THUMBNAIL_OPTIONS[key]);
  const toggle = (key: Exclude<keyof ThumbnailOptions, 'info'>, label: string) => (
    <Switch label={label} on={options[key]} onChange={(on) => setOptions((current) => ({ ...current, [key]: on }))} />
  );
  return (
    <>
      <button type="button" className="gf-icon gf-glass" popoverTarget={id} aria-label="View options" title="View options">
        <SlidersHorizontal size={16} />
      </button>
      <div className="ga-view-options" id={id} popover="auto" role="group" aria-label="Library view options">
        <label>Layout
          <select className="ga-input" value={layout} onChange={(e) => onLayout(e.target.value as LibraryLayout)}>
            <option value="grid">Grid</option><option value="waterfall">Waterfall</option><option value="list">List</option>
          </select>
        </label>
        <div className="ga-option-row">
          <label>Sort by
            <select className="ga-input" value={sort} onChange={(e) => onSort(e.target.value as NonNullable<QueryFilters['sortBy']>)}>
              <option value="created_desc">Date added</option><option value="updated_desc">Date modified</option>
              <option value="title_asc">Name</option><option value="size_desc">File size</option>
            </select>
          </label>
          <button type="button" className="ga-sort-direction" aria-label="Reverse sort order" aria-pressed={reverse}
            onClick={onReverse}>{(sort === 'title_asc') !== reverse ? '↑' : '↓'}</button>
        </div>
        <hr />
        <div className="ga-option-row"><span>Show name</span>{toggle('showName', 'Show name')}</div>
        <div className="ga-option-row">
          <span className="ga-option-caption">Show item info</span>
          <select className="ga-input" aria-label="Item info type" value={options.info}
            onChange={(e) => setOptions((current) => ({ ...current, info: e.target.value as ThumbnailOptions['info'] }))}>
            <option value="scene">Scene type</option><option value="dimensions">Dimensions</option>
            <option value="size">File size</option><option value="renderer">Renderer</option>
          </select>
          {toggle('showInfo', 'Show item info')}
        </div>
        <div className="ga-option-row"><span>Show extension</span>{toggle('showExtension', 'Show extension')}</div>
        <div className="ga-option-row"><span>Show extension label</span>{toggle('showExtensionLabel', 'Show extension label')}</div>
        <div className="ga-option-row"><span>Show annotation</span>{toggle('showAnnotation', 'Show annotation')}</div>
        <div className="ga-option-row"><span>Show subfolder contents</span>{toggle('showSubfolders', 'Show subfolder contents')}</div>
        <hr />
        <div className="ga-option-row"><span>Show sidebar</span><Switch label="Show sidebar" on={sides.left} onChange={() => onSide('left')} /></div>
        <div className="ga-option-row"><span>Show inspector</span><Switch label="Show inspector" on={sides.right} onChange={() => onSide('right')} /></div>
        <hr />
        <button className="ga-options-reset" type="button" disabled={atDefaults} onClick={onReset}>Reset view options</button>
      </div>
    </>
  );
}

function Top({ view, filters, setFilters, layout, setLayout, cardSize, onCardSize, attention, tint, folders, onGo, onImport, onSearch, onSettings, sides, onToggleSide, viewOptions }: {
  view: View; filters: QueryFilters; setFilters: React.Dispatch<React.SetStateAction<QueryFilters>>;
  layout: 'grid' | 'list'; setLayout: (l: 'grid' | 'list') => void; attention: number; tint: string; folders: LibraryFolder[];
  cardSize: number; onCardSize: (size: number) => void;
  viewOptions: React.ReactNode;
  onGo: (v: View) => void; onImport: () => void; onSearch: () => void; onSettings: () => void;
  sides: { left: boolean; right: boolean } | null; onToggleSide: (side: 'left' | 'right') => void;
}) {
  const current = filters.assetType ?? 'all';
  const sizeIndex = Math.max(0, thumbnailSizeIndex(cardSize));
  const crumb = view.name === 'collection' ? folders.find((f) => f.id === view.id)?.name : null;
  const nav: [View['name'], string, typeof Grid2x2, number?][] = [
    ['library', 'Library', Images], ['collections', 'Collections', Folder], ['boards', 'Boards', LayoutDashboard],
    ['color', 'By color', PaletteIcon], ['attention', 'Needs attention', AlertTriangle, attention],
  ];
  const navActive = view.name === 'collection' ? 'collections' : view.name === 'board' ? 'boards' : view.name;
  return (
    <header className="gf-top ga-top" style={{ '--tint': tint } as React.CSSProperties}>
      <div className="gf-word">
        {sides && (
          <button className="gf-icon ga-paneltoggle" aria-pressed={sides.left} aria-label="Toggle navigator" title="Navigator ( [ )" onClick={() => onToggleSide('left')}><PanelLeft size={16} /></button>
        )}
        <button className="ga-crumb" onClick={() => onGo({ name: 'library' })}><span className="gf-mark" />FileBrowser</button>
        {VIEW_LABEL[view.name] && <><span className="gf-slash">/</span><button className="ga-crumb" onClick={() => onGo({ name: view.name === 'collection' ? 'collections' : view.name } as View)}><em>{VIEW_LABEL[view.name]}</em></button></>}
        {crumb && <><span className="gf-slash">/</span><b>{crumb}</b></>}
      </div>
      <div className="gf-dock gf-glass">
        <div className="gf-seg">
          {[{ value: 'all', label: 'All' }, ...TYPES.slice(0, 3)].map((t) => (
            <button key={t.value} aria-pressed={view.name === 'library' && current === t.value}
              onClick={() => { setFilters((f) => ({ ...f, assetType: t.value as QueryFilters['assetType'] })); if (view.name !== 'library') onGo({ name: 'library' }); }}>{t.label}</button>
          ))}
        </div>
        <label className="gf-find">
          <Search size={15} />
          <input placeholder="Search" value={filters.search ?? ''} aria-label="Search the library"
            onChange={(e) => { setFilters((f) => ({ ...f, search: e.target.value })); if (view.name !== 'library') onGo({ name: 'library' }); }} />
          <kbd role="button" title="Open the command palette" onClick={(e) => { e.preventDefault(); onSearch(); }}>Ctrl K</kbd>
        </label>
        <button className="gf-btn-white" onClick={onImport}><Plus size={15} />Import</button>
      </div>
      <div className="gf-right">
        {viewOptions}
        {view.name === 'library' && (
          <div className="gf-seg gf-glass ga-layout" role="group" aria-label="Layout">
            <button aria-pressed={layout === 'grid'} aria-label="Grid" title="Grid" onClick={() => setLayout('grid')}><Grid2x2 size={15} /></button>
            <button aria-pressed={layout === 'list'} aria-label="List" title="List" onClick={() => setLayout('list')}><List size={15} /></button>
            {layout === 'grid' && (
              <label className="ga-thumb-size" title="Thumbnail size (Ctrl + scroll or − / +, 0 to reset)">
                <Images size={13} aria-hidden="true" />
                <input type="range" min={0} max={THUMBNAIL_SIZES.length - 1} value={sizeIndex}
                  aria-label="Thumbnail size" aria-valuetext={THUMBNAIL_SIZES[sizeIndex][0]}
                  onChange={(event) => onCardSize(THUMBNAIL_SIZES[event.currentTarget.valueAsNumber][1])} />
              </label>
            )}
          </div>
        )}
        <nav className="gf-seg gf-glass ga-nav" aria-label="Views">
          {nav.map(([name, label, Icon, badge]) => (
            <button key={name} aria-pressed={navActive === name} aria-label={label} title={label} onClick={() => onGo({ name } as View)}>
              <Icon size={15} />{badge ? <i className="ga-badge">{badge}</i> : null}
            </button>
          ))}
        </nav>
        {sides && (
          <button className="gf-icon ga-paneltoggle" aria-pressed={sides.right} aria-label="Toggle inspector" title="Inspector ( ] )" onClick={() => onToggleSide('right')}><PanelRight size={16} /></button>
        )}
        <button className="gf-icon gf-glass" aria-label="Settings" title="Settings (Ctrl ,)" onClick={onSettings}><Settings size={16} /></button>
      </div>
    </header>
  );
}

function Foot({ summary, bridge, shown }: { summary: LibrarySummary; bridge: BridgeStatus; shown: LibraryItem[] }) {
  return (
    <footer className="gf-foot">
      <span>{countLabel(shown)}{shown.length < summary.totalItems ? ` of ${summary.totalItems}` : ''}</span>
      <span><CircleCheck size={13} />{summary.totalItems - summary.missingAssetsCount} ready</span>
      {summary.missingAssetsCount > 0 && <span><AlertTriangle size={13} />{summary.missingAssetsCount} need attention</span>}
      <span className="gf-bridge" data-on={bridge.connected}><i />{bridge.connected ? `Cinema 4D ${bridge.c4dVersion ?? ''} connected` : 'Cinema 4D offline'}</span>
    </footer>
  );
}

function FilterChip({ filters, setFilters, extra, folders, onClear }: {
  filters: QueryFilters; setFilters: React.Dispatch<React.SetStateAction<QueryFilters>>; extra: Extra; folders: LibraryFolder[]; onClear: () => void;
}) {
  const folder = filters.folderId ? folders.find((f) => f.id === filters.folderId)?.name : null;
  const label = filters.tag ? `Tagged “${filters.tag}”` : folder ? folder : filters.renderer && filters.renderer !== 'all' ? filters.renderer
    : extra === 'unfiled' ? 'No collection' : extra === 'untagged' ? 'Untagged' : extra === 'heavy' ? 'Heavy · 100 MB+'
      : filters.smartView === 'no_thumbnail' ? 'No preview' : filters.smartView === 'missing_assets' ? 'Missing files'
        : filters.sortBy === 'size_desc' ? 'Largest first' : filters.sortBy === 'title_asc' ? 'A–Z' : 'Filtered';
  return (
    <div className="ga-filterchip gf-glass">
      {label}
      <button aria-label="Clear filter" onClick={() => { onClear(); setFilters((f) => ({ ...f, tag: null, folderId: null, renderer: 'all', smartView: 'all', sortBy: 'created_desc' })); }}><X size={13} /></button>
    </div>
  );
}

function Empty({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="ga-empty">
      <FileBox size={30} strokeWidth={1.3} />
      <b>{title}</b>
      <span>{body}</span>
      {action}
    </div>
  );
}

/* ── Grid + list ─────────────────────────────────────────────── */

interface GridProps {
  list: LibraryItem[]; cols: number; tintOf: (i?: LibraryItem | null) => string; picked: Set<string>; selectedId: string | null;
  busy: Map<string, string>; feature?: boolean;
  onPick: (id: string, e: React.MouseEvent | React.KeyboardEvent) => void; onOpen: (id: string) => void; onDetails: (id: string) => void;
  onDrag: (id: string) => (e: React.DragEvent) => void;
}

function Grid({ list, cols, tintOf, picked, selectedId, busy, onPick, onOpen, onDetails, onDrag, className = '', options }: GridProps & { className?: string; options?: ThumbnailOptions }) {
  return (
    <main className={`gf-wall ga-wall ${className}`} style={{ '--cols': cols } as React.CSSProperties}>
      {list.map((item) => {
        const state: TileState = picked.size ? (picked.has(item.id) ? 'check' : 'dim') : undefined;
        return (
          <Tile key={item.id} item={item} tint={tintOf(item)} state={state} selected={!picked.size && selectedId === item.id}
            busy={busy.get(item.id)} onPick={(e) => onPick(item.id, e)} onOpen={() => onOpen(item.id)} onDetails={() => onDetails(item.id)}
            onDragStart={onDrag(item.id)} options={options} />
        );
      })}
    </main>
  );
}

function Table({ items, folders, tintOf, selectedId, picked, filters, setFilters, onPick, onOpen }: {
  items: LibraryItem[]; folders: LibraryFolder[]; tintOf: (i?: LibraryItem | null) => string; selectedId: string | null; picked: Set<string>;
  filters: QueryFilters; setFilters: React.Dispatch<React.SetStateAction<QueryFilters>>;
  onPick: (id: string, e: React.MouseEvent | React.KeyboardEvent) => void; onOpen: (id: string) => void;
}) {
  const sort = (by: QueryFilters['sortBy']) => (
    <button className="ga-sort" data-on={filters.sortBy === by} onClick={() => setFilters((f) => ({ ...f, sortBy: f.sortBy === by ? 'created_desc' : by }))}>
      {by === 'title_asc' ? 'Asset' : by === 'size_desc' ? 'Size' : 'Added'}{filters.sortBy === by && <ChevronDown size={12} />}
    </button>
  );
  return (
    <div className="gf-table-wrap ga-table">
      <div className="gf-trow head"><span>{sort('title_asc')}</span><span>Type</span><span>Renderer</span><span className="num">Polygons</span><span className="num">{sort('size_desc')}</span><span>Collection</span><span>Status</span><span>{sort('created_desc')}</span></div>
      {items.map((i) => (
        <button key={i.id} className="gf-trow" data-item-id={i.id} aria-pressed={picked.size ? picked.has(i.id) : selectedId === i.id}
          onClick={(e) => onPick(i.id, e)} onDoubleClick={() => onOpen(i.id)}>
          <span className="gf-tasset"><span className="gf-tthumb"><Img item={i} /></span><span><b>{i.title}</b><code>{i.sceneFilename}</code></span></span>
          <span><i className="gf-dot" style={{ background: tintOf(i) }} />{typeOf(i).single}</span>
          <span>{i.renderer}</span>
          <span className="num">{polys(i)}</span>
          <span className="num">{formatBytes(i.c4dSizeBytes)}</span>
          <span>{folders.find((f) => f.id === i.folderId)?.name ?? '—'}</span>
          <span><Status item={i} /></span>
          <span className="muted">{formatRelativeDate(i.createdAt)}</span>
        </button>
      ))}
    </div>
  );
}

/* ── Floating bars ───────────────────────────────────────────── */

function Peek({ item, open, onOpen, onDetails, onClose }: { item: LibraryItem; open: boolean; onOpen: () => void; onDetails: () => void; onClose: () => void }) {
  const image = isReferenceImage(item);
  return (
    <aside className="gf-peek gf-glass ga-peek" aria-label={image ? 'Selected image' : 'Selected scene'} data-open={open} inert={!open}>
      <button className="gf-peek-thumb" onClick={onDetails} aria-label="Open details"><Img item={item} /></button>
      <div className="gf-peek-title"><b>{item.title}</b><span>{[typeOf(item).single, item.renderer, formatBytes(item.c4dSizeBytes)].filter(Boolean).join(' · ')}</span></div>
      {!image && <>
        <span className="gf-peek-div" />
        <div className="gf-peek-meta">
          <span><em>Polygons</em>{polys(item)}</span>
          <span><em>Linked</em>{item.poolAssets.length} files</span>
          <span><em>Status</em><Status item={item} /></span>
        </div>
      </>}
      {image
        ? <button className="gf-btn-white" onClick={onDetails}><Maximize2 size={14} />View image</button>
        : <button className="gf-btn-white" onClick={onOpen}><ExternalLink size={14} />Open in Cinema 4D</button>}
      {!image && <button className="gf-icon" aria-label="Details" title="Details (Enter)" onClick={onDetails}><Maximize2 size={15} /></button>}
      <button className="gf-icon" aria-label="Deselect" title="Deselect (Esc)" onClick={onClose}><X size={15} /></button>
    </aside>
  );
}

function BatchBar({ items, folders, onClear, onMove, onNewCollection, onTag, onOpen, onBoard, onDelete }: {
  items: LibraryItem[]; folders: LibraryFolder[]; onClear: () => void; onMove: (folderId: string | null) => void; onNewCollection: () => void;
  onTag: (tag: string) => void; onOpen: () => void; onBoard: () => void; onDelete: () => void;
}) {
  const [menu, setMenu] = useState<'collection' | 'tag' | null>(null);
  const [tag, setTag] = useState('');
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="gf-batch-wrap ga-batch">
      {menu === 'collection' && (
        <div className="gf-menu gf-glass">
          <p>Add {items.length} to collection</p>
          {folders.map((f) => <button key={f.id} onClick={() => { onMove(f.id); setMenu(null); }}><i style={{ background: collectionColor(f.color) }} />{f.name}</button>)}
          <button className="new" onClick={onNewCollection}><FolderPlus size={14} />New collection from selection</button>
        </div>
      )}
      {menu === 'tag' && (
        <form className="gf-menu gf-glass ga-tagform" onSubmit={(e) => { e.preventDefault(); if (tag.trim()) { onTag(tag.trim().toLowerCase()); setTag(''); setMenu(null); } }}>
          <p>Tag {items.length} scenes</p>
          <label className="ga-taginput"><Tag size={14} /><input autoFocus value={tag} placeholder="e.g. hero" onChange={(e) => setTag(e.target.value)} /><kbd>↵</kbd></label>
        </form>
      )}
      <div className="gf-batch gf-glass">
        <span className="gf-stack">{items.slice(0, 3).map((i) => <span key={i.id}><Img item={i} /></span>)}</span>
        <b>{items.length} selected</b><em>{sizeOf(items)}</em>
        <span className="gf-peek-div" />
        <button className="gf-pill" onClick={onOpen}><ExternalLink size={14} />Open</button>
        <button className={`gf-pill${menu === 'tag' ? ' on' : ''}`} onClick={() => setMenu(menu === 'tag' ? null : 'tag')}><Tag size={14} />Tag</button>
        <button className={`gf-pill${menu === 'collection' ? ' on' : ''}`} onClick={() => setMenu(menu === 'collection' ? null : 'collection')}><Folder size={14} />Collection</button>
        <button className="gf-pill" onClick={onBoard}><LayoutDashboard size={14} />Board</button>
        <button className="gf-pill danger" onClick={() => (confirm ? onDelete() : setConfirm(true))} onBlur={() => setConfirm(false)}>
          <Trash2 size={14} />{confirm ? `Delete ${items.length}?` : 'Delete'}
        </button>
        <button className="gf-icon" aria-label="Clear selection" title="Clear (Esc)" onClick={onClear}><X size={15} /></button>
      </div>
    </div>
  );
}

function ImportQueue({ jobs }: { jobs: IngestJobStatus[] }) {
  const [hidden, setHidden] = useState<string>('');
  const [collapsed, setCollapsed] = useState(false);
  const active = jobs.filter((j) => j.status === 'queued' || j.status === 'processing');
  const signature = jobs.map((j) => `${j.jobId}:${j.status}`).join('|');
  if (!jobs.length || hidden === signature) return null;
  const errors = jobs.filter((j) => j.status === 'error');
  if (!active.length && !errors.length && hidden !== '') return null;
  return (
    <aside className="gf-queue gf-glass ga-queue" data-collapsed={collapsed}>
      <div className="gf-queue-head">
        <b>{active.length ? `Importing ${active.length} ${active.length === 1 ? 'scene' : 'scenes'}` : errors.length ? 'Import finished with errors' : 'Import finished'}</b>
        <button className="gf-icon" aria-label={collapsed ? 'Expand' : 'Collapse'} onClick={() => setCollapsed(!collapsed)}><ChevronDown size={15} style={{ transform: collapsed ? 'rotate(180deg)' : undefined }} /></button>
        {!active.length && <button className="gf-icon" aria-label="Dismiss" onClick={() => setHidden(signature)}><X size={15} /></button>}
      </div>
      {active.length > 0 && <div className="gf-bar ga-indeterminate"><i /></div>}
      {!collapsed && jobs.slice(0, 6).map((j) => (
        <div key={j.jobId} className={`gf-job${j.status === 'done' ? ' done' : ''}`} data-status={j.status}>
          {j.status === 'done' ? <CircleCheck size={15} /> : j.status === 'error' ? <AlertTriangle size={15} /> : <FileBox size={15} />}
          <div><b>{basename(j.sourcePath)}</b><span>{j.status === 'error' ? j.error ?? 'Failed' : j.stage}</span></div>
          <em>{j.status === 'queued' ? 'Queued' : j.status === 'processing' ? (j.mode === 'bridge' ? 'C4D' : '…') : ''}</em>
        </div>
      ))}
    </aside>
  );
}

/* ── Focus: lightbox + info / edit ───────────────────────────── */

function Focus({
  item, list, folders, tagPool, editing, tintOf, onNav, onClose, onEdit, onSave, onOpen, onReveal, onExport, onDelete, onReprocess,
  onPaste, onPickImage, onDropImage, onTag,
}: {
  item: LibraryItem; list: LibraryItem[]; folders: LibraryFolder[]; tagPool: string[]; editing: boolean; tintOf: (i?: LibraryItem | null) => string;
  onNav: (id: string) => void; onClose: () => void; onEdit: (v: boolean) => void;
  onSave: (patch: Partial<Pick<LibraryItem, 'title' | 'assetType' | 'folderId' | 'tags' | 'notes'>>) => Promise<void>;
  onOpen: () => void; onReveal: () => void; onExport: () => void; onDelete: () => void; onReprocess: () => void;
  onPaste: () => void; onPickImage: () => void; onDropImage: (f: File) => void; onTag: (tag: string) => void;
}) {
  const idx = Math.max(0, list.findIndex((i) => i.id === item.id));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [imageOver, setImageOver] = useState(false);
  const stripRef = useRef<HTMLDivElement>(null);
  const step = useCallback((d: number) => {
    const next = list[Math.min(list.length - 1, Math.max(0, idx + d))];
    if (next) onNav(next.id);
  }, [idx, list, onNav]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key.toLowerCase() === 'e' && !editing) { e.preventDefault(); onEdit(true); }
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [editing, onEdit, step]);

  useEffect(() => {
    stripRef.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    setConfirmDelete(false);
  }, [item.id]);

  const folder = folders.find((f) => f.id === item.folderId);
  return (
    <div className="gf-focus ga-focus" role="dialog" aria-modal="true" aria-label={item.title} style={{ '--tint': tintOf(item) } as React.CSSProperties}>
      <div className="gf-ambient"><Img item={item} /></div>
      <div className="gf-stage">
        <div className="gf-stage-top">
          <button className="gf-pill gf-glass" onClick={onClose}><ChevronLeft size={15} />Library</button>
          <span className="gf-counter">{String(idx + 1).padStart(2, '0')} <em>/ {list.length}</em></span>
          <span className="gf-hint gf-glass"><kbd>←</kbd><kbd>→</kbd> browse <kbd>E</kbd> edit <kbd>Esc</kbd> close</span>
        </div>
        <figure className="gf-hero ga-hero"
          onDragOver={(e) => { if (editing && e.dataTransfer.types.includes('Files')) { e.preventDefault(); setImageOver(true); } }}
          onDragLeave={() => setImageOver(false)}
          onDrop={(e) => {
            if (!editing) return;
            e.preventDefault();
            e.stopPropagation();
            setImageOver(false);
            const f = [...e.dataTransfer.files].find((x) => x.type.startsWith('image/'));
            if (f) onDropImage(f);
          }}>
          <Img item={item} />
          {editing && (
            <div className="gf-replace" data-over={imageOver}>
              <div className="gf-glass">
                <ImagePlus size={22} strokeWidth={1.5} />
                <b>Replace preview</b>
                <span>Drop an image here, or</span>
                <div className="gf-row">
                  <button className="gf-pill gf-glass" onClick={onPaste}><Clipboard size={14} />Paste <kbd>Ctrl V</kbd></button>
                  <button className="gf-pill gf-glass" onClick={onPickImage}><FolderOpen size={14} />Choose…</button>
                  <button className="gf-pill gf-glass" onClick={onReprocess}><RefreshCw size={14} />Re-render in C4D</button>
                </div>
              </div>
            </div>
          )}
        </figure>
        <button className="gf-arrow l gf-glass" aria-label="Previous" disabled={idx === 0} onClick={() => step(-1)}><ChevronLeft size={20} /></button>
        <button className="gf-arrow r gf-glass" aria-label="Next" disabled={idx === list.length - 1} onClick={() => step(1)}><ChevronRight size={20} /></button>
        <div className="gf-strip" ref={stripRef}>
          {list.map((i) => <button key={i.id} aria-pressed={i.id === item.id} aria-label={i.title} onClick={() => onNav(i.id)}><Img item={i} /></button>)}
        </div>
      </div>
      <aside className="gf-sheet gf-glass">
        {editing ? (
          <EditSheet key={item.id} item={item} folders={folders} tagPool={tagPool} onCancel={() => onEdit(false)} onSave={onSave} />
        ) : (
          <>
            <p className="gf-eyebrow"><i style={{ background: tintOf(item) }} />{typeOf(item).single}</p>
            <h1>{item.title}</h1>
            <code>{item.sceneFilename}</code>
            {isReferenceImage(item) ? <dl className="gf-props">
              <div><dt>File size</dt><dd>{formatBytes(item.c4dSizeBytes)}</dd></div>
              <div><dt>Collection</dt><dd>{folder?.name ?? '—'}</dd></div>
            </dl> : <>
            <div className="gf-actions">
              <button className="gf-btn-white grow" onClick={onOpen}><ExternalLink size={14} />Open in Cinema 4D</button>
              <button className="gf-icon gf-soft" aria-label="Edit" title="Edit (E)" onClick={() => onEdit(true)}><Pencil size={15} /></button>
              <button className="gf-icon gf-soft" aria-label="Show in folder" title="Show in folder" onClick={onReveal}><FolderOpen size={15} /></button>
              <button className="gf-icon gf-soft" aria-label="Export standalone" title="Export standalone project" onClick={onExport}><Download size={15} /></button>
            </div>
            <div className="gf-stats">
              {([['Objects', item.stats?.objectCount], ['Polygons', item.stats?.polygonCount], ['Materials', item.stats?.materialCount], ['Lights', item.stats?.lightCount]] as const).map(([k, v]) => (
                <div key={k}><b>{v == null ? '—' : formatNumber(v)}</b><span>{k}</span></div>
              ))}
            </div>
            <dl className="gf-props">
              {([['Renderer', item.renderer], ['Cinema 4D', item.c4dVersion || '—'], ['Scene size', formatBytes(item.c4dSizeBytes)],
                ['Collection', folder?.name ?? '—'], ['Added', formatRelativeDate(item.createdAt)]] as const).map(([k, v]) => (
                <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
            <h3>Linked files <em>{item.poolAssets.length + item.missingAssets.length}</em></h3>
            <ul className="gf-files">
              {item.missingAssets.map((f) => <li key={f} data-warn><AlertTriangle size={13} /><span>{f}</span><button onClick={onReprocess}>Re-collect</button></li>)}
              {item.poolAssets.slice(0, 4).map((f) => <li key={f.hash}><Link2 size={13} /><span>{f.filename}</span><em>{formatBytes(f.sizeBytes)}</em></li>)}
              {item.poolAssets.length > 4 && <li className="more">+ {item.poolAssets.length - 4} more in the shared pool</li>}
              {!item.poolAssets.length && !item.missingAssets.length && <li className="more">No external files</li>}
            </ul>
            </>}
            {item.notes && <><h3>Notes</h3><p className="gf-notes">{item.notes}</p></>}
            {item.tags.length > 0 && <div className="gf-tags">{item.tags.map((t) => <button key={t} onClick={() => onTag(t)}>{t}</button>)}</div>}
            <button className="gf-pill danger ga-delete" onClick={() => (confirmDelete ? onDelete() : setConfirmDelete(true))} onBlur={() => setConfirmDelete(false)}>
              <Trash2 size={14} />{confirmDelete ? 'Click again to remove' : isReferenceImage(item) ? 'Remove image' : 'Delete scene'}
            </button>
          </>
        )}
      </aside>
    </div>
  );
}

function EditSheet({ item, folders, tagPool, onCancel, onSave }: {
  item: LibraryItem; folders: LibraryFolder[]; tagPool: string[]; onCancel: () => void;
  onSave: (patch: Partial<Pick<LibraryItem, 'title' | 'assetType' | 'folderId' | 'tags' | 'notes'>>) => Promise<void>;
}) {
  const [title, setTitle] = useState(item.title);
  const [type, setType] = useState<AssetType>(item.assetType);
  const [tags, setTags] = useState(item.tags);
  const [folderId, setFolderId] = useState(item.folderId);
  const [notes, setNotes] = useState(item.notes);
  const [draft, setDraft] = useState('');
  const [active, setActive] = useState(0);
  const needle = draft.trim().toLowerCase();
  const suggestions = needle ? tagPool.filter((t) => t.includes(needle) && !tags.includes(t)).slice(0, 4) : [];
  const addTag = (t: string) => { const v = t.trim().toLowerCase(); if (v && !tags.includes(v)) setTags([...tags, v]); setDraft(''); setActive(0); };
  const save = () => void onSave({ title: title.trim() || item.title, assetType: type, tags, folderId, notes });
  const dirty = title !== item.title || type !== item.assetType || folderId !== item.folderId || notes !== item.notes || tags.join() !== item.tags.join();
  return (
    <form className="gf-edit" onSubmit={(e) => { e.preventDefault(); save(); }}
      onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); save(); } if (e.key === 'Escape') { e.stopPropagation(); onCancel(); } }}>
      <p className="gf-eyebrow"><Pencil size={12} />Editing</p>
      <label className="gf-field"><span>Title</span><input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <div className="gf-field"><span>Type</span>
        <div className="gf-seg wide">
          {TYPES.map((t) => <button type="button" key={t.value} aria-pressed={type === t.value} onClick={() => setType(t.value)}><t.Icon size={13} />{t.label}</button>)}
        </div>
      </div>
      <div className="gf-field"><span>Tags</span>
        <div className="gf-tokens">
          {tags.map((t) => <span key={t}>{t}<button type="button" aria-label={`Remove ${t}`} onClick={() => setTags(tags.filter((x) => x !== t))}><X size={11} /></button></span>)}
          <input value={draft} placeholder={tags.length ? '' : 'Add a tag'} aria-label="Add a tag" onChange={(e) => { setDraft(e.target.value); setActive(0); }} onKeyDown={(e) => {
            if (e.key === 'Enter' && draft.trim()) { e.preventDefault(); e.stopPropagation(); addTag(suggestions[active] ?? draft); }
            if (e.key === 'ArrowDown' && suggestions.length) { e.preventDefault(); setActive((a) => Math.min(suggestions.length - 1, a + 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
            if (e.key === 'Backspace' && !draft && tags.length) setTags(tags.slice(0, -1));
            if (e.key === ',') { e.preventDefault(); addTag(draft); }
          }} />
        </div>
        {suggestions.length > 0 && (
          <div className="gf-suggest gf-glass">
            {suggestions.map((s, i) => <button type="button" key={s} data-active={i === active} onMouseEnter={() => setActive(i)} onClick={() => addTag(s)}><Tag size={13} />{s}<em>{i === active ? '↵' : ''}</em></button>)}
          </div>
        )}
      </div>
      <label className="gf-field"><span>Collection</span>
        <span className="gf-selectlike ga-select"><Folder size={14} />
          <select value={folderId ?? ''} onChange={(e) => setFolderId(e.target.value || null)}>
            <option value="">None</option>
            {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
          <ChevronDown size={14} />
        </span>
      </label>
      <label className="gf-field"><span>Notes</span><textarea value={notes} rows={4} placeholder="Lighting notes, client, render settings…" onChange={(e) => setNotes(e.target.value)} /></label>
      <div className="gf-actions end">
        <button type="button" className="gf-pill gf-soft" onClick={onCancel}>Cancel</button>
        <button type="submit" className="gf-btn-white" disabled={!dirty}>Save changes <kbd>Ctrl ↵</kbd></button>
      </div>
    </form>
  );
}

/* ── Command palette ─────────────────────────────────────────── */

type Action = 'import' | 'attention' | 'collections' | 'boards' | 'color' | 'settings' | 'theme';
type Entry = { kind: 'asset'; item: LibraryItem } | { kind: 'tag'; tag: string; n: number } | { kind: 'action'; id: Action; label: string; Icon: typeof Upload; hint?: string };

function SearchPalette({ items, summary, theme, onClose, onOpenItem, onLaunch, onTag, onAction }: {
  items: LibraryItem[]; summary: LibrarySummary; theme: string; onClose: () => void; onOpenItem: (id: string) => void; onLaunch: (id: string) => void;
  onTag: (tag: string) => void; onAction: (a: Action) => void;
}) {
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const needle = q.trim().toLowerCase();
  const actions: Entry[] = ([
    { kind: 'action', id: 'import', label: 'Import .c4d scenes…', Icon: Upload, hint: 'Ctrl I' },
    { kind: 'action', id: 'attention', label: 'Show scenes with missing files', Icon: AlertTriangle, hint: String(summary.missingAssetsCount) },
    { kind: 'action', id: 'collections', label: 'Go to collections', Icon: Folder },
    { kind: 'action', id: 'boards', label: 'Go to boards', Icon: LayoutDashboard },
    { kind: 'action', id: 'color', label: 'Browse by color', Icon: PaletteIcon },
    { kind: 'action', id: 'theme', label: theme === 'light' ? 'Switch to dark' : 'Switch to light', Icon: theme === 'light' ? Moon : Sun },
    { kind: 'action', id: 'settings', label: 'Settings', Icon: Settings, hint: 'Ctrl ,' },
  ] as Entry[]).filter((a) => a.kind === 'action' && (!needle || a.label.toLowerCase().includes(needle)));
  const assets: Entry[] = items
    .filter((i) => !needle || [i.title, i.renderer, i.sceneFilename, i.notes, ...i.tags].some((v) => v.toLowerCase().includes(needle)))
    .slice(0, needle ? 8 : 5).map((item) => ({ kind: 'asset', item }));
  const tags: Entry[] = Object.entries(summary.byTag).filter(([t]) => needle && t.includes(needle)).slice(0, 3).map(([tag, n]) => ({ kind: 'tag', tag, n }));
  const entries = [...assets, ...tags, ...actions];
  const current = entries[Math.min(active, entries.length - 1)];
  const preview = current?.kind === 'asset' ? current.item : (assets[0] as Extract<Entry, { kind: 'asset' }> | undefined)?.item;

  const run = (e: Entry | undefined, launch = false) => {
    if (!e) return;
    if (e.kind === 'asset') (launch ? onLaunch : onOpenItem)(e.item.id);
    else if (e.kind === 'tag') onTag(e.tag);
    else onAction(e.id);
  };

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const row = (e: Entry, i: number) => {
    const on = i === active;
    const common = { key: `${e.kind}-${i}`, 'data-active': on, onMouseEnter: () => setActive(i), onClick: () => run(e) };
    if (e.kind === 'asset') return (
      <button {...common} className="gf-pal-row">
        <span className="gf-pal-thumb"><Img item={e.item} /></span>
        <span className="gf-pal-name"><b>{e.item.title}</b><span>{typeOf(e.item).single} · {e.item.renderer} · {formatBytes(e.item.c4dSizeBytes)}</span></span>
        {on && <span className="gf-pal-keys"><kbd><CornerDownLeft size={11} /></kbd> Details</span>}
      </button>
    );
    if (e.kind === 'tag') return <button {...common} className="gf-pal-row slim"><Tag size={15} /><span className="gf-pal-name"><b>#{e.tag}</b></span><em>{e.n}</em></button>;
    return <button {...common} className="gf-pal-row slim"><e.Icon size={15} /><span className="gf-pal-name"><b>{e.label}</b></span>{e.hint && <em>{e.hint}</em>}</button>;
  };

  let n = -1;
  return (
    <>
      <div className="gf-scrim ga-scrim" onClick={onClose} />
      <div className="gf-palette gf-glass" role="dialog" aria-label="Search">
        <label className="gf-pal-input">
          <Search size={18} />
          <input autoFocus value={q} placeholder="Search scenes, tags and actions" aria-label="Search"
            onChange={(e) => { setQ(e.target.value); setActive(0); }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(entries.length - 1, a + 1)); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
              if (e.key === 'Enter') { e.preventDefault(); run(current, e.ctrlKey || e.metaKey); }
            }} />
          <kbd>Esc</kbd>
        </label>
        <div className="gf-pal-body">
          <div className="gf-pal-list" ref={listRef}>
            {assets.length > 0 && <p className="gf-pal-group">{needle ? 'Scenes' : 'Recent'} <em>{assets.length}</em></p>}
            {assets.map((e) => row(e, ++n))}
            {needle && !assets.length && <p className="gf-pal-empty">No scenes match “{q}”.</p>}
            {tags.length > 0 && <p className="gf-pal-group">Tags</p>}
            {tags.map((e) => row(e, ++n))}
            {actions.length > 0 && <p className="gf-pal-group">Actions</p>}
            {actions.map((e) => row(e, ++n))}
          </div>
          {preview && (
            <div className="gf-pal-preview">
              <div className="gf-pal-img"><Img item={preview} /></div>
              <b>{preview.title}</b>
              <span>{preview.sceneFilename}</span>
              <div className="gf-tags">{preview.tags.map((t) => <span key={t}>{t}</span>)}</div>
              <div className="gf-pal-cta"><kbd>Ctrl</kbd><kbd><CornerDownLeft size={11} /></kbd> Open in Cinema 4D</div>
            </div>
          )}
        </div>
        <div className="gf-pal-foot"><span><kbd>↑</kbd><kbd>↓</kbd> navigate</span><span><kbd>↵</kbd> details</span><span><kbd>Ctrl</kbd><kbd>↵</kbd> open in Cinema 4D</span></div>
      </div>
    </>
  );
}

/* ── Collections ─────────────────────────────────────────────── */

function CollectionsView({ folders, items, summary, onOpen, onCreate, onSmart }: {
  folders: LibraryFolder[]; items: LibraryItem[]; summary: LibrarySummary; onOpen: (id: string) => void; onCreate: (name: string) => void;
  onSmart: (k: 'recent' | 'missing' | 'heavy' | 'nopreview') => void;
}) {
  const [naming, setNaming] = useState<string | null>(null);
  const smart = [
    { k: 'recent' as const, label: 'Recently added', n: items.filter((i) => Date.now() - i.createdAt < 14 * 864e5).length, Icon: Sparkles },
    { k: 'missing' as const, label: 'Missing files', n: summary.missingAssetsCount, Icon: AlertTriangle },
    { k: 'heavy' as const, label: 'Heavy scenes · 100 MB+', n: items.filter((i) => i.c4dSizeBytes > 100 * 1024 * 1024).length, Icon: Download },
    { k: 'nopreview' as const, label: 'No preview', n: summary.noThumbnailCount, Icon: ImagePlus },
  ];
  return (
    <div className="gf-page">
      <div className="ga-pagehead">
        <h1 className="gf-display">Collections</h1>
        <button className="gf-btn-white" onClick={() => setNaming('')}><FolderPlus size={15} />New collection</button>
      </div>
      <div className="gf-smart">
        {smart.map(({ k, label, n, Icon }) => <button key={k} className="gf-glass" onClick={() => onSmart(k)}><Icon size={15} />{label}<em>{n}</em></button>)}
      </div>
      <div className="gf-collections">
        {folders.map((f) => {
          const its = items.filter((i) => i.folderId === f.id);
          return (
            <button key={f.id} className="gf-col" style={{ '--tint': collectionColor(f.color) } as React.CSSProperties} onClick={() => onOpen(f.id)}>
              <span className="gf-mosaic" data-n={Math.min(3, its.length)}>
                {its.length ? its.slice(0, 3).map((i) => <Img key={i.id} item={i} />) : <span className="ga-mosaic-empty"><Folder size={26} strokeWidth={1.3} /></span>}
              </span>
              <span className="gf-col-meta"><b><i />{f.name}</b><span>{its.length} {its.length === 1 ? 'scene' : 'scenes'} · {sizeOf(its)}</span></span>
            </button>
          );
        })}
        {naming !== null ? (
          <form className="gf-col gf-col-new" onSubmit={(e) => { e.preventDefault(); if (naming.trim()) onCreate(naming.trim()); setNaming(null); }}>
            <span className="gf-mosaic ga-naming">
              <FolderPlus size={28} strokeWidth={1.4} />
              <input autoFocus value={naming} placeholder="Collection name" aria-label="Collection name" onChange={(e) => setNaming(e.target.value)} onBlur={() => !naming.trim() && setNaming(null)}
                onKeyDown={(e) => e.key === 'Escape' && setNaming(null)} />
              <span>Press Enter to create</span>
            </span>
          </form>
        ) : (
          <button className="gf-col gf-col-new" onClick={() => setNaming('')}>
            <span className="gf-mosaic"><FolderPlus size={28} strokeWidth={1.4} /><b>New collection</b><span>Select scenes in the library to fill it</span></span>
          </button>
        )}
      </div>
    </div>
  );
}

function CollectionView({ folder, items, grid, onBack, onRename, onDelete, onBoard, onImport }: {
  folder?: LibraryFolder; items: LibraryItem[]; grid: GridProps; onBack: () => void; onRename: (name: string) => void; onDelete: () => void;
  onBoard: (f: LibraryFolder, list: LibraryItem[]) => void; onImport: () => void;
}) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  if (!folder) return <Empty title="This collection no longer exists" body="It may have been deleted." action={<button className="gf-pill gf-soft" onClick={onBack}>Back to collections</button>} />;
  const cover = items.find((i) => i.thumbnailFile);
  const groups = folder.id === 'f-references'
    ? referenceImageGroups.map(({ name, files }) => ({ name, list: items.filter((item) => files.includes(item.sceneFilename)) }))
    : [];
  const ungrouped = groups.length ? items.filter((item) => !groups.some((group) => group.list.includes(item))) : items;
  const itemLabel = groups.length ? 'image' : 'scene';
  return (
    <>
      <section className="gf-banner ga-banner">
        <div className="gf-banner-bg">{cover ? <Img item={cover} /> : <span className="ga-banner-fill" style={{ background: collectionColor(folder.color) }} />}</div>
        <div className="gf-banner-body">
          <p className="gf-crumb"><button onClick={onBack}>Collections</button> <ChevronRight size={13} /> {folder.name}</p>
          {renaming !== null ? (
            <form onSubmit={(e) => { e.preventDefault(); if (renaming.trim()) onRename(renaming.trim()); setRenaming(null); }}>
              <input className="gf-display xl ga-rename" autoFocus value={renaming} aria-label="Collection name" onChange={(e) => setRenaming(e.target.value)}
                onBlur={() => { if (renaming.trim()) onRename(renaming.trim()); setRenaming(null); }} onKeyDown={(e) => e.key === 'Escape' && setRenaming(null)} />
            </form>
          ) : (
            <h1 className="gf-display xl" title="Double-click to rename" onDoubleClick={() => setRenaming(folder.name)}>{folder.name}</h1>
          )}
          <p className="gf-banner-meta">{items.length} {itemLabel}{items.length === 1 ? '' : 's'} · {sizeOf(items)}</p>
          <div className="gf-row">
            <button className="gf-btn-white" disabled={!items.length} onClick={() => onBoard(folder, items)}><LayoutDashboard size={14} />Make a board</button>
            <button className="gf-pill gf-glass" onClick={onImport}><Upload size={14} />Import here</button>
            <button className="gf-pill gf-glass" onClick={() => setRenaming(folder.name)}><Pencil size={14} />Rename</button>
            <button className="gf-pill gf-glass danger" onClick={() => (confirm ? onDelete() : setConfirm(true))} onBlur={() => setConfirm(false)}>
              <Trash2 size={14} />{confirm ? 'Delete collection?' : 'Delete'}
            </button>
          </div>
        </div>
      </section>
      {groups.filter(({ list }) => list.length > 0).map(({ name, list }) => (
        <section className="ga-reference-group" key={name} aria-label={name}>
          <h2>{name}<span>{list.length}</span></h2>
          <Grid {...grid} list={list} className="gf-wall-inset ga-inset" />
        </section>
      ))}
      {ungrouped.length > 0 && <Grid {...grid} list={ungrouped} className="gf-wall-inset ga-inset" />}
      {!items.length && (
        <Empty title="Nothing in here yet" body="Select scenes in the library, then choose Collection → this one. Or drop .c4d files to import straight into it." />
      )}
    </>
  );
}

/* ── By color ────────────────────────────────────────────────── */

function ColorView({ items, tintOf, onOpen }: { items: LibraryItem[]; tintOf: (i?: LibraryItem | null) => string; onOpen: (id: string) => void }) {
  const [band, setBand] = useState<number | null>(null);
  const withPreview = items.filter((i) => i.thumbnailFile);
  const sorted = [...withPreview].sort((a, b) => {
    const x = hsl(tintOf(a)), y = hsl(tintOf(b));
    const gx = x.s < 0.18 ? 1 : 0, gy = y.s < 0.18 ? 1 : 0;
    return gx - gy || (gx ? y.l - x.l : x.h - y.h);
  });
  const visible = band == null ? sorted : sorted.filter((i) => {
    const c = hsl(tintOf(i));
    return band < 0 ? c.s < 0.18 : c.s >= 0.18 && Math.abs(((c.h - band + 540) % 360) - 180) < 30;
  });
  return (
    <div className="gf-page">
      <div className="gf-spectrum-head">
        <h1 className="gf-display">Browse by color</h1>
        <div className="gf-hues gf-glass">
          <button aria-pressed={band == null} onClick={() => setBand(null)}>All</button>
          {Array.from({ length: 12 }, (_, k) => k * 30).map((h) => (
            <button key={h} aria-label={`Hue ${h}°`} aria-pressed={band === h} style={{ background: `hsl(${h} 80% 55%)` }} onClick={() => setBand(band === h ? null : h)} />
          ))}
          <button aria-label="Neutrals" aria-pressed={band === -1} style={{ background: 'linear-gradient(135deg,#fff,#111)' }} onClick={() => setBand(band === -1 ? null : -1)} />
        </div>
      </div>
      {visible.length ? (
        <div className="gf-spectrum">
          {visible.map((i) => (
            <button key={i.id} className="gf-swatch ga-swatch" style={{ '--tint': tintOf(i) } as React.CSSProperties} onClick={() => onOpen(i.id)}>
              <Img item={i} />
              <span>{i.title}<em>{tintOf(i).toUpperCase()}</em></span>
            </button>
          ))}
        </div>
      ) : <Empty title="No scenes in this color" body="Pick another hue, or All." />}
    </div>
  );
}

/* ── Needs attention ─────────────────────────────────────────── */

function AttentionView({ broken, grid, bridge, onReprocess, onReveal, onOpen, onDetails }: {
  broken: LibraryItem[]; grid: GridProps; bridge: BridgeStatus; onReprocess: (ids: string[]) => void; onReveal: (id: string) => void;
  onOpen: (id: string) => void; onDetails: (id: string) => void;
}) {
  const total = broken.reduce((n, i) => n + i.missingAssets.length, 0);
  if (!broken.length) return <Empty title="Everything is linked" body="No scene in the library is missing a texture, cache or reference." />;
  return (
    <div className="gf-split ga-split">
      <Grid {...grid} cols={broken.length > 2 ? 3 : 2} className="gf-wall-repair" />
      <aside className="gf-repair gf-glass">
        <p className="gf-eyebrow warn"><AlertTriangle size={13} />{total} {total === 1 ? 'file' : 'files'} missing in {broken.length} {broken.length === 1 ? 'scene' : 'scenes'}</p>
        <h2>Relink missing files</h2>
        <div className="gf-suggestion" data-off={!bridge.connected}>
          <RefreshCw size={17} />
          <div>
            <b>{bridge.connected ? 'Re-collect with Cinema 4D' : 'Connect Cinema 4D to re-collect'}</b>
            <span>{bridge.connected ? 'Opens each scene and copies what it can find into the shared pool.' : 'Open Cinema 4D with the FileBrowser plugin, then try again.'}</span>
          </div>
          <button className="gf-btn-white" disabled={!bridge.connected} onClick={() => onReprocess(broken.map((i) => i.id))}>Re-collect {broken.length}</button>
        </div>
        {broken.map((i) => (
          <section key={i.id} className="gf-repair-item">
            <header>
              <button className="gf-mini" onClick={() => onDetails(i.id)} aria-label={`${i.title} details`}><Img item={i} /></button>
              <b>{i.title}</b><Status item={i} />
            </header>
            {i.missingAssets.map((f) => <div key={f} className="gf-missing"><code title={f}>{f}</code></div>)}
            <div className="gf-row ga-repair-actions">
              <button className="gf-pill gf-soft" onClick={() => onReveal(i.id)}><FolderOpen size={13} />Show in folder</button>
              <button className="gf-pill gf-soft" onClick={() => onOpen(i.id)}><ExternalLink size={13} />Open to relink</button>
            </div>
          </section>
        ))}
      </aside>
    </div>
  );
}

/* ── Settings ────────────────────────────────────────────────── */

function SettingsSheet({ settings, bridge, onClose, onUpdate, flash }: {
  settings: AppSettings; bridge: BridgeStatus; onClose: () => void; onUpdate: (p: Partial<AppSettings>) => void; flash: (m: string) => void;
}) {
  const api = window.fileBrowser;
  const sections = ['Library', 'Import', 'Cinema 4D', 'Appearance', 'Shortcuts'] as const;
  const [tab, setTab] = useState<typeof sections[number]>('Library');
  const [pool, setPool] = useState<PoolStats | null>(null);
  const [locationError, setLocationError] = useState('');
  const [poolMessage, setPoolMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    setPool(null);
    setPoolMessage('');
    void api.getPoolStats().then((stats) => {
      if (active) setPool(stats);
    }).catch(() => {
      if (active) setPoolMessage('Could not read the texture pool path.');
    });
    return () => { active = false; };
  }, [api, settings.libraryPath]);
  const usedPct = pool && pool.totalBytes ? Math.round(((pool.totalBytes - pool.orphanBytes) / pool.totalBytes) * 100) : 0;
  return (
    <>
      <div className="gf-scrim strong ga-scrim" onClick={onClose} />
      <div className="gf-settings gf-glass" role="dialog" aria-label="Settings">
        <nav>
          {sections.map((s) => <button key={s} aria-pressed={tab === s} onClick={() => setTab(s)}>{s}</button>)}
          <span className="gf-grow" /><span className="gf-ver">FileBrowser</span>
        </nav>
        <div className="gf-settings-body">
          <header><h2>{tab}</h2><button className="gf-icon gf-soft" aria-label="Close settings" onClick={onClose}><X size={15} /></button></header>
          {tab === 'Library' && (
            <>
              <section className="ga-library-location" aria-label="Library location">
                <b>Library folder</b>
                <div className="ga-location-field">
                  <code>{settings.libraryPath || 'Not set'}</code>
                  <div className="ga-location-actions">
                    <button className="gf-pill gf-soft" disabled={!settings.libraryPath} aria-label="Copy library path"
                      onClick={async () => {
                        try {
                          await api.copyToClipboard(settings.libraryPath);
                          flash('Library path copied');
                        } catch {
                          flash('Could not copy library path');
                        }
                      }}><Clipboard size={14} />Copy</button>
                    <button className="gf-pill gf-soft" onClick={async () => {
                      const folder = await api.pickDirectory(settings.libraryPath);
                      if (folder) {
                        setLocationError('');
                        onUpdate({ libraryPath: folder });
                      }
                    }}><FolderOpen size={14} />Browse…</button>
                    <button className="gf-pill gf-soft" disabled={!settings.libraryPath} onClick={async () => {
                      setLocationError('');
                      try {
                        const result = await api.openLibraryFolder();
                        if (!result.ok) setLocationError(result.error || 'Could not open the library folder.');
                      } catch {
                        setLocationError('Could not open the library folder.');
                      }
                    }}><ExternalLink size={14} />Open folder</button>
                  </div>
                </div>
                {locationError
                  ? <p role="status">{locationError}</p>
                  : <p>Choose a Dropbox folder to share the library with your team.</p>}
              </section>
              <section className="ga-library-location ga-pool-settings" aria-label="Shared texture pool">
                <b>Shared texture pool</b>
                <div className="ga-location-field">
                  <code>{pool?.poolPath || (poolMessage ? 'Unavailable' : 'Loading…')}</code>
                  <div className="ga-location-actions">
                    <button className="gf-pill gf-soft" disabled={!pool?.poolPath} aria-label="Copy texture pool path"
                      onClick={async () => {
                        if (!pool?.poolPath) return;
                        try {
                          await api.copyToClipboard(pool.poolPath);
                          setPoolMessage('Texture pool path copied.');
                        } catch {
                          setPoolMessage('Could not copy the texture pool path.');
                        }
                      }}><Clipboard size={14} />Copy</button>
                    <button className="gf-pill gf-soft" disabled={!pool?.poolPath} aria-label="Open texture pool folder"
                      onClick={async () => {
                        setPoolMessage('');
                        try {
                          const result = await api.openTexturePool();
                          if (!result.ok) setPoolMessage(result.error || 'Could not open the texture pool folder.');
                        } catch {
                          setPoolMessage('Could not open the texture pool folder.');
                        }
                      }}><ExternalLink size={14} />Open folder</button>
                  </div>
                </div>
                {poolMessage && <p role="status">{poolMessage}</p>}
                {pool && (
                  <div className="gf-storage">
                    <div className="gf-storage-head"><b>{formatBytes(pool.totalBytes)}</b><span>{formatNumber(pool.totalFiles)} files</span></div>
                    <div className="gf-meter"><i style={{ width: `${usedPct}%`, background: '#fff' }} /><i style={{ width: `${100 - usedPct}%`, background: '#f59e0b' }} /></div>
                    <div className="gf-legend"><span><i style={{ background: '#fff' }} />Used by scenes<em>{formatNumber(pool.referencedFiles)}</em></span><span><i style={{ background: '#f59e0b' }} />Unused<em>{formatNumber(pool.orphanFiles)} · {formatBytes(pool.orphanBytes)}</em></span></div>
                  </div>
                )}
                <div className="gf-set-row"><div><b>Clean unused pool files</b><span>Removes textures no scene references any more</span></div>
                  <button className="gf-pill gf-soft" disabled={busy || !pool?.orphanFiles} onClick={async () => { setBusy(true); const r = await api.cleanPool(); setPool(r.stats); setBusy(false); flash(`Removed ${r.removedFiles} files · ${formatBytes(r.reclaimedBytes)} freed`); }}>Clean up…</button></div>
              </section>
              <div className="gf-set-row"><div><b>Rebuild index</b><span>Rescans the library folder if something looks out of date</span></div>
                <button className="gf-pill gf-soft" disabled={busy} onClick={async () => { setBusy(true); const r = await api.rebuildIndex(); setBusy(false); flash(`Indexed ${r.itemCount} scenes`); }}>Rebuild</button></div>
            </>
          )}
          {tab === 'Import' && (
            <>
              <div className="gf-set-row"><div><b>Skip caches larger than the limit</b><span>Alembic and VDB caches above it stay where they are</span></div><Switch label="Skip large caches" on={settings.skipLargeCaches} onChange={(v) => onUpdate({ skipLargeCaches: v })} /></div>
              <div className="gf-set-row"><div><b>Size limit</b><span>Files above this are linked instead of copied</span></div>
                <div className="gf-seg wide ga-seg-auto">{[250, 500, 1000, 2000].map((mb) => <button key={mb} aria-pressed={settings.maxAssetSizeMB === mb} onClick={() => onUpdate({ maxAssetSizeMB: mb })}>{mb >= 1000 ? `${mb / 1000} GB` : `${mb} MB`}</button>)}</div></div>
            </>
          )}
          {tab === 'Cinema 4D' && (
            <>
              <div className="gf-set-row"><div><b>Connection</b><span>{bridge.connected ? `Cinema 4D ${bridge.c4dVersion ?? ''} is running with the plugin` : 'Cinema 4D isn’t running, or the plugin isn’t loaded'}</span></div><span className="gf-bridge ga-bridge" data-on={bridge.connected}><i />{bridge.connected ? 'Connected' : 'Offline'}</span></div>
              <div className="gf-set-row"><div><b>FileBrowser plugin</b><span>{bridge.pluginInstalled ? `Installed in ${bridge.pluginInstalledPath}` : 'Collects textures and renders previews for you'}</span></div>
                <button className={bridge.pluginInstalled ? 'gf-pill gf-soft' : 'gf-btn-white'} onClick={async () => { const r = await api.installC4dPlugin(); if (r.ok) flash('Plugin installed — restart Cinema 4D'); else if (r.error) flash(r.error); }}>{bridge.pluginInstalled ? 'Reinstall' : 'Install plugin'}</button></div>
              <div className="gf-set-row"><div><b>Plugins folder</b><span>Where Cinema 4D looks for plugins</span></div><code>{settings.c4dPluginsPath || 'Not set'}</code>
                <button className="gf-pill gf-soft" onClick={async () => { const d = await api.pickDirectory(settings.c4dPluginsPath); if (d) onUpdate({ c4dPluginsPath: d }); }}>Change…</button></div>
            </>
          )}
          {tab === 'Appearance' && (
            <>
              <div className="gf-set-row"><div><b>Theme</b><span>Dark keeps renders the brightest thing on screen</span></div>
                <div className="gf-seg wide ga-seg-auto">
                  <button aria-pressed={settings.theme !== 'light'} onClick={() => onUpdate({ theme: 'dark' })}><Moon size={13} />Dark</button>
                  <button aria-pressed={settings.theme === 'light'} onClick={() => onUpdate({ theme: 'light' })}><Sun size={13} />Light</button>
                </div></div>
              <div className="gf-set-row"><div><b>Tile size</b><span>How many renders fit across the wall</span></div>
                <div className="gf-seg wide ga-seg-auto">
                  {THUMBNAIL_SIZES.slice().reverse().map(([l, v]) => <button key={l} aria-pressed={colsFor(settings.cardSize) === colsFor(v)} onClick={() => onUpdate({ cardSize: v })}>{l}</button>)}
                </div></div>
            </>
          )}
          {tab === 'Shortcuts' && (
            <dl className="ga-keys">
              {([
                ['Search and actions', 'Ctrl K'], ['Import scenes', 'Ctrl I'], ['Settings', 'Ctrl ,'], ['Quick look (hover)', 'Space'], ['Navigator / inspector', '[  ]'], ['Hide both panels', '\\'], ['Thumbnail size', '− / +'], ['Reset thumbnail size', '0'], ['Open details', 'Enter'], ['Edit details', 'E'],
                ['Previous / next', '← →'], ['Select several', 'Ctrl click'], ['Select a range', 'Shift click'], ['Select all', 'Ctrl A'],
                ['Paste a preview', 'Ctrl V'], ['Delete scene', 'Delete'], ['Board: note / pan / select', 'N  H  V'], ['Board: undo', 'Ctrl Z'],
              ] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v.split('  ').map((x) => <kbd key={x}>{x}</kbd>)}</dd></div>)}
            </dl>
          )}
        </div>
      </div>
    </>
  );
}

/* ── Import drop + first run ─────────────────────────────────── */

function DropOverlay({ count, folders, folderId, setFolderId, skipLarge, setSkipLarge }: {
  count: number; folders: LibraryFolder[]; folderId: string | null; setFolderId: (id: string | null) => void; skipLarge: boolean; setSkipLarge: (v: boolean) => void;
}) {
  return (
    <>
      <div className="gf-scrim strong ga-scrim" />
      <div className="gf-dropframe" />
      <div className="gf-drop gf-glass ga-drop">
        <span className="gf-drop-icon"><Upload size={26} strokeWidth={1.6} /></span>
        <h2>Drop to import {count} {count === 1 ? 'file' : 'files'}</h2>
        <p>Textures are copied once into the shared pool and deduplicated. Previews render in Cinema 4D when it’s running.</p>
        <div className="gf-drop-opts">
          <label><Switch label="Skip large caches" on={skipLarge} onChange={setSkipLarge} />Skip caches over the size limit</label>
        </div>
        <div className="gf-drop-target">Into
          <span className="gf-selectlike ga-select"><Folder size={14} />
            <select value={folderId ?? ''} onChange={(e) => setFolderId(e.target.value || null)}>
              <option value="">Library</option>
              {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
            <ChevronDown size={14} />
          </span>
        </div>
      </div>
    </>
  );
}

function Welcome({ items, settings, bridge, onFolder, onPlugin, onImport, onDone }: {
  items: LibraryItem[]; settings: AppSettings; bridge: BridgeStatus; onFolder: () => void; onPlugin: () => void; onImport: () => void; onDone: () => void;
}) {
  const steps = [
    { label: 'Choose a library folder', done: !!settings.libraryPath, detail: settings.libraryPath || 'A Dropbox folder works well for teams.', action: <button className="gf-pill gf-soft" onClick={onFolder}>{settings.libraryPath ? 'Change…' : 'Choose…'}</button> },
    { label: 'Connect Cinema 4D', done: bridge.pluginInstalled, detail: bridge.pluginInstalled ? `Plugin installed${bridge.connected ? ' · connected' : ''}` : 'Installs a small plugin so previews and textures are collected for you.', action: <button className="gf-btn-white" onClick={onPlugin}>Install plugin</button> },
    { label: 'Import your first scenes', done: items.length > 0, detail: 'Drop .c4d files anywhere, or pick them.', action: <button className="gf-btn-white" onClick={onImport}><Upload size={14} />Import scenes</button> },
  ];
  const activeIdx = steps.findIndex((s) => !s.done);
  return (
    <div className="gf-onboard ga-welcome">
      <div className="gf-mosaic-bg">{[...items, ...items, ...items].filter((i) => i.thumbnailFile).slice(0, 42).map((i, n) => <Img key={`${i.id}-${n}`} item={i} />)}</div>
      <div className="gf-onboard-scrim" />
      <div className="gf-onboard-card gf-glass">
        <span className="gf-mark lg" />
        <h1>Your Cinema 4D scenes,<br />as a gallery.</h1>
        <p>FileBrowser keeps every scene, texture and preview in one place — shared safely over Dropbox.</p>
        <ol className="gf-steps">
          {steps.map((s, n) => {
            const state = s.done ? 'done' : n === activeIdx ? 'active' : 'todo';
            return (
              <li key={s.label} data-state={state}>
                <span className="gf-step-n">{s.done ? <Check size={13} strokeWidth={3} /> : n + 1}</span>
                <div><b>{s.label}</b><span>{s.detail}</span>{state === 'active' && <div className="ga-step-action">{s.action}</div>}</div>
              </li>
            );
          })}
        </ol>
        <div className="gf-actions between">
          <button className="gf-link" onClick={onDone}>{activeIdx === -1 ? '' : 'Skip for now'}</button>
          {activeIdx === -1 ? <button className="gf-btn-white" onClick={onDone}>Open the library</button> : <span>Step {activeIdx + 1} of 3</span>}
        </div>
      </div>
    </div>
  );
}
