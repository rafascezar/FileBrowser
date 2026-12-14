import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  FolderOpen,
  Link2,
  Link2Off,
  Moon,
  RefreshCw,
  Sun,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type { AppSettings, BridgeStatus, PoolStats, ThemeMode } from '../types';
import { formatBytes } from '../utils/format';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  bridgeStatus: BridgeStatus;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onRefreshAll: () => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  bridgeStatus,
  onClose,
  onUpdateSettings,
  onRefreshAll,
}) => {
  const [poolStats, setPoolStats] = useState<PoolStats | null>(null);
  const [copiedPool, setCopiedPool] = useState(false);
  const [pluginMessage, setPluginMessage] = useState<string | null>(null);
  const [cleaningPool, setCleaningPool] = useState(false);
  const [rebuilding, setRebuilding] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPluginMessage(null);
    void window.fileBrowser.getPoolStats().then(setPoolStats);
  }, [open, settings.libraryPath]);

  if (!open) return null;

  const poolPath = poolStats?.poolPath || `${settings.libraryPath}\\${'_pool'}`;

  const handlePickLibraryPath = async () => {
    const dir = await window.fileBrowser.pickDirectory(settings.libraryPath);
    if (dir) {
      await onUpdateSettings({ libraryPath: dir });
      setPoolStats(await window.fileBrowser.getPoolStats());
    }
  };

  const handlePickPluginsPath = async () => {
    const dir = await window.fileBrowser.pickDirectory(settings.c4dPluginsPath);
    if (dir) {
      await onUpdateSettings({ c4dPluginsPath: dir });
    }
  };

  const handleInstallPlugin = async () => {
    const res = await window.fileBrowser.installC4dPlugin();
    if (res.ok) {
      setPluginMessage(
        `Installed to ${res.targetPath}. Restart Cinema 4D 2025 once so the Bridge loads automatically.`,
      );
    } else {
      setPluginMessage(`Install error: ${res.error}`);
    }
  };

  const handleCopyPoolPath = async () => {
    await window.fileBrowser.copyToClipboard(poolPath);
    setCopiedPool(true);
    setTimeout(() => setCopiedPool(false), 2000);
  };

  const handleCleanPool = async () => {
    setCleaningPool(true);
    try {
      const res = await window.fileBrowser.cleanPool();
      setPoolStats(res.stats);
      setPluginMessage(
        `Cleaned ${res.removedFiles} unused pool file(s), reclaiming ${formatBytes(res.reclaimedBytes)}.`,
      );
    } finally {
      setCleaningPool(false);
    }
  };

  const handleRebuildIndex = async () => {
    setRebuilding(true);
    try {
      const res = await window.fileBrowser.rebuildIndex();
      await onRefreshAll();
      setPluginMessage(`Rebuilt local SQLite cache from Dropbox (${res.itemCount} files).`);
    } finally {
      setRebuilding(false);
    }
  };

  const setTheme = (theme: ThemeMode) => {
    void onUpdateSettings({ theme });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="atelier-popover w-full max-w-2xl rounded-3xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-5 py-4 flex items-center justify-between"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Settings &amp; Cinema 4D 2025 Integration
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full transition-colors"
            style={{ color: 'var(--text-muted)' }}
            onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-subtle)')}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 text-xs">
          {/* 0. Appearance Theme Picker */}
          <section className="flex items-center justify-between gap-4">
            <div>
              <div
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--text-secondary)' }}
              >
                Appearance
              </div>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Switch between Atelier Daylight (warm gallery wall) and Atelier Darkroom (neutral obsidian).
              </p>
            </div>
            <div
              className="flex items-center p-1 rounded-full border shrink-0"
              style={{ background: 'var(--bg-pill-track)', borderColor: 'var(--border)' }}
            >
              <button
                onClick={() => setTheme('light')}
                className="px-3 py-1 rounded-full text-xs font-medium flex items-center gap-1.5 transition-all"
                style={
                  settings.theme === 'light'
                    ? {
                        background: 'var(--bg-pill-active)',
                        color: 'var(--text-primary)',
                        boxShadow: 'var(--shadow-pill)',
                      }
                    : { color: 'var(--text-secondary)' }
                }
              >
                <Sun className="w-3.5 h-3.5" />
                Daylight
              </button>
              <button
                onClick={() => setTheme('dark')}
                className="px-3 py-1 rounded-full text-xs font-medium flex items-center gap-1.5 transition-all"
                style={
                  settings.theme === 'dark'
                    ? {
                        background: 'var(--bg-pill-active)',
                        color: 'var(--text-primary)',
                        boxShadow: 'var(--shadow-pill)',
                      }
                    : { color: 'var(--text-secondary)' }
                }
              >
                <Moon className="w-3.5 h-3.5" />
                Darkroom
              </button>
            </div>
          </section>

          {/* 1. Dropbox Library Folder */}
          <section className="space-y-2">
            <div
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-secondary)' }}
            >
              Dropbox Library Root
            </div>
            <div className="flex gap-2">
              <input
                readOnly
                value={settings.libraryPath}
                className="atelier-input flex-1 h-9 px-3 rounded-xl font-mono text-[11px]"
              />
              <button
                onClick={() => void handlePickLibraryPath()}
                className="atelier-btn-subtle h-9 px-3 rounded-xl flex items-center gap-1.5"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Change
              </button>
            </div>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Per-file <code style={{ color: 'var(--text-secondary)' }}>meta.json</code> and
              deduplicated <code style={{ color: 'var(--text-secondary)' }}>_pool/</code> live here.
              The fast SQLite search cache lives locally in{' '}
              <code style={{ color: 'var(--text-secondary)' }}>%APPDATA%\FileBrowser\index.db</code>{' '}
              so Dropbox never creates database conflicts.
            </p>
          </section>

          {/* 2. One-Time C4D Merge Path Helper */}
          <section
            className="p-3.5 rounded-2xl border space-y-2"
            style={{ background: 'var(--bg-input)', borderColor: 'var(--border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                One-Time Setup for Drag-Merge into Cinema 4D
              </div>
              <button
                onClick={() => void handleCopyPoolPath()}
                className="atelier-btn-primary px-3 py-1 rounded-full text-[11px] font-medium flex items-center gap-1.5"
              >
                {copiedPool ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedPool ? 'Copied _pool Path!' : 'Copy _pool Path'}
              </button>
            </div>
            <div
              className="font-mono text-[11px] px-2.5 py-1.5 rounded-xl border break-all"
              style={{
                background: 'var(--bg-card)',
                borderColor: 'var(--border)',
                color: 'var(--text-secondary)',
              }}
            >
              {poolPath}
            </div>
            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Opening any library file directly resolves textures automatically. To also resolve
              pooled textures when you <strong>drag &amp; merge</strong> a model into another open
              C4D project, paste the path above once into Cinema 4D:{' '}
              <span style={{ color: 'var(--text-primary)' }}>
                Edit → Preferences → Files → File Assets
              </span>
              .
            </p>
          </section>

          {/* 3. Cinema 4D 2025 Bridge Plugin */}
          <section
            className="p-3.5 rounded-2xl border space-y-3"
            style={{ background: 'var(--bg-input)', borderColor: 'var(--border)' }}
          >
            <div className="flex items-center gap-2">
              {bridgeStatus.connected ? (
                <Link2 className="w-4 h-4 text-emerald-500" />
              ) : (
                <Link2Off className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
              )}
              <div>
                <div className="font-semibold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <span>Cinema 4D 2025 Bridge Plugin</span>
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-medium border"
                    style={
                      bridgeStatus.connected
                        ? {
                            background: 'var(--status-live-bg)',
                            color: 'var(--status-live-text)',
                            borderColor: 'var(--status-live-border)',
                          }
                        : {
                            background: 'var(--bg-subtle)',
                            color: 'var(--text-muted)',
                            borderColor: 'var(--border)',
                          }
                    }
                  >
                    {bridgeStatus.connected
                      ? `Connected (C4D ${bridgeStatus.c4dVersion || '2025'})`
                      : 'Not Connected'}
                  </span>
                </div>
                <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  Runs inside your custom-launched C4D 2025 for native SaveProject, Redshift &amp;
                  Standard repathing, and &ldquo;Send Active Scene to FileBrowser&rdquo;.
                </div>
              </div>
            </div>

            <div className="flex gap-2">
              <input
                readOnly
                value={settings.c4dPluginsPath}
                className="atelier-input flex-1 h-8 px-2.5 rounded-xl font-mono text-[11px]"
              />
              <button
                onClick={() => void handlePickPluginsPath()}
                className="atelier-btn-subtle h-8 px-2.5 rounded-xl"
              >
                Browse
              </button>
              <button
                onClick={() => void handleInstallPlugin()}
                className="atelier-btn-primary h-8 px-3 rounded-xl font-medium flex items-center gap-1.5"
              >
                <Wrench className="w-3.5 h-3.5" />
                {bridgeStatus.pluginInstalled ? 'Update Plugin' : 'Install Plugin'}
              </button>
            </div>
          </section>

          {/* 4. Shared File Pool Maintenance & Safeguards */}
          <section
            className="p-3.5 rounded-2xl border space-y-3"
            style={{ background: 'var(--bg-input)', borderColor: 'var(--border)' }}
          >
            <div className="flex items-center justify-between">
              <div
                className="flex items-center gap-1.5 font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                <Database className="w-4 h-4" />
                <span>Shared File Pool &amp; Cache Safeguards</span>
              </div>
              <button
                onClick={() => void handleRebuildIndex()}
                disabled={rebuilding}
                className="atelier-btn-subtle px-2.5 py-1 rounded-full text-[11px] flex items-center gap-1"
              >
                <RefreshCw className={`w-3 h-3 ${rebuilding ? 'animate-spin' : ''}`} />
                Rebuild SQLite Cache
              </button>
            </div>

            {poolStats && (
              <div className="grid grid-cols-3 gap-2.5">
                <div
                  className="p-2.5 rounded-xl border"
                  style={{ background: 'var(--bg-card)', borderColor: 'var(--border)' }}
                >
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    Pooled Files
                  </div>
                  <div className="text-sm font-semibold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                    {poolStats.totalFiles}
                  </div>
                </div>
                <div
                  className="p-2.5 rounded-xl border"
                  style={{ background: 'var(--bg-card)', borderColor: 'var(--border)' }}
                >
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    Total Pool Size
                  </div>
                  <div className="text-sm font-semibold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                    {formatBytes(poolStats.totalBytes)}
                  </div>
                </div>
                <div
                  className="p-2.5 rounded-xl border"
                  style={{ background: 'var(--bg-card)', borderColor: 'var(--border)' }}
                >
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    Unused Orphans
                  </div>
                  <div
                    className="text-sm font-semibold mt-0.5"
                    style={{
                      color:
                        poolStats.orphanFiles > 0 ? 'var(--status-warn-text)' : 'var(--text-primary)',
                    }}
                  >
                    {poolStats.orphanFiles} ({formatBytes(poolStats.orphanBytes)})
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-4 pt-1">
              <label
                className="flex items-center gap-2 cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
                <input
                  type="checkbox"
                  checked={settings.skipLargeCaches}
                  onChange={(e) => void onUpdateSettings({ skipLargeCaches: e.target.checked })}
                  className="rounded"
                  style={{ accentColor: 'var(--accent)' }}
                />
                <span>
                  Skip pooling giant caches (<code>.vdb</code>, <code>.abc</code>) larger than
                </span>
                <input
                  type="number"
                  min={50}
                  max={10000}
                  step={50}
                  value={settings.maxAssetSizeMB}
                  onChange={(e) =>
                    void onUpdateSettings({ maxAssetSizeMB: Math.max(50, Number(e.target.value)) })
                  }
                  className="atelier-input w-16 h-6 px-1.5 rounded-lg text-center"
                />
                <span>MB</span>
              </label>

              <button
                onClick={() => void handleCleanPool()}
                disabled={cleaningPool || !poolStats || poolStats.orphanFiles === 0}
                className="atelier-btn-subtle px-3 py-1.5 rounded-xl disabled:opacity-40 text-[11px] font-medium flex items-center gap-1.5 shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clean Unused Pool
              </button>
            </div>
          </section>

          {pluginMessage && (
            <div
              className="p-3 rounded-xl border text-xs"
              style={{
                background: 'var(--status-live-bg)',
                borderColor: 'var(--status-live-border)',
                color: 'var(--status-live-text)',
              }}
            >
              {pluginMessage}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
