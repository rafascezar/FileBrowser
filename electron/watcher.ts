import path from 'node:path';
import chokidar, { type FSWatcher } from 'chokidar';
import type { LibraryStore } from './libraryStore';
import type { SqliteIndex } from './sqliteIndex';

export class LibraryWatcher {
  private watcher: FSWatcher | null = null;
  private debounceTimer: NodeJS.Timeout | null = null;

  constructor(
    private store: LibraryStore,
    private index: SqliteIndex,
    private onExternalUpdate: () => void,
  ) {}

  start(): void {
    this.stop();
    const itemsDir = this.store.getItemsDir();
    const taxPath = this.store.getTaxonomyPath();

    this.watcher = chokidar.watch([itemsDir, taxPath], {
      ignoreInitial: true,
      depth: 2,
      awaitWriteFinish: { stabilityThreshold: 300, pollInterval: 100 },
    });

    const handleChange = (changedPath: string) => {
      const base = path.basename(changedPath).toLowerCase();
      if (base !== 'meta.json' && base !== 'taxonomy.json') return;

      if (base === 'meta.json') {
        const itemId = path.basename(path.dirname(changedPath));
        const meta = this.store.readItemMeta(itemId);
        if (meta) {
          this.index.upsertItem(meta);
        } else {
          this.index.deleteItem(itemId);
        }
      }

      if (this.debounceTimer) clearTimeout(this.debounceTimer);
      this.debounceTimer = setTimeout(() => {
        this.onExternalUpdate();
      }, 250);
    };

    this.watcher.on('add', handleChange);
    this.watcher.on('change', handleChange);
    this.watcher.on('unlink', (removedPath) => {
      if (path.basename(removedPath).toLowerCase() === 'meta.json') {
        const itemId = path.basename(path.dirname(removedPath));
        this.index.deleteItem(itemId);
        if (this.debounceTimer) clearTimeout(this.debounceTimer);
        this.debounceTimer = setTimeout(() => this.onExternalUpdate(), 250);
      }
    });
  }

  stop(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.watcher) {
      void this.watcher.close();
      this.watcher = null;
    }
  }
}
