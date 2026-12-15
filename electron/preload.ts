import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type {
  AppSettings,
  AssetType,
  BridgeStatus,
  IngestJobStatus,
  LibraryFolder,
  LibraryItem,
  LibrarySummary,
  PoolStats,
  QueryFilters,
  TaxonomyData,
} from './types';

export interface FileBrowserApi {
  getPathForFile: (file: File) => string;
  getInitState: () => Promise<{
    settings: AppSettings;
    taxonomy: TaxonomyData;
    summary: LibrarySummary;
    bridgeStatus: BridgeStatus;
    jobs: IngestJobStatus[];
  }>;
  queryItems: (filters: QueryFilters) => Promise<LibraryItem[]>;
  getSummary: () => Promise<LibrarySummary>;
  importFiles: (
    entries: Array<{
      sourcePath: string;
      customThumbPath?: string | null;
      folderId?: string | null;
      assetType?: AssetType;
    }>,
  ) => Promise<LibraryItem[]>;
  reprocessItem: (itemId: string) => Promise<{ ok: boolean }>;
  updateItem: (
    itemId: string,
    patch: Partial<Pick<LibraryItem, 'title' | 'assetType' | 'folderId' | 'tags' | 'notes'>>,
  ) => Promise<LibraryItem | null>;
  deleteItem: (itemId: string) => Promise<{ ok: boolean }>;
  setCustomThumbnailFile: (itemId: string, imagePath: string) => Promise<LibraryItem | null>;
  setCustomThumbnailBuffer: (itemId: string, bytes: Uint8Array) => Promise<LibraryItem | null>;
  pasteThumbnailFromClipboard: (itemId: string) => Promise<LibraryItem | null>;
  openInC4d: (itemId: string) => Promise<{ ok: boolean; error?: string }>;
  revealInExplorer: (itemId: string) => Promise<void>;
  openLibraryFolder: () => Promise<{ ok: boolean; error?: string }>;
  openTexturePool: () => Promise<{ ok: boolean; error?: string }>;
  exportStandalone: (itemId: string) => Promise<{ ok: boolean; destinationDir?: string; mode?: string; error?: string }>;
  startDrag: (itemId: string) => void;
  createFolder: (name: string, color?: string) => Promise<{ folder: LibraryFolder; taxonomy: TaxonomyData }>;
  renameFolder: (folderId: string, name: string, color?: string) => Promise<TaxonomyData>;
  deleteFolder: (folderId: string) => Promise<TaxonomyData>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  pickDirectory: (defaultPath?: string) => Promise<string | null>;
  pickC4dFiles: () => Promise<string[]>;
  pickImageFile: () => Promise<string | null>;
  getBridgeStatus: () => Promise<BridgeStatus>;
  installC4dPlugin: () => Promise<{ ok: boolean; targetPath?: string; error?: string }>;
  getPoolStats: () => Promise<PoolStats>;
  cleanPool: () => Promise<{ removedFiles: number; reclaimedBytes: number; stats: PoolStats }>;
  rebuildIndex: () => Promise<{ itemCount: number }>;
  copyToClipboard: (text: string) => Promise<void>;
  onLibraryUpdated: (cb: () => void) => () => void;
  onBridgeStatus: (cb: (status: BridgeStatus) => void) => () => void;
  onJobsUpdated: (cb: (jobs: IngestJobStatus[]) => void) => () => void;
}

const api: FileBrowserApi = {
  getPathForFile: (file: File) => webUtils.getPathForFile(file),
  getInitState: () => ipcRenderer.invoke('get-init-state'),
  queryItems: (filters) => ipcRenderer.invoke('query-items', filters),
  getSummary: () => ipcRenderer.invoke('get-summary'),
  importFiles: (entries) => ipcRenderer.invoke('import-files', entries),
  reprocessItem: (itemId) => ipcRenderer.invoke('reprocess-item', itemId),
  updateItem: (itemId, patch) => ipcRenderer.invoke('update-item', itemId, patch),
  deleteItem: (itemId) => ipcRenderer.invoke('delete-item', itemId),
  setCustomThumbnailFile: (itemId, imagePath) =>
    ipcRenderer.invoke('set-custom-thumbnail-file', itemId, imagePath),
  setCustomThumbnailBuffer: (itemId, bytes) =>
    ipcRenderer.invoke('set-custom-thumbnail-buffer', itemId, bytes),
  pasteThumbnailFromClipboard: (itemId) =>
    ipcRenderer.invoke('paste-thumbnail-from-clipboard', itemId),
  openInC4d: (itemId) => ipcRenderer.invoke('open-in-c4d', itemId),
  revealInExplorer: (itemId) => ipcRenderer.invoke('reveal-in-explorer', itemId),
  openLibraryFolder: () => ipcRenderer.invoke('open-library-folder'),
  openTexturePool: () => ipcRenderer.invoke('open-texture-pool'),
  exportStandalone: (itemId) => ipcRenderer.invoke('export-standalone', itemId),
  startDrag: (itemId) => ipcRenderer.send('start-drag', itemId),
  createFolder: (name, color) => ipcRenderer.invoke('create-folder', name, color),
  renameFolder: (folderId, name, color) => ipcRenderer.invoke('rename-folder', folderId, name, color),
  deleteFolder: (folderId) => ipcRenderer.invoke('delete-folder', folderId),
  updateSettings: (patch) => ipcRenderer.invoke('update-settings', patch),
  pickDirectory: (defaultPath) => ipcRenderer.invoke('pick-directory', defaultPath),
  pickC4dFiles: () => ipcRenderer.invoke('pick-c4d-files'),
  pickImageFile: () => ipcRenderer.invoke('pick-image-file'),
  getBridgeStatus: () => ipcRenderer.invoke('get-bridge-status'),
  installC4dPlugin: () => ipcRenderer.invoke('install-c4d-plugin'),
  getPoolStats: () => ipcRenderer.invoke('get-pool-stats'),
  cleanPool: () => ipcRenderer.invoke('clean-pool'),
  rebuildIndex: () => ipcRenderer.invoke('rebuild-index'),
  copyToClipboard: (text) => ipcRenderer.invoke('copy-to-clipboard', text),
  onLibraryUpdated: (cb) => {
    const handler = () => cb();
    ipcRenderer.on('library-updated', handler);
    return () => ipcRenderer.removeListener('library-updated', handler);
  },
  onBridgeStatus: (cb) => {
    const handler = (_e: Electron.IpcRendererEvent, status: BridgeStatus) => cb(status);
    ipcRenderer.on('bridge-status', handler);
    return () => ipcRenderer.removeListener('bridge-status', handler);
  },
  onJobsUpdated: (cb) => {
    const handler = (_e: Electron.IpcRendererEvent, jobs: IngestJobStatus[]) => cb(jobs);
    ipcRenderer.on('jobs-updated', handler);
    return () => ipcRenderer.removeListener('jobs-updated', handler);
  },
};

contextBridge.exposeInMainWorld('fileBrowser', api);
