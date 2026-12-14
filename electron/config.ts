import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AppSettings } from './types';

export const DEFAULT_LIBRARY_PATH =
  'C:\\Users\\rafa\\Dropbox (Personal)\\02_Resources\\06_Reference\\06_FileBrowser';

export const DEFAULT_C4D_PLUGINS_PATH = path.join(
  process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'),
  'Maxon',
  'R2025_Prefs',
  'plugins',
);

export function getAppDataDir(): string {
  const base = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const dir = path.join(base, 'FileBrowser');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getSettingsPath(): string {
  return path.join(getAppDataDir(), 'settings.json');
}

export function getLocalDbPath(): string {
  return path.join(getAppDataDir(), 'index.db');
}

export function getBridgeRoot(): string {
  const dir = path.join(getAppDataDir(), 'bridge');
  for (const sub of ['requests', 'responses', 'inbox']) {
    fs.mkdirSync(path.join(dir, sub), { recursive: true });
  }
  return dir;
}

export const DEFAULT_VIEW_OPTIONS = {
  showTitle: true,
  showFileType: true,
  showFileSize: true,
  showStatusBadges: true,
  showHoverActions: true,
  showCardBorder: true,
};

export function getDefaultSettings(): AppSettings {
  return {
    libraryPath: DEFAULT_LIBRARY_PATH,
    c4dPluginsPath: DEFAULT_C4D_PLUGINS_PATH,
    maxAssetSizeMB: 500,
    skipLargeCaches: false,
    cardSize: 230,
    theme: 'light',
    viewOptions: { ...DEFAULT_VIEW_OPTIONS },
  };
}

export function loadSettings(): AppSettings {
  const defaults = getDefaultSettings();
  const settingsPath = getSettingsPath();
  if (!fs.existsSync(settingsPath)) {
    saveSettings(defaults);
    return defaults;
  }
  try {
    const raw = fs.readFileSync(settingsPath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...defaults,
      ...parsed,
      viewOptions: {
        ...DEFAULT_VIEW_OPTIONS,
        ...(parsed.viewOptions || {}),
      },
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: AppSettings): AppSettings {
  const settingsPath = getSettingsPath();
  const tmp = `${settingsPath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(settings, null, 2), 'utf-8');
  fs.renameSync(tmp, settingsPath);
  return settings;
}
