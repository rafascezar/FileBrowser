import React, { useEffect, useRef, useState } from 'react';
import { Box, UploadCloud } from 'lucide-react';
import type { CardViewOptions, LibraryItem } from '../types';
import { isImageFileName } from '../utils/format';
import { AssetCard } from './AssetCard';

interface AssetGridProps {
  items: LibraryItem[];
  showRenderer?: boolean;
  cardSize: number;
  viewOptions: CardViewOptions;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onDropC4dFiles: (c4dPaths: string[], pairedThumbPath?: string | null) => void;
  onOpenInC4d: (id: string) => void;
  onReveal: (id: string) => void;
  onDropCustomThumb: (id: string, file: File) => void;
  onPickCustomThumb: (id: string) => void;
  onPickFiles: () => void;
}

export const AssetGrid: React.FC<AssetGridProps> = ({
  items,
  showRenderer,
  cardSize,
  viewOptions,
  selectedId,
  onSelect,
  onDropC4dFiles,
  onOpenInC4d,
  onReveal,
  onDropCustomThumb,
  onPickCustomThumb,
  onPickFiles,
}) => {
  const [draggingOver, setDraggingOver] = useState(false);
  const [draggingImagesOnly, setDraggingImagesOnly] = useState(false);
  const [cardImageHover, setCardImageHover] = useState(false);
  const dragDepthRef = useRef(0);

  useEffect(() => {
    const resetAll = () => {
      dragDepthRef.current = 0;
      setDraggingOver(false);
      setDraggingImagesOnly(false);
      setCardImageHover(false);
    };
    window.addEventListener('dragend', resetAll);
    window.addEventListener('drop', resetAll);
    return () => {
      window.removeEventListener('dragend', resetAll);
      window.removeEventListener('drop', resetAll);
    };
  }, []);

  const detectImageOnlyDrag = (e: React.DragEvent) => {
    const dtItems = Array.from(e.dataTransfer?.items || []);
    if (dtItems.length === 0) return false;
    return dtItems.every((it) => it.kind === 'file' && it.type.startsWith('image/'));
  };

  const handleDragEnter = (e: React.DragEvent) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setDraggingOver(true);
    setDraggingImagesOnly(detectImageOnlyDrag(e));
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!draggingOver) setDraggingOver(true);
    setDraggingImagesOnly(detectImageOnlyDrag(e));
  };

  const handleDragLeave = () => {
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setDraggingOver(false);
      setDraggingImagesOnly(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setDraggingOver(false);
    setDraggingImagesOnly(false);
    setCardImageHover(false);

    const files = Array.from(e.dataTransfer.files || []);
    const c4dPaths: string[] = [];
    let pairedThumbPath: string | null = null;

    for (const f of files) {
      const fullPath = window.fileBrowser.getPathForFile(f);
      if (!fullPath) continue;
      if (f.name.toLowerCase().endsWith('.c4d')) {
        c4dPaths.push(fullPath);
      } else if (!pairedThumbPath && isImageFileName(f.name)) {
        pairedThumbPath = fullPath;
      }
    }

    if (c4dPaths.length > 0) {
      onDropC4dFiles(c4dPaths, c4dPaths.length === 1 ? pairedThumbPath : null);
    } else if (pairedThumbPath && selectedId) {
      const imgFile = files.find((f) => isImageFileName(f.name) || f.type.startsWith('image/'));
      if (imgFile) onDropCustomThumb(selectedId, imgFile);
    }
  };

  const showFullDropOverlay =
    draggingOver && !cardImageHover && !(draggingImagesOnly && items.length > 0);

  return (
    <main
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) onSelect(null);
      }}
      className="relative flex-1 overflow-y-auto px-1 py-0.5"
    >
      {/* Full-pane Drop Overlay (only for .c4d imports, never blocks card image drop) */}
      {showFullDropOverlay && (
        <div
          className="pointer-events-none fixed inset-4 z-40 flex items-center justify-center rounded-3xl border-2 border-dashed backdrop-blur-xs"
          style={{
            background: 'var(--accent-soft)',
            borderColor: 'var(--accent)',
          }}
        >
          <div className="atelier-popover px-8 py-6 rounded-2xl flex flex-col items-center gap-2 text-center">
            <UploadCloud className="w-9 h-9" style={{ color: 'var(--text-primary)' }} />
            <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Drop Cinema 4D files to import
            </div>
            <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Tip: Drop an image directly onto any file card to replace its thumbnail
            </div>
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="h-full min-h-[380px] flex flex-col items-center justify-center text-center px-6">
          <div className="atelier-panel w-16 h-16 rounded-2xl flex items-center justify-center mb-4">
            <Box className="w-7 h-7 stroke-[1.5]" style={{ color: 'var(--text-secondary)' }} />
          </div>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Drag &amp; drop Cinema 4D files here
          </h2>
          <p
            className="text-xs max-w-sm mt-1.5 leading-relaxed"
            style={{ color: 'var(--text-muted)' }}
          >
            FileBrowser extracts embedded previews instantly, deduplicates textures into your
            Dropbox shared <code style={{ color: 'var(--text-secondary)' }}>_pool/</code>, and lets
            you drag files straight back into Cinema 4D.
          </p>
          <button
            onClick={onPickFiles}
            className="atelier-btn-primary mt-5 px-4 py-2 rounded-xl text-xs font-medium transition-colors"
          >
            Browse .c4d Files
          </button>
        </div>
      ) : (
        <div
          className="asset-list grid gap-4 pb-6"
          style={{
            gridTemplateColumns: `repeat(auto-fill, minmax(${cardSize}px, 1fr))`,
            '--asset-size': `${cardSize}px`,
            '--index-thumb': `${Math.round(cardSize / 2)}px`,
          } as React.CSSProperties}
        >
          {items.map((item) => (
            <AssetCard
              key={item.id}
              item={item}
              showRenderer={showRenderer}
              selected={item.id === selectedId}
              viewOptions={viewOptions}
              onSelect={(id) => onSelect(id)}
              onOpenInC4d={onOpenInC4d}
              onReveal={onReveal}
              onDropCustomThumb={onDropCustomThumb}
              onPickCustomThumb={onPickCustomThumb}
              onDropC4dFiles={onDropC4dFiles}
              onCardImageDragState={setCardImageHover}
            />
          ))}
        </div>
      )}
    </main>
  );
};
