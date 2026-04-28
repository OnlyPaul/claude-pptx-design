# Phase 4: Streaming + Iteration + Tweaks + Open Existing + Export + Keyboard — Context

**Gathered:** 2026-04-28
**Status:** Ready for planning
**Depends on:** Phases 1, 2, 3, 3.5, 3.6 (all executed)

<domain>
## Phase Boundary

Complete the v1 feature set on top of the now-aligned (3.5/3.6) shell. Each surface is independently shippable; together they constitute the polished iteration loop the PRD promises.

**In scope (16 active REQ-IDs):**
- Streaming chat: WORKSPACE-02, CHAT-01..04, ITERATE-01
- Tweaks: TWEAKS-01..05 (deck-authored only — not the design's shell-level Tweaks panel)
- Open existing: OPEN-01, OPEN-02
- Export: EXPORT-01, EXPORT-02
- Keyboard: KBD-01

**Out of scope (carry forward / defer):**
- Viewer-chrome customization (notes pane size, glass blur, wallpaper, etc.) — PROJECT.md Out of Scope §6 says v1 Tweaks is deck-authored only. `design/components/tweaks.jsx` is a sketch, not the v1 product.
- Animated viewer presenter mode (deferred from 3.6).
- Per-deck workspace-split persistence (global stays per Phase-3 D-65).
- Replacing/rewriting `/deck`, the verifier subagent, or the export script — the desktop app is a shell, not a fork.

This phase amends nothing; it adds new surfaces on top of decisions D-46 (assets off-limits), D-71..D-84 (3.5 tokens), D-85..D-104 (3.6 surfaces), and inherits Pitfalls #1 (subprocesses), #2 (EDITMODE race), #3 (stdio deadlock), #4 (reload storm) — all already mitigated upstream.

</domain>

<decisions>
## Implementation Decisions

### Streaming chat — depth & interrupt UX (CHAT-01..04, WORKSPACE-02, ITERATE-01)

- **D-105: Design-faithful rich tool-call cards.** Per-tool renderer with icon + tool name + primary arg (path/cmd/pattern) + collapsible body for output/diff/file content. Renderers exist for Read, Write, Edit, Bash, Glob, Grep, Task; unknown tools fall back to a generic card with raw args/result. Matches `design/components/chat.jsx` Turn renderer (lines 118–250). Supersedes D-79 / D-103 (one-line mono tool markers were a 3.5/3.6 placeholder; Phase 4 replaces them).

- **D-106: Stop button keeps the partial.** Clicking Stop mid-stream cancels the ACP turn but preserves the partial assistant message in transcript and freezes any in-flight tool-call card with a `Stopped` badge. User can read what the agent had been doing and course-correct. Does NOT discard or hide partial content.

- **D-107: Auto-scroll resumes within ~80px of bottom.** Once the user scrolls away, jump-to-latest pill is visible and clickable. Auto-scroll re-engages when (a) user scrolls back within ~80px of the bottom, OR (b) user clicks the pill. Pill always stays rendered while paused.

- **D-108: Copy button copies raw markdown source.** Per-message hover copy button copies the underlying markdown text (fences, lists, links intact) so it pastes cleanly into other markdown surfaces. Per-code-fence copy buttons (inside rendered code blocks) copy just the code text.

- **D-109: Click-on-deck-file-card jumps the viewer to the changed slide.** When a tool-call card represents a Write/Edit on `output/<slug>/presentation.html` or sibling, clicking the file row best-effort parses the changed content for a slide identifier (`data-screen-label` attribute or section ordinal) and posts `{type:'deck-stage:navigate', index:N}` to the viewer iframe via the 3.6 server-injected bridge (D-100). For non-deck files, click reveals in the OS file manager via `shell.showItemInFolder()`. If parsing fails, no-op silently — never throw or show an error.

### Open existing & transcript (OPEN-01, OPEN-02)

- **D-110: Transcript schema = UI-shaped turns.** `output/<slug>/.transcript.json` (ROADMAP default confirmed) contains `{ schema: 'v1', turns: [{ id, role, content, toolName?, toolArgs?, toolResult?, timestamp, partial? }] }`. UI-shaped (not raw ACP frames) so replay is just re-render. Versioned for future migration. Truncation deferred to v2; v1 ships without size limits, revisit if files become unwieldy.

- **D-111: Open-existing handoff = hidden system-style first user message.** App auto-sends a structured first user message on fresh session: `"Resuming deck at output/<slug>/presentation.html. Read it before any edits. Existing artifacts: ..."` — agent receives this as a normal user message so all skills/permissions/slash commands work unchanged. In the chat transcript it renders as a small muted `Reopened deck` system row, collapsed by default; expand reveals the full handoff text for debugging. Does NOT use a synthetic slash command.

- **D-112: Reopen renders full persisted transcript + session divider.** On open-existing, render the full persisted transcript (scrolled to bottom). Below it, a horizontal divider rule reads `New session — {timestamp}`. New turns from the fresh ACP session land below the divider. No truncation by default. (Matches Claude.ai 'continue' feel and OPEN-02 spec.)

- **D-113: Transcript writes are debounced 500ms after each turn completes; flush on teardown.** Each turn boundary (assistant turn ends, tool result lands) triggers a 500ms-debounced atomic write to disk. Session-store teardown / app quit also flushes synchronously to capture in-flight state. Aligned with the 800ms file-watcher debounce sensibility from P2 Pitfall #4.

### Tweaks bridge coordination (TWEAKS-01..05)

- **D-114: Tweaks toggle placement in 3.6 viewer toolbar.** Sequence: `folder + path → reload-flash chip → [flex spacer] → Tweaks toggle → Export button → slide pager`. Tweaks sits next to viewer-state controls. When deck has no `__edit_mode_available` (TWEAKS-05), rendered `disabled={true}` with tooltip `"Deck does not expose Tweaks"` (D-93 disabled-stub pattern).

- **D-115: Empty-bridge handling — keep contract dumb.** If deck announces `__edit_mode_available` but renders zero controls after `__activate_edit_mode`, the app does nothing special. The deck owns its own empty state. Bridge contract is NOT extended with a `hasControls` signal — only `__edit_mode_available` decides button enable.

- **D-116: EDITMODE writes coordinate via 'write immediately + queue notice'.** On `__edit_mode_set_keys` event from the deck, the app:
  1. Updates in-memory EDITMODE state instantly (so deck-side controls reflect their own values).
  2. Writes the merged EDITMODE JSON block back to `output/<slug>/presentation.html` immediately (file watcher + 800ms debounce naturally reload the iframe — D-113 of P2/3.6 inheritance).
  3. Queues a `user updated tweaks; re-read deck` notice into the ACP session as a user message. ACP delivers it on the next message-receive boundary (after current turn completes).
  
  Race trade-off accepted: if the agent writes the file after our write, last-write-wins; the agent will see our changes via re-read on its next turn. This is the 'best-effort coordination' wording from TWEAKS-04.

- **D-117: 250ms trailing-edge debounce on EDITMODE writes + notices.** A burst of `__edit_mode_set_keys` events (e.g., slider drag firing 30×/sec) coalesces into one disk write + one ACP notice 250ms after the last event. In-memory state still updates per event so the deck stays responsive.

- **D-118: Tweaks notice UX = visible muted system row, collapsed by default.** Renders as a small muted-color row: `You changed Tweaks: padding=20, accent=#ff6b6b. Agent will re-read on next message.` Click to expand reveals the full key:value diff. Mirrors D-111 system-row treatment for consistency.

### Export & keyboard (EXPORT-01, EXPORT-02, KBD-01)

- **D-119: Export trigger = synthetic user message asking the agent.** Click on Export button in viewer toolbar posts a synthetic user message: `"Export this deck to PPTX. Editable mode preferred; fall back to screenshots mode if needed."` Agent runs existing `scripts/export_pptx.mjs` or invokes the vendored `.claude/skills/pptx/` skill per its own judgement (per `.claude/commands/deck.md` lines 188–211). No parallel implementation. Progress surfaces naturally as rich tool-call cards (D-105).

- **D-120: Export success surface = in-content toast with Reveal.** Small toast slides in from the top of the viewer pane: `"Exported deck.pptx • Reveal"`. Reveal button → IPC → main process calls `shell.showItemInFolder(absPath)` (Electron primitive, cross-platform). Toast auto-dismisses after ~6s. Detection: app watches for ACP tool-call results that produce a `.pptx` path (regex on tool args or output) and triggers the toast. Single source of truth — does NOT also add a Reveal action to the in-chat artifact card (avoids duplication).

- **D-121: Keyboard focus model = global shortcuts except in input fields; arrows gated to viewer focus.** All shortcuts (Cmd+N, F, Esc, Cmd+,, Cmd+B) fire globally UNLESS focus is on a `<textarea>` / `<input>` — then native behavior wins (Cmd+B = bold, Esc = blur). Arrow ←/→ advance/retreat slides ONLY when the viewer iframe or its toolbar has focus, never when chat is focused. Click-to-focus model: clicking the viewer pane gives it focus; clicking chat gives chat focus.

- **D-122: Specific key bindings.**
  - `Cmd+N` — New deck (navigate to gallery → fresh-mode composer).
  - `←` / `→` — Previous / next slide (viewer-focused only). Posts `deck-stage:navigate` via 3.6 bridge.
  - `F` — Toggle viewer fullscreen (Electron `setFullScreen` on the BrowserWindow scoped to viewer pane via CSS class trick, OR the deck's own present-mode trigger — planner picks).
  - `Esc` — Exit fullscreen if active; otherwise dismiss any open toast/overlay.
  - `Cmd+,` — No-op + brief tooltip flash on the (still disabled per D-95) settings cog: `"Settings coming in a later version"`. Acknowledges the press without silent failure.
  - `Cmd+B` — Back to gallery (matches REQUIREMENTS.md KBD-01 baseline).

### Decision Supersession Update (2026-04-28)

- **S-04-KBD-01 (supersedes prior Cmd+B draft wording in D-122):** The canonical Cmd/Ctrl+B contract for Phase 04 is **Back to gallery** per `REQUIREMENTS.md` KBD-01. Any intermediate plan text that mapped Cmd/Ctrl+B to chat-collapse is superseded and must not be executed.

### Folded P2 defects

- **DEF-01 (crash-loop double-classification):** stderr classifier emits the same error twice on rapid respawn. Folded into Phase 4 — small dedup at the classifier boundary. Bundled with session lifecycle work for OPEN-01/02.
- **DEF-02 (release-while-tool-pending log clarity):** teardown log message is misleading when deferring due to in-flight tool. Folded into Phase 4 — log message rewrite to make the deferral reason explicit.

### Claude's Discretion

- Markdown rendering library — `markdown-it` already in P3 deps for help-text rendering; reuse for chat or pick a lighter purpose-built renderer.
- Code-block syntax highlighting — bundled (e.g., `shiki`, `highlight.js`) or skipped in v1. Planner picks based on bundle-size impact.
- Toast component implementation — portal-based vs. workspace-rooted; either works.
- Tool-card collapse/expand state persistence — in-memory only (default) vs. transcript-persisted. Recommend in-memory.
- Auto-scroll detection threshold — 80px target; planner can tune ±20px during execution.
- 'Jump to changed slide' parser strategy (D-109) — `data-screen-label` lookup, section ordinal counting, or simple AST diff. Best-effort with no-op fallback; planner picks the cheapest that works for typical deck output.
- Transcript schema migration — `schema: 'v1'` is set; migration plumbing not needed in v1.
- Rich tool-card per-tool renderer extraction — one file per renderer vs. a single switch component. Planner picks.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Prior phase contexts (carry-forward decisions — read first)
- `.planning/phases/03.6-design-fidelity-pages/03.6-CONTEXT.md` — D-85..D-104, especially D-95 (chat header + ACP status dot), D-98..D-101 (dark viewer chrome + slide pager + reload-flash + dark empty/loading/error states), D-100 (server-injected postMessage bridge pattern — Phase 4 inherits this), D-102 (user-message bubble dark ink + white), D-103 (tool markers were one-line mono — Phase 4 supersedes via D-105).
- `.planning/phases/03.5-design-fidelity/03.5-CONTEXT.md` — D-71 (paper interior), D-72 (titlebar), D-78 (chat light-glass over paper — preserved; rich tool cards live within this surface), D-80..D-83 (display/eyebrow utilities, local fonts, --rule tokens).
- `.planning/phases/03-end-to-end-path/03-CONTEXT.md` — D-46 (assets off-limits), D-64 (chat scope deviation; Phase 4 closes it), D-65/66/67 (composer ergonomics — reaffirmed by 3.6).
- `.planning/phases/02-transport-backbone/02-CONTEXT.md` — ACP child lifecycle, bounded queue policy (Pitfall #3), session state machine, file-watcher debounce. DEF-01 / DEF-02 originate here.
- `.planning/phases/01-foundation/01-CONTEXT.md` — child-process registry, kill-on-quit guarantees (Pitfall #1) — Phase 4 export inherits these.

### Project-level
- `.planning/PROJECT.md` — `Out of Scope §6`: v1 Tweaks is **deck-authored only**; `design/components/tweaks.jsx` is NOT the v1 product. Treat as load-bearing constraint.
- `.planning/REQUIREMENTS.md` — full REQ-ID definitions for all 16 active items in this phase.
- `.planning/ROADMAP.md` Phase 4 — confirms transcript default `output/<slug>/.transcript.json`, ACP message-edit/retry research is required during plan-phase (resolves G6).

### Slash command + skill contracts
- `.claude/commands/deck.md` — `/deck` flags. **Binary speaker-notes flag is `--use-speak-notes`** (line 24); `--no-notes` exists in the slash command (line 25) but our UI Off state maps to no-flag. Export modes: lines 188–189 (screenshots mode = `node scripts/export_pptx.mjs`, editable mode = vendored `pptx` skill). Phase 4 D-119 leaves the choice to the agent.
- `.claude/skills/pptx/SKILL.md` — vendored editable PPTX skill (PptxGenJS native shapes). Agent invokes per its own judgement.
- `scripts/export_pptx.mjs` — screenshot-mode PPTX export (Playwright + pptxgenjs).
- `assets/deck-stage.js` — public API: `goTo`, `next`, `prev`, `reset`, `index`, `length`, `slidechange` event, `noscale` attribute. Phase 4 navigation (D-109, D-122 arrow keys) uses these via the 3.6 bridge.
- `assets/viewer.html` — deck-side Tweaks bridge already implemented (`__edit_mode_available`, `__activate_edit_mode`, `__deactivate_edit_mode`, `__edit_mode_set_keys`) — DECK-CLI-05 in PROJECT.md. Phase 4 listens to these events; does NOT modify the asset (D-46).
- Deck contract: `EDITMODE` JSON block convention `/*EDITMODE-BEGIN*/ ... /*EDITMODE-END*/` — DECK-CLI-10 in PROJECT.md. D-116 writes into this block.

### Design prototype (the visual target)
- `design/components/chat.jsx` lines 118–250 — Turn renderer + per-tool card structure (D-105 target). Lines 70–113 — chat composer (now in scope; 3.6 deferred this).
- `design/components/viewer.jsx` lines 39–155 — viewer toolbar surface; D-114 placement extends 3.6's toolbar (folder + path + flash + slidepager) by inserting Tweaks + Export between flex-spacer and pager.
- `design/components/composer.jsx` — already implemented in 3.6 (D-85..D-93); Phase 4 adds the Stop button + the post-first-message composer fidelity sweep (D-104 was deferred; Phase 4 takes it).
- `design/app.html` `:root` block (lines 13–45) — design tokens (already in `theme.css` from 3.5).

### Pitfalls (already mitigated; Phase 4 must respect them)
- `.planning/research/PITFALLS.md` §1 — zombie subprocesses; Phase 4 export spawns Playwright via the agent's tool calls — the existing P1 child-process registry already covers this (agent runs in the ACP child, which is in the registry).
- `.planning/research/PITFALLS.md` §2 — EDITMODE race; D-116 explicitly accepts last-write-wins as the 'best-effort' policy (matches TWEAKS-04 wording).
- `.planning/research/PITFALLS.md` §3 — stdio deadlock; D-105 rich tool cards consume the same bounded-queue stream P2 set up; renderer must continue to drain promptly.
- `.planning/research/PITFALLS.md` §4 — live-reload storm; D-117's 250ms debounce on EDITMODE writes does NOT replace the 800ms file-watcher debounce (still in place); EDITMODE writes feed the watcher, which still debounces reload.

### Required plan-phase research
- ACP source for **message-edit/retry** capability — promote `CHAT-V2-01` to v1.x or document as known limitation (resolves G6 per ROADMAP §Phase 4).
- ACP source for **graceful turn cancellation** — D-106's 'keep partial' relies on cancellation leaving partial content readable; verify the API surface.
- Transcript schema versioning patterns (Vercel AI SDK / Claude.ai history exports) for future migration awareness — informational only.

### Files this phase rewrites or adds
- `src/renderer/components/workspace/Chat.tsx` — Turn renderer rewrite for rich tool cards (D-105). Preserve 3.6's `Chat.tsx` header (D-95) + light-glass surface (D-78).
- `src/renderer/components/workspace/turns/` (new dir) — `TurnUser.tsx`, `TurnAssistant.tsx`, `TurnTool.tsx`, `TurnSystem.tsx` + per-tool `tools/{Read,Write,Edit,Bash,Glob,Grep,Task,Generic}Card.tsx`. Planner may collapse into fewer files.
- `src/renderer/components/workspace/Composer.tsx` — Stop button addition during streaming; preserve 3.6 fresh-mode behavior (D-85..D-93). Post-first-message composer fidelity sweep (D-104 deferred → now in scope).
- `src/renderer/components/workspace/JumpToLatestPill.tsx` (new) — D-107 pill.
- `src/renderer/components/workspace/CopyMessageButton.tsx` (new, optional) — D-108. Planner may inline.
- `src/renderer/components/workspace/Viewer.tsx` — keep 3.6 dark chrome; insert TweaksToggle + ExportButton in toolbar (D-114).
- `src/renderer/components/viewer/TweaksToggle.tsx` (new) — D-114, D-115. Listens for `__edit_mode_available`; toggles `__activate_edit_mode` / `__deactivate_edit_mode` via iframe postMessage.
- `src/renderer/components/viewer/ExportButton.tsx` (new) — D-119 trigger.
- `src/renderer/components/viewer/ExportToast.tsx` (new) — D-120 success surface.
- `src/renderer/components/chrome/Titlebar.tsx` — Cmd+N hookup (D-122).
- `src/renderer/store/transcript-store.ts` (new) — per-slug transcript replay + write debouncing (renderer side).
- `src/renderer/store/keyboard-store.ts` (new, or hook) — focus-aware shortcut dispatch (D-121).
- `src/renderer/store/workspace-store.ts` — extend keyboard-adjacent UI state for Cmd+, tooltip flash and workspace key-routing hooks (D-122).
- `src/renderer/lib/markdown.ts` (new) — markdown-it config (reuse from P3 help-rendering).
- `src/renderer/lib/keyboard.ts` (new) — focus detection + shortcut dispatch helpers.
- `src/main/transcript-store.ts` (new) — disk persistence with 500ms debounce + teardown flush (D-113).
- `src/main/editmode-writer.ts` (new) — EDITMODE block parser/writer + 250ms debounce (D-117).
- `src/main/tweaks-bridge.ts` (new) — postMessage event handler + ACP notice queueing (D-116, D-118).
- `src/main/export-detector.ts` (new) — watches ACP tool results for `.pptx` path (D-120 detection).
- `src/main/handoff.ts` (new) — open-existing context handoff message generation (D-111).
- `src/main/ipc.ts` — new channels: `transcript:read`, `transcript:write`, `export:reveal` (calls `shell.showItemInFolder`), `tweaks:notice`, `tweaks:set-keys`, `chat:stop`, `keyboard:fullscreen`. Planner finalizes channel list.
- `src/main/acp-classifier.ts` — DEF-01 fix: dedup rapid duplicate classifications.
- `src/main/session-teardown.ts` — DEF-02 fix: clearer log when deferring on in-flight tool.

### Existing code contracts (DO NOT BREAK)
- D-46 (P2): `assets/viewer.html` and `assets/deck-stage.js` remain untouched. The slide-pager bridge (3.6) and any new bridges are SERVER-SIDE response transforms, not asset edits.
- D-23/D-24 (P1): pnpm + biome on every changed file.
- D-08 (P1): Tailwind v4 CSS-first via `theme.css`; no `tailwind.config.js`.
- D-39 (P2): CSP `'unsafe-inline'` in `default-src` — injected bridges depend on this; do not narrow.
- DECK-CLI-05 / TWEAKS-04: EDITMODE block convention is `/*EDITMODE-BEGIN*/ JSON /*EDITMODE-END*/`. Any merge must preserve the markers.
- The slash-command flag is exactly `--use-speak-notes` (D-86 confirmed). Off state = no flag, NOT `--no-notes`.
- 800ms file-watcher debounce (P2) is still authoritative for iframe reload; D-117's 250ms debounce is only on EDITMODE writes, not on watcher → reload.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- 3.6 `Chat.tsx` already has the chat header (D-95), the user-message dark-bubble (D-102), and the light-glass surface (D-78). Phase 4 adds the Turn renderer body around what's there.
- 3.6 server-injected postMessage bridge (D-100, in `src/main/http-server.ts`) is the canonical pattern for renderer ↔ deck iframe communication. D-109 reuses it for slide navigation; the deck-side Tweaks bridge (DECK-CLI-05) lives in `assets/viewer.html` and is consumed via the same `window.message` listener pattern.
- 3.6 `Splitter.tsx` already supports persisted split with snap; Phase 4 keyboard work does not repurpose Cmd+B for pane collapse after S-04-KBD-01.
- 3.6 `useViewerStore` + `viewer:reload` IPC + `useSessionStatusStore` per-slug — Phase 4 transcript replay reads session status from the same store; export-detector reuses the ACP tool-result stream P2 already plumbs.
- `.claude/skills/pptx/` (vendored) and `scripts/export_pptx.mjs` are the export targets; D-119 lets the agent pick.
- `markdown-it` (added in P3 for help-text rendering) is the chat markdown renderer choice; planner can swap if too heavy.

### Established Patterns
- All workspace components use inline `style={{}}` with `var(--token)` references; no CSS modules. Phase 4 follows.
- Zustand stores per-slug (`xxxBySlug`); transcript store and any new per-slug state follows the shape.
- IPC channel naming: `domain:action` kebab-case.
- Disabled-stub pattern (D-93 / D-95): `disabled={true}` + `title="..."` + opacity 0.6 + `cursor: not-allowed`. Used for Tweaks button when bridge missing (D-114) and Cmd+, settings tooltip (D-122).
- Debounce policies: 800ms file-watcher reload (P2 Pitfall #4), 500ms transcript write (D-113), 250ms EDITMODE write (D-117). Three different windows; do not unify.

### Integration Points
- `src/main/http-server.ts` — Phase 4 may add a second injection (transcript replay marker?) — likely not; the 3.6 slide-pager bridge is the only injection needed.
- `src/main/acp-bridge.ts` (P2) — ACP message stream is the source for transcript turns and export tool-result detection. Tap the existing event emitter; do not re-plumb.
- `src/main/session-store.ts` (P2) — open-existing handoff message (D-111) sent via existing `acp.sendMessage` API after fresh session spawn.
- `src/renderer/components/chrome/Titlebar.tsx` (3.6, D-97 hidden in workspace) — gains Cmd+N handler.
- `src/renderer/components/workspace/Composer.tsx` (3.6) — Phase 4 adds Stop button to the post-first-message footer (NOT the fresh-mode footer per D-104 — but Phase 4 supersedes D-104 for the post-first-message composer fidelity sweep).

</code_context>

<specifics>
## Specific Ideas

- "Tool cards should match Claude.ai's presentation" — captured in D-105 with explicit reference to `design/components/chat.jsx` lines 118–250.
- "Stop should leave breadcrumbs" — captured in D-106 (keep partial + Stopped badge).
- "Don't make me click into a tweak slider just to see the value" — captured in D-117 (in-memory updates instant; only disk write debounced).
- "When the agent writes slide 4, jump my viewer to slide 4" — captured in D-109 (best-effort parse with no-op fallback).
- "Use the existing skill/script — don't re-implement export" — captured in D-119 (synthetic message → agent picks).
- "Cmd+, shouldn't feel broken" — captured in D-122 (no-op + tooltip flash, not silent).
- "Bundle the small P2 defects" — captured in DEF-01 / DEF-02 fold-in.

</specifics>

<deferred>
## Deferred Ideas

Items surfaced during scoping that are out of Phase 4:
- **Per-deck workspace-split persistence** — global stays per P3 D-65; per-deck is v2 polish.
- **Animated viewer presenter mode / fullscreen polish** — basic F-toggle in D-122; richer presenter mode (slide thumbs, presenter notes pane) defers to v2.
- **Notes pane drawer** — listed in 3.6 deferred ideas; speaker-notes data wiring is part of CHAT-01 file artifact rendering but a dedicated notes pane is v2.
- **Thumb strip across viewer bottom** — 3.6 deferred; depends on per-slide screenshot availability. v2.
- **Transcript truncation policy** — v1 ships without size limits. Revisit if user reports files exceeding ~5MB or replay performance issues.
- **Transcript schema migration plumbing** — `schema: 'v1'` is set; migration code defers until v2 introduces a v2 schema.
- **Toast for Tweaks notice** — D-118 uses an in-transcript system row instead. A toast layer deferred until export proves the toast pattern (D-120) and Tweaks confusion warrants it.
- **Settings panel** — D-122 makes Cmd+, a stub flash. Real settings is v2.
- **Viewer-chrome customization (notes pane size, glass blur, wallpaper)** — explicitly out of scope per PROJECT.md §Out-of-Scope. Don't re-add.
- **3-state speaker-notes** — rejected in 3.6 D-86; stays binary.

</deferred>

<plan_outline>
## Suggested Plan Structure (~5–6 plans across 3 waves)

**Wave 1 — Streaming chat foundation (independent of viewer/Tweaks/export)**
- `04-01` — Rich Turn renderer + per-tool cards (D-105) + markdown setup. Files: `Chat.tsx` (Turn renderer), `turns/`, `tools/*.tsx`, `lib/markdown.ts`. Plan-phase research: ACP graceful turn cancellation (for D-106).
- `04-02` — Streaming UX polish: Stop button (D-106), auto-scroll + JumpToLatestPill (D-107), CopyMessageButton (D-108), click-to-jump-slide (D-109). Files: `Composer.tsx` (Stop), `JumpToLatestPill.tsx`, `CopyMessageButton.tsx`. Plan-phase research: ACP message-edit/retry (resolves G6).

**Wave 2 — Persistence + open-existing (depends on Wave 1's transcript shape via D-110)**
- `04-03` — Transcript store + persistence + open-existing handoff. Files: `src/main/transcript-store.ts`, `src/renderer/store/transcript-store.ts`, `src/main/handoff.ts`, gallery → workspace open-existing flow wiring. Implements D-110, D-111, D-112, D-113.

**Wave 3 — Tweaks + Export + Keyboard (parallelizable; mostly disjoint files)**
- `04-04` — Tweaks bridge: TweaksToggle (D-114, D-115), editmode-writer + tweaks-bridge in main (D-116, D-117), notice system row (D-118). Files: `TweaksToggle.tsx`, `src/main/editmode-writer.ts`, `src/main/tweaks-bridge.ts`, transcript-store extension for system rows.
- `04-05` — Export flow: ExportButton + ExportToast (D-119, D-120) + export-detector + `export:reveal` IPC. Files: `ExportButton.tsx`, `ExportToast.tsx`, `src/main/export-detector.ts`, IPC additions.
- `04-06` — Keyboard model + Cmd+B back-to-gallery + DEF-01/DEF-02 fixes. Files: `src/renderer/lib/keyboard.ts`, `src/renderer/store/keyboard-store.ts`, Titlebar Cmd+N hookup, `src/main/acp-classifier.ts` dedup, `src/main/session-teardown.ts` log clarity.

Total: 6 plans, ~28–35 tasks. Largest phase yet by count; matches its 16-REQ-ID scope.

</plan_outline>

---

*Phase: 04-streaming-tweaks-open-export*
*Context drafted: 2026-04-28*
*Status: AWAITING USER APPROVAL — once approved, run `/gsd-plan-phase 4` to generate plan files. Plan-phase REQUIRES research (ACP message-edit/retry + graceful cancellation) per ROADMAP §Phase 4.*
