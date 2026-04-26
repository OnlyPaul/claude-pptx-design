# Phase 2: Transport Backbone - Discussion Log (auto mode)

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions captured in `02-CONTEXT.md` — this log preserves how the auto-mode pass got there.

**Date:** 2026-04-26
**Phase:** 02-transport-backbone
**Mode:** discuss --auto (no interactive questions; Claude picked recommended defaults)

## Inputs Read

- `.planning/ROADMAP.md` — Phase 2 boundary, 12 requirements, 5 success criteria
- `.planning/REQUIREMENTS.md` — exact wording of ACP-01..06, VIEWER-01..04, LIVE-01..02, SESSION-01..02
- `.planning/PROJECT.md` — locked constraints (Electron, ACP, uv, localhost server)
- `.planning/STATE.md` — Phase 1 complete; pnpm + biome swap-in; ACP package rename baked in
- `.planning/phases/01-foundation/01-CONTEXT.md` — Phase 1 D-04..D-06 (deferred deps now Phase 2's job), D-22 (paths.ts), D-29 (preload mounting point)
- `.planning/phases/01-foundation/01-PATTERNS.md` — root ESM boundary, security defaults, path-resolution pattern
- `.planning/research/STACK.md` — versions LOCKED (chokidar 5, ws 8, express 5, zustand 5, ACP 0.31.0); §3 framing details, §4 IPC patterns, §5 server topology
- `.planning/research/ARCHITECTURE.md` — process topology, ACP lifecycle, file-serving and live reload, project structure recommendation, edge cases
- `.planning/research/PITFALLS.md` — 15 numbered pitfalls; §1, §2, §3, §4, §6, §9, §10, §11, §14, §15 directly relevant
- `src/main/{index,paths,config,child-processes}.ts`, `src/preload/index.ts`, `src/renderer/App.tsx` — Phase 1 scaffold inspected so decisions don't conflict with locked code

## Areas Analyzed

| # | Area | Why it's a gray area |
|---|------|---------------------|
| 1 | ACP child process management | Spawn vs UtilityProcess; bin resolution; framing; backpressure; stderr handling; crash recovery |
| 2 | Session lifecycle | Key strategy, MAX_LIVE_SESSIONS, state machine shape, TTL value, "active work" definition |
| 3 | Localhost HTTP server | Single port vs split; static-serve config; path traversal; CSP headers; WS path |
| 4 | File watcher + live reload | chokidar config; debounce window (REQUIREMENT vs PITFALL conflict); reload payload; slide-index restore mechanism |
| 5 | Stub renderer scope | Three-section minimal vs polished; how each SC maps to user-clickable surface; deletion markers for Phase 3 |
| 6 | Module layout | Continue Phase 1's `src/main/` flat layout vs ARCHITECTURE.md's proposed `electron/` |
| 7 | IPC surface | Channel naming, request/response vs push, unsubscribe ergonomics |
| 8 | Cross-cutting foundations | Logging sink (Pitfall #14), single-instance lock (Pitfall #9), heartbeat (Pitfall #15) — ship now or defer? |

## Auto-Selected Decisions

(Each row corresponds to a decision in `02-CONTEXT.md`'s `<decisions>` section.)

| Area | Question | Auto-selected option | Rationale |
|------|----------|----------------------|-----------|
| Module layout | New folder vs continue `src/main/` | Continue `src/main/` (D-25) | Phase 1 D-02 locked the layout; ARCHITECTURE.md's `electron/` proposal pre-dates that lock |
| ACP transport | `child_process.spawn` vs Electron `UtilityProcess` | spawn (D-27) | STACK §4 explicitly recommends spawn for single child; existing `child-processes.ts` registry already targets `ChildProcess` |
| ACP bin resolution | `node_modules/.bin/...` vs PATH lookup | `node_modules/.bin/claude-agent-acp` (D-28) | Pitfall #6 (PATH not inherited in GUI launch); pnpm places bin deterministically |
| Stdout backpressure | Drop-oldest non-essential vs drop-newest vs pause-pipe | Drop-oldest non-essential, queue cap 256 (D-30) | Pitfall #3; ACP-06 requirement explicit; preserving tool-call results matters more than reasoning tokens |
| Auth error mapping | Generic "agent disconnected" vs typed code | Typed `acp:error` IPC w/ stderr pattern match (D-31) | ACP-04 requirement explicit ("typed UI error"); Pitfall #11 |
| Crash recovery | 0 retries vs 1 retry vs unlimited | 1 retry within 30s (D-32) | ACP-05 requirement explicit |
| Session key | Auto-increment vs slug | Slug (D-34) | Pitfall #2 explicit; matches ACP-02 "one session per deck" |
| MAX_LIVE_SESSIONS | 1 vs N | 1 for v1 (D-34) | Pitfall #2 explicit |
| TTL value | Configurable vs 120s fixed | 120s fixed (D-36) | SESSION-01 wording "~120s"; configurable adds surface w/o user value yet |
| TTL teardown watchdog | 30s hard kill vs wait-forever-for-idle | Wait forever (D-36) | SESSION-02 "never kill active work" trumps cleanup latency; debug-only force-kill IPC for testing |
| HTTP server port topology | Single port + WS upgrade vs two ports | Single port (D-37) | STACK §5 + ARCHITECTURE §4.1 both recommend; less surface |
| Path traversal guard | Trust express.static vs explicit `path.resolve` containment | Explicit containment middleware (D-38) | Pitfall #9 explicit |
| CSP scope | Renderer-window only vs per-HTTP-response | Both (D-39) | Pitfall #10; iframe inherits the embedding page only if the response doesn't set its own |
| WS endpoint path | `/ws` vs `/__live` vs `/_live` | `/__live` (D-40) | Matches deck-stage's `__edit_mode_*` convention; future-proof against deck route conflicts |
| Watcher scope | Whole `output/` vs per-slug | Per-slug (D-41) | ARCHITECTURE §4.2; reduces irrelevant events |
| Debounce window | 300–500 ms (LIVE-01 wording) vs 800 ms (PITFALL #4) | **800 ms** (D-42) | Reload-storm prevention has stronger UX cost than minimal latency; SC#3 ("12-file burst → exactly one reload") satisfied either way; documented as conscious deviation |
| Slide-index restore mechanism | URL hash vs main-process state vs renderer Zustand + postMessage | Renderer Zustand + postMessage to deck-stage `goTo` (D-44) | Reuses existing `<deck-stage>` API; no deck-side change; survives reloads cleanly |
| Stub renderer shape | Single test page vs three-section vs full Phase-3 mock | Three-section minimal (D-45) | Each SC maps to a clickable surface; "throwaway" labeling is explicit |
| Modify `assets/viewer.html` | Yes (wire WS client) vs No (defer to Phase 4) | No (D-46) | Avoid touching load-bearing existing code before Phase 4 needs to; stub iframe loads `presentation.html` directly |
| IPC channel granularity | Single `acp:event` channel vs typed per-purpose | Typed per-purpose (D-47) | STACK §4 security: avoid generic channel-send escape hatch; matches downstream Phase-3/4 needs |
| Logging infrastructure | Defer to Phase 3 vs ship now | Ship now (D-48) | Pitfall #14 calls Foundational; first integration phase = first need |
| Log dependency | `electron-log` vs custom `fs.appendFile` wrapper | Custom wrapper (D-48) | Avoid extra dep; rotation is single-file 5 MB |
| Renderer `console.error` → sink | Now vs defer to Phase 3 | Defer (D-48) | Out of stub-renderer scope; Phase 3 owns polished UI |
| Single-instance lock | Now vs Phase 3 | Now (D-49) | Pitfall #9; tiny surface; prevents test-time port-collision confusion |
| Heartbeat | Log-only vs user-facing UI | Log-only (D-50) | Phase 4 chat polish owns user-facing; Phase 2 just emits the data |

## Conflicts Surfaced

1. **Debounce window** — REQUIREMENTS LIVE-01 says "300–500 ms"; PITFALLS §4 says "800–1200 ms trailing edge". Resolved in favor of PITFALLS based on UX-impact severity; documented in D-42 and `<specifics>` so the verifier doesn't flag drift.
2. **ARCHITECTURE.md project structure (`electron/` folder) vs Phase 1 D-02 (`src/main/`)** — Phase 1 lock wins; D-25 explicit.
3. **TTL hard kill watchdog (30s in ARCHITECTURE §2.2 implication) vs SESSION-02 "never kill active work"** — wait-forever wins; the 30s in ARCHITECTURE §11.2 is described as "polling window, not hard kill", which is what D-36 implements.

## Deferred Ideas Captured

(See CONTEXT.md `<deferred>` section.)

- Pre-warming ACP session on gallery load → Phase 3
- EDITMODE block rewrite + atomic write + mtime guard → Phase 4
- Transcript persistence → Phase 4
- Polished error/banner/heartbeat UI → Phase 3/4
- Hot-swap reload for minor edits → v2
- UtilityProcess pool → revisit if startup latency bites
- Routing renderer `console.error` to log sink → Phase 3
- Multi-window → v2

## What Was NOT Asked

- "Should we add comments / search / bookmarking?" — would be scope creep; Phase 2 is pure infrastructure
- "How should the gallery look?" — Phase 3 owns gallery
- "What package manager / linter?" — Phase 1 D-23/D-24 locked pnpm + biome
- "Which Electron / Vite version?" — Phase 1 + STACK.md locked all versions

---

*Auto-mode discussion completed: 2026-04-26*
