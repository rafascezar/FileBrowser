import fs from 'node:fs';
import path from 'node:path';
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import type { LibraryItem, LibrarySummary, QueryFilters } from './types';

export class SqliteIndex {
  private SQL: SqlJsStatic | null = null;
  private db: Database | null = null;
  private saveTimer: NodeJS.Timeout | null = null;

  constructor(private dbPath: string) {}

  async init(): Promise<void> {
    if (this.db) return;
    // Locate sql-wasm.wasm from node_modules/sql.js/dist/
    const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm');
    this.SQL = await initSqlJs({
      locateFile: () => wasmPath,
    });

    if (fs.existsSync(this.dbPath)) {
      try {
        const bytes = fs.readFileSync(this.dbPath);
        this.db = new this.SQL.Database(bytes);
      } catch {
        this.db = new this.SQL.Database();
      }
    } else {
      this.db = new this.SQL.Database();
    }

    this.createSchema();
  }

  private createSchema(): void {
    const db = this.ensureDb();
    db.run(`
      CREATE TABLE IF NOT EXISTS items (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        scene_filename TEXT NOT NULL,
        c4d_size_bytes INTEGER NOT NULL DEFAULT 0,
        asset_type TEXT NOT NULL DEFAULT 'uncategorized',
        folder_id TEXT,
        tags_text TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        renderer TEXT NOT NULL DEFAULT 'Unknown',
        c4d_version TEXT NOT NULL DEFAULT '',
        thumbnail_source TEXT NOT NULL DEFAULT 'none',
        missing_count INTEGER NOT NULL DEFAULT 0,
        import_mode TEXT NOT NULL DEFAULT 'standalone_basic',
        total_asset_bytes INTEGER NOT NULL DEFAULT 0,
        dedup_saved_bytes INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        meta_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_items_folder ON items(folder_id);
      CREATE INDEX IF NOT EXISTS idx_items_type ON items(asset_type);
      CREATE INDEX IF NOT EXISTS idx_items_renderer ON items(renderer);
      CREATE INDEX IF NOT EXISTS idx_items_created ON items(created_at DESC);
    `);
  }

  private ensureDb(): Database {
    if (!this.db) {
      throw new Error('SqliteIndex not initialized. Call init() first.');
    }
    return this.db;
  }

  private schedulePersist(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.persistNow(), 250);
  }

  persistNow(): void {
    if (!this.db) return;
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    const data = this.db.export();
    const tmp = `${this.dbPath}.tmp`;
    fs.writeFileSync(tmp, Buffer.from(data));
    fs.renameSync(tmp, this.dbPath);
  }

  rebuildFromItems(items: LibraryItem[]): void {
    const db = this.ensureDb();
    db.run('BEGIN TRANSACTION;');
    try {
      db.run('DELETE FROM items;');
      const stmt = db.prepare(`
        INSERT INTO items (
          id, title, scene_filename, c4d_size_bytes, asset_type, folder_id,
          tags_text, notes, renderer, c4d_version, thumbnail_source,
          missing_count, import_mode, total_asset_bytes, dedup_saved_bytes,
          created_at, updated_at, meta_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const item of items) {
        stmt.run(this.toParams(item));
      }
      stmt.free();
      db.run('COMMIT;');
    } catch (err) {
      db.run('ROLLBACK;');
      throw err;
    }
    this.persistNow();
  }

  upsertItem(item: LibraryItem): void {
    const db = this.ensureDb();
    db.run(
      `
      INSERT INTO items (
        id, title, scene_filename, c4d_size_bytes, asset_type, folder_id,
        tags_text, notes, renderer, c4d_version, thumbnail_source,
        missing_count, import_mode, total_asset_bytes, dedup_saved_bytes,
        created_at, updated_at, meta_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        scene_filename = excluded.scene_filename,
        c4d_size_bytes = excluded.c4d_size_bytes,
        asset_type = excluded.asset_type,
        folder_id = excluded.folder_id,
        tags_text = excluded.tags_text,
        notes = excluded.notes,
        renderer = excluded.renderer,
        c4d_version = excluded.c4d_version,
        thumbnail_source = excluded.thumbnail_source,
        missing_count = excluded.missing_count,
        import_mode = excluded.import_mode,
        total_asset_bytes = excluded.total_asset_bytes,
        dedup_saved_bytes = excluded.dedup_saved_bytes,
        created_at = excluded.created_at,
        updated_at = excluded.updated_at,
        meta_json = excluded.meta_json
      `,
      this.toParams(item),
    );
    this.schedulePersist();
  }

  deleteItem(itemId: string): void {
    const db = this.ensureDb();
    db.run('DELETE FROM items WHERE id = ?', [itemId]);
    this.schedulePersist();
  }

  queryItems(filters: QueryFilters = {}): LibraryItem[] {
    const db = this.ensureDb();
    const where: string[] = [];
    const params: (string | number)[] = [];

    if (filters.smartView === 'missing_assets') {
      where.push('missing_count > 0');
    } else if (filters.smartView === 'no_thumbnail') {
      where.push("thumbnail_source = 'none'");
    } else if (filters.smartView === 'pending_repath') {
      where.push("import_mode = 'standalone_basic'");
    }

    if (filters.assetType && filters.assetType !== 'all') {
      where.push('asset_type = ?');
      params.push(filters.assetType);
    }

    if (filters.folderId) {
      where.push('folder_id = ?');
      params.push(filters.folderId);
    }

    if (filters.renderer && filters.renderer !== 'all') {
      where.push('renderer = ?');
      params.push(filters.renderer);
    }

    if (filters.tag) {
      where.push('LOWER(tags_text) LIKE ?');
      params.push(`%|${filters.tag.toLowerCase()}|%`);
    }

    if (filters.search && filters.search.trim().length > 0) {
      const q = `%${filters.search.trim().toLowerCase()}%`;
      where.push(
        '(LOWER(title) LIKE ? OR LOWER(scene_filename) LIKE ? OR LOWER(tags_text) LIKE ? OR LOWER(notes) LIKE ? OR LOWER(renderer) LIKE ?)',
      );
      params.push(q, q, q, q, q);
    }

    let orderSql = 'ORDER BY created_at DESC';
    switch (filters.sortBy) {
      case 'updated_desc':
        orderSql = 'ORDER BY updated_at DESC';
        break;
      case 'title_asc':
        orderSql = 'ORDER BY LOWER(title) ASC';
        break;
      case 'size_desc':
        orderSql = 'ORDER BY (c4d_size_bytes + total_asset_bytes) DESC';
        break;
      default:
        orderSql = 'ORDER BY created_at DESC';
    }

    const sql = `SELECT meta_json FROM items ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ${orderSql}`;
    const stmt = db.prepare(sql);
    stmt.bind(params);
    const items: LibraryItem[] = [];
    while (stmt.step()) {
      const row = stmt.getAsObject() as { meta_json: string };
      try {
        items.push(JSON.parse(row.meta_json) as LibraryItem);
      } catch {
        // Skip corrupted row
      }
    }
    stmt.free();
    return items;
  }

  getSummary(): LibrarySummary {
    const items = this.queryItems({});
    const summary: LibrarySummary = {
      totalItems: items.length,
      missingAssetsCount: 0,
      noThumbnailCount: 0,
      pendingRepathCount: 0,
      byAssetType: {},
      byFolder: {},
      byTag: {},
      byRenderer: {},
    };

    for (const item of items) {
      if ((item.missingAssets?.length || 0) > 0) summary.missingAssetsCount++;
      if (item.thumbnailSource === 'none') summary.noThumbnailCount++;
      if (item.importMode === 'standalone_basic') summary.pendingRepathCount++;

      summary.byAssetType[item.assetType] = (summary.byAssetType[item.assetType] || 0) + 1;
      if (item.folderId) {
        summary.byFolder[item.folderId] = (summary.byFolder[item.folderId] || 0) + 1;
      }
      if (item.renderer) {
        summary.byRenderer[item.renderer] = (summary.byRenderer[item.renderer] || 0) + 1;
      }
      for (const tag of item.tags || []) {
        summary.byTag[tag] = (summary.byTag[tag] || 0) + 1;
      }
    }
    return summary;
  }

  close(): void {
    this.persistNow();
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }

  private toParams(item: LibraryItem): (string | number | null)[] {
    const tagsWrapped =
      item.tags && item.tags.length > 0 ? `|${item.tags.join('|')}|` : '';
    return [
      item.id,
      item.title,
      item.sceneFilename,
      item.c4dSizeBytes || 0,
      item.assetType || 'uncategorized',
      item.folderId ?? null,
      tagsWrapped,
      item.notes || '',
      item.renderer || 'Unknown',
      item.c4dVersion || '',
      item.thumbnailSource || 'none',
      item.missingAssets?.length || 0,
      item.importMode || 'standalone_basic',
      item.totalAssetBytes || 0,
      item.dedupSavedBytes || 0,
      item.createdAt || Date.now(),
      item.updatedAt || Date.now(),
      JSON.stringify(item),
    ];
  }
}
