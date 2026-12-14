import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { LibraryFolder, LibraryItem, PoolAssetRef, PoolStats, TaxonomyData } from './types';

export function atomicWriteJson(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmp, filePath);
}

export function sha256File(filePath: string): string {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(filePath, 'r');
  const buf = Buffer.allocUnsafe(1024 * 1024);
  try {
    let bytesRead = 0;
    while ((bytesRead = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      hash.update(bytesRead === buf.length ? buf : buf.subarray(0, bytesRead));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

export class LibraryStore {
  constructor(private libraryPath: string) {
    this.ensureStructure();
  }

  getLibraryPath(): string {
    return this.libraryPath;
  }

  setLibraryPath(newPath: string): void {
    this.libraryPath = newPath;
    this.ensureStructure();
  }

  getItemsDir(): string {
    return path.join(this.libraryPath, 'items');
  }

  getPoolDir(): string {
    return path.join(this.libraryPath, '_pool');
  }

  getMetaDir(): string {
    return path.join(this.libraryPath, '_library');
  }

  getTaxonomyPath(): string {
    return path.join(this.getMetaDir(), 'taxonomy.json');
  }

  getItemDir(itemId: string): string {
    return path.join(this.getItemsDir(), itemId);
  }

  getItemMetaPath(itemId: string): string {
    return path.join(this.getItemDir(itemId), 'meta.json');
  }

  getItemC4dPath(item: Pick<LibraryItem, 'id' | 'sceneFilename'>): string {
    return path.join(this.getItemDir(item.id), item.sceneFilename);
  }

  getItemThumbnailPath(item: Pick<LibraryItem, 'id' | 'thumbnailFile'>): string | null {
    if (!item.thumbnailFile) return null;
    const full = path.join(this.getItemDir(item.id), item.thumbnailFile);
    return fs.existsSync(full) ? full : null;
  }

  ensureStructure(): void {
    fs.mkdirSync(this.libraryPath, { recursive: true });
    fs.mkdirSync(this.getItemsDir(), { recursive: true });
    fs.mkdirSync(this.getPoolDir(), { recursive: true });
    fs.mkdirSync(this.getMetaDir(), { recursive: true });

    const taxPath = this.getTaxonomyPath();
    if (!fs.existsSync(taxPath)) {
      const initial: TaxonomyData = {
        version: 1,
        folders: [],
        tagColors: {},
      };
      atomicWriteJson(taxPath, initial);
    }
  }

  loadTaxonomy(): TaxonomyData {
    const taxPath = this.getTaxonomyPath();
    if (!fs.existsSync(taxPath)) {
      return { version: 1, folders: [], tagColors: {} };
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(taxPath, 'utf-8')) as Partial<TaxonomyData>;
      return {
        version: parsed.version ?? 1,
        folders: Array.isArray(parsed.folders) ? parsed.folders : [],
        tagColors: parsed.tagColors && typeof parsed.tagColors === 'object' ? parsed.tagColors : {},
      };
    } catch {
      return { version: 1, folders: [], tagColors: {} };
    }
  }

  saveTaxonomy(data: TaxonomyData): TaxonomyData {
    atomicWriteJson(this.getTaxonomyPath(), data);
    return data;
  }

  createFolder(name: string, color = '#6366f1', parentId: string | null = null): LibraryFolder {
    const tax = this.loadTaxonomy();
    const folder: LibraryFolder = {
      id: crypto.randomUUID(),
      name: name.trim(),
      color,
      parentId,
      createdAt: Date.now(),
    };
    tax.folders.push(folder);
    this.saveTaxonomy(tax);
    return folder;
  }

  renameFolder(folderId: string, name: string, color?: string): TaxonomyData {
    const tax = this.loadTaxonomy();
    const target = tax.folders.find((f) => f.id === folderId);
    if (target) {
      target.name = name.trim();
      if (color) target.color = color;
      this.saveTaxonomy(tax);
    }
    return tax;
  }

  deleteFolder(folderId: string): TaxonomyData {
    const tax = this.loadTaxonomy();
    tax.folders = tax.folders.filter((f) => f.id !== folderId && f.parentId !== folderId);
    this.saveTaxonomy(tax);
    // Clear folderId from items referencing deleted folder
    for (const item of this.readAllItems()) {
      if (item.folderId === folderId) {
        item.folderId = null;
        item.updatedAt = Date.now();
        this.writeItemMeta(item);
      }
    }
    return tax;
  }

  writeItemMeta(item: LibraryItem): void {
    fs.mkdirSync(this.getItemDir(item.id), { recursive: true });
    atomicWriteJson(this.getItemMetaPath(item.id), item);
  }

  readItemMeta(itemId: string): LibraryItem | null {
    const metaPath = this.getItemMetaPath(itemId);
    if (!fs.existsSync(metaPath)) return null;
    try {
      return JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as LibraryItem;
    } catch {
      return null;
    }
  }

  readAllItems(): LibraryItem[] {
    const itemsDir = this.getItemsDir();
    if (!fs.existsSync(itemsDir)) return [];
    const results: LibraryItem[] = [];
    for (const entry of fs.readdirSync(itemsDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const meta = this.readItemMeta(entry.name);
      if (meta) results.push(meta);
    }
    return results;
  }

  deleteItem(itemId: string): boolean {
    const dir = this.getItemDir(itemId);
    if (!fs.existsSync(dir)) return false;
    fs.rmSync(dir, { recursive: true, force: true });
    return true;
  }

  /**
   * Deduplicates a single file into _pool/<sha256_12>/<filename>.
   */
  addFileToPool(sourceFilePath: string, originalFilename?: string): PoolAssetRef {
    const fname = originalFilename || path.basename(sourceFilePath);
    const fullHash = sha256File(sourceFilePath);
    const hash12 = fullHash.slice(0, 12);
    const bucketDir = path.join(this.getPoolDir(), hash12);
    fs.mkdirSync(bucketDir, { recursive: true });
    const targetPath = path.join(bucketDir, fname);
    const sizeBytes = fs.statSync(sourceFilePath).size;
    const reused = fs.existsSync(targetPath);
    if (!reused) {
      fs.copyFileSync(sourceFilePath, targetPath);
    }
    return {
      hash: hash12,
      fullHash,
      filename: fname,
      poolRelPath: `${hash12}/${fname}`,
      sizeBytes,
      reused,
    };
  }

  /**
   * Compute pool disk usage and orphaned files (files not referenced by any item's meta.json).
   */
  getPoolStats(): PoolStats {
    const poolDir = this.getPoolDir();
    const referenced = new Set<string>();
    for (const item of this.readAllItems()) {
      for (const ref of item.poolAssets || []) {
        if (ref.poolRelPath) {
          referenced.add(ref.poolRelPath.replace(/\\/g, '/').toLowerCase());
        }
      }
    }

    let totalFiles = 0;
    let totalBytes = 0;
    let orphanFiles = 0;
    let orphanBytes = 0;

    if (fs.existsSync(poolDir)) {
      for (const bucket of fs.readdirSync(poolDir, { withFileTypes: true })) {
        if (!bucket.isDirectory()) continue;
        const bucketPath = path.join(poolDir, bucket.name);
        for (const f of fs.readdirSync(bucketPath, { withFileTypes: true })) {
          if (!f.isFile()) continue;
          const full = path.join(bucketPath, f.name);
          const size = fs.statSync(full).size;
          totalFiles++;
          totalBytes += size;
          const rel = `${bucket.name}/${f.name}`.toLowerCase();
          if (!referenced.has(rel)) {
            orphanFiles++;
            orphanBytes += size;
          }
        }
      }
    }

    return {
      totalFiles,
      totalBytes,
      referencedFiles: totalFiles - orphanFiles,
      orphanFiles,
      orphanBytes,
      poolPath: poolDir,
    };
  }

  /**
   * Safely deletes orphaned files from _pool/ that no library item references.
   */
  cleanUnusedPoolFiles(): { removedFiles: number; reclaimedBytes: number } {
    const poolDir = this.getPoolDir();
    const referenced = new Set<string>();
    for (const item of this.readAllItems()) {
      for (const ref of item.poolAssets || []) {
        if (ref.poolRelPath) {
          referenced.add(ref.poolRelPath.replace(/\\/g, '/').toLowerCase());
        }
      }
    }

    let removedFiles = 0;
    let reclaimedBytes = 0;

    if (fs.existsSync(poolDir)) {
      for (const bucket of fs.readdirSync(poolDir, { withFileTypes: true })) {
        if (!bucket.isDirectory()) continue;
        const bucketPath = path.join(poolDir, bucket.name);
        for (const f of fs.readdirSync(bucketPath, { withFileTypes: true })) {
          if (!f.isFile()) continue;
          const rel = `${bucket.name}/${f.name}`.toLowerCase();
          if (!referenced.has(rel)) {
            const full = path.join(bucketPath, f.name);
            reclaimedBytes += fs.statSync(full).size;
            fs.unlinkSync(full);
            removedFiles++;
          }
        }
        // Remove empty hash bucket
        if (fs.readdirSync(bucketPath).length === 0) {
          fs.rmdirSync(bucketPath);
        }
      }
    }

    return { removedFiles, reclaimedBytes };
  }

  /**
   * Standalone export fallback when C4D Bridge is not connected:
   * copies scene.c4d + all referenced _pool files + local tex/ into destinationDir/tex/.
   */
  exportStandaloneOffline(item: LibraryItem, destinationDir: string): { copiedAssets: number } {
    fs.mkdirSync(destinationDir, { recursive: true });
    const srcC4d = this.getItemC4dPath(item);
    if (!fs.existsSync(srcC4d)) {
      throw new Error(`Library .c4d file missing: ${srcC4d}`);
    }
    fs.copyFileSync(srcC4d, path.join(destinationDir, item.sceneFilename));

    const texDest = path.join(destinationDir, 'tex');
    let copiedAssets = 0;

    // Copy referenced _pool assets
    for (const ref of item.poolAssets || []) {
      const poolFile = path.join(this.getPoolDir(), ref.poolRelPath);
      if (fs.existsSync(poolFile)) {
        fs.mkdirSync(texDest, { recursive: true });
        fs.copyFileSync(poolFile, path.join(texDest, ref.filename));
        copiedAssets++;
      }
    }

    // Copy any local fallback tex/ files
    const localTex = path.join(this.getItemDir(item.id), 'tex');
    if (fs.existsSync(localTex)) {
      fs.mkdirSync(texDest, { recursive: true });
      for (const f of fs.readdirSync(localTex, { withFileTypes: true })) {
        if (f.isFile()) {
          fs.copyFileSync(path.join(localTex, f.name), path.join(texDest, f.name));
          copiedAssets++;
        }
      }
    }

    return { copiedAssets };
  }
}
