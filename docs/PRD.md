# PRD — claude-pptx-design Desktop App

> Status: draft · Owner: TBD · Last updated: 2026-04-26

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
(ACP)](https://zed.dev/acp) using the `claude-code-acp` adapter, so every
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
   - **Right:** live preview of the current deck rendered via
     `assets/viewer.html`, with slide picker, presenter notes, and the
     existing "Tweaks" affordance for targeted edits.

4. **Live deck reload.** When the agent writes or modifies
   `output/<slug>/presentation.html`, the viewer auto-reloads (or
   re-renders the affected slide) without user action. Selecting a slide
   in the picker scrolls/cues the viewer to that slide.

5. **Conversational iteration in-place.** User keeps talking to the agent
   in the left pane to request changes ("make slide 4 less dense", "swap
   the palette to something warmer") and sees the result on the right.
   No window swap, no terminal, no manual reload.

6. **Dependency bootstrap on first launch.** App ships with no bundled
   runtimes. On launch it inspects the system for `node`, `python3`,
   `uv`, Playwright + Chromium, LibreOffice, etc. (the existing
   `scripts/doctor.sh` is the source of truth for the checklist).
   Anything missing is installed via a guided installer flow that
   downloads from the network. Python deps are managed with `uv` into a
   project-local venv (`.venv/`); the app sources that venv when
   spawning Python subprocesses (verifier, markitdown, etc.) so the
   user never touches activation manually.

7. **Vanilla Claude Code under the hood.** Agent communication uses
   `@zed-industries/claude-code-acp` over stdio JSON-RPC. The app does
   not fork, patch, or wrap Claude Code — it spawns it. Skills,
   permissions (`.claude/settings.json`), subagents, and slash commands
   work identically to running `claude` in a terminal.

8. **PPTX export passthrough.** Existing `scripts/export_pptx.mjs` and
   the `pptx` skill remain the export path. The app surfaces export as a
   button/affordance in the viewer header; under the hood the agent runs
   the same flow it does today.

## 2. UX flows

### 2.1 First launch
1. App opens to a **bootstrap screen** that runs the equivalent of
   `scripts/doctor.sh` and shows a per-dependency checklist (✓ / ✗).
2. For each missing dependency, the user sees a one-click "Install"
   action with a progress indicator. Order matters: `node` → `python3`
   → `uv` → `uv sync` (creates `.venv/`) → `playwright install chromium`
   → optional LibreOffice.
3. When the checklist is green, the app advances to the gallery.

### 2.2 Returning launch
1. App runs the same checklist silently. If anything regressed (e.g.
   user uninstalled Chromium), it surfaces a non-blocking banner and
   offers re-install. Otherwise it goes straight to the gallery.
2. App ensures `.venv/` is healthy (`uv sync` if `pyproject.toml`
   changed) before activating any agent session.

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
2. App spawns a fresh Claude Code session. (Open question: do we
   preserve / resume prior chat history per deck? See §6.)
3. User can immediately ask for changes.

### 2.5 Switching decks
- "Back to gallery" control returns to the gallery without killing the
  current ACP session immediately — session is held briefly so the user
  can pop back in. (Open question: session lifetime policy. See §6.)

## 3. Architecture

### 3.1 Shell
- **TypeScript frontend** (React + Vite, or similar) is the starting
  point. Everything renderer-side is web tech.
- **Desktop wrapper** is leaning **Electron** over Tauri, primarily for
  Chromium rendering consistency with how decks are designed/previewed
  in the browser. Tauri's per-platform webviews (WKWebView, WebView2)
  introduce rendering drift that hurts the core "what you see is what
  you'll present" promise. Decision deferred until first viewer
  prototype is rendering real decks.

### 3.2 Agent transport
- `@zed-industries/claude-code-acp` spawned as a child process from
  the Electron main process.
- JSON-RPC over stdio bridged to the renderer via Electron IPC.
- One ACP session per active deck. Session lifecycle owned by main.

### 3.3 Viewer transport
- Slides served via a localhost-only HTTP server (random port) spawned
  by main, rooted at `output/`. This avoids `file://` CORS issues with
  fonts, ES modules, and `fetch` inside `viewer.html`.
- Live-reload via a WebSocket (or SSE) on the same server: a file
  watcher on `output/<slug>/` pushes change events to the viewer iframe.

### 3.4 Python subprocess management
- `uv` is the canonical Python toolchain. App invokes `uv run <script>`
  for verifier and other Python work — no manual venv activation, `uv`
  resolves the project venv automatically.
- App is responsible for ensuring `uv sync` has run successfully before
  any Python subprocess is spawned.

## 4. Dependency bootstrap (detail)

The app does **not** bundle runtimes. The installer is a guided
network-fetch flow:

| Dep | Detection | Install strategy |
|---|---|---|
| `node` (≥20) | `node --version` | Platform installer (mac: brew or official .pkg; win: winget or .msi). |
| `python3` (≥3.10) | `python3 --version` | Platform installer (mac: official .pkg; win: official installer). |
| `uv` | `uv --version` | Official install script (`curl -LsSf https://astral.sh/uv/install.sh \| sh`) or platform installer. |
| Project Python venv | presence of `.venv/`, lockfile in sync | `uv sync` in repo root. |
| Playwright Chromium | `python3 -c "from playwright.sync_api import …"` exec path check | `uv run playwright install chromium`. |
| `pptxgenjs`, `playwright` (node) | `node_modules/` check | `npm install` in repo root. |
| LibreOffice (optional, for PDF) | `soffice --version` | Platform installer; skippable. |

Detection logic and install commands should reuse / extend
`scripts/doctor.sh` rather than fork its checklist.

## 5. Out of scope (v1)

- Multi-user / cloud sync of decks.
- Real-time collaboration on a single deck.
- Custom agent backends (only vanilla Claude Code via ACP).
- Mobile.
- Bundling Python or Node runtimes (explicitly: we install, we don't
  ship).
- Replacing or rewriting any part of the `/deck` workflow, the
  verifier subagent, or the PPTX export script.

## 6. Open questions

1. **Per-deck chat history persistence.** Does opening an existing deck
   resume the prior ACP session transcript, or start fresh? If
   resume: where do we persist transcripts, and how do we handle
   Claude Code's own session model?
2. **ACP session lifetime when navigating to gallery.** Kill on leave,
   keep warm with a TTL, or keep until app quit?
3. **Project root model.** Is the app pinned to one repo (the user's
   clone of `claude-pptx-design`), or can it manage multiple
   "workspaces"? v1 assumption: single workspace = the install
   directory.
4. **Where decks live.** Stay in `output/<slug>/` (current convention),
   or move to a per-user app-data directory? Affects the gallery
   scanner and the PPTX export paths.
5. **Auth / API key handling.** Claude Code today uses the user's
   existing `claude` auth. Does the app inherit that, or surface a
   first-run sign-in?
6. **Tauri vs Electron — final call.** Revisit after the viewer
   prototype renders a real deck and we can A/B fidelity.
7. **Tweaks UI parity.** The reference screenshot shows a "Tweaks"
   button on the viewer that opens a targeted-edit composer. Is that
   a v1 feature, or do we ship with chat-only edits and add Tweaks
   later?

## 7. Success criteria (v1)

- A new user can install the app, complete bootstrap, and ship a
  finished deck (HTML + PPTX) without ever opening a terminal.
- An existing repo user gets the same `/deck` output they get today —
  no quality regression vs. CLI workflow.
- Deck preview reflects agent edits within ~1s of file write.
