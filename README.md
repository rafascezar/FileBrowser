# FileBrowser — Cinema 4D 2025 Asset Library

An Eagle.cool-style desktop library built specifically for **Cinema 4D 2025 (Redshift & Standard/Physical)** with a **Dropbox-safe shared asset pool**.

## Features (v1)

- **Instant Auto Thumbnails + Custom Images:** Extracts Cinema 4D's embedded `.c4d` preview immediately on drop via Windows shell handlers (even when C4D is closed), or lets you drop any PNG/JPG/WebP onto a card (or press `Ctrl+V` from clipboard) to set a custom thumbnail.
- **Dropbox-Safe Shared Asset Pool (`_pool/`):** Deduplicates textures, HDRIs, and IES profiles by SHA-256 into `<library>/_pool/<sha256_12>/<filename>` and repaths both Standard shaders and Redshift Node Materials to relative paths (`../../_pool/...`).
- **Zero SQLite Dropbox Conflicts:** Source-of-truth metadata lives in per-item `meta.json` and `_library/taxonomy.json`; the local SQLite search index lives in `%APPDATA%\FileBrowser\index.db` and rebuilds cleanly from Dropbox anytime.
- **Cinema 4D 2025 Bridge Plugin:** Works seamlessly with custom studio launchers — runs inside your open C4D 2025 session with zero cold-start delay, never touches your active scene, and adds **Extensions → Send Active Scene to FileBrowser** inside Cinema 4D.
- **Drag-Out into Cinema 4D:** Drag any card directly from FileBrowser into an open Cinema 4D viewport, or use **Open in C4D** / **Export Standalone Copy**.

## Quick Start

```powershell
npm install
npm start
```

For live-reload development:

```powershell
npm run dev
```

## One-Time Cinema 4D 2025 Setup

1. Open **Settings** (gear icon in the top-right) and click **Install Plugin** to install `FileBrowserBridge.pyp` into your C4D 2025 plugins folder (`%APPDATA%\Maxon\R2025_Prefs\plugins\FileBrowserBridge\`). Restart Cinema 4D once to activate the live bridge.
2. In **Settings**, click **Copy `_pool` Path** and add it once to Cinema 4D under **Edit → Preferences → Files → File Assets** so dragging & merging pooled models into other C4D projects resolves textures automatically.
