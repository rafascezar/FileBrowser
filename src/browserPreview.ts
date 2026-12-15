import android from './assets/library/hardsurface-android.png';
import cairnStones from './assets/library/cairn-stones.png';
import capsuleField from './assets/library/capsule-field.jpg';
import capsuleSpiral from './assets/library/capsule-spiral.jpg';
import chainmail from './assets/library/chainmail-plate.jpg';
import desertOrb from './assets/library/desert-orb.png';
import emberCanyon from './assets/library/ember-canyon.jpg';
import f1Chassis from './assets/library/f1-chassis.jpg';
import flutedGlass from './assets/library/fluted-glass.png';
import foamPod from './assets/library/foam-pod.jpg';
import foldedSheets from './assets/library/folded-sheets.jpg';
import glassInfra from './assets/library/glass-infrastructure.jpg';
import goboShadow from './assets/library/gobo-shadow.jpg';
import liquidChrome from './assets/library/liquid-chrome.png';
import moonStairs from './assets/library/moon-stairs.png';
import mossUpholstery from './assets/library/moss-upholstery.png';
import redRoom from './assets/library/red-room.jpg';
import terminoFaucet from './assets/library/termino-faucet.jpg';
import { referenceImages } from './referenceImages';
import { DEFAULT_VIEW_OPTIONS, type AppSettings, type AssetType, type BridgeStatus, type LibraryItem, type LibrarySummary, type TaxonomyData } from './types';

const desktopOnly = { ok: false, error: 'Available in the FileBrowser desktop app.' };
const subscribe = () => () => {};

export function createBrowserPreview(): Window['fileBrowser'] {
  let settings: AppSettings = {
    libraryPath: 'Sample library',
    c4dPluginsPath: '',
    maxAssetSizeMB: 500,
    skipLargeCaches: false,
    cardSize: 230,
    theme: 'dark',
    viewOptions: { ...DEFAULT_VIEW_OPTIONS },
  };
  const taxonomy: TaxonomyData = { version: 1, folders: [], tagColors: {} };
  const bridgeStatus: BridgeStatus = {
    connected: false,
    c4dVersion: null,
    pid: null,
    lastSeenMs: null,
    pluginInstalled: false,
    pluginInstalledPath: '',
    bridgeRoot: '',
  };
  const pool = {
    totalFiles: 1184, totalBytes: 7_940_000_000, referencedFiles: 970, orphanFiles: 214, orphanBytes: 1_390_000_000, poolPath: 'Sample library/pool',
  };
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  type Sample = {
    title: string; assetType: AssetType; tags: string[]; thumbnail: string | null;
    renderer: string; mb: number; stats?: [objects: number, polygons: number, materials: number, lights: number];
    missing?: string[]; version?: string; folder?: string; notes?: string;
  };
  taxonomy.folders = [
    { id: 'f-references', name: 'Reference images', color: '#0e7490', parentId: null, createdAt: Date.now() },
    { id: 'f-hero', name: 'Hero lighting', color: '#f59e0b', parentId: null, createdAt: Date.now() },
    { id: 'f-product', name: 'Product kit', color: '#0ea5e9', parentId: null, createdAt: Date.now() },
    { id: 'f-motion', name: 'Abstract motion', color: '#8b5cf6', parentId: null, createdAt: Date.now() },
    { id: 'f-client', name: 'Client — Aize', color: '#10b981', parentId: null, createdAt: Date.now() },
  ];
  const samples: Sample[] = [
    { title: 'Desert orb', assetType: 'light_setup', tags: ['lighting', 'night', 'landscape'], thumbnail: desertOrb, renderer: 'Redshift', mb: 212.4, stats: [38, 2_400_000, 11, 2], folder: 'f-hero', notes: 'Emissive sphere key + moonlight fill. Sand uses displacement — heavy.' },
    { title: 'Capsule spiral', assetType: 'mograph', tags: ['motion', 'cloner', 'brand'], thumbnail: capsuleSpiral, renderer: 'Octane', mb: 8.6, stats: [42, 98_000, 3, 2], folder: 'f-motion' },
    { title: 'Termino faucet', assetType: 'model', tags: ['product', 'interiors'], thumbnail: terminoFaucet, renderer: 'Redshift', mb: 24.1, stats: [16, 310_000, 4, 1], folder: 'f-product' },
    { title: 'Folded sheets', assetType: 'mograph', tags: ['motion', 'abstract', 'cloth'], thumbnail: foldedSheets, renderer: 'Redshift', mb: 31.7, stats: [6, 520_000, 5, 3], folder: 'f-motion' },
    { title: 'Liquid chrome type', assetType: 'mograph', tags: ['type', 'chrome'], thumbnail: liquidChrome, renderer: 'Octane', mb: 14.2, stats: [9, 860_000, 2, 4] },
    { title: 'Moss upholstery', assetType: 'model', tags: ['material', 'furniture', 'fur'], thumbnail: mossUpholstery, renderer: 'Redshift', mb: 96.3, stats: [5, 1_200_000, 2, 2], folder: 'f-product' },
    { title: 'Cairn stones', assetType: 'model', tags: ['landscape', 'scatter'], thumbnail: cairnStones, renderer: 'Redshift', mb: 148.9, stats: [412, 3_800_000, 6, 2], missing: ['tex/basalt_disp_8k.exr', 'tex/sand_normal.png'] },
    { title: 'Foam pod', assetType: 'light_setup', tags: ['lighting', 'product', 'emissive'], thumbnail: foamPod, renderer: 'Arnold', mb: 6.4, stats: [4, 64_000, 3, 2], folder: 'f-hero' },
    { title: 'F1 chassis study', assetType: 'model', tags: ['vehicle', 'hard surface'], thumbnail: f1Chassis, renderer: 'Redshift', mb: 188.0, stats: [640, 4_100_000, 14, 3] },
    { title: 'Hardsurface android', assetType: 'model', tags: ['character', 'hard surface'], thumbnail: android, renderer: 'Redshift', mb: 254.6, stats: [1_204, 6_900_000, 22, 5] },
    { title: 'Chainmail plate', assetType: 'uncategorized', tags: ['print', 'type'], thumbnail: chainmail, renderer: 'Standard', mb: 3.2, version: '2024' },
    { title: 'Gobo shadow study', assetType: 'light_setup', tags: ['lighting', 'gobo'], thumbnail: goboShadow, renderer: 'Redshift', mb: 1.8, stats: [5, 8_200, 2, 2], folder: 'f-hero' },
    { title: 'Red room', assetType: 'light_setup', tags: ['lighting', 'mood'], thumbnail: redRoom, renderer: 'Octane', mb: 4.9, stats: [3, 32_000, 3, 1] },
    { title: 'Ember canyon', assetType: 'light_setup', tags: ['landscape', 'lighting'], thumbnail: emberCanyon, renderer: 'Redshift', mb: 76.5, stats: [12, 2_200_000, 4, 1], missing: ['vdb/heat_haze.vdb'] },
    { title: 'Moon stairs', assetType: 'model', tags: ['architecture', 'set dressing'], thumbnail: moonStairs, renderer: 'Redshift', mb: 9.8, stats: [11, 44_000, 3, 2], folder: 'f-product' },
    { title: 'Capsule field', assetType: 'mograph', tags: ['motion', 'cloner', 'brand'], thumbnail: capsuleField, renderer: 'Redshift', mb: 12.3, stats: [2_400, 960_000, 4, 2], folder: 'f-motion' },
    { title: 'Fluted glass', assetType: 'light_setup', tags: ['lighting', 'glass', 'abstract'], thumbnail: flutedGlass, renderer: 'Octane', mb: 2.7, stats: [7, 120_000, 2, 2] },
    { title: 'Glass infrastructure', assetType: 'model', tags: ['architecture', 'glass', 'client'], thumbnail: glassInfra, renderer: 'Redshift', mb: 132.1, stats: [890, 2_700_000, 8, 3], folder: 'f-client' },
    { title: 'Scratch scene v3', assetType: 'uncategorized', tags: ['wip'], thumbnail: null, renderer: 'Standard', mb: 0.4, version: '2024' },
  ];
  const thumbnailUrls = new Map(samples.flatMap(({ thumbnail }, index) => thumbnail ? [[String(index), thumbnail] as const] : []));
  const now = Date.now();
  let items: LibraryItem[] = samples.map(({ thumbnail, mb, stats, missing, version, folder, notes, ...sample }, index) => ({
    ...sample,
    tags: [...sample.tags],
    id: String(index),
    sceneFilename: sample.title.toLowerCase().replace(/[^a-z0-9]+/g, '_') + '.c4d',
    c4dSizeBytes: Math.round(mb * 1024 * 1024),
    folderId: folder ?? null,
    notes: notes ?? '',
    c4dVersion: version ?? '2025',
    stats: stats ? {
      renderer: sample.renderer, c4dVersion: version ?? '2025',
      objectCount: stats[0], polygonCount: stats[1], materialCount: stats[2], lightCount: stats[3],
      cameraCount: 1, mographCount: sample.assetType === 'mograph' ? 2 : 0,
      fps: 30, minFrame: 0, maxFrame: sample.assetType === 'mograph' ? 120 : 0, currentFrame: 0,
    } : null,
    thumbnailFile: thumbnail,
    thumbnailSource: thumbnail ? 'custom' : 'none',
    thumbnailUpdatedAt: 0,
    poolAssets: Array.from({ length: (stats?.[2] ?? 0) * 2 }, (_, n) => ({
      hash: `${index}${n}`.padStart(12, '0'),
      filename: `${sample.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${['albedo', 'rough', 'normal', 'disp'][n % 4]}_${n}.png`,
      poolRelPath: `${index}${n}/tex.png`,
      sizeBytes: (n + 1) * 1_400_000,
      reused: n % 3 === 0,
    })),
    missingAssets: missing ?? [],
    fallbackLocalAssets: [],
    totalAssetBytes: 0,
    dedupSavedBytes: 0,
    importMode: 'bridge_full',
    createdAt: now - index * 31_000_000,
    updatedAt: now - index * 17_000_000,
  }));

  items.push(...referenceImages.map(({ filename, title, bytes, url }, index): LibraryItem => {
    const id = `reference-${filename}`;
    thumbnailUrls.set(id, url);
    return {
      id, title, sceneFilename: filename, c4dSizeBytes: bytes, assetType: 'uncategorized',
      folderId: 'f-references', tags: [], notes: '', renderer: '', c4dVersion: '', stats: null,
      thumbnailFile: url, thumbnailSource: 'custom', thumbnailUpdatedAt: 0,
      poolAssets: [], missingAssets: [], fallbackLocalAssets: [], totalAssetBytes: 0,
      dedupSavedBytes: 0, importMode: 'standalone_basic',
      createdAt: now - (samples.length + index) * 31_000_000,
      updatedAt: now - (samples.length + index) * 31_000_000,
    };
  }));

  function getSummary(): LibrarySummary {
    const summary: LibrarySummary = {
      totalItems: items.length, missingAssetsCount: 0, noThumbnailCount: 0,
      pendingRepathCount: 0, byAssetType: {}, byFolder: {}, byTag: {}, byRenderer: {},
    };
    for (const item of items) {
      if (!item.thumbnailFile) summary.noThumbnailCount++;
      if (item.missingAssets.length) summary.missingAssetsCount++;
      summary.byAssetType[item.assetType] = (summary.byAssetType[item.assetType] ?? 0) + 1;
      if (item.renderer) summary.byRenderer[item.renderer] = (summary.byRenderer[item.renderer] ?? 0) + 1;
      if (item.folderId) summary.byFolder[item.folderId] = (summary.byFolder[item.folderId] ?? 0) + 1;
      for (const tag of item.tags) summary.byTag[tag] = (summary.byTag[tag] ?? 0) + 1;
    }
    return summary;
  }

  return {
    getPreviewThumbnailUrl: (id) => thumbnailUrls.get(id),
    getInitState: async () => ({ settings, taxonomy: { ...taxonomy }, summary: getSummary(), bridgeStatus, jobs: [] }),
    getSummary: async () => getSummary(),
    queryItems: async (filters) => {
      const search = filters.search?.trim().toLowerCase();
      const matches = items.filter((item) => (
        filters.smartView !== 'pending_repath' &&
        (filters.smartView !== 'missing_assets' || item.missingAssets.length > 0) &&
        (filters.smartView !== 'no_thumbnail' || !item.thumbnailFile) &&
        (!filters.assetType || filters.assetType === 'all' || filters.assetType === item.assetType) &&
        (!filters.folderId || filters.folderId === item.folderId) &&
        (!filters.tag || item.tags.includes(filters.tag)) &&
        (!filters.renderer || filters.renderer === 'all' || filters.renderer === item.renderer) &&
        (!search || [item.title, item.sceneFilename, item.notes, ...item.tags].some((value) => value.toLowerCase().includes(search)))
      ));
      switch (filters.sortBy) {
        case 'title_asc': return matches.sort((a, b) => a.title.localeCompare(b.title));
        case 'size_desc': return matches.sort((a, b) => b.c4dSizeBytes - a.c4dSizeBytes);
        case 'updated_desc': return matches.sort((a, b) => b.updatedAt - a.updatedAt);
        default: return matches.sort((a, b) => b.createdAt - a.createdAt);
      }
    },
    updateSettings: async (patch) => (settings = { ...settings, ...patch }),
    updateItem: async (id, patch) => {
      const item = items.find((entry) => entry.id === id);
      if (!item) return null;
      const updated = { ...item, ...patch, updatedAt: Date.now() };
      items = items.map((entry) => entry.id === id ? updated : entry);
      notify();
      return updated;
    },
    deleteItem: async (id) => {
      items = items.filter((item) => item.id !== id);
      notify();
      return { ok: true };
    },
    createFolder: async (name, color = '#18181b') => {
      const folder = { id: crypto.randomUUID(), name, color, parentId: null, createdAt: Date.now() };
      taxonomy.folders = [...taxonomy.folders, folder];
      return { folder, taxonomy: { ...taxonomy } };
    },
    renameFolder: async (id, name, color) => {
      taxonomy.folders = taxonomy.folders.map((folder) =>
        folder.id === id ? { ...folder, name, color: color ?? folder.color } : folder);
      return { ...taxonomy };
    },
    deleteFolder: async (id) => {
      taxonomy.folders = taxonomy.folders.filter((folder) => folder.id !== id);
      items = items.map((item) => item.folderId === id ? { ...item, folderId: null } : item);
      notify();
      return { ...taxonomy };
    },
    getBridgeStatus: async () => bridgeStatus,
    getPoolStats: async () => pool,
    cleanPool: async () => ({ removedFiles: 0, reclaimedBytes: 0, stats: pool }),
    rebuildIndex: async () => ({ itemCount: items.length }),
    copyToClipboard: async (value) => navigator.clipboard.writeText(value),
    onLibraryUpdated: (listener) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    onBridgeStatus: subscribe,
    onJobsUpdated: subscribe,
    getPathForFile: () => '',
    importFiles: async () => [],
    reprocessItem: async () => desktopOnly,
    setCustomThumbnailFile: async () => null,
    setCustomThumbnailBuffer: async () => null,
    pasteThumbnailFromClipboard: async () => null,
    openInC4d: async () => desktopOnly,
    exportStandalone: async () => desktopOnly,
    installC4dPlugin: async () => desktopOnly,
    revealInExplorer: async () => {},
    openLibraryFolder: async () => desktopOnly,
    openTexturePool: async () => desktopOnly,
    startDrag: () => {},
    pickDirectory: async () => null,
    pickC4dFiles: async () => [],
    pickImageFile: async () => null,
  };
}
