# FileBrowser — Design Options Library

Permanent archive of all UI/UX design concepts, high-resolution visual mockups, and interactive prototypes explored for **FileBrowser** (Cinema 4D 2025 File Library).

---

## 1. Interactive Prototypes (Open Directly in Any Browser)

| Prototype | File | What You Can Test |
| :--- | :--- | :--- |
| **Atelier Shell — Eagle-Grounded Prototype** *(Recommended)* | [atelier_shell_prototype.html](./atelier_shell_prototype.html) | Grounded 3-pane desktop shell (Eagle.cool / Finder structure) with **Atelier Daylight & Darkroom** aesthetic: docked sidebar with `_pool` footer, docked top toolbar with breadcrumb/search/engine/sort/view/zoom, full-width Masonry or Uniform gallery with **docked bottom status bar** (zero floating docks!), docked right Inspector with **Palette Swatches**, real image drag-drop & `Ctrl+V` thumbnail replacement, `Space` Quick Look, `Ctrl+K`, and `Del` with Undo. |
| **Atelier Pro — Floating Islands Prototype** | [atelier_pro_prototype.html](./atelier_pro_prototype.html) | Floating slim icon rail + floating bottom dock + floating inspector canvas aesthetic (archived for reference). |
| **3-Concept Comparison Sandbox** | [concepts_comparison.html](./concepts_comparison.html) | Side-by-side interactive comparison of **01 · Obsidian Gallery**, **02 · Swiss Studio**, and **03 · Atelier Lightbox** with live category filtering, zoom slider, and Thumbnail Only toggle. |

---

## 2. High-Resolution Visual UI Mockups

| # | Concept | Preview File | Standout Visual Traits |
| :---: | :--- | :--- | :--- |
| **01** | **Atelier Daylight (Full 3-Pane)** | [01_atelier_daylight.jpg](./mockups/01_atelier_daylight.jpg) | Warm alabaster wall (`#f2f1ec`), inner gallery-mat card padding (`8px`), crisp `2px` obsidian selection ring, floating left sidebar & right Inspector cards. |
| **02** | **Atelier Darkroom (Neutral Dark)** | [02_atelier_darkroom.jpg](./mockups/02_atelier_darkroom.jpg) | Color-accurate warm neutral obsidian (`#111110` / `#1a1a18`, zero blue cast so Redshift lighting & HDRIs read accurately), ivory primary CTAs. |
| **03** | **Thumbnail-Only Museum Wall** | [03_atelier_thumbs_only.jpg](./mockups/03_atelier_thumbs_only.jpg) | Right Inspector hidden, zero text/borders/badges — pure frameless 4-column art wall with circular frosted hover actions. |
| **04** | **Atelier Pro (Masonry + Floating Dock)** | [04_atelier_pro_masonry.jpg](./mockups/04_atelier_pro_masonry.jpg) | Frameless top search pill (`Ctrl+K`), slim floating left icon rail, **mixed aspect-ratio masonry grid**, **floating bottom control dock**, emerald drag-drop thumbnail target state, and **dominant color swatches** in Inspector. |

---

## 3. Earlier Direction Summaries (Reference)

- **01 · Obsidian Gallery:** Ultra-quiet color-accurate neutral charcoal (`#0c0c0e` / `#121215`) + Maxon cobalt accent (`#3b82f6`), slim rail, floating bottom dock, on-demand slide-over inspector.
- **02 · Swiss Studio:** Hardware/instrument-grade warm graphite (`#151513` / `#1b1b18`) + signal vermilion (`#ff5c28`), `1px` architectural hairlines, tabular monospace contact-sheet metadata, top telemetry strip.
- **03 · Atelier Lightbox / Atelier Pro:** Warm alabaster daylight wall (`#f2f1ec`) paired with neutral darkroom obsidian (`#111110`), gallery-mat framing, tactile floating panels, masonry aspect ratios, and centered floating control dock.

---

## 4. Atelier Pro Core Color Tokens

| Token | Daylight (`light`) | Darkroom (`dark`) | Purpose |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#f2f1ec` | `#111110` | Main gallery canvas |
| `--bg-panel` | `rgba(255,255,255,0.88)` | `rgba(26,26,24,0.92)` | Floating left rail, drawer, inspector |
| `--bg-card` | `#ffffff` | `#1d1d1b` | Gallery mat card surface |
| `--bg-subtle` | `#eae8e1` | `#262623` | Active rail pills, tags, subtle buttons |
| `--border` | `#e4e1d8` | `#2b2b27` | Hairline structural borders |
| `--text-primary` | `#1a1917` | `#f2f1ed` | Titles & primary UI text |
| `--text-muted` | `#8b867c` | `#737169` | File sizes, metadata, hints |
| `--accent` | `#18181b` | `#f2f1ed` | Primary CTAs & active selection ring |
| `--drop-border` | `#10b981` | `#34d399` | Emerald drag-drop thumbnail highlight |
