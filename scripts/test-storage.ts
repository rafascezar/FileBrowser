import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { LibraryStore } from '../electron/libraryStore';
import { SqliteIndex } from '../electron/sqliteIndex';
import type { LibraryItem } from '../electron/types';

async function main() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-test-'));
  const libDir = path.join(tmpRoot, 'library');
  const dbPath = path.join(tmpRoot, 'local', 'index.db');
  const sampleSrcDir = path.join(tmpRoot, 'src');
  fs.mkdirSync(sampleSrcDir, { recursive: true });

  try {
    // 1. Bootstrap Dropbox-safe library layout
    const store = new LibraryStore(libDir);
    assert.ok(fs.existsSync(path.join(libDir, '_pool')));
    assert.ok(fs.existsSync(path.join(libDir, 'items')));
    assert.ok(fs.existsSync(path.join(libDir, '_library', 'taxonomy.json')));

    // 2. Test SHA-256 shared pool deduplication
    const sharedHdri = path.join(sampleSrcDir, 'studio_softbox.hdr');
    const uniqueTex = path.join(sampleSrcDir, 'wood_roughness.png');
    fs.writeFileSync(sharedHdri, Buffer.from('FAKE_HDRI_BINARY_DATA_1234567890'));
    fs.writeFileSync(uniqueTex, Buffer.from('FAKE_PNG_BINARY_DATA_ABCDEFGHIJ'));

    const ref1 = store.addFileToPool(sharedHdri);
    const ref2 = store.addFileToPool(sharedHdri); // identical content
    const ref3 = store.addFileToPool(uniqueTex);

    assert.equal(ref1.reused, false, 'First add should store new file');
    assert.equal(ref2.reused, true, 'Second add of identical file should reuse pool file');
    assert.equal(ref1.hash, ref2.hash, 'Identical files must share hash bucket');
    assert.equal(ref3.reused, false);

    // 3. Create folders & items
    const folder = store.createFolder('Client Lighting', '#f59e0b');
    const now = Date.now();

    const itemA: LibraryItem = {
      id: 'item-a',
      title: 'Softbox Studio Rig',
      sceneFilename: 'Softbox_Studio.c4d',
      c4dSizeBytes: 2048,
      assetType: 'light_setup',
      folderId: folder.id,
      tags: ['studio', 'redshift', 'hdri'],
      notes: 'Great for product hero shots',
      renderer: 'Redshift',
      c4dVersion: '2025.3.3',
      stats: null,
      thumbnailFile: null,
      thumbnailSource: 'none',
      thumbnailUpdatedAt: now,
      poolAssets: [ref1],
      missingAssets: [],
      fallbackLocalAssets: [],
      totalAssetBytes: ref1.sizeBytes,
      dedupSavedBytes: 0,
      importMode: 'bridge_full',
      createdAt: now - 1000,
      updatedAt: now - 1000,
    };

    const itemB: LibraryItem = {
      id: 'item-b',
      title: 'Wooden Chair Kitbash',
      sceneFilename: 'Chair.c4d',
      c4dSizeBytes: 4096,
      assetType: 'model',
      folderId: null,
      tags: ['furniture', 'wood'],
      notes: 'Uses shared studio HDRI + wood map',
      renderer: 'Standard',
      c4dVersion: '2025.3.3',
      stats: null,
      thumbnailFile: null,
      thumbnailSource: 'none',
      thumbnailUpdatedAt: now,
      poolAssets: [ref2, ref3],
      missingAssets: ['missing_bump.jpg'],
      fallbackLocalAssets: [],
      totalAssetBytes: ref2.sizeBytes + ref3.sizeBytes,
      dedupSavedBytes: ref2.sizeBytes,
      importMode: 'bridge_full',
      createdAt: now,
      updatedAt: now,
    };

    store.writeItemMeta(itemA);
    store.writeItemMeta(itemB);
    fs.writeFileSync(store.getItemC4dPath(itemA), 'DUMMY_C4D_A');
    fs.writeFileSync(store.getItemC4dPath(itemB), 'DUMMY_C4D_B');

    // 4. Test local SQLite index (sql.js) rebuild, query, summary, persist + reload
    const index = new SqliteIndex(dbPath);
    await index.init();
    index.rebuildFromItems(store.readAllItems());

    assert.equal(index.queryItems({}).length, 2);
    assert.equal(index.queryItems({ renderer: 'Redshift' }).length, 1);
    assert.equal(index.queryItems({ assetType: 'light_setup' }).length, 1);
    assert.equal(index.queryItems({ tag: 'studio' }).length, 1);
    assert.equal(index.queryItems({ search: 'product hero' }).length, 1);
    assert.equal(index.queryItems({ smartView: 'missing_assets' }).length, 1);
    assert.equal(index.queryItems({ folderId: folder.id }).length, 1);

    const summary = index.getSummary();
    assert.equal(summary.totalItems, 2);
    assert.equal(summary.missingAssetsCount, 1);
    assert.equal(summary.byRenderer['Redshift'], 1);
    assert.equal(summary.byTag['wood'], 1);

    index.close();
    assert.ok(fs.existsSync(dbPath), 'SQLite index should persist to local disk');

    // Reload persisted SQLite DB
    const index2 = new SqliteIndex(dbPath);
    await index2.init();
    assert.equal(index2.queryItems({}).length, 2);
    index2.close();

    // 5. Test standalone offline export
    const exportDir = path.join(tmpRoot, 'exported_chair');
    const exp = store.exportStandaloneOffline(itemB, exportDir);
    assert.equal(exp.copiedAssets, 2);
    assert.ok(fs.existsSync(path.join(exportDir, 'Chair.c4d')));
    assert.ok(fs.existsSync(path.join(exportDir, 'tex', 'studio_softbox.hdr')));
    assert.ok(fs.existsSync(path.join(exportDir, 'tex', 'wood_roughness.png')));

    // 6. Test orphan pool garbage collection
    const statsBefore = store.getPoolStats();
    assert.equal(statsBefore.totalFiles, 2);
    assert.equal(statsBefore.orphanFiles, 0);

    // Delete itemB -> wood_roughness.png becomes orphan, studio_softbox.hdr stays referenced by itemA!
    store.deleteItem(itemB.id);
    const statsAfterDelete = store.getPoolStats();
    assert.equal(statsAfterDelete.orphanFiles, 1);
    assert.equal(statsAfterDelete.referencedFiles, 1);

    const gc = store.cleanUnusedPoolFiles();
    assert.equal(gc.removedFiles, 1);
    assert.equal(store.getPoolStats().totalFiles, 1);
    assert.ok(
      fs.existsSync(path.join(store.getPoolDir(), ref1.poolRelPath)),
      'Shared HDRI still referenced by itemA must remain in _pool/',
    );

    console.log('ALL STORAGE, POOL DEDUP, GC, EXPORT & SQLITE TESTS PASSED!');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

void main().catch((err) => {
  console.error(err);
  process.exit(1);
});
