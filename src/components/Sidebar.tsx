import React, { useState } from 'react';
import {
  AlertTriangle,
  Box,
  Folder,
  FolderPlus,
  HelpCircle,
  ImageOff,
  Layers,
  Plus,
  RefreshCw,
  Sparkles,
  Sun,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  ASSET_TYPE_META,
  FOLDER_COLORS,
  type AssetType,
  type LibraryFolder,
  type LibrarySummary,
  type QueryFilters,
} from '../types';

interface SidebarProps {
  filters: QueryFilters;
  summary: LibrarySummary;
  folders: LibraryFolder[];
  showLibraryViews?: boolean;
  onChangeFilters: (next: QueryFilters) => void;
  onCreateFolder: (name: string, color: string) => Promise<void>;
  onDeleteFolder: (folderId: string) => Promise<void>;
  onPickFiles: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  filters,
  summary,
  folders,
  showLibraryViews = true,
  onChangeFilters,
  onCreateFolder,
  onDeleteFolder,
  onPickFiles,
}) => {
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState(FOLDER_COLORS[1]);

  const sortedTags = Object.entries(summary.byTag).sort((a, b) => b[1] - a[1]);

  const selectSmart = (smartView: QueryFilters['smartView']) => {
    onChangeFilters({
      ...filters,
      smartView,
      assetType: 'all',
      folderId: null,
      tag: null,
    });
  };

  const selectType = (assetType: AssetType) => {
    onChangeFilters({
      ...filters,
      smartView: 'all',
      assetType: filters.assetType === assetType ? 'all' : assetType,
      folderId: null,
    });
  };

  const selectFolder = (folderId: string) => {
    onChangeFilters({
      ...filters,
      smartView: 'all',
      assetType: 'all',
      folderId: filters.folderId === folderId ? null : folderId,
    });
  };

  const selectTag = (tag: string) => {
    onChangeFilters({
      ...filters,
      tag: filters.tag === tag ? null : tag,
    });
  };

  const handleAddFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    await onCreateFolder(newFolderName.trim(), newFolderColor);
    setNewFolderName('');
    setCreatingFolder(false);
  };

  const isAllActive =
    (!filters.smartView || filters.smartView === 'all') &&
    (!filters.assetType || filters.assetType === 'all') &&
    !filters.folderId &&
    !filters.tag;

  return (
    <aside className="atelier-panel w-56 shrink-0 rounded-2xl flex flex-col select-none overflow-hidden">
      {/* Scrollable Navigation */}
      <div className="flex-1 overflow-y-auto p-3 space-y-5">
        {showLibraryViews && <div>
          <div
            className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            Library
          </div>
          <div className="space-y-0.5">
            <NavButton
              active={isAllActive}
              icon={<Layers className="w-3.5 h-3.5" />}
              label="All Files"
              count={summary.totalItems}
              onClick={() => selectSmart('all')}
            />
            <NavButton
              active={filters.smartView === 'missing_assets'}
              icon={<AlertTriangle className="w-3.5 h-3.5 text-amber-500" />}
              label="Missing Files"
              count={summary.missingAssetsCount}
              highlight={summary.missingAssetsCount > 0 ? 'warn' : undefined}
              onClick={() => selectSmart('missing_assets')}
            />
            <NavButton
              active={filters.smartView === 'no_thumbnail'}
              icon={<ImageOff className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />}
              label="No Thumbnail"
              count={summary.noThumbnailCount}
              onClick={() => selectSmart('no_thumbnail')}
            />
            <NavButton
              active={filters.smartView === 'pending_repath'}
              icon={<RefreshCw className="w-3.5 h-3.5 text-sky-500" />}
              label="Pending C4D Pool"
              count={summary.pendingRepathCount}
              highlight={summary.pendingRepathCount > 0 ? 'info' : undefined}
              onClick={() => selectSmart('pending_repath')}
            />
          </div>
        </div>}

        {/* File Types */}
        <div>
          <div
            className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            File Types
          </div>
          <div className="space-y-0.5">
            <NavButton
              active={filters.assetType === 'model'}
              icon={<Box className="w-3.5 h-3.5 text-sky-500" />}
              label={ASSET_TYPE_META.model.label}
              count={summary.byAssetType['model'] || 0}
              onClick={() => selectType('model')}
            />
            <NavButton
              active={filters.assetType === 'light_setup'}
              icon={<Sun className="w-3.5 h-3.5 text-amber-500" />}
              label={ASSET_TYPE_META.light_setup.label}
              count={summary.byAssetType['light_setup'] || 0}
              onClick={() => selectType('light_setup')}
            />
            <NavButton
              active={filters.assetType === 'mograph'}
              icon={<Sparkles className="w-3.5 h-3.5 text-fuchsia-500" />}
              label={ASSET_TYPE_META.mograph.label}
              count={summary.byAssetType['mograph'] || 0}
              onClick={() => selectType('mograph')}
            />
            <NavButton
              active={filters.assetType === 'uncategorized'}
              icon={<HelpCircle className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />}
              label={ASSET_TYPE_META.uncategorized.label}
              count={summary.byAssetType['uncategorized'] || 0}
              onClick={() => selectType('uncategorized')}
            />
          </div>
        </div>

        {/* Collections */}
        <div>
          <div className="px-2.5 mb-1.5 flex items-center justify-between">
            <span
              className="text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Collections
            </span>
            <button
              onClick={() => setCreatingFolder((v) => !v)}
              title="New Collection"
              className="p-1 rounded-lg transition-colors"
              style={{ color: 'var(--text-muted)' }}
              onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-subtle)')}
              onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
          </div>

          {creatingFolder && (
            <form
              onSubmit={handleAddFolder}
              className="mb-2 p-2.5 rounded-xl border space-y-2"
              style={{ background: 'var(--bg-input)', borderColor: 'var(--border)' }}
            >
              <input
                autoFocus
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Collection name..."
                className="atelier-input w-full px-2.5 py-1.5 text-xs rounded-lg"
              />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1">
                  {FOLDER_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewFolderColor(c)}
                      className="w-3.5 h-3.5 rounded-full transition-transform"
                      style={{
                        backgroundColor: c,
                        transform: newFolderColor === c ? 'scale(1.2)' : 'scale(1)',
                        outline: newFolderColor === c ? '2px solid var(--accent)' : 'none',
                        outlineOffset: '1px',
                      }}
                    />
                  ))}
                </div>
                <button
                  type="submit"
                  className="atelier-btn-primary px-2.5 py-1 text-[11px] font-medium rounded-lg"
                >
                  Add
                </button>
              </div>
            </form>
          )}

          <div className="space-y-0.5">
            {folders.length === 0 && !creatingFolder && (
              <div className="px-2.5 py-1 text-xs italic" style={{ color: 'var(--text-muted)' }}>
                No collections yet
              </div>
            )}
            {folders.map((f) => {
              const active = filters.folderId === f.id;
              return (
                <div key={f.id} className="group flex items-center">
                  <button
                    onClick={() => selectFolder(f.id)}
                    className="flex-1 flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs transition-colors"
                    style={{
                      background: active ? 'var(--bg-subtle)' : 'transparent',
                      color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                      fontWeight: active ? 600 : 400,
                    }}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Folder className="w-3.5 h-3.5 shrink-0" style={{ color: f.color }} />
                      <span className="truncate">{f.name}</span>
                    </span>
                    <span className="text-[11px] ml-2" style={{ color: 'var(--text-muted)' }}>
                      {summary.byFolder[f.id] || 0}
                    </span>
                  </button>
                  <button
                    onClick={() => void onDeleteFolder(f.id)}
                    title="Delete collection"
                    className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-500 transition-opacity"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Tags */}
        <div>
          <div
            className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            Tags
          </div>
          {sortedTags.length === 0 ? (
            <div className="px-2.5 py-1 text-xs italic" style={{ color: 'var(--text-muted)' }}>
              Add tags in inspector
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5 px-1">
              {sortedTags.map(([tag, count]) => {
                const active = filters.tag === tag;
                return (
                  <button
                    key={tag}
                    onClick={() => selectTag(tag)}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors"
                    style={
                      active
                        ? {
                            background: 'var(--accent)',
                            borderColor: 'var(--accent)',
                            color: 'var(--accent-fg)',
                          }
                        : {
                            background: 'var(--bg-subtle)',
                            borderColor: 'var(--border)',
                            color: 'var(--text-secondary)',
                          }
                    }
                  >
                    <Tag className="w-2.5 h-2.5" />
                    <span>{tag}</span>
                    <span className="text-[10px] opacity-65">{count}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Import CTA */}
      <div className="p-3" style={{ borderTop: '1px solid var(--border)' }}>
        <button
          onClick={onPickFiles}
          className="atelier-btn-primary w-full py-2.5 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors shadow-xs"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Import .c4d Files</span>
        </button>
      </div>
    </aside>
  );
};

interface NavButtonProps {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  count: number;
  highlight?: 'warn' | 'info';
  onClick: () => void;
}

const NavButton: React.FC<NavButtonProps> = ({
  active,
  icon,
  label,
  count,
  highlight,
  onClick,
}) => (
  <button
    onClick={onClick}
    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs transition-colors"
    style={{
      background: active ? 'var(--bg-subtle)' : 'transparent',
      color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
      fontWeight: active ? 600 : 400,
    }}
    onMouseEnter={(e) => {
      if (!active) e.currentTarget.style.background = 'var(--accent-soft)';
    }}
    onMouseLeave={(e) => {
      if (!active) e.currentTarget.style.background = 'transparent';
    }}
  >
    <span className="flex items-center gap-2 min-w-0">
      <span className="shrink-0">{icon}</span>
      <span className="truncate">{label}</span>
    </span>
    <span
      className="text-[11px] px-1.5 py-0.5 rounded-full"
      style={
        highlight === 'warn'
          ? { background: 'var(--status-warn-bg)', color: 'var(--status-warn-text)', fontWeight: 600 }
          : highlight === 'info'
            ? { background: 'var(--status-info-bg)', color: 'var(--status-info-text)', fontWeight: 600 }
            : { color: 'var(--text-muted)' }
      }
    >
      {count}
    </span>
  </button>
);
