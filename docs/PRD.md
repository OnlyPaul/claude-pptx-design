# PRD — claude-pptx-design Desktop App

> Status: draft · Owner: TBD · Last updated: 2026-04-26
>
> **Adapter rename (2026-04-26):** All references to
> `@zed-industries/claude-code-acp` have been updated to
> `@agentclientprotocol/claude-agent-acp`. The original Zed-namespaced
> package was deprecated on npm with the message "This package has been
> renamed to @agentclientprotocol/claude-agent-acp. Please migrate to
> continue receiving updates." The bin name also changed from
> `claude-code-acp` to `claude-agent-acp`. v1 targets the new package.

## 1. Product

A desktop app that turns the existing `claude-pptx-design` repo — a Claude
Code workflow for designing 1920×1080 HTML slide decks and exporting them
to PowerPoint — into a first-class GUI experience.

Today, the workflow lives in a terminal: the user runs `claude` in the
repo, types `/deck …`, and watches Claude generate, verify, and export a
deck while flipping between the terminal and a browser tab. The desktop
app collapses that loop into a single window: a gallery of presentations,
a chat panel to talk to the agent, and a live viewer of the slide being
worked on — with no window swapping and no terminal required.

The agent is **vanilla Claude Code**. The app does not embed a custom
agent or re-implement the `/deck` workflow. It speaks to a locally-spawned
Claude Code process via the [Agent Client Protocol
(ACP)](https://zed.dev/acp) using the `claude-agent-acp` adapter
(`@agentclientprotocol/claude-agent-acp`), so every
skill, slash command, and verifier subagent in the repo continues to work
unchanged. The app is, in effect, an ACP-native UI shell over the existing
CLI workflow.

### Core features

1. **Gallery / home screen.** Landing surface lists existing
   presentations (read from `output/<slug>/`) with thumbnails and last-edited
   timestamps. Two primary actions: *Open existing* or *Create new*. User
   can return to the gallery at any time to switch decks.

2. **New-presentation prompt.** "Create new" opens a Claude-style
   first-message composer ("What do you want to present?"). Submitting it
   spawns an ACP session whose **first user message is `/deck <user
   prompt>`**, kicking off the canonical deck workflow without the user
   needing to know the slash command exists.

3. **Split workspace: chat (left) + viewer (right).** While a deck is
   active, the window is a two-pane layout modeled on claude.ai/design:
   - **Left:** streaming chat with the agent — user messages, assistant
     reasoning/output, tool calls, file artifacts.
   - **Right:** live preview of the current deck, following the contract in
     `assets/viewer.html`: deck iframe, slide navigation, presenter notes,
     fullscreen presentation, and a deck-side **Tweaks** bridge.

4. **Live deck reload.** When the agent writes or modifies
   `output/<slug>/presentation.html`, the viewer auto-reloads (or
   re-renders the affected slide) without user action. Selecting a slide
   in the picker scrolls/cues the viewer to that slide.

5. **Conversational iteration in-place.** User keeps talking to the agent
   in the left pane to request changes ("make slide 4 less dense", "swap
   the palette to something warmer") and sees the result on the right.
   No window swap, no terminal, no manual reload.

6. **Dependency bootstrap on first launch.** App ships with no bundled
   runtimes. On launch it inspects the system for `node`, `npm`,
   `python3`, `uv`, the project `.venv/`, Python Playwright + Chromium,
   Node dependencies, markitdown, and optional LibreOffice. v1 includes a
   repo tooling upgrade to add `pyproject.toml`/`uv.lock` and update
   `scripts/doctor.sh` so `uv` is the source of truth for Python
   dependency health. The app is not functional until required
   dependencies are healthy, so setup is blocking rather than skippable.

7. **Vanilla Claude Code under the hood.** Agent communication uses
   `@agentclientprotocol/claude-agent-acp` over stdio JSON-RPC. The app does
   not fork, patch, or wrap Claude Code — it spawns it. Skills,
   permissions (`.claude/settings.json`), subagents, and slash commands
   work identically to running `claude` in a terminal.

8. **PPTX export passthrough.** Existing `scripts/export_pptx.mjs` and
   the `pptx` skill remain the export path. The app surfaces export as a
   button/affordance in the viewer header; under the hood the agent runs
   the same flow it does today.

9. **Real deck Tweaks.** Tweaks are not viewer chrome controls. They are
   deck-authored controls rendered inside the deck iframe. The app acts as
   the host for the existing postMessage protocol:
   `__edit_mode_available`, `__activate_edit_mode`,
   `__deactivate_edit_mode`, and `__edit_mode_set_keys`. The Tweaks button
   stays disabled until the deck announces availability. When the user
   changes a tweak, the app persists the edit back into the deck's
   `/*EDITMODE-BEGIN*/ ... /*EDITMODE-END*/` JSON block so the change
   survives reload, export, and future sessions.

## 2. UX flows

### 2.1 First launch
1. App opens to a **bootstrap screen** that runs the equivalent of
   `scripts/doctor.sh` and shows a per-dependency checklist (✓ / ✗).
2. For each missing dependency, the user sees a one-click "Install"
   action with the exact command/source, a progress indicator, and
   install logs. Order matters: `node`/`npm` → `npm install` →
   `python3` → `uv` → `uv sync` (creates/repairs `.venv/`) →
   `uv run playwright install chromium` → optional LibreOffice.
3. There is no "skip setup" path. When all required checks are green,
   the app advances to the gallery.

### 2.2 Returning launch
1. App runs the same checklist silently. If anything regressed (e.g.
   user uninstalled Chromium), it returns to the blocking bootstrap
   screen for required dependencies. Optional dependency regressions
   (LibreOffice) may be shown as a non-blocking banner.
2. The app does not activate any agent session until required
   dependencies are healthy.

### 2.3 New deck
1. Gallery → "Create new" → first-message composer.
2. User types intent ("a 10-slide pitch about our new analytics
   product, exec audience, crisp tone").
3. App spawns Claude Code via ACP, sends `/deck <intent>` as message 1.
4. View transitions to split workspace. Chat streams; viewer is empty
   until first `presentation.html` write, then loads it.

### 2.4 Existing deck
1. Gallery → click a card → split workspace opens with the deck loaded
   in the viewer.
2. App spawns a fresh Claude Code session and sends a deck-context
   handoff: workspace root, deck path, known artifacts, and instruction
   to inspect the existing deck before editing.
3. App displays the persisted per-deck transcript for continuity, even
   though the underlying ACP session is fresh.
4. User can immediately ask for changes.

### 2.5 Switching decks
- "Back to gallery" control returns to the gallery without killing the
  current ACP session immediately. Idle sessions are kept warm for a
  short TTL so the user can pop back in, then shut down cleanly. Active
  generation, verification, or export is never killed silently.

### 2.6 Tweaks
1. Viewer loads a deck with its Tweaks button disabled.
2. If the deck posts `{ type: "__edit_mode_available" }`, the button
   becomes enabled.
3. User toggles Tweaks on. App posts
   `{ type: "__activate_edit_mode" }` to the deck iframe.
4. The deck renders its own Tweaks UI inside the slide/deck surface.
   Typical controls are theme, accent, density, layout variant, chart
   style, image treatment, or other deck-specific design switches.
5. When the deck posts `{ type: "__edit_mode_set_keys", edits }`, the
   app merges the edits into the deck's marked `EDITMODE` JSON block and
   writes the deck file back to disk.
6. User toggles Tweaks off. App posts
   `{ type: "__deactivate_edit_mode" }`; the deck hides its controls.
7. If a deck has no Tweaks bridge, the button remains disabled and the
   user can still iterate through chat.

## 3. Architecture

### 3.1 Shell
- **TypeScript frontend** (React + Vite, or similar) is the starting
  point. Everything renderer-side is web tech.
- **Desktop wrapper** is **Electron**, primarily for Chromium rendering
  consistency with how decks are designed/previewed in the browser.
  Tauri's per-platform webviews (WKWebView, WebView2) introduce rendering
  drift that hurts the core "what you see is what you'll present"
  promise.

### 3.2 Agent transport
- `@agentclientprotocol/claude-agent-acp` (bin: `claude-agent-acp`)
  spawned as a child process from the Electron main process.
- JSON-RPC over stdio bridged to the renderer via Electron IPC.
- One ACP session per active deck. Session lifecycle owned by main.
- Opening an existing deck starts a fresh ACP session with an explicit
  deck-context handoff, while the renderer may show persisted per-deck
  transcript history for continuity.

### 3.3 Viewer transport
- Slides served via a localhost-only HTTP server (random port) spawned
  by main, rooted at `output/`. This avoids `file://` CORS issues with
  fonts, ES modules, and `fetch` inside `viewer.html`.
- Live-reload via a WebSocket (or SSE) on the same server: a file
  watcher on `output/<slug>/` pushes change events to the viewer iframe.
- The app implements the same Tweaks host protocol as `assets/viewer.html`.
  Unlike the standalone viewer, the desktop app can persist tweak edits
  back to disk by rewriting the marked `EDITMODE` JSON block in the deck.

### 3.4 Python subprocess management
- `uv` is the canonical Python toolchain for v1. The repo adds
  `pyproject.toml` and `uv.lock` for Python dependencies such as
  Playwright and markitdown.
- App invokes Python tooling through `uv run <script>` or equivalent
  project-local commands, so the verifier and related Python subprocesses
  run inside the managed `.venv/` without manual activation.
- App ensures `uv sync` has completed successfully before activating any
  agent session or Python subprocess.

## 4. Dependency bootstrap (detail)

The app does **not** bundle runtimes. The installer is a guided
network-fetch flow:

| Dep | Detection | Install strategy |
|---|---|---|
| `node` (≥20) | `node --version` | Platform installer (mac: brew or official .pkg; win: winget or .msi). |
| `npm` | `npm --version` | Bundled with Node; repair by reinstalling Node. |
| `python3` (≥3.10) | `python3 --version` | Platform installer (mac: official .pkg; win: official installer). |
| `uv` | `uv --version` | Platform installer or official install script. |
| Project Python venv | `.venv/` present and `uv sync --locked` succeeds | `uv sync` in repo root. |
| Python Playwright | `uv run python -c "import playwright"` | Managed by `uv sync`. |
| markitdown | `uv run python -c "import markitdown"` | Managed by `uv sync`. |
| Playwright Chromium | `uv run python -c "from playwright.sync_api import …"` exec path check | `uv run playwright install chromium`. |
| `pptxgenjs`, `playwright` (node) | `node_modules/` check | `npm install` in repo root. |
| LibreOffice (optional, for PDF) | `soffice --version` | Platform installer; skippable. |

Detection logic and install commands should reuse / extend
`scripts/doctor.sh` rather than fork its checklist. As part of v1,
`scripts/doctor.sh` must be updated from `pip3` checks to `uv`/`.venv`
checks.

## 5. Out of scope (v1)

- Multi-user / cloud sync of decks.
- Real-time collaboration on a single deck.
- Custom agent backends (only vanilla Claude Code via ACP).
- Mobile.
- Bundling Python or Node runtimes (explicitly: we install, we don't
  ship).
- Viewer-chrome customization controls (notes pane size, thumbnail strip
  density, wallpaper, glass blur, etc.). The v1 Tweaks surface is only
  for deck-authored slide/deck variants.
- Replacing or rewriting any part of the `/deck` workflow, the
  verifier subagent, or the PPTX export script.

## 6. Resolved v1 decisions

1. **Per-deck chat history persistence.** The app persists and displays
   per-deck transcript history for continuity, but each opened deck uses a
   fresh ACP session with an explicit deck-context handoff.
2. **ACP session lifetime when navigating to gallery.** Keep sessions
   warm for a short idle TTL, then shut them down cleanly. Never silently
   kill active generation, verification, or export.
3. **Project root model.** v1 is pinned to one workspace: the app's
   installed `claude-pptx-design` repo.
4. **Where decks live.** v1 keeps the existing `output/<slug>/`
   convention.
5. **Auth / API key handling.** v1 inherits the user's existing
   Claude Code / ACP adapter auth. First run diagnoses missing auth and
   explains how to fix it; it does not invent a separate app account.
6. **Desktop wrapper.** v1 uses Electron for Chromium rendering fidelity.
7. **Tweaks.** v1 supports real deck-side Tweaks via the
   `assets/viewer.html` postMessage protocol. It does not ship
   viewer-chrome tweak controls.
8. **Python dependency management.** v1 uses `uv`, with repo-level
   `pyproject.toml`, `uv.lock`, and `.venv/` bootstrap.

## 7. Success criteria (v1)

- A new user can install the app, complete bootstrap, and ship a
  finished deck (HTML + PPTX) without ever opening a terminal.
- An existing repo user gets the same `/deck` output they get today —
  no quality regression vs. CLI workflow.
- Deck preview reflects agent edits within ~1s of file write.
- A deck that registers the Tweaks bridge enables the Tweaks button,
  renders deck-authored controls inside the iframe, and persists edits to
  the deck's marked `EDITMODE` JSON block.
- Python dependencies are installed and verified through `uv`, and app
  subprocesses run against the project-local `.venv/`.
- If a required dependency is missing, the app blocks on bootstrap and
  gives the user an explicit install/repair path.

## 8. References

- [README.md](../README.md) — current terminal workflow, repo layout,
  `/deck` usage, viewer usage, and export modes.
- [assets/viewer.html](../assets/viewer.html) — source of truth for
  presenter viewer behavior, speaker notes, fullscreen mode, and the
  deck-side Tweaks postMessage bridge.
- [docs/claude-design-slide-deck-workflow.md](claude-design-slide-deck-workflow.md)
  — reference notes on the Claude Design deck workflow, `<deck-stage>`,
  speaker notes, verifier loop, export behavior, and tweakable outputs.
- [docs/Claude-Design-Sys-Prompt.txt](Claude-Design-Sys-Prompt.txt) —
  reference for deck-generation expectations and the `EDITMODE` Tweaks
  protocol.
- [assets/template.html](../assets/template.html) — canonical HTML deck
  scaffold.
- [assets/deck-stage.js](../assets/deck-stage.js) — fixed 1920×1080 deck
  stage Web Component used by generated decks.
- [scripts/doctor.sh](../scripts/doctor.sh) — current environment
  checklist; must be extended for `uv` in v1.
- [scripts/verify.py](../scripts/verify.py) — headless Chromium verifier
  used by the workflow.
- [scripts/export_pptx.mjs](../scripts/export_pptx.mjs) — screenshot-mode
  PPTX export path.
- [design/app.html](../design/app.html) — visual prototype for the app
  shell, useful for broad layout direction only; its viewer-chrome Tweaks
  controls are not the v1 product behavior.
