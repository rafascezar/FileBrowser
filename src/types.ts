import type { FileBrowserApi } from '../electron/preload';

export type {
  AppSettings,
  AssetType,
  BridgeStatus,
  CardViewOptions,
  IngestJobStatus,
  LibraryFolder,
  LibraryItem,
  LibrarySummary,
  PoolAssetRef,
  PoolStats,
  QueryFilters,
  SceneStats,
  TaxonomyData,
  ThemeMode,
  ThumbnailSource,
  ImportMode,
} from '../electron/types';

export const DEFAULT_VIEW_OPTIONS = {
  showTitle: true,
  showFileType: true,
  showFileSize: true,
  showStatusBadges: true,
  showHoverActions: true,
  showCardBorder: true,
};

declare global {
  interface Window {
    fileBrowser: FileBrowserApi & { getPreviewThumbnailUrl?: (itemId: string) => string | undefined };
  }
}

export const ASSET_TYPE_META: Record<
  string,
  { label: string; shortLabel: string; dotColor: string }
> = {
  model: {
    label: 'Models / Kitbash',
    shortLabel: 'Model',
    dotColor: '#0284c7',
  },
  light_setup: {
    label: 'Light Setups',
    shortLabel: 'Light Setup',
    dotColor: '#d97706',
  },
  mograph: {
    label: 'MoGraph Setups',
    shortLabel: 'MoGraph',
    dotColor: '#c026d3',
  },
  uncategorized: {
    label: 'Uncategorized',
    shortLabel: 'Uncategorized',
    dotColor: '#78716c',
  },
};

export const FOLDER_COLORS = [
  '#18181b',
  '#0284c7',
  '#059669',
  '#d97706',
  '#db2777',
  '#7c3aed',
  '#dc2626',
  '#0d9488',
];
