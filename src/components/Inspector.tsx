import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Box,
  Check,
  ClipboardPaste,
  Database,
  Download,
  ExternalLink,
  FolderOpen,
  ImagePlus,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  ASSET_TYPE_META,
  type AssetType,
  type BridgeStatus,
  type LibraryFolder,
  type LibraryItem,
} from '../types';
import {
  formatBytes,
  formatNumber,
  formatRelativeDate,
  getThumbUrl,
  isImageFileName,
} from '../utils/format';

interface InspectorProps {
  item: LibraryItem | null;
  folders: LibraryFolder[];
  bridgeStatus: BridgeStatus;
  onUpdateItem: (
    id: string,
    patch: Partial<Pick<LibraryItem, 'title' | 'assetType' | 'folderId' | 'tags' | 'notes'>>,
  ) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onOpenInC4d: (id: string) => void;
  onReveal: (id: string) => void;
  onExportStandalone: (id: string) => Promise<void>;
  onReprocess: (id: string) => Promise<void>;
  onDropCustomThumb: (id: string, file: File) => void;
  onPickCustomThumb: (id: string) => void;
  onPasteThumb: (id: string) => void;
}

export const Inspector: React.FC<InspectorProps> = ({
  item,
  folders,
  bridgeStatus,
  onUpdateItem,
  onDeleteItem,
  onOpenInC4d,
  onReveal,
  onExportStandalone,
  onReprocess,
  onDropCustomThumb,
  onPickCustomThumb,
  onPasteThumb,
}) => {
  const [titleDraft, setTitleDraft] = useState('');
  const [notesDraft, setNotesDraft] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [thumbHover, setThumbHover] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [exporting, setExporting] = useState(false);
  const thumbDragDepth = useRef(0);

  useEffect(() => {
    setTitleDraft(item?.title || '');
    setNotesDraft(item?.notes || '');
    setTagInput('');
    setImgError(false);
    setConfirmDelete(false);
  }, [item?.id, item?.title, item?.notes, item?.thumbnailUpdatedAt]);

  if (!item) {
    return (
      <aside className="library-inspector atelier-panel w-80 shrink-0 rounded-2xl flex flex-col items-center justify-center p-6 text-center select-none">
        <div
          className="w-11 h-11 rounded-2xl flex items-center justify-center mb-3"
          style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
        >
          <Box className="w-5 h-5" />
        </div>
        <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
          No File Selected
        </div>
        <div
          className="text-[11px] mt-1.5 leading-relaxed max-w-[220px]"
          style={{ color: 'var(--text-muted)' }}
        >
          Select a file to edit tags, swap thumbnails (
          <kbd
            className="px-1.5 py-0.5 rounded-md text-[10px] font-mono"
            style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
          >
            Ctrl+V
          </kbd>
          ), press{' '}
          <kbd
            className="px-1.5 py-0.5 rounded-md text-[10px] font-mono"
            style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
          >
            Del
          </kbd>{' '}
          to remove, or export standalone copies.
        </div>
      </aside>
    );
  }

  const hasThumb = Boolean(item.thumbnailFile) && item.thumbnailSource !== 'none' && !imgError;

  const commitTitle = () => {
    if (titleDraft.trim() && titleDraft.trim() !== item.title) {
      void onUpdateItem(item.id, { title: titleDraft.trim() });
    }
  };

  const commitNotes = () => {
    if (notesDraft !== item.notes) {
      void onUpdateItem(item.id, { notes: notesDraft });
    }
  };

  const addTag = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = tagInput.trim().replace(/^#/, '');
    if (!cleaned) return;
    if (!item.tags.includes(cleaned)) {
      void onUpdateItem(item.id, { tags: [...item.tags, cleaned] });
    }
    setTagInput('');
  };

  const removeTag = (tag: string) => {
    void onUpdateItem(item.id, { tags: item.tags.filter((t) => t !== tag) });
  };

  const handleThumbDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    thumbDragDepth.current = 0;
    setThumbHover(false);
    const files = Array.from(e.dataTransfer.files || []);
    const imgFile = files.find((f) => isImageFileName(f.name) || f.type.startsWith('image/'));
    if (imgFile) {
      setImgError(false);
      onDropCustomThumb(item.id, imgFile);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await onExportStandalone(item.id);
    } finally {
      setExporting(false);
    }
  };

  return (
    <aside className="library-inspector atelier-panel w-80 shrink-0 rounded-2xl flex flex-col overflow-hidden">
      <div className="inspector-details flex-1 overflow-y-auto p-4 space-y-4">
        {/* Preview Box with Custom Thumbnail Dropzone */}
        <div
          onDragEnter={(e) => {
            e.preventDefault();
            e.stopPropagation();
            thumbDragDepth.current += 1;
            setThumbHover(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onDragLeave={(e) => {
            e.stopPropagation();
            thumbDragDepth.current = Math.max(0, thumbDragDepth.current - 1);
            if (thumbDragDepth.current === 0) setThumbHover(false);
          }}
          onDrop={handleThumbDrop}
          className={`relative aspect-[4/3] w-full rounded-xl overflow-hidden checker-bg border transition-all ${
            thumbHover ? 'ring-2 ring-emerald-500 border-emerald-500' : ''
          }`}
          style={{ borderColor: thumbHover ? undefined : 'var(--border)' }}
        >
          {hasThumb ? (
            <img
              src={getThumbUrl(item.id, item.thumbnailUpdatedAt)}
              alt={item.title}
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div
              className="w-full h-full flex flex-col items-center justify-center gap-1.5 p-4 text-center"
              style={{ color: 'var(--text-muted)' }}
            >
              <ImagePlus className="w-7 h-7 opacity-60" />
              <span className="text-xs font-medium">Drop custom image here</span>
              <span className="text-[10px] opacity-80">or press Ctrl+V to paste</span>
            </div>
          )}

          {thumbHover && (
            <div className="absolute inset-0 bg-emerald-950/75 backdrop-blur-xs flex flex-col items-center justify-center text-emerald-100 gap-1 pointer-events-none">
              <ImagePlus className="w-6 h-6" />
              <span className="text-xs font-semibold">Drop to replace thumbnail</span>
            </div>
          )}

          <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-1">
            <span className="px-2 py-0.5 rounded-full bg-black/60 text-white/90 text-[10px] font-medium backdrop-blur-md">
              {item.thumbnailSource === 'custom'
                ? 'Custom Thumb'
                : item.thumbnailSource === 'c4d_preview'
                  ? 'C4D Preview'
                  : 'No Preview'}
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => onPasteThumb(item.id)}
                title="Paste thumbnail from clipboard (Ctrl+V)"
                className="px-2 py-1 rounded-full bg-black/65 hover:bg-black/85 text-white text-[10px] font-medium flex items-center gap-1 backdrop-blur-md transition-colors"
              >
                <ClipboardPaste className="w-3 h-3" />
                Paste
              </button>
              <button
                onClick={() => onPickCustomThumb(item.id)}
                title="Browse for custom image"
                className="px-2 py-1 rounded-full bg-black/65 hover:bg-black/85 text-white text-[10px] font-medium flex items-center gap-1 backdrop-blur-md transition-colors"
              >
                <ImagePlus className="w-3 h-3" />
                Swap
              </button>
            </div>
          </div>
        </div>

        {/* Title & Filename */}
        <div>
          <input
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
            className="w-full px-2 py-1 -mx-2 rounded-lg bg-transparent text-sm font-semibold transition-colors focus:outline-none"
            style={{ color: 'var(--text-primary)' }}
            onFocus={(e) => (e.currentTarget.style.background = 'var(--bg-subtle)')}
            onBlurCapture={(e) => (e.currentTarget.style.background = 'transparent')}
          />
          <div
            className="text-[11px] truncate mt-0.5"
            style={{ color: 'var(--text-muted)' }}
            title={item.sceneFilename}
          >
            {item.sceneFilename} · Added {formatRelativeDate(item.createdAt)}
          </div>
        </div>

        {/* Primary Actions */}
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => onOpenInC4d(item.id)}
            className="atelier-btn-primary py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open in C4D
          </button>
          <button
            onClick={() => void handleExport()}
            disabled={exporting}
            className="atelier-btn-subtle py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            {exporting ? 'Exporting...' : 'Export Copy'}
          </button>
        </div>

        {/* Pending C4D Bridge Pool banner */}
        {item.importMode === 'standalone_basic' && (
          <div
            className="p-3 rounded-xl border space-y-2"
            style={{
              background: 'var(--status-info-bg)',
              borderColor: 'var(--status-info-border)',
            }}
          >
            <div className="text-[11px] leading-snug" style={{ color: 'var(--status-info-text)' }}>
              Imported while C4D Bridge was offline. Run full <code>SaveProject</code> &amp; shared{' '}
              <code>_pool/</code> deduplication once Cinema 4D 2025 is open.
            </div>
            <button
              onClick={() => void onReprocess(item.id)}
              disabled={!bridgeStatus.connected}
              className="atelier-btn-primary w-full py-1.5 rounded-lg disabled:opacity-40 text-xs font-medium flex items-center justify-center gap-1.5 transition-opacity"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {bridgeStatus.connected ? 'Collect & Pool via C4D Now' : 'Waiting for C4D 2025...'}
            </button>
          </div>
        )}

        {/* File Type & Collection */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label
              className="block text-[10px] font-semibold uppercase tracking-wider mb-1"
              style={{ color: 'var(--text-muted)' }}
            >
              File Type
            </label>
            <select
              value={item.assetType}
              onChange={(e) =>
                void onUpdateItem(item.id, { assetType: e.target.value as AssetType })
              }
              className="atelier-select w-full h-8 px-2.5 rounded-xl text-xs"
            >
              {Object.entries(ASSET_TYPE_META).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.shortLabel}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              className="block text-[10px] font-semibold uppercase tracking-wider mb-1"
              style={{ color: 'var(--text-muted)' }}
            >
              Collection
            </label>
            <select
              value={item.folderId || ''}
              onChange={(e) =>
                void onUpdateItem(item.id, { folderId: e.target.value || null })
              }
              className="atelier-select w-full h-8 px-2.5 rounded-xl text-xs"
            >
              <option value="">None</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Tags */}
        <div>
          <label
            className="block text-[10px] font-semibold uppercase tracking-wider mb-1.5"
            style={{ color: 'var(--text-muted)' }}
          >
            Tags
          </label>
          {item.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-2">
              {item.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium border"
                  style={{
                    background: 'var(--bg-subtle)',
                    borderColor: 'var(--border)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {tag}
                  <button
                    onClick={() => removeTag(tag)}
                    className="opacity-60 hover:opacity-100 transition-opacity"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
          <form onSubmit={addTag} className="flex gap-1.5">
            <input
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              placeholder="Add tag + Enter..."
              className="atelier-input flex-1 h-8 px-2.5 rounded-xl text-xs"
            />
            <button
              type="submit"
              className="atelier-btn-subtle h-8 w-8 rounded-xl flex items-center justify-center"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>

        {/* Notes */}
        <div>
          <label
            className="block text-[10px] font-semibold uppercase tracking-wider mb-1"
            style={{ color: 'var(--text-muted)' }}
          >
            Notes
          </label>
          <textarea
            value={notesDraft}
            onChange={(e) => setNotesDraft(e.target.value)}
            onBlur={commitNotes}
            rows={3}
            placeholder="Lighting notes, lens, Redshift AOV tips..."
            className="atelier-input w-full p-2.5 rounded-xl text-xs resize-none"
          />
        </div>

        {/* Scene Technical Metadata */}
        <div
          className="p-3 rounded-xl border space-y-2"
          style={{ background: 'var(--bg-input)', borderColor: 'var(--border)' }}
        >
          <div
            className="text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            Scene Info
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
            <MetaRow label="Renderer" value={item.renderer || 'Unknown'} />
            <MetaRow label="File Size" value={formatBytes(item.c4dSizeBytes)} />
            {item.stats && (
              <>
                <MetaRow label="Polygons" value={formatNumber(item.stats.polygonCount)} />
                <MetaRow label="Objects" value={formatNumber(item.stats.objectCount)} />
                <MetaRow label="Materials" value={String(item.stats.materialCount)} />
                <MetaRow label="Lights" value={String(item.stats.lightCount)} />
                <MetaRow
                  label="Frames"
                  value={`${item.stats.minFrame}–${item.stats.maxFrame} @ ${item.stats.fps}fps`}
                />
                <MetaRow label="C4D Build" value={item.c4dVersion || '2025'} />
              </>
            )}
          </div>
        </div>

        {/* Missing Linked Files Alert */}
        {item.missingAssets.length > 0 && (
          <div
            className="p-3 rounded-xl border space-y-1.5"
            style={{
              background: 'var(--status-warn-bg)',
              borderColor: 'var(--status-warn-border)',
            }}
          >
            <div
              className="flex items-center gap-1.5 text-xs font-semibold"
              style={{ color: 'var(--status-warn-text)' }}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Missing Linked Files ({item.missingAssets.length})</span>
            </div>
            <ul className="space-y-1 max-h-28 overflow-y-auto">
              {item.missingAssets.map((m, idx) => (
                <li
                  key={idx}
                  className="text-[11px] truncate opacity-85"
                  style={{ color: 'var(--status-warn-text)' }}
                  title={m}
                >
                  {m}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Shared File Pool List */}
        <div
          className="p-3 rounded-xl border space-y-2"
          style={{ background: 'var(--bg-input)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between">
            <div
              className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              <Database className="w-3 h-3" />
              <span>Shared Pool ({item.poolAssets.length})</span>
            </div>
            {item.dedupSavedBytes > 0 && (
              <span
                className="text-[10px] px-2 py-0.5 rounded-full font-medium"
                style={{
                  background: 'var(--status-live-bg)',
                  color: 'var(--status-live-text)',
                }}
              >
                Saved {formatBytes(item.dedupSavedBytes)}
              </span>
            )}
          </div>

          {item.poolAssets.length === 0 ? (
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {item.fallbackLocalAssets.length > 0
                ? `${item.fallbackLocalAssets.length} local tex file(s) awaiting C4D Pool sync`
                : 'No external texture dependencies'}
            </div>
          ) : (
            <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
              {item.poolAssets.map((asset, i) => (
                <div
                  key={`${asset.hash}-${i}`}
                  className="flex items-center justify-between gap-2 text-[11px] py-0.5"
                >
                  <span
                    className="truncate flex items-center gap-1"
                    style={{ color: 'var(--text-primary)' }}
                    title={asset.poolRelPath}
                  >
                    {asset.reused && <Check className="w-3 h-3 text-emerald-500 shrink-0" />}
                    <span className="truncate">{asset.filename}</span>
                  </span>
                  <span className="shrink-0" style={{ color: 'var(--text-muted)' }}>
                    {formatBytes(asset.sizeBytes)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Footer Utility Actions */}
      <div
        className="p-3 flex items-center justify-between gap-2"
        style={{ borderTop: '1px solid var(--border)' }}
      >
        <button
          onClick={() => onReveal(item.id)}
          className="atelier-btn-subtle px-2.5 py-1.5 rounded-xl text-xs flex items-center gap-1.5"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          Explorer
        </button>

        {bridgeStatus.connected && item.importMode === 'bridge_full' && (
          <button
            onClick={() => void onReprocess(item.id)}
            title="Re-scan file metadata and pool linked textures via C4D Bridge"
            className="atelier-btn-subtle px-2.5 py-1.5 rounded-xl text-xs flex items-center gap-1"
          >
            <RefreshCw className="w-3 h-3" />
            Resync
          </button>
        )}

        {confirmDelete ? (
          <button
            onClick={() => void onDeleteItem(item.id)}
            className="px-2.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-medium flex items-center gap-1"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Confirm
          </button>
        ) : (
          <button
            onClick={() => setConfirmDelete(true)}
            title="Delete file from library (Del)"
            className="px-2.5 py-1.5 rounded-xl text-xs border flex items-center gap-1 transition-colors"
            style={{
              background: 'var(--bg-subtle)',
              borderColor: 'var(--border)',
              color: 'var(--text-secondary)',
            }}
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        )}
      </div>
    </aside>
  );
};

const MetaRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="min-w-0">
    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
      {label}
    </div>
    <div className="text-xs font-medium truncate" style={{ color: 'var(--text-primary)' }} title={value}>
      {value}
    </div>
  </div>
);
