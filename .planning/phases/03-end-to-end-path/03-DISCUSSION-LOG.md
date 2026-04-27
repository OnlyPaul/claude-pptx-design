# Phase 3: First End-to-End Path - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions captured in `03-CONTEXT.md` — this log preserves the discussion shape.

**Date:** 2026-04-27
**Phase:** 03-end-to-end-path
**Mode:** discuss (default, interactive)
**Areas selected for discussion:** Bootstrap installer mechanics, Visual chrome (SHELL-02/03), Gallery thumbnails + warm badge, Workspace shell + Phase-3 chat scope

---

## Area 1 — Bootstrap installer mechanics

### Q1.1: Install execution model
**Options presented:**
1. Truly one-click via package managers (Recommended) ✅ chosen
2. Hybrid — PM for cheap deps, link-out for heavy ones
3. Link-out + 'I installed it, recheck'
4. Link-out for runtimes, auto-install for `uv sync` + `playwright install`

**User chose:** Truly one-click via PMs. Locked as **D-51**.

### Q1.2: Install order presentation
**Options presented:**
1. All rows visible, downstream rows locked w/ tooltip (Recommended) ✅ chosen
2. Stepper — only current step visible
3. All rows visible, all Install buttons enabled — enforce at click time

**User chose:** All rows visible, downstream locked. Locked as **D-52**.

### Q1.3: Recheck cadence (BOOT-05)
**Options presented:**
1. Once on `app.whenReady()`, before first window paint (Recommended) ✅ chosen
2. On startup + every gallery navigation
3. On startup + periodic background poll

**User chose:** Once at `app.whenReady()` only. Locked as **D-53**.

### Q1.4: Help-text source (BOOT-08)
**Options presented:**
1. Hand-authored Markdown in `src/main/bootstrap/help/*.md` (Recommended) ✅ chosen
2. Generated from doctor.sh comments / install hints
3. Inline TS constants

**User chose:** Hand-authored Markdown. Locked as **D-54**.

---

## Area 2 — Visual chrome fidelity (SHELL-02/03)

### Q2.1: Window shell baseline
**Options presented:**
1. Edge-to-edge OS window + custom titlebar; aurora INSIDE (Recommended) ✅ chosen
2. Full prototype — frameless 'floating window' over aurora desktop
3. Edge-to-edge with native titlebar; aurora + glass interior only

**User chose:** Edge-to-edge OS window with custom titlebar. Locked as **D-55**.

### Q2.2: Aurora animation
**Options presented:**
1. Static gradient, exactly as design/app.html (Recommended) ✅ chosen
2. Slow drift (60s+ animation cycle)
3. Reactive parallax tracking cursor

**User chose:** Static gradient. Locked as **D-56**.

### Q2.3: Glass primitive scope
**Options presented:**
1. Chrome only — titlebar, gallery cards, sidebars; chat & viewer opaque (Recommended) ✅ chosen
2. Everywhere except deck iframe + chat scroller
3. Chrome only + strict opacity floor (≥0.85)

**User chose:** Chrome only. Locked as **D-57**.

### Q2.4: Window controls (SHELL-03)
**Options presented:**
1. OS-native traffic lights/controls; we draw nothing (Recommended) ✅ chosen
2. Custom React controls on Windows, native on macOS
3. Custom React controls on both platforms

**User chose:** OS-native window controls. Locked as **D-58**.

---

## Area 3 — Gallery thumbnails + warm badge

### Q3.1: Thumbnail source
**Options presented:**
1. screenshots/slide-01.png if present, else generated cover (Recommended) ✅ chosen
2. Render fresh thumbnail via Playwright on-demand + cache
3. Iframe snapshot via html2canvas-like in renderer

**User chose:** Existing screenshots/slide-01.png with SVG fallback. Locked as **D-59**.

### Q3.2: Card metadata scope
**Options presented:**
1. Title + thumbnail + last-edited only — strict ROADMAP scope (Recommended) ✅ chosen
2. + slide-count chip
3. + slide-count + has-speaker-notes + has-design-system

**User chose:** Strict ROADMAP scope. Locked as **D-60**.

### Q3.3: Warm badge mechanism (SESSION-04)
**Options presented:**
1. Subscribe to session-store via IPC; small green dot (Recommended) ✅ chosen
2. Same data; 'Warm' text label
3. Card edge glow when warm

**User chose:** Green dot via `session:status` push event. Locked as **D-61**.

### Q3.4: Empty state CTA placement (GALLERY-02)
**Options presented:**
1. Single 'Create new' CTA in titlebar; empty state pulls focus to it (Recommended) ✅ chosen
2. Always show 'Create new' tile as first card in grid
3. Titlebar button only — no special empty-state placement

**User chose:** Single titlebar CTA + empty-state focus pull. Locked as **D-62**.

---

## Area 4 — Workspace shell + Phase-3 chat scope

### Q4.1: Split layout mechanics (WORKSPACE-01)
**Options presented:**
1. Draggable splitter, default 38/62, persisted globally (Recommended) ✅ chosen
2. Draggable splitter, default 38/62, persisted PER deck
3. Fixed 40/60, no splitter

**User chose:** Draggable + global persistence. Locked as **D-63**.

### Q4.2: Phase-3 chat-pane scope
**Options presented:**
1. Composer + assistant text stream + tool-call presence indicator (Recommended) ✅ chosen
2. Composer + raw NDJSON-shaped log (Phase 2 stub style)
3. Composer + full-fidelity chat (CHAT-01..04 pulled forward)

**User chose:** Minimal chat — composer + plain text stream + tool-call indicator. Locked as **D-64**.

### Q4.3: Viewer error detection (VIEWER-04)
**Options presented:**
1. HEAD probe via main-process IPC + onload-timeout fallback (Recommended) ✅ chosen
2. Always mount; postMessage handshake from deck-stage
3. Always mount; rely on deck-stage error events / timeout only

**User chose:** HEAD probe + watchdog. Locked as **D-65**.

### Q4.4: Viewer state machine + cold-start indicator (VIEWER-03 + SESSION-03)
**Options presented:**
1. Empty until probe returns 200; then mount iframe (Recommended) ✅ chosen
2. Empty until first WS reload event arrives, then immediately mount
3. Always mount; iframe shows browser default 'page not found'

**User chose:** Empty state machine driven by probe; SESSION-03 cold-start layered on top. Locked as **D-66**.

---

## Decisions Claude added without explicit user prompt

These emerged as unavoidable consequences of the chosen options; documented for transparency.

- **D-67** — `userData/config.json` schema bumped to v2 with migration: adds `paths.playwrightChromium`, `paths.libreoffice`, and `ui.workspaceSplit` (default 0.38). Forced by D-51 (need to track new deps), D-63 (need to persist split ratio).
- **D-68** — New-deck slug generation = `YYYY-MM-DD-{kebab-of-first-3-significant-words}`; collision suffix `-2`, `-3`. Forced by NEW-01..02 — Phase 2's session keying (D-34) requires a slug, so somebody has to generate one at composer-submit time.
- **D-69** — Routing model = Zustand-driven view switcher (no React Router); `view: 'bootstrap' | 'gallery' | 'workspace'`. Forced by D-53 (cold-start branch) and D-62 (titlebar CTA needs to know current view to show "Create new" disabled in bootstrap).
- **D-70** — Phase 2 stub markers (`// PHASE-2-STUB:`) removed in wave-1 of Phase 3 execution. Forced by D-69 — the new App.tsx routing skeleton replaces the stub directly.

---

## Deferred Ideas (mentioned in discussion or surfaced from research)

- Slide-count / has-notes / has-design-system chips on gallery cards (Q3.2 option 2/3) → v2 polish
- Per-deck workspace-split persistence (Q4.1 option 2) → re-evaluate after user feedback
- Card-on-hover thumbnail fan (from `design/components/gallery.jsx`) → v2 polish
- Sort options, filter tabs, text search (from `.planning/research/FEATURES.md`) → v2
- CHAT-01..04 rich chat pane → Phase 4
- OPEN-01..02 / EXPORT-01..02 / TWEAKS-01..05 / KBD-01 → Phase 4
- Welcome dialog on first-ever launch → planner discretion
- Deep-link CLI args (`--open <slug>`) → v2
- Linux first-class support → v2

(Full list in `03-CONTEXT.md` `<deferred>`.)

---

## Discussion shape

- 4 areas selected (all 4 offered)
- 16 questions asked total (4 per area)
- 0 retries needed; 0 empty answers
- 0 scope-creep redirects (user's selections stayed within phase boundary)
- Default mode (no `--auto`, `--all`, `--chain`, `--text`, `--batch`, `--analyze`, `--power`)
- Decisions sequentially numbered D-51 through D-70 (continuing from Phase 2's D-50)
