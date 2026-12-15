import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ExternalLink, Hand, ImagePlus, Maximize, Maximize2, Minus, MousePointer2, Plus, Redo2, Search, StickyNote,
  Trash2, Undo2, X, LayoutDashboard,
} from 'lucide-react';
import type { LibraryItem } from '../types';
import { Img, hsl, isReferenceImage } from './ui';

/* ── Model + persistence ─────────────────────────────────────── */

export type NoteColor = 'yellow' | 'blue' | 'pink' | 'green';
export type BoardNode =
  | { id: string; kind: 'asset'; itemId: string; x: number; y: number; w: number; r: number }
  | { id: string; kind: 'note'; text: string; color: NoteColor; x: number; y: number; w: number; r: number };
export interface Board { id: string; name: string; nodes: BoardNode[]; createdAt: number; updatedAt: number }

const STORE_KEY = 'filebrowser.boards.v1';
const NOTE_COLORS: NoteColor[] = ['yellow', 'blue', 'pink', 'green'];
const uid = () => (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).slice(0, 12);
const tilt = () => Math.round((Math.random() * 5 - 2.5) * 10) / 10;
const heightOf = (n: BoardNode) => (n.kind === 'asset' ? n.w * 0.75 + 44 : Math.max(110, n.w * 0.62));

export function loadBoards(): Board[] {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as Board[]) : [];
  } catch {
    return [];
  }
}

export function useBoards() {
  const [boards, setBoards] = useState<Board[]>(loadBoards);
  useEffect(() => {
    const t = setTimeout(() => localStorage.setItem(STORE_KEY, JSON.stringify(boards)), 250);
    return () => clearTimeout(t);
  }, [boards]);
  return [boards, setBoards] as const;
}

export function newBoard(name: string, items: LibraryItem[] = []): Board {
  const now = Date.now();
  const nodes: BoardNode[] = items.map((item, n) => ({
    id: uid(), kind: 'asset', itemId: item.id,
    x: (n % 3) * 380 + (n % 2) * 30, y: Math.floor(n / 3) * 330 + (n % 3) * 24, w: 340, r: tilt(),
  }));
  return { id: uid(), name, nodes, createdAt: now, updatedAt: now };
}

/** A starter board so a fresh preview has something to play with. */
export function demoBoard(items: LibraryItem[]): Board {
  const by = (t: string) => items.find((i) => i.title === t);
  const layout: [string, number, number, number, number][] = [
    ['Desert orb', 0, 40, 440, -2.5], ['Foam pod', 480, 0, 320, 2], ['Moon stairs', 840, 60, 250, -1.5],
    ['Glass infrastructure', 200, 400, 400, 1.5], ['Fluted glass', 640, 380, 330, -1], ['Gobo shadow study', 1010, 420, 280, 2.5],
  ];
  const board = newBoard('Aize launch — look dev');
  board.nodes = layout.flatMap(([t, x, y, w, r]) => {
    const it = by(t);
    return it ? [{ id: uid(), kind: 'asset' as const, itemId: it.id, x, y, w, r }] : [];
  });
  if (!board.nodes.length) board.nodes = newBoard('', items.slice(0, 6)).nodes;
  board.nodes.push(
    { id: uid(), kind: 'note', text: 'Warm key from the orb, cool sky fill. Keep the sand dark.', color: 'yellow', x: 1130, y: 40, w: 210, r: 3 },
    { id: uid(), kind: 'note', text: 'Hero shot = glass structure + gobo shadows across it?', color: 'blue', x: 0, y: 560, w: 200, r: -2 },
  );
  return board;
}

/* ── Boards index ────────────────────────────────────────────── */

function BoardThumb({ board, items }: { board: Board; items: Map<string, LibraryItem> }) {
  if (!board.nodes.length) return <span className="ga-bthumb empty"><LayoutDashboard size={26} strokeWidth={1.3} /></span>;
  const minX = Math.min(...board.nodes.map((n) => n.x));
  const minY = Math.min(...board.nodes.map((n) => n.y));
  const maxX = Math.max(...board.nodes.map((n) => n.x + n.w));
  const maxY = Math.max(...board.nodes.map((n) => n.y + heightOf(n)));
  const pad = 40;
  const vw = maxX - minX + pad * 2, vh = maxY - minY + pad * 2;
  return (
    <span className="ga-bthumb">
      <span className="ga-bthumb-world" style={{ aspectRatio: `${vw} / ${vh}` }}>
        {board.nodes.map((n) => (
          <span key={n.id} className={`ga-bthumb-node ${n.kind === 'note' ? `note ${n.color}` : ''}`}
            style={{ left: `${((n.x - minX + pad) / vw) * 100}%`, top: `${((n.y - minY + pad) / vh) * 100}%`, width: `${(n.w / vw) * 100}%`, aspectRatio: n.kind === 'asset' ? '4 / 3' : '1.4', transform: `rotate(${n.r}deg)` }}>
            {n.kind === 'asset' && <Img item={items.get(n.itemId)} />}
          </span>
        ))}
      </span>
    </span>
  );
}

export function BoardsIndex({ boards, items, onOpen, onCreate, onDelete }: {
  boards: Board[]; items: LibraryItem[]; onOpen: (id: string) => void; onCreate: () => void; onDelete: (id: string) => void;
}) {
  const map = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const [confirm, setConfirm] = useState<string | null>(null);
  return (
    <div className="gf-page">
      <div className="ga-pagehead">
        <h1 className="gf-display">Boards</h1>
        <button className="gf-btn-white" onClick={onCreate}><Plus size={15} />New board</button>
      </div>
      <p className="ga-lede">Pin renders and notes on an open canvas to plan a look before you build it.</p>
      <div className="gf-collections">
        {[...boards].sort((a, b) => b.updatedAt - a.updatedAt).map((b) => (
          <div key={b.id} className="gf-col ga-boardcard">
            <button className="ga-boardcard-hit" onClick={() => onOpen(b.id)} aria-label={`Open ${b.name}`}><BoardThumb board={b} items={map} /></button>
            <span className="gf-col-meta">
              <b>{b.name || 'Untitled board'}</b>
              <span>{b.nodes.filter((n) => n.kind === 'asset').length} renders · {b.nodes.filter((n) => n.kind === 'note').length} notes</span>
            </span>
            <button className="ga-cardx gf-glass" aria-label={confirm === b.id ? 'Confirm delete board' : 'Delete board'}
              data-confirm={confirm === b.id} onClick={() => (confirm === b.id ? onDelete(b.id) : setConfirm(b.id))} onBlur={() => setConfirm(null)}>
              {confirm === b.id ? 'Delete?' : <Trash2 size={14} />}
            </button>
          </div>
        ))}
        <button className="gf-col gf-col-new" onClick={onCreate}>
          <span className="gf-mosaic"><LayoutDashboard size={28} strokeWidth={1.4} /><b>New board</b><span>Start from an empty canvas</span></span>
        </button>
      </div>
    </div>
  );
}

/* ── Canvas ──────────────────────────────────────────────────── */

type Tool = 'select' | 'hand' | 'note';
type Drag =
  | { mode: 'pan'; sx: number; sy: number; vx: number; vy: number }
  | { mode: 'move'; sx: number; sy: number; ids: Set<string>; base: BoardNode[]; before: BoardNode[]; moved: boolean }
  | { mode: 'resize'; sx: number; id: string; w0: number; before: BoardNode[] };

export function BoardCanvas({
  board, items, tintOf, active, onChange, onRename, onOpenItem, onOpenInC4d, onCopy, onBack,
}: {
  onBack: () => void;
  board: Board;
  items: LibraryItem[];
  tintOf: (i?: LibraryItem | null) => string;
  active: boolean;
  onChange: (nodes: BoardNode[]) => void;
  onRename: (name: string) => void;
  onOpenItem: (id: string) => void;
  onOpenInC4d: (ids: string[]) => void;
  onCopy: (text: string) => void;
}) {
  const itemMap = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const [nodes, setNodes] = useState<BoardNode[]>(board.nodes);
  const [view, setView] = useState({ x: 0, y: 0, zoom: 0.8 });
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [tool, setTool] = useState<Tool>('select');
  const [space, setSpace] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(true);
  const [find, setFind] = useState('');
  const [dropHot, setDropHot] = useState(false);
  const [, setHistoryTick] = useState(0);
  const canvasRef = useRef<HTMLDivElement>(null);
  const nodesRef = useRef(nodes);
  const viewRef = useRef(view);
  const drag = useRef<Drag | null>(null);
  const past = useRef<BoardNode[][]>([]);
  const future = useRef<BoardNode[][]>([]);
  nodesRef.current = nodes;
  viewRef.current = view;

  // Reset when switching boards.
  useEffect(() => {
    setNodes(board.nodes);
    past.current = [];
    future.current = [];
    setSelection(new Set());
    requestAnimationFrame(() => fit(board.nodes));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board.id]);

  // Push edits up (the parent debounces persistence).
  useEffect(() => {
    if (nodes !== board.nodes) onChange(nodes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes]);

  const record = useCallback((before: BoardNode[]) => {
    past.current = [...past.current.slice(-60), before];
    future.current = [];
    setHistoryTick((t) => t + 1);
  }, []);

  const commit = useCallback((fn: (ns: BoardNode[]) => BoardNode[]) => {
    record(nodesRef.current);
    setNodes(fn(nodesRef.current));
  }, [record]);

  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(nodesRef.current);
    setNodes(prev);
    setHistoryTick((t) => t + 1);
  }, []);

  const redo = useCallback(() => {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(nodesRef.current);
    setNodes(next);
    setHistoryTick((t) => t + 1);
  }, []);

  const toWorld = useCallback((clientX: number, clientY: number) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const v = viewRef.current;
    return { x: (clientX - rect.left - v.x) / v.zoom, y: (clientY - rect.top - v.y) / v.zoom };
  }, []);

  const centerWorld = useCallback(() => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return toWorld(rect.left + rect.width / 2, rect.top + rect.height * 0.45);
  }, [toWorld]);

  function fit(list: BoardNode[] = nodesRef.current) {
    const el = canvasRef.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    if (!list.length) { setView({ x: width / 2, y: height / 2.4, zoom: 1 }); return; }
    const minX = Math.min(...list.map((n) => n.x)), minY = Math.min(...list.map((n) => n.y));
    const maxX = Math.max(...list.map((n) => n.x + n.w)), maxY = Math.max(...list.map((n) => n.y + heightOf(n)));
    const availW = width - 220, availH = height - 260;
    const zoom = Math.min(1.25, Math.max(0.2, Math.min(availW / (maxX - minX), availH / (maxY - minY))));
    setView({ zoom, x: (width - (maxX - minX) * zoom) / 2 - minX * zoom, y: 96 + (availH - (maxY - minY) * zoom) / 2 - minY * zoom });
  }

  const zoomBy = useCallback((factor: number, cx?: number, cy?: number) => {
    const el = canvasRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (cx ?? rect.left + rect.width / 2) - rect.left;
    const py = (cy ?? rect.top + rect.height / 2) - rect.top;
    setView((v) => {
      const zoom = Math.min(3, Math.max(0.15, v.zoom * factor));
      const k = zoom / v.zoom;
      return { zoom, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  }, []);

  const addAsset = useCallback((itemId: string, at?: { x: number; y: number }) => {
    const p = at ?? centerWorld();
    const w = 320;
    const node: BoardNode = { id: uid(), kind: 'asset', itemId, x: p.x - w / 2, y: p.y - w * 0.4, w, r: tilt() };
    commit((ns) => [...ns, node]);
    setSelection(new Set([node.id]));
  }, [centerWorld, commit]);

  const addNote = useCallback((at: { x: number; y: number }) => {
    const color = NOTE_COLORS[nodesRef.current.filter((n) => n.kind === 'note').length % NOTE_COLORS.length];
    const node: BoardNode = { id: uid(), kind: 'note', text: '', color, x: at.x - 100, y: at.y - 50, w: 200, r: tilt() };
    commit((ns) => [...ns, node]);
    setSelection(new Set([node.id]));
    setEditing(node.id);
    setTool('select');
  }, [commit]);

  const removeSelected = useCallback(() => {
    if (!selection.size) return;
    commit((ns) => ns.filter((n) => !selection.has(n.id)));
    setSelection(new Set());
  }, [commit, selection]);

  const duplicateSelected = useCallback(() => {
    const copies = nodesRef.current.filter((n) => selection.has(n.id)).map((n) => ({ ...n, id: uid(), x: n.x + 30, y: n.y + 30 }));
    if (!copies.length) return;
    commit((ns) => [...ns, ...copies]);
    setSelection(new Set(copies.map((c) => c.id)));
  }, [commit, selection]);

  // Pointer drags are tracked on window so fast moves never drop.
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      if (d.mode === 'pan') {
        setView((v) => ({ ...v, x: d.vx + e.clientX - d.sx, y: d.vy + e.clientY - d.sy }));
      } else if (d.mode === 'move') {
        const z = viewRef.current.zoom;
        const dx = (e.clientX - d.sx) / z, dy = (e.clientY - d.sy) / z;
        if (!d.moved && Math.hypot(dx, dy) * z < 3) return;
        d.moved = true;
        setNodes(d.base.map((n) => (d.ids.has(n.id) ? { ...n, x: n.x + dx, y: n.y + dy } : n)));
      } else {
        const w = Math.max(140, d.w0 + (e.clientX - d.sx) / viewRef.current.zoom);
        setNodes((ns) => ns.map((n) => (n.id === d.id ? { ...n, w } : n)));
      }
    };
    const up = () => {
      const d = drag.current;
      if (d?.mode === 'move' && d.moved) record(d.before);
      if (d?.mode === 'resize') record(d.before);
      drag.current = null;
      canvasRef.current?.removeAttribute('data-dragging');
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  }, [record]);

  // Wheel pans, Ctrl/pinch zooms around the cursor.
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement).closest('.gf-drawer, .ga-ctx')) return;
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) zoomBy(Math.exp(-e.deltaY * 0.0022), e.clientX, e.clientY);
      else setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomBy]);

  // Keyboard.
  useEffect(() => {
    if (!active) return;
    const typing = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
    };
    const down = (e: KeyboardEvent) => {
      if (typing(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === ' ') { e.preventDefault(); setSpace(true); return; }
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
      if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateSelected(); return; }
      if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); setSelection(new Set(nodesRef.current.map((n) => n.id))); return; }
      if (mod && (e.key === '=' || e.key === '+')) { e.preventDefault(); zoomBy(1.2); return; }
      if (mod && e.key === '-') { e.preventDefault(); zoomBy(1 / 1.2); return; }
      if (mod) return;
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeSelected(); }
      else if (e.key === 'Escape') { setSelection(new Set()); setTool('select'); }
      else if (e.key.toLowerCase() === 'v') setTool('select');
      else if (e.key.toLowerCase() === 'h') setTool('hand');
      else if (e.key.toLowerCase() === 'n') setTool('note');
      else if (e.key === '1' && e.shiftKey || e.key === '!') fit();
      else if (e.key === 'Enter' && selection.size === 1) {
        const n = nodesRef.current.find((x) => selection.has(x.id));
        if (n?.kind === 'note') { e.preventDefault(); setEditing(n.id); }
        if (n?.kind === 'asset') onOpenItem(n.itemId);
      }
    };
    const upKey = (e: KeyboardEvent) => { if (e.key === ' ') setSpace(false); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', upKey);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', upKey); };
  }, [active, duplicateSelected, onOpenItem, redo, removeSelected, selection, undo, zoomBy]);

  const panning = tool === 'hand' || space;

  const onCanvasDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('.gf-top, .gf-tools, .gf-drawer, .ga-ctx, .gf-zoom, .ga-palette')) return;
    if (e.button === 1 || (e.button === 0 && (panning || e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('ga-world')))) {
      if (e.button === 0 && tool === 'note' && !space) { addNote(toWorld(e.clientX, e.clientY)); return; }
      if (e.button === 0 && !panning && !e.shiftKey) { setSelection(new Set()); setEditing(null); }
      drag.current = { mode: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y };
      canvasRef.current?.setAttribute('data-dragging', 'true');
    }
  };

  const onNodeDown = (e: React.PointerEvent, node: BoardNode) => {
    if (e.button !== 0 || panning || editing === node.id) return;
    e.stopPropagation();
    let sel = selection;
    if (e.shiftKey) {
      sel = new Set(selection);
      if (sel.has(node.id)) sel.delete(node.id); else sel.add(node.id);
    } else if (!sel.has(node.id)) {
      sel = new Set([node.id]);
    }
    setSelection(sel);
    if (editing && editing !== node.id) setEditing(null);
    const before = nodesRef.current;
    const base = [...before.filter((n) => !sel.has(n.id)), ...before.filter((n) => sel.has(n.id))];
    setNodes(base);
    drag.current = { mode: 'move', sx: e.clientX, sy: e.clientY, ids: sel, base, before, moved: false };
    canvasRef.current?.setAttribute('data-dragging', 'true');
  };

  const onResizeDown = (e: React.PointerEvent, node: BoardNode) => {
    e.stopPropagation();
    drag.current = { mode: 'resize', sx: e.clientX, id: node.id, w0: node.w, before: nodesRef.current };
    canvasRef.current?.setAttribute('data-dragging', 'true');
  };

  const setNote = (id: string, patch: Partial<Extract<BoardNode, { kind: 'note' }>>) => {
    commit((ns) => ns.map((n) => (n.id === id && n.kind === 'note' ? { ...n, ...patch } : n)));
  };

  const finishEdit = (id: string, text: string) => {
    setEditing(null);
    const node = nodesRef.current.find((n) => n.id === id);
    if (!node || node.kind !== 'note') return;
    if (!text.trim()) { setNodes((ns) => ns.filter((n) => n.id !== id)); setSelection(new Set()); return; }
    if (text !== node.text) setNote(id, { text });
  };

  const assetsOnBoard = nodes.flatMap((n) => (n.kind === 'asset' && itemMap.get(n.itemId) ? [itemMap.get(n.itemId)!] : []));
  const palette = [...new Set(assetsOnBoard.map((i) => tintOf(i)))]
    .filter((c) => c !== '#3a3a3e')
    .sort((a, b) => hsl(a).h - hsl(b).h)
    .slice(0, 6);
  const needle = find.trim().toLowerCase();
  const drawerItems = items.filter((i) => !needle || [i.title, ...i.tags].some((v) => v.toLowerCase().includes(needle)));
  const selectedNodes = nodes.filter((n) => selection.has(n.id));
  const single = selectedNodes.length === 1 ? selectedNodes[0] : null;
  // Reference images live on boards too, but only scenes open in Cinema 4D.
  const isScene = (id: string) => { const i = itemMap.get(id); return !!i && !isReferenceImage(i); };
  const selectedAssets = selectedNodes.flatMap((n) => (n.kind === 'asset' && isScene(n.itemId) ? [n.itemId] : []));

  return (
    <div
      ref={canvasRef}
      className="ga-board"
      data-tool={panning ? 'hand' : tool}
      data-drop={dropHot}
      style={{ backgroundPosition: `${view.x}px ${view.y}px`, backgroundSize: `${22 * view.zoom}px ${22 * view.zoom}px` }}
      onPointerDown={onCanvasDown}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('application/x-fb-item')) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        setDropHot(true);
      }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDropHot(false); }}
      onDrop={(e) => {
        const id = e.dataTransfer.getData('application/x-fb-item');
        setDropHot(false);
        if (!id) return;
        e.preventDefault();
        addAsset(id, toWorld(e.clientX, e.clientY));
      }}
    >
      <div className="ga-world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}>
        {nodes.map((n) => {
          const selected = selection.has(n.id);
          if (n.kind === 'asset') {
            const item = itemMap.get(n.itemId);
            return (
              <figure key={n.id} className="gf-card ga-node" data-selected={selected}
                style={{ left: n.x, top: n.y, width: n.w, transform: `rotate(${n.r}deg)` }}
                onPointerDown={(e) => onNodeDown(e, n)}
                onDoubleClick={() => item && onOpenItem(item.id)}>
                <Img item={item} />
                <figcaption>{item?.title ?? 'Removed from library'}</figcaption>
                {selected && single && <span className="ga-handle" onPointerDown={(e) => onResizeDown(e, n)} />}
              </figure>
            );
          }
          return (
            <div key={n.id} className={`gf-sticky ga-node ga-note ${n.color}`} data-selected={selected}
              style={{ left: n.x, top: n.y, width: n.w, minHeight: Math.max(110, n.w * 0.62), transform: `rotate(${n.r}deg)` }}
              onPointerDown={(e) => onNodeDown(e, n)}
              onDoubleClick={() => setEditing(n.id)}>
              {editing === n.id ? (
                <textarea autoFocus defaultValue={n.text} placeholder="Write a note…" aria-label="Note text"
                  onPointerDown={(e) => e.stopPropagation()}
                  onBlur={(e) => finishEdit(n.id, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' || ((e.ctrlKey || e.metaKey) && e.key === 'Enter')) (e.target as HTMLTextAreaElement).blur();
                  }} />
              ) : (n.text || <span className="ga-note-empty">Empty note</span>)}
              {selected && single && <span className="ga-handle" onPointerDown={(e) => onResizeDown(e, n)} />}
            </div>
          );
        })}
      </div>

      {!nodes.length && (
        <div className="ga-board-empty">
          <LayoutDashboard size={30} strokeWidth={1.3} />
          <b>An empty board</b>
          <span>Drag renders up from the library, or press <kbd>N</kbd> and click to drop a note.</span>
        </div>
      )}

      {single && !editing && !drag.current && (
        <div className="ga-ctx gf-glass" onPointerDown={(e) => e.stopPropagation()}
          style={{ left: view.x + (single.x + single.w / 2) * view.zoom, top: view.y + single.y * view.zoom - 14 }}>
          {single.kind === 'note' ? (
            <>
              {NOTE_COLORS.map((c) => (
                <button key={c} className={`ga-dot ${c}`} aria-label={`${c} note`} aria-pressed={single.color === c} onClick={() => setNote(single.id, { color: c })} />
              ))}
              <span className="gf-peek-div" />
              <button className="gf-icon" aria-label="Edit note" onClick={() => setEditing(single.id)}><StickyNote size={15} /></button>
            </>
          ) : (
            <>
              {isScene(single.itemId) && <button className="gf-pill" onClick={() => onOpenInC4d([single.itemId])}><ExternalLink size={14} />Open in Cinema 4D</button>}
              <button className="gf-icon" aria-label="Details" onClick={() => onOpenItem(single.itemId)}><Maximize2 size={15} /></button>
            </>
          )}
          <button className="gf-icon" aria-label="Remove from board" onClick={removeSelected}><Trash2 size={15} /></button>
        </div>
      )}

      <header className="gf-top ga-board-top">
        <div className="gf-word">
          <button className="ga-crumb" onClick={onBack}><span className="gf-mark" />FileBrowser</button>
          <span className="gf-slash">/</span>
          <button className="ga-crumb" onClick={onBack}><em>Boards</em></button>
        </div>
        <label className="ga-board-name gf-glass">
          <input value={board.name} placeholder="Untitled board" aria-label="Board name" onChange={(e) => onRename(e.target.value)} />
        </label>
        <div className="gf-right">
          {selection.size > 1 && <span>{selection.size} selected</span>}
          <button className="gf-btn-white" disabled={!selectedAssets.length} onClick={() => onOpenInC4d(selectedAssets)}>
            <ExternalLink size={14} />{selectedAssets.length > 1 ? `Open ${selectedAssets.length} in Cinema 4D` : 'Open in Cinema 4D'}
          </button>
        </div>
      </header>

      <nav className="gf-tools gf-glass" aria-label="Board tools" onPointerDown={(e) => e.stopPropagation()}>
        <button aria-pressed={tool === 'select' && !space} title="Select (V)" onClick={() => setTool('select')}><MousePointer2 size={17} /></button>
        <button aria-pressed={panning} title="Pan (H, or hold Space)" onClick={() => setTool('hand')}><Hand size={17} /></button>
        <button aria-pressed={tool === 'note'} title="Note (N)" onClick={() => setTool('note')}><StickyNote size={17} /></button>
        <button aria-pressed={drawer} title="Library" onClick={() => setDrawer((d) => !d)}><ImagePlus size={17} /></button>
        <span className="ga-tools-div" />
        <button title="Undo (Ctrl Z)" disabled={!past.current.length} onClick={undo}><Undo2 size={17} /></button>
        <button title="Redo (Ctrl Shift Z)" disabled={!future.current.length} onClick={redo}><Redo2 size={17} /></button>
      </nav>

      {palette.length > 0 && (
        <div className="gf-swatchrow gf-glass ga-palette" onPointerDown={(e) => e.stopPropagation()}>
          {palette.map((c) => <button key={c} style={{ background: c }} title={`Copy ${c.toUpperCase()}`} aria-label={`Copy ${c}`} onClick={() => onCopy(c.toUpperCase())} />)}
          <span>Palette</span>
        </div>
      )}

      <div className="gf-zoom gf-glass ga-zoom" onPointerDown={(e) => e.stopPropagation()}>
        <button aria-label="Zoom out" onClick={() => zoomBy(1 / 1.2)}><Minus size={14} /></button>
        <button className="ga-zoom-pct" title="Reset to 100%" onClick={() => setView((v) => ({ ...v, zoom: 1 }))}>{Math.round(view.zoom * 100)}%</button>
        <button aria-label="Zoom in" onClick={() => zoomBy(1.2)}><Plus size={14} /></button>
        <button aria-label="Fit to content" title="Fit (Shift 1)" onClick={() => fit()}><Maximize size={14} /></button>
      </div>

      {drawer && (
        <div className="gf-drawer gf-glass ga-drawer" onPointerDown={(e) => e.stopPropagation()}>
          <label className="ga-drawer-find"><Search size={14} /><input value={find} placeholder="Library" aria-label="Search library" onChange={(e) => setFind(e.target.value)} /></label>
          <div className="ga-drawer-strip">
            {drawerItems.map((i) => (
              <button key={i.id} title={`${i.title} — drag onto the board`} draggable
                onDragStart={(e) => { e.dataTransfer.setData('application/x-fb-item', i.id); e.dataTransfer.effectAllowed = 'copy'; }}
                onClick={() => addAsset(i.id)}>
                <Img item={i} />
              </button>
            ))}
            {!drawerItems.length && <em>No matches</em>}
          </div>
          <button className="gf-icon" aria-label="Hide library" onClick={() => setDrawer(false)}><X size={14} /></button>
        </div>
      )}
    </div>
  );
}
