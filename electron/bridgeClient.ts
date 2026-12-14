import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getBridgeRoot } from './config';
import { atomicWriteJson } from './libraryStore';
import type { BridgeStatus } from './types';

export interface BridgeIngestResponse {
  ok: boolean;
  jobId: string;
  itemId?: string;
  sceneFilename?: string;
  c4dSizeBytes?: number;
  hasC4dPreview?: boolean;
  thumbC4dPath?: string | null;
  stats?: {
    renderer: string;
    c4dVersion: string;
    objectCount: number;
    polygonCount: number;
    materialCount: number;
    lightCount: number;
    cameraCount: number;
    mographCount: number;
    fps: number;
    minFrame: number;
    maxFrame: number;
    currentFrame: number;
    suggestedAssetType?: 'model' | 'light_setup' | 'mograph';
  };
  poolAssets?: Array<{
    hash: string;
    fullHash?: string;
    filename: string;
    poolRelPath: string;
    sizeBytes: number;
    reused?: boolean;
  }>;
  missingAssets?: string[];
  skippedLargeAssets?: Array<{ filename: string; sizeBytes: number }>;
  fallbackLocalAssets?: string[];
  repathedCount?: number;
  totalAssetBytes?: number;
  dedupSavedBytes?: number;
  error?: string;
}

export interface BridgeExportResponse {
  ok: boolean;
  jobId: string;
  destinationDir?: string;
  assetCount?: number;
  missingCount?: number;
  error?: string;
}

export interface InboxSubmission {
  sourcePath: string;
  title?: string;
  timestamp: number;
}

const HEARTBEAT_TTL_MS = 7000;

export class C4dBridgeClient {
  private bridgeRoot: string;
  private pollTimer: NodeJS.Timeout | null = null;
  private onInboxCallback: ((sub: InboxSubmission) => void) | null = null;

  constructor(private getPluginsPath: () => string) {
    this.bridgeRoot = getBridgeRoot();
  }

  getPluginTargetPath(): string {
    return path.join(this.getPluginsPath(), 'FileBrowserBridge', 'FileBrowserBridge.pyp');
  }

  getBundledPluginPath(appRoot: string): string {
    return path.join(appRoot, 'c4d-plugin', 'FileBrowserBridge', 'FileBrowserBridge.pyp');
  }

  isPluginInstalled(): boolean {
    return fs.existsSync(this.getPluginTargetPath());
  }

  installPlugin(appRoot: string): { targetPath: string } {
    const src = this.getBundledPluginPath(appRoot);
    if (!fs.existsSync(src)) {
      throw new Error(`Bundled plugin not found at ${src}`);
    }
    const targetPath = this.getPluginTargetPath();
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.copyFileSync(src, targetPath);
    return { targetPath };
  }

  getStatus(): BridgeStatus {
    const hbPath = path.join(this.bridgeRoot, 'heartbeat.json');
    let connected = false;
    let c4dVersion: string | null = null;
    let pid: number | null = null;
    let lastSeenMs: number | null = null;

    if (fs.existsSync(hbPath)) {
      try {
        const hb = JSON.parse(fs.readFileSync(hbPath, 'utf-8')) as {
          pid?: number;
          c4dVersion?: string;
          timestamp?: number;
        };
        if (typeof hb.timestamp === 'number') {
          lastSeenMs = hb.timestamp;
          if (Date.now() - hb.timestamp <= HEARTBEAT_TTL_MS) {
            connected = true;
            c4dVersion = hb.c4dVersion ?? null;
            pid = hb.pid ?? null;
          }
        }
      } catch {
        // Ignore transient read race
      }
    }

    return {
      connected,
      c4dVersion,
      pid,
      lastSeenMs,
      pluginInstalled: this.isPluginInstalled(),
      pluginInstalledPath: this.getPluginTargetPath(),
      bridgeRoot: this.bridgeRoot,
    };
  }

  startInboxWatcher(onInbox: (sub: InboxSubmission) => void): void {
    this.onInboxCallback = onInbox;
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = setInterval(() => this.pollInbox(), 1000);
  }

  stopInboxWatcher(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private pollInbox(): void {
    const inboxDir = path.join(this.bridgeRoot, 'inbox');
    if (!fs.existsSync(inboxDir)) return;
    let files: string[];
    try {
      files = fs.readdirSync(inboxDir).filter((f) => f.endsWith('.json') && !f.endsWith('.tmp'));
    } catch {
      return;
    }

    for (const file of files) {
      const fullPath = path.join(inboxDir, file);
      try {
        const sub = JSON.parse(fs.readFileSync(fullPath, 'utf-8')) as InboxSubmission;
        fs.unlinkSync(fullPath);
        if (sub.sourcePath && this.onInboxCallback) {
          this.onInboxCallback(sub);
        }
      } catch {
        // Ignore partial write, retry next tick
      }
    }
  }

  async sendJob<T extends { ok: boolean; error?: string }>(
    payload: Record<string, unknown>,
    timeoutMs = 180_000,
  ): Promise<T> {
    const jobId = (payload.jobId as string) || crypto.randomUUID();
    const reqPath = path.join(this.bridgeRoot, 'requests', `${jobId}.json`);
    const respPath = path.join(this.bridgeRoot, 'responses', `${jobId}.json`);

    atomicWriteJson(reqPath, { ...payload, jobId });

    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if (fs.existsSync(respPath)) {
        try {
          const raw = fs.readFileSync(respPath, 'utf-8');
          const parsed = JSON.parse(raw) as T;
          try {
            fs.unlinkSync(respPath);
          } catch {
            // ignore cleanup error
          }
          return parsed;
        } catch {
          // Wait one tick if file is mid-replace
        }
      }
      await new Promise((r) => setTimeout(r, 180));
    }

    // Timeout cleanup
    try {
      if (fs.existsSync(reqPath)) fs.unlinkSync(reqPath);
    } catch {
      // ignore
    }
    throw new Error('Timed out waiting for Cinema 4D Bridge response. Is Cinema 4D responsive?');
  }
}
