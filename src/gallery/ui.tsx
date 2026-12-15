import React, { useEffect, useReducer, useState } from 'react';
import { AlertTriangle, Box, ExternalLink, FileBox, Layers, Lightbulb, Maximize2, Sparkles, Check } from 'lucide-react';
import type { AssetType, LibraryItem } from '../types';
import { formatBytes, formatNumber, getThumbUrl } from '../utils/format';

/* ── Asset types ─────────────────────────────────────────────── */

export const TYPES: { value: AssetType; label: string; single: string; Icon: typeof Box }[] = [
  { value: 'model', label: 'Models', single: 'Model', Icon: Box },
  { value: 'light_setup', label: 'Lighting', single: 'Light setup', Icon: Lightbulb },
  { value: 'mograph', label: 'MoGraph', single: 'MoGraph', Icon: Sparkles },
  { value: 'uncategorized', label: 'Other', single: 'Other', Icon: Layers },
];
export const isReferenceImage = (item: LibraryItem) => /\.(?:jpe?g|png)$/i.test(item.sceneFilename);
const IMAGE_TYPE = { ...TYPES[3], label: 'Images', single: 'Image' };
export const typeOf = (i: LibraryItem) => isReferenceImage(i) ? IMAGE_TYPE : (TYPES.find((t) => t.value === i.assetType) ?? TYPES[3]);

/** Collection colors are user-picked; show them half-way to gray so they label without competing with the renders. */
export const collectionColor = (color: string) => `color-mix(in oklab, ${color} 50%, #8b8b8b)`;

/** "3 scenes", "31 images", or "50 items" when a list mixes both. */
export function countLabel(list: LibraryItem[]) {
  const images = list.filter(isReferenceImage).length;
  const one = list.length && images === list.length ? 'image' : images ? 'item' : 'scene';
  return `${list.length} ${one}${list.length === 1 ? '' : 's'}`;
}

export const sizeOf = (items: LibraryItem[]) => formatBytes(items.reduce((n, i) => n + i.c4dSizeBytes, 0));
export const polys = (i: LibraryItem) => (i.stats ? formatNumber(i.stats.polygonCount) : '—');

/* ── Dominant color, sampled from each preview ───────────────── */

const FALLBACK = '#3a3a3e';
const tintCache = new Map<string, string>();
const pending = new Set<string>();
const subscribers = new Set<() => void>();
const keyOf = (i: LibraryItem) => `${i.id}:${i.thumbnailUpdatedAt}`;

function sample(item: LibraryItem) {
  const key = keyOf(item);
  if (!item.thumbnailFile || tintCache.has(key) || pending.has(key)) return;
  pending.add(key);
  const url = getThumbUrl(item.id, item.thumbnailUpdatedAt);
  const img = new Image();
  if (!url.startsWith('fb-thumb:')) img.crossOrigin = 'anonymous';
  const done = (hex: string) => {
    pending.delete(key);
    tintCache.set(key, hex);
    subscribers.forEach((fn) => fn());
  };
  img.onload = () => {
    try {
      const size = 28;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return done(FALLBACK);
      ctx.drawImage(img, 0, 0, size, size);
      const data = ctx.getImageData(0, 0, size, size).data;
      // Weight each pixel by its colorfulness so the hero color wins over neutral backgrounds.
      let r = 0, g = 0, b = 0, w = 0, ar = 0, ag = 0, ab = 0;
      for (let p = 0; p < data.length; p += 4) {
        const pr = data[p], pg = data[p + 1], pb = data[p + 2];
        const max = Math.max(pr, pg, pb), min = Math.min(pr, pg, pb);
        const chroma = (max - min) / 255;
        const weight = chroma * chroma * (max / 255);
        r += pr * weight; g += pg * weight; b += pb * weight; w += weight;
        ar += pr; ag += pg; ab += pb;
      }
      const n = data.length / 4;
      // Near-neutral renders fall back to their plain average.
      const raw = w > 0.5 ? toHex(r / w, g / w, b / w) : toHex(ar / n, ag / n, ab / n);
      const c = hsl(raw);
      done(fromHsl(c.h, c.s < 0.12 ? c.s : Math.min(0.85, c.s * 1.1), Math.min(0.68, Math.max(c.s < 0.12 ? 0.3 : 0.42, c.l))));
    } catch {
      done(FALLBACK); // canvas tainted by a cross-origin preview
    }
  };
  img.onerror = () => done(FALLBACK);
  img.src = url;
}

/** Returns a lookup for each item's dominant preview color, re-rendering as samples land. */
export function useTints(items: (LibraryItem | null | undefined)[]) {
  const [, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    subscribers.add(bump);
    return () => { subscribers.delete(bump); };
  }, []);
  useEffect(() => {
    items.forEach((i) => i && sample(i));
  }, [items]);
  return (i?: LibraryItem | null) => (i ? tintCache.get(keyOf(i)) ?? FALLBACK : FALLBACK);
}

const toHex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;

function fromHsl(h: number, s: number, l: number) {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return toHex(f(0) * 255, f(8) * 255, f(4) * 255);
}

export function hsl(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

/* ── Primitives ──────────────────────────────────────────────── */

export function Img({ item, className, onLoad }: { item?: LibraryItem | null; className?: string; onLoad?: React.ReactEventHandler<HTMLImageElement> }) {
  if (!item?.thumbnailFile) return <span className={`gf-noimg ${className ?? ''}`}><FileBox size={22} strokeWidth={1.4} /></span>;
  return <img className={className} src={getThumbUrl(item.id, item.thumbnailUpdatedAt)} alt="" draggable={false} onLoad={onLoad} />;
}

export function Status({ item }: { item: LibraryItem }) {
  const n = item.missingAssets.length;
  return <span className="gf-status" data-warn={n > 0}><i />{n ? `${n} missing` : 'Ready'}</span>;
}

export type TileState = 'check' | 'dim' | 'warn' | undefined;
export const DEFAULT_THUMBNAIL_OPTIONS = {
  showName: true, showInfo: true, showExtension: false, showExtensionLabel: false,
  showAnnotation: false, showSubfolders: false,
  info: 'scene' as 'scene' | 'dimensions' | 'size' | 'renderer',
};
export type ThumbnailOptions = typeof DEFAULT_THUMBNAIL_OPTIONS;

export function Tile({
  item, tint, state, selected, busy, onPick, onOpen, onDetails, onDragStart, options = DEFAULT_THUMBNAIL_OPTIONS,
}: {
  item: LibraryItem;
  tint: string;
  state?: TileState;
  selected?: boolean;
  busy?: string;
  onPick: (e: React.MouseEvent | React.KeyboardEvent) => void;
  onOpen?: () => void;
  onDetails?: () => void;
  onDragStart?: (e: React.DragEvent) => void;
  options?: ThumbnailOptions;
}) {
  const [dimensions, setDimensions] = useState('');
  const extension = item.sceneFilename.match(/\.[^.]+$/)?.[0] ?? '';
  const info = {
    scene: [typeOf(item).single, item.renderer].filter(Boolean).join(' · '),
    dimensions: item.thumbnailFile ? dimensions : '',
    size: formatBytes(item.c4dSizeBytes),
    renderer: item.renderer,
  }[options.info];
  const caption = busy || (options.showInfo && info);
  return (
    <div
      className={`gf-tile${busy ? ' gf-pending' : ''}`}
      role="button"
      tabIndex={0}
      data-mark={state}
      data-item-id={item.id}
      aria-pressed={selected}
      aria-label={item.title}
      draggable={!!onDragStart}
      onDragStart={onDragStart}
      onClick={onPick}
      onDoubleClick={onDetails}
      onKeyDown={(e) => {
        // Space is Quick Look, handled app-wide so it also works on hover.
        if (e.key === 'Enter') { e.preventDefault(); onDetails?.(); }
      }}
      style={{ '--tint': tint } as React.CSSProperties}
    >
      <Img key={item.thumbnailUpdatedAt} item={item} onLoad={({ currentTarget: image }) => {
        setDimensions(`${image.naturalWidth} × ${image.naturalHeight}`);
      }} />
      {busy && <span className="gf-shimmer" />}
      {options.showExtensionLabel && extension && <span className="ga-tile-extension">{extension.slice(1).toUpperCase()}</span>}
      {(options.showName || caption || (options.showAnnotation && item.notes)) && (
        <span className={`gf-cap${busy ? ' show' : ''}`}>
          {options.showName && <b>{item.title}{options.showExtension && !item.title.toLowerCase().endsWith(extension.toLowerCase()) ? extension : ''}</b>}
          {caption && <span>{caption}</span>}
          {options.showAnnotation && item.notes && <span className="ga-tile-note">{item.notes}</span>}
        </span>
      )}
      {!busy && (
        <span className="gf-quick ga-quick">
          {onOpen && !isReferenceImage(item) && <button type="button" title="Open in Cinema 4D" onClick={(e) => { e.stopPropagation(); onOpen(); }}><ExternalLink size={14} /></button>}
          {onDetails && <button type="button" title="Details" onClick={(e) => { e.stopPropagation(); onDetails(); }}><Maximize2 size={14} /></button>}
        </span>
      )}
      {state === 'check' && <span className="gf-check"><Check size={14} strokeWidth={3} /></span>}
      {item.missingAssets.length > 0 && !busy && state !== 'dim' && (
        <span className="gf-warnpill"><AlertTriangle size={12} />{item.missingAssets.length} missing</span>
      )}
    </div>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="gf-switch" data-on={on} onClick={() => onChange(!on)} />;
}
