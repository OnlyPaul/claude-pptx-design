# Phase 4: Streaming + Iteration + Tweaks + Open Existing + Export + Keyboard — Research

**Researched:** 2026-04-28
**Domain:** Electron 41 renderer + Node main; ACP `@agentclientprotocol/claude-agent-acp@0.31.0` over NDJSON stdio; localhost HTTP iframe bridge; deck-authored EDITMODE block; on-disk per-deck transcript persistence
**Confidence:** HIGH

## Summary

Phase 4 closes the v1 feature surface on top of the already-shipped Phase 1–3.6 backbone. The infrastructure (ACP transport, file watcher with 800ms debounce, server-side postMessage bridge injection, session lifecycle with deferred teardown, IPC channel registry) is complete; this phase is overwhelmingly renderer work plus four small main-process modules (`transcript-store`, `editmode-writer`, `tweaks-bridge`, `export-detector`, `handoff`). Three of the locked decisions (D-105 rich tool cards, D-110 transcript schema, D-116 EDITMODE coordination) align cleanly with the ACP SDK as it ships in this repo.

Two ACP capability checks were the load-bearing research questions for this phase. **Both are resolved with HIGH confidence by reading `node_modules/@agentclientprotocol/sdk/dist/acp.d.ts` (SDK v0.20.0) and `node_modules/@agentclientprotocol/sdk/schema/schema.json`:** (1) message-edit/retry is **NOT exposed** by the protocol, confirming CHAT-V2-01 stays in v2 as a documented limitation; (2) `session/cancel` **is exposed** as a notification, with explicit protocol guarantees that the agent will continue emitting final `session/update` notifications after cancel, which means D-106 ("Stop keeps the partial") is achievable without workarounds — partial content is preserved on the wire, the renderer just needs to mark in-flight tool cards as `Stopped`.

**Primary recommendation:** Reuse what is already on disk. The 3.6 server-injected postMessage bridge is the canonical pattern for renderer↔deck iframe; `markdown-it@14` is already a dep (P3 help-text); the existing `acp-manager.ts` already routes every `session/update` notification through `enqueueChunk` → renderer push, and the renderer's `Chat.tsx` already classifies by `kind`. Phase 4's chat work is fundamentally a presentational rewrite of `Chat.tsx`'s renderer body — not an architectural change.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Streaming chat — depth & interrupt UX (CHAT-01..04, WORKSPACE-02, ITERATE-01):**

- **D-105: Design-faithful rich tool-call cards.** Per-tool renderer with icon + tool name + primary arg (path/cmd/pattern) + collapsible body for output/diff/file content. Renderers exist for Read, Write, Edit, Bash, Glob, Grep, Task; unknown tools fall back to a generic card with raw args/result. Matches `design/components/chat.jsx` Turn renderer (lines 118–250). Supersedes D-79 / D-103 (one-line mono tool markers were a 3.5/3.6 placeholder; Phase 4 replaces them).
- **D-106: Stop button keeps the partial.** Clicking Stop mid-stream cancels the ACP turn but preserves the partial assistant message in transcript and freezes any in-flight tool-call card with a `Stopped` badge. User can read what the agent had been doing and course-correct. Does NOT discard or hide partial content.
- **D-107: Auto-scroll resumes within ~80px of bottom.** Once the user scrolls away, jump-to-latest pill is visible and clickable. Auto-scroll re-engages when (a) user scrolls back within ~80px of the bottom, OR (b) user clicks the pill.
- **D-108: Copy button copies raw markdown source.** Per-message hover copy button copies the underlying markdown text. Per-code-fence copy buttons copy just the code text.
- **D-109: Click-on-deck-file-card jumps the viewer to the changed slide.** When a tool-call card represents a Write/Edit on `output/<slug>/presentation.html`, clicking the file row best-effort parses the changed content for a slide identifier and posts `{type:'deck-stage:navigate', index:N}` to the viewer iframe via the 3.6 server-injected bridge (D-100). For non-deck files, click reveals in OS file manager via `shell.showItemInFolder()`. Parse failure = silent no-op.

**Open existing & transcript (OPEN-01, OPEN-02):**

- **D-110: Transcript schema = UI-shaped turns.** `output/<slug>/.transcript.json` contains `{ schema: 'v1', turns: [{ id, role, content, toolName?, toolArgs?, toolResult?, timestamp, partial? }] }`. UI-shaped, not raw ACP frames.
- **D-111: Open-existing handoff = hidden system-style first user message.** `"Resuming deck at output/<slug>/presentation.html. Read it before any edits. Existing artifacts: ..."` sent as a normal user message; rendered as a small muted `Reopened deck` system row, collapsed by default.
- **D-112: Reopen renders full persisted transcript + session divider.** Below it: `New session — {timestamp}`. New turns land below.
- **D-113: Transcript writes are debounced 500ms after each turn completes; flush on teardown.**

**Tweaks bridge coordination (TWEAKS-01..05):**

- **D-114: Tweaks toggle placement in 3.6 viewer toolbar.** Sequence: `folder + path → reload-flash chip → [flex spacer] → Tweaks toggle → Export button → slide pager`. When deck has no `__edit_mode_available`, rendered `disabled={true}` with tooltip `"Deck does not expose Tweaks"`.
- **D-115: Empty-bridge handling — keep contract dumb.** No `hasControls` signal. Only `__edit_mode_available` decides button enable.
- **D-116: EDITMODE writes coordinate via 'write immediately + queue notice'.** On `__edit_mode_set_keys`: (1) update in-memory state, (2) write merged EDITMODE block to disk (file watcher reload follows), (3) queue ACP user message `user updated tweaks; re-read deck`. Last-write-wins accepted.
- **D-117: 250ms trailing-edge debounce on EDITMODE writes + notices.**
- **D-118: Tweaks notice UX = visible muted system row, collapsed by default.**

**Export & keyboard (EXPORT-01, EXPORT-02, KBD-01):**

- **D-119: Export trigger = synthetic user message asking the agent.** `"Export this deck to PPTX. Editable mode preferred; fall back to screenshots mode if needed."` Agent picks script vs vendored skill.
- **D-120: Export success surface = in-content toast with Reveal.** Detection: app watches ACP tool results for a `.pptx` path. Reveal → `shell.showItemInFolder(absPath)`. Toast auto-dismisses ~6s.
- **D-121: Keyboard focus model = global except in input fields; arrows gated to viewer focus.**
- **D-122: Specific key bindings.** `Cmd+N` new deck; `←`/`→` slide nav (viewer-focused); `F` fullscreen; `Esc` exit fullscreen / dismiss; `Cmd+,` no-op tooltip flash; `Cmd+B` toggle chat rail.

**Folded P2 defects:**
- **DEF-01:** stderr classifier dedup at the boundary.
- **DEF-02:** session-teardown log message rewrite when deferring on in-flight tool.

### Claude's Discretion

- Markdown library: `markdown-it` already in P3 deps for help-text — reuse for chat or pick lighter alternative. **Recommendation in this RESEARCH: reuse `markdown-it@14`.**
- Code-block syntax highlighting: bundled (`shiki`, `highlight.js`) or skipped in v1. **Recommendation: skip in v1 (CHAT-V2-02 already scoped).**
- Toast component implementation: portal vs. workspace-rooted — either works.
- Tool-card collapse state persistence: in-memory only (default). **Recommended: in-memory.**
- Auto-scroll detection threshold: 80px target ±20px during execution.
- D-109 jump-to-changed-slide parser strategy: `data-screen-label` lookup, ordinal counting, or simple AST diff. **Recommendation: see § Pattern 7 — try `data-screen-label` first, then ordinal.**
- Transcript schema migration: `schema: 'v1'` set; no migration plumbing needed in v1.
- Rich tool-card per-tool renderer extraction: one file per renderer vs. switch component. **Recommendation: per-file, see § Architecture Patterns.**

### Deferred Ideas (OUT OF SCOPE)

- Per-deck workspace-split persistence — global stays per P3 D-65; per-deck is v2 polish.
- Animated viewer presenter mode / fullscreen polish — basic F-toggle in D-122; richer presenter mode (slide thumbs, presenter notes pane) defers to v2.
- Notes pane drawer — speaker-notes data wiring is part of CHAT-01 file artifact rendering, but a dedicated notes pane is v2.
- Thumb strip across viewer bottom — depends on per-slide screenshots; v2.
- Transcript truncation policy — v1 ships without size limits; revisit if files exceed ~5MB.
- Transcript schema migration plumbing — defer until v2 introduces a v2 schema.
- Toast for Tweaks notice — D-118 uses an in-transcript system row.
- Settings panel (Cmd+, real target) — v2.
- Viewer-chrome customization (notes pane size, glass blur, wallpaper) — explicitly OOS per PROJECT.md §Out-of-Scope §6.
- 3-state speaker-notes — rejected in 3.6 D-86; stays binary.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| WORKSPACE-02 | Chat pane streams user messages, assistant reasoning/output, tool calls, file artifact references | § Streaming Chat Cluster — `Chat.tsx` already consumes `acp:chunk`; rewrite the Turn renderer body |
| CHAT-01 | Markdown, fenced code, tool-call cards, file artifact links | § Streaming Chat Cluster — `markdown-it@14` reuse, per-tool card pattern |
| CHAT-02 | Stop/interrupt button cancels in-flight | § Q2 ACP Cancellation — `session/cancel` notification |
| CHAT-03 | Hover copy on each message | § Streaming Chat Cluster — D-108 raw markdown source, code-fence copy |
| CHAT-04 | Auto-scroll + jump-to-latest pill on user scroll | § Streaming Chat Cluster — 80px threshold |
| ITERATE-01 | Conversational iteration verified end-to-end | Cross-cluster — composed of all the above |
| TWEAKS-01 | Tweaks button disabled until `__edit_mode_available` | § Tweaks Cluster — listen on iframe `message` event |
| TWEAKS-02 | Toggle on → `__activate_edit_mode` | § Tweaks Cluster — `iframe.contentWindow.postMessage` |
| TWEAKS-03 | Toggle off → `__deactivate_edit_mode` | § Tweaks Cluster |
| TWEAKS-04 | Persist edits in EDITMODE block + send agent notice | § Tweaks Cluster + § EDITMODE Parser |
| TWEAKS-05 | Decks without bridge keep button disabled | § Tweaks Cluster — D-115 |
| OPEN-01 | Open-existing → fresh ACP session + handoff message | § Open-Existing Cluster — synthesize and send via existing `acpSend` |
| OPEN-02 | Persisted transcript renders on reopen | § Open-Existing Cluster — `transcript-store` (renderer + main) |
| EXPORT-01 | PPTX export button delegates to existing `/deck` flow | § Export Cluster — synthetic message, no parallel impl |
| EXPORT-02 | Success toast + Reveal in OS file manager | § Export Cluster — `shell.showItemInFolder`, ACP tool result regex |
| KBD-01 | Cmd+N, ←/→, F, Esc, Cmd+,, Cmd+B | § Keyboard Cluster — focus-aware dispatch |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

CLAUDE.md is 100% RTK (Rust Token Killer) instructions. The single load-bearing rule:

- **All bash commands in plans MUST be prefixed with `rtk`**, including those inside `&&` chains. Pass-through is safe — RTK forwards unchanged when no dedicated filter exists.

This is already established practice in P3/3.5/3.6 plans; Phase 4 plans inherit it without modification.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Markdown rendering, syntax highlighting, tool-card UI | Renderer (React) | — | Pure presentation; no need to roundtrip through main |
| ACP chunk routing → Turn shape | Renderer | Main | Main already delivers `kind`-tagged chunks via `acp:chunk`; renderer reshapes into Turns |
| Stop button → cancel | Renderer | Main | Renderer triggers IPC; main owns the `session/cancel` send (already exists in `acp-manager.ts` line 700–706) |
| Transcript replay (read on reopen) | Main | Renderer | Disk read in main (no fs in renderer); renderer hydrates store |
| Transcript persistence (write debounced) | Main | Renderer | Renderer-known turn boundary triggers via IPC; main owns disk write + atomic rename |
| Open-existing handoff message | Main | — | Main composes context (`output/<slug>` listing) and calls existing `acp-manager.sendPrompt` before user gets keyboard focus |
| Tweaks toggle UI / iframe postMessage | Renderer | — | Direct `iframe.contentWindow.postMessage` on the React side |
| EDITMODE block parse + write | Main | — | Disk mutation; atomic-write contract (Pitfall #13); main is sole owner |
| Tweaks → ACP notice | Main | — | Reuses existing `acpSend` path; renderer just IPCs the merged-edits payload |
| Export trigger (synthetic message) | Renderer → Main | — | Renderer button → IPC → existing `acpSend` |
| Export detection (regex on tool result) | Main | Renderer | Main observes `session/update` `tool_call_update` content; pushes a new `export:detected` event |
| `shell.showItemInFolder` | Main | — | Electron `shell` is main-process API; renderer IPCs via new `export:reveal` channel |
| Keyboard shortcuts | Renderer | — | Browser-side `keydown` with focus detection; no main involvement except `Cmd+N` which routes to existing app-shell store |
| Chat collapse (Cmd+B) | Renderer | — | New `chatCollapsed` flag in `useWorkspaceStore` |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `markdown-it` | ^14 (already installed for P3 help-text) | Render assistant message markdown + code fences | Already a dep; no bundle hit; sanitization via `html: false` (D-54 P3 pattern); plugin-friendly for code-fence copy buttons. [VERIFIED: package.json line containing `"markdown-it": "^14"`] |
| `@agentclientprotocol/sdk` | 0.20.0 (transitive via `claude-agent-acp@0.31.0`) | Source of truth for cancel + sessionUpdate kinds + ToolKind enum | Authoritative; types match what `acp-manager.ts` already routes. [VERIFIED: node_modules/@agentclientprotocol/claude-agent-acp/package.json line 63] |
| `electron` `shell` API | Electron 41 (already a dep) | `shell.showItemInFolder(absPath)` for D-120 reveal | Cross-platform first-party; macOS Finder, Windows Explorer, Linux file managers (xdg). [CITED: https://www.electronjs.org/docs/latest/api/shell#shellshowiteminfolderfullpath] |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| Existing `acp-bridge.ts` / `acp-manager.ts` | n/a | Send `session/cancel`, `session/prompt` | All ACP send paths in Phase 4 (Stop, Tweaks notice, Export trigger, Open-existing handoff) |
| Existing `http-server.ts` injected bridge | n/a | Slide navigation from chat-side click handlers | D-109 jump-to-slide |
| `node:fs/promises` + `node:fs.rename` | Node 22 (Electron 41) | Atomic transcript + EDITMODE writes (Pitfall #13) | All disk mutations in Phase 4 |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `markdown-it` | `marked` | Smaller (~25KB vs 50KB) but lacks plugin ecosystem; we'd lose help-text consistency. Not worth the swap. [ASSUMED: bundle sizes from training data] |
| `markdown-it` | `react-markdown` | Component-tree integration is nice but adds 30KB+ remark/rehype runtime; markdown-it returns string we inject via `dangerouslySetInnerHTML` once sanitized. Faster + already in tree. |
| skip syntax highlighting in v1 | `shiki` | Shiki ships ~1MB+ with grammar JSONs and themes; load cost not justified for v1. CHAT-V2-02 already pushes this to v2. [CITED: REQUIREMENTS.md line 101 CHAT-V2-02] |
| skip syntax highlighting in v1 | `highlight.js` | ~50KB core but every language adds another 5–15KB; auto-detection accuracy mediocre. Same v2 deferral applies. |

**Installation (no new packages needed for the recommended path):**
```bash
# All required deps are already installed. Verify:
rtk pnpm list markdown-it
```

**Version verification:**
- `markdown-it@14`: confirmed installed in `package.json` [VERIFIED: grep on package.json].
- `@agentclientprotocol/claude-agent-acp@0.31.0` + `@agentclientprotocol/sdk@0.20.0`: confirmed in `node_modules/@agentclientprotocol/*/package.json` [VERIFIED: file contents read].

## Architecture Patterns

### System Architecture Diagram

```
┌──────────── Renderer (React) ────────────┐         ┌────────── Main (Node) ──────────┐
│                                          │         │                                  │
│  Chat.tsx ──── per-Turn renderer ────┐   │         │  acp-manager.ts                  │
│   ▲   ▲                              │   │         │   ▲      │                       │
│   │   │ subscribes to acpChunk ──────┼─◄──IPC ─────┘ session/update notifications     │
│   │   │                              │   │              │                              │
│   │   └─ Stop button ────IPC ──────────────────► acp:cancel handler ── session/cancel │
│   │       (uses existing acpSend?    │   │              │            (NDJSON stdin)   │
│   │       or new chat:stop channel)  │   │              ▼                              │
│   │                                  │   │         claude-agent-acp child (NDJSON)    │
│   │                                  │   │              │                              │
│   ▼                                  │   │              ▼                              │
│  transcript-store (renderer)          │  │         tool_call_update notifications      │
│   ▲   │ debounced flush per turn ────┼─►IPC ─────► transcript-store (main)            │
│   │   │                              │   │              ▼                              │
│   │   │                              │   │         export-detector (regex on .pptx)   │
│   │   │ replay on reopen ◄─────IPC ──┼───┘              │                              │
│   │   ▼                              │                  ▼                              │
│  Viewer.tsx ─── iframe → 127.0.0.1:N│   │         export:detected push event          │
│   │ (existing 3.6 bridge inj)        │   │                                              │
│   │                                  │   │         tweaks-bridge.ts                    │
│   ▼                                  │   │              ▲                              │
│  TweaksToggle ─postMessage─► iframe ─┘   │              │ tweaks:set-keys IPC          │
│  (already injected D-100)                │              │                              │
│                                          │              ▼                              │
│  ExportButton ─acpSend(synthetic msg)────────────► editmode-writer.ts                  │
│                                          │              │ (atomic write Pitfall #13)   │
│                                          │              ▼                              │
│                                          │         output/<slug>/presentation.html     │
│                                          │              │                              │
│                                          │              ▼ chokidar watcher (existing)  │
│                                          │         WS broadcast ── iframe reload       │
└──────────────────────────────────────────┘         └──────────────────────────────────┘
```

### Recommended Project Structure (delta only — Phase 4 additions)

```
src/main/
├── transcript-store.ts          # NEW — disk persistence, 500ms debounce, atomic write
├── editmode-writer.ts           # NEW — EDITMODE block parse + atomic merge-write
├── tweaks-bridge.ts             # NEW — receives tweaks:set-keys IPC, calls editmode-writer + acp notice
├── export-detector.ts           # NEW — taps acp-manager session/update stream, regex .pptx, push event
├── handoff.ts                   # NEW — generates open-existing first-message string
├── acp-classifier.ts            # NEW — DEF-01 dedup of stderr classifications
└── (existing files: acp-manager.ts, acp-bridge.ts, http-server.ts, ipc.ts, session-store.ts, ...)

src/renderer/
├── components/
│   ├── workspace/
│   │   ├── Chat.tsx             # MODIFY — Turn renderer rewrite (rich tool cards)
│   │   ├── Composer.tsx         # MODIFY — add Stop button to post-first-message footer
│   │   ├── JumpToLatestPill.tsx # NEW — D-107 pill
│   │   ├── CopyMessageButton.tsx# NEW (or inline) — D-108
│   │   └── turns/               # NEW — per-Turn renderers
│   │       ├── TurnUser.tsx
│   │       ├── TurnAssistant.tsx
│   │       ├── TurnTool.tsx
│   │       ├── TurnSystem.tsx
│   │       └── tools/
│   │           ├── ReadCard.tsx, WriteCard.tsx, EditCard.tsx
│   │           ├── BashCard.tsx, GlobCard.tsx, GrepCard.tsx
│   │           ├── TaskCard.tsx, GenericCard.tsx
│   ├── viewer/
│   │   ├── TweaksToggle.tsx     # NEW
│   │   ├── ExportButton.tsx     # NEW
│   │   └── ExportToast.tsx      # NEW
│   └── chrome/
│       └── Titlebar.tsx         # MODIFY — Cmd+N hookup
├── store/
│   ├── transcript-store.ts      # NEW — renderer side replay + write trigger
│   ├── keyboard-store.ts        # NEW (or hook) — focus-aware shortcut dispatch
│   └── workspace-store.ts       # MODIFY — add `chatCollapsed: boolean`
└── lib/
    ├── markdown.ts              # NEW — markdown-it config (mirrors P3 help-text config)
    └── keyboard.ts              # NEW — focus detection + shortcut dispatch helpers
```

### Pattern 1: ACP `session/update` → UI Turn shape

**What:** Map every `session/update` notification kind to a renderer-side `Turn`, accumulating chunks by `messageId` (when present) or by drift (current `Chat.tsx` does this already via `appendEntry` last-merge).

**ACP `sessionUpdate` kinds** [VERIFIED: `node_modules/@agentclientprotocol/sdk/schema/schema.json` lines 5861–5978]:
- `user_message_chunk` — echoed user input (already handled by `Chat.tsx`)
- `agent_message_chunk` — streaming assistant reply (text)
- `agent_thought_chunk` — internal reasoning (`Chat.tsx` currently DROPS this; rendered by design as "thinking" turn — we ADD support per D-105 design)
- `tool_call` — tool initiated
- `tool_call_update` — status / content / locations / rawOutput delta
- `plan` — agent execution plan (informational; not in scope for v1 chat — just ignore or render as system row)
- `available_commands_update` — slash-command list update (already handled by `acp-manager.ts`; not user-visible)
- `current_mode_update` — session mode switch (informational; ignore in v1)

**ToolCall fields** [VERIFIED: schema.json lines 6704–6762]:
- `toolCallId` (required) — stable handle for `tool_call_update` to match against
- `title` (required) — primary human-readable label (use as primary line of card)
- `kind` — `read | edit | delete | move | search | execute | think | fetch | switch_mode | other` (drives icon)
- `rawInput` — first-arg display value (file path for read/edit, command for execute, pattern for search)
- `rawOutput` — collapsible body
- `content[]` — `{ type: 'content' | 'diff' | 'terminal' }` blocks
- `locations[]` — file locations affected (drives D-109 click-to-jump for `presentation.html` location)
- `status` — `pending | in_progress | completed | failed` [VERIFIED: schema.json lines 6846–6875]

**Mapping for D-105 per-tool cards:**

| ACP `kind` | Phase-4 card | Primary line | Body |
|------------|--------------|--------------|------|
| `read` | ReadCard | `rawInput.file_path` (or `title`) | `rawOutput.content` snippet (collapsible) |
| `edit` | EditCard / WriteCard | `rawInput.file_path` | Diff (from `content[].type==='diff'`) or +N/-M counts |
| `search` | GlobCard / GrepCard | `rawInput.pattern` | result count + first 5 results |
| `execute` | BashCard | `rawInput.command` | stdout/stderr output (collapsible) |
| `other` (Task) | TaskCard | `title` (subagent name/desc) | progress as it streams |
| anything unknown | GenericCard | `title` | raw JSON dump of `rawInput` and `rawOutput` |

**Renderer must distinguish Read vs. Write/Edit by `rawInput` shape, not just `kind`:** Claude Code emits both Read and Write tools as `kind: 'read'` and `kind: 'edit'` respectively — but slide-verifier subagent and pptx skill use other tool names mapped into these kinds. Use `rawInput.file_path` presence as a hint; fallback to `title` parsing.

**Example** [CITED: live `acp-manager.ts` line 504 already routes the unmodified update payload to the renderer]:
```typescript
// From acp-manager.ts (existing, line 504):
enqueueChunk(rt, essential, { slug: rt.slug, kind, data: update });
// `update` is the full SessionNotification with toolCallId, title, kind, status, content[], etc.
```

### Pattern 2: ACP graceful turn cancellation

**What:** Send a `session/cancel` notification (no response expected). The agent SHOULD: stop LM requests, abort tool invocations, send pending updates, then respond to the original `session/prompt` request with `StopReason::Cancelled`.

**Confirmed by SDK** [VERIFIED: `node_modules/@agentclientprotocol/sdk/dist/acp.d.ts` lines 412–424]:
> "Upon receiving this notification, the Agent SHOULD: Stop all language model requests as soon as possible, Abort all tool call invocations in progress, **Send any pending session/update notifications**, Respond to the original session/prompt request with StopReason::Cancelled"

And [VERIFIED: same file lines 39–41]:
> "Clients SHOULD continue accepting tool call updates even after sending a session/cancel notification, as the agent may send final updates before responding with the cancelled stop reason."

**Implication for D-106:** No workaround needed. Partial assistant content stays in the transcript by virtue of having been delivered before cancel. We simply need to:
1. Capture the JSON-RPC request id of the in-flight `session/prompt` (it resolves with `stopReason: 'cancelled'`).
2. On Stop button: send `{ jsonrpc:'2.0', method:'session/cancel', params:{ sessionId } }` (already implemented in `acp-manager.ts` line 700–706 in the teardown path — extract into a public `cancelTurn(slug)` API).
3. Mark every `tool_call` whose `tool_call_update` never reached `status: 'completed' | 'failed'` as `status: 'cancelled'` in the renderer at the moment cancel is sent — but DO NOT REMOVE them from the transcript.
4. Render a `Stopped` badge on the partial assistant message.

**Existing main code already sends `session/cancel` on teardown** [VERIFIED: `acp-manager.ts` lines 700–706]; Phase 4 only needs to expose this through a new IPC channel (proposal: `chat:stop`).

### Pattern 3: ACP message edit/retry — NOT AVAILABLE

**What was searched:**
- `node_modules/@agentclientprotocol/sdk/dist/acp.d.ts` — searched for `rewind | truncate | deleteMessage | removeMessage | editMessage | userMessageId | edit_message`
- `node_modules/@agentclientprotocol/sdk/schema/schema.json` — same patterns

**Findings:** [VERIFIED: schema.json lines 1686, 4777, 4829]
- `messageId` exists as an **UNSTABLE** chunk-grouping field (all chunks of one assistant message share an id).
- `userMessageId` exists as an **UNSTABLE** echo-back in `PromptResponse` to confirm a client-supplied id.
- These provide message **identification** — but no protocol method to **rewind**, **delete**, or **edit-and-replay** from a specific user message.

**Adjacent capabilities considered and rejected as substitutes:**
- `unstable_forkSession` (schema lines 2710–2798) — creates a new session with copied context; useful for "branch from here" but is a different UX (the user sees a forked session, not an in-place edit). Marked UNSTABLE; not appropriate for v1.
- `loadSession` / `resumeSession` — reload existing session, not edit messages within it.

**Conclusion:** **CHAT-V2-01 (message edit/retry) stays in v2 as a documented limitation.** The v1 product ships without per-message edit/retry. If a user wants to redirect mid-turn they Stop and re-send.

This resolves G6 from the ROADMAP per Phase 4 plan-phase research mandate.

### Pattern 4: Transcript schema versioning (informational, D-110 already locked)

**What:** Brief survey of how comparable products structure persisted chat history.

| Product | Schema marker | Shape |
|---------|---------------|-------|
| Vercel AI SDK `useChat` | None by default; `experimental_attachments` field implies versioning by feature flag | `{role, content, parts?: [{type, text}], toolInvocations?: []}` — multi-part-content shape |
| Claude.ai chat export | None; relies on `@type` on each turn | Single text content per turn, tool calls inlined as JSON |
| Cursor chat history | Versioned via `version` int on file root | Turns with explicit `kind` field + `state` for partial flag |

D-110's `{ schema: 'v1', turns: [{ id, role, content, toolName?, toolArgs?, toolResult?, timestamp, partial? }] }` aligns most closely with Cursor's pattern — explicit `partial?` flag matches D-106's "partial preserved on Stop" behavior. The shape is sound; no recommendation to deviate. [ASSUMED: training-data familiarity with these products]

### Pattern 5: Markdown rendering — `markdown-it` config

**Config (mirrors P3 D-54 pattern):**
```typescript
// src/renderer/lib/markdown.ts
import MarkdownIt from 'markdown-it';

export const md = new MarkdownIt({
  html: false,         // sanitization (D-54 P3 pattern)
  linkify: true,       // auto-link bare URLs
  breaks: false,       // Claude.ai-style: explicit \n only
  typographer: false,  // no smart quotes — keep raw text faithful
});

// Override fence renderer to add per-block <button data-copy-text="...">
const defaultFence = md.renderer.rules.fence!;
md.renderer.rules.fence = (tokens, idx, opts, env, self) => {
  const html = defaultFence(tokens, idx, opts, env, self);
  const code = tokens[idx].content;
  const safe = code.replace(/"/g, '&quot;');
  return html.replace('<pre>', `<div class="md-fence" data-copy-text="${safe}"><pre>`)
             .replace('</pre>', '</pre></div>');
};

export function renderMarkdown(src: string): string {
  return md.render(src);
}
```

Renderer side then attaches a delegated click listener on `[data-copy-text]` for D-108 per-fence copy.

### Pattern 6: Per-tool card structure (D-105)

**One file per renderer.** The `switch` alternative was considered but the per-tool cards have meaningful divergence (BashCard collapses to first 3 lines; EditCard renders unified diff; GlobCard renders result count + first matches) that ends up cleaner as separate components than a giant switch with conditional sub-renders. The Generic fallback handles `title`-only data, so unrecognized kinds always render acceptably.

**Mapping `kind` → Card component:** done in `TurnTool.tsx` via a small static map:
```typescript
const TOOL_CARDS: Record<string, ComponentType<ToolCardProps>> = {
  read: ReadCard,
  edit: EditCard,
  search: GrepCard, // or GlobCard if rawInput shape signals glob
  execute: BashCard,
  // ... other → GenericCard
};
```

### Pattern 7: D-109 "jump to changed slide" parser

**Recommended strategy: best-effort, tiered fallback.**

1. **Tier 1 — `data-screen-label` lookup.** If the agent's Edit/Write tool result contains a `<section data-screen-label="...">` line in the diff, capture the label string. Then post `{type:'deck-stage:slide-by-label', label}` to the iframe — but the existing 3.6 bridge only supports index navigation. **Either: (a)** extend the injected bridge to handle label-based nav (one extra branch in the inline script in `http-server.ts`); or **(b)** in main, parse the label → ordinal mapping at injection time and pass index. Option (a) is cheaper because the label-to-index mapping changes with every save and main can't statically know it. **Recommendation: (a)** — extend the bridge to accept `{type:'deck-stage:navigate', label:'...'}` by walking `<section[data-screen-label]>` siblings.

2. **Tier 2 — section ordinal counting.** Parse the diff for the first `<section>` line number that appears in the changed range; count `<section>` tags above it in the file. Post the index.

3. **Tier 3 — silent no-op.** Per D-109 explicitly: "If parsing fails, no-op silently — never throw or show an error."

The diff content is in `tool_call.content[].type === 'diff'` per ACP schema [VERIFIED: schema.json lines 6786–6800]. For Edit (string-replace) tools, we get the new content and old content — Tier 1's label match works on the new content. For Write (whole-file rewrite), parsing the full HTML inline is wasteful — Tier 2's ordinal of the first changed line is cheaper if we have line-level diff data; if we have whole-content only, fall back to Tier 3.

### Pattern 8: EDITMODE block parse + atomic merge-write

**The contract** [VERIFIED: PROJECT.md DECK-CLI-10 + grep on output decks]:
- Markers: `/*EDITMODE-BEGIN*/` ... `/*EDITMODE-END*/`
- Content between markers: a JSON object literal as a JS expression assignment, e.g. `window.__EDITMODE = { padding: 20, accent: "#ff6b6b" };`

**Parser approach: regex (not a full tokenizer).** The block is JS-syntax inside an HTML `<script>` element, but the markers themselves are unambiguous and the content is typed as plain JSON-on-the-RHS-of-an-assignment. A regex parser is sufficient and matches the contract precision:

```typescript
// src/main/editmode-writer.ts (sketch)
const BEGIN = '/*EDITMODE-BEGIN*/';
const END = '/*EDITMODE-END*/';

export function parseEditmodeBlock(html: string): {
  before: string; jsBody: string; after: string; existing: Record<string, unknown>;
} | null {
  const i = html.indexOf(BEGIN);
  const j = html.indexOf(END, i + BEGIN.length);
  if (i < 0 || j < 0) return null;
  const jsBody = html.slice(i + BEGIN.length, j);
  // Pull the first {...} balanced object after `=`. This is intentionally
  // strict — any deviation falls through to "preserve existing" behavior.
  const m = jsBody.match(/=\s*(\{[\s\S]*?\})\s*;?\s*$/);
  let existing: Record<string, unknown> = {};
  if (m) {
    try { existing = Function('"use strict";return (' + m[1] + ')')(); } catch { /* keep empty */ }
  }
  return {
    before: html.slice(0, i + BEGIN.length),
    jsBody,
    after: html.slice(j),
    existing,
  };
}
```

**Atomic write** [Pitfall #13]: write to `presentation.html.tmp` in the same directory, then `fs.rename` to replace. POSIX guarantees atomicity within a single filesystem; Windows NTFS guarantees it via `MoveFileEx(MOVEFILE_REPLACE_EXISTING)` which `fs.rename` maps to.

**Reload coordination:** Each write triggers the chokidar watcher, which already has the 800ms debounce (P2 D-46 / Pitfall #4). The 250ms EDITMODE write debounce (D-117) and the 800ms watcher debounce do not interfere — the EDITMODE write debounce coalesces UI events into one disk write; the watcher debounce coalesces disk events into one iframe reload. They stack cleanly.

### Anti-Patterns to Avoid

- **Re-architecting `acp-manager.ts`.** It already streams every `session/update` to the renderer. Don't add new ACP plumbing; add new IPC channels that consume the existing stream.
- **`window.parent.postMessage(msg, '*')` for navigation.** Always specify the explicit target origin (`http://127.0.0.1:<port>`) per Pitfall integration table.
- **Touching `assets/viewer.html` or `assets/deck-stage.js`.** D-46 forbids this. Bridge enhancements live in the server-side inject in `http-server.ts`.
- **Hand-rolling a markdown sanitizer.** `markdown-it` with `html: false` already strips raw HTML.
- **Synchronous EDITMODE write while iframe reload is in flight.** Use atomic temp+rename so a partial write is impossible.
- **Renaming/restructuring P3.6 components for cosmetic consistency.** Phase 4 is additive; preserve all 3.6 surfaces (D-95 chat header, D-78 light glass, D-100 bridge).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Markdown parsing + code-fence detection | A custom regex tokenizer | `markdown-it@14` (already installed) | Fenced code, nested lists, links, escapes — all edge-cases that bite at scale |
| Cross-platform OS file-manager reveal | `child_process.spawn('open' / 'explorer' / 'xdg-open')` | `shell.showItemInFolder()` from `electron` | First-party, handles macOS Finder selection state, Windows Explorer `/select` arg, Linux file-manager dispatch |
| Atomic file write | `fs.writeFile` + crash → corrupted EDITMODE block | `fs.writeFile` to `.tmp` + `fs.rename` | NTFS doesn't have `O_TMPFILE`; rename is the only cross-platform atomic-replace primitive |
| ACP cancellation primitive | Killing the child process | `session/cancel` notification | Killing breaks subsequent turns and forces respawn cold-start; SDK guarantees pending updates are emitted before stopReason resolves |
| Debounce | `setTimeout`-spam pattern | A single `clearTimeout`/`setTimeout` ref per debounce window | The 250ms / 500ms / 800ms windows in Phase 4 are independent — already validated in P2/P3 |
| Iframe focus detection | `document.hasFocus()` only | `document.activeElement === iframeRef.current` + iframe `focus`/`blur` events | iframe focus is its own concept; `activeElement` returns the iframe element when focus is inside it |

**Key insight:** Phase 4 is mostly composition over existing primitives. Every entry above already has a chosen library or has had its strategy locked by a prior phase. The risk profile of this phase is renderer presentation (markdown rendering, tool-card layout fidelity vs. design) — not new technical territory.

## Common Pitfalls

### Pitfall 1 (NEW): Stop-then-Cancel race when partial frame already in flight

**What goes wrong:** Renderer clicks Stop, IPC fires `chat:stop`, main sends `session/cancel`. The agent has already serialized one more `tool_call_update` chunk to stdout. That chunk arrives at the renderer AFTER the `Stopped` badge was set, and the renderer's reducer flips the tool back to `in_progress`.

**Why it happens:** SDK explicitly notes [VERIFIED: acp.d.ts lines 39–41] that clients should continue accepting updates after cancel.

**How to avoid:** When the renderer triggers Stop, set a `cancelInProgressByTurnId` flag in transcript-store. Any subsequent `tool_call_update` for that turn id that doesn't have `status: 'cancelled' | 'completed' | 'failed'` is rendered into the card BUT the card's `Stopped` badge stays sticky. Only flip the badge off if the agent itself transitions the tool to `completed`.

**Warning signs:** Stop button visually flips back to "thinking" UI mid-cancel.

### Pitfall 2 (NEW): Auto-scroll bounces during a burst of `agent_message_chunk`

**What goes wrong:** D-107 says auto-scroll resumes within ~80px of bottom. If we measure on every chunk and scroll on every chunk, smooth-scroll behavior fights with the user's scroll-up gesture.

**How to avoid:** Two separate listeners — (a) chunk-arrival listener performs a single `requestAnimationFrame`-coalesced scroll IF `isAtBottom` (computed once in the effect, not per chunk); (b) user `scroll` event has its own debounced handler that checks proximity to bottom and updates `isAtBottom`. They never write to the same state in the same tick.

### Pitfall 3 (NEW): Open-existing handoff arrives before ACP session is ready

**What goes wrong:** D-111 says we send a hidden first user message after fresh-session spawn. If we send it via `acpSend` immediately after `sessionAcquire` resolves, but the renderer also acquires session-status push events that haven't yet flipped to `READY`, the message can race.

**How to avoid:** Wait for `session:status` push event to transition to a state where `session/new` has resolved (look at `acp-manager.ts` line 421 — `session:status` emits `state=READY` after `session/new` response). Sequence: `sessionAcquire` → wait for `session:status: READY` → `acpSend(handoff)`. Existing `acquireAcpSession` returns once the bridge is set up but BEFORE `session/new` resolves [VERIFIED: acp-manager.ts lines 158–204] — so blindly chaining is wrong. Use the IPC push event as the trigger.

### Pitfall 4 (NEW): EDITMODE write while agent is in TOOL_PENDING for a `Write(presentation.html)`

**What goes wrong:** P2 Pitfall #5 (EDITMODE race) is mitigated by D-116's "best-effort + agent notice" stance. But if the watcher reload from the EDITMODE write fires while the agent's own write is in flight, the agent's write may overwrite ours within seconds. D-116 explicitly accepts this last-write-wins.

**How to avoid:** This is documented as "accepted" — but the implementation must (a) NOT crash on the agent's overwrite (parser returns `null`, writer no-ops), and (b) the queued ACP notice ("user updated tweaks; re-read deck") still goes out so the agent re-reads on next turn boundary. Verify post-write that the file STILL has `EDITMODE-BEGIN` markers; if not (agent overwrote without our block), do NOT re-inject silently — let the agent's next turn handle it. Re-injecting risks corrupting agent's in-context HTML.

### Pitfall 5 (NEW): Markdown XSS via `dangerouslySetInnerHTML`

**What goes wrong:** Rendering markdown to HTML with `markdown-it({ html: false })` and inserting via `dangerouslySetInnerHTML`. Configured correctly, `html: false` strips inline HTML — but if a future tweak enables `html: true`, the chat becomes an XSS surface.

**How to avoid:** Lock `html: false` in `src/renderer/lib/markdown.ts`. The Biome linter does not catch this; add a code comment + the file should never be edited to enable `html`. Optional belt-and-braces: also set CSP `script-src 'self'` (current CSP allows `unsafe-inline` per D-39 because the injected bridge needs it — but the renderer window's CSP is separate from the iframe's CSP, both should be checked).

### Pitfall 6 (existing — Pitfall #5): EDITMODE race
Already covered by D-116; design accepts last-write-wins. No new mitigation needed.

### Pitfall 7 (existing — Pitfall #4): Reload storm
Already mitigated by 800ms watcher debounce (P2). EDITMODE writes trigger the watcher which then debounces — no compounding issue. The 250ms EDITMODE write debounce (D-117) and 800ms watcher debounce stack additively, not multiplicatively.

## Code Examples

### Streaming Chat — Stop button wiring (renderer + main)

```typescript
// src/main/ipc.ts — add new channel
export const CHANNELS = {
  ...,
  chatStop: 'chat:stop',
} as const;

// src/main/acp-manager.ts — expose cancel
export async function cancelTurn(slug: string): Promise<{ ok: boolean }> {
  const rt = runtimes.get(slug);
  if (!rt || !rt.acpSessionId) return { ok: false };
  rt.bridge.send({
    jsonrpc: '2.0',
    method: 'session/cancel',
    params: { sessionId: rt.acpSessionId },
  });
  return { ok: true };
}
// Source: existing pattern — acp-manager.ts line 700–706 already does exactly this in the teardown path
```

### Tweaks — iframe postMessage + EDITMODE write

```typescript
// src/renderer/components/viewer/TweaksToggle.tsx (sketch)
function postToDeck(iframe: HTMLIFrameElement, msg: unknown, port: number): void {
  iframe.contentWindow?.postMessage(msg, `http://127.0.0.1:${port}`);
}

// Listener in same component (or via main → IPC)
useEffect(() => {
  function onMessage(e: MessageEvent): void {
    if (e.origin !== `http://127.0.0.1:${port}`) return;
    if (e.data?.type === '__edit_mode_available') setEnabled(true);
    if (e.data?.type === '__edit_mode_set_keys') {
      window.electronAPI.tweaksSetKeys(slug, e.data.edits);  // → main
    }
  }
  window.addEventListener('message', onMessage);
  return () => window.removeEventListener('message', onMessage);
}, [port, slug]);
// Source: pattern from existing assets/viewer.html lines 158–177 (listener); CONTEXT.md D-114, D-116
```

### Export — synthetic message + .pptx detection regex

```typescript
// src/main/export-detector.ts (sketch)
const PPTX_PATH_RE = /([\/\\][\w.\-\/\\]+\.pptx)\b/;

export function detectExportPath(rawOutput: unknown): string | null {
  if (typeof rawOutput === 'string') {
    const m = rawOutput.match(PPTX_PATH_RE);
    if (m) return m[1];
  }
  if (rawOutput && typeof rawOutput === 'object') {
    // tool result content blocks: scan all string fields
    for (const v of Object.values(rawOutput as Record<string, unknown>)) {
      const found = detectExportPath(v);
      if (found) return found;
    }
  }
  return null;
}
// Source: scripts/export_pptx.mjs line 145 prints `Done. <absPath>` to stdout; vendored pptx skill writes via PptxGenJS which returns the path. Both surface as a string somewhere in tool_call.rawOutput.
```

### `shell.showItemInFolder` reveal

```typescript
// src/main/ipc.ts — handler
import { shell } from 'electron';
ipcMain.handle(CHANNELS.exportReveal, (_e, absPath: string) => {
  shell.showItemInFolder(absPath);
  return { ok: true };
});
// Source: Electron docs — https://www.electronjs.org/docs/latest/api/shell#shellshowiteminfolderfullpath
// Cross-platform: macOS Finder, Windows Explorer (with /select arg), Linux (xdg-open's parent dir + selection where supported)
```

### Keyboard shortcut dispatch with focus awareness

```typescript
// src/renderer/lib/keyboard.ts
export function isInputFocused(): boolean {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || el.getAttribute('contenteditable') === 'true';
}

export function isViewerFocused(viewerEl: HTMLElement | null): boolean {
  if (!viewerEl) return false;
  return viewerEl.contains(document.activeElement) ||
         document.activeElement?.tagName === 'IFRAME';
}

// In a React effect at app shell level:
useEffect(() => {
  function onKey(e: KeyboardEvent): void {
    const inInput = isInputFocused();
    const meta = e.metaKey || e.ctrlKey;
    if (meta && e.key === 'b') { e.preventDefault(); toggleChatCollapsed(); return; }
    if (meta && e.key === 'n') { e.preventDefault(); newDeck(); return; }
    if (meta && e.key === ',') { e.preventDefault(); flashSettingsTooltip(); return; }
    if (e.key === 'Escape') { exitFullscreenOrDismissToast(); return; }
    if (inInput) return;
    if (e.key === 'f' || e.key === 'F') { toggleFullscreen(); return; }
    if (isViewerFocused(viewerRef.current)) {
      if (e.key === 'ArrowLeft') postToDeck({type:'deck-stage:navigate', direction:'prev'});
      if (e.key === 'ArrowRight') postToDeck({type:'deck-stage:navigate', direction:'next'});
    }
  }
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}, []);
// Source: D-121, D-122; standard browser focus model
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Phase 3.5/3.6 mono-tool markers (D-79, D-103) | Per-tool rich cards (D-105) | Phase 4 (this) | Replaces inline `⚙ Read foo.html` strings with structured cards matching design |
| Phase 2 ad-hoc cancel-on-teardown | Public `cancelTurn(slug)` API | Phase 4 | Same primitive (`session/cancel`), exposed for runtime cancel |
| `@zed-industries/claude-code-acp` | `@agentclientprotocol/claude-agent-acp` | March 2026 (per PROJECT.md) | Already migrated in Phase 2; not a Phase 4 change but locked |

**Deprecated/outdated:**
- ACP message-edit/retry as v1: speculation that ACP "might" expose this — VERIFIED FALSE this research session. Stays v2.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `marked` bundle ~25KB and `markdown-it` ~50KB; recommendation favors reuse over swap | Standard Stack — Alternatives | Low — recommendation is "reuse what's installed", which holds regardless of exact byte counts |
| A2 | Vercel AI SDK / Cursor / Claude.ai transcript schemas as described in Pattern 4 | Pattern 4 | Low — informational only; D-110 schema is locked |
| A3 | `shell.showItemInFolder` works on Linux file managers via xdg dispatch | Don't Hand-Roll table | Low — primary v1 target is macOS+Windows per SHELL-01; Linux is best-effort |
| A4 | Claude Code emits ACP `kind: 'edit'` for both Edit and Write tools | Pattern 1 mapping table | Medium — if Claude emits different kinds, we just route both to a common card; renderer falls back to GenericCard for unknowns |
| A5 | `pptxgenjs` and the vendored `pptx` skill report the output `.pptx` path in `tool_call.rawOutput` as a string | Code Examples — Export Detection | Medium — if path is in `content[].type==='content'` text blocks instead, the regex still works because we recurse over all string fields. If the path appears nowhere in any tool result, EXPORT-02 detection silently fails. Mitigation: also subscribe to filesystem events on `output/<slug>/*.pptx` as a backup detection signal |
| A6 | The default `output/<slug>` workspace contains no symlinks that confuse the EDITMODE atomic-rename | EDITMODE write | Low — `fs.rename` cross-device fails with EXDEV, which is fine to surface as an error to the user |

## Open Questions

1. **How does the slide-verifier subagent report tool calls in the ACP stream?**
   - What we know: subagents are spawned by Claude Code (the parent agent) via the Task tool. Each sub-tool execution emits `tool_call`/`tool_call_update` notifications.
   - What's unclear: whether sub-tools nest under a parent `tool_call` or stream as siblings; design's TaskCard pattern (lines 199–235 in `chat.jsx`) suggests siblings with explicit `subagent` kind.
   - Recommendation: render Task-tool calls (`kind: 'other'` with title containing `Task` or specific subagent name) into TaskCard; treat sub-tool calls as their own top-level cards for v1 (no nesting). Revisit if design walkthrough shows the user expects nesting.

2. **Should CHAT-V2-04 "Session status indicator (model name + live activity dot)" be promoted to v1?**
   - 3.6 D-95 already added the ChatHeader + ACP status dot.
   - Model name display is trivial since `acp-manager` already receives `available_commands_update` and we can add a `current_mode_update` listener for model.
   - Recommendation: not in scope for Phase 4; CONTEXT.md does not list it. Defer.

3. **D-119 says agent picks export script vs. skill. What if agent picks neither and tries a third path?**
   - Mitigation: detection regex (Pattern + Code Example) is path-shape-based, not tool-name-based. As long as the agent eventually produces a `.pptx` file in the workspace and surfaces its path in any tool result, detection works.

## Environment Availability

Phase 4 is overwhelmingly code/config. The only external runtime dependency is the agent's own export pipeline (Playwright + LibreOffice for screenshot mode; PptxGenJS via vendored skill for editable mode) — but per D-119 the desktop app does NOT spawn export tools directly. The agent runs them inside its existing ACP child process which already inherits BOOT-07's resolved tool paths.

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| `markdown-it` | CHAT-01 markdown rendering | ✓ (already installed) | ^14 | — |
| `electron.shell` | EXPORT-02 reveal | ✓ (Electron 41 builtin) | builtin | — |
| `@agentclientprotocol/claude-agent-acp` | All ACP send paths | ✓ (already installed) | 0.31.0 | — |
| `chokidar` watcher | EDITMODE reload (existing) | ✓ (P2) | existing | — |
| Playwright Chromium | Agent-side export | Inherited from BOOT-07 | per pyproject.toml | Agent surfaces its own missing-deps error if Chromium absent |

**Missing dependencies with no fallback:** None.
**Missing dependencies with fallback:** None — Phase 4 is 100% additive to an already-bootstrapped P3.6 environment.

## Validation Architecture

**Phase config:** `workflow.nyquist_validation: false` (verified in `.planning/config.json` line 21).

**Approach:** Phase 4 is renderer-heavy with Electron — testable seams exist (markdown.ts, editmode-writer parse/merge, export-detector regex, transcript-store JSON shape, keyboard.ts focus checks) but the load-bearing UX (Stop preserves partial, auto-scroll, jump-to-slide, Tweaks bridge wiring) is best validated by manual UAT against `design/components/chat.jsx`. Plan 04-06 success criteria align with manual UAT. **Defer formal Nyquist sampling to v2 if/when nyquist_validation is enabled.**

Lightweight unit-test seams the planner MAY add (none required):
- `src/main/editmode-writer.ts` — `parseEditmodeBlock(html)` + `mergeEdits(existing, updates)` are pure functions
- `src/main/export-detector.ts` — `detectExportPath(rawOutput)` is a pure function
- `src/renderer/lib/markdown.ts` — `renderMarkdown(src)` snapshot test
- `src/renderer/lib/keyboard.ts` — `isInputFocused()`, `isViewerFocused()` with synthetic activeElement

If the planner chooses to add these, use the existing test infrastructure if any (none detected — `pnpm test` is not configured) — otherwise leave unit tests out of v1 per the explicit nyquist_validation: false setting. Plans should rely on the established `pnpm lint && pnpm typecheck && pnpm package` gate.

## Sources

### Primary (HIGH confidence)
- `node_modules/@agentclientprotocol/sdk/dist/acp.d.ts` (v0.20.0) — cancellation semantics (lines 39–41, 412–424), session lifecycle methods, NO message edit/retry surface
- `node_modules/@agentclientprotocol/sdk/schema/schema.json` — sessionUpdate enum (lines 5861–5978), ToolCall shape (6704–6762), ToolCallStatus enum (6846–6875), ToolKind enum (6937–6991)
- `node_modules/@agentclientprotocol/claude-agent-acp/package.json` — confirmed v0.31.0 with sdk@0.20.0
- `src/main/acp-manager.ts` — existing cancel pattern (lines 700–706), session/update routing (lines 456–507)
- `src/main/acp-bridge.ts` — NDJSON framing, bounded queue policy
- `src/main/http-server.ts` — D-100 server-side bridge inject (lines 28–68), CSP (lines 22–26)
- `assets/viewer.html` — existing `__edit_mode_*` listener (lines 158–177)
- `output/{demo-deck,repo-intro}/presentation.html` — confirmed deck-side bridge emits `__edit_mode_set_keys` and `__edit_mode_available`
- `scripts/export_pptx.mjs` — confirms `Done. <absPath>` stdout output (line 145)
- `package.json` — confirmed `markdown-it@^14` already installed
- `.planning/config.json` — confirmed `nyquist_validation: false`

### Secondary (MEDIUM confidence)
- Electron docs — `shell.showItemInFolder` cross-platform behavior (https://www.electronjs.org/docs/latest/api/shell)
- ACP protocol docs — referenced from inline JSDoc in acp.d.ts (https://agentclientprotocol.com/protocol/prompt-turn#cancellation)

### Tertiary (LOW confidence)
- Comparable products' transcript schemas in Pattern 4 — informational only; D-110 schema is locked regardless

## Metadata

**Confidence breakdown:**
- ACP cancellation behavior: HIGH — verified via SDK source + schema
- ACP message-edit/retry availability: HIGH — exhaustively searched SDK + schema; not present
- Standard stack: HIGH — packages verified in `node_modules`
- Architecture patterns: HIGH — based on existing P2/P3/3.6 surfaces in this repo
- Per-tool card mapping (Pattern 1): MEDIUM — ToolKind enum is canonical, but per-tool `rawInput` shape varies by Claude Code release; renderer must defensively handle missing fields
- D-109 jump-to-slide parser: MEDIUM — best-effort by design; no risk to data integrity even if mis-implemented
- Pitfalls (1–5 new): HIGH for behavior; MEDIUM for incidence rates
- Validation Architecture: HIGH — `nyquist_validation: false` is explicit in config

**Research date:** 2026-04-28
**Valid until:** 2026-05-12 (14 days — ACP SDK is moving fast; re-verify message-edit/retry availability if a 0.32+ release ships before plan execution)
