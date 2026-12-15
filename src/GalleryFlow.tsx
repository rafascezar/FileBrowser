import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowLeftRight, Box, Check, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, Clipboard,
  CornerDownLeft, Download, ExternalLink, FileBox, Folder, FolderOpen, FolderPlus, Grid2x2, Hand,
  ImagePlus, Info, Layers, Lightbulb, Link2, List, Maximize2, MousePointer2, Pause, Pencil, Play, Plus,
  RefreshCw, Search, Settings, Sparkles, Star, StickyNote, Tag, Trash2, Upload, Wand2, X, ZoomIn,
} from 'lucide-react';
import type { AssetType, LibraryFolder, LibraryItem, LibrarySummary, QueryFilters } from './types';
import { formatBytes, formatNumber, formatRelativeDate, getThumbUrl } from './utils/format';

export const FLOW_STUDIES = [
  'wall', 'focus', 'search', 'collections', 'collection', 'drop', 'importing', 'repair', 'select', 'edit',
  'compare', 'onboarding', 'settings', 'send', 'list', 'cinema', 'spectrum', 'moodboard', 'river', 'daylight',
] as const;
export type FlowStudy = typeof FLOW_STUDIES[number];

export interface FlowProps {
  items: LibraryItem[];
  summary: LibrarySummary;
  folders: LibraryFolder[];
  filters: QueryFilters;
  setFilters: React.Dispatch<React.SetStateAction<QueryFilters>>;
  selected: LibraryItem | null;
  select: (id: string | null) => void;
  bridgeConnected: boolean;
  onImport: () => void;
  onSettings: () => void;
  onOpen: (id: string) => void;
  onReveal: (id: string) => void;
  onExport: (id: string) => void;
}

/* ── Shared model ─────────────────────────────────────────────── */

const TYPES: { value: AssetType; label: string; single: string; Icon: typeof Box }[] = [
  { value: 'model', label: 'Models', single: 'Model', Icon: Box },
  { value: 'light_setup', label: 'Lighting', single: 'Light setup', Icon: Lightbulb },
  { value: 'mograph', label: 'MoGraph', single: 'MoGraph', Icon: Sparkles },
  { value: 'uncategorized', label: 'Other', single: 'Other', Icon: Layers },
];
const typeOf = (i: LibraryItem) => TYPES.find((t) => t.value === i.assetType) ?? TYPES[3];

const TINTS: Record<string, string> = {
  'Desert orb': '#d9a441', 'Capsule spiral': '#5a4bd1', 'Termino faucet': '#ef7d00', 'Folded sheets': '#e0532a',
  'Liquid chrome type': '#7d828c', 'Moss upholstery': '#4fb545', 'Cairn stones': '#4f7fb3', 'Foam pod': '#c9753a',
  'F1 chassis study': '#9fbcbc', 'Hardsurface android': '#5d6066', 'Chainmail plate': '#a9a9a9', 'Gobo shadow study': '#cfcfcf',
  'Red room': '#d10b0b', 'Ember canyon': '#f26a1b', 'Moon stairs': '#22336b', 'Capsule field': '#1d3fd6',
  'Fluted glass': '#e9a25b', 'Glass infrastructure': '#86b3d9',
};
const tint = (i?: LibraryItem | null) => (i && TINTS[i.title]) || '#555';

function hsl(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

const totalSize = (items: LibraryItem[]) => formatBytes(items.reduce((n, i) => n + i.c4dSizeBytes, 0));
const polys = (i: LibraryItem) => (i.stats ? formatNumber(i.stats.polygonCount) : '—');

function Img({ item, className }: { item?: LibraryItem | null; className?: string }) {
  if (!item?.thumbnailFile) return <span className={`gf-noimg ${className ?? ''}`}><FileBox size={22} strokeWidth={1.4} /></span>;
  return <img className={className} src={getThumbUrl(item.id, item.thumbnailUpdatedAt)} alt="" draggable={false} />;
}

function Status({ item }: { item: LibraryItem }) {
  const n = item.missingAssets.length;
  return <span className="gf-status" data-warn={n > 0}><i />{n ? `${n} missing` : 'Ready'}</span>;
}

function useAutoSelect(p: FlowProps) {
  useEffect(() => {
    if (!p.selected && p.items.length) p.select(p.items[0].id);
  }, [p.items, p.selected, p.select]);
}

/* ── Chrome ───────────────────────────────────────────────────── */

function Top({ p, active, view, right }: { p: FlowProps; active?: string; view?: string; right?: React.ReactNode }) {
  const current = active ?? ((p.filters.assetType ?? 'all') as string);
  return (
    <header className="gf-top">
      <div className="gf-word"><span className="gf-mark" />FileBrowser{view && <><span className="gf-slash">/</span><em>{view}</em></>}</div>
      <div className="gf-dock gf-glass">
        <div className="gf-seg">
          {[{ value: 'all', label: 'All' }, ...TYPES.slice(0, 3)].map((t) => (
            <button key={t.value} aria-pressed={current === t.value}
              onClick={() => p.setFilters((f) => ({ ...f, assetType: t.value as QueryFilters['assetType'], smartView: 'all', folderId: null }))}>{t.label}</button>
          ))}
        </div>
        <label className="gf-find">
          <Search size={15} />
          <input placeholder="Search" value={p.filters.search ?? ''} onChange={(e) => p.setFilters((f) => ({ ...f, search: e.target.value }))} />
          <kbd>Ctrl K</kbd>
        </label>
        <button className="gf-btn-white" onClick={p.onImport}><Plus size={15} />Import</button>
      </div>
      <div className="gf-right">{right ?? <>
        <span>{p.items.length} assets</span>
        <button className="gf-icon gf-glass" aria-label="Collections"><Folder size={16} /></button>
        <button className="gf-icon gf-glass" aria-label="Settings" onClick={p.onSettings}><Settings size={16} /></button>
      </>}</div>
    </header>
  );
}

function Foot({ p, children }: { p: FlowProps; children?: React.ReactNode }) {
  return (
    <footer className="gf-foot">
      <span><CircleCheck size={13} />{p.summary.totalItems - p.summary.missingAssetsCount} ready</span>
      <span><AlertTriangle size={13} />{p.summary.missingAssetsCount} need attention</span>
      {children}
      <span className="gf-bridge" data-on={p.bridgeConnected}><i />Cinema 4D {p.bridgeConnected ? 'connected' : 'offline'}</span>
    </footer>
  );
}

type Mark = 'check' | 'dim' | 'warn' | 'hover' | 'new';
function Tile({ item, mark, selected, onClick, children }: {
  item: LibraryItem; mark?: Mark; selected?: boolean; onClick?: () => void; children?: React.ReactNode;
}) {
  return (
    <button className="gf-tile" data-mark={mark} aria-pressed={selected} onClick={onClick} style={{ '--tint': tint(item) } as React.CSSProperties}>
      <Img item={item} />
      <span className="gf-cap"><b>{item.title}</b><span>{typeOf(item).single} · {item.renderer}</span></span>
      <span className="gf-quick">
        <i title="Favorite"><Star size={14} /></i>
        <i title="Add to collection"><FolderPlus size={14} /></i>
        <i title="Open in Cinema 4D"><ExternalLink size={14} /></i>
      </span>
      {mark === 'check' && <span className="gf-check"><Check size={14} strokeWidth={3} /></span>}
      {mark === 'warn' && <span className="gf-warnpill"><AlertTriangle size={12} />{item.missingAssets.length} missing</span>}
      {children}
    </button>
  );
}

function Wall({ items, selectedId, onSelect, marks = {}, feature = true, cols = 4, className = '' }: {
  items: LibraryItem[]; selectedId?: string | null; onSelect?: (id: string) => void;
  marks?: Record<string, Mark>; feature?: boolean; cols?: number; className?: string;
}) {
  return (
    <main className={`gf-wall ${className}`} data-feature={feature} style={{ '--cols': cols } as React.CSSProperties}>
      {items.map((item) => (
        <Tile key={item.id} item={item} mark={marks[item.id]} selected={selectedId === item.id} onClick={() => onSelect?.(item.id)} />
      ))}
    </main>
  );
}

function Shell({ className = '', tintOf, children }: { className?: string; tintOf?: LibraryItem | null; children: React.ReactNode }) {
  return <div className={`gf ${className}`} style={{ '--tint': tint(tintOf) } as React.CSSProperties}>{children}</div>;
}

/* ── 01 Wall — home, with a peek bar instead of a covering card ─ */

function WallStudy(p: FlowProps) {
  useAutoSelect(p);
  const s = p.selected;
  return (
    <Shell tintOf={s}>
      <Top p={p} />
      <Wall items={p.items} selectedId={s?.id} onSelect={p.select} marks={p.items[2] ? { [p.items[2].id]: 'hover' } : {}} />
      {s && (
        <aside className="gf-peek gf-glass">
          <span className="gf-peek-thumb"><Img item={s} /></span>
          <div className="gf-peek-title"><b>{s.title}</b><span>{typeOf(s).single} · {s.renderer} · {formatBytes(s.c4dSizeBytes)}</span></div>
          <span className="gf-peek-div" />
          <div className="gf-peek-meta">
            <span><em>Polygons</em>{polys(s)}</span>
            <span><em>Linked</em>{s.poolAssets.length} files</span>
            <span><em>Status</em><Status item={s} /></span>
          </div>
          <button className="gf-btn-white" onClick={() => p.onOpen(s.id)}><ExternalLink size={14} />Open in Cinema 4D</button>
          <button className="gf-icon" aria-label="Details"><Maximize2 size={15} /></button>
        </aside>
      )}
      <Foot p={p} />
    </Shell>
  );
}

/* ── 02 Focus — lightbox with info sheet ──────────────────────── */

function FocusView({ p, edit = false }: { p: FlowProps; edit?: boolean }) {
  const [idx, setIdx] = useState(0);
  const items = p.items.filter((i) => i.thumbnailFile);
  const s = items[idx] ?? items[0];
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') setIdx((i) => Math.min(items.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [items.length]);
  if (!s) return null;
  return (
    <Shell className="gf-focus" tintOf={s}>
      <div className="gf-ambient"><Img item={s} /></div>
      <div className="gf-stage">
        <div className="gf-stage-top">
          <button className="gf-pill gf-glass"><ChevronLeft size={15} />Library</button>
          <span className="gf-counter">{String(idx + 1).padStart(2, '0')} <em>/ {items.length}</em></span>
          <span className="gf-hint gf-glass"><kbd>←</kbd><kbd>→</kbd> browse <kbd>Esc</kbd> close</span>
        </div>
        <figure className="gf-hero"><Img item={s} />
          {edit && (
            <div className="gf-replace">
              <div className="gf-glass">
                <ImagePlus size={22} strokeWidth={1.5} />
                <b>Replace preview</b>
                <span>Drop an image, or</span>
                <div className="gf-row">
                  <button className="gf-pill gf-glass"><Clipboard size={14} />Paste <kbd>Ctrl V</kbd></button>
                  <button className="gf-pill gf-glass"><RefreshCw size={14} />Re-render in C4D</button>
                </div>
              </div>
            </div>
          )}
        </figure>
        <button className="gf-arrow l gf-glass" aria-label="Previous" onClick={() => setIdx((i) => Math.max(0, i - 1))}><ChevronLeft size={20} /></button>
        <button className="gf-arrow r gf-glass" aria-label="Next" onClick={() => setIdx((i) => Math.min(items.length - 1, i + 1))}><ChevronRight size={20} /></button>
        <div className="gf-strip">
          {items.map((item, i) => (
            <button key={item.id} aria-pressed={i === idx} onClick={() => setIdx(i)}><Img item={item} /></button>
          ))}
        </div>
      </div>
      <aside className="gf-sheet gf-glass">
        {edit ? <EditSheet item={s} folders={p.folders} /> : <>
          <p className="gf-eyebrow"><i style={{ background: tint(s) }} />{typeOf(s).single}</p>
          <h1>{s.title}</h1>
          <code>{s.sceneFilename}</code>
          <div className="gf-actions">
            <button className="gf-btn-white grow" onClick={() => p.onOpen(s.id)}><ExternalLink size={14} />Open in Cinema 4D</button>
            <button className="gf-icon gf-soft" aria-label="Edit"><Pencil size={15} /></button>
            <button className="gf-icon gf-soft" aria-label="Reveal" onClick={() => p.onReveal(s.id)}><FolderOpen size={15} /></button>
            <button className="gf-icon gf-soft" aria-label="Export" onClick={() => p.onExport(s.id)}><Download size={15} /></button>
          </div>
          <div className="gf-stats">
            {([['Objects', s.stats?.objectCount], ['Polygons', s.stats?.polygonCount], ['Materials', s.stats?.materialCount], ['Lights', s.stats?.lightCount]] as const).map(([k, v]) => (
              <div key={k}><b>{v == null ? '—' : formatNumber(v)}</b><span>{k}</span></div>
            ))}
          </div>
          <dl className="gf-props">
            {([['Renderer', s.renderer], ['Cinema 4D', s.c4dVersion], ['Scene size', formatBytes(s.c4dSizeBytes)],
              ['Collection', p.folders.find((f) => f.id === s.folderId)?.name ?? '—'], ['Added', formatRelativeDate(s.createdAt)]] as const).map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
          <h3>Linked files <em>{s.poolAssets.length + s.missingAssets.length}</em></h3>
          <ul className="gf-files">
            {s.missingAssets.map((f) => <li key={f} data-warn><AlertTriangle size={13} /><span>{f}</span><button>Locate</button></li>)}
            {s.poolAssets.slice(0, 4).map((f) => <li key={f.hash}><Link2 size={13} /><span>{f.filename}</span><em>{formatBytes(f.sizeBytes)}</em></li>)}
            {s.poolAssets.length > 4 && <li className="more">+ {s.poolAssets.length - 4} more in shared pool</li>}
          </ul>
          {s.notes && <><h3>Notes</h3><p className="gf-notes">{s.notes}</p></>}
          <div className="gf-tags">{s.tags.map((t) => <span key={t}>{t}</span>)}</div>
        </>}
      </aside>
    </Shell>
  );
}

function EditSheet({ item, folders }: { item: LibraryItem; folders: LibraryFolder[] }) {
  const [title, setTitle] = useState(item.title);
  const [tags, setTags] = useState(item.tags);
  const [type, setType] = useState<AssetType>(item.assetType);
  const [draft, setDraft] = useState('he');
  const suggestions = ['hero', 'hdri', 'hard surface'].filter((t) => t.startsWith(draft) && !tags.includes(t));
  useEffect(() => { setTitle(item.title); setTags(item.tags); setType(item.assetType); }, [item]);
  return (
    <div className="gf-edit">
      <p className="gf-eyebrow"><Pencil size={12} />Editing</p>
      <label className="gf-field"><span>Title</span><input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <div className="gf-field"><span>Type</span>
        <div className="gf-seg wide">
          {TYPES.map((t) => <button key={t.value} aria-pressed={type === t.value} onClick={() => setType(t.value)}><t.Icon size={13} />{t.label}</button>)}
        </div>
      </div>
      <div className="gf-field"><span>Tags</span>
        <div className="gf-tokens">
          {tags.map((t) => <span key={t}>{t}<button aria-label={`Remove ${t}`} onClick={() => setTags(tags.filter((x) => x !== t))}><X size={11} /></button></span>)}
          <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => {
            if (e.key === 'Enter' && draft.trim()) { setTags([...tags, draft.trim()]); setDraft(''); }
          }} />
        </div>
        {draft && suggestions.length > 0 && (
          <div className="gf-suggest gf-glass">
            {suggestions.map((s, i) => <button key={s} data-active={i === 0} onClick={() => { setTags([...tags, s]); setDraft(''); }}><Tag size={13} />{s}<em>{i === 0 ? '↵' : ''}</em></button>)}
          </div>
        )}
      </div>
      <label className="gf-field"><span>Collection</span>
        <div className="gf-selectlike"><Folder size={14} />{folders.find((f) => f.id === item.folderId)?.name ?? 'None'}<ChevronDown size={14} /></div>
      </label>
      <label className="gf-field"><span>Notes</span><textarea defaultValue={item.notes || 'Lit for 35mm. Keep the key light below 40% on product shots.'} rows={4} /></label>
      <div className="gf-actions end">
        <button className="gf-pill gf-soft">Cancel</button>
        <button className="gf-btn-white">Save changes <kbd>Ctrl ↵</kbd></button>
      </div>
    </div>
  );
}

/* ── 03 Search — command palette with preview ─────────────────── */

function SearchStudy(p: FlowProps) {
  const [q, setQ] = useState('glass');
  const [active, setActive] = useState(0);
  const needle = q.trim().toLowerCase();
  const assets = p.items.filter((i) => !needle || [i.title, i.renderer, ...i.tags].some((v) => v.toLowerCase().includes(needle))).slice(0, 6);
  const tags = Object.keys(p.summary.byTag).filter((t) => needle && t.includes(needle)).slice(0, 3);
  const current = assets[active] ?? assets[0];
  return (
    <Shell className="gf-dimmed" tintOf={current}>
      <Top p={p} />
      <Wall items={p.items} />
      <div className="gf-scrim" />
      <div className="gf-palette gf-glass">
        <label className="gf-pal-input">
          <Search size={18} />
          <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setActive(0); }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(assets.length - 1, a + 1)); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
            }} />
          <span className="gf-token">Type: Any<ChevronDown size={12} /></span>
          <kbd>Esc</kbd>
        </label>
        <div className="gf-pal-body">
          <div className="gf-pal-list">
            <p className="gf-pal-group">Assets <em>{assets.length}</em></p>
            {assets.map((a, i) => (
              <button key={a.id} className="gf-pal-row" data-active={i === active} onMouseEnter={() => setActive(i)}>
                <span className="gf-pal-thumb"><Img item={a} /></span>
                <span className="gf-pal-name"><b>{a.title}</b><span>{typeOf(a).single} · {a.renderer} · {formatBytes(a.c4dSizeBytes)}</span></span>
                {i === active && <span className="gf-pal-keys"><kbd><CornerDownLeft size={11} /></kbd> Open</span>}
              </button>
            ))}
            {!assets.length && <p className="gf-pal-empty">No assets match “{q}”.</p>}
            {tags.length > 0 && <p className="gf-pal-group">Tags</p>}
            {tags.map((t) => <button key={t} className="gf-pal-row slim"><Tag size={15} /><span className="gf-pal-name"><b>#{t}</b></span><em>{p.summary.byTag[t]}</em></button>)}
            <p className="gf-pal-group">Actions</p>
            <button className="gf-pal-row slim"><Upload size={15} /><span className="gf-pal-name"><b>Import .c4d files…</b></span><kbd>Ctrl I</kbd></button>
            <button className="gf-pal-row slim"><AlertTriangle size={15} /><span className="gf-pal-name"><b>Show scenes with missing files</b></span><em>{p.summary.missingAssetsCount}</em></button>
          </div>
          {current && (
            <div className="gf-pal-preview">
              <div className="gf-pal-img"><Img item={current} /></div>
              <b>{current.title}</b>
              <span>{current.sceneFilename}</span>
              <div className="gf-tags">{current.tags.map((t) => <span key={t}>{t}</span>)}</div>
              <div className="gf-pal-cta"><kbd>Ctrl</kbd><kbd><CornerDownLeft size={11} /></kbd> Open in Cinema 4D</div>
            </div>
          )}
        </div>
        <div className="gf-pal-foot"><span><kbd>↑</kbd><kbd>↓</kbd> navigate</span><span><kbd>Tab</kbd> filter by type</span><span><kbd>Space</kbd> quick look</span></div>
      </div>
    </Shell>
  );
}

/* ── 04 Collections overview ──────────────────────────────────── */

function CollectionsStudy(p: FlowProps) {
  const smart = [
    { label: 'Recently added', n: Math.min(6, p.items.length), Icon: Sparkles },
    { label: 'Missing files', n: p.summary.missingAssetsCount, Icon: AlertTriangle },
    { label: 'Heavy scenes · 100 MB+', n: p.items.filter((i) => i.c4dSizeBytes > 100 * 1024 * 1024).length, Icon: Layers },
    { label: 'No preview', n: p.summary.noThumbnailCount, Icon: ImagePlus },
  ];
  return (
    <Shell className="gf-scroll">
      <Top p={p} view="Collections" right={<><button className="gf-btn-white"><FolderPlus size={15} />New collection</button></>} />
      <div className="gf-page">
        <h1 className="gf-display">Collections</h1>
        <div className="gf-smart">
          {smart.map(({ label, n, Icon }) => <button key={label} className="gf-glass"><Icon size={15} />{label}<em>{n}</em></button>)}
        </div>
        <div className="gf-collections">
          {p.folders.map((f) => {
            const its = p.items.filter((i) => i.folderId === f.id);
            return (
              <button key={f.id} className="gf-col" style={{ '--tint': f.color } as React.CSSProperties}>
                <span className="gf-mosaic" data-n={Math.min(3, its.length)}>
                  {its.slice(0, 3).map((i) => <Img key={i.id} item={i} />)}
                </span>
                <span className="gf-col-meta"><b><i />{f.name}</b><span>{its.length} assets · {totalSize(its)}</span></span>
              </button>
            );
          })}
          <button className="gf-col gf-col-new"><span className="gf-mosaic"><FolderPlus size={28} strokeWidth={1.4} /><b>New collection</b><span>or drag assets here</span></span></button>
        </div>
      </div>
    </Shell>
  );
}

/* ── 05 Collection detail ─────────────────────────────────────── */

function CollectionStudy(p: FlowProps) {
  const f = p.folders[0];
  const its = p.items.filter((i) => i.folderId === f?.id);
  const cover = its[0];
  if (!f) return null;
  return (
    <Shell className="gf-scroll" tintOf={cover}>
      <Top p={p} view="Collections" />
      <section className="gf-banner">
        <div className="gf-banner-bg"><Img item={cover} /></div>
        <div className="gf-banner-body">
          <p className="gf-crumb">Collections <ChevronRight size={13} /> {f.name}</p>
          <h1 className="gf-display xl">{f.name}</h1>
          <p className="gf-banner-meta">{its.length} assets · {totalSize(its)} · curated for night & emissive key lights</p>
          <div className="gf-row">
            <button className="gf-btn-white"><Play size={14} />Present</button>
            <button className="gf-pill gf-glass"><Download size={14} />Export all</button>
            <button className="gf-pill gf-glass"><Link2 size={14} />Copy path</button>
          </div>
        </div>
      </section>
      <Wall items={its} feature={false} cols={3} className="gf-wall-inset" />
    </Shell>
  );
}

/* ── 06 Drop — import drag-over ───────────────────────────────── */

function DropStudy(p: FlowProps) {
  const files = [['nightscape_v3.c4d', '84.2 MB'], ['orb_lamp_final.c4d', '12.9 MB'], ['sand_scatter.c4d', '231 MB']];
  return (
    <Shell className="gf-dimmed">
      <Top p={p} />
      <Wall items={p.items} />
      <div className="gf-scrim strong" />
      <div className="gf-dropframe" />
      <div className="gf-drop gf-glass">
        <span className="gf-drop-icon"><Upload size={26} strokeWidth={1.6} /></span>
        <h2>Drop to import 3 scenes</h2>
        <p>Textures are copied once into the shared pool and deduplicated.</p>
        <ul className="gf-drop-files">
          {files.map(([n, s]) => <li key={n}><FileBox size={15} /><span>{n}</span><em>{s}</em></li>)}
        </ul>
        <div className="gf-drop-opts">
          <label><span className="gf-switch" data-on="true" />Collect textures & caches</label>
          <label><span className="gf-switch" data-on="true" />Render previews with Cinema 4D</label>
          <label><span className="gf-switch" />Skip caches over 500 MB</label>
        </div>
        <div className="gf-drop-target">Into <span className="gf-selectlike"><Folder size={14} />{p.folders[0]?.name ?? 'Library'}<ChevronDown size={14} /></span></div>
      </div>
    </Shell>
  );
}

/* ── 07 Importing — progress in place ─────────────────────────── */

function ImportingStudy(p: FlowProps) {
  const jobs = [
    { name: 'nightscape_v3.c4d', step: 'Rendering preview in Cinema 4D', pct: 72 },
    { name: 'orb_lamp_final.c4d', step: 'Collecting textures · 14 of 18', pct: 41 },
    { name: 'sand_scatter.c4d', step: 'Waiting', pct: 0 },
  ];
  const [a, b, c] = p.items;
  return (
    <Shell>
      <Top p={p} />
      <main className="gf-wall" data-feature="true" style={{ '--cols': 4 } as React.CSSProperties}>
        {a && <Tile item={a} mark="new"><span className="gf-newpill"><Sparkles size={12} />Just imported</span></Tile>}
        {b && <div className="gf-tile gf-pending"><Img item={b} /><span className="gf-ring" style={{ '--pct': 72 } as React.CSSProperties}><b>72%</b></span><span className="gf-cap show"><b>nightscape_v3</b><span>Rendering preview…</span></span></div>}
        {c && <div className="gf-tile gf-pending skeleton"><span className="gf-shimmer" /><span className="gf-cap show"><b>orb_lamp_final</b><span>Collecting textures…</span></span></div>}
        <div className="gf-tile gf-pending skeleton"><span className="gf-shimmer" /><span className="gf-cap show"><b>sand_scatter</b><span>Queued</span></span></div>
        {p.items.slice(3).map((i) => <Tile key={i.id} item={i} />)}
      </main>
      <aside className="gf-queue gf-glass">
        <div className="gf-queue-head"><b>Importing 3 scenes</b><span>About 40 s left</span><button className="gf-icon" aria-label="Minimize"><ChevronDown size={15} /></button></div>
        <div className="gf-bar"><i style={{ width: '38%' }} /></div>
        {jobs.map((j) => (
          <div key={j.name} className="gf-job">
            <FileBox size={15} />
            <div><b>{j.name}</b><span>{j.step}</span><div className="gf-bar thin"><i style={{ width: `${j.pct}%` }} /></div></div>
            <em>{j.pct ? `${j.pct}%` : '—'}</em>
          </div>
        ))}
        <div className="gf-job done"><CircleCheck size={15} /><div><b>desert_orb.c4d</b><span>Imported · 212 MB · 18 textures pooled (6 reused)</span></div></div>
      </aside>
      <Foot p={p} />
    </Shell>
  );
}

/* ── 08 Repair — missing files ────────────────────────────────── */

function RepairStudy(p: FlowProps) {
  const broken = p.items.filter((i) => i.missingAssets.length);
  const total = broken.reduce((n, i) => n + i.missingAssets.length, 0);
  return (
    <Shell>
      <Top p={p} view="Needs attention" />
      <div className="gf-split">
        <main className="gf-wall gf-wall-repair" data-feature="false" style={{ '--cols': 2 } as React.CSSProperties}>
          {broken.map((i) => <Tile key={i.id} item={i} mark="warn" />)}
        </main>
        <aside className="gf-repair gf-glass">
          <p className="gf-eyebrow warn"><AlertTriangle size={13} />{total} files missing in {broken.length} scenes</p>
          <h2>Relink missing files</h2>
          <div className="gf-suggestion">
            <Wand2 size={17} />
            <div><b>Found {total - 1} likely matches</b><span>D:/Textures/2025 · matched by name and size</span></div>
            <button className="gf-btn-white">Relink {total - 1}</button>
          </div>
          {broken.map((i) => (
            <section key={i.id} className="gf-repair-item">
              <header><span className="gf-mini"><Img item={i} /></span><b>{i.title}</b><Status item={i} /></header>
              {i.missingAssets.map((f, n) => (
                <div key={f} className="gf-missing">
                  <code>{f}</code>
                  {n === 0 ? <span className="gf-match"><Check size={12} />Match found</span> : <span className="gf-nomatch">No match</span>}
                  <button className="gf-pill gf-soft">Locate…</button>
                </div>
              ))}
            </section>
          ))}
          <button className="gf-pill gf-soft wide"><FolderOpen size={14} />Search another folder…</button>
        </aside>
      </div>
      <Foot p={p} />
    </Shell>
  );
}

/* ── 09 Select — multi-select + batch bar ─────────────────────── */

function SelectStudy(p: FlowProps) {
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => { if (!picked.length && p.items.length) setPicked([1, 3, 5, 7].map((n) => p.items[n]?.id).filter(Boolean)); }, [p.items]); // eslint-disable-line react-hooks/exhaustive-deps
  const marks = Object.fromEntries(p.items.map((i) => [i.id, picked.includes(i.id) ? 'check' : 'dim'])) as Record<string, Mark>;
  const chosen = p.items.filter((i) => picked.includes(i.id));
  return (
    <Shell>
      <Top p={p} />
      <Wall items={p.items} marks={marks} onSelect={(id) => setPicked((s) => s.includes(id) ? s.filter((x) => x !== id) : [...s, id])} />
      <div className="gf-batch-wrap">
        <div className="gf-menu gf-glass">
          <p>Add {chosen.length} to collection</p>
          {p.folders.map((f, n) => <button key={f.id} data-active={n === 1}><i style={{ background: f.color }} />{f.name}<em>{p.items.filter((i) => i.folderId === f.id).length}</em></button>)}
          <button className="new"><FolderPlus size={14} />New collection from selection</button>
        </div>
        <div className="gf-batch gf-glass">
          <span className="gf-stack">{chosen.slice(0, 3).map((i) => <span key={i.id}><Img item={i} /></span>)}</span>
          <b>{chosen.length} selected</b><em>{totalSize(chosen)}</em>
          <span className="gf-peek-div" />
          <button className="gf-pill"><Tag size={14} />Tag</button>
          <button className="gf-pill on"><Folder size={14} />Collection</button>
          <button className="gf-pill"><Download size={14} />Export</button>
          <button className="gf-pill danger"><Trash2 size={14} />Delete</button>
          <button className="gf-icon" aria-label="Clear selection" onClick={() => setPicked([])}><X size={15} /></button>
        </div>
      </div>
    </Shell>
  );
}

/* ── 11 Compare — split slider + diff ─────────────────────────── */

function CompareStudy(p: FlowProps) {
  const pool = p.items.filter((i) => i.thumbnailFile);
  const [ai, setAi] = useState(4);
  const [bi, setBi] = useState(14);
  const [split, setSplit] = useState(52);
  const a = pool[ai] ?? pool[0];
  const b = pool[bi] ?? pool[1];
  if (!a || !b) return null;
  const rows: [string, string, string][] = [
    ['Renderer', a.renderer, b.renderer],
    ['Polygons', polys(a), polys(b)],
    ['Materials', String(a.stats?.materialCount ?? '—'), String(b.stats?.materialCount ?? '—')],
    ['Scene size', formatBytes(a.c4dSizeBytes), formatBytes(b.c4dSizeBytes)],
    ['Linked files', String(a.poolAssets.length), String(b.poolAssets.length)],
  ];
  return (
    <Shell className="gf-compare">
      <div className="gf-cmp-stage">
        <div className="gf-cmp-layer"><Img item={b} /></div>
        <div className="gf-cmp-layer" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}><Img item={a} /></div>
        <div className="gf-cmp-line" style={{ left: `${split}%` }}><span className="gf-glass"><ArrowLeftRight size={16} /></span></div>
        <input type="range" aria-label="Comparison split" value={split} onChange={(e) => setSplit(e.target.valueAsNumber)} />
      </div>
      <header className="gf-top">
        <div className="gf-word"><button className="gf-pill gf-glass"><ChevronLeft size={15} />Library</button></div>
        <div className="gf-dock gf-glass gf-cmp-pick">
          <select value={ai} onChange={(e) => setAi(+e.target.value)}>{pool.map((i, n) => <option key={i.id} value={n}>A · {i.title}</option>)}</select>
          <button className="gf-icon" aria-label="Swap" onClick={() => { setAi(bi); setBi(ai); }}><ArrowLeftRight size={15} /></button>
          <select value={bi} onChange={(e) => setBi(+e.target.value)}>{pool.map((i, n) => <option key={i.id} value={n}>B · {i.title}</option>)}</select>
        </div>
        <div className="gf-right"><span className="gf-hint gf-glass">Drag the divider</span></div>
      </header>
      <aside className="gf-diff gf-glass">
        <div className="gf-diff-head"><span /> <b>A · {a.title}</b><b>B · {b.title}</b></div>
        {rows.map(([k, x, y]) => <div key={k} className="gf-diff-row" data-diff={x !== y}><span>{k}</span><em>{x}</em><em>{y}</em></div>)}
      </aside>
    </Shell>
  );
}

/* ── 12 Onboarding — first run ────────────────────────────────── */

function OnboardingStudy(p: FlowProps) {
  const steps = [
    { label: 'Choose a library folder', state: 'done', detail: 'D:/Dropbox/Studio/FileBrowser' },
    { label: 'Connect Cinema 4D', state: 'active', detail: 'Installs a tiny plugin so previews and textures are collected for you.' },
    { label: 'Import your first scenes', state: 'todo', detail: 'Drag .c4d files anywhere, or pick a folder to scan.' },
  ];
  return (
    <Shell className="gf-onboard">
      <div className="gf-mosaic-bg">{[...p.items, ...p.items].filter((i) => i.thumbnailFile).map((i, n) => <Img key={`${i.id}-${n}`} item={i} />)}</div>
      <div className="gf-onboard-scrim" />
      <div className="gf-onboard-card gf-glass">
        <span className="gf-mark lg" />
        <h1>Your Cinema 4D scenes,<br />as a gallery.</h1>
        <p>FileBrowser keeps every scene, texture and preview in one place — shared safely over Dropbox.</p>
        <ol className="gf-steps">
          {steps.map((s, n) => (
            <li key={s.label} data-state={s.state}>
              <span className="gf-step-n">{s.state === 'done' ? <Check size={13} strokeWidth={3} /> : n + 1}</span>
              <div><b>{s.label}</b><span>{s.detail}</span>
                {s.state === 'active' && (
                  <div className="gf-detect">
                    <span><i />Cinema 4D 2025.2 found</span>
                    <code>C:/Program Files/Maxon Cinema 4D 2025/plugins</code>
                    <button className="gf-btn-white">Install plugin</button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
        <div className="gf-actions between"><button className="gf-link">Skip for now</button><span>Step 2 of 3</span></div>
      </div>
    </Shell>
  );
}

/* ── 13 Settings — sheet over the wall ────────────────────────── */

function SettingsStudy(p: FlowProps) {
  const nav = ['Library', 'Cinema 4D bridge', 'Import', 'Appearance', 'Shortcuts'];
  const seg = [['Scenes', 41, '#fff'], ['Textures', 38, '#a78bfa'], ['Caches', 14, '#f59e0b'], ['Previews', 4, '#34d399']] as const;
  return (
    <Shell className="gf-dimmed">
      <Top p={p} />
      <Wall items={p.items} />
      <div className="gf-scrim strong" />
      <div className="gf-settings gf-glass">
        <nav>{nav.map((n, i) => <button key={n} aria-pressed={i === 0}>{n}</button>)}<span className="gf-grow" /><span className="gf-ver">FileBrowser 1.0 · build 2412</span></nav>
        <div className="gf-settings-body">
          <header><h2>Library</h2><button className="gf-icon gf-soft" aria-label="Close"><X size={15} /></button></header>
          <div className="gf-set-row"><div><b>Location</b><span>Shared with your team through Dropbox</span></div><code>D:/Dropbox/Studio/FileBrowser</code><button className="gf-pill gf-soft">Change…</button></div>
          <div className="gf-storage">
            <div className="gf-storage-head"><b>18.4 GB</b><span>used · 2.1 GB saved by deduplication</span></div>
            <div className="gf-meter">{seg.map(([k, v, c]) => <i key={k} style={{ width: `${v}%`, background: c }} />)}</div>
            <div className="gf-legend">{seg.map(([k, v, c]) => <span key={k}><i style={{ background: c }} />{k}<em>{v}%</em></span>)}</div>
          </div>
          <div className="gf-set-row"><div><b>Collect textures into the shared pool</b><span>Copies each texture once and relinks scenes to it</span></div><span className="gf-switch" data-on="true" /></div>
          <div className="gf-set-row"><div><b>Skip caches larger than 500 MB</b><span>Alembic and VDB caches stay where they are</span></div><span className="gf-switch" /></div>
          <div className="gf-set-row"><div><b>Render previews with Cinema 4D</b><span>Uses the scene camera at 1280 × 720</span></div><span className="gf-switch" data-on="true" /></div>
          <div className="gf-set-row"><div><b>Clean unused pool files</b><span>214 files · 1.3 GB not referenced by any scene</span></div><button className="gf-pill gf-soft">Clean up…</button></div>
        </div>
      </div>
    </Shell>
  );
}

/* ── 14 Send — drag a tile into Cinema 4D ─────────────────────── */

function SendStudy(p: FlowProps) {
  const dragged = p.items[3];
  return (
    <Shell className="gf-dimmed soft">
      <Wall items={p.items} marks={dragged ? { [dragged.id]: 'dim' } : {}} />
      <div className="gf-scrim" />
      <div className="gf-c4d-targets">
        <p><span className="gf-bridge" data-on="true"><i /></span>Cinema 4D 2025 · <b>studio_main_v12.c4d</b> is open</p>
        <div className="gf-targets">
          <div className="gf-target gf-glass" data-hot="true"><Layers size={22} strokeWidth={1.5} /><b>Merge into scene</b><span>Objects, materials and textures</span></div>
          <div className="gf-target gf-glass"><ExternalLink size={22} strokeWidth={1.5} /><b>Open as new project</b><span>Keeps the current scene untouched</span></div>
          <div className="gf-target gf-glass"><Link2 size={22} strokeWidth={1.5} /><b>Insert as XRef</b><span>Stays linked to the library</span></div>
        </div>
      </div>
      {dragged && (
        <div className="gf-ghost">
          <span className="gf-ghost-img"><Img item={dragged} /></span>
          <span className="gf-ghost-badge">{dragged.title}</span>
          <MousePointer2 className="gf-cursor" size={26} fill="#fff" />
        </div>
      )}
      <Foot p={{ ...p, bridgeConnected: true }} />
    </Shell>
  );
}

/* ── 15 List — dense pro mode ─────────────────────────────────── */

function ListStudy(p: FlowProps) {
  useAutoSelect(p);
  const s = p.selected;
  return (
    <Shell className="gf-listmode" tintOf={s}>
      <div className="gf-ambient faint"><Img item={s} /></div>
      <Top p={p} right={<div className="gf-seg gf-glass"><button><Grid2x2 size={15} /></button><button aria-pressed="true"><List size={15} /></button></div>} />
      <div className="gf-table-wrap">
        <div className="gf-trow head"><span>Asset</span><span>Type</span><span>Renderer</span><span className="num">Polygons</span><span className="num">Size</span><span>Collection</span><span>Status</span><span>Added</span></div>
        {p.items.map((i) => (
          <button key={i.id} className="gf-trow" aria-pressed={s?.id === i.id} onClick={() => p.select(i.id)} onDoubleClick={() => p.onOpen(i.id)}>
            <span className="gf-tasset"><span className="gf-tthumb"><Img item={i} /></span><span><b>{i.title}</b><code>{i.sceneFilename}</code></span></span>
            <span><i className="gf-dot" style={{ background: tint(i) }} />{typeOf(i).single}</span>
            <span>{i.renderer}</span>
            <span className="num">{polys(i)}</span>
            <span className="num">{formatBytes(i.c4dSizeBytes)}</span>
            <span>{p.folders.find((f) => f.id === i.folderId)?.name ?? '—'}</span>
            <span><Status item={i} /></span>
            <span className="muted">{formatRelativeDate(i.createdAt)}</span>
          </button>
        ))}
      </div>
      <Foot p={p} />
    </Shell>
  );
}

/* ── 16 Cinema — ambient one-at-a-time ────────────────────────── */

function CinemaStudy(p: FlowProps) {
  const pool = p.items.filter((i) => i.thumbnailFile);
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    if (!playing || !pool.length) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % pool.length), 6000);
    return () => clearInterval(t);
  }, [playing, pool.length]);
  const s = pool[idx];
  if (!s) return null;
  return (
    <Shell className="gf-cinema" tintOf={s}>
      <div className="gf-cine-img" key={s.id}><Img item={s} /></div>
      <div className="gf-cine-shade" />
      <header className="gf-top"><div className="gf-word"><span className="gf-mark" />FileBrowser</div><span /><div className="gf-right"><span className="gf-cine-count">{String(idx + 1).padStart(2, '0')}<em>/{pool.length}</em></span></div></header>
      <div className="gf-cine-title">
        <p><i style={{ background: tint(s) }} />{typeOf(s).single} · {s.renderer} · {polys(s)} polygons</p>
        <h1>{s.title}</h1>
        <div className="gf-row">
          <button className="gf-btn-white" onClick={() => p.onOpen(s.id)}><ExternalLink size={14} />Open in Cinema 4D</button>
          <button className="gf-icon gf-glass" aria-label={playing ? 'Pause' : 'Play'} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={15} /> : <Play size={15} />}</button>
          <button className="gf-icon gf-glass" aria-label="Next" onClick={() => setIdx((i) => (i + 1) % pool.length)}><ChevronRight size={16} /></button>
        </div>
      </div>
      <div className="gf-cine-rail">
        {pool.map((i, n) => <button key={i.id} aria-pressed={n === idx} onClick={() => setIdx(n)}><Img item={i} />{n === idx && playing && <span className="gf-cine-progress" key={idx} />}</button>)}
      </div>
    </Shell>
  );
}

/* ── 17 Spectrum — sorted by color ────────────────────────────── */

function SpectrumStudy(p: FlowProps) {
  const [band, setBand] = useState<number | null>(null);
  const sorted = useMemo(() => [...p.items].filter((i) => i.thumbnailFile).sort((a, b) => {
    const x = hsl(tint(a)), y = hsl(tint(b));
    const gx = x.s < 0.15 ? 1 : 0, gy = y.s < 0.15 ? 1 : 0;
    return gx - gy || (gx ? y.l - x.l : x.h - y.h);
  }), [p.items]);
  const bands = Array.from({ length: 12 }, (_, n) => n * 30);
  const visible = band == null ? sorted : sorted.filter((i) => {
    const c = hsl(tint(i));
    return band < 0 ? c.s < 0.15 : c.s >= 0.15 && Math.abs(((c.h - band + 540) % 360) - 180) < 30;
  });
  return (
    <Shell className="gf-scroll">
      <Top p={p} view="By color" />
      <div className="gf-page">
        <div className="gf-spectrum-head">
          <h1 className="gf-display">Browse by color</h1>
          <div className="gf-hues gf-glass">
            <button aria-pressed={band == null} onClick={() => setBand(null)}>All</button>
            {bands.map((h) => <button key={h} aria-label={`Hue ${h}`} aria-pressed={band === h} style={{ background: `hsl(${h} 80% 55%)` }} onClick={() => setBand(h)} />)}
            <button aria-label="Neutrals" aria-pressed={band === -1} style={{ background: 'linear-gradient(135deg,#fff,#111)' }} onClick={() => setBand(-1)} />
          </div>
        </div>
        <div className="gf-spectrum">
          {visible.map((i) => (
            <div key={i.id} className="gf-swatch" style={{ '--tint': tint(i) } as React.CSSProperties}>
              <Img item={i} />
              <span><i />{i.title}<em>{tint(i).toUpperCase()}</em></span>
            </div>
          ))}
        </div>
      </div>
    </Shell>
  );
}

/* ── 18 Moodboard — free canvas ───────────────────────────────── */

function MoodboardStudy(p: FlowProps) {
  const pick = (t: string) => p.items.find((i) => i.title === t);
  const cards: [string, number, number, number, number][] = [
    ['Desert orb', 140, 150, 420, -3], ['Foam pod', 600, 110, 300, 2], ['Moon stairs', 950, 170, 230, -2],
    ['Glass infrastructure', 330, 470, 380, 1.5], ['Fluted glass', 760, 430, 320, -1], ['Gobo shadow study', 1110, 470, 260, 3],
  ];
  return (
    <Shell className="gf-board">
      <header className="gf-top">
        <div className="gf-word"><span className="gf-mark" />FileBrowser<span className="gf-slash">/</span><em>Boards</em><span className="gf-slash">/</span><b>Aize launch — look dev</b></div>
        <span />
        <div className="gf-right"><span className="gf-avatars"><i>RA</i><i>JM</i><i>+2</i></span><button className="gf-btn-white"><ExternalLink size={14} />Build scene in C4D</button></div>
      </header>
      <svg className="gf-links" viewBox="0 0 1512 982" preserveAspectRatio="none">
        <path d="M560 380 C 620 440, 640 480, 700 520" /><path d="M900 300 C 960 360, 1000 400, 1080 470" />
      </svg>
      {cards.map(([t, x, y, w, r]) => {
        const it = pick(t);
        return it ? (
          <figure key={t} className="gf-card" style={{ left: x, top: y, width: w, transform: `rotate(${r}deg)` }}>
            <Img item={it} /><figcaption>{t}</figcaption>
          </figure>
        ) : null;
      })}
      <div className="gf-sticky" style={{ left: 1230, top: 150, transform: 'rotate(3deg)' }}>Warm key from the orb, cool sky fill. Keep the sand dark.</div>
      <div className="gf-sticky blue" style={{ left: 150, top: 640, transform: 'rotate(-2deg)' }}>Hero shot = glass structure + gobo shadows across it?</div>
      <div className="gf-swatchrow gf-glass" style={{ left: 1150, top: 770 }}>{['#d9a441', '#22336b', '#86b3d9', '#e9a25b', '#111'].map((c) => <i key={c} style={{ background: c }} />)}<span>Palette</span></div>
      <nav className="gf-tools gf-glass">
        {[MousePointer2, Hand, StickyNote, ImagePlus, Tag].map((I, n) => <button key={n} aria-pressed={n === 0}><I size={17} /></button>)}
      </nav>
      <div className="gf-zoom gf-glass"><button>−</button><span>64%</span><button>+</button><ZoomIn size={14} /></div>
      <div className="gf-drawer gf-glass">
        <p>Library</p>
        {p.items.slice(0, 8).map((i) => <span key={i.id}><Img item={i} /></span>)}
      </div>
    </Shell>
  );
}

/* ── 19 River — timeline ──────────────────────────────────────── */

function RiverStudy(p: FlowProps) {
  const groups = useMemo(() => {
    const map = new Map<string, LibraryItem[]>();
    for (const i of p.items) {
      const k = new Date(i.createdAt).toDateString();
      map.set(k, [...(map.get(k) ?? []), i]);
    }
    return [...map.entries()];
  }, [p.items]);
  return (
    <Shell>
      <Top p={p} view="Timeline" />
      <div className="gf-river">
        {groups.map(([day, its]) => {
          const d = new Date(day);
          return (
            <section key={day} className="gf-day">
              <header>
                <b>{d.getDate()}</b>
                <span>{d.toLocaleDateString(undefined, { month: 'short' })}<em>{d.toLocaleDateString(undefined, { weekday: 'long' })}</em></span>
                <small>{its.length} scenes · {totalSize(its)}</small>
              </header>
              <div className="gf-day-tiles" data-n={its.length}>{its.map((i) => <Tile key={i.id} item={i} />)}</div>
            </section>
          );
        })}
      </div>
      <div className="gf-scrub gf-glass"><span>Dec 2026</span><div className="gf-bar"><i style={{ width: '22%' }} /></div><span>Today</span></div>
    </Shell>
  );
}

/* ── 20 Daylight — light variant of the wall ──────────────────── */

function DaylightStudy(p: FlowProps) {
  useAutoSelect(p);
  const s = p.selected;
  return (
    <Shell className="gf-light" tintOf={s}>
      <Top p={p} />
      <Wall items={p.items} selectedId={s?.id} onSelect={p.select} className="gf-wall-gutter" />
      {s && (
        <aside className="gf-peek gf-glass">
          <span className="gf-peek-thumb"><Img item={s} /></span>
          <div className="gf-peek-title"><b>{s.title}</b><span>{typeOf(s).single} · {s.renderer} · {formatBytes(s.c4dSizeBytes)}</span></div>
          <span className="gf-peek-div" />
          <div className="gf-peek-meta"><span><em>Polygons</em>{polys(s)}</span><span><em>Status</em><Status item={s} /></span></div>
          <button className="gf-btn-white" onClick={() => p.onOpen(s.id)}><ExternalLink size={14} />Open in Cinema 4D</button>
          <button className="gf-icon" aria-label="Info"><Info size={15} /></button>
        </aside>
      )}
    </Shell>
  );
}

const STUDIES: Record<FlowStudy, React.FC<FlowProps>> = {
  wall: WallStudy,
  focus: (p) => <FocusView p={p} />,
  search: SearchStudy,
  collections: CollectionsStudy,
  collection: CollectionStudy,
  drop: DropStudy,
  importing: ImportingStudy,
  repair: RepairStudy,
  select: SelectStudy,
  edit: (p) => <FocusView p={p} edit />,
  compare: CompareStudy,
  onboarding: OnboardingStudy,
  settings: SettingsStudy,
  send: SendStudy,
  list: ListStudy,
  cinema: CinemaStudy,
  spectrum: SpectrumStudy,
  moodboard: MoodboardStudy,
  river: RiverStudy,
  daylight: DaylightStudy,
};

export function GalleryFlow({ study, ...props }: FlowProps & { study: FlowStudy }) {
  const View = STUDIES[study];
  return <View {...props} />;
}

