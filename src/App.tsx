import React, { useCallback, useEffect, useState } from 'react';
import { AssetGrid } from './components/AssetGrid';
import { ImportToast } from './components/ImportToast';
import { Inspector } from './components/Inspector';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import {
  DEFAULT_VIEW_OPTIONS,
  type AppSettings,
  type BridgeStatus,
  type CardViewOptions,
  type IngestJobStatus,
  type LibraryItem,
  type LibrarySummary,
  type QueryFilters,
  type TaxonomyData,
} from './types';

const EMPTY_SUMMARY: LibrarySummary = {
  totalItems: 0,
  missingAssetsCount: 0,
  noThumbnailCount: 0,
  pendingRepathCount: 0,
  byAssetType: {},
  byFolder: {},
  byTag: {},
  byRenderer: {},
};

const EMPTY_BRIDGE: BridgeStatus = {
  connected: false,
  c4dVersion: null,
  pid: null,
  lastSeenMs: null,
  pluginInstalled: false,
  pluginInstalledPath: '',
  bridgeRoot: '',
};

export const App: React.FC = () => {
  const [settings, setSettings] = useState<AppSettings>({
    libraryPath: '',
    c4dPluginsPath: '',
    maxAssetSizeMB: 500,
    skipLargeCaches: false,
    cardSize: 230,
    theme: 'light',
    viewOptions: { ...DEFAULT_VIEW_OPTIONS },
  });
  const [taxonomy, setTaxonomy] = useState<TaxonomyData>({
    version: 1,
    folders: [],
    tagColors: {},
  });
  const [summary, setSummary] = useState<LibrarySummary>(EMPTY_SUMMARY);
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus>(EMPTY_BRIDGE);
  const [jobs, setJobs] = useState<IngestJobStatus[]>([]);
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inspectorVisible, setInspectorVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [filters, setFilters] = useState<QueryFilters>({
    smartView: 'all',
    assetType: 'all',
    folderId: null,
    tag: null,
    renderer: 'all',
    search: '',
    sortBy: 'created_desc',
  });

  // Apply active theme attribute to <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme || 'light');
  }, [settings.theme]);

  const flashToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const refreshItemsAndSummary = useCallback(async (activeFilters: QueryFilters) => {
    const [queried, sum, init] = await Promise.all([
      window.fileBrowser.queryItems(activeFilters),
      window.fileBrowser.getSummary(),
      window.fileBrowser.getInitState(),
    ]);
    setItems(queried);
    setSummary(sum);
    setTaxonomy(init.taxonomy);
    setBridgeStatus(init.bridgeStatus);
  }, []);

  // Initial load
  useEffect(() => {
    void (async () => {
      const init = await window.fileBrowser.getInitState();
      setSettings(init.settings);
      setTaxonomy(init.taxonomy);
      setSummary(init.summary);
      setBridgeStatus(init.bridgeStatus);
      setJobs(init.jobs);
      const queried = await window.fileBrowser.queryItems(filters);
      setItems(queried);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Query whenever filters change
  useEffect(() => {
    void window.fileBrowser.queryItems(filters).then(setItems);
  }, [filters]);

  // Subscribe to backend push events
  useEffect(() => {
    const offLib = window.fileBrowser.onLibraryUpdated(() => {
      void refreshItemsAndSummary(filters);
    });
    const offBridge = window.fileBrowser.onBridgeStatus((st) => {
      setBridgeStatus(st);
    });
    const offJobs = window.fileBrowser.onJobsUpdated((nextJobs) => {
      setJobs(nextJobs);
    });
    return () => {
      offLib();
      offBridge();
      offJobs();
    };
  }, [filters, refreshItemsAndSummary]);

  const handleDeleteItem = useCallback(
    async (id: string) => {
      const idx = items.findIndex((it) => it.id === id);
      const nextSelected =
        idx >= 0 ? items[idx + 1]?.id ?? items[idx - 1]?.id ?? null : null;
      await window.fileBrowser.deleteItem(id);
      setSelectedId((cur) => (cur === id ? nextSelected : cur));
      flashToast('File moved to Recycle Bin');
    },
    [items, flashToast],
  );

  // Global keyboard shortcuts: Ctrl+V pastes clipboard image, Delete removes selected file
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (settingsOpen) setSettingsOpen(false);
        else setSelectedId(null);
        return;
      }

      if (isEditingText || settingsOpen || !selectedId) return;

      if (e.key === 'Delete') {
        e.preventDefault();
        void handleDeleteItem(selectedId);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        void (async () => {
          const updated = await window.fileBrowser.pasteThumbnailFromClipboard(selectedId);
          if (updated) {
            flashToast('Updated thumbnail from clipboard');
          } else {
            flashToast('No image found on clipboard');
          }
        })();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedId, settingsOpen, flashToast, handleDeleteItem]);

  const selectedItem = items.find((i) => i.id === selectedId) || null;

  const handleDropC4dFiles = async (c4dPaths: string[], pairedThumbPath?: string | null) => {
    const entries = c4dPaths.map((sourcePath) => ({
      sourcePath,
      customThumbPath: pairedThumbPath || null,
      folderId: filters.folderId ?? null,
      assetType: filters.assetType && filters.assetType !== 'all' ? filters.assetType : undefined,
    }));
    const created = await window.fileBrowser.importFiles(entries);
    if (created.length > 0) {
      setSelectedId(created[0].id);
    }
  };

  const handlePickFiles = async () => {
    const paths = await window.fileBrowser.pickC4dFiles();
    if (paths.length > 0) {
      await handleDropC4dFiles(paths);
    }
  };

  const handleDropCustomThumb = async (itemId: string, file: File) => {
    const fullPath = window.fileBrowser.getPathForFile(file);
    let updated: LibraryItem | null = null;
    if (fullPath) {
      updated = await window.fileBrowser.setCustomThumbnailFile(itemId, fullPath);
    } else {
      const buf = new Uint8Array(await file.arrayBuffer());
      updated = await window.fileBrowser.setCustomThumbnailBuffer(itemId, buf);
    }
    if (updated) {
      flashToast('Custom thumbnail updated');
    }
  };

  const handlePickCustomThumb = async (itemId: string) => {
    const imgPath = await window.fileBrowser.pickImageFile();
    if (!imgPath) return;
    const updated = await window.fileBrowser.setCustomThumbnailFile(itemId, imgPath);
    if (updated) flashToast('Custom thumbnail updated');
  };

  const handlePasteThumb = async (itemId: string) => {
    const updated = await window.fileBrowser.pasteThumbnailFromClipboard(itemId);
    if (updated) flashToast('Thumbnail pasted from clipboard');
    else flashToast('Clipboard does not contain an image');
  };

  const handleOpenInC4d = async (itemId: string) => {
    const res = await window.fileBrowser.openInC4d(itemId);
    if (!res.ok && res.error) {
      flashToast(`Could not open file: ${res.error}`);
    }
  };

  const handleExportStandalone = async (itemId: string) => {
    const res = await window.fileBrowser.exportStandalone(itemId);
    if (res.ok) {
      flashToast(
        res.mode === 'c4d_save_project'
          ? 'Exported standalone C4D project via C4D Bridge'
          : 'Exported standalone project bundle',
      );
    } else if (res.error && res.error !== 'Canceled') {
      flashToast(`Export error: ${res.error}`);
    }
  };

  const handleReprocess = async (itemId: string) => {
    try {
      await window.fileBrowser.reprocessItem(itemId);
      flashToast('Queued for C4D Bridge file collection');
    } catch (err) {
      flashToast(err instanceof Error ? err.message : 'Reprocess failed');
    }
  };

  const handleUpdateSettings = async (patch: Partial<AppSettings>) => {
    const next = await window.fileBrowser.updateSettings(patch);
    setSettings(next);
  };

  const handleCardSizeChange = (size: number) => {
    setSettings((prev) => ({ ...prev, cardSize: size }));
    void window.fileBrowser.updateSettings({ cardSize: size });
  };

  const handleViewOptionsChange = (viewOptions: CardViewOptions) => {
    setSettings((prev) => ({ ...prev, viewOptions }));
    void window.fileBrowser.updateSettings({ viewOptions });
  };

  const handleToggleTheme = () => {
    const nextTheme = settings.theme === 'light' ? 'dark' : 'light';
    setSettings((prev) => ({ ...prev, theme: nextTheme }));
    void window.fileBrowser.updateSettings({ theme: nextTheme });
  };

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden"
      style={{ background: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      <TopBar
        filters={filters}
        summary={summary}
        bridgeStatus={bridgeStatus}
        theme={settings.theme || 'light'}
        cardSize={settings.cardSize}
        viewOptions={settings.viewOptions}
        inspectorVisible={inspectorVisible}
        jobs={jobs}
        itemCount={items.length}
        onChangeFilters={setFilters}
        onChangeCardSize={handleCardSizeChange}
        onChangeViewOptions={handleViewOptionsChange}
        onToggleTheme={handleToggleTheme}
        onToggleInspector={() => setInspectorVisible((v) => !v)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Floating Atelier 3-Pane Workspace */}
      <div className="flex-1 flex min-h-0 p-3.5 gap-3.5 overflow-hidden">
        <Sidebar
          filters={filters}
          summary={summary}
          folders={taxonomy.folders}
          onChangeFilters={setFilters}
          onCreateFolder={async (name, color) => {
            const res = await window.fileBrowser.createFolder(name, color);
            setTaxonomy(res.taxonomy);
          }}
          onDeleteFolder={async (folderId) => {
            const nextTax = await window.fileBrowser.deleteFolder(folderId);
            setTaxonomy(nextTax);
            if (filters.folderId === folderId) {
              setFilters((prev) => ({ ...prev, folderId: null }));
            }
          }}
          onPickFiles={() => void handlePickFiles()}
        />

        <AssetGrid
          items={items}
          cardSize={settings.cardSize}
          viewOptions={settings.viewOptions}
          selectedId={selectedId}
          onSelect={(id) => {
            setSelectedId(id);
            if (id && !inspectorVisible) setInspectorVisible(true);
          }}
          onDropC4dFiles={(paths, thumb) => void handleDropC4dFiles(paths, thumb)}
          onOpenInC4d={(id) => void handleOpenInC4d(id)}
          onReveal={(id) => void window.fileBrowser.revealInExplorer(id)}
          onDropCustomThumb={(id, f) => void handleDropCustomThumb(id, f)}
          onPickCustomThumb={(id) => void handlePickCustomThumb(id)}
          onPickFiles={() => void handlePickFiles()}
        />

        {inspectorVisible && (
          <Inspector
            item={selectedItem}
            folders={taxonomy.folders}
            bridgeStatus={bridgeStatus}
            onUpdateItem={async (id, patch) => {
              await window.fileBrowser.updateItem(id, patch);
            }}
            onDeleteItem={handleDeleteItem}
            onOpenInC4d={(id) => void handleOpenInC4d(id)}
            onReveal={(id) => void window.fileBrowser.revealInExplorer(id)}
            onExportStandalone={handleExportStandalone}
            onReprocess={handleReprocess}
            onDropCustomThumb={(id, f) => void handleDropCustomThumb(id, f)}
            onPickCustomThumb={(id) => void handlePickCustomThumb(id)}
            onPasteThumb={(id) => void handlePasteThumb(id)}
          />
        )}
      </div>

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        bridgeStatus={bridgeStatus}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onRefreshAll={() => refreshItemsAndSummary(filters)}
      />

      <ImportToast jobs={jobs} />

      {toastMsg && (
        <div
          className="atelier-popover fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full text-xs font-medium"
          style={{ color: 'var(--text-primary)' }}
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
};
