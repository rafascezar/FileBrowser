import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { BridgeIngestResponse, C4dBridgeClient } from './bridgeClient';
import type { LibraryStore } from './libraryStore';
import type { SqliteIndex } from './sqliteIndex';
import { extractC4dShellThumbnail, saveCustomThumbnailFromFile } from './thumbnailer';
import type { AppSettings, AssetType, IngestJobStatus, LibraryItem } from './types';

export interface EnqueueImportOptions {
  sourcePath: string;
  customThumbPath?: string | null;
  folderId?: string | null;
  assetType?: AssetType;
  title?: string;
}

interface InternalTask {
  jobId: string;
  itemId: string;
  sourcePath: string;
  customThumbPath?: string | null;
  isReprocess?: boolean;
}

export class IngestQueue {
  private queue: InternalTask[] = [];
  private processing = false;
  private jobStates = new Map<string, IngestJobStatus>();

  constructor(
    private store: LibraryStore,
    private index: SqliteIndex,
    private bridge: C4dBridgeClient,
    private getSettings: () => AppSettings,
    private onStateChange: () => void,
  ) {}

  getActiveJobs(): IngestJobStatus[] {
    return Array.from(this.jobStates.values());
  }

  async enqueueFiles(optionsList: EnqueueImportOptions[]): Promise<LibraryItem[]> {
    const created: LibraryItem[] = [];

    for (const opts of optionsList) {
      if (!opts.sourcePath || !fs.existsSync(opts.sourcePath)) continue;
      if (!opts.sourcePath.toLowerCase().endsWith('.c4d')) continue;

      const itemId = crypto.randomUUID();
      const jobId = crypto.randomUUID();
      const sceneFilename = path.basename(opts.sourcePath);
      const title = opts.title?.trim() || path.basename(sceneFilename, path.extname(sceneFilename));
      const c4dSizeBytes = fs.statSync(opts.sourcePath).size;
      const itemDir = this.store.getItemDir(itemId);
      fs.mkdirSync(itemDir, { recursive: true });

      const thumbDest = path.join(itemDir, 'thumb.png');
      let hasThumb = false;
      let thumbSource: LibraryItem['thumbnailSource'] = 'none';

      if (opts.customThumbPath && saveCustomThumbnailFromFile(opts.customThumbPath, thumbDest)) {
        hasThumb = true;
        thumbSource = 'custom';
      } else {
        // Instant feedback: extract embedded C4D preview via Windows shell handler
        const extracted = await extractC4dShellThumbnail(opts.sourcePath, thumbDest);
        if (extracted) {
          hasThumb = true;
          thumbSource = 'c4d_preview';
        }
      }

      const now = Date.now();
      const item: LibraryItem = {
        id: itemId,
        title,
        sceneFilename,
        c4dSizeBytes,
        assetType: opts.assetType || 'uncategorized',
        folderId: opts.folderId ?? null,
        tags: [],
        notes: '',
        renderer: 'Unknown',
        c4dVersion: '',
        stats: null,
        thumbnailFile: hasThumb ? 'thumb.png' : null,
        thumbnailSource: thumbSource,
        thumbnailUpdatedAt: now,
        poolAssets: [],
        missingAssets: [],
        fallbackLocalAssets: [],
        totalAssetBytes: 0,
        dedupSavedBytes: 0,
        importMode: 'importing',
        originalSourcePath: opts.sourcePath,
        createdAt: now,
        updatedAt: now,
      };

      this.store.writeItemMeta(item);
      this.index.upsertItem(item);
      created.push(item);

      const connected = this.bridge.getStatus().connected;
      this.jobStates.set(jobId, {
        jobId,
        itemId,
        title,
        sourcePath: opts.sourcePath,
        status: 'queued',
        stage: connected ? 'Waiting for C4D Bridge...' : 'Queued (Standalone copy)...',
        mode: connected ? 'bridge' : 'standalone',
      });

      this.queue.push({
        jobId,
        itemId,
        sourcePath: opts.sourcePath,
        customThumbPath: opts.customThumbPath,
      });
    }

    this.onStateChange();
    void this.drain();
    return created;
  }

  async reprocessItemWithBridge(itemId: string): Promise<void> {
    const item = this.store.readItemMeta(itemId);
    if (!item) throw new Error('Item not found');
    const c4dPath = this.store.getItemC4dPath(item);
    const sourcePath = fs.existsSync(c4dPath)
      ? c4dPath
      : item.originalSourcePath && fs.existsSync(item.originalSourcePath)
        ? item.originalSourcePath
        : null;

    if (!sourcePath) {
      throw new Error('Could not locate .c4d file for reprocessing.');
    }

    const jobId = crypto.randomUUID();
    this.jobStates.set(jobId, {
      jobId,
      itemId,
      title: item.title,
      sourcePath,
      status: 'queued',
      stage: 'Queued for C4D Bridge asset collection...',
      mode: 'bridge',
    });

    this.queue.push({
      jobId,
      itemId,
      sourcePath,
      isReprocess: true,
    });

    this.onStateChange();
    void this.drain();
  }

  private async drain(): Promise<void> {
    if (this.processing) return;
    this.processing = true;

    try {
      while (this.queue.length > 0) {
        const task = this.queue.shift()!;
        await this.processTask(task);
      }
    } finally {
      this.processing = false;
    }
  }

  private async processTask(task: InternalTask): Promise<void> {
    const job = this.jobStates.get(task.jobId);
    const item = this.store.readItemMeta(task.itemId);
    if (!item) {
      this.jobStates.delete(task.jobId);
      this.onStateChange();
      return;
    }

    const bridgeConnected = this.bridge.getStatus().connected;
    if (job) {
      job.status = 'processing';
      job.mode = bridgeConnected ? 'bridge' : 'standalone';
      job.stage = bridgeConnected
        ? 'Collecting & pooling assets via Cinema 4D...'
        : 'Copying scene & sibling tex/ (C4D Bridge offline)...';
      this.onStateChange();
    }

    try {
      if (bridgeConnected) {
        await this.runBridgeIngest(task, item);
      } else if (task.isReprocess) {
        throw new Error('Cinema 4D Bridge is not connected. Open Cinema 4D 2025 to collect & pool assets.');
      } else {
        await this.runStandaloneIngest(task, item);
      }

      if (job) {
        job.status = 'done';
        job.stage = bridgeConnected ? 'Collected & pooled via C4D' : 'Imported (Standalone)';
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (job) {
        job.status = 'error';
        job.error = msg;
        job.stage = `Error: ${msg}`;
      }
      // If initial import failed while Bridge errored, fall back to standalone copy so file isn't lost
      if (!task.isReprocess && item.importMode === 'importing') {
        try {
          await this.runStandaloneIngest(task, item);
        } catch {
          // leave error status visible
        }
      }
    }

    this.onStateChange();
    setTimeout(() => {
      const current = this.jobStates.get(task.jobId);
      if (current && (current.status === 'done' || current.status === 'error')) {
        this.jobStates.delete(task.jobId);
        this.onStateChange();
      }
    }, 6000);
  }

  private async runBridgeIngest(task: InternalTask, item: LibraryItem): Promise<void> {
    const settings = this.getSettings();
    const resp = await this.bridge.sendJob<BridgeIngestResponse>({
      jobId: task.jobId,
      action: 'ingest',
      sourcePath: task.sourcePath,
      libraryPath: this.store.getLibraryPath(),
      itemId: item.id,
      sceneFilename: item.sceneFilename,
      maxAssetSizeMB: settings.maxAssetSizeMB,
      skipLargeCaches: settings.skipLargeCaches,
    });

    if (!resp.ok) {
      throw new Error(resp.error || 'Cinema 4D Bridge ingest failed');
    }

    // Re-read latest item in case user edited tags/title/custom thumb while importing
    const latest = this.store.readItemMeta(item.id) || item;
    const itemDir = this.store.getItemDir(item.id);
    const thumbDest = path.join(itemDir, 'thumb.png');

    // If user didn't set a custom thumbnail and shell extraction didn't yield one, adopt C4D's GetDocPreviewBitmap
    if (latest.thumbnailSource !== 'custom' && resp.hasC4dPreview && resp.thumbC4dPath) {
      if (latest.thumbnailSource === 'none' && fs.existsSync(resp.thumbC4dPath)) {
        if (saveCustomThumbnailFromFile(resp.thumbC4dPath, thumbDest)) {
          latest.thumbnailFile = 'thumb.png';
          latest.thumbnailSource = 'c4d_preview';
          latest.thumbnailUpdatedAt = Date.now();
        }
      }
      // Clean up intermediate thumb_c4d.png
      try {
        if (fs.existsSync(resp.thumbC4dPath)) fs.unlinkSync(resp.thumbC4dPath);
      } catch {
        // ignore
      }
    }

    // Remove temporary local tex/ files that are now safely pooled (keep only fallbackLocalAssets)
    const localTexDir = path.join(itemDir, 'tex');
    if (fs.existsSync(localTexDir)) {
      const keepSet = new Set((resp.fallbackLocalAssets || []).map((n) => n.toLowerCase()));
      for (const entry of fs.readdirSync(localTexDir, { withFileTypes: true })) {
        if (entry.isFile() && !keepSet.has(entry.name.toLowerCase())) {
          try {
            fs.unlinkSync(path.join(localTexDir, entry.name));
          } catch {
            // ignore
          }
        }
      }
      if (fs.readdirSync(localTexDir).length === 0) {
        try {
          fs.rmdirSync(localTexDir);
        } catch {
          // ignore
        }
      }
    }

    latest.c4dSizeBytes = resp.c4dSizeBytes ?? latest.c4dSizeBytes;
    if (resp.stats) {
      latest.renderer = resp.stats.renderer || latest.renderer;
      latest.c4dVersion = resp.stats.c4dVersion || latest.c4dVersion;
      latest.stats = {
        renderer: resp.stats.renderer,
        c4dVersion: resp.stats.c4dVersion,
        objectCount: resp.stats.objectCount,
        polygonCount: resp.stats.polygonCount,
        materialCount: resp.stats.materialCount,
        lightCount: resp.stats.lightCount,
        cameraCount: resp.stats.cameraCount,
        mographCount: resp.stats.mographCount,
        fps: resp.stats.fps,
        minFrame: resp.stats.minFrame,
        maxFrame: resp.stats.maxFrame,
        currentFrame: resp.stats.currentFrame,
      };
      if (latest.assetType === 'uncategorized' && resp.stats.suggestedAssetType) {
        latest.assetType = resp.stats.suggestedAssetType;
      }
    }
    latest.poolAssets = resp.poolAssets || [];
    latest.missingAssets = resp.missingAssets || [];
    latest.fallbackLocalAssets = resp.fallbackLocalAssets || [];
    latest.totalAssetBytes = resp.totalAssetBytes || 0;
    latest.dedupSavedBytes = resp.dedupSavedBytes || 0;
    latest.importMode = 'bridge_full';
    latest.updatedAt = Date.now();

    this.store.writeItemMeta(latest);
    this.index.upsertItem(latest);
  }

  private async runStandaloneIngest(task: InternalTask, item: LibraryItem): Promise<void> {
    const latest = this.store.readItemMeta(item.id) || item;
    const itemDir = this.store.getItemDir(item.id);
    fs.mkdirSync(itemDir, { recursive: true });

    const destC4d = path.join(itemDir, latest.sceneFilename);
    if (path.resolve(task.sourcePath) !== path.resolve(destC4d)) {
      fs.copyFileSync(task.sourcePath, destC4d);
    }

    // Copy any sibling tex/ directory locally so the file remains openable until C4D Bridge repaths it into _pool
    const srcTexDir = path.join(path.dirname(task.sourcePath), 'tex');
    const fallbackLocal: string[] = [];
    let totalAssetBytes = 0;

    if (fs.existsSync(srcTexDir) && fs.statSync(srcTexDir).isDirectory()) {
      const destTexDir = path.join(itemDir, 'tex');
      fs.mkdirSync(destTexDir, { recursive: true });
      const walkCopy = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walkCopy(full);
          } else if (entry.isFile()) {
            const target = path.join(destTexDir, entry.name);
            fs.copyFileSync(full, target);
            totalAssetBytes += fs.statSync(full).size;
            fallbackLocal.push(entry.name);
          }
        }
      };
      walkCopy(srcTexDir);
    }

    latest.c4dSizeBytes = fs.statSync(destC4d).size;
    latest.fallbackLocalAssets = fallbackLocal;
    latest.totalAssetBytes = totalAssetBytes;
    latest.importMode = 'standalone_basic';
    latest.updatedAt = Date.now();

    this.store.writeItemMeta(latest);
    this.index.upsertItem(latest);
  }
}
