import React, { useEffect, useRef } from 'react';
import {
  AlertTriangle, Box, ChevronDown, ChevronRight, CircleCheck, Download, ExternalLink, FolderOpen, Hash,
  ImageOff, Layers, LayoutGrid, Lightbulb, Plus, Search, Settings, Sparkles, Upload, Wand2,
} from 'lucide-react';
import type { AssetType, LibraryItem, LibrarySummary, QueryFilters } from './types';
import { formatBytes, formatNumber, formatRelativeDate, getThumbUrl } from './utils/format';

export const DESIGN_ROUTES = ['graphite', 'studio', 'viewport', 'ledger', 'gallery'] as const;
export type DesignRoute = typeof DESIGN_ROUTES[number];

export interface RouteProps {
  items: LibraryItem[];
  summary: LibrarySummary;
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
  { value: 'uncategorized', label: 'Other', single: 'Uncategorized', Icon: Layers },
];

const VIEWS = [
  { value: 'all', label: 'All assets', key: 'totalItems', Icon: LayoutGrid },
  { value: 'missing_assets', label: 'Missing files', key: 'missingAssetsCount', Icon: AlertTriangle },
  { value: 'no_thumbnail', label: 'No preview', key: 'noThumbnailCount', Icon: ImageOff },
  { value: 'pending_repath', label: 'Needs repath', key: 'pendingRepathCount', Icon: Wand2 },
] as const;

const SORTS = [
  ['created_desc', 'Recently added'],
  ['updated_desc', 'Recently modified'],
  ['title_asc', 'Name'],
  ['size_desc', 'File size'],
] as const;

const typeOf = (item: LibraryItem) => TYPES.find(({ value }) => value === item.assetType) ?? TYPES[3];
const shortDate = (ts: number) => new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

function status(item: LibraryItem) {
  if (item.missingAssets.length) return { tone: 'warn', label: `${item.missingAssets.length} missing` } as const;
  if (item.importMode === 'importing') return { tone: 'busy', label: 'Importing' } as const;
  return { tone: 'ok', label: 'Ready' } as const;
}

function properties(item: LibraryItem): [string, string][] {
  return [
    ['Type', typeOf(item).single],
    ['Renderer', item.renderer || '—'],
    ['Cinema 4D', item.c4dVersion || '—'],
    ['Scene size', formatBytes(item.c4dSizeBytes)],
    ['Linked files', String(item.poolAssets.length)],
    ['Added', shortDate(item.createdAt)],
    ['Modified', formatRelativeDate(item.updatedAt)],
  ];
}

function sceneStats(item: LibraryItem): [string, string][] {
  const s = item.stats;
  return [
    ['Objects', s ? formatNumber(s.objectCount) : '—'],
    ['Polygons', s ? formatNumber(s.polygonCount) : '—'],
    ['Materials', s ? formatNumber(s.materialCount) : '—'],
    ['Lights', s ? formatNumber(s.lightCount) : '—'],
  ];
}

function scopeLabel(filters: QueryFilters) {
  if (filters.smartView && filters.smartView !== 'all') return VIEWS.find(({ value }) => value === filters.smartView)!.label;
  if (filters.assetType && filters.assetType !== 'all') return TYPES.find(({ value }) => value === filters.assetType)!.label;
  if (filters.tag) return `#${filters.tag}`;
  return 'All assets';
}

function useLibrary(p: RouteProps) {
  const searchRef = useRef<HTMLInputElement>(null);
  const { items, selected, select } = p;

  useEffect(() => {
    if (!selected && items.length) select(items[0].id);
  }, [items, selected, select]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const set = (patch: Partial<QueryFilters>) => p.setFilters((f) => ({ ...f, ...patch }));
  return {
    searchRef,
    search: p.filters.search ?? '',
    setSearch: (search: string) => set({ search }),
    setView: (smartView: QueryFilters['smartView']) => set({ smartView, assetType: 'all', tag: null }),
    setType: (assetType: QueryFilters['assetType']) => set({ assetType, smartView: 'all', tag: null }),
    setTag: (tag: string | null) => set({ tag, smartView: 'all', assetType: 'all' }),
    setSort: (sortBy: QueryFilters['sortBy']) => set({ sortBy }),
    isView: (v: string) => (p.filters.smartView ?? 'all') === v && (p.filters.assetType ?? 'all') === 'all' && !p.filters.tag,
    isType: (t: string) => (p.filters.assetType ?? 'all') === t && (p.filters.smartView ?? 'all') === 'all',
    tags: Object.entries(p.summary.byTag).sort((a, b) => b[1] - a[1]),
  };
}

function Thumb({ item }: { item: LibraryItem }) {
  return item.thumbnailFile
    ? <img src={getThumbUrl(item.id, item.thumbnailUpdatedAt)} alt="" draggable={false} />
    : <span className="dr-noimg"><ImageOff size={20} strokeWidth={1.5} /></span>;
}

function PropList({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="dr-props">
      {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
    </dl>
  );
}

function Status({ item }: { item: LibraryItem }) {
  const s = status(item);
  return <span className="dr-status" data-tone={s.tone}><i />{s.label}</span>;
}

function SortSelect({ value, onChange, className }: { value?: string; onChange: (v: QueryFilters['sortBy']) => void; className?: string }) {
  return (
    <label className={className}>
      <select aria-label="Sort assets" value={value ?? 'created_desc'} onChange={(e) => onChange(e.target.value as QueryFilters['sortBy'])}>
        {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <ChevronDown size={14} />
    </label>
  );
}

function Empty({ label = 'No assets match this view.' }: { label?: string }) {
  return <div className="dr-empty"><Search size={18} strokeWidth={1.5} /><p>{label}</p></div>;
}

/* ── 1. Graphite — dark, quiet, keyboard-first ────────────────── */

function Graphite(p: RouteProps) {
  const lib = useLibrary(p);
  const s = p.selected;
  return (
    <div className="dr dr-graphite">
      <aside className="g-side">
        <div className="g-brand">
          <span className="g-logo">F</span>
          <div><b>FileBrowser</b><small>Sample library</small></div>
          <ChevronDown size={14} />
        </div>
        <nav>
          <p className="g-label">Library</p>
          {VIEWS.map(({ value, label, key, Icon }) => (
            <button key={value} className="g-nav" aria-pressed={lib.isView(value)} onClick={() => lib.setView(value)}>
              <Icon size={15} strokeWidth={1.75} /><span>{label}</span><em>{p.summary[key]}</em>
            </button>
          ))}
          <p className="g-label">Types</p>
          {TYPES.map(({ value, label }) => (
            <button key={value} className="g-nav" aria-pressed={lib.isType(value)} onClick={() => lib.setType(value)}>
              <i className={`g-swatch t-${value}`} /><span>{label}</span><em>{p.summary.byAssetType[value] ?? 0}</em>
            </button>
          ))}
          {lib.tags.length > 0 && <p className="g-label">Tags</p>}
          {lib.tags.map(([tag, n]) => (
            <button key={tag} className="g-nav" aria-pressed={p.filters.tag === tag} onClick={() => lib.setTag(p.filters.tag === tag ? null : tag)}>
              <Hash size={15} strokeWidth={1.75} /><span>{tag}</span><em>{n}</em>
            </button>
          ))}
        </nav>
        <div className="g-foot">
          <span className="g-bridge" data-on={p.bridgeConnected}><i />Cinema 4D {p.bridgeConnected ? 'connected' : 'offline'}</span>
          <button className="g-icon" aria-label="Settings" onClick={p.onSettings}><Settings size={15} /></button>
        </div>
      </aside>

      <main className="g-main">
        <header className="g-bar">
          <div className="g-crumb"><span>Library</span><ChevronRight size={14} /><b>{scopeLabel(p.filters)}</b><em>{p.items.length}</em></div>
          <label className="g-find">
            <Search size={14} />
            <input ref={lib.searchRef} placeholder="Search assets…" value={lib.search} onChange={(e) => lib.setSearch(e.target.value)} />
            <kbd>Ctrl K</kbd>
          </label>
          <SortSelect className="g-select" value={p.filters.sortBy} onChange={lib.setSort} />
          <button className="g-primary" onClick={p.onImport}><Plus size={14} />Import</button>
        </header>
        <div className="g-grid">
          {p.items.map((item) => (
            <button key={item.id} className="g-card" aria-pressed={s?.id === item.id} onClick={() => p.select(item.id)} onDoubleClick={() => p.onOpen(item.id)}>
              <span className="g-thumb"><Thumb item={item} /></span>
              <span className="g-cap"><b>{item.title}</b><span>{typeOf(item).single} · {formatBytes(item.c4dSizeBytes)}</span></span>
            </button>
          ))}
          {!p.items.length && <Empty />}
        </div>
      </main>

      {s && (
        <aside className="g-inspector">
          <div className="g-preview"><Thumb item={s} /></div>
          <div className="g-head">
            <h2>{s.title}</h2>
            <code>{s.sceneFilename}</code>
          </div>
          <div className="g-actions">
            <button className="g-primary wide" onClick={() => p.onOpen(s.id)}><ExternalLink size={14} />Open in Cinema 4D</button>
            <button className="g-ghost" aria-label="Reveal in Explorer" onClick={() => p.onReveal(s.id)}><FolderOpen size={14} /></button>
            <button className="g-ghost" aria-label="Export standalone" onClick={() => p.onExport(s.id)}><Download size={14} /></button>
          </div>
          <section><h3>Properties</h3><PropList rows={properties(s)} /></section>
          <section><h3>Status</h3><Status item={s} /></section>
          {s.tags.length > 0 && <section><h3>Tags</h3><div className="g-tags">{s.tags.map((t) => <span key={t}>{t}</span>)}</div></section>}
        </aside>
      )}
    </div>
  );
}

/* ── 2. Studio — crisp light SaaS, drawer detail ──────────────── */

function Studio(p: RouteProps) {
  const lib = useLibrary(p);
  const s = p.selected;
  const tabs = [{ value: 'all', label: 'All', count: p.summary.totalItems }, ...TYPES.map((t) => ({ value: t.value, label: t.label, count: p.summary.byAssetType[t.value] ?? 0 }))];
  return (
    <div className="dr dr-studio">
      <header className="s-top">
        <div className="s-brand"><span className="s-mark" /><b>FileBrowser</b><span className="s-sep">/</span><span>Sample library</span></div>
        <label className="s-find">
          <Search size={15} />
          <input ref={lib.searchRef} placeholder="Search by name, tag or file" value={lib.search} onChange={(e) => lib.setSearch(e.target.value)} />
          <kbd>Ctrl K</kbd>
        </label>
        <div className="s-right">
          <span className="s-bridge" data-on={p.bridgeConnected}><i />{p.bridgeConnected ? 'Bridge connected' : 'Bridge offline'}</span>
          <button className="s-icon" aria-label="Settings" onClick={p.onSettings}><Settings size={16} /></button>
          <button className="s-primary" onClick={p.onImport}><Upload size={15} />Import</button>
        </div>
      </header>
      <nav className="s-tabs">
        {tabs.map((t) => (
          <button key={t.value} aria-pressed={lib.isType(t.value)} onClick={() => lib.setType(t.value as QueryFilters['assetType'])}>
            {t.label}<em>{t.count}</em>
          </button>
        ))}
      </nav>
      <div className="s-body">
        <main className="s-main">
          <div className="s-toolbar">
            <div>
              <h1>{scopeLabel(p.filters)}</h1>
              <p>{p.items.length} {p.items.length === 1 ? 'asset' : 'assets'} · {formatBytes(p.items.reduce((n, i) => n + i.c4dSizeBytes, 0))}</p>
            </div>
            <div className="s-chips">
              {VIEWS.slice(1).map(({ value, label, key }) => (
                <button key={value} aria-pressed={lib.isView(value)} onClick={() => lib.setView(lib.isView(value) ? 'all' : value)}>
                  {label}<em>{p.summary[key]}</em>
                </button>
              ))}
              <SortSelect className="s-select" value={p.filters.sortBy} onChange={lib.setSort} />
            </div>
          </div>
          <div className="s-grid">
            {p.items.map((item) => (
              <button key={item.id} className="s-card" aria-pressed={s?.id === item.id} onClick={() => p.select(item.id)} onDoubleClick={() => p.onOpen(item.id)}>
                <span className="s-thumb"><Thumb item={item} /></span>
                <span className="s-cap">
                  <b>{item.title}</b>
                  <span><i className={`s-dot t-${item.assetType}`} />{typeOf(item).single}<span className="s-size">{formatBytes(item.c4dSizeBytes)}</span></span>
                </span>
              </button>
            ))}
            {!p.items.length && <Empty />}
          </div>
        </main>
        {s && (
          <aside className="s-drawer">
            <div className="s-preview"><Thumb item={s} /></div>
            <div className="s-head">
              <div><h2>{s.title}</h2><p>{s.sceneFilename}</p></div>
              <Status item={s} />
            </div>
            <div className="s-actions">
              <button className="s-primary" onClick={() => p.onOpen(s.id)}>Open in Cinema 4D</button>
              <button className="s-secondary" onClick={() => p.onReveal(s.id)}>Reveal</button>
              <button className="s-secondary" onClick={() => p.onExport(s.id)}>Export</button>
            </div>
            <section>
              <h3>Scene</h3>
              <div className="s-stats">{sceneStats(s).map(([k, v]) => <div key={k}><b>{v}</b><span>{k}</span></div>)}</div>
            </section>
            <section><h3>Details</h3><PropList rows={properties(s)} /></section>
            {s.tags.length > 0 && <section><h3>Tags</h3><div className="s-tags">{s.tags.map((t) => <span key={t}>{t}</span>)}</div></section>}
          </aside>
        )}
      </div>
    </div>
  );
}

/* ── 3. Viewport — DCC-native, hero preview, attribute panel ──── */

function Viewport(p: RouteProps) {
  const lib = useLibrary(p);
  const s = p.selected;
  return (
    <div className="dr dr-viewport">
      <header className="v-menu">
        <span className="v-app"><Box size={14} />FileBrowser</span>
        {['File', 'Edit', 'Library', 'View', 'Window'].map((m) => <span key={m} className="v-menuitem">{m}</span>)}
        <span className="v-spacer" />
        <span className="v-pill" data-on={p.bridgeConnected}><i />Cinema 4D 2025 · {p.bridgeConnected ? 'Live' : 'Offline'}</span>
        <button className="v-tool" aria-label="Settings" onClick={p.onSettings}><Settings size={14} /></button>
      </header>
      <div className="v-body">
        <aside className="v-panel v-browser">
          <div className="v-tabbar"><span aria-current="true">Assets</span><span>Collections</span><span>Pool</span></div>
          <div className="v-tools">
            <label className="v-find">
              <Search size={13} />
              <input ref={lib.searchRef} placeholder="Filter" value={lib.search} onChange={(e) => lib.setSearch(e.target.value)} />
            </label>
            <button className="v-tool" aria-label="Import" onClick={p.onImport}><Plus size={14} /></button>
          </div>
          <div className="v-types">
            <button aria-pressed={lib.isType('all')} onClick={() => lib.setType('all')}>All</button>
            {TYPES.map(({ value, Icon, label }) => (
              <button key={value} aria-pressed={lib.isType(value)} title={label} onClick={() => lib.setType(value)}><Icon size={13} />{p.summary.byAssetType[value] ?? 0}</button>
            ))}
          </div>
          <div className="v-colhead"><span>Name</span><span>Size</span></div>
          <div className="v-list">
            {p.items.map((item) => {
              const { Icon } = typeOf(item);
              return (
                <button key={item.id} className="v-row" aria-pressed={s?.id === item.id} onClick={() => p.select(item.id)} onDoubleClick={() => p.onOpen(item.id)}>
                  <span className="v-mini"><Thumb item={item} /></span>
                  <span className="v-name"><b>{item.title}</b><span><Icon size={11} />{typeOf(item).single}</span></span>
                  <span className="v-num">{formatBytes(item.c4dSizeBytes)}</span>
                </button>
              );
            })}
            {!p.items.length && <Empty label="No assets" />}
          </div>
          <footer className="v-statusbar">{p.items.length} of {p.summary.totalItems} assets</footer>
        </aside>

        <main className="v-stage">
          <div className="v-viewport">
            {s ? <Thumb item={s} /> : <Empty label="Select an asset" />}
            {s && <>
              <span className="v-hud tl">Perspective · {s.renderer}</span>
              <span className="v-hud tr">{s.sceneFilename}</span>
              <span className="v-hud bl">{typeOf(s).single}</span>
            </>}
          </div>
          <div className="v-strip">
            {p.items.map((item, i) => (
              <button key={item.id} aria-pressed={s?.id === item.id} onClick={() => p.select(item.id)}>
                <Thumb item={item} /><span>{String(i + 1).padStart(2, '0')}</span>
              </button>
            ))}
          </div>
        </main>

        <aside className="v-panel v-attrs">
          <div className="v-tabbar"><span aria-current="true">Attributes</span><span>Layers</span></div>
          {s ? (
            <div className="v-scroll">
              <div className="v-objhead"><b>{s.title}</b><Status item={s} /></div>
              <details open>
                <summary>Basic</summary>
                <div className="v-fields">
                  <label><span>Name</span><input value={s.title} readOnly /></label>
                  <label><span>File</span><input value={s.sceneFilename} readOnly /></label>
                  <label><span>Type</span><input value={typeOf(s).single} readOnly /></label>
                  <label><span>Tags</span><input value={s.tags.join(', ') || '—'} readOnly /></label>
                </div>
              </details>
              <details open>
                <summary>Scene</summary>
                <PropList rows={[['Renderer', s.renderer || '—'], ['Version', s.c4dVersion || '—'], ...sceneStats(s)]} />
              </details>
              <details open>
                <summary>Files</summary>
                <PropList rows={[['Scene size', formatBytes(s.c4dSizeBytes)], ['Linked', String(s.poolAssets.length)], ['Missing', String(s.missingAssets.length)], ['Modified', formatRelativeDate(s.updatedAt)]]} />
              </details>
              <div className="v-actions">
                <button className="v-primary" onClick={() => p.onOpen(s.id)}>Open in Cinema 4D</button>
                <div>
                  <button onClick={() => p.onReveal(s.id)}>Reveal</button>
                  <button onClick={() => p.onExport(s.id)}>Export</button>
                </div>
              </div>
            </div>
          ) : <Empty label="Nothing selected" />}
        </aside>
      </div>
    </div>
  );
}

/* ── 4. Ledger — table-first asset database ───────────────────── */

function Ledger(p: RouteProps) {
  const lib = useLibrary(p);
  const s = p.selected;
  return (
    <div className="dr dr-ledger">
      <aside className="l-rail">
        <span className="l-logo">F</span>
        <button aria-label="Library" aria-current="true"><LayoutGrid size={18} /></button>
        <button aria-label="Import" onClick={p.onImport}><Upload size={18} /></button>
        <span className="l-grow" />
        <button aria-label="Settings" onClick={p.onSettings}><Settings size={18} /></button>
      </aside>
      <div className="l-page">
        <header className="l-head">
          <div>
            <p className="l-eyebrow">Sample library</p>
            <h1>Assets</h1>
          </div>
          <div className="l-head-actions">
            <span className="l-bridge" data-on={p.bridgeConnected}><i />{p.bridgeConnected ? 'Cinema 4D connected' : 'Cinema 4D offline'}</span>
            <button className="l-primary" onClick={p.onImport}><Plus size={15} />Import scenes</button>
          </div>
        </header>
        <nav className="l-views">
          {VIEWS.map(({ value, label, key }) => (
            <button key={value} aria-pressed={lib.isView(value)} onClick={() => lib.setView(value)}>{label}<em>{p.summary[key]}</em></button>
          ))}
        </nav>
        <div className="l-toolbar">
          <label className="l-find">
            <Search size={15} />
            <input ref={lib.searchRef} placeholder="Search assets" value={lib.search} onChange={(e) => lib.setSearch(e.target.value)} />
          </label>
          <label className="l-filter">
            <span>Type</span>
            <select value={p.filters.assetType ?? 'all'} onChange={(e) => lib.setType(e.target.value as QueryFilters['assetType'])}>
              <option value="all">Any</option>
              {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
            <ChevronDown size={13} />
          </label>
          <label className="l-filter">
            <span>Sort</span>
            <select value={p.filters.sortBy ?? 'created_desc'} onChange={(e) => lib.setSort(e.target.value as QueryFilters['sortBy'])}>
              {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <ChevronDown size={13} />
          </label>
          <span className="l-count">{p.items.length} results</span>
        </div>
        <div className="l-split">
          <div className="l-tablewrap">
            <table className="l-table">
              <thead>
                <tr><th>Asset</th><th>Type</th><th>Renderer</th><th>Version</th><th className="num">Size</th><th>Tags</th><th>Added</th><th>Status</th></tr>
              </thead>
              <tbody>
                {p.items.map((item) => (
                  <tr key={item.id} aria-selected={s?.id === item.id} onClick={() => p.select(item.id)} onDoubleClick={() => p.onOpen(item.id)}>
                    <td>
                      <div className="l-asset">
                        <span className="l-thumb"><Thumb item={item} /></span>
                        <span><b>{item.title}</b><small>{item.sceneFilename}</small></span>
                      </div>
                    </td>
                    <td><span className={`l-type t-${item.assetType}`}>{typeOf(item).single}</span></td>
                    <td>{item.renderer || '—'}</td>
                    <td className="mono">{item.c4dVersion || '—'}</td>
                    <td className="num mono">{formatBytes(item.c4dSizeBytes)}</td>
                    <td><div className="l-tags">{item.tags.map((t) => <span key={t}>{t}</span>)}</div></td>
                    <td className="muted">{shortDate(item.createdAt)}</td>
                    <td><Status item={item} /></td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr><td colSpan={4}>{p.items.length} assets</td><td className="num mono">{formatBytes(p.items.reduce((n, i) => n + i.c4dSizeBytes, 0))}</td><td colSpan={3} /></tr>
              </tfoot>
            </table>
            {!p.items.length && <Empty />}
          </div>
          {s && (
            <aside className="l-detail">
              <div className="l-preview"><Thumb item={s} /></div>
              <h2>{s.title}</h2>
              <p className="l-file">{s.sceneFilename}</p>
              <div className="l-actions">
                <button className="l-primary" onClick={() => p.onOpen(s.id)}><ExternalLink size={14} />Open</button>
                <button className="l-secondary" onClick={() => p.onReveal(s.id)}>Reveal</button>
                <button className="l-secondary" onClick={() => p.onExport(s.id)}>Export</button>
              </div>
              <PropList rows={properties(s)} />
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── 5. Gallery — immersive, image-first ──────────────────────── */

function Gallery(p: RouteProps) {
  const lib = useLibrary(p);
  const s = p.selected;
  return (
    <div className="dr dr-gallery">
      <header className="x-top">
        <span className="x-word">FileBrowser</span>
        <div className="x-dock">
          <div className="x-seg">
            <button aria-pressed={lib.isType('all')} onClick={() => lib.setType('all')}>All</button>
            {TYPES.slice(0, 3).map((t) => (
              <button key={t.value} aria-pressed={lib.isType(t.value)} onClick={() => lib.setType(t.value)}>{t.label}</button>
            ))}
          </div>
          <label className="x-find">
            <Search size={15} />
            <input ref={lib.searchRef} placeholder="Search" value={lib.search} onChange={(e) => lib.setSearch(e.target.value)} />
          </label>
          <button className="x-import" onClick={p.onImport}><Plus size={15} />Import</button>
        </div>
        <div className="x-right">
          <span>{p.items.length} assets</span>
          <button aria-label="Settings" onClick={p.onSettings}><Settings size={16} /></button>
        </div>
      </header>
      <main className="x-wall">
        {p.items.map((item) => (
          <button key={item.id} className="x-tile" aria-pressed={s?.id === item.id} onClick={() => p.select(item.id)} onDoubleClick={() => p.onOpen(item.id)}>
            <Thumb item={item} />
            <span className="x-cap"><b>{item.title}</b><span>{typeOf(item).single} · {item.renderer}</span></span>
          </button>
        ))}
        {!p.items.length && <Empty />}
      </main>
      {s && (
        <aside className="x-card">
          <div className="x-card-head">
            <span className="x-mini"><Thumb item={s} /></span>
            <div><h2>{s.title}</h2><p>{typeOf(s).single} · {formatBytes(s.c4dSizeBytes)}</p></div>
          </div>
          <PropList rows={properties(s).slice(1, 5)} />
          <div className="x-meta">
            <Status item={s} />
            {s.tags.map((t) => <span key={t} className="x-tag">{t}</span>)}
          </div>
          <div className="x-actions">
            <button className="x-primary" onClick={() => p.onOpen(s.id)}><ExternalLink size={14} />Open in Cinema 4D</button>
            <button className="x-ghost" aria-label="Reveal in Explorer" onClick={() => p.onReveal(s.id)}><FolderOpen size={15} /></button>
            <button className="x-ghost" aria-label="Export standalone" onClick={() => p.onExport(s.id)}><Download size={15} /></button>
          </div>
        </aside>
      )}
      <footer className="x-foot">
        <span><CircleCheck size={13} />{p.summary.totalItems - p.summary.missingAssetsCount} ready</span>
        <span><AlertTriangle size={13} />{p.summary.missingAssetsCount} missing files</span>
        <span className="x-bridge" data-on={p.bridgeConnected}><i />Cinema 4D {p.bridgeConnected ? 'connected' : 'offline'}</span>
      </footer>
    </div>
  );
}

const ROUTES: Record<DesignRoute, React.FC<RouteProps>> = {
  graphite: Graphite,
  studio: Studio,
  viewport: Viewport,
  ledger: Ledger,
  gallery: Gallery,
};

export function DesignRouteView({ route, ...props }: RouteProps & { route: DesignRoute }) {
  const View = ROUTES[route];
  return <View {...props} />;
}
