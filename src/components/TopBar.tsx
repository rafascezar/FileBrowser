import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Eye,
  Loader2,
  Moon,
  PanelRight,
  Search,
  Settings,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import type {
  AssetType,
  BridgeStatus,
  CardViewOptions,
  IngestJobStatus,
  LibrarySummary,
  QueryFilters,
  ThemeMode,
} from '../types';

interface TopBarProps {
  filters: QueryFilters;
  summary: LibrarySummary;
  bridgeStatus: BridgeStatus;
  theme: ThemeMode;
  cardSize: number;
  viewOptions: CardViewOptions;
  inspectorVisible: boolean;
  jobs: IngestJobStatus[];
  itemCount: number;
  onChangeFilters: (next: QueryFilters) => void;
  onChangeCardSize: (size: number) => void;
  onChangeViewOptions: (next: CardViewOptions) => void;
  onToggleTheme: () => void;
  onToggleInspector: () => void;
  onOpenSettings: () => void;
}

const VIEW_TOGGLE_ITEMS: Array<{ key: keyof CardViewOptions; label: string }> = [
  { key: 'showTitle', label: 'File Title' },
  { key: 'showFileType', label: 'File Type' },
  { key: 'showFileSize', label: 'Size & Texture Count' },
  { key: 'showStatusBadges', label: 'Status Badges' },
  { key: 'showHoverActions', label: 'Hover Action Buttons' },
  { key: 'showCardBorder', label: 'Card Frame & Border' },
];

const TYPE_PILLS: Array<{ key: 'all' | AssetType; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'model', label: 'Models' },
  { key: 'light_setup', label: 'Lights' },
  { key: 'mograph', label: 'MoGraph' },
];

export const TopBar: React.FC<TopBarProps> = ({
  filters,
  summary,
  bridgeStatus,
  theme,
  cardSize,
  viewOptions,
  inspectorVisible,
  jobs,
  itemCount,
  onChangeFilters,
  onChangeCardSize,
  onChangeViewOptions,
  onToggleTheme,
  onToggleInspector,
  onOpenSettings,
}) => {
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const viewMenuRef = useRef<HTMLDivElement | null>(null);

  const renderers = Object.keys(summary.byRenderer).sort();
  const activeJobs = jobs.filter((j) => j.status === 'queued' || j.status === 'processing');
  const isThumbOnly = VIEW_TOGGLE_ITEMS.every((t) => !viewOptions[t.key]);
  const enabledCount = VIEW_TOGGLE_ITEMS.filter((t) => viewOptions[t.key]).length;
  const activeType = filters.assetType || 'all';

  useEffect(() => {
    if (!viewMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (viewMenuRef.current && !viewMenuRef.current.contains(e.target as Node)) {
        setViewMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    return () => window.removeEventListener('mousedown', onMouseDown);
  }, [viewMenuOpen]);

  const toggleOption = (key: keyof CardViewOptions) => {
    onChangeViewOptions({ ...viewOptions, [key]: !viewOptions[key] });
  };

  const setAllOptions = (val: boolean) => {
    onChangeViewOptions({
      showTitle: val,
      showFileType: val,
      showFileSize: val,
      showStatusBadges: val,
      showHoverActions: val,
      showCardBorder: val,
    });
  };

  return (
    <header
      className="h-14 shrink-0 px-4 flex items-center justify-between gap-3 select-none backdrop-blur-md z-30"
      style={{
        background: 'var(--bg-chrome)',
        borderBottom: '1px solid var(--border)',
      }}
    >
      {/* Left: Brand Mark + Live C4D Status Pill */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div
          className="w-7 h-7 rounded-xl flex items-center justify-center text-xs font-bold tracking-tight shadow-xs"
          style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
        >
          F
        </div>
        <div className="leading-tight hidden sm:block">
          <div className="text-[13px] font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            FileBrowser
          </div>
        </div>

        <button
          onClick={onOpenSettings}
          title={
            bridgeStatus.connected
              ? `Cinema 4D ${bridgeStatus.c4dVersion || '2025'} Bridge connected`
              : 'Cinema 4D Bridge offline — click to configure'
          }
          className="ml-1 px-2.5 py-1 rounded-full text-[11px] font-medium flex items-center gap-1.5 border transition-opacity hover:opacity-85"
          style={
            bridgeStatus.connected
              ? {
                  background: 'var(--status-live-bg)',
                  color: 'var(--status-live-text)',
                  borderColor: 'var(--status-live-border)',
                }
              : {
                  background: 'var(--bg-subtle)',
                  color: 'var(--text-muted)',
                  borderColor: 'var(--border)',
                }
          }
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{
              background: bridgeStatus.connected ? '#10b981' : 'var(--text-muted)',
            }}
          />
          <span>{bridgeStatus.connected ? 'C4D Live' : 'C4D Offline'}</span>
        </button>

        {activeJobs.length > 0 && (
          <div
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border"
            style={{
              background: 'var(--status-info-bg)',
              color: 'var(--status-info-text)',
              borderColor: 'var(--status-info-border)',
            }}
          >
            <Loader2 className="w-3 h-3 animate-spin" />
            <span>{activeJobs.length}</span>
          </div>
        )}
      </div>

      {/* Center: Atelier Segmented Pill Type Switcher */}
      <div
        className="hidden md:flex items-center p-1 rounded-full border shrink-0"
        style={{
          background: 'var(--bg-pill-track)',
          borderColor: 'var(--border)',
        }}
      >
        {TYPE_PILLS.map((pill) => {
          const isActive =
            activeType === pill.key &&
            (!filters.smartView || filters.smartView === 'all') &&
            !filters.folderId;
          return (
            <button
              key={pill.key}
              onClick={() =>
                onChangeFilters({
                  ...filters,
                  smartView: 'all',
                  folderId: null,
                  assetType: pill.key,
                })
              }
              className="px-3.5 py-1 rounded-full text-xs font-medium transition-all"
              style={
                isActive
                  ? {
                      background: 'var(--bg-pill-active)',
                      color: 'var(--text-primary)',
                      boxShadow: 'var(--shadow-pill)',
                    }
                  : {
                      background: 'transparent',
                      color: 'var(--text-secondary)',
                    }
              }
            >
              {pill.label}
            </button>
          );
        })}
      </div>

      {/* Right: Search, Filters, View Popover, Zoom, Theme Toggle, Inspector, Settings */}
      <div className="flex items-center gap-2 min-w-0">
        {/* Compact Search */}
        <div className="relative w-40 lg:w-52">
          <Search
            className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            value={filters.search || ''}
            onChange={(e) => onChangeFilters({ ...filters, search: e.target.value })}
            placeholder="Search files..."
            className="atelier-input w-full h-8 pl-8 pr-7 rounded-full text-xs transition-colors"
          />
          {filters.search && (
            <button
              onClick={() => onChangeFilters({ ...filters, search: '' })}
              className="absolute right-2.5 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Renderer Filter (shown if renderers exist) */}
        {renderers.length > 0 && (
          <select
            value={filters.renderer || 'all'}
            onChange={(e) => onChangeFilters({ ...filters, renderer: e.target.value })}
            className="atelier-select hidden xl:block h-8 px-2.5 rounded-full text-xs cursor-pointer"
            title="Filter by Renderer"
          >
            <option value="all">All Engines</option>
            {renderers.map((r) => (
              <option key={r} value={r}>
                {r} ({summary.byRenderer[r]})
              </option>
            ))}
          </select>
        )}

        {/* Sort */}
        <div className="relative hidden lg:flex items-center">
          <ArrowUpDown
            className="w-3 h-3 absolute left-2.5 pointer-events-none"
            style={{ color: 'var(--text-muted)' }}
          />
          <select
            value={filters.sortBy || 'created_desc'}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                sortBy: e.target.value as QueryFilters['sortBy'],
              })
            }
            className="atelier-select h-8 pl-7 pr-2.5 rounded-full text-xs cursor-pointer"
            title="Sort Order"
          >
            <option value="created_desc">Newest</option>
            <option value="updated_desc">Updated</option>
            <option value="title_asc">Name A–Z</option>
            <option value="size_desc">Largest</option>
          </select>
        </div>

        {/* View Display Popover */}
        <div className="relative" ref={viewMenuRef}>
          <button
            onClick={() => setViewMenuOpen((v) => !v)}
            className="h-8 px-3 rounded-full text-xs font-medium flex items-center gap-1.5 border transition-all"
            style={
              viewMenuOpen || isThumbOnly
                ? {
                    background: 'var(--accent)',
                    color: 'var(--accent-fg)',
                    borderColor: 'var(--accent)',
                  }
                : {
                    background: 'var(--bg-card)',
                    color: 'var(--text-primary)',
                    borderColor: 'var(--border)',
                  }
            }
            title="Customize grid card display"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{isThumbOnly ? 'Thumbs Only' : 'View'}</span>
            {!isThumbOnly && enabledCount < VIEW_TOGGLE_ITEMS.length && (
              <span
                className="text-[10px] px-1.5 rounded-full"
                style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
              >
                {enabledCount}
              </span>
            )}
          </button>

          {viewMenuOpen && (
            <div className="atelier-popover absolute right-0 mt-2 w-64 rounded-2xl z-50 overflow-hidden">
              <div
                className="px-3.5 py-2.5 flex items-center justify-between"
                style={{ borderBottom: '1px solid var(--border)' }}
              >
                <span
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Grid Display
                </span>
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {itemCount} {itemCount === 1 ? 'file' : 'files'}
                </span>
              </div>

              <div className="p-2 space-y-0.5">
                {VIEW_TOGGLE_ITEMS.map(({ key, label }) => {
                  const checked = viewOptions[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleOption(key)}
                      className="w-full px-2.5 py-1.5 rounded-xl flex items-center justify-between text-xs transition-colors"
                      style={{ color: 'var(--text-primary)' }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-subtle)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <span>{label}</span>
                      <span
                        className="w-7 h-4 rounded-full p-0.5 transition-colors flex items-center"
                        style={{
                          background: checked ? 'var(--accent)' : 'var(--border-strong)',
                          justifyContent: checked ? 'flex-end' : 'flex-start',
                        }}
                      >
                        <span
                          className="w-3 h-3 rounded-full shadow-xs"
                          style={{
                            background: checked ? 'var(--accent-fg)' : '#ffffff',
                          }}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>

              <div
                className="p-2.5 grid grid-cols-2 gap-2"
                style={{ borderTop: '1px solid var(--border)', background: 'var(--bg-input)' }}
              >
                <button
                  type="button"
                  onClick={() => setAllOptions(false)}
                  className="py-1.5 rounded-xl text-[11px] font-medium border transition-colors"
                  style={
                    isThumbOnly
                      ? {
                          background: 'var(--accent)',
                          color: 'var(--accent-fg)',
                          borderColor: 'var(--accent)',
                        }
                      : {
                          background: 'var(--bg-card)',
                          color: 'var(--text-primary)',
                          borderColor: 'var(--border)',
                        }
                  }
                >
                  Thumbnail Only
                </button>
                <button
                  type="button"
                  onClick={() => setAllOptions(true)}
                  className="py-1.5 rounded-xl text-[11px] font-medium border transition-colors"
                  style={
                    enabledCount === VIEW_TOGGLE_ITEMS.length
                      ? {
                          background: 'var(--accent)',
                          color: 'var(--accent-fg)',
                          borderColor: 'var(--accent)',
                        }
                      : {
                          background: 'var(--bg-card)',
                          color: 'var(--text-primary)',
                          borderColor: 'var(--border)',
                        }
                  }
                >
                  Show All
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Zoom Slider */}
        <div
          className="hidden xl:flex items-center gap-1.5 px-2.5 h-8 rounded-full border"
          style={{ background: 'var(--bg-card)', borderColor: 'var(--border)' }}
        >
          <SlidersHorizontal className="w-3 h-3" style={{ color: 'var(--text-muted)' }} />
          <input
            type="range"
            min={150}
            max={360}
            step={10}
            value={cardSize}
            onChange={(e) => onChangeCardSize(Number(e.target.value))}
            className="w-16 cursor-pointer"
            style={{ accentColor: 'var(--accent)' }}
            title="Thumbnail Size"
          />
        </div>

        {/* Light / Dark Mode Toggle */}
        <button
          onClick={onToggleTheme}
          title={theme === 'light' ? 'Switch to Atelier Darkroom' : 'Switch to Atelier Daylight'}
          className="h-8 w-8 rounded-full border flex items-center justify-center transition-colors"
          style={{
            background: 'var(--bg-card)',
            borderColor: 'var(--border)',
            color: 'var(--text-secondary)',
          }}
        >
          {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
        </button>

        {/* Inspector Drawer Toggle */}
        <button
          onClick={onToggleInspector}
          title={inspectorVisible ? 'Hide Inspector' : 'Show Inspector'}
          className="h-8 w-8 rounded-full border flex items-center justify-center transition-colors"
          style={
            inspectorVisible
              ? {
                  background: 'var(--bg-subtle)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }
              : {
                  background: 'var(--bg-card)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-muted)',
                }
          }
        >
          <PanelRight className="w-3.5 h-3.5" />
        </button>

        {/* Settings */}
        <button
          onClick={onOpenSettings}
          title="Settings & C4D Bridge"
          className="h-8 w-8 rounded-full border flex items-center justify-center transition-colors"
          style={{
            background: 'var(--bg-card)',
            borderColor: 'var(--border)',
            color: 'var(--text-secondary)',
          }}
        >
          <Settings className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
