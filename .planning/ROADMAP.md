# Roadmap: claude-pptx-design Desktop App

**Milestone:** v1 — desktop GUI for the deck workflow
**Created:** 2026-04-26
**Granularity:** coarse (4 phases)
**Total v1 requirements:** 50, all mapped

---

## Phase Summary

| # | Phase | Goal | Requirements | Success Criteria |
|---|-------|------|--------------|------------------|
| 1 | Foundation | Make the repo uv-managed and scaffold the Electron app shell | 3 | 4 |
| 2 | Transport Backbone | Wire ACP, the localhost file server, the file watcher, and session lifecycle behind a stub renderer — surface protocol surprises before UI blocks on them | 12 | 5 |
| 3 | First End-to-End Path | Blocking bootstrap, gallery, new-deck composer, viewer shell — a user can create a deck through the GUI | 19 | 5 |
| 4 | Streaming + Iteration + Tweaks + Open + Export | Complete the v1 feature set: streaming chat, Tweaks persistence, open-existing flow, export affordance, keyboard | 16 | 6 |

---

## Phase 1: Foundation — uv migration + Electron scaffold

**Goal:** Make the repo uv-managed (replacing the existing `pip3` model) and have a packaged-but-empty Electron app booting with the chosen toolchain.

**Why first:** Every subsequent phase depends on these. uv migration touches the existing CLI workflow's Python side, so doing it atomically early avoids a long-running mixed-toolchain state. The Electron scaffold establishes the build/sign/package pipeline before any business logic is at stake.

**Requirements (3):**
- BOOT-06 — `pyproject.toml` + `uv.lock`
- BOOT-07 — `uv run` everywhere; absolute paths resolved at boot, persisted to userData
- SHELL-01 — Electron 41 + Forge 7 + Vite 8 + React 19 + TS 6 + Tailwind v4 scaffold; packaged macOS (.dmg/.zip universal) + Windows (.exe Squirrel)

**Success criteria:**
1. `uv sync --locked` succeeds from a clean clone on macOS and Windows
2. `uv run python scripts/verify.py output/<existing-deck>/presentation.html` produces a passing report (no regression vs. existing pip3 path)
3. `pnpm start` launches the empty Electron window; `pnpm package` produces a signed macOS bundle and an unsigned-but-installable Windows artifact *(macOS arm64 verified locally; Windows artifact deferred until first Windows build)*
4. `scripts/doctor.sh` reports green on both OSes after running its install hints

**Execution plans:**

**Wave 1**
- `01-01` — uv project migration, lockfile, verifier invocation, and doctor rewrite (BOOT-06, BOOT-07)

**Wave 2 *(blocked on Wave 1 completion)***
- `01-02` — Electron Forge/Vite/React/Tailwind config, TypeScript configs, and packaging setup (SHELL-01)

**Wave 3 *(blocked on Wave 2 completion)***
- `01-03` — secure empty branded Electron window and renderer scaffold (SHELL-01)

**Wave 4 *(blocked on Wave 3 completion)***
- `01-04` — absolute tool-path persistence and child-process cleanup scaffold (BOOT-07, SHELL-01)

**Cross-cutting constraints:**
- Preserve one root-level package with `"type": "module"` and no pnpm workspaces.
- pnpm is the package manager; `pnpm-lock.yaml` is the only lockfile; `.npmrc` hoists Electron/Forge/Vite (D-23).
- Biome is the sole linter/formatter — no ESLint, no Prettier (D-24).
- Keep Phase 2 transport dependencies out of Phase 1.
- Use secure renderer defaults: `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`.
- Route Python tooling through uv and persist absolute tool paths before future subprocess work.
- Respect Phase 1 context D-14/D-15: macOS packaging is arm64-only in this phase; universal macOS output is deferred.

**Plan-phase research:** none — Electron Forge + Vite + uv are well-documented standard scaffolds.

**Pitfalls addressed early:** uv-PATH inside Electron-spawned shells (Pitfall #6) — absolute path resolution baked into BOOT-07 from day one.

**Depends on:** nothing.

---

## Phase 2: Transport Backbone — ACP + localhost server + live reload + sessions ✓ Complete (2026-04-27)

**Goal:** All non-UI infrastructure is in place and verifiable through a stub renderer. Protocol surprises in ACP, file watching, or stdio framing must be flushed out here.

**Why before UI:** ACP framing details, session lifecycle edge cases, and stdio backpressure are the highest technical risk in the project. Discovering them during Phase 4 (when half the UI is already wired) would force re-plumbing every surface. Build them as main-process services tested against a minimal stub renderer.

**Requirements (12):**
- ACP-01 — spawn `claude-agent-acp` from main, bridge JSON-RPC over IPC
- ACP-02 — one session per deck; lifecycle owned by main
- ACP-03 — no fork/patch; vanilla `.claude/` config behavior preserved
- ACP-04 — auth-not-configured surfaces as a typed UI error (capture stderr)
- ACP-05 — child crash recovery (auto-respawn + banner)
- ACP-06 — stdout drain in main (bounded queue, drop-oldest for telemetry)
- VIEWER-01 — localhost HTTP server bound to `127.0.0.1:0`, serving `output/`
- VIEWER-02 — chokidar watcher + WebSocket bridge to iframe
- LIVE-01 — debounced auto-reload (300–500ms window)
- LIVE-02 — slide picker + slide-index restore across reload
- SESSION-01 — idle TTL warm-session reuse
- SESSION-02 — "never kill active work" — defer teardown until idle

**Success criteria:**
1. Stub renderer can send a string message via IPC and receive a streamed ACP response back
2. Killing the ACP child mid-stream causes the auto-respawn banner to appear; a follow-up message succeeds
3. A 12-file rapid burst into `output/<slug>/` triggers exactly **one** iframe reload (debounce verified)
4. Slide picker → slide N → file change → reload → still on slide N
5. Closing a deck while a tool call is in flight does NOT kill the ACP child; teardown happens when the tool completes

**Plans:** 8 plans

**Execution plans:**

**Wave 1 (parallelizable — disjoint files)**
- `02-01` — add Phase 2 deps + Vite main-bundle externals + verify build
- `02-02` — log sink + single-instance lock + IPC channel registry (foundational infra)

**Wave 2 *(blocked on Wave 1 completion — intra-wave depends_on chains serialize 03→04, 05→06→04)***
- `02-03` — activity-state machine + session store (SESSION-01, SESSION-02) *(depends on 02-02)*
- `02-04` — ACP manager + bridge: spawn, NDJSON framing, bounded queue, crash policy, stderr classifier (ACP-01..ACP-06) *(depends on 02-01, 02-02, 02-03, 02-06)*
- `02-05` — HTTP server + WebSocket upgrade + path-traversal guard + CSP (VIEWER-01) *(depends on 02-01, 02-02)*
- `02-06` — chokidar watcher + 800ms debounce + WS broadcast (VIEWER-02, LIVE-01) *(depends on 02-01, 02-02, 02-05)*

**Wave 3 *(blocked on Wave 2 completion)***
- `02-07` — wire all Phase 2 services into `src/main/index.ts` boot sequence + before-quit graceful path
- `02-08` — preload typed surface + renderer Zustand stores + PHASE-2-STUB renderer (LIVE-02)

**Cross-cutting constraints:**
- Use `@agentclientprotocol/claude-agent-acp@0.31.0` (NOT the deprecated `@zed-industries/claude-code-acp`).
- Vite main-bundle: `chokidar`, `ws`, `express`, `@agentclientprotocol/claude-agent-acp` must be `external` in `vite.main.config.ts.build.rollupOptions.external` (chokidar 5 is ESM-only).
- Single ACP child per slug, `MAX_LIVE_SESSIONS = 1`; spawned via Node `child_process.spawn` (not Electron `UtilityProcess`).
- 800 ms trailing-edge debounce on top of chokidar's 300 ms `awaitWriteFinish` — explicitly overrides LIVE-01's nominal 300–500 ms in favor of PITFALLS §4 reload-storm prevention.
- `app.requestSingleInstanceLock()` must run synchronously at startup, BEFORE any async work in `whenReady()`.
- Centralized log sink (`src/main/log-sink.ts`) writes via `app.getPath('logs')` with 5 MB rotation; every Phase 2 module logs through it.
- Stub renderer is **disposable** — every component carries `// PHASE-2-STUB: remove in Phase 3 (SHELL-02)` so Phase 3's planner can grep + delete.
- Auto-replay of last prompt after crash is **deferred to Phase 4** (when deck-context handoff exists); Phase 2 surfaces a banner and lets the user re-send manually.

**Plan-phase research:** YES — read the `@agentclientprotocol/claude-agent-acp` source for `newSession` / `loadSession` / `unstable_resumeSession` signatures and stdio framing details. ACP session-management patterns are not well-documented publicly.

**Pitfalls addressed:** stdio deadlock (Pitfall #1, via ACP-06), session leaks on rapid nav (Pitfall #2 via SESSION-01/02 state machine), live-reload storm (Pitfall #4 via debounce).

**Depends on:** Phase 1.

---

## Phase 3: First End-to-End Path — Bootstrap + Gallery + New Deck + Viewer Shell

**Goal:** A new user can launch the app for the first time, complete dependency bootstrap, see the gallery, click "Create new", and watch a deck generate in the viewer pane. The chat pane may still be minimal in this phase — the goal is the round trip.

**Why now:** The transport backbone (Phase 2) is invisible to a user. To validate it under realistic load, we need user-reachable surfaces wired up against it. Bootstrap + gallery + new-deck composer + viewer shell is the shortest end-to-end path; everything fancier (streaming chat, Tweaks, open-existing, export) layers on top in Phase 4.

**Requirements (19):**
- BOOT-01 — first-launch blocking checklist UI
- BOOT-02 — one-click install per missing dep with progress + logs
- BOOT-03 — required-install order enforced
- BOOT-04 — no skip path
- BOOT-05 — silent re-check on returning launches; required regressions block
- BOOT-08 — per-dep "what is this?" help text
- SHELL-02 — visual chrome (frameless, aurora desktop, glass primitives, accent `#6e8aff`)
- SHELL-03 — back-to-gallery affordance + window controls
- GALLERY-01 — gallery cards with thumbnails + last-edited timestamps
- GALLERY-02 — Open / Create new actions + empty state
- NEW-01 — first-message composer ("What do you want to present?")
- NEW-02 — first message sent is `/deck <prompt>`
- COMPOSER-01 — live command preview line
- COMPOSER-02 — speaker-notes flag toggle
- WORKSPACE-01 — split layout (chat + viewer)
- WORKSPACE-03 — viewer pane embeds deck per `assets/viewer.html` contract
- VIEWER-03 — empty/loading state when no deck file yet
- VIEWER-04 — iframe error state with reload affordance
- SESSION-03 — cold-start indicator
- SESSION-04 — warm badge on gallery cards

**Success criteria:**
1. Fresh-install on a clean macOS or Windows VM: bootstrap completes, gallery opens with empty-state CTA
2. "Create new" → composer → submit → workspace appears with viewer empty-state, then renders the deck once `presentation.html` lands
3. Closing and reopening the app within the warm-idle window shows the warm badge on the most recent deck card
4. Deleting the system's `python3` then relaunching → returns user to blocking bootstrap with a typed error pointing at the missing dep
5. Visual chrome matches `design/app.html` direction (titlebar, glass, accent, aurora desktop)

**Plans:** 8 plans

**Execution plans:**

**Wave 1 (parallelizable — disjoint files)**
- `03-01` — extend theme.css with aurora + glass tokens; BrowserWindow titleBar; chrome titlebar primitives; PHASE-2-STUB removal (SHELL-02, SHELL-03)
- `03-02` — paths.ts probes for libreoffice + playwrightChromium; config.ts schema v2 with migration adding ui.workspaceSplit (BOOT-05)
- `03-03` — IPC channel registry extension (bootstrap:*, viewer:probe, session:status, app:*-workspace-split); preload typed surface; session:status emit on every state transition (SESSION-03, SESSION-04)

**Wave 2 *(blocked on Wave 1 completion)***
- `03-04` — main bootstrap installer (install.ts, detect-pm.ts, install-hints.ts, help-loader.ts, probe-status.ts) + 6 hand-authored help.md files (BOOT-02, BOOT-03, BOOT-08) *(depends on 03-02, 03-03)*
- `03-05` — bootstrap UI (BootstrapView, BootstrapRow, InstallLogPane, HelpText) + bootstrap-store; markdown-it dep added (BOOT-01, BOOT-04, BOOT-05, BOOT-08) *(depends on 03-01, 03-03, 03-04)*
- `03-06` — app-shell + session-status Zustand stores; App.tsx view switcher; main IpcDeps wiring for Plan-04 modules; bootstrap:status push at did-finish-load; Forge bundling of help/ (BOOT-01, BOOT-04, BOOT-05) *(depends on 03-01..03-05)*

**Wave 3 *(blocked on Wave 2 completion)***
- `03-07` — gallery surface: gallery:list IPC; GalleryView, DeckCard (warm dot via session-status-store), EmptyState, CoverFallback SVG; gallery-store (GALLERY-01, GALLERY-02, SESSION-04) *(depends on 03-01, 03-03, 03-06)*
- `03-08` — workspace shell: WorkspaceView with persisted Splitter, Composer (NEW-01..02 + COMPOSER-01..02 + D-68 slug generation), minimal Chat per D-64, Viewer state machine (EMPTY → MOUNTED → ERROR) with viewer:probe + onload watchdog + SESSION-03 cold-start indicator (WORKSPACE-01, WORKSPACE-03, NEW-01, NEW-02, COMPOSER-01, COMPOSER-02, VIEWER-03, VIEWER-04, SESSION-03) *(depends on 03-01, 03-03, 03-06, 03-07)*

**Cross-cutting constraints:**
- Aurora gradient + glass tokens lifted verbatim from `design/app.html` into `src/renderer/theme.css` (D-56, D-57).
- BrowserWindow uses `titleBarStyle: hiddenInset` + `trafficLightPosition` on macOS, `titleBarOverlay` on Windows (D-55, D-58).
- Phase-3 chat is intentionally below `design/components/chat.jsx` fidelity — CHAT-01..04 are Phase 4 (D-64 documented scope deviation).
- `assets/viewer.html` and `assets/deck-stage.js` remain off-limits (Phase 2 D-46); viewer error UI is React-side.
- Every shell command in plans uses the `rtk` token-optimized prefix per `CLAUDE.md`.
- Bootstrap installer children registered via `registerChildProcess` (Phase 1) so kill-on-quit works (D-51).
- Markdown help-text rendering uses `markdown-it` with `html: false` (D-54 sanitization).
- IPC `session:kill-debug` remains gated behind `process.env.NODE_ENV !== 'production'` (D-70).

**Plan-phase research:** none — established Electron bootstrap-UI patterns; doctor logic already exists in `scripts/doctor.sh`.

**Pitfalls addressed:** ACP auth surfacing (Pitfall #4 — first launch is when this hits hardest); user-visible error UX baseline.

**Depends on:** Phase 2.

---

## Phase 4: Streaming + Iteration + Tweaks + Open Existing + Export + Keyboard

**Goal:** Complete the v1 feature set. Each item is independently shippable; together they constitute the polished iteration loop the PRD promises.

**Why last:** Each requirement here builds on infrastructure from Phases 1–3. Streaming chat needs the ACP transport, Tweaks needs the file watcher + EDITMODE rewrite, open-existing needs the session manager, export needs the gallery's deck context. Bundling them keeps the dependency graph clean and lets us validate the end-to-end iteration loop in one phase.

**Requirements (16):**
- WORKSPACE-02 — chat pane streams user/assistant/tool/artifact messages
- CHAT-01 — markdown, fenced code, tool-call cards, file artifact links
- CHAT-02 — stop/interrupt button (cancels streaming or tool call)
- CHAT-03 — copy-to-clipboard on hover per message
- CHAT-04 — auto-scroll with pause-on-user-scroll + jump-to-latest pill
- ITERATE-01 — conversational iteration verified (no terminal, no manual reload)
- TWEAKS-01 — Tweaks button disabled until deck announces availability
- TWEAKS-02 — toggle on → posts `__activate_edit_mode`
- TWEAKS-03 — toggle off → posts `__deactivate_edit_mode`
- TWEAKS-04 — `__edit_mode_set_keys` → merge into `EDITMODE` JSON block + write to disk + send "user updated tweaks; re-read deck" notice into ACP session (best-effort coordination)
- TWEAKS-05 — decks without bridge keep button disabled; chat iteration still works
- OPEN-01 — open-existing → fresh ACP session + deck-context handoff
- OPEN-02 — display persisted per-deck transcript on reopen (transcript storage format/location decided in this phase's plan-phase, default `output/<slug>/.transcript.json`)
- EXPORT-01 — PPTX export button in viewer header (delegates to existing `/deck` flow)
- EXPORT-02 — success toast + Reveal-in-Finder / Show-in-Explorer
- KBD-01 — core shortcuts wired (Cmd+N, ←/→, F, Esc, Cmd+,, Cmd+B)

**Success criteria:**
1. End-to-end iteration loop: user creates deck → iterates ("make slide 4 less dense") → viewer reflects change <1s after agent's file write → no manual reload, no window swap
2. A Tweaks-enabled deck: button enables, toggle activates, deck-side controls render, edits persist to the EDITMODE JSON block, change survives a manual reload + re-export
3. EDITMODE coordination: edit a tweak → agent receives the system notice in chat → next agent edit re-reads the deck before writing
4. Open existing deck: persisted transcript renders in chat pane, fresh ACP session begins with context-handoff message, user can immediately ask for changes
5. Export: chat shows progress, success toast appears with file path, "Reveal in Finder" opens the file manager at the `.pptx`
6. All shortcuts work as documented; arrow keys advance slides only when viewer is focused (don't fight chat input)

**Plan-phase research:** YES — read `@agentclientprotocol/claude-agent-acp` source for the message-edit/retry capability (resolves G6 — promote `CHAT-V2-01` to v1.x or document as known limitation). Decide transcript schema + file path (resolves G19).

**Pitfalls addressed:** EDITMODE race (Pitfall #2, via TWEAKS-04 best-effort policy + agent notice).

**Depends on:** Phases 1, 2, 3.

---

## Cross-Phase Dependencies

```
Phase 1 ──► Phase 2 ──► Phase 3 ──► Phase 4
(uv +       (ACP +      (Bootstrap   (Streaming +
 Electron)   transport)  + UI shell)  Tweaks +
                                      Open + Export)
```

No phase can be parallelized with another at the phase level. Within each phase, plans may run in parallel where independent (config: `parallelization: true`).

## Validation Strategy per Phase

Every phase ends with a `gsd-verifier`-style check (config: `workflow.verifier: true`) against its Success Criteria before proceeding. Plans within each phase are checked by `gsd-plan-checker` (config: `workflow.plan_check: true`) before execution.

## Out-of-Roadmap (v2 / future)

The deferred requirements in `REQUIREMENTS.md` (`### v2 Requirements`) are tracked but explicitly NOT in this roadmap. They are revisited in `/gsd-complete-milestone` when v1 ships.

---
*Roadmap created: 2026-04-26*
*Ready for: `/gsd-discuss-phase 1` or `/gsd-plan-phase 1`*
