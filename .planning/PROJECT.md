# claude-pptx-design Desktop App

## What This Is

A desktop app (Electron) that turns the existing `claude-pptx-design` repo —
a Claude Code workflow for designing 1920×1080 HTML slide decks and exporting
them to PowerPoint — into a first-class GUI experience. The window is a
Claude-style two-pane layout: streaming chat with the agent on the left, a
live deck preview with presenter controls and deck-authored Tweaks on the
right, plus a gallery home screen for switching between decks. The agent is
**vanilla Claude Code** spawned over the [Agent Client Protocol
(ACP)](https://zed.dev/acp) via the `claude-agent-acp` adapter
(`@agentclientprotocol/claude-agent-acp` — formerly `@zed-industries/claude-code-acp`, deprecated and renamed in March 2026) — every
existing skill, slash command, and verifier subagent works unchanged.

## Core Value

A user can install the app, complete a guided dependency bootstrap, and ship
a finished deck (HTML + PPTX) without ever touching a terminal — with no
quality regression vs. the current `/deck` CLI workflow.

## Requirements

### Validated

<!-- Inferred from existing codebase per .planning/codebase/ARCHITECTURE.md.
     These are load-bearing capabilities the desktop shell wraps but does not
     replace. Treat as locked. -->

- ✓ **DECK-CLI-01**: `/deck` slash command generates a self-contained 1920×1080 HTML deck under `output/<slug>/presentation.html` — existing
- ✓ **DECK-CLI-02**: `slide-verifier` subagent runs `scripts/verify.py` (Playwright + DOM probe), reads `_report.json`, image-spot-checks screenshots, returns PASS/FAIL — existing
- ✓ **DECK-CLI-03**: `<deck-stage>` Web Component handles slide stacking, scaling to 1920×1080, keyboard/tap nav, `slidechange` events, and speaker-notes parsing — existing (`assets/deck-stage.js`)
- ✓ **DECK-CLI-04**: Presenter viewer (`assets/viewer.html`) iframes a deck, renders speaker notes side-by-side, supports fullscreen present mode — existing
- ✓ **DECK-CLI-05**: Deck-side **Tweaks** postMessage bridge (`__edit_mode_available`, `__activate_edit_mode`, `__deactivate_edit_mode`, `__edit_mode_set_keys`) is implemented in viewer host — existing
- ✓ **DECK-CLI-06**: Screenshot-mode PPTX export (`scripts/export_pptx.mjs`) screenshots each slide via Playwright and assembles a `.pptx` with notes pane — existing
- ✓ **DECK-CLI-07**: Editable PPTX export via vendored `.claude/skills/pptx/` skill (PptxGenJS native shapes) — existing
- ✓ **DECK-CLI-08**: Environment doctor (`scripts/doctor.sh`) probes node/npm/python/playwright/chromium/pptxgenjs/markitdown/soffice and prints install hints — existing (must be migrated to `uv` in v1)
- ✓ **DECK-CLI-09**: Speaker-notes JSON contract: `<script type="application/json" id="speaker-notes">` length must equal slide count — existing
- ✓ **DECK-CLI-10**: `EDITMODE` JSON block convention (`/*EDITMODE-BEGIN*/ … /*EDITMODE-END*/`) for deck-authored tweak persistence — existing in deck contract

### Active

<!-- v1 desktop-app scope. All hypotheses until shipped + validated. -->

- [ ] **GALLERY-01**: Gallery home screen lists existing presentations from `output/<slug>/` with thumbnails and last-edited timestamps
- [ ] **GALLERY-02**: Gallery offers two primary actions: *Open existing* and *Create new*, plus a way to return to gallery from any deck
- [ ] **NEW-01**: "Create new" opens a Claude-style first-message composer ("What do you want to present?") and submits the user's prompt as the first message of a fresh ACP session
- [ ] **NEW-02**: First message sent to the agent is `/deck <user prompt>` so the canonical deck workflow runs unmodified
- [ ] **WORKSPACE-01**: Active deck view is a two-pane layout: chat (left) + viewer (right)
- [ ] **WORKSPACE-02**: Chat pane streams user messages, assistant reasoning/output, tool calls, and file artifact references
- [ ] **WORKSPACE-03**: Viewer pane embeds the deck following `assets/viewer.html` contract: deck iframe, slide navigation, presenter notes, fullscreen present mode
- [ ] **LIVE-01**: When the agent writes/modifies `output/<slug>/presentation.html` (or its sibling `deck-stage.js`), the viewer auto-reloads within ~1 second of file write
- [ ] **LIVE-02**: Selecting a slide in the viewer's slide picker scrolls/cues the embedded deck to that slide
- [ ] **ITERATE-01**: User can iterate on the deck conversationally in the same window — no terminal, no manual reload, no window swap
- [ ] **OPEN-01**: Opening an existing deck from the gallery starts a *fresh* ACP session and sends a deck-context handoff (workspace root, deck path, known artifacts, instruction to inspect before editing)
- [ ] **OPEN-02**: When a deck is reopened, the persisted per-deck transcript is displayed for continuity even though the underlying ACP session is fresh
- [ ] **SESSION-01**: Idle ACP sessions are kept warm for a short TTL after navigating to gallery, then shut down cleanly
- [ ] **SESSION-02**: Active generation, verification, or export is never killed silently
- [ ] **BOOT-01**: First launch opens a blocking bootstrap screen that runs the equivalent of `scripts/doctor.sh` and shows a per-dependency checklist with ✓/✗ status
- [ ] **BOOT-02**: For each missing dependency, bootstrap shows a one-click "Install" with the exact command/source, progress indicator, and install logs
- [ ] **BOOT-03**: Required-install order is enforced: node/npm → `npm install` → python3 → uv → `uv sync` → `uv run playwright install chromium` → optional LibreOffice
- [ ] **BOOT-04**: There is no "skip setup" path for required dependencies — app does not advance to gallery until all required checks are green
- [ ] **BOOT-05**: Returning launches re-run the checklist silently; required regressions return the user to the blocking bootstrap, optional regressions surface a non-blocking banner
- [ ] **BOOT-06**: Repo gains `pyproject.toml` and `uv.lock`; `scripts/doctor.sh` is updated from `pip3` checks to `uv`/`.venv` checks
- [ ] **BOOT-07**: All Python tooling (verifier, markitdown) is invoked via `uv run` against the project-local `.venv/`, not against system Python
- [ ] **ACP-01**: App spawns `@agentclientprotocol/claude-agent-acp` (bin: `claude-agent-acp`) as a child process from the Electron main process and bridges JSON-RPC stdio to the renderer via Electron IPC
- [ ] **ACP-02**: One ACP session per active deck; lifecycle owned by main
- [ ] **ACP-03**: App does not fork, patch, or wrap Claude Code — `.claude/skills/`, `.claude/settings.json` permissions, `.claude/agents/*`, and slash commands all behave identically to terminal `claude`
- [ ] **ACP-04**: App inherits the user's existing Claude Code / ACP adapter auth; first run diagnoses missing auth and explains how to fix it
- [ ] **VIEWER-01**: Slides are served via a localhost-only HTTP server (random port) spawned by Electron main, rooted at `output/`, to avoid `file://` CORS issues with fonts, ES modules, and `fetch`
- [ ] **VIEWER-02**: A file watcher on `output/<slug>/` pushes change events over WebSocket (or SSE) to the viewer iframe to drive live reload
- [ ] **TWEAKS-01**: Viewer's Tweaks button stays disabled until the deck posts `{ type: "__edit_mode_available" }`
- [ ] **TWEAKS-02**: Toggling Tweaks on posts `{ type: "__activate_edit_mode" }`; the deck renders its own controls inside the slide surface
- [ ] **TWEAKS-03**: Toggling Tweaks off posts `{ type: "__deactivate_edit_mode" }`; deck hides its controls
- [ ] **TWEAKS-04**: When the deck posts `{ type: "__edit_mode_set_keys", edits }`, the app merges edits into the deck's `/*EDITMODE-BEGIN*/ … /*EDITMODE-END*/` JSON block and writes the deck file back to disk so the change survives reload, export, and future sessions
- [ ] **TWEAKS-05**: A deck without the Tweaks bridge keeps the button disabled and the user can still iterate via chat
- [ ] **EXPORT-01**: PPTX export is surfaced as a button in the viewer header; under the hood the agent runs the existing `/deck` export flow (no parallel implementation)
- [ ] **SHELL-01**: Frontend is TypeScript (React + Vite or equivalent); desktop wrapper is Electron — chosen for Chromium rendering fidelity (Tauri's per-platform webviews would drift from "what you see is what you'll present")
- [ ] **SHELL-02**: Window chrome matches the visual direction in `design/app.html` and `design/components/*.jsx` (frameless, rounded, custom titlebar, aurora desktop, glass primitives, accent `#6e8aff`)

### Out of Scope

<!-- Per PRD §5. Includes reasoning to prevent re-adding. -->

- Multi-user / cloud sync of decks — local-only product, would change the data model and threat surface
- Real-time collaboration on a single deck — same reason; not required for solo authoring
- Custom agent backends — only vanilla Claude Code via ACP; preserves "every skill works unchanged" guarantee
- Mobile — desktop authoring tool; mobile would require a different rendering pipeline
- Bundling Python or Node runtimes — install, don't ship; keeps installer small and avoids cross-platform binary maintenance
- Viewer-chrome customization controls (notes pane size, thumbnail strip density, wallpaper, glass blur, etc.) — v1 Tweaks surface is only deck-authored variants; the visual prototype's tweaks panel is a sketch, not the v1 product behavior
- Replacing or rewriting any part of the `/deck` workflow, the verifier subagent, or the PPTX export script — the desktop app is a shell, not a fork

## Context

**Existing repo:** Mature single-process workflow (mapped 2026-04-26 in
`.planning/codebase/`). Three runtimes (browser, Node, Python) with a single
cross-runtime contract: the deck HTML's `<deck-stage>` API plus the
`#speaker-notes` JSON. No build step, no server, no database — filesystem +
per-deck `localStorage` are the only state.

**Visual prototype (`design/`):** Inert React-flavored JSX sketches under
`design/app.html`, `design/app.jsx`, `design/tweaks-panel.jsx`, and
`design/components/{chat,composer,deck-thumb,gallery,icons,tweaks,viewer,workspace}.jsx`.
Useful for **layout direction and visual language** (frameless window,
aurora desktop, glass primitives, accent palette) — but its viewer-chrome
Tweaks controls are **not** the v1 product behavior. PRD overrides design on
any conflict.

**Agent transport — newest dependency:** Agent Client Protocol (ACP) is
relatively recent. The official bridge is
`@agentclientprotocol/claude-agent-acp` (v0.31.0 as of 2026-04-24). The
older Zed-namespaced package `@zed-industries/claude-code-acp` was
deprecated on npm with a "renamed" message; the bin name also changed from
`claude-code-acp` to `claude-agent-acp`. v1 targets the new package
exclusively. Framing is JSON-RPC 2.0 over NDJSON stdio.

**Bootstrap is the riskiest UX surface:** The product depends on a clean,
guided install of node/npm/python/uv/playwright-chromium across macOS and
Windows. Existing `scripts/doctor.sh` is the seed; v1 must extend it (uv
migration) and wire it into a GUI flow with one-click installers.

**No quality regression rule:** A new user must get the same `/deck` output
they would get today from the CLI. The desktop app is allowed to *enhance*
the experience around the agent (live reload, tweaks persistence, gallery)
but is not allowed to *interpose* on the agent's authoring loop.

## Constraints

- **Tech stack — desktop wrapper**: Electron, not Tauri — Tauri's per-platform webviews introduce rendering drift that hurts the "what you see is what you'll present" promise (PRD §3.1, §6.6)
- **Tech stack — agent transport**: `@agentclientprotocol/claude-agent-acp` over stdio JSON-RPC (NDJSON framing), spawned from Electron main; bridged to renderer via IPC (PRD §3.2). Note: replaces the deprecated `@zed-industries/claude-code-acp`.
- **Tech stack — Python**: `uv` is canonical for v1 — `pyproject.toml`, `uv.lock`, `.venv/`, `uv run` for all Python subprocesses (PRD §3.4, §6.8)
- **Tech stack — viewer transport**: Slides served from a localhost-only HTTP server (random port) rooted at `output/`; live reload via WebSocket/SSE on the same server (PRD §3.3) — required to avoid `file://` CORS for fonts, ES modules, `fetch`
- **Distribution**: Do not bundle Node, Python, Chromium, or LibreOffice — install on first run (PRD §5)
- **Workspace**: v1 is pinned to one workspace — the app's installed `claude-pptx-design` repo (PRD §6.3)
- **Deck location**: v1 keeps the existing `output/<slug>/` convention (PRD §6.4)
- **Auth**: v1 inherits user's Claude Code / ACP adapter auth; no separate app account (PRD §6.5)
- **Deck contract preservation**: The `<deck-stage>` public API (`goTo`, `next`, `prev`, `reset`, `index`, `length`, `slidechange` event, `noscale` attribute) and `#speaker-notes` JSON shape are load-bearing — the app must not break them (codebase ARCHITECTURE.md §Architectural Constraints)
- **Performance**: Deck preview reflects agent edits within ~1s of file write (PRD §7)

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Electron over Tauri | Chromium rendering fidelity is the product promise; Tauri's per-platform webviews drift from how decks are designed/previewed in the browser | — Pending |
| Vanilla Claude Code via ACP, not a forked agent | Preserves every skill, slash command, subagent, and permission set; future Claude Code updates flow through unchanged | — Pending |
| `/deck <prompt>` as the first ACP message for new decks | Reuses the canonical authoring workflow without re-implementing it; user never has to learn the slash command | — Pending |
| Fresh ACP session per opened deck (with deck-context handoff) | Avoids leaking unrelated transcript state into a session; persistent UI transcript gives continuity | — Pending |
| Idle session TTL instead of immediate kill on gallery navigation | User typically pops back into a deck quickly; cold-start has noticeable latency | — Pending |
| Localhost HTTP server (random port) instead of `file://` for the viewer | `file://` blocks ES modules, web fonts, and `fetch` — non-starter for the existing deck/viewer code | — Pending |
| Tweaks edits persist by rewriting deck's `EDITMODE` JSON block | Survives reload, export, and future sessions; matches existing deck contract; no separate sidecar file | — Pending |
| `uv` as the Python toolchain (with `pyproject.toml` + `uv.lock`) | Reproducible Python envs without manual venv activation; doctor + bootstrap can rely on lockfile state instead of ad-hoc `pip3` probes | — Pending |
| Bootstrap is blocking, not skippable, for required deps | App is non-functional without them; a "skip" path would just defer breakage to first agent invocation | — Pending |
| v1 Tweaks surface is deck-authored only, not viewer chrome | Keeps the app a deck-faithful host; viewer-chrome tweaks (notes pane size, glass blur, etc.) would be product-shell flourish without user-facing value | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---

## Phase Completion Log

- **Phase 1 (Foundation)** complete 2026-04-26 — uv migration + Electron scaffold; Vite/Forge/Biome/pnpm toolchain locked. Validated REQ-IDs: BOOT-06, BOOT-07, SHELL-01.
- **Phase 2 (Transport Backbone)** complete 2026-04-27 — ACP transport, localhost HTTP server, file watcher with 800ms debounce, session lifecycle with TTL deferred-teardown, IPC + typed preload + Zustand stores all wired through a stub renderer. Validated REQ-IDs: ACP-01..06, SESSION-01..02, VIEWER-01..02, LIVE-01..02 (12). All 5 success criteria UAT-confirmed against live Electron + ACP child. Two minor defects recorded (DEF-01 crash-loop double-classification, DEF-02 release-while-tool-pending log clarity) — triaged to Phase 4 polish; do not block Phase 3.

*Last updated: 2026-04-27 after Phase 2 completion*
