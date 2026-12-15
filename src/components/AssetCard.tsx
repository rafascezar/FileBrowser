import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Box,
  ExternalLink,
  FolderOpen,
  ImagePlus,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { ASSET_TYPE_META, type CardViewOptions, type LibraryItem } from '../types';
import { formatBytes, getThumbUrl, isImageFileName } from '../utils/format';

interface AssetCardProps {
  item: LibraryItem;
  showRenderer?: boolean;
  selected: boolean;
  viewOptions: CardViewOptions;
  onSelect: (id: string) => void;
  onOpenInC4d: (id: string) => void;
  onReveal: (id: string) => void;
  onDropCustomThumb: (id: string, file: File) => void;
  onPickCustomThumb: (id: string) => void;
  onDropC4dFiles: (c4dPaths: string[], pairedThumbPath?: string | null) => void;
  onCardImageDragState: (hovering: boolean) => void;
}

export const AssetCard: React.FC<AssetCardProps> = ({
  item,
  showRenderer,
  selected,
  viewOptions,
  onSelect,
  onOpenInC4d,
  onReveal,
  onDropCustomThumb,
  onPickCustomThumb,
  onDropC4dFiles,
  onCardImageDragState,
}) => {
  const [imageDropHover, setImageDropHover] = useState(false);
  const [imgError, setImgError] = useState(false);
  const dragDepthRef = useRef(0);

  useEffect(() => {
    setImgError(false);
  }, [item.thumbnailFile, item.thumbnailUpdatedAt]);

  const hasThumb = Boolean(item.thumbnailFile) && item.thumbnailSource !== 'none' && !imgError;
  const typeMeta = ASSET_TYPE_META[item.assetType] || ASSET_TYPE_META.uncategorized;
  const missingCount = item.missingAssets?.length || 0;
  const totalBytes = (item.c4dSizeBytes || 0) + (item.totalAssetBytes || 0);

  const showFooter =
    viewOptions.showTitle || viewOptions.showFileType || viewOptions.showFileSize;

  const isFileDrag = (e: React.DragEvent) => {
    const dt = e.dataTransfer;
    if (!dt) return false;
    if (dt.types && Array.from(dt.types).includes('Files')) return true;
    return Array.from(dt.items || []).some((it) => it.kind === 'file');
  };

  const handleDragStart = (e: React.DragEvent) => {
    e.preventDefault();
    window.fileBrowser.startDrag(item.id);
  };

  const handleDragEnter = (e: React.DragEvent) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    setImageDropHover(true);
    onCardImageDragState(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
    if (!imageDropHover) {
      setImageDropHover(true);
      onCardImageDragState(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setImageDropHover(false);
      onCardImageDragState(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setImageDropHover(false);
    onCardImageDragState(false);

    const files = Array.from(e.dataTransfer.files || []);
    const c4dPaths: string[] = [];
    let imgFile: File | null = null;

    for (const f of files) {
      if (f.name.toLowerCase().endsWith('.c4d')) {
        const fullPath = window.fileBrowser.getPathForFile(f);
        if (fullPath) c4dPaths.push(fullPath);
      } else if (!imgFile && (isImageFileName(f.name) || f.type.startsWith('image/'))) {
        imgFile = f;
      }
    }

    if (imgFile && c4dPaths.length === 0) {
      setImgError(false);
      onDropCustomThumb(item.id, imgFile);
      return;
    }

    if (c4dPaths.length > 0) {
      const pairedThumb =
        c4dPaths.length === 1 && imgFile ? window.fileBrowser.getPathForFile(imgFile) : null;
      onDropC4dFiles(c4dPaths, pairedThumb);
    }
  };

  const cardBaseClass = viewOptions.showCardBorder
    ? 'atelier-card'
    : 'border-2 border-transparent bg-transparent transition-transform duration-200 hover:-translate-y-0.5';

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={() => onSelect(item.id)}
      onDoubleClick={() => onOpenInC4d(item.id)}
      className={`library-card group relative rounded-2xl overflow-hidden cursor-pointer select-none flex flex-col ${cardBaseClass} ${
        imageDropHover
          ? 'ring-2 ring-emerald-500 scale-[1.01]'
          : selected
            ? 'atelier-card-selected'
            : ''
      }`}
    >
      {/* Thumbnail Viewport */}
      <div className="relative aspect-[4/3] w-full overflow-hidden checker-bg flex items-center justify-center">
        {hasThumb ? (
          <img
            src={getThumbUrl(item.id, item.thumbnailUpdatedAt)}
            alt={item.title}
            loading="lazy"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            draggable={false}
          />
        ) : (
          <div
            className="flex flex-col items-center justify-center gap-1.5 p-4 text-center"
            style={{ color: 'var(--text-muted)' }}
          >
            <Box className="w-8 h-8 stroke-[1.35] opacity-60" />
            <span className="text-[11px] font-medium opacity-75">Drop image for thumb</span>
          </div>
        )}

        {/* Top-left Status Badges */}
        {viewOptions.showStatusBadges && (
          <div className="absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1 pointer-events-none">
            {item.importMode === 'importing' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-900/85 text-white text-[10px] font-medium backdrop-blur-md">
                <Loader2 className="w-2.5 h-2.5 animate-spin" />
                Importing
              </span>
            )}
            {item.importMode === 'standalone_basic' && (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border backdrop-blur-md"
                style={{
                  background: 'var(--status-info-bg)',
                  color: 'var(--status-info-text)',
                  borderColor: 'var(--status-info-border)',
                }}
                title="Imported while C4D Bridge was offline — sync when C4D is open to pool linked files"
              >
                <RefreshCw className="w-2.5 h-2.5" />
                Pending Pool
              </span>
            )}
            {missingCount > 0 && (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border backdrop-blur-md"
                style={{
                  background: 'var(--status-warn-bg)',
                  color: 'var(--status-warn-text)',
                  borderColor: 'var(--status-warn-border)',
                }}
                title={`${missingCount} missing linked file(s)`}
              >
                <AlertTriangle className="w-2.5 h-2.5" />
                {missingCount}
              </span>
            )}
          </div>
        )}

        {/* Image Drop Overlay */}
        {imageDropHover && (
          <div className="absolute inset-0 bg-emerald-950/75 backdrop-blur-xs flex flex-col items-center justify-center text-emerald-100 gap-1 pointer-events-none">
            <ImagePlus className="w-6 h-6" />
            <span className="text-xs font-semibold">Drop to Set Thumbnail</span>
          </div>
        )}

        {/* Frosted Hover Quick Action Bar */}
        {viewOptions.showHoverActions && (
          <div className="absolute inset-x-2.5 bottom-2.5 flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
            <button
              onClick={(e) => {
                e.stopPropagation();
                onPickCustomThumb(item.id);
              }}
              title="Replace thumbnail with custom image"
              className="p-1.5 rounded-full bg-black/65 hover:bg-black/85 text-white backdrop-blur-md transition-colors"
            >
              <ImagePlus className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onReveal(item.id);
              }}
              title="Reveal in Explorer"
              className="p-1.5 rounded-full bg-black/65 hover:bg-black/85 text-white backdrop-blur-md transition-colors"
            >
              <FolderOpen className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpenInC4d(item.id);
              }}
              title="Open in Cinema 4D"
              className="p-1.5 rounded-full bg-black/65 hover:bg-black/85 text-white backdrop-blur-md transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Tactile Card Footer (completely omitted when all footer options are OFF) */}
      {(showFooter || showRenderer) && (
        <div className="px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            {viewOptions.showTitle && (
              <div
                className="text-xs font-semibold truncate leading-snug"
                style={{ color: 'var(--text-primary)' }}
                title={item.title}
              >
                {item.title}
              </div>
            )}
            {(viewOptions.showFileType || viewOptions.showFileSize) && (
              <div
                className="flex items-center gap-1.5 text-[11px] mt-0.5 truncate"
                style={{ color: 'var(--text-muted)' }}
              >
                {viewOptions.showFileType && (
                  <span className="inline-flex items-center gap-1 shrink-0">
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: typeMeta.dotColor }}
                    />
                    <span>{typeMeta.shortLabel}</span>
                  </span>
                )}
                {viewOptions.showFileType && viewOptions.showFileSize && <span>·</span>}
                {viewOptions.showFileSize && <span>{formatBytes(totalBytes)}</span>}
              </div>
            )}
          </div>

          {showRenderer && item.renderer && <span className="index-renderer">{item.renderer}</span>}
          {viewOptions.showFileSize && item.poolAssets.length > 0 && (
            <span
              className="text-[10px] px-2 py-0.5 rounded-full font-medium shrink-0"
              style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
            >
              {item.poolAssets.length} tex
            </span>
          )}
        </div>
      )}
    </div>
  );
};
