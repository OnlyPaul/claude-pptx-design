# Feature Research — claude-pptx-design Desktop App

**Domain:** Electron desktop shell / AI agent chat + live document preview / presentation authoring
**Researched:** 2026-04-26
**Confidence:** HIGH

---

## Reference Products Studied

| Product | Relevance |
|---------|-----------|
| **Zed agent panel + ACP** (zed.dev) | Direct protocol ancestor; defines how ACP host panels surface streaming, tool calls, thread management for external agents like Claude Code |
| **Claude Desktop** (claude.ai/download) | Closest spiritual sibling — sessions, multi-pane, quick-entry; April 2026 redesign added multi-session sidebar, integrated terminal, expanded preview pane |
| **claude.ai/design** | Canonical chat-left + live-canvas-right split; inline Tweaks; deck/slide export; version management — the product we most resemble at the UX layer |
| **ChatGPT Desktop** (OpenAI) | Table-stakes bar for desktop AI apps: keyboard shortcut access, screenshot ingestion, voice, cross-device sync |
| **Continue.dev** | In-IDE agent panel; tool-call permission flow, AST-based apply, "ask before tool use" pattern |
| **Cursor 3 Agents Window** | Multi-agent tiled layout, follow-agent file tracking, cloud-to-local session handoff — sets expectations for session management polish |
| **Lovable / v0.dev** | Chat + live-preview side-by-side; checkpoint/revert, flicker-free single-refresh-per-update, plan mode before first code write |

---

## Feature Landscape

### 1. Gallery / Home Screen

| Feature | TYPE | COMPLEXITY | COVERAGE | Notes |
|---------|------|------------|----------|-------|
| List decks from `output/<slug>/` with title + last-edited timestamp | Table stakes | Low | ✓ in PRD (GALLERY-01) | Core requirement |
| Stacked / fanned thumbnail preview per deck card | Table stakes | Low | ✓ in PRD (implicit in GALLERY-01) | Design prototype shows fan-on-hover pattern |
| "New presentation" primary CTA | Table stakes | Low | ✓ in PRD (GALLERY-02) | |
| "Open existing" deck action | Table stakes | Low | ✓ in PRD (GALLERY-02) | |
| Text search by slug, title, or design system path | Table stakes | Low | ⚠ partial — prototype shows it; PRD silent | Gallery.jsx has a search input; PRD does not call it out as a requirement. **Gap: should be explicit.** |
| Filter tabs (All / Recent / Has design system / With speaker notes) | Differentiator | Low | ⚠ partial — prototype only | Gallery.jsx implements; PRD does not mention. Nice continuity signal for power users. |
| Deck metadata chips: slide count, speaker notes flag, design system | Differentiator | Low | ⚠ partial — prototype only | Low-effort, high-clarity; PRD mentions timestamps but not these chips. |
| Empty state for zero decks ("No presentations yet") with create CTA | Table stakes | Low | ✗ missing from PRD | Standard empty-state hygiene; **gap**. |
| Non-blocking health/optional-dep regression banner | Table stakes | Low | ✓ in PRD (BOOT-05) | Gallery.jsx shows amber chip + "Re-run check" button |
| Drag-and-drop import of an existing `output/<slug>/` folder | Anti-feature | Med | ✗ missing from PRD | v1 is pinned to one workspace; drag-import would require multi-workspace support (out of scope per PRD §5/§6.3). Defer to v2. |
| Folder / tag organization of decks | Anti-feature | Med | ✗ missing from PRD | Adds a data layer (tags DB or sidecar files) that conflicts with the filesystem-as-truth model. User's OS filesystem already handles folders. Defer to v2. |
| Sort options (name / date / slide count) | Differentiator | Low | ✗ missing from PRD | Worth adding — "Recent" filter is a partial substitute. **Gap: low-effort but not called out.** |

---

### 2. New-Deck Composer

| Feature | TYPE | COMPLEXITY | COVERAGE | Notes |
|---------|------|------------|----------|-------|
| Full-screen first-message composer with "What do you want to present?" heading | Table stakes | Low | ✓ in PRD (NEW-01) | |
| Auto-prepend `/deck` — user never types the slash command | Differentiator | Low | ✓ in PRD (NEW-02) | Key UX decision: abstracts slash syntax |
| Live command preview ("First message to Claude Code: `/deck …`") | Differentiator | Low | ⚠ partial — prototype only | composer.jsx shows this well. PRD does not specify it but it directly reinforces the "no terminal" promise. **Should be in PRD.** |
| Prompt starter suggestions (4 example briefs in 2-column grid) | Table stakes | Low | ⚠ partial — prototype only | claude.ai/design and Lovable both show starter prompts. PRD silent. |
| Speaker-notes flag toggle (Auto / On / Off) inline in composer | Differentiator | Low | ⚠ partial — prototype only | composer.jsx implements; PRD silent. Reduces first-session iteration. **Gap: low-effort, high value.** |
| "Attach design system" affordance (file picker for `.md` design specs) | Differentiator | Med | ⚠ partial — prototype shows button | PRD mentions attachments in chat pane implicitly (WORKSPACE-02). First-message attachment is not called out. |
| Keyboard shortcut: Cmd+Enter / Ctrl+Enter to submit | Table stakes | Low | ⚠ partial — prototype only | composer.jsx wires this; PRD silent. |
| Prompt history / recent briefs dropdown | Differentiator | Low | ✗ missing from PRD | Cursor and Claude Desktop both offer recent threads/sessions. **Gap: worth noting for v1.x.** |
| Back to gallery from composer without creating a session | Table stakes | Low | ✓ in PRD (GALLERY-02, implied) | composer.jsx has "Library" back button |

---

### 3. Chat Pane

| Feature | TYPE | COMPLEXITY | COVERAGE | Notes |
|---------|------|------------|----------|-------|
| User message bubbles (right-aligned, dark background) | Table stakes | Low | ✓ in PRD (WORKSPACE-02) | |
| Assistant text responses with markdown rendering | Table stakes | Low | ✓ in PRD (WORKSPACE-02) | |
| Streaming token-by-token output with visible thinking indicator (spinner + italic text) | Table stakes | Med | ✓ in PRD (WORKSPACE-02) | Matches Zed agent panel behavior; chat.jsx shows spinning sparkle |
| Tool call display: Read, Edit, Write shown inline with filename + patch stats | Table stakes | Med | ✓ in PRD (WORKSPACE-02) | chat.jsx models this; key to transparency |
| Subagent spawn/result display (slide-verifier, pass/fail badge) | Differentiator | Med | ✓ in PRD (WORKSPACE-02 implies tool calls) | chat.jsx shows subagent cards in accent color with status dot. PRD says "tool calls" — subagent cards are a refinement. |
| File artifact reference row (modified file, timestamp) | Table stakes | Low | ✓ in PRD (WORKSPACE-02) | |
| Auto-scroll to bottom on new content; user scroll pauses auto-scroll | Table stakes | Low | ⚠ partial — prototype shows scrollRef; PRD silent on behavior | **Gap: standard chat behavior not specified in PRD.** Lovable and Claude Desktop both implement this. |
| "Back to gallery" button in chat pane header | Table stakes | Low | ✓ in PRD (GALLERY-02, SESSION-01) | |
| Deck name / session status indicator in chat header (ACP + model label, green dot for live) | Table stakes | Low | ⚠ partial — prototype shows this; PRD silent | chat.jsx shows "ACP · claude-sonnet-4-5" + green status dot. PRD does not specify. **Gap.** |
| Copy message to clipboard | Table stakes | Low | ✗ missing from PRD | Expected by users of any AI chat. **Gap: should be in PRD.** |
| Message edit + retry | Table stakes | Med | ✗ missing from PRD | Zed agent panel, Claude Desktop both support edit-and-resubmit. **Notable gap.** Note: Zed docs say edit/retry is NOT available for external ACP agents — this may be an ACP protocol limitation to investigate before committing. |
| Stop / interrupt generation button | Table stakes | Low | ✗ missing from PRD | Zed agent panel has explicit stop. **Gap: needs PRD callout, especially since SESSION-02 protects active generation.** |
| Attach file in chat (inline, for iteration) | Differentiator | Med | ⚠ partial — chat.jsx shows paperclip icon; PRD silent | Useful for "apply this screenshot to slide 4" — maps to existing Claude Code file context. |
| Slash-command discovery / command palette | Differentiator | Med | ✗ missing from PRD | Zed and Continue.dev both expose `/` to surface available commands. For this app the main slash command is `/deck` (hidden), but other skills may be valuable. **Gap: consider for v1.x.** |
| Per-deck persisted transcript (read-only display of prior conversation) | Table stakes | Med | ✓ in PRD (OPEN-02) | |
| "Cold start vs warm session" indicator in header | Differentiator | Low | ✓ in PRD (SESSION-01, implied by status dot) | |
| Conversation export (copy full thread as Markdown / text) | Differentiator | Low | ✗ missing from PRD | Claude Desktop supports this. **Gap: low-effort; useful for docs.** |
| Code block syntax highlighting inside assistant messages | Table stakes | Low | ✗ missing from PRD | Standard expectation. **Gap.** |

---

### 4. Viewer Pane

| Feature | TYPE | COMPLEXITY | COVERAGE | Notes |
|---------|------|------------|----------|-------|
| Embedded deck iframe served from localhost HTTP server | Table stakes | Med | ✓ in PRD (VIEWER-01) | Required to avoid `file://` CORS |
| 1920×1080 slide canvas scaled to fit the viewer pane (ResizeObserver) | Table stakes | Med | ✓ in PRD (WORKSPACE-03) | viewer.jsx shows the scale math |
| Slide navigation: prev/next buttons + current/total indicator | Table stakes | Low | ✓ in PRD (WORKSPACE-03, LIVE-02) | |
| Slide thumbnail strip (horizontal scroll, active highlight) | Table stakes | Low | ✓ in PRD (WORKSPACE-03) | viewer.jsx bottom strip |
| Click thumbnail to jump to slide | Table stakes | Low | ✓ in PRD (LIVE-02) | |
| Speaker notes side pane (toggleable) | Table stakes | Low | ✓ in PRD (WORKSPACE-03) | viewer.jsx shows notes pane |
| Fullscreen present mode (F key or "Present" button) | Table stakes | Low | ✓ in PRD (WORKSPACE-03) | DECK-CLI-04 covers existing viewer behavior |
| Tweaks button: disabled until deck posts `__edit_mode_available` | Table stakes | Low | ✓ in PRD (TWEAKS-01) | |
| Deck path breadcrumb in viewer header | Table stakes | Low | ⚠ partial — prototype only; PRD silent | Small but expected for orientation |
| Live-reload flash / "reloaded" chip on file change | Differentiator | Low | ⚠ partial — prototype shows; PRD silent on visual feedback | viewer.jsx shows flash bloom + chip. PRD specifies reload within ~1s (LIVE-01) but not the visual affordance. |
| Loading / empty state while deck not yet generated | Table stakes | Low | ✗ missing from PRD | First-time-create: viewer is empty until first `presentation.html` write. PRD 2.3 mentions it textually but has no requirement. **Gap: needs explicit loading + empty state spec.** |
| Error state if deck HTML fails to load | Table stakes | Low | ✗ missing from PRD | If the file is malformed or server errors, the iframe shows nothing. **Gap.** |
| Zoom control (manual in/out) | Anti-feature | Low | ✗ missing from PRD | The 1920×1080-to-fit-pane scaling is automatic. A manual zoom breaks the "what you see is what you'll present" promise. Anti-feature: adds complexity, undermines the fixed-canvas contract. |
| Keyboard arrow key navigation inside viewer | Table stakes | Low | ⚠ partial — notes pane shows ← → hint; PRD silent | When focus is in the viewer pane, arrow keys should drive slide nav. **Gap.** |

---

### 5. Live Reload UX

| Feature | TYPE | COMPLEXITY | COVERAGE | Notes |
|---------|------|------------|----------|-------|
| File watcher on `output/<slug>/` pushes change events over WebSocket/SSE | Table stakes | Med | ✓ in PRD (VIEWER-02, LIVE-01) | |
| Reload within ~1s of file write | Table stakes | Med | ✓ in PRD (LIVE-01, §7 success criteria) | |
| Silent reload (no user action required) | Table stakes | Low | ✓ in PRD (LIVE-01) | |
| Visual "reloaded" feedback flash (bloom + chip) | Differentiator | Low | ⚠ partial — prototype shows; PRD specifies reload but not its feedback affordance | Lovable added "single refresh per agent update" to eliminate flicker — worth specifying. |
| Stale-state indicator if watcher disconnects / server errors | Table stakes | Low | ✗ missing from PRD | If the WebSocket drops, the viewer silently stops updating. **Gap: needs error/stale state.** |
| Mid-edit reload handling: batch rapid writes, debounce ~300ms | Table stakes | Med | ✗ missing from PRD | Agent often writes the file multiple times in quick succession. A naive watcher reloads mid-write. **Gap: debounce spec needed.** |
| Reload preserves current slide position | Differentiator | Low | ✗ missing from PRD | Claude.ai/design preserves canvas state across updates. Reloading and jumping back to slide 1 is jarring. **Gap: should restore `deck-stage.goTo(currentIndex)` after reload.** |

---

### 6. Session Continuity

| Feature | TYPE | COMPLEXITY | COVERAGE | Notes |
|---------|------|------------|----------|-------|
| Per-deck transcript persisted to disk (read on re-open) | Table stakes | Med | ✓ in PRD (OPEN-02) | |
| Fresh ACP session per opened deck with deck-context handoff | Table stakes | Med | ✓ in PRD (OPEN-01) | |
| Idle session kept warm for short TTL on gallery navigate | Differentiator | Med | ✓ in PRD (SESSION-01) | Cursor 3 does cloud-to-local session handoff; warm TTL is the right trade-off |
| Active generation never silently killed | Table stakes | Low | ✓ in PRD (SESSION-02) | |
| "Agent is thinking" indicator (animated icon in header or chat) | Table stakes | Low | ✓ in PRD (WORKSPACE-02 streaming implied) | chat.jsx: ThinkingIndicator spinning sparkle |
| Cold-start latency indicator ("Starting Claude Code…" message) | Table stakes | Low | ✗ missing from PRD | ACP spawn has non-trivial latency. **Gap: user sees blank chat, no feedback.** |
| "Session expired / reconnecting" state if ACP process dies | Table stakes | Low | ✗ missing from PRD | Electron can crash subprocesses. **Gap: recovery UX not specified.** |
| Auth missing diagnostic on first run | Table stakes | Low | ✓ in PRD (ACP-04) | |
| Transcript storage format and location | — | Low | ✗ missing from PRD | Where is per-deck history persisted? (JSON sidecar in `output/<slug>/`? App-level SQLite? localStorage?) **Gap: implementation decision needs to be locked before planning.** |

---

### 7. Bootstrap UX

| Feature | TYPE | COMPLEXITY | COVERAGE | Notes |
|---------|------|------------|----------|-------|
| Per-dependency checklist with ✓ / ✗ on first launch | Table stakes | Med | ✓ in PRD (BOOT-01) | |
| Blocking: app does not advance to gallery until required deps are green | Table stakes | Low | ✓ in PRD (BOOT-04) | |
| One-click "Install" per missing required dep with progress + log tail | Table stakes | Med | ✓ in PRD (BOOT-02) | |
| Enforced install order: node → npm install → python3 → uv → uv sync → playwright chromium → optional LibreOffice | Table stakes | Med | ✓ in PRD (BOOT-03) | |
| Silent re-check on returning launches; regression → blocking screen | Table stakes | Med | ✓ in PRD (BOOT-05) | |
| Optional dep regression (LibreOffice) → non-blocking banner | Table stakes | Low | ✓ in PRD (BOOT-05) | |
| Per-dep help text / explain why this is needed | Differentiator | Low | ⚠ partial — PRD says "exact command/source"; does not mention explanatory copy | e.g. "Chromium is required for slide verification and PPTX screenshot export." Low effort, high first-run confidence. **Gap.** |
| "Retry all" or retry individual dep button after install failure | Table stakes | Low | ✓ in PRD (BOOT-02 implies) | |
| Auth check included in bootstrap checklist | Table stakes | Low | ✓ in PRD (ACP-04) | Should be the last gate, after deps |
| Full install log surfaced inline (scrollable tail) | Table stakes | Low | ✓ in PRD (BOOT-02) | |
| Bundled runtimes (Node, Python, Chromium) | Anti-feature | High | ✗ (correctly out of scope, PRD §5) | Installer size and cross-platform binary maintenance outweigh convenience. The bootstrap wizard approach is correct. |
| "Skip setup" path for required dependencies | Anti-feature | Low | ✗ (correctly out of scope, PRD §5/BOOT-04) | Would defer breakage to first agent call. Blocking is the right call. |
| Estimated install time per dependency | Differentiator | Low | ✗ missing from PRD | Low effort, high reassurance. Playwright Chromium download is several hundred MB. |

---

### 8. Tweaks (Deck-Authored)

| Feature | TYPE | COMPLEXITY | COVERAGE | Notes |
|---------|------|------------|----------|-------|
| Tweaks button disabled until deck posts `__edit_mode_available` | Table stakes | Low | ✓ in PRD (TWEAKS-01) | |
| Toggle Tweaks on: posts `__activate_edit_mode` to deck iframe | Table stakes | Low | ✓ in PRD (TWEAKS-02) | |
| Toggle Tweaks off: posts `__deactivate_edit_mode` | Table stakes | Low | ✓ in PRD (TWEAKS-03) | |
| On `__edit_mode_set_keys`: merge edits into `/*EDITMODE-BEGIN*/…/*EDITMODE-END*/` block and write file to disk | Table stakes | Med | ✓ in PRD (TWEAKS-04) | File rewrite must not corrupt adjacent HTML |
| Tweaks button disabled / greyed with tooltip if deck has no bridge | Table stakes | Low | ✓ in PRD (TWEAKS-05) | |
| Visual distinction between enabled Tweaks button and disabled state | Table stakes | Low | ⚠ partial — prototype shows active styling; PRD specifies state but not visual treatment | viewer.jsx shows color/background change. Spec should confirm tooltip text for disabled state. |
| Viewer-chrome tweaks (notes pane size, thumbnail strip density, glass blur, wallpaper, accent color) | Anti-feature | Low | ✗ (correctly out of scope, PRD §5) | These are product-shell flourishes. The visual prototype (workspace.jsx / tweaks.jsx) sketches them, but PRD overrides: deck-authored controls only. Including them would blur the distinction between "app settings" and "deck design" and invite scope creep on every re-open. |
| Real-time preview of tweak changes before writing to disk | Differentiator | Low | ✗ missing from PRD | When the deck posts `__edit_mode_set_keys`, the deck itself has already re-rendered (the bridge is synchronous). The file write is the persistence step — so preview is implicit. **Not a gap, but worth noting this is "free."** |
| Undo last tweak edit | Differentiator | Med | ✗ missing from PRD | Since the EDITMODE block is overwritten, undoing requires either keeping a backup or re-parsing. **Not blocking for v1, but worth a seed note for v1.x.** |

---

### 9. Export Affordance

| Feature | TYPE | COMPLEXITY | COVERAGE | Notes |
|---------|------|------------|----------|-------|
| Export button in viewer header | Table stakes | Low | ✓ in PRD (EXPORT-01) | |
| Export modal / sheet with three paths: PDF, PPTX screenshots, PPTX editable | Differentiator | Low | ⚠ partial — prototype shows 3-option sheet; PRD only says "a button/affordance" | workspace.jsx's ExportSheet is the right UX. PRD should specify which paths are surfaced. |
| Agent runs the existing export flow (no parallel implementation) | Table stakes | Low | ✓ in PRD (EXPORT-01) | |
| Export in-progress feedback (spinner / streaming chat output from agent) | Table stakes | Low | ✗ missing from PRD | User clicks Export and… the chat pane will show the agent running, but there's no viewer-side feedback. **Gap: spinner or "exporting…" state in viewer header.** |
| Success surface: "Export complete" with file path and "Reveal in Finder/Explorer" | Table stakes | Low | ✗ missing from PRD | **Gap: without this the user doesn't know where the file landed.** Claude Desktop and Lovable both show a result surface after long operations. |
| Export failure surface (agent reports error) | Table stakes | Low | ✗ missing from PRD | **Gap: agent errors during export should be surfaced in the viewer, not just buried in chat.** |
| PDF export via browser print dialog (Cmd+P) | Table stakes | Low | ⚠ partial — prototype shows it; PRD does not list PDF separately | workspace.jsx ExportSheet lists it as path 01. Worth calling out in PRD. |

---

### 10. App Shell

| Feature | TYPE | COMPLEXITY | COVERAGE | Notes |
|---------|------|------------|----------|-------|
| Frameless window with custom titlebar | Table stakes | Low | ✓ in PRD (SHELL-02) | |
| Rounded window corners with aurora desktop visible behind | Table stakes | Low | ✓ in PRD (SHELL-02) | |
| macOS traffic-light controls (close / minimize / maximize) in titlebar | Table stakes | Low | ⚠ partial — prototype shows 3 circles; PRD says "frameless"; must confirm behavior | Must allow dragging (-webkit-app-region: drag) and native controls |
| Gallery ↔ workspace navigation (back button, nav state) | Table stakes | Low | ✓ in PRD (GALLERY-02, SESSION-01) | |
| "Back to gallery" does not kill active session immediately (TTL) | Table stakes | Low | ✓ in PRD (SESSION-01) | |
| Keyboard shortcut: Cmd+W / close window | Table stakes | Low | ✗ missing from PRD | Standard app behavior. **Gap.** |
| Keyboard shortcut: Cmd+N for new deck | Differentiator | Low | ✗ missing from PRD | Cursor, Zed, Claude Desktop all have keyboard shortcuts. **Gap: a shortcuts table should be in PRD.** |
| Keyboard shortcut: Cmd+[ / Cmd+] or Cmd+← for back to gallery | Differentiator | Low | ✗ missing from PRD | |
| Keyboard shortcut: arrow keys for slide navigation when viewer is focused | Table stakes | Low | ✗ missing from PRD | viewer.jsx notes pane shows ← → hint; PRD silent. **Gap.** |
| Keyboard shortcut: F for fullscreen present | Table stakes | Low | ⚠ partial — viewer.jsx notes pane shows "F present"; PRD silent | |
| Keyboard shortcut: Escape to cancel / close modals | Table stakes | Low | ✗ missing from PRD | |
| App menu: File (New, Open Recent, Export…), Edit, View, Window, Help | Table stakes | Low | ✗ missing from PRD | Standard Electron app shell expectation. **Gap: no menu bar spec at all.** |
| About panel / version number surface | Table stakes | Low | ✗ missing from PRD | |
| Multi-window support (open two decks simultaneously) | Anti-feature | High | ✗ (correctly out of scope) | v1 is one-deck-active model; multi-window requires per-window ACP sessions and session isolation logic. Cursor 3's multi-agent tiled window is a v2+ aspiration. |
| System tray / menubar icon for quick access | Anti-feature | Med | ✗ missing from PRD | ChatGPT Desktop does this (Option+Space). For an authoring tool (not a quick-query tool), this adds surface area without clear benefit. Defer to v2 if demand emerges. |

---

## PRD Coverage Gaps — Summary

The following are the most significant missing requirements that should be pushed back to the PRD owner before planning phases begin:

| # | Gap | Category | Severity |
|---|-----|----------|----------|
| G1 | No empty state specified for zero-deck gallery | Gallery | Low |
| G2 | Search and sort not called out as requirements | Gallery | Low |
| G3 | Command preview in composer not in PRD | Composer | Low |
| G4 | Speaker-notes flag toggle in composer not in PRD | Composer | Med |
| G5 | Copy-to-clipboard on messages not in PRD | Chat | Med |
| G6 | Edit + retry message not in PRD (also: ACP protocol may not support it for external agents — needs investigation) | Chat | **High** |
| G7 | Stop/interrupt generation button not in PRD | Chat | Med |
| G8 | Code block syntax highlighting in assistant messages not in PRD | Chat | Low |
| G9 | Auto-scroll behavior (pause on user scroll, resume on new message) not in PRD | Chat | Low |
| G10 | Session status indicator (ACP model name, live dot) not in PRD | Chat | Low |
| G11 | Empty / loading state in viewer while deck not yet generated | Viewer | **High** |
| G12 | Error state if deck HTML fails to load in iframe | Viewer | Med |
| G13 | Keyboard arrow nav for slide navigation in viewer | Viewer | Med |
| G14 | Live-reload: debounce rapid file writes (mid-edit thrashing) | Live Reload | **High** |
| G15 | Live-reload: restore current slide index after reload | Live Reload | Med |
| G16 | Stale-state indicator if WebSocket drops | Live Reload | Med |
| G17 | Cold-start latency indicator when spawning ACP | Session | Med |
| G18 | ACP process crash / reconnect recovery UX | Session | **High** |
| G19 | Transcript storage format / location not specified | Session | **High** |
| G20 | Per-dep help text ("why do I need this?") in bootstrap | Bootstrap | Low |
| G21 | Estimated install time per dep in bootstrap | Bootstrap | Low |
| G22 | Export in-progress feedback in viewer header | Export | Med |
| G23 | Export success surface + Reveal in Finder | Export | **High** |
| G24 | Export failure surface | Export | Med |
| G25 | Full keyboard shortcuts table absent from PRD | App Shell | Med |
| G26 | App menu bar (File / Edit / View / Window / Help) not specified | App Shell | Med |

---

## Feature Dependencies

```
Bootstrap (BOOT-*)
    └──required before──> Gallery (GALLERY-*)
                              └──required before──> Composer (NEW-*)
                                                        └──required before──> Workspace (WORKSPACE-*)

Localhost HTTP server (VIEWER-01)
    └──required for──> Viewer iframe (WORKSPACE-03)
                           └──required for──> Live Reload (LIVE-01, VIEWER-02)
                                                  └──required for──> Tweaks write-back (TWEAKS-04)

ACP session spawn (ACP-01, ACP-02)
    └──required for──> Chat streaming (WORKSPACE-02)
                           └──enables──> Export trigger (EXPORT-01)

Per-deck transcript persistence
    └──required for──> Session continuity display (OPEN-02)

Tweaks postMessage bridge (TWEAKS-01..05)
    └──requires──> Deck has bridge (deck-authored, not app-authored)
    └──requires──> EDITMODE JSON block in deck HTML (DECK-CLI-10)
```

### Dependency Notes

- **Bootstrap must complete before gallery**: ACP sessions depend on Python env being healthy; gallery opening a deck spawns ACP.
- **Localhost HTTP server is a load-bearing prerequisite**: Every viewer feature (thumbnail strip, Tweaks, live reload) depends on the deck being served correctly. This is one of the riskiest implementation items.
- **Transcript persistence format is a hidden blocker**: OPEN-02 requires persisted transcript display, but the storage format/location is unspecified (G19). This must be decided before planning session-continuity phases.
- **Message edit/retry may be blocked by ACP protocol**: Zed's docs explicitly state edit/retry is not available for external ACP agents. If `@agentclientprotocol/claude-agent-acp` (formerly `@zed-industries/claude-code-acp`) shares this limitation, G6 cannot be implemented — the PRD should not imply it.
- **Live reload debounce must precede Tweaks write-back**: If the file watcher triggers mid-write (G14), the EDITMODE block rewrite (TWEAKS-04) could reload the deck with a partially written file.

---

## MVP Definition (v1)

### Launch With (v1)

- [x] Bootstrap dependency checklist + blocking gate (BOOT-01..07)
- [x] Gallery with deck list, thumbnails, last-edited, Create / Open actions (GALLERY-01..02)
- [x] Gallery empty state + health banner (G1 gap, trivial to add)
- [x] New-deck composer with `/deck` prepend and command preview (NEW-01..02 + G3)
- [x] Speaker-notes flag toggle in composer (G4 — low effort, high value)
- [x] Two-pane workspace: chat (left) + viewer (right) (WORKSPACE-01..03)
- [x] ACP session lifecycle: spawn, bridge, TTL idle shutdown (ACP-01..04, SESSION-01..02)
- [x] Chat streaming: user messages, assistant text, thinking, tool calls, subagent cards (WORKSPACE-02)
- [x] Stop/interrupt button in chat (G7)
- [x] Localhost HTTP server for deck serving (VIEWER-01)
- [x] Viewer: iframe, slide nav, thumbnail strip, speaker notes, fullscreen present, Tweaks button (WORKSPACE-03, TWEAKS-01..05)
- [x] Viewer empty/loading state + error state (G11, G12)
- [x] Live reload < 1s with debounce + slide position restore (LIVE-01, VIEWER-02, G14, G15)
- [x] Live-reload visual feedback flash (visual affordance for G16)
- [x] Per-deck transcript persistence (OPEN-02) — format decision required first (G19)
- [x] Deck-context handoff on open existing (OPEN-01)
- [x] Cold-start latency indicator (G17)
- [x] Export button + 3-path modal + in-progress + success surface + reveal in finder (EXPORT-01, G22, G23)
- [x] Frameless window, custom titlebar, gallery↔workspace nav (SHELL-01..02)
- [x] Core keyboard shortcuts: Cmd+N, Cmd+←, arrow nav, F for present, Escape (G25)

### Add After Validation (v1.x)

- [ ] Gallery search + sort (G2) — trigger: user has >10 decks
- [ ] Message edit + retry — trigger: only if ACP adapter supports it for external agents (G6)
- [ ] Conversation export as Markdown (low effort)
- [ ] Prompt history in composer (G in composer)
- [ ] Per-dep help text + estimated install time in bootstrap (G20, G21)
- [ ] Slash-command discovery in chat (if users miss other `/deck` flags)
- [ ] Stale-state WebSocket disconnect indicator (G16)
- [ ] App menu bar (G26)

### Future Consideration (v2+)

- [ ] Multi-window / multi-deck active simultaneously
- [ ] Folder/tag organization of decks
- [ ] Drag-and-drop import of external `output/` folders
- [ ] System tray / menubar icon for quick access
- [ ] Viewer-chrome tweaks (notes pane size, letterbox, glass blur) — could revisit if research shows demand
- [ ] Undo/redo for Tweaks edits

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Bootstrap dependency checklist | HIGH | MED | P1 |
| Gallery + empty state | HIGH | LOW | P1 |
| New-deck composer with `/deck` prepend | HIGH | LOW | P1 |
| Chat streaming (tool calls, subagent, thinking) | HIGH | MED | P1 |
| Stop/interrupt generation | HIGH | LOW | P1 |
| Localhost HTTP server + viewer iframe | HIGH | MED | P1 |
| Viewer: nav, thumbnails, notes, fullscreen | HIGH | LOW | P1 |
| Viewer empty / loading / error states | HIGH | LOW | P1 |
| Live reload < 1s with debounce | HIGH | MED | P1 |
| Slide position restore after reload | HIGH | LOW | P1 |
| Tweaks postMessage bridge (full) | HIGH | MED | P1 |
| Per-deck transcript persistence | HIGH | MED | P1 |
| Cold-start latency indicator | MED | LOW | P1 |
| Export modal + in-progress + success + reveal | HIGH | LOW | P1 |
| Core keyboard shortcuts table | MED | LOW | P1 |
| Gallery search + sort | MED | LOW | P2 |
| Speaker-notes flag in composer | MED | LOW | P1 |
| Command preview in composer | LOW | LOW | P1 |
| Copy message to clipboard | MED | LOW | P2 |
| Message edit + retry | MED | MED | P2 (ACP-gated) |
| Conversation export | LOW | LOW | P2 |
| Prompt history in composer | LOW | LOW | P2 |
| App menu bar | LOW | LOW | P2 |
| Per-dep help text in bootstrap | MED | LOW | P2 |
| Multi-window support | LOW | HIGH | P3 |
| System tray / menubar icon | LOW | MED | P3 |
| Viewer-chrome tweaks panel | LOW | MED | P3 |

---

## Competitor Feature Analysis

| Feature | Zed Agent Panel | Claude Desktop (2026) | claude.ai/design | Lovable / v0.dev | Our Approach |
|---------|-----------------|----------------------|------------------|------------------|--------------|
| Chat + live preview split | Partial (editor follows agent) | Preview pane (HTML, PDF) | Full split, canonical reference | Full split, the genre | Matches claude.ai/design split |
| Streaming tool call display | Yes — file + line counts | Yes | N/A (design not code) | Partial | Full tool call cards (Read, Edit, Write, subagent) |
| Message edit + retry | Yes (native), No (external ACP) | Yes | Yes | Yes | Blocked by ACP for external agents; investigate |
| Stop generation | Yes | Yes | Yes | Yes | Required; not in PRD |
| Slide/thumbnail strip | N/A | N/A | N/A | N/A | Unique to this product |
| Deck-authored Tweaks | N/A | N/A | Yes (inline sliders/pickers) | N/A | Our implementation via postMessage bridge |
| Live reload < 1s | N/A | N/A | Real-time canvas refresh | Single refresh per update | File-watcher WebSocket/SSE |
| Slide position restore on reload | N/A | N/A | Canvas state preserved | Checkpoint revert | Must implement (G15) |
| Bootstrap dependency wizard | N/A | N/A | N/A | N/A | Unique; no reference product; riskiest UX surface |
| Session warm TTL | Yes (thread history) | Multi-session sidebar | Per-design sessions | Version checkpoints | Idle TTL + explicit deck-context handoff |
| Per-project transcript history | Yes (thread archive) | Yes (session history) | Yes (version history) | Yes (checkpoint history) | Per-deck JSON transcript |
| Export format picker | N/A | N/A | ZIP / PDF / PPTX / HTML | Download / deploy | 3-path modal (PDF / PPTX screenshots / PPTX editable) |
| Keyboard shortcuts | Extensive (Cmd+Alt+T, etc.) | Option+Space, Cmd+; | Limited | Limited | Table needed; core set in PRD required |
| Empty states | Yes | Yes | Yes | Yes | Missing from PRD |

---

## Anti-Features — Reasoning Detail

| Feature | Why Requested | Why It's an Anti-Feature | Alternative |
|---------|---------------|--------------------------|-------------|
| **Viewer-chrome Tweaks controls** (notes pane size, glass blur, wallpaper, accent) | The visual prototype (tweaks.jsx, workspace.jsx) sketches these prominently; users may ask for them | Blurs the line between "app settings" and "deck design"; gives users a surface to fiddle with that doesn't improve their deck; scope-creeps the Tweaks button into a settings panel | Keep viewer chrome fixed and opinionated; let deck-authored Tweaks remain the only interactive surface |
| **Multi-window / multi-deck active** | Power users with multiple projects open simultaneously | Each window needs its own ACP session, localhost server port, file watcher, and transcript store — high coordination complexity for v1 with no validated demand | v1: one active deck at a time; gallery makes switching fast |
| **Folder/tag organization** | Users with many decks want to group them | Requires a metadata sidecar layer (tags DB or `.deck-meta.json`) that conflicts with the filesystem-as-truth model; the OS filesystem already handles folders | Surface the `output/<slug>/` path prominently; defer if >50 decks becomes a real user problem |
| **Drag-and-drop import of external output/ folders** | "I want to open a deck from another project or machine" | v1 is pinned to one workspace (PRD §6.3); cross-workspace support changes the data model and the HTTP server's root | v1: copy the folder manually into `output/`; v2: multi-workspace support |
| **Bundling Node / Python / Chromium runtimes** | Eliminates the bootstrap step entirely; zero-friction install | Installer balloons to 300–500MB; cross-platform binary maintenance is non-trivial; version conflicts with user's own tooling; defeats the "same /deck output as CLI" guarantee (runtimes must match) | Bootstrap wizard with one-click install; each dep downloaded from its canonical source |
| **System tray / menubar icon (Option+Space style)** | ChatGPT Desktop popularized quick global access; users expect it | This is an authoring tool, not a quick-query tool; global-shortcut access adds background process overhead without clear benefit; users are in the app while working | Rely on standard Cmd+Tab app switching; revisit if user research shows demand |
| **"Skip setup" path in bootstrap** | Impatient users want to skip and try | Defers breakage to first agent invocation with no clear error path; the verifier and export scripts will silently fail; support burden increases | No skip path for required deps; blocking is correct (PRD BOOT-04) |
| **Manual zoom in viewer** | Some users may want to inspect a slide at >100% | Breaks the "what you see is what you'll present" promise (the core Electron vs Tauri rationale); slide text at 1920px wide may appear misleadingly large at >100% zoom | The automatic fit-to-pane scaling is the right behavior; if detail inspection is needed, open the deck in a browser |
| **Custom agent backends** | Users might prefer Gemini CLI or a local model | Breaks the "every skill, slash command, subagent works unchanged" guarantee; the `.claude/skills/` directory is Claude Code-specific; quality regression is certain | Vanilla Claude Code via ACP only (PRD §5, ACP-03) |

---

## Sources

- [Zed Agent Panel documentation](https://zed.dev/docs/ai/agent-panel)
- [Zed External Agents / ACP documentation](https://zed.dev/docs/ai/external-agents)
- [Zed ACP overview](https://zed.dev/acp)
- [Zed Release Notes (April 2026)](https://releasebot.io/updates/zed)
- [Claude Desktop redesign — multi-sessions + Routines (April 2026)](https://www.macrumors.com/2026/04/15/anthropic-rebuilds-claude-code-desktop-app/)
- [Claude Desktop features guide 2026](https://www.buildfastwithai.com/blogs/claude-code-desktop-redesign-2026)
- [Claude Design get-started documentation](https://support.claude.com/en/articles/14604416-get-started-with-claude-design)
- [Claude Design overview — Muzli Blog](https://muz.li/blog/getting-started-with-claude-design-a-collaborator-for-your-design-workflow/)
- [ChatGPT Desktop features](https://openai.com/chatgpt/desktop/)
- [Continue.dev agent mode documentation](https://docs.continue.dev/ide-extensions/agent/how-it-works)
- [Continue.dev review 2026](https://vibecoding.app/blog/continue-dev-review)
- [Cursor 3 Agents Window](https://cursor.com/blog/cursor-3)
- [Cursor 3 — InfoQ analysis](https://www.infoq.com/news/2026/04/cursor-3-agent-first-interface/)
- [Lovable chat mode and live preview](https://lovable.dev/blog/chat-mode-and-questions)
- [Lovable 2.0 changelog](https://lovable.dev/blog/lovable-2-0)
- [v0.dev complete guide 2026](https://www.nxcode.io/resources/news/v0-by-vercel-complete-guide-2026)

---

*Feature research for: claude-pptx-design Desktop App (Electron / ACP / chat+viewer)*
*Researched: 2026-04-26*
