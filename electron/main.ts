import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, clipboard, dialog, ipcMain, net, protocol, shell } from 'electron';
import { pathToFileURL } from 'node:url';
import { C4dBridgeClient, type BridgeExportResponse } from './bridgeClient';
import { getLocalDbPath, loadSettings, saveSettings } from './config';
import { IngestQueue, type EnqueueImportOptions } from './ingestQueue';
import { LibraryStore } from './libraryStore';
import { SqliteIndex } from './sqliteIndex';
import {
  createDragIcon,
  saveCustomThumbnailFromBuffer,
  saveCustomThumbnailFromClipboard,
  saveCustomThumbnailFromFile,
} from './thumbnailer';
import type { AppSettings, LibraryItem, QueryFilters } from './types';
import { LibraryWatcher } from './watcher';

// Register custom protocol for fast, cache-busted item thumbnail serving
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'fb-thumb',
    privileges: { standard: true, secure: true, supportFetchAPI: true, bypassCSP: true },
  },
]);

let mainWindow: BrowserWindow | null = null;
let settings: AppSettings;
let store: LibraryStore;
let index: SqliteIndex;
let bridge: C4dBridgeClient;
let ingestQueue: IngestQueue;
let watcher: LibraryWatcher;
let bridgePollTimer: NodeJS.Timeout | null = null;

function getAppRoot(): string {
  // dist-electron/main.cjs -> project root is one level up
  return path.resolve(__dirname, '..');
}

function broadcast(channel: string, payload?: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

async function createWindow(): Promise<void> {
  mainWindow = new BrowserWindow({
    width: 1460,
    height: 920,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: settings?.theme === 'dark' ? '#111110' : '#f2f1ec',
    titleBarStyle: 'default',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const isDev = Boolean(process.env.VITE_DEV_SERVER_URL) || !app.isPackaged;
  const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173';
  const prodHtml = path.join(getAppRoot(), 'dist', 'index.html');

  if (isDev && !fs.existsSync(prodHtml)) {
    await mainWindow.loadURL(devUrl);
  } else if (process.env.VITE_DEV_SERVER_URL) {
    await mainWindow.loadURL(devUrl);
  } else {
    // Check if Vite dev server is running; otherwise load built dist/index.html
    try {
      const resp = await fetch(devUrl);
      if (resp.ok) {
        await mainWindow.loadURL(devUrl);
      } else {
        await mainWindow.loadFile(prodHtml);
      }
    } catch {
      await mainWindow.loadFile(prodHtml);
    }
  }
}

async function bootstrapServices(): Promise<void> {
  settings = loadSettings();
  store = new LibraryStore(settings.libraryPath);
  index = new SqliteIndex(getLocalDbPath());
  await index.init();

  // Always sync local SQLite cache from Dropbox source-of-truth meta.json files on startup
  index.rebuildFromItems(store.readAllItems());

  bridge = new C4dBridgeClient(() => settings.c4dPluginsPath);
  ingestQueue = new IngestQueue(
    store,
    index,
    bridge,
    () => settings,
    () => {
      broadcast('jobs-updated', ingestQueue.getActiveJobs());
      broadcast('library-updated');
    },
  );

  // Watch for scenes sent from Cinema 4D's "Send Active Scene to FileBrowser" command
  bridge.startInboxWatcher((sub) => {
    void ingestQueue.enqueueFiles([{ sourcePath: sub.sourcePath, title: sub.title }]);
  });

  watcher = new LibraryWatcher(store, index, () => {
    broadcast('library-updated');
  });
  watcher.start();

  // Broadcast Bridge connection status every 2.5s
  bridgePollTimer = setInterval(() => {
    broadcast('bridge-status', bridge.getStatus());
  }, 2500);
}

function registerProtocols(): void {
  protocol.handle('fb-thumb', (request) => {
    try {
      const url = new URL(request.url);
      const itemId = decodeURIComponent(url.hostname || url.pathname.replace(/^\/+/, ''));
      const item = store.readItemMeta(itemId);
      const thumbPath = item ? store.getItemThumbnailPath(item) : null;
      if (!thumbPath) {
        return new Response('Not Found', { status: 404 });
      }
      return net.fetch(pathToFileURL(thumbPath).toString());
    } catch {
      return new Response('Bad Request', { status: 400 });
    }
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle('get-init-state', () => ({
    settings,
    taxonomy: store.loadTaxonomy(),
    summary: index.getSummary(),
    bridgeStatus: bridge.getStatus(),
    jobs: ingestQueue.getActiveJobs(),
  }));

  ipcMain.handle('query-items', (_e, filters: QueryFilters) => index.queryItems(filters));

  ipcMain.handle('get-summary', () => index.getSummary());

  ipcMain.handle('import-files', async (_e, entries: EnqueueImportOptions[]) => {
    return ingestQueue.enqueueFiles(entries);
  });

  ipcMain.handle('reprocess-item', async (_e, itemId: string) => {
    await ingestQueue.reprocessItemWithBridge(itemId);
    return { ok: true };
  });

  ipcMain.handle(
    'update-item',
    (
      _e,
      itemId: string,
      patch: Partial<Pick<LibraryItem, 'title' | 'assetType' | 'folderId' | 'tags' | 'notes'>>,
    ) => {
      const item = store.readItemMeta(itemId);
      if (!item) return null;
      if (patch.title !== undefined) item.title = patch.title.trim() || item.title;
      if (patch.assetType !== undefined) item.assetType = patch.assetType;
      if (patch.folderId !== undefined) item.folderId = patch.folderId;
      if (patch.tags !== undefined) {
        item.tags = Array.from(new Set(patch.tags.map((t) => t.trim()).filter(Boolean)));
      }
      if (patch.notes !== undefined) item.notes = patch.notes;
      item.updatedAt = Date.now();
      store.writeItemMeta(item);
      index.upsertItem(item);
      broadcast('library-updated');
      return item;
    },
  );

  ipcMain.handle('delete-item', async (_e, itemId: string) => {
    const dir = store.getItemDir(itemId);
    let ok = false;
    if (fs.existsSync(dir)) {
      try {
        await shell.trashItem(dir);
        ok = true;
      } catch {
        ok = store.deleteItem(itemId);
      }
    }
    index.deleteItem(itemId);
    broadcast('library-updated');
    return { ok };
  });

  ipcMain.handle('set-custom-thumbnail-file', (_e, itemId: string, imagePath: string) => {
    const item = store.readItemMeta(itemId);
    if (!item) return null;
    const dest = path.join(store.getItemDir(itemId), 'thumb.png');
    if (!saveCustomThumbnailFromFile(imagePath, dest)) return null;
    item.thumbnailFile = 'thumb.png';
    item.thumbnailSource = 'custom';
    item.thumbnailUpdatedAt = Date.now();
    item.updatedAt = Date.now();
    store.writeItemMeta(item);
    index.upsertItem(item);
    broadcast('library-updated');
    return item;
  });

  ipcMain.handle('set-custom-thumbnail-buffer', (_e, itemId: string, bytes: Uint8Array) => {
    const item = store.readItemMeta(itemId);
    if (!item) return null;
    const dest = path.join(store.getItemDir(itemId), 'thumb.png');
    if (!saveCustomThumbnailFromBuffer(Buffer.from(bytes), dest)) return null;
    item.thumbnailFile = 'thumb.png';
    item.thumbnailSource = 'custom';
    item.thumbnailUpdatedAt = Date.now();
    item.updatedAt = Date.now();
    store.writeItemMeta(item);
    index.upsertItem(item);
    broadcast('library-updated');
    return item;
  });

  ipcMain.handle('paste-thumbnail-from-clipboard', (_e, itemId: string) => {
    const item = store.readItemMeta(itemId);
    if (!item) return null;
    const dest = path.join(store.getItemDir(itemId), 'thumb.png');
    if (!saveCustomThumbnailFromClipboard(dest)) return null;
    item.thumbnailFile = 'thumb.png';
    item.thumbnailSource = 'custom';
    item.thumbnailUpdatedAt = Date.now();
    item.updatedAt = Date.now();
    store.writeItemMeta(item);
    index.upsertItem(item);
    broadcast('library-updated');
    return item;
  });

  ipcMain.handle('open-in-c4d', async (_e, itemId: string) => {
    const item = store.readItemMeta(itemId);
    if (!item) return { ok: false, error: 'Item not found' };
    const fullPath = store.getItemC4dPath(item);
    if (!fs.existsSync(fullPath)) return { ok: false, error: 'Scene file missing on disk' };
    const err = await shell.openPath(fullPath);
    return err ? { ok: false, error: err } : { ok: true };
  });

  const openFolder = async (folder: string, label: string) => {
    if (!folder || !fs.statSync(folder, { throwIfNoEntry: false })?.isDirectory()) {
      return { ok: false, error: `The ${label} folder could not be found.` };
    }
    const error = await shell.openPath(folder);
    return error ? { ok: false, error } : { ok: true };
  };
  ipcMain.handle('open-library-folder', () => openFolder(settings.libraryPath, 'library'));
  ipcMain.handle('open-texture-pool', () => openFolder(store.getPoolDir(), 'texture pool'));

  ipcMain.handle('reveal-in-explorer', (_e, itemId: string) => {
    const item = store.readItemMeta(itemId);
    if (!item) return;
    const fullPath = store.getItemC4dPath(item);
    if (fs.existsSync(fullPath)) {
      shell.showItemInFolder(fullPath);
    } else {
      void shell.openPath(store.getItemDir(itemId));
    }
  });

  ipcMain.handle('export-standalone', async (_e, itemId: string) => {
    const item = store.readItemMeta(itemId);
    if (!item) return { ok: false, error: 'Item not found' };

    const pick = await dialog.showOpenDialog({
      title: `Export Standalone Copy — ${item.title}`,
      properties: ['openDirectory', 'createDirectory'],
    });
    if (pick.canceled || pick.filePaths.length === 0) {
      return { ok: false, error: 'Canceled' };
    }

    const safeName = item.title.replace(/[<>:"/\\|?*]+/g, '_').trim() || item.id;
    const destDir = path.join(pick.filePaths[0], safeName);

    // Prefer native C4D Bridge SaveProject export if C4D 2025 is connected
    if (bridge.getStatus().connected) {
      try {
        const resp = await bridge.sendJob<BridgeExportResponse>({
          action: 'export_standalone',
          sourceC4dPath: store.getItemC4dPath(item),
          destinationDir: destDir,
        });
        if (resp.ok) {
          void shell.openPath(destDir);
          return { ok: true, destinationDir: destDir, mode: 'c4d_save_project' };
        }
      } catch {
        // Fallback to offline copy below
      }
    }

    try {
      store.exportStandaloneOffline(item, destDir);
      void shell.openPath(destDir);
      return { ok: true, destinationDir: destDir, mode: 'offline_bundle' };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  // Native Windows drag-out straight into an open Cinema 4D viewport!
  ipcMain.on('start-drag', (event, itemId: string) => {
    const item = store.readItemMeta(itemId);
    if (!item) return;
    const c4dPath = store.getItemC4dPath(item);
    if (!fs.existsSync(c4dPath)) return;
    const thumbPath = store.getItemThumbnailPath(item);
    event.sender.startDrag({
      file: c4dPath,
      icon: createDragIcon(thumbPath),
    });
  });

  ipcMain.handle('create-folder', (_e, name: string, color?: string) => {
    const folder = store.createFolder(name, color);
    const taxonomy = store.loadTaxonomy();
    broadcast('library-updated');
    return { folder, taxonomy };
  });

  ipcMain.handle('rename-folder', (_e, folderId: string, name: string, color?: string) => {
    const taxonomy = store.renameFolder(folderId, name, color);
    broadcast('library-updated');
    return taxonomy;
  });

  ipcMain.handle('delete-folder', (_e, folderId: string) => {
    const taxonomy = store.deleteFolder(folderId);
    index.rebuildFromItems(store.readAllItems());
    broadcast('library-updated');
    return taxonomy;
  });

  ipcMain.handle('update-settings', (_e, patch: Partial<AppSettings>) => {
    const prevPath = settings.libraryPath;
    settings = saveSettings({
      ...settings,
      ...patch,
      viewOptions: patch.viewOptions
        ? { ...settings.viewOptions, ...patch.viewOptions }
        : settings.viewOptions,
    });
    if (patch.libraryPath && patch.libraryPath !== prevPath) {
      store.setLibraryPath(settings.libraryPath);
      index.rebuildFromItems(store.readAllItems());
      watcher.start();
      broadcast('library-updated');
    }
    broadcast('bridge-status', bridge.getStatus());
    return settings;
  });

  ipcMain.handle('pick-directory', async (_e, defaultPath?: string) => {
    const res = await dialog.showOpenDialog({
      defaultPath,
      properties: ['openDirectory', 'createDirectory'],
    });
    return res.canceled ? null : res.filePaths[0] ?? null;
  });

  ipcMain.handle('pick-c4d-files', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Import Cinema 4D Files',
      filters: [{ name: 'Cinema 4D Scenes', extensions: ['c4d'] }],
      properties: ['openFile', 'multiSelections'],
    });
    return res.canceled ? [] : res.filePaths;
  });

  ipcMain.handle('pick-image-file', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Choose Custom Thumbnail Image',
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] }],
      properties: ['openFile'],
    });
    return res.canceled ? null : res.filePaths[0] ?? null;
  });

  ipcMain.handle('get-bridge-status', () => bridge.getStatus());

  ipcMain.handle('install-c4d-plugin', () => {
    try {
      const { targetPath } = bridge.installPlugin(getAppRoot());
      broadcast('bridge-status', bridge.getStatus());
      return { ok: true, targetPath };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('get-pool-stats', () => store.getPoolStats());

  ipcMain.handle('clean-pool', () => {
    const res = store.cleanUnusedPoolFiles();
    return { ...res, stats: store.getPoolStats() };
  });

  ipcMain.handle('rebuild-index', () => {
    const items = store.readAllItems();
    index.rebuildFromItems(items);
    broadcast('library-updated');
    return { itemCount: items.length };
  });

  ipcMain.handle('copy-to-clipboard', (_e, text: string) => {
    clipboard.writeText(text);
  });
}

app.whenReady().then(async () => {
  await bootstrapServices();
  registerProtocols();
  registerIpcHandlers();
  await createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (bridgePollTimer) clearInterval(bridgePollTimer);
  bridge?.stopInboxWatcher();
  watcher?.stop();
  index?.close();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
