# Requirements: claude-pptx-design Desktop App

**Defined:** 2026-04-26
**Core Value:** A user can install the app, complete a guided dependency bootstrap, and ship a finished deck (HTML + PPTX) without ever touching a terminal — with no quality regression vs. the current `/deck` CLI workflow.

## v1 Requirements

Requirements for the initial release. Each maps to a roadmap phase (filled in by roadmapper). All are hypotheses until shipped and validated.

### Foundation — Repo + App Shell

- [ ] **BOOT-06**: Repo gains `pyproject.toml` and `uv.lock`; existing Python deps (Playwright, markitdown) move under uv management
- [ ] **BOOT-07**: All Python tooling (verifier, markitdown, Playwright) is invoked via `uv run` against the project-local `.venv/`, not against system Python; absolute paths to `node`, `python3`, `uv` are resolved at bootstrap and persisted to app userData so subprocesses don't depend on the launching shell's PATH
- [ ] **SHELL-01**: App is built as Electron 41 + Electron Forge 7 + Vite 8 + React 19 + TypeScript 6 + Tailwind v4 (per `.planning/research/STACK.md`); packaged via Forge for macOS (.dmg/.zip universal) and Windows (.exe via Squirrel)
- [ ] **SHELL-02**: Window chrome implements the visual direction in `design/app.html` and `design/components/*.jsx` — frameless, rounded, custom titlebar, aurora desktop, glass primitives, accent `#6e8aff`
- [ ] **SHELL-03**: A persistent "back to gallery" affordance is reachable from any deck view; window controls (close/min/max) integrate with the custom titlebar on macOS and Windows

### Agent Transport (ACP)

- [x] **ACP-01**: Electron main spawns `@agentclientprotocol/claude-agent-acp` (bin: `claude-agent-acp`) as a child process and bridges JSON-RPC stdio to the renderer via Electron IPC
- [x] **ACP-02**: One ACP session per active deck; lifecycle owned by main, never by the renderer
- [x] **ACP-03**: App does not fork, patch, or wrap Claude Code — `.claude/skills/`, `.claude/settings.json` permissions, `.claude/agents/*`, and slash commands all behave identically to terminal `claude`
- [x] **ACP-04**: App inherits the user's existing Claude Code / ACP adapter auth; first run diagnoses missing auth (capturing ACP child stderr) and surfaces a typed error UI explaining how to fix it — never a generic "Agent disconnected"
- [x] **ACP-05**: If the ACP child crashes mid-session, main auto-respawns it (capped: 1 retry within 30s), restores deck-context handoff, and surfaces a banner in the chat pane explaining the crash + recovery
- [x] **ACP-06**: Main drains ACP stdout as fast as it arrives (bounded queue, drop-oldest for non-essential telemetry) to avoid stdio deadlock when the renderer is slow during large deck generation *(prevention for Pitfall #1)*

### Viewer Transport (Local HTTP + Live Reload)

- [x] **VIEWER-01**: Slides are served via a localhost-only HTTP server (random port, bound to `127.0.0.1:0`) spawned by Electron main, rooted at `output/`, to avoid `file://` CORS issues with fonts, ES modules, and `fetch`
- [x] **VIEWER-02**: A chokidar file watcher on `output/<slug>/` pushes change events over WebSocket (`ws`) to the viewer iframe to drive live reload
- [ ] **VIEWER-03**: When the viewer loads but no deck file exists yet (e.g., new deck mid-generation), the right pane shows an empty/loading state — not a blank pane
- [ ] **VIEWER-04**: When the deck HTML fails to load in the iframe (404, malformed HTML, server error), the viewer shows an error state with the failing path and a Reload action

### Live Reload UX

- [x] **LIVE-01**: When the agent writes/modifies `output/<slug>/presentation.html` (or its sibling `deck-stage.js`), the viewer auto-reloads within ~1 second of the *settled* file write — using a 300–500ms debounce window to coalesce the agent's typical "12 files in 800ms" burst and avoid mid-write reload thrashing
- [x] **LIVE-02**: Selecting a slide in the viewer's slide picker scrolls/cues the embedded deck to that slide; current slide index is restored after auto-reload
- [ ] **ITERATE-01**: User can iterate on the deck conversationally in the same window — no terminal, no manual reload, no window swap

### Gallery + New Deck

- [ ] **GALLERY-01**: Gallery home screen lists existing presentations from `output/<slug>/` with thumbnails (rendered from the latest screenshot or a generated cover) and last-edited timestamps
- [ ] **GALLERY-02**: Gallery offers two primary actions — *Open existing* and *Create new* — and shows an empty state with the "Create new" CTA when no decks exist
- [ ] **NEW-01**: "Create new" opens a Claude-style first-message composer ("What do you want to present?") and submits the user's prompt as the first message of a fresh ACP session
- [ ] **NEW-02**: First message sent to the agent is `/deck <user prompt>` so the canonical deck workflow runs unmodified
- [ ] **COMPOSER-01**: Composer shows a live "command preview" line below the input (e.g., `→ /deck a 10-slide pitch about analytics`) so the user understands what gets sent
- [ ] **COMPOSER-02**: Composer has a speaker-notes toggle (`--use-speak-notes` / `--no-notes`) that prepends the appropriate flag to the `/deck` command

### Workspace + Chat Pane

- [ ] **WORKSPACE-01**: Active deck view is a two-pane layout: chat (left) + viewer (right)
- [ ] **WORKSPACE-02**: Chat pane streams user messages, assistant reasoning/output, tool calls, and file artifact references in real time
- [ ] **WORKSPACE-03**: Viewer pane embeds the deck following `assets/viewer.html` contract: deck iframe, slide navigation, presenter notes, fullscreen present mode
- [x] **CHAT-01**: Assistant messages render markdown, fenced code blocks, tool-call cards, and file artifact links (with click-to-open behavior routing through main → reveal in OS file manager)
- [ ] **CHAT-02**: A stop/interrupt button is present whenever the agent is streaming or running a tool call; clicking it cancels the in-flight operation
- [ ] **CHAT-03**: Each message has a hover-revealed "copy" affordance that copies plain text to the clipboard
- [ ] **CHAT-04**: Chat auto-scrolls to the latest message; user-initiated scroll-up pauses auto-scroll and surfaces a "jump to latest" pill when new messages arrive

### Open Existing Deck + Session Continuity

- [x] **OPEN-01**: Opening an existing deck from the gallery starts a *fresh* ACP session and sends a deck-context handoff (workspace root, deck path, known artifacts, instruction to inspect the existing deck before editing) as the first message
- [ ] **OPEN-02**: When a deck is reopened, the persisted per-deck transcript is displayed in the chat pane for continuity, even though the underlying ACP session is fresh *(transcript storage format and location are defined in plan-phase 4 — default proposal: `output/<slug>/.transcript.json`)*
- [x] **SESSION-01**: Idle ACP sessions are kept warm for a short TTL (~120s) after navigating to gallery, then shut down cleanly; warm sessions skip cold-start latency on re-open
- [x] **SESSION-02**: Active generation, verification, or export is never killed silently — TTL teardown defers until `ActivityState.isIdle()` returns true; UI may show a "finishing up…" banner during this window
- [ ] **SESSION-03**: A cold-start latency indicator ("Spawning agent…") appears for the first ~2 seconds when an ACP session is being created
- [ ] **SESSION-04**: Gallery deck cards show a "warm" badge if their session is alive in the warm-idle window

### Tweaks (Deck-Authored)

- [x] **TWEAKS-01**: Viewer's Tweaks button stays disabled until the deck posts `{ type: "__edit_mode_available" }`
- [x] **TWEAKS-02**: Toggling Tweaks on posts `{ type: "__activate_edit_mode" }`; the deck renders its own controls inside the slide surface
- [x] **TWEAKS-03**: Toggling Tweaks off posts `{ type: "__deactivate_edit_mode" }`; deck hides its controls
- [x] **TWEAKS-04**: When the deck posts `{ type: "__edit_mode_set_keys", edits }`, the app merges edits into the deck's `/*EDITMODE-BEGIN*/ … /*EDITMODE-END*/` JSON block and writes the deck file back to disk so the change survives reload, export, and future sessions. Conflict policy with the agent's own `Write` tool: *best-effort + notice* — when an EDITMODE write lands, send a system message into the active ACP session ("user updated tweaks; re-read deck before next edit") and document the residual race as a v1 known limitation
- [x] **TWEAKS-05**: A deck without the Tweaks bridge keeps the button disabled and the user can still iterate via chat

### Export

- [ ] **EXPORT-01**: PPTX export is surfaced as a button in the viewer header; under the hood the agent runs the existing `/deck` export flow (no parallel implementation)
- [ ] **EXPORT-02**: On successful export, a toast announces completion and offers a "Reveal in Finder" / "Show in Explorer" action that opens the OS file manager at the exported `.pptx`

### Bootstrap

- [ ] **BOOT-01**: First launch opens a blocking bootstrap screen that runs the equivalent of `scripts/doctor.sh` and shows a per-dependency checklist with ✓/✗ status
- [ ] **BOOT-02**: For each missing dependency, bootstrap shows a one-click "Install" with the exact command/source, progress indicator, and install logs
- [ ] **BOOT-03**: Required-install order is enforced: node/npm → `npm install` → python3 → uv → `uv sync` → `uv run playwright install chromium` → optional LibreOffice
- [ ] **BOOT-04**: There is no "skip setup" path for required dependencies — app does not advance to gallery until all required checks are green
- [ ] **BOOT-05**: Returning launches re-run the checklist silently; required regressions return the user to the blocking bootstrap, optional regressions surface a non-blocking banner
- [ ] **BOOT-08**: Each dependency row in the bootstrap checklist has a "what is this?" expandable help text explaining why the dep is needed and what happens if it's missing

### Keyboard

- [x] **KBD-01**: Core keyboard shortcuts are wired: `Cmd/Ctrl+N` (new deck), `←/→` (slide nav in viewer), `F` (fullscreen present), `Esc` (exit fullscreen / dismiss modals), `Cmd/Ctrl+,` (preferences), `Cmd/Ctrl+B` (back to gallery)

## v2 Requirements

Deferred to a future release. Tracked but not in v1 roadmap.

### Chat

- **CHAT-V2-01**: Message edit/retry — pending verification that `@agentclientprotocol/claude-agent-acp` exposes the capability for external agents (Zed's own docs warn it's typically unavailable for external agents)
- **CHAT-V2-02**: Code syntax highlighting in assistant messages (Shiki / starry-night)
- **CHAT-V2-03**: Conversation export (chat-to-markdown)
- **CHAT-V2-04**: Session status indicator (model name, live activity dot)

### Gallery

- **GALLERY-V2-01**: Search and sort controls (trigger: user has >10 decks)
- **GALLERY-V2-02**: Folder / tag organization
- **GALLERY-V2-03**: Drag-import for existing decks

### Viewer

- **VIEWER-V2-01**: Stale-state indicator if WebSocket drops
- **VIEWER-V2-02**: Slide thumbnail strip (always-visible scrubber)
- **VIEWER-V2-03**: Zoom controls

### Bootstrap

- **BOOT-V2-01**: Estimated install time per dependency
- **BOOT-V2-02**: Idempotent retry-after-failure with delta install logs

### App Shell

- **SHELL-V2-01**: Full app menu bar (File / Edit / View / Window / Help)
- **SHELL-V2-02**: Multi-window (open multiple decks side-by-side)

### Export

- **EXPORT-V2-01**: In-progress percentage feedback during export (chat already shows tool progress; this is a viewer-level mirror)
- **EXPORT-V2-02**: Export failure surface with retry + log download

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
|---------|--------|
| Multi-user / cloud sync of decks | Local-only product per PRD §5; would change data model + threat surface |
| Real-time collaboration on a single deck | Same reason; not required for solo authoring |
| Custom agent backends | Only vanilla Claude Code via ACP per PRD §5; preserves "every skill works unchanged" guarantee |
| Mobile | Desktop authoring tool; mobile would require a different rendering pipeline |
| Bundling Python or Node runtimes | Install, don't ship per PRD §5; keeps installer small + avoids cross-platform binary maintenance |
| Viewer-chrome customization controls (notes pane size, thumbnail strip density, wallpaper, glass blur) | v1 Tweaks surface is only deck-authored variants per PRD §6.7; the visual prototype's tweaks panel is a sketch, not v1 product behavior |
| Replacing or rewriting `/deck`, the verifier subagent, or the PPTX export script | Per PRD §5; the desktop app is a shell, not a fork |
| Workspace switching across multiple repos | v1 pinned to one workspace per PRD §6.3 |
| Separate app account / auth | Inherits user's existing Claude Code / ACP adapter auth per PRD §6.5 |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| BOOT-06 | Phase 1 | Pending |
| BOOT-07 | Phase 1 | Pending |
| SHELL-01 | Phase 1 | Pending |
| ACP-01 | Phase 2 | Verified |
| ACP-02 | Phase 2 | Verified |
| ACP-03 | Phase 2 | Verified |
| ACP-04 | Phase 2 | Verified |
| ACP-05 | Phase 2 | Verified |
| ACP-06 | Phase 2 | Verified |
| VIEWER-01 | Phase 2 | Verified |
| VIEWER-02 | Phase 2 | Verified |
| LIVE-01 | Phase 2 | Verified |
| LIVE-02 | Phase 2 | Verified |
| SESSION-01 | Phase 2 | Verified |
| SESSION-02 | Phase 2 | Verified |
| BOOT-01 | Phase 3 | Pending |
| BOOT-02 | Phase 3 | Pending |
| BOOT-03 | Phase 3 | Pending |
| BOOT-04 | Phase 3 | Pending |
| BOOT-05 | Phase 3 | Pending |
| BOOT-08 | Phase 3 | Pending |
| SHELL-02 | Phase 3 | Pending |
| SHELL-03 | Phase 3 | Pending |
| GALLERY-01 | Phase 3 | Pending |
| GALLERY-02 | Phase 3 | Pending |
| NEW-01 | Phase 3 | Pending |
| NEW-02 | Phase 3 | Pending |
| COMPOSER-01 | Phase 3 | Pending |
| COMPOSER-02 | Phase 3 | Pending |
| WORKSPACE-01 | Phase 3 | Pending |
| WORKSPACE-03 | Phase 3 | Pending |
| VIEWER-03 | Phase 3 | Pending |
| VIEWER-04 | Phase 3 | Pending |
| SESSION-03 | Phase 3 | Pending |
| SESSION-04 | Phase 3 | Pending |
| WORKSPACE-02 | Phase 4 | Pending |
| CHAT-01 | Phase 4 | Implemented (04-07) |
| CHAT-02 | Phase 4 | Pending |
| CHAT-03 | Phase 4 | Pending |
| CHAT-04 | Phase 4 | Pending |
| ITERATE-01 | Phase 4 | Pending |
| TWEAKS-01 | Phase 4 | Implemented (04-04) |
| TWEAKS-02 | Phase 4 | Implemented (04-04) |
| TWEAKS-03 | Phase 4 | Implemented (04-04) |
| TWEAKS-04 | Phase 4 | Implemented (04-04) |
| TWEAKS-05 | Phase 4 | Implemented (04-04) |
| OPEN-01 | Phase 4 | Implemented (04-07) |
| OPEN-02 | Phase 4 | Pending |
| EXPORT-01 | Phase 4 | Pending |
| EXPORT-02 | Phase 4 | Pending |
| KBD-01 | Phase 4 | Implemented (04-06) |

**Coverage:**
- v1 requirements: 50 total
- Mapped to phases: 50
- Unmapped: 0 ✓

## Validated (carried from existing CLI workflow)

Inferred from existing codebase per `.planning/codebase/ARCHITECTURE.md` and noted here for traceability. These are load-bearing capabilities the desktop shell wraps but does not replace. See PROJECT.md `Validated` section for descriptions.

- ✓ DECK-CLI-01..10 — `/deck` slash command, slide-verifier subagent, `<deck-stage>` Web Component, presenter viewer + Tweaks bridge, screenshot-mode PPTX export, editable PPTX skill, doctor.sh, speaker-notes JSON contract, EDITMODE block convention

---
*Requirements defined: 2026-04-26*
*Last updated: 2026-04-26 after initial definition (folded in 6 high-severity research-surfaced gaps)*
