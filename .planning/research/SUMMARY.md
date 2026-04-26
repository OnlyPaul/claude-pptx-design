# Project Research Summary

**Project:** claude-pptx-design Desktop App
**Domain:** Electron desktop app wrapping a Claude Code CLI workflow; ACP-based agent transport; live HTML deck preview
**Researched:** 2026-04-26
**Confidence:** HIGH

## Executive Summary

This project layers a thin Electron shell on top of a mature CLI deck-authoring workflow that already exists in this repo. The shell adds three things the CLI can't: a gallery home, a chat+viewer split workspace, and live deck reload. The agent itself stays vanilla Claude Code, spawned per-deck via the Agent Client Protocol over stdio JSON-RPC.

The recommended stack is **Electron 41 + Electron Forge 7 + Vite 8 + React 19 + TypeScript 6 + Tailwind v4**, with `@agentclientprotocol/claude-agent-acp@0.31.0` as the agent bridge. **Critical: the original `@zed-industries/claude-code-acp` package was deprecated and renamed to `@agentclientprotocol/claude-agent-acp` in March 2026** — the PRD and PROJECT.md have been migrated.

The biggest risks are not technology choices — they are integration races at the boundaries: stdio backpressure between the ACP child and the renderer, the EDITMODE persistence path racing the agent's own `Write` tool calls, and `uv` not appearing on `PATH` inside an Electron-spawned shell. These must be designed for in the foundational phases, not retrofitted.

## Key Findings

### Recommended Stack

See `STACK.md` for full version pinning and rationale. Highlights:

**Core technologies:**
- **Electron 41.3.0** — Chromium 146 + Node 24; Tauri rejected for rendering drift
- **Electron Forge 7** with `@electron-forge/plugin-vite` — first-party tooling, ASAR integrity, universal macOS builds
- **React 19 + TypeScript 6 + Vite 8** — current stable; do NOT chase TS 7.0 Beta
- **Tailwind v4 via `@tailwindcss/vite`** — CSS-first; compatible with the `design/` prototype's CSS-variable + glass-primitive language
- **`@agentclientprotocol/claude-agent-acp@0.31.0`** — the canonical ACP adapter (renamed from `@zed-industries/claude-code-acp`)
- **uv 0.11.7** for Python toolchain; `uv run` invocation everywhere
- **`chokidar 5` + `ws 8` + `express 5`** for the localhost file server + live-reload bridge
- **Zustand 5 + Zutron** for state, with cross-process IPC bridging
- **`@electron/notarize` + `@electron/osx-sign` + `update-electron-app`** for distribution

**Locked decisions (do not revisit):** Electron over Tauri (PRD §6.6); ACP via the renamed `@agentclientprotocol/claude-agent-acp` package; uv as the Python toolchain (PRD §6.8).

### Expected Features

See `FEATURES.md` for the full landscape. The PRD covers the macro structure well, but research surfaced **26 coverage gaps**. Five are HIGH severity and should be resolved before requirements lock:

| Gap | What's missing | Severity | Recommendation |
|---|---|---|---|
| **G6** Message edit/retry | PRD doesn't specify; Zed docs warn ACP external agents may not support this | High | **Defer to v2 with a note**: only add if `@agentclientprotocol/claude-agent-acp` exposes the capability. Don't promise it in v1. |
| **G11/G12** Viewer empty + error states | First-time users see a blank right pane; iframe failures have no surface | High | **Add to v1** as `VIEWER-03/VIEWER-04`. Trivial to spec, painful UX without. |
| **G14** Live-reload debounce | Agent writes 12 files in 800ms; naive watcher reloads on partial state | High | **Add to v1** as part of `LIVE-01`. Debounce window 300–500ms; pair with EDITMODE write coordination. |
| **G18** ACP crash / reconnect recovery | No spec for what happens if the child dies | High | **Add to v1** as `ACP-05`. Auto-respawn with a single banner; surface error to user. |
| **G19** Transcript storage format | OPEN-02 requires persisted transcripts but doesn't say how/where | High | **Decide before v1**: recommend `output/<slug>/.transcript.json` (per-deck JSON, schema TBD in plan-phase). |
| **G23** Export success surface | Multi-minute export has no completion feedback | High | **Add to v1** as `EXPORT-02`. Toast + Reveal-in-Finder action. |

Lower-severity gaps (G1, G2, G3, G4, G5, G7–G10, G13, G15–G17, G20–G22, G24–G26) are itemized in `FEATURES.md`. Most are low-effort additions; a few (gallery search/sort, app menu bar) can ship v1.x.

**Must have (table stakes for v1):** all PRD `Active` requirements + G11, G12, G14, G18, G19, G23 (above) + core keyboard shortcuts (G25) + composer command preview (G3) + speaker-notes flag toggle (G4) + stop/interrupt button (G7).

**Should have (differentiators we can defer):** gallery search/sort (G2), per-dep help in bootstrap (G20/G21), app menu bar (G26), full keyboard map.

**Defer (v1.x or later):** message edit/retry pending ACP capability check (G6); workspace switching (out of v1 per PRD §6.3).

### Architecture Approach

See `ARCHITECTURE.md` for the full process topology. Core idea: **main process owns every long-lived resource** (ACP children, HTTP server, file watchers, transcript I/O, EDITMODE writes); the renderer holds only IPC channels and DOM.

**Major components:**
1. **Renderer** — React UI: gallery, chat pane, viewer iframe, Tweaks postMessage bridge, WS client. State via Zustand+Zutron.
2. **Main process services** — ACP session manager (per-deck), localhost HTTP server (random port), chokidar file watcher, transcript JSON I/O, EDITMODE rewriter, bootstrap orchestrator.
3. **ACP child process** — `claude-agent-acp` binary, one per active deck. Inherits repo's `.claude/` config, skills, permissions.
4. **Python subprocesses (grandchildren)** — `uv run python scripts/verify.py` etc., shelled out by the ACP child via its Bash tool. Not directly spawned by main.

**Recommended build order** (drives roadmap phase ordering):
1. **Foundation** — uv migration of repo (`pyproject.toml`, `uv.lock`, doctor.sh update); Electron+Forge+Vite scaffold. Everything else depends on these.
2. **Risky integrations early** — ACP session manager + localhost HTTP server + WS file-watch, tested against a stub renderer. Surface protocol surprises before UI is blocked on them.
3. **Bootstrap** — blocking dependency check + GUI installer. Required for any user to reach the app.
4. **Core flows** — Gallery + new-deck composer + workspace shell. First end-to-end path.
5. **Streaming + live preview + Tweaks** — chat rendering, live reload, Tweaks persistence, open-existing flow, export button.

### Critical Pitfalls

See `PITFALLS.md` for the full set. The four most dangerous, in order:

1. **stdio Deadlock from Unread ACP Output** — OS pipe buffer fills (64KB macOS, 4KB default Windows) when renderer is slow to consume during large deck generation. Silent, load-triggered, painful to fix late. **Prevention:** drain ACP stdout in main as fast as it arrives, even if renderer hasn't requested; backpressure with bounded queue + drop-oldest for non-essential telemetry.

2. **EDITMODE Block Race — Agent Overwrites User's Tweak** — agent holds stale `presentation.html` in context, writes a new version, silently discards EDITMODE block app just persisted. Undermines TWEAKS-04. **Prevention:** when an EDITMODE write lands, send a notice into the ACP session ("user updated tweaks; re-read deck before next edit"). Document this as a known limitation if it can't be fully solved in v1.

3. **`uv` Not in PATH Inside Electron-Spawned Shell** — Finder/Explorer launches don't source `~/.zshrc`. Breaks every Python subprocess for distributable users. Passes in dev (terminal-launched). **Prevention:** at bootstrap, resolve absolute paths to `node`, `python3`, `uv`, store in app userData; spawn subprocesses with these absolute paths and an explicitly augmented PATH.

4. **ACP Auth-Not-Configured Surfaces as Cryptic Error** — child exits within 2s with auth error on stderr; if main doesn't capture stderr, user sees "Agent disconnected" or nothing. Combined with cold-start latency, indistinguishable from slow start. **Prevention:** always tee stderr to renderer; classify common error patterns (auth, version skew); surface a typed error UI, not a raw log.

Other notable pitfalls covered in `PITFALLS.md`: zombie processes on app quit, ACP session leaks on rapid deck navigation, port collision on second instance, live-reload storm, Playwright Chromium version skew, Electron security CSP for the deck iframe, code-signing/notarization friction, missing logging story.

## Implications for Roadmap

Suggested coarse phase structure (per `granularity: coarse` config — 4 phases):

### Phase 1: Foundation — uv migration + Electron scaffold
**Rationale:** Every other phase depends on the project being uv-managed and the Electron+Forge+Vite skeleton existing. uv migration also touches the existing CLI workflow's verifier; do it once, atomically.
**Delivers:** `pyproject.toml`, `uv.lock`, `.venv/` bootstrap; updated `scripts/doctor.sh`; running Electron app skeleton (empty window) packaged via Forge; CI builds for macOS+Windows.
**Addresses:** BOOT-06, BOOT-07, SHELL-01.
**Avoids:** uv-PATH pitfall by establishing absolute-path resolution from day one.

### Phase 2: Agent transport + viewer transport (risky integrations)
**Rationale:** ACP session lifecycle and the local HTTP/WS server are the highest technical risk. Build them as main-process services with a minimal stub renderer to surface protocol surprises before UI work blocks on them. Per ARCHITECTURE.md, foundational; everything user-facing chains off these.
**Delivers:** ACP session manager (spawn, idle TTL, clean shutdown, active-work detection); localhost HTTP server bound to `127.0.0.1:0`; chokidar file watcher with debounce; WebSocket reload bridge.
**Uses:** `@agentclientprotocol/claude-agent-acp`, `chokidar`, `ws`, `express`.
**Avoids:** stdio deadlock (designed in), session leaks (state machine + key-by-slug), live-reload storm (debounce window).

### Phase 3: Bootstrap + Gallery + new-deck flow (first end-to-end path)
**Rationale:** Need a user-reachable surface to validate the foundation. Bootstrap unlocks first launch; gallery + new-deck composer is the shortest path to a working `/deck` invocation through the GUI.
**Delivers:** Blocking bootstrap UI with per-dep checklist + one-click installs (BOOT-01..05); gallery view of `output/<slug>/` (GALLERY-01..02); first-message composer that sends `/deck <prompt>` (NEW-01..02); minimal workspace shell (chat scaffold + viewer iframe).
**Implements:** auth-not-configured detection (ACP pitfall #4); typed error surfaces.

### Phase 4: Streaming chat + live preview + Tweaks + open-existing + export
**Rationale:** Completes the v1 feature set. Each item is independently valuable but all depend on Phases 1–3.
**Delivers:** Chat pane streaming UI with markdown/code/tool-call/artifact rendering + stop button (WORKSPACE-02); live deck reload + slide position restore (LIVE-01..02); Tweaks postMessage bridge with EDITMODE persistence (TWEAKS-01..05); open-existing-deck flow with deck-context handoff + persisted transcript display (OPEN-01..02); idle-TTL session reuse from gallery (SESSION-01..02); export button with success surface (EXPORT-01 + new EXPORT-02); viewer empty/error states; ACP crash recovery (new ACP-05).
**Avoids:** EDITMODE race (agent notice on tweak write); reload-during-edit (debounce + slide-restore).

### Phase Ordering Rationale

- **uv migration first** — independent of Electron, but every Python invocation downstream assumes it. Doing it in isolation keeps the diff focused and reversible.
- **ACP + transport before any UI** — these are the integration unknowns. Discovering JSON-RPC framing surprises or session-lifecycle edge cases in Phase 4 would force re-plumbing every UI surface.
- **Bootstrap before gallery** — gallery interactions trigger ACP spawns, which require the Python env. Bootstrap must reliably gate this.
- **Tweaks + open-existing + export bundled in Phase 4** — they share the file-watcher and EDITMODE infrastructure; splitting would duplicate plumbing.

### Research Flags

Phases likely needing deeper plan-phase research:
- **Phase 2:** ACP session-management patterns are not well-documented publicly. Plan-phase should fetch the `@agentclientprotocol/claude-agent-acp` README + source for `newSession`/`loadSession`/`unstable_resumeSession` signatures.
- **Phase 4:** Transcript schema design (G19) is a v1 first; needs explicit decision in plan-phase before any code.

Phases with established patterns (skip plan-phase research):
- **Phase 1:** Electron Forge + Vite + uv are all well-documented; standard scaffolding.
- **Phase 3:** Standard Electron bootstrap UI patterns; doctor logic already exists in `scripts/doctor.sh`.

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All versions verified against npm registry + GitHub releases as of 2026-04. Critical package rename verified directly via `npm view`. |
| Features | HIGH | 26 PRD coverage gaps identified with severity ratings; reference products cited. |
| Architecture | HIGH | Process topology is constrained by Electron model + PRD; few degrees of freedom. ACP session lifecycle drawn from package docs. |
| Pitfalls | HIGH | All 14 pitfalls are stack-specific with concrete prevention; phase mapping included. |

**Overall confidence:** HIGH

### Gaps to Address

- **G6 — message edit/retry support in `@agentclientprotocol/claude-agent-acp`**: Resolve in Phase 4 plan-phase by reading the adapter source. If unsupported, document as v1 limitation; otherwise, add as v1.x feature.
- **G19 — transcript storage format/location**: Decide in Phase 4 plan-phase. Default recommendation: `output/<slug>/.transcript.json` with a schema spec.
- **EDITMODE coordination strategy**: Pitfall 2 (EDITMODE race) is the hardest unsolved problem. Plan-phase 4 should explicitly choose between (a) "best-effort with notice", (b) "lock + retry", or (c) "user-resolvable conflict surface". v1 recommendation is (a).

## Sources

### Primary (HIGH confidence)
- `npm view @zed-industries/claude-code-acp` + `npm view @agentclientprotocol/claude-agent-acp` (verified rename live, 2026-04-26)
- electronjs.org releases page (Electron 41.3.0)
- vitejs.dev (Vite 8.0.8)
- react.dev (React 19)
- typescriptlang.org (TS 6.0.3)
- tailwindcss.com (v4 docs)
- zed.dev/acp (ACP spec)

### Secondary (MEDIUM confidence)
- Reference products: Zed agent panel, Claude Desktop, claude.ai/design, Continue.dev, Cursor, Lovable, V0.dev — drawn from public docs and observed UX

### Tertiary (LOW confidence)
- `https://github.com/yetone/alma-releases/issues/27` — claude-code-acp deprecation discussion (corroborated by npm)

---
*Research completed: 2026-04-26*
*Ready for roadmap: yes (after gap-resolution gate)*
