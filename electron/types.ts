export type AssetType = 'model' | 'light_setup' | 'mograph' | 'uncategorized';

export type ThumbnailSource = 'c4d_preview' | 'custom' | 'none';

export type ImportMode = 'bridge_full' | 'standalone_basic' | 'importing';

export interface PoolAssetRef {
  hash: string;
  fullHash?: string;
  filename: string;
  poolRelPath: string; // e.g. "<hash12>/<filename>"
  sizeBytes: number;
  reused?: boolean;
}

export interface SceneStats {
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
}

export interface LibraryItem {
  id: string;
  title: string;
  sceneFilename: string;
  c4dSizeBytes: number;
  assetType: AssetType;
  folderId: string | null;
  tags: string[];
  notes: string;
  renderer: string;
  c4dVersion: string;
  stats: SceneStats | null;
  thumbnailFile: string | null; // relative filename inside items/<id>/ (e.g. "thumb.png")
  thumbnailSource: ThumbnailSource;
  thumbnailUpdatedAt: number;
  poolAssets: PoolAssetRef[];
  missingAssets: string[];
  fallbackLocalAssets: string[];
  totalAssetBytes: number;
  dedupSavedBytes: number;
  importMode: ImportMode;
  originalSourcePath?: string;
  createdAt: number;
  updatedAt: number;
}

export interface LibraryFolder {
  id: string;
  name: string;
  color: string;
  parentId: string | null;
  createdAt: number;
}

export interface TaxonomyData {
  version: number;
  folders: LibraryFolder[];
  tagColors: Record<string, string>;
}

export interface CardViewOptions {
  showTitle: boolean;
  showFileType: boolean;
  showFileSize: boolean;
  showStatusBadges: boolean;
  showHoverActions: boolean;
  showCardBorder: boolean;
}

export type ThemeMode = 'light' | 'dark';

export interface AppSettings {
  libraryPath: string;
  c4dPluginsPath: string;
  maxAssetSizeMB: number;
  skipLargeCaches: boolean;
  cardSize: number;
  theme: ThemeMode;
  viewOptions: CardViewOptions;
}

export interface BridgeStatus {
  connected: boolean;
  c4dVersion: string | null;
  pid: number | null;
  lastSeenMs: number | null;
  pluginInstalled: boolean;
  pluginInstalledPath: string;
  bridgeRoot: string;
}

export interface IngestJobStatus {
  jobId: string;
  itemId: string;
  title: string;
  sourcePath: string;
  status: 'queued' | 'processing' | 'done' | 'error';
  stage: string;
  mode: 'bridge' | 'standalone';
  error?: string;
}

export interface QueryFilters {
  search?: string;
  smartView?: 'all' | 'missing_assets' | 'no_thumbnail' | 'pending_repath';
  assetType?: AssetType | 'all';
  folderId?: string | null;
  tag?: string | null;
  renderer?: string | 'all';
  sortBy?: 'created_desc' | 'updated_desc' | 'title_asc' | 'size_desc';
}

export interface PoolStats {
  totalFiles: number;
  totalBytes: number;
  referencedFiles: number;
  orphanFiles: number;
  orphanBytes: number;
  poolPath: string;
}

export interface LibrarySummary {
  totalItems: number;
  missingAssetsCount: number;
  noThumbnailCount: number;
  pendingRepathCount: number;
  byAssetType: Record<string, number>;
  byFolder: Record<string, number>;
  byTag: Record<string, number>;
  byRenderer: Record<string, number>;
}
