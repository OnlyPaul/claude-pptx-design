# Phase 3: First End-to-End Path - Context

**Gathered:** 2026-04-27
**Status:** Ready for planning

<domain>
## Phase Boundary

The shortest user-reachable round-trip from cold-launch to a deck rendering in the viewer. Concretely: replace Phase 2's stub renderer with the production shell — visual chrome (frameless-OS-window + custom titlebar + aurora desktop + glass primitives + accent `#6e8aff`), a blocking dependency-bootstrap flow, a gallery home screen reading from `output/<slug>/`, a "Create new" composer that submits `/deck <prompt>` as the first ACP message, and a workspace shell with a chat pane (intentionally minimal in this phase) and a viewer pane that embeds the localhost-served deck with empty/loading/error states.

The chat pane in Phase 3 is the **load-bearing minimum** to validate the round-trip — composer + assistant text stream + tool-call presence indicator, no markdown / copy buttons / stop button. Phase 4 owns CHAT-01..04 polish (markdown, code blocks, tool-call cards, stop/interrupt, copy-on-hover, auto-scroll-pause) and adds OPEN/EXPORT/TWEAKS/KBD on top of this foundation.

Out of scope for Phase 3:
- Streaming chat polish (CHAT-01..04) — Phase 4
- Iteration loop polish (ITERATE-01) — implicit via Phase 3 round-trip + Phase 4 chat
- Tweaks postMessage routing (TWEAKS-01..05) — Phase 4
- Open-existing flow (OPEN-01..02) — Phase 4 (Phase 3's gallery just renders cards; clicking a card opens the workspace, but the persistent transcript + handoff is Phase 4)
- Export button + Reveal-in-Finder (EXPORT-01..02) — Phase 4
- Keyboard shortcuts (KBD-01) — Phase 4
- EDITMODE rewrite, transcript persistence, message edit/retry — Phase 4 / v2
- Phase 4's deferred fixes from Phase 2 UAT (DEF-01 crash-loop double-classification, DEF-02 release-while-tool-pending log clarity)

</domain>

<decisions>
## Implementation Decisions

### Bootstrap installer mechanics (BOOT-01..05, BOOT-08)

- **D-51:** **Truly one-click via package managers.** Detect brew (mac), winget/scoop (win) at probe time. For each missing required dep, the Install button shells out to the appropriate PM (`brew install uv`, `winget install --id astral-sh.uv -e`, `scoop install uv`, etc.) via `child_process.spawn`, parses stdout/stderr line-by-line into a live log pane below the row, and shows a parsed progress hint where available (download %, current step). Fallback when no PM is detected: show the official install-page URL + a copy-button for the manual command + an "I installed it, recheck" button. Privilege escalation is NOT requested — installs that need sudo (rare for the targeted deps; uv installs to `~/.local/bin`, pnpm via `corepack`, Playwright Chromium into the `.venv`) are surfaced with a copy-able command instead. Children must be registered with `registerChildProcess` (Phase 1 child-processes registry) so kill-on-quit works.
- **D-52:** **Checklist UX = all rows visible, downstream rows locked.** Every required + optional dep is rendered from the start; rows whose prereqs aren't green are dimmed with a tooltip on the disabled Install button (e.g. "Install node first"). Required vs optional is visually distinct (required = solid bullet, optional = ringed bullet, opaque amber for "missing optional" vs solid red for "missing required"). The order is BOOT-03 verbatim: node/npm → pnpm install → python3 → uv → uv sync → playwright chromium → [optional] LibreOffice.
- **D-53:** **Recheck cadence = once at `app.whenReady()` only.** Silent re-probe at startup using the existing `src/main/paths.ts` resolver (extended with the new Phase-3 dep keys — see D-67). Routing logic:
  - All required green → open gallery directly
  - Any required missing/regressed → route to bootstrap with the failing rows pre-flagged (`status: 'regressed'` or `'missing'`)
  - Only optional regressed → open gallery + non-blocking amber banner ("LibreOffice is missing — PPTX export still works via Playwright")
  No background polling; no recheck on gallery navigation.
- **D-54:** **"What is this?" help copy = hand-authored Markdown.** One file per dep at `src/main/bootstrap/help/<dep>.md` (`uv.md`, `pnpm.md`, `python3.md`, `node.md`, `playwright-chromium.md`, `libreoffice.md`). ~60–100 words each: what it is, why we need it, what breaks if missing. Renderer requests via new IPC `bootstrap:get-help(dep) → string`; renders inline as a collapsible section under the row using a small Markdown renderer (planner picks: `marked` or `markdown-it`; render result is sanitized — no embedded HTML).

### Visual chrome (SHELL-02, SHELL-03)

- **D-55:** **Edge-to-edge OS window + custom titlebar.** BrowserWindow uses `titleBarStyle: 'hiddenInset'` on macOS (with `trafficLightPosition: { x: 14, y: 14 }`) and `titleBarOverlay: { color: '#0a0d18', symbolColor: '#f5f6f9', height: 44 }` on Windows. Window is NOT transparent and NOT frameless-floating — native window snap/resize/maximize behavior is preserved. The aurora desktop + glass primitives render as the **interior** background of the app, not as the OS desktop wallpaper they pretend to be in `design/app.html`.
- **D-56:** **Aurora is static.** Copy the gradient stack from `design/app.html` `:root` and `.desktop` selectors verbatim (radial-gradient blooms over linear-gradient base + SVG-noise film-grain layer). No keyframe animations, no JS, no parallax. Lifted from prototype CSS into `src/renderer/theme.css` (extending Phase 1's CSS-variables-first approach) and the root `<App>` background.
- **D-57:** **Glass on chrome surfaces only.** Glass (`backdrop-filter: blur()` + the prototype's `--glass`/`--glass-strong`/`--glass-deep` tokens + `--glass-shadow`) is allowed on: titlebar bar, gallery deck cards, and any optional left-rail / sidebar surfaces. Glass is **forbidden** on: chat pane (reading surface), viewer pane (reading surface), bootstrap dialog (must read on first impression), any modal/toast. Those use opaque `--paper` (#f5f6f9). Rationale: text contrast over translucent surfaces is fragile when aurora blooms shift behind them; reading surfaces must guarantee contrast.
- **D-58:** **OS-native window controls; we draw zero of them.** Mac traffic lights drawn by macOS (positioned via `trafficLightPosition`). Windows close/min/max drawn by Windows via `titleBarOverlay` (color/symbolColor matched to chrome). Cross-platform consistency emerges from the OS doing the right thing; we own only the React content INSIDE the titlebar drag region (back-to-gallery button, "Create new" button, current deck title). Linux fallback: `frame: false` + custom React controls (degraded; not a v1 platform).

### Gallery thumbnails + warm badge (GALLERY-01..02, SESSION-04)

- **D-59:** **Thumbnail source = `output/<slug>/screenshots/slide-01.png` if present.** This is already produced by the verifier subagent (`scripts/verify.py` → Playwright) for every existing deck and is at the right size (1920×1080). Served via the Phase 2 localhost server at `http://127.0.0.1:PORT/<slug>/screenshots/slide-01.png` — no new server route needed. **Fallback** (when `screenshots/` missing or empty, e.g. mid-generation deck): a generated SVG cover with the deck slug rendered in the display font over a static aurora gradient. The generator lives in the renderer (`src/renderer/components/gallery/CoverFallback.tsx`); no main-process work, no Playwright spawn.
- **D-60:** **Card content = title + thumbnail + relative timestamp.** Title is humanized from slug (`2026-04-25-fall-bake` → "Fall Bake", first segment matching `\d{4}-\d{2}-\d{2}` stripped if present). Thumbnail per D-59. Timestamp = `mtime` of `output/<slug>/presentation.html`, formatted as relative ("2 hours ago", "yesterday", "3 days ago"). NO additional chips in Phase 3 (slide-count, has-notes, has-design-system are deferred to v2 gallery polish per ROADMAP scope).
- **D-61:** **Warm badge = subscribe-via-IPC + 6px green dot.** New main-process push event `session:status`, emitted from `src/main/session-store.ts` on every state transition with payload `{ slug, state: 'SPAWNING' | 'IDLE' | 'STREAMING' | 'TOOL_PENDING' | 'TTL_PENDING' | 'KILLED' }`. Renderer subscribes once in the gallery component and per-card derives `isWarm = state === 'IDLE' || state === 'STREAMING'`. Visual: 6px filled circle in `--ok` (#46c08a) at the card's top-right corner; no text label. Hover tooltip: "Session warm". Card with `state === 'SPAWNING'` shows the dot in a pulsing animation. Card with no entry in session-store shows nothing.
- **D-62:** **'Create new' CTA = single button in titlebar; empty state pulls focus to it.** One persistent "Create new" button on the right side of the titlebar (left of OS controls on win, right of traffic lights on mac), always visible. Empty state (zero decks in `output/`) renders centered: subtle illustration + "No presentations yet" headline + a duplicate primary-styled "Create new" button (larger). Populated state has only the titlebar button; cards fill the surface and do the inviting.

### Workspace shell + Phase-3 chat scope (WORKSPACE-01, WORKSPACE-03, COMPOSER-01..02, NEW-01..02)

- **D-63:** **Draggable splitter, default 38% chat / 62% viewer, persisted globally.** Splitter is a 4px drag handle with hit area 8px. Min-width clamps: chat ≥ 320px, viewer ≥ 640px (window-width permitting). Ratio stored in `userData/config.json` under new `ui.workspaceSplit: number` key (range 0.20–0.70). Schema bumped to **version 2** with a migration step that adds `ui.workspaceSplit: 0.38` if missing (extends Phase 1 D-19 — `paths.*` keys remain, `ui.*` is the new top-level slice).
- **D-64:** **Phase-3 chat pane = composer + minimal stream + tool-call indicator.** Components:
  - **Composer** (bottom): textarea + "Send" button, COMPOSER-01 live preview line below ("→ /deck a 10-slide pitch about analytics"), COMPOSER-02 speaker-notes toggle (default OFF; when ON, prepends `--use-speak-notes` flag to the `/deck` command). NEW-01: prompt placeholder on first message of a fresh deck = "What do you want to present?". NEW-02: first send → `/deck <prompt>` (with optional flag), all subsequent sends in the same session = raw text.
  - **Stream area** (above composer): scroll container rendering: user messages (right-aligned bubble with `--accent-soft`), assistant text chunks concatenated into paragraphs (no markdown — render as `<p>` plaintext, preserving newlines as `<br>`), one-line tool-call markers ("⚙ Running tool: Write" / "⚙ Tool: Bash — completed"). NO markdown rendering, NO syntax-highlighted code blocks, NO copy-on-hover, NO stop button, NO auto-scroll-pause logic. Auto-scrolls to bottom on every new chunk.
  - This is a **deliberate scope deviation** vs the prototype's `design/components/chat.jsx` which shows a much richer chat. Document the deviation in PLAN.md so the verifier doesn't flag missing CHAT-01..04 as a gap (they're explicitly Phase 4).
- **D-65:** **Viewer error detection (VIEWER-04) = HEAD probe before mount + onload-timeout backstop.** New IPC `viewer:probe(slug) → Promise<{ ok: boolean, status: number, path: string }>` from renderer to main. Main does an HTTP HEAD on `http://127.0.0.1:PORT/<slug>/presentation.html` with a 2s timeout. Renderer flow: before setting iframe src, call probe; if `ok: true && status === 200` mount iframe, else render error state with the failing path + Reload button (re-calls probe). After mount, set a 5s onload-not-fired watchdog; if it fires, render error state (handles malformed-but-2xx HTML). `assets/viewer.html` and `assets/deck-stage.js` remain UNTOUCHED (per Phase 2 D-46) — error UI is a sibling React component.
- **D-66:** **Viewer state machine = `EMPTY → MOUNTED → ERROR`.** States and transitions:
  - **`EMPTY`** (initial, no `presentation.html`): renders centered "Generating your deck…" copy + subtle spinner. Subscribed to Phase 2's `viewer:reload` push event (already wired in Phase 2 — main relays WS events to renderer per D-47).
  - On every `viewer:reload` event, fires `viewer:probe`. First 200 → `MOUNTED`.
  - **`MOUNTED`**: iframe is rendered; subsequent reload events refresh the iframe in place (existing Phase 2 LIVE-01 path); does NOT transition back to `EMPTY` even if file is briefly missing (avoid flicker). If onload-watchdog fires or probe returns non-200 on a manual Reload → `ERROR`.
  - **`ERROR`**: shows VIEWER-04 error UI (failing path + Reload button); Reload button → `EMPTY → probe → MOUNTED` flow.
  - **SESSION-03 cold-start indicator** is layered on top of `EMPTY` only when current ACP session state is `SPAWNING`: changes copy to "Spawning agent…" with the same spinner. Driven by D-61's `session:status` event.

### Composer & New-deck flow (NEW-01, NEW-02, COMPOSER-01..02)

- **D-67:** **Bootstrap path schema additions.** Phase 1's `userData/config.json` (D-19) is bumped to **version 2** with these added under `paths.*`: `playwrightChromium: boolean | null` (true = chromium installed in the project's `.venv` per `uv run python -m playwright install --dry-run`-equivalent probe; false = missing; null = unknown / probe failed), `libreoffice: string | null` (path or null). Migration: on first launch with v1 config, add the new keys with `null` values, write `version: 2`. Path probes for these added to `src/main/paths.ts`.
- **D-68:** **New-deck slug generation + session keying.** Slug for a brand-new deck is generated client-side at composer-submit time as `YYYY-MM-DD-{kebab-of-first-3-significant-words}` from the user's prompt (e.g. "a 10-slide pitch about analytics" → `2026-04-27-pitch-about-analytics`). Collision handled by appending `-2`, `-3`, etc. if `output/<slug>/` exists. The slug is then used for both the ACP session key (per Phase 2 D-34) AND the `output/<slug>/` directory the agent will write into. Slug is sent to main via IPC `session:acquire(slug)` BEFORE the first `/deck` message; main spawns the ACP child, then `acp:send(slug, "/deck <prompt>")` follows.
- **D-69:** **Routing model = Zustand-driven view switcher (no React Router).** Top-level `<App>` reads a `view` slice from a new Zustand store (`src/renderer/store/app-shell.ts`) with values `'bootstrap' | 'gallery' | 'workspace'`. Workspace additionally reads the active `slug`. Transitions:
  - Cold start: main runs probes → emits `bootstrap:status({ ok, missingRequired, regressedOptional })` → renderer sets `view = 'bootstrap'` if `!ok`, else `'gallery'`.
  - Gallery → click card OR submit composer → set `view = 'workspace'`, set `slug`.
  - Workspace → back-to-gallery button → set `view = 'gallery'` (does NOT release the ACP session — that's `session:released` after TTL per Phase 2 D-36).
  - Bootstrap → all-required-green (live updates as user installs) → `view = 'gallery'`.
  No URL bar, no browser history; back-to-gallery is the only navigation affordance besides card click. Deferred: deep links to a specific deck on launch (would need `--open <slug>` CLI arg handling; deferred to v2).

### Phase 2 stub removal (housekeeping)

- **D-70:** **Phase 2 stub markers removed during this phase's first plan.** Search `src/renderer/` for `// PHASE-2-STUB:` comments (left by Phase 2 D-45 in `App.tsx` and three child components). Each comment marks code that the production shell replaces. Removal is wave-1 of Phase 3 execution: replace `App.tsx` with the new shell-routing skeleton (D-69) and delete the stub three-section components. The `session:kill-debug` IPC channel (Phase 2 D-47, dev-only) is retained for in-development testing but moved behind a process.env gate so it's compiled out of production builds.

### Claude's Discretion

- Exact illustration for the gallery empty state (line drawing of a stack of slides? aurora-toned vector?). Designer-flavored discretion.
- Exact bootstrap progress-bar styling and parsed-progress regex per dep (`brew install` and `winget install` have different output shapes).
- Exact tool-call indicator copy ("⚙ Running tool: Write" vs "→ Tool · Write" — pick something quiet and consistent).
- Exact font-loading strategy for Bricolage Grotesque / Fraunces / Inter / IBM Plex Mono — design/app.html pulls from Google Fonts; planner decides whether to bundle locally for offline use or accept a network fetch on first paint.
- Splitter visual treatment (1px line vs gradient bar vs invisible-until-hover).
- Whether the "Create new" composer is a full-page modal taking over the gallery or an inline sheet / popover. Design prototype's `composer.jsx` slants modal; planner picks per design fidelity needs.
- Cold-start indicator visual (full-pane "Spawning agent…" replaces "Generating your deck…" copy, or a small badge on top of the spinner — both satisfy SESSION-03).
- Whether to ship a small "Welcome" dialog on first-ever launch after bootstrap completes (NOT required by any REQ-ID; planner decides).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope & requirements
- `.planning/ROADMAP.md` §"Phase 3: First End-to-End Path" — phase goal, 19 requirements, 5 success criteria, dependency on Phase 2
- `.planning/REQUIREMENTS.md` §"Bootstrap" (BOOT-01..05, BOOT-08), §"Window Chrome" (SHELL-02, SHELL-03), §"Viewer Empty/Error States" (VIEWER-03, VIEWER-04), §"Gallery" (GALLERY-01..02), §"New Deck Composer" (NEW-01..02, COMPOSER-01..02), §"Workspace" (WORKSPACE-01, WORKSPACE-03), §"Session Indicators" (SESSION-03..04) — exact requirement wording (verify alignment with this CONTEXT.md before planning)
- `.planning/PROJECT.md` §Constraints + §"Key Decisions" — Electron over Tauri, vanilla Claude Code via ACP, no quality regression rule (Phase 3's chat minimum must not silently break the iteration loop)

### Locked decisions from prior phases (MUST honor)
- `.planning/phases/01-foundation/01-CONTEXT.md` §decisions — D-02 src layout (extended for Phase 3 with `src/renderer/components/`, `src/main/bootstrap/`); D-09 visual chrome migration is Phase 3's job; D-19 `userData/config.json` schema is bumped to v2 here (D-67); D-22 `src/main/paths.ts` is extended with new dep probes (D-67); D-23/D-24 pnpm + biome are the package manager and linter
- `.planning/phases/02-transport-backbone/02-CONTEXT.md` §decisions — D-34 session keying by slug (Phase 3's composer obeys this in D-68); D-36 TTL behavior (warm badge in D-61 reads the same state machine); D-45 PHASE-2-STUB markers (deleted in this phase per D-70); D-46 `assets/viewer.html` and `deck-stage.js` remain off-limits (D-65/D-66 honor this); D-47 IPC channel surface (extended in this phase with `bootstrap:*`, `viewer:probe`, `session:status`); D-48 log sink (used by bootstrap installer log capture)

### Stack pinning (versions remain LOCKED — do not re-research)
- `.planning/research/STACK.md` §"Recommended Stack" — Electron 41, React 19, Tailwind v4, Zustand 5
- `.planning/research/STACK.md` §1 (Electron Forge) — entitlements (already shipped Phase 1) cover the new IPC + child-process surfaces in Phase 3
- `.planning/research/STACK.md` §6 (uv) — `resolveUvBin`-style probes are the model for D-67's new dep probes
- `.planning/research/STACK.md` §8 (Packaging) — no Phase 3 changes; just inherits Phase 1 pipeline

### Architecture (the spine)
- `.planning/research/ARCHITECTURE.md` §1 (Process Topology) — IPC boundary map; Phase 3 extends with `bootstrap:*` and `viewer:probe` channels
- `.planning/research/ARCHITECTURE.md` §2 (ACP Session Lifecycle) — session-state-driven warm badge (D-61) and cold-start indicator (D-66) read from this state machine; do NOT introduce a parallel state surface
- `.planning/research/ARCHITECTURE.md` §10 (Data Flows) — §10.1 New Deck Creation is the round-trip Phase 3 implements end-to-end (Phase 2's stub exercised it; Phase 3 makes it user-reachable)
- `.planning/research/ARCHITECTURE.md` §11 (Edge Cases) — port collision, mid-edit reload, idle-TTL during active work all already handled in Phase 2; Phase 3 only consumes the typed events
- `.planning/research/FEATURES.md` §1 (Gallery / Home Screen) — coverage notes (slide-count chip, filter tabs, sort options) acknowledge the gap; Phase 3 explicitly defers them per D-60

### Pitfalls relevant to Phase 3
- `.planning/research/PITFALLS.md` §1 (Zombie subprocesses) — bootstrap-installer children (D-51) MUST register with `child-processes.ts` so kill-on-quit works
- `.planning/research/PITFALLS.md` §10 (CSP / MIME types) — Phase 2's CSP allows `font-src` for Google Fonts; Phase 3's chrome (D-56) leans on those fonts — no change needed but verifier should confirm
- `.planning/research/PITFALLS.md` §11 (ACP auth-not-configured) — Phase 2's typed `acp:error` event surfaces here in BOOT-04 / SESSION-03; Phase 3 must render the "auth-not-configured" code with a clear "open ACP setup docs" link (Phase 2 D-31 emits the typed code; Phase 3 owns the polished UI)
- `.planning/research/PITFALLS.md` §15 (Cold-start latency) — D-66 layers SESSION-03 cold-start UI on top of `EMPTY`; addresses the user-facing portion of the pitfall (Phase 2 D-50 deferred this UI to "Phase 4 chat polish" but SESSION-03 is in Phase 3, so the indicator lands here, not in chat)

### Existing codebase contracts (DO NOT BREAK)
- `.planning/codebase/ARCHITECTURE.md` §"Architectural Constraints" — `<deck-stage>` API and `#speaker-notes` JSON contract remain load-bearing; Phase 3's iframe-mount (D-65/D-66) does NOT touch the contract; D-65 explicitly avoids modifying `assets/deck-stage.js` and `assets/viewer.html`
- `.planning/codebase/STACK.md` §Runtime — `"type": "module"` at root + `.claude/package.json` `"type": "commonjs"` override unchanged; Phase 3 adds React components only
- `assets/deck-stage.js` and `assets/viewer.html` — viewer pane in D-65/D-66 mounts `presentation.html` directly, NOT through `viewer.html`. Same approach as Phase 2 D-46
- `output/<slug>/screenshots/slide-NN.png` and `output/<slug>/screenshots/_report.json` — produced by `scripts/verify.py`; D-59 reads `slide-01.png` (no write access needed)
- `scripts/doctor.sh` — already migrated to `uv` checks in Phase 1; D-51 reuses the SAME install hints as the source of truth for the "copy this command" fallback path; consider extracting the install-hint table into a shared `src/main/bootstrap/install-hints.ts` so doctor.sh and the GUI bootstrap don't drift

### Design references (visual direction; PRD overrides on conflict)
- `design/app.html` — aurora desktop CSS variables, glass primitives (`--glass`, `--glass-strong`, `--glass-shadow`), accent palette (`#6e8aff`), display/sans/mono fonts. D-56/D-57 lift the gradient + glass tokens verbatim
- `design/components/gallery.jsx` — gallery card visual reference (extra chips here are out of scope per D-60 but card-on-hover thumbnail-fan is a candidate v2 polish)
- `design/components/composer.jsx` — composer visual direction for D-64; live-preview line shape, speaker-notes toggle styling
- `design/components/workspace.jsx` — split layout direction; D-63 establishes the actual mechanics (splitter, persistence)
- `design/components/chat.jsx` — Phase-4 visual destination; Phase 3 implements only what D-64 calls out (sub-feature parity, not full prototype)
- `design/components/viewer.jsx` — Phase-4 visual destination for viewer chrome (presenter notes, fullscreen, slide picker); Phase 3 implements only the iframe + empty/error states (VIEWER-03/04). Slide-picker functionality already exists in Phase 2 stub for testing — keep behind a debug toggle in Phase 3 if the planner wants the round-trip to remain testable, otherwise defer to Phase 4 viewer polish

### Files this phase rewrites or adds
- `src/renderer/App.tsx` — REWRITTEN: replaces Phase 2 stub with shell-routing skeleton (D-69)
- `src/renderer/store/app-shell.ts` (new) — Zustand view-switcher (D-69)
- `src/renderer/components/bootstrap/` (new directory) — BootstrapView + per-row components, install log pane, help-text renderer (D-51..D-54)
- `src/renderer/components/gallery/` (new directory) — GalleryView, DeckCard, EmptyState, CoverFallback (D-59..D-62)
- `src/renderer/components/workspace/` (new directory) — WorkspaceView, Splitter, Composer, Chat (minimal), Viewer (with empty/mounted/error states) (D-63..D-66)
- `src/renderer/components/chrome/` (new directory) — Titlebar, BackToGalleryButton, CreateNewButton (D-55, D-58, D-62)
- `src/renderer/theme.css` — extended with aurora gradient stack + glass tokens lifted from `design/app.html` (D-56/D-57)
- `src/main/bootstrap/` (new directory) — installer dispatch (`install.ts`), PM detection (`detect-pm.ts`), help-text renderer entry (`help/<dep>.md`), install-hints shared table (`install-hints.ts`) (D-51, D-54)
- `src/main/paths.ts` — extended with `playwrightChromium` and `libreoffice` probes (D-67)
- `src/main/config.ts` — schema bump to v2 with migration (D-67) + new `ui.workspaceSplit` key (D-63)
- `src/main/session-store.ts` — emits new push event `session:status` on every state transition (D-61)
- `src/main/ipc.ts` — register new channels: `bootstrap:probe`, `bootstrap:install(dep)`, `bootstrap:cancel-install(dep)`, `bootstrap:get-help(dep)`, `bootstrap:get-status` (push event), `viewer:probe(slug)`, `session:status` (push event), `app:set-workspace-split(ratio)`, `app:get-workspace-split` (D-51..D-54, D-61, D-63, D-65, D-67, D-69)
- `src/preload/index.ts` — extended with the new IPC surface
- `src/main/index.ts` — startup wiring: bootstrap probe before window creation, route to `view: 'bootstrap' | 'gallery'` based on result (D-53/D-69)
- `src/main/index.ts` — `BrowserWindow` config: `titleBarStyle: 'hiddenInset'` + `trafficLightPosition` on mac, `titleBarOverlay` on win (D-55, D-58)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets (from Phases 1 + 2)
- **`src/main/paths.ts`** — `resolveAndPersistPaths` runs at `app.whenReady()`. Phase 3 extends with new dep probes (`playwrightChromium`, `libreoffice`) per D-67; rest of bootstrap reads the persisted result.
- **`src/main/child-processes.ts`** — `registerChildProcess` already wired into `before-quit`. Bootstrap installer children (D-51) MUST register here for kill-on-quit.
- **`src/main/log-sink.ts`** — installer stdout/stderr capture (D-51) writes via this sink with new tag `[bootstrap:<dep>]`. UI install-log pane reads from a renderer-side ring buffer fed by the same data via IPC; durable copy lives in the file log.
- **`src/main/session-store.ts`** — Phase 2's per-slug Map + state machine; Phase 3 adds the `session:status` push event (D-61). No state-machine changes.
- **`src/main/http-server.ts`** — already serves `output/` over `127.0.0.1:PORT`; Phase 3's gallery thumbnail (D-59) and viewer iframe (D-65) reuse this server. The path-traversal guard (Phase 2 D-38) already covers `slide-01.png` and `presentation.html`.
- **`src/main/file-watcher.ts`** — Phase 2's per-slug chokidar watcher; emits `viewer:reload` to renderer. Phase 3's viewer state machine (D-66) consumes these events.
- **`src/main/ipc.ts`** — typed channel registry; Phase 3 extends without breaking existing channels.
- **`src/renderer/store/`** — Zustand 5 already wired (Phase 2 D-44 viewer slide-index, ACP stream log). Phase 3 adds `app-shell.ts` (view router, D-69) and per-deck UI state (workspaceSplit if we ever go per-deck — currently global per D-63).
- **`src/renderer/theme.css`** — Phase 1 D-08 wired Tailwind v4 CSS-first; Phase 3 extends `:root` with the aurora + glass token block lifted from `design/app.html`.
- **`scripts/verify.py`** — already produces `output/<slug>/screenshots/slide-01.png`; Phase 3's gallery (D-59) just reads it. No changes to the verifier.
- **`scripts/doctor.sh`** — install-hint strings are the canonical source of truth; D-51 fallback path uses these. Consider extracting to `src/main/bootstrap/install-hints.ts` so doctor + GUI don't drift.

### Established Patterns
- **Phase 1 D-02 src layout (flat `src/main/`, `src/preload/`, `src/renderer/`)** — Phase 3 extends with subdirectories under `src/renderer/components/`. Main process gets one new subdirectory `src/main/bootstrap/`.
- **Phase 1 D-09 deferred visual chrome to Phase 3 — Phase 3 finally lands SHELL-02.** No visual chrome was wired in Phase 1 (just empty branded window) or Phase 2 (just stub).
- **Phase 1 D-23 pnpm + Phase 1 D-24 biome** — every new Phase 3 file passes `pnpm lint`. No exemptions.
- **Phase 2 D-47 IPC pattern (Pattern A request/response, Pattern B push streaming with unsubscribe)** — Phase 3's new channels follow the same shape. Push events return unsubscribe functions per Pattern B.
- **Phase 2 D-46 `assets/viewer.html` + `deck-stage.js` are off-limits** — Phase 3 honors this; iframe mounts `presentation.html` directly (D-65), error UI is a sibling React component, not embedded in the viewer HTML.
- **No unit tests** (Phase 1 carried forward) — Phase 3 verification is via the phase verifier exercising the 5 SCs against the built shell.

### Integration Points
- **Bootstrap → Phase 1's path resolver**: D-67 extends `paths.ts` with new dep keys; install completion triggers re-probe; UI updates row state from probe result. No standalone Bootstrap state machine — paths.ts IS the state.
- **Gallery → Phase 2's session-store via `session:status`**: D-61 — single push event drives all warm badges. Gallery component subscribes once, derives per-card from the {slug → state} map.
- **Composer submit → Phase 2's session lifecycle**: D-68 — slug generated client-side, `session:acquire(slug)` then `acp:send(slug, "/deck <prompt>")`. Phase 2's ACP child spawn is already wired.
- **Viewer state machine → Phase 2's `viewer:reload` push event**: D-66 — every reload event triggers `viewer:probe`; first 200 transitions `EMPTY → MOUNTED`. The Phase 2 file watcher does the watching; the renderer just reacts.
- **Workspace split persistence → Phase 1's `userData/config.json`**: D-63/D-67 — schema bump to v2; migration adds `ui.workspaceSplit` with default 0.38. `paths.ts` and `config.ts` are the joint owners of this file.
- **PHASE-2-STUB markers in `src/renderer/`** — D-70 — wave-1 of Phase 3 execution removes them when replacing `App.tsx` with the shell-routing skeleton.

</code_context>

<specifics>
## Specific Ideas

- **Visual fidelity reference**: `design/app.html` is the visual north star for chrome (D-55..D-58); aurora gradient + glass tokens are lifted verbatim. The prototype's "frameless floating window over OS desktop" framing is REJECTED in favor of edge-to-edge OS-managed window (D-55) — design overrides PRD on aesthetic specifics, PRD overrides design on product behavior (per PROJECT.md §Context).
- **Phase 3 chat is intentionally below `design/components/chat.jsx`'s fidelity** — the prototype shows the Phase 4 destination, not the Phase 3 minimum. Document this in PLAN.md (D-64) so the verifier doesn't flag missing CHAT-01..04 as a Phase 3 gap.
- **Doctor + GUI bootstrap install-hint single source of truth** — D-51 fallback path leans on `scripts/doctor.sh`'s install hints. Extract to a shared TS table to prevent drift; this is technically housekeeping but pays off the moment doctor.sh and bootstrap UI diverge in a future change.
- **Verifier subagent screenshots are free thumbnails** — D-59 — the existing `output/<slug>/screenshots/slide-01.png` is exactly the right shape, already exists, and updates every time the verifier runs (which is on every successful `/deck` iteration). Zero new pipeline.
- **Cold-start indicator location** — D-66 — SESSION-03 lives in the viewer pane's empty state, not in the chat pane. This is a deviation from a naive reading of "cold-start indicator" (which might suggest chat-pane); the rationale is that the viewer is where the user is looking when they press Send for the first time, and cold-start latency happens before any chat content arrives anyway.
- **Path-resolver schema migration** — D-67 — extending `userData/config.json` with `ui.workspaceSplit` and `paths.playwrightChromium` / `paths.libreoffice` means the migration runs ONCE for existing Phase-1/2 users; planner must include a migration test in execution.

</specifics>

<deferred>
## Deferred Ideas

- **Slide-count / has-notes / has-design-system chips on gallery cards** — D-60 — defer to v2 gallery polish; nice-to-have, not in ROADMAP scope for Phase 3.
- **Card-on-hover thumbnail fan** — visual flourish from `design/components/gallery.jsx`; defer to v2 gallery polish.
- **Drag-and-drop deck import** — `.planning/research/FEATURES.md` flags this as anti-feature for v1 (multi-workspace conflict per PROJECT.md §6.3). Stays out.
- **Sort options (name/date/slide-count)** — defer to v2; `output/` listing in mtime-desc order is the v1 default.
- **Filter tabs (All/Recent/Has design system)** — defer to v2.
- **Text search across decks** — defer to v2.
- **Per-deck workspace-split persistence** — D-63 chose global; per-deck adds a per-slug UI-state schema we'd otherwise not need until Phase 4. Re-evaluate if user feedback shows demand.
- **Real splitter polish (snap-to-percentages, double-click reset)** — D-63 ships a basic draggable splitter; polish deferred.
- **CHAT-01..04 rich chat pane** — Phase 4 (markdown, code blocks, tool-call cards, copy-on-hover, stop button, auto-scroll-pause).
- **OPEN-01..02 open-existing flow** — Phase 4 (transcript persistence + deck-context handoff). Phase 3's gallery cards DO open the workspace on click, but there's no persisted transcript — just a fresh `EMPTY → MOUNTED` viewer flow against the existing deck file.
- **EXPORT-01..02 PPTX export button** — Phase 4.
- **TWEAKS-01..05** — Phase 4.
- **KBD-01 keyboard shortcuts** — Phase 4 (Phase 3 ships browser-default shortcuts only).
- **Welcome / first-launch dialog after bootstrap completes** — not required; planner discretion.
- **Deep-link CLI args (`--open <slug>`)** — D-69 routing; defer to v2.
- **Linux as a first-class platform** — D-58 falls back to `frame: false` + custom React controls; not validated in Phase 3.
- **Routing renderer `console.error` to log sink** — Phase 2 deferred; still deferred (lower priority than Phase 3 product surface).
- **Phase 2 defects DEF-01 (crash-loop double-classification) and DEF-02 (release-while-tool-pending log)** — Phase 4 polish per STATE.md; not Phase 3.

</deferred>

---

*Phase: 03-end-to-end-path*
*Context gathered: 2026-04-27*
