import React, { useEffect, useId, useMemo, useReducer, useState } from 'react';
import {
  AlertTriangle, Check, ChevronRight, ClipboardPaste, Database, Download, ExternalLink, FolderOpen, FolderPlus, Hash, ImageOff,
  Images, Maximize2, Plus, Replace, Search, Tag, Trash2, Weight, X,
} from 'lucide-react';
import type { LibraryFolder, LibraryItem, LibrarySummary, QueryFilters } from '../types';
import { formatBytes, formatNumber, formatRelativeDate, getThumbUrl } from '../utils/format';
import { Img, TYPES, collectionColor, countLabel, isReferenceImage, typeOf } from './ui';

/* ── Scopes the navigator can apply on top of the query filters ── */

export type Extra = 'unfiled' | 'untagged' | 'heavy' | null;
const HEAVY = 100 * 1024 * 1024;
export const extraMatch = (extra: Extra) => (i: LibraryItem) =>
  extra === 'unfiled' ? !i.folderId : extra === 'untagged' ? i.tags.length === 0 : extra === 'heavy' ? i.c4dSizeBytes >= HEAVY : true;

const BASE: Partial<QueryFilters> = { smartView: 'all', folderId: null, tag: null, renderer: 'all' };
const SECTION_DEFAULTS = { collections: true, renderers: true, tags: true };
const SECTION_STORAGE = 'filebrowser.navigatorSections';

/* ── Left: navigator ─────────────────────────────────────────── */

export function Navigator({ open, items, summary, folders, filters, setFilters, extra, setExtra, libraryName, onCreateCollection }: {
  open: boolean; items: LibraryItem[]; summary: LibrarySummary; folders: LibraryFolder[];
  filters: QueryFilters; setFilters: React.Dispatch<React.SetStateAction<QueryFilters>>;
  extra: Extra; setExtra: (e: Extra) => void; libraryName: string; onCreateCollection: (name: string) => void;
}) {
  const [find, setFind] = useState('');
  const [adding, setAdding] = useState(false);
  const [allTags, setAllTags] = useState(false);
  const [sections, setSections] = useState(() => {
    try {
      return { ...SECTION_DEFAULTS, ...JSON.parse(localStorage.getItem(SECTION_STORAGE) ?? '{}') } as typeof SECTION_DEFAULTS;
    } catch {
      return SECTION_DEFAULTS;
    }
  });
  useEffect(() => {
    localStorage.setItem(SECTION_STORAGE, JSON.stringify(sections));
  }, [sections]);
  const toggleSection = (section: keyof typeof SECTION_DEFAULTS) =>
    setSections((current) => ({ ...current, [section]: !current[section] }));
  const { collections: collectionsOpen, renderers: renderersOpen, tags: tagsOpen } = sections;
  const collectionsId = useId();
  const renderersId = useId();
  const tagsId = useId();
  const q = find.trim().toLowerCase();
  const hit = (s: string) => !q || s.toLowerCase().includes(q);

  const apply = (patch: Partial<QueryFilters>, nextExtra: Extra = null) => {
    setFilters((f) => ({ ...f, ...BASE, ...patch }));
    setExtra(nextExtra);
  };
  const plain = !filters.folderId && !filters.tag && (filters.renderer ?? 'all') === 'all' && (filters.smartView ?? 'all') === 'all';
  const isOn = (kind: string, value?: string) => {
    if (kind === 'all') return plain && !extra;
    if (kind === 'unfiled' || kind === 'untagged' || kind === 'heavy') return plain && extra === kind;
    if (kind === 'missing') return filters.smartView === 'missing_assets';
    if (kind === 'nopreview') return filters.smartView === 'no_thumbnail';
    if (kind === 'folder') return filters.folderId === value;
    if (kind === 'tag') return filters.tag === value;
    if (kind === 'renderer') return filters.renderer === value;
    return false;
  };

  const count = (fn: (i: LibraryItem) => boolean) => items.filter(fn).length;
  const library: [string, string, React.ReactNode, number, () => void][] = [
    ['all', items.some(isReferenceImage) ? 'All items' : 'All scenes', <Images size={15} />, items.length, () => apply({})],
    ['unfiled', 'No collection', <FolderOpen size={15} />, count((i) => !i.folderId), () => apply({}, 'unfiled')],
    ['untagged', 'Untagged', <Tag size={15} />, count((i) => !i.tags.length), () => apply({}, 'untagged')],
    ['heavy', 'Heavy · 100 MB+', <Weight size={15} />, count((i) => i.c4dSizeBytes >= HEAVY), () => apply({}, 'heavy')],
    ['nopreview', 'No preview', <ImageOff size={15} />, count((i) => !i.thumbnailFile), () => apply({ smartView: 'no_thumbnail' })],
    ['missing', 'Missing files', <AlertTriangle size={15} />, count((i) => i.missingAssets.length > 0), () => apply({ smartView: 'missing_assets' })],
  ];
  const renderers = useMemo(() => {
    const m = new Map<string, number>();
    items.forEach((i) => { if (i.renderer) m.set(i.renderer, (m.get(i.renderer) ?? 0) + 1); });
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [items]);
  const tags = Object.entries(summary.byTag).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).filter(([t]) => hit(t));
  const activeCollection = folders.find((folder) => folder.id === filters.folderId)?.name;
  const activeRenderer = filters.renderer === 'all' ? null : filters.renderer;
  const activeFilter = (name: string) => (
    <span className="ga-sec-active" title={`Active filter: ${name}`}>{name}</span>
  );

  const row = (key: string, on: boolean, icon: React.ReactNode, label: string, n: number, onClick: () => void, warn = false) => (
    <button key={key} className="ga-navrow" aria-pressed={on} data-warn={warn && n > 0} onClick={onClick}>
      {icon}<span>{label}</span><em>{n}</em>
    </button>
  );

  return (
    <aside className="ga-side ga-side-left gf-glass" aria-label="Library navigator" data-open={open} inert={!open}>
      <div className="ga-side-head">
        <span className="gf-mark" />
        <div><b>{libraryName}</b><span>{countLabel(items)} · {formatBytes(items.reduce((n, i) => n + i.c4dSizeBytes, 0))}</span></div>
      </div>
      <div className="ga-side-scroll">
        <div className="ga-navlist">
          {library.filter(([, label]) => hit(label)).map(([k, label, icon, n, fn]) => row(k, isOn(k), icon, label, n, fn, k === 'missing'))}
        </div>

        <div className="ga-sec">
          <button className="ga-sec-toggle" aria-expanded={collectionsOpen} aria-controls={collectionsId}
            onClick={() => toggleSection('collections')}>
            <ChevronRight size={13} aria-hidden="true" />Collections <em>{folders.length}</em>
            {!collectionsOpen && activeCollection && activeFilter(activeCollection)}
          </button>
          <button aria-label="New collection" title="New collection" onClick={() => { setSections((open) => ({ ...open, collections: true })); setAdding(true); }}><Plus size={13} /></button>
        </div>
        <div className="ga-navlist" id={collectionsId} hidden={!collectionsOpen}>
          {adding && (
            <form className="ga-navnew" onSubmit={(e) => {
              e.preventDefault();
              const name = new FormData(e.currentTarget).get('name')?.toString().trim();
              if (name) onCreateCollection(name);
              setAdding(false);
            }}>
              <FolderPlus size={15} />
              <input name="name" autoFocus placeholder="Collection name" onBlur={() => setAdding(false)} onKeyDown={(e) => e.key === 'Escape' && setAdding(false)} />
            </form>
          )}
          {folders.filter((f) => hit(f.name)).map((f) => row(f.id, isOn('folder', f.id),
            <i className="ga-navdot" style={{ background: collectionColor(f.color) }} />, f.name, count((i) => i.folderId === f.id), () => apply({ folderId: f.id })))}
        </div>

        <div className="ga-sec">
          <button className="ga-sec-toggle" aria-expanded={renderersOpen} aria-controls={renderersId}
            onClick={() => toggleSection('renderers')}>
            <ChevronRight size={13} aria-hidden="true" />Renderers
            {!renderersOpen && activeRenderer && activeFilter(activeRenderer)}
          </button>
        </div>
        <div className="ga-navlist" id={renderersId} hidden={!renderersOpen}>
          {renderers.filter(([r]) => hit(r)).map(([r, n]) => row(r, isOn('renderer', r), <Database size={15} />, r, n, () => apply({ renderer: r })))}
        </div>

        <div className="ga-sec">
          <button className="ga-sec-toggle" aria-expanded={tagsOpen} aria-controls={tagsId}
            onClick={() => toggleSection('tags')}>
            <ChevronRight size={13} aria-hidden="true" />Tags <em>{Object.keys(summary.byTag).length}</em>
            {!tagsOpen && filters.tag && activeFilter(filters.tag)}
          </button>
          {tagsOpen && !q && tags.length > 14 && <button className="ga-sec-link" onClick={() => setAllTags((v) => !v)}>{allTags ? 'Less' : 'All'}</button>}
        </div>
        <div className="ga-tagcloud" id={tagsId} hidden={!tagsOpen}>
          {(allTags || q ? tags : tags.slice(0, 14)).map(([t, n]) => (
            <button key={t} className="ga-tagchip" aria-pressed={isOn('tag', t)} onClick={() => (isOn('tag', t) ? apply({}) : apply({ tag: t }))}>
              {t}<em>{n}</em>
            </button>
          ))}
        </div>
      </div>
      <label className="ga-side-find">
        <Search size={14} />
        <input placeholder="Filter navigator" value={find} onChange={(e) => {
          const value = e.target.value;
          if (value.trim() && !q) setSections(SECTION_DEFAULTS);
          setFind(value);
        }} onKeyDown={(e) => e.key === 'Escape' && setFind('')} />
        {find && <button aria-label="Clear" onClick={() => setFind('')}><X size={13} /></button>}
      </label>
    </aside>
  );
}

/* ── Palette: a few distinct colors per preview ──────────────── */

const paletteCache = new Map<string, string[]>();
const paletteSubs = new Set<() => void>();
const hex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

function samplePalette(item: LibraryItem) {
  const key = `${item.id}:${item.thumbnailUpdatedAt}`;
  if (!item.thumbnailFile || paletteCache.has(key)) return;
  paletteCache.set(key, []);
  const url = getThumbUrl(item.id, item.thumbnailUpdatedAt);
  const img = new Image();
  if (!url.startsWith('fb-thumb:')) img.crossOrigin = 'anonymous';
  img.onload = () => {
    try {
      const s = 48;
      const c = document.createElement('canvas');
      c.width = s; c.height = s;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, s, s);
      const d = ctx.getImageData(0, 0, s, s).data;
      const buckets = new Map<number, [number, number, number, number]>();
      for (let p = 0; p < d.length; p += 4) {
        const k = ((d[p] >> 4) << 8) | ((d[p + 1] >> 4) << 4) | (d[p + 2] >> 4);
        const b = buckets.get(k) ?? [0, 0, 0, 0];
        b[0] += d[p]; b[1] += d[p + 1]; b[2] += d[p + 2]; b[3] += 1;
        buckets.set(k, b);
      }
      const picks: number[][] = [];
      for (const [r, g, b, n] of [...buckets.values()].sort((x, y) => y[3] - x[3])) {
        const rgb = [r / n, g / n, b / n];
        if (picks.every((q) => Math.hypot(q[0] - rgb[0], q[1] - rgb[1], q[2] - rgb[2]) > 56)) picks.push(rgb);
        if (picks.length === 7) break;
      }
      // Darkest to lightest reads like a swatch strip.
      picks.sort((x, y) => (x[0] * 0.3 + x[1] * 0.59 + x[2] * 0.11) - (y[0] * 0.3 + y[1] * 0.59 + y[2] * 0.11));
      paletteCache.set(key, picks.map(([r, g, b]) => hex(r, g, b)));
      paletteSubs.forEach((fn) => fn());
    } catch { /* tainted canvas: no palette */ }
  };
  img.src = url;
}

function usePalette(item: LibraryItem | null) {
  const [, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => { paletteSubs.add(bump); return () => { paletteSubs.delete(bump); }; }, []);
  useEffect(() => { if (item) samplePalette(item); }, [item]);
  return item ? paletteCache.get(`${item.id}:${item.thumbnailUpdatedAt}`) ?? [] : [];
}

/* ── Right: inspector ────────────────────────────────────────── */

type Patch = Partial<Pick<LibraryItem, 'title' | 'assetType' | 'folderId' | 'tags' | 'notes'>>;

export function Inspector({ open, item, picked, items, folders, tagPool, libraryName, tintOf, onUpdate, onOpen, onExport, onReveal, onDelete, onPaste, onPickImage, onDetails, onCopy, onTag }: {
  open: boolean;
  item: LibraryItem | null; picked: LibraryItem[]; items: LibraryItem[]; folders: LibraryFolder[]; tagPool: string[]; libraryName: string;
  tintOf: (i?: LibraryItem | null) => string;
  onUpdate: (id: string, patch: Patch) => void; onOpen: (ids: string[]) => void; onExport: (id: string) => void; onReveal: (id: string) => void;
  onDelete: (ids: string[]) => void; onPaste: (id: string) => void; onPickImage: (id: string) => void; onDetails: (id: string) => void;
  onCopy: (hex: string) => void; onTag: (tag: string) => void;
}) {
  // One panel frame for every state, so its entrance plays when the panel opens, not on each new selection.
  return (
    <aside className="ga-side ga-side-right gf-glass" aria-label="Inspector" data-open={open} inert={!open}>
      {picked.length > 1 ? <MultiInspector items={picked} onOpen={onOpen} onDelete={onDelete} />
        : !item ? <LibraryInspector items={items} libraryName={libraryName} tintOf={tintOf} />
          : <SceneInspector key={item.id} item={item} folders={folders} tagPool={tagPool}
            onUpdate={(p) => onUpdate(item.id, p)} onOpen={() => onOpen([item.id])} onExport={() => onExport(item.id)} onReveal={() => onReveal(item.id)}
            onDelete={() => onDelete([item.id])} onPaste={() => onPaste(item.id)} onPickImage={() => onPickImage(item.id)}
            onDetails={() => onDetails(item.id)} onCopy={onCopy} onTag={onTag} />}
    </aside>
  );
}

function SceneInspector({ item, folders, tagPool, onUpdate, onOpen, onExport, onReveal, onDelete, onPaste, onPickImage, onDetails, onCopy, onTag }: {
  item: LibraryItem; folders: LibraryFolder[]; tagPool: string[]; onUpdate: (p: Patch) => void;
  onOpen: () => void; onExport: () => void; onReveal: () => void; onDelete: () => void; onPaste: () => void; onPickImage: () => void;
  onDetails: () => void; onCopy: (hex: string) => void; onTag: (tag: string) => void;
}) {
  const [title, setTitle] = useState(item.title);
  const [notes, setNotes] = useState(item.notes);
  const [tagDraft, setTagDraft] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [dimensions, setDimensions] = useState('');
  const image = isReferenceImage(item);
  const palette = usePalette(item);
  useEffect(() => setTitle(item.title), [item.title]);
  useEffect(() => setNotes(item.notes), [item.notes]);

  const addTag = () => {
    const t = tagDraft.trim().toLowerCase();
    if (t && !item.tags.includes(t)) onUpdate({ tags: [...item.tags, t] });
    setTagDraft('');
  };
  const s = item.stats;
  const missing = item.missingAssets;

  return (
    <>
      <div className="ga-side-scroll ga-insp">
        <figure className="ga-insp-media">
          <button className="ga-insp-img" onClick={onDetails} aria-label="Open details"><Img item={item} onLoad={(e) => {
            if (image) setDimensions(`${e.currentTarget.naturalWidth} × ${e.currentTarget.naturalHeight}`);
          }} /></button>
          <span className="ga-insp-badge">{typeOf(item).single}</span>
          {!image && <div className="ga-insp-media-actions">
            <button onClick={onPaste} title="Paste a preview from the clipboard (Ctrl V)"><ClipboardPaste size={13} />Paste</button>
            <button onClick={onPickImage} title="Replace the preview image"><Replace size={13} />Replace</button>
            <button onClick={onDetails} aria-label="Open details" title="Details (Enter)"><Maximize2 size={13} /></button>
          </div>}
        </figure>

        {palette.length > 0 && (
          <div className="ga-swatches" aria-label="Palette">
            {palette.map((c) => <button key={c} style={{ background: c }} title={`Copy ${c}`} aria-label={`Copy ${c}`} onClick={() => onCopy(c.toUpperCase())} />)}
          </div>
        )}

        <div className="ga-insp-head">
          <input className="ga-insp-title" value={title} aria-label="Title" onChange={(e) => setTitle(e.target.value)}
            onBlur={() => { const t = title.trim(); if (t && t !== item.title) onUpdate({ title: t }); else setTitle(item.title); }}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setTitle(item.title); e.currentTarget.blur(); } }} />
          <span className="ga-insp-sub"><code>{item.sceneFilename}</code> · Added {formatRelativeDate(item.createdAt)}</span>
        </div>

        {image ? <div className="ga-insp-actions">
          <button className="gf-btn-white" onClick={onDetails}><Maximize2 size={14} />View image</button>
        </div> : <div className="ga-insp-actions">
          <button className="gf-btn-white" onClick={onOpen}><ExternalLink size={14} />Open in C4D</button>
          <button className="gf-pill gf-soft" onClick={onExport}><Download size={14} />Export copy</button>
        </div>}

        <div className="ga-row2">
          {!image && <label className="ga-field"><span>Type</span>
            <select className="ga-input" value={item.assetType} onChange={(e) => onUpdate({ assetType: e.target.value as LibraryItem['assetType'] })}>
              {TYPES.map((t) => <option key={t.value} value={t.value}>{t.single}</option>)}
            </select>
          </label>}
          <label className="ga-field"><span>Collection</span>
            <select className="ga-input" value={item.folderId ?? ''} onChange={(e) => onUpdate({ folderId: e.target.value || null })}>
              <option value="">None</option>
              {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </label>
        </div>

        <div className="ga-field"><span>Tags</span>
          <div className="ga-tags">
            {item.tags.map((t) => (
              <span key={t} className="ga-tag">
                <button className="ga-tag-name" title={`Show scenes tagged “${t}”`} onClick={() => onTag(t)}>{t}</button>
                <button aria-label={`Remove ${t}`} onClick={() => onUpdate({ tags: item.tags.filter((x) => x !== t) })}><X size={11} /></button>
              </span>
            ))}
            <span className="ga-tag-add">
              <Hash size={12} />
              <input list="ga-tagpool" placeholder="Add tag" value={tagDraft} aria-label="Add tag" onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag(); } }} onBlur={addTag} />
            </span>
            <datalist id="ga-tagpool">{tagPool.filter((t) => !item.tags.includes(t)).map((t) => <option key={t} value={t} />)}</datalist>
          </div>
        </div>

        <label className="ga-field">
          <span>Notes</span>
          <textarea className="ga-input ga-notes" rows={3} placeholder="Add notes…" value={notes}
            onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== item.notes && onUpdate({ notes })} />
        </label>

        {image ? <div className="ga-field"><span>Image info</span>
          <dl className="ga-stats">
            <div><dt>Dimensions</dt><dd>{dimensions || '—'}</dd></div>
            <div><dt>File size</dt><dd>{formatBytes(item.c4dSizeBytes)}</dd></div>
          </dl>
        </div> : <>
        <div className="ga-field"><span>Scene info</span>
          <dl className="ga-stats">
            <div><dt>Renderer</dt><dd>{item.renderer}</dd></div>
            <div><dt>File size</dt><dd>{formatBytes(item.c4dSizeBytes)}</dd></div>
            <div><dt>Polygons</dt><dd>{s ? formatNumber(s.polygonCount) : '—'}</dd></div>
            <div><dt>Objects</dt><dd>{s ? formatNumber(s.objectCount) : '—'}</dd></div>
            <div><dt>Materials</dt><dd>{s?.materialCount ?? '—'}</dd></div>
            <div><dt>Lights</dt><dd>{s?.lightCount ?? '—'}</dd></div>
            <div><dt>Frames</dt><dd>{s ? `${s.minFrame}–${s.maxFrame} @ ${s.fps}` : '—'}</dd></div>
            <div><dt>C4D</dt><dd>{item.c4dVersion || '—'}</dd></div>
          </dl>
        </div>

        <div className="ga-field"><span>Shared pool <em>{item.poolAssets.length}</em>{item.dedupSavedBytes > 0 && <em className="ga-saved">· saved {formatBytes(item.dedupSavedBytes)}</em>}</span>
          <ul className="ga-pool">
            {missing.map((m) => <li key={m} data-warn="true"><AlertTriangle size={12} /><code>{m}</code><em>missing</em></li>)}
            {item.poolAssets.map((a) => <li key={a.hash + a.filename}><Check size={12} /><code>{a.filename}</code><em>{formatBytes(a.sizeBytes)}</em></li>)}
            {!missing.length && !item.poolAssets.length && <li className="ga-pool-empty">No linked textures</li>}
          </ul>
        </div>
        </>}
      </div>
      <div className="ga-side-foot">
        {!image && <button className="gf-pill" onClick={onReveal}><FolderOpen size={14} />Show in folder</button>}
        <button className="gf-pill ga-danger" data-confirm={confirm} onClick={() => (confirm ? onDelete() : setConfirm(true))} onBlur={() => setConfirm(false)}>
          <Trash2 size={14} />{confirm ? 'Remove item?' : 'Delete'}
        </button>
      </div>
    </>
  );
}

function MultiInspector({ items, onOpen, onDelete }: { items: LibraryItem[]; onOpen: (ids: string[]) => void; onDelete: (ids: string[]) => void }) {
  const [confirm, setConfirm] = useState(false);
  const ids = items.map((i) => i.id);
  const counts = new Map<string, number>();
  items.forEach((i) => { const t = typeOf(i).single; counts.set(t, (counts.get(t) ?? 0) + 1); });
  const byType = [...counts];
  const noun = items.every(isReferenceImage) ? 'images' : items.some(isReferenceImage) ? 'items' : 'scenes';
  return (
    <>
      <div className="ga-side-scroll ga-insp">
        <div className="ga-stack">{items.slice(0, 4).map((i, n) => <span key={i.id} style={{ '--n': n } as React.CSSProperties}><Img item={i} /></span>)}</div>
        <div className="ga-insp-head center">
          <b className="ga-insp-title static">{items.length} {noun} selected</b>
          <span className="ga-insp-sub">{formatBytes(items.reduce((n, i) => n + i.c4dSizeBytes, 0))} · {byType.map(([t, n]) => `${n} ${t.toLowerCase()}`).join(' · ')}</span>
        </div>
        <div className="ga-insp-actions">
          <button className="gf-btn-white" onClick={() => onOpen(ids)}><ExternalLink size={14} />Open all</button>
        </div>
        <ul className="ga-pool ga-picked">
          {items.map((i) => <li key={i.id}><span className="ga-picked-thumb"><Img item={i} /></span><b>{i.title}</b><em>{formatBytes(i.c4dSizeBytes)}</em></li>)}
        </ul>
        <p className="ga-insp-hint">Tag, collect or board them from the bar below.</p>
      </div>
      <div className="ga-side-foot">
        <span />
        <button className="gf-pill ga-danger" data-confirm={confirm} onClick={() => (confirm ? onDelete(ids) : setConfirm(true))} onBlur={() => setConfirm(false)}>
          <Trash2 size={14} />{confirm ? `Delete ${items.length}?` : 'Delete all'}
        </button>
      </div>
    </>
  );
}

function LibraryInspector({ items, libraryName, tintOf }: { items: LibraryItem[]; libraryName: string; tintOf: (i?: LibraryItem | null) => string }) {
  const total = items.reduce((n, i) => n + i.c4dSizeBytes, 0);
  const pooled = items.reduce((n, i) => n + i.poolAssets.length, 0);
  const saved = items.reduce((n, i) => n + i.dedupSavedBytes, 0);
  const recent = [...items].sort((a, b) => b.createdAt - a.createdAt).slice(0, 6);
  return (
    <>
      <div className="ga-side-scroll ga-insp">
        <div className="ga-mosaic">{recent.map((i) => <span key={i.id}><Img item={i} /></span>)}</div>
        <div className="ga-insp-head">
          <b className="ga-insp-title static">{libraryName}</b>
          <span className="ga-insp-sub">{items.length} scenes · {formatBytes(total)}</span>
        </div>
        <div className="ga-field"><span>By type</span>
          <div className="ga-bars">
            {TYPES.map((t) => {
              const list = items.filter((i) => i.assetType === t.value);
              if (!list.length) return null;
              return (
                <div key={t.value} className="ga-bar">
                  <span>{t.label}</span><em>{list.length}</em>
                  <i style={{ width: `${(list.length / items.length) * 100}%` }} />
                </div>
              );
            })}
          </div>
        </div>
        <div className="ga-field"><span>Shared pool</span>
          <dl className="ga-stats">
            <div><dt>Linked textures</dt><dd>{formatNumber(pooled)}</dd></div>
            <div><dt>Saved by dedupe</dt><dd>{formatBytes(saved)}</dd></div>
          </dl>
        </div>
        <p className="ga-insp-hint">Select a scene to see its details here.</p>
      </div>
    </>
  );
}
