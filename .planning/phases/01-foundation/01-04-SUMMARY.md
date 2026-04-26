---
phase: 01-foundation
plan: 04
subsystem: bootstrap
tags: [electron, paths, config, child-processes, doctor, pnpm]
requires: [01-03]
provides:
  - versioned userData config schema (version 1) load/save helpers
  - cross-platform binary path resolver with known-locations + PATH fallback
  - Electron startup wiring that persists absolute tool paths before the renderer opens
  - child-process registry and `before-quit` teardown hook
  - doctor.sh fully migrated off `npm` to `pnpm`
affects: [bootstrap, main-process, packaging, doctor]
tech-stack:
  added: []
  patterns:
    - "`<userData>/config.json` schema version 1 with `paths.uv|node|pnpm|python3|claude` and ISO `resolvedAt`."
    - "Known-location resolver per platform, validated by spawning `<candidate> --version` with a 2s timeout, then PATH fallback via `which`/`where.exe`."
    - "Child-process `Set` registry; non-Windows SIGTERM + 4s SIGKILL escalation; Windows single `child.kill()`."
    - "Main and preload bundles emitted as `.cjs` so they load as CommonJS regardless of repo-root `\"type\": \"module\"`."
key-files:
  created:
    - src/main/config.ts
    - src/main/paths.ts
    - src/main/child-processes.ts
  modified:
    - src/main/index.ts
    - scripts/doctor.sh
    - package.json
    - vite.main.config.ts
    - vite.preload.config.ts
  deleted: []
key-decisions:
  - "Persisted schema uses `pnpm` (not `npm`) per D-23, even though D-19's example JSON in 01-CONTEXT still shows `npm`. The verify greps and the executor instructions explicitly require the `pnpm` key — D-23 supersedes."
  - "`loadConfig` returns `null` on any malformation/IO failure rather than throwing — startup is allowed to rewrite from a fresh resolution without renderer-blocking exceptions (P4-T2 mitigation)."
  - "Each `--version` probe is bounded by a 2-second timeout; PATH lookup uses the same bound. Bad executables cannot stall startup (P4-T3 mitigation)."
  - "`resolveAndPersistPaths` runs the 5 resolutions in parallel via `Promise.all`. A single missing tool degrades to `null`; only `uv` and `node` warn — Phase 1 must not block window opening (D-22)."
  - "Child-process termination uses an exitCode/signalCode null-check before SIGKILL escalation so already-exited children are not signaled twice."
  - "Bundles emitted as `main.cjs` / `preload.cjs` to bypass the ESM/CJS mismatch caused by repo-root `\"type\": \"module\"` + Vite's CJS output. The fix surfaced during BOOT-07 verification — without it, Electron threw `require is not defined` and never reached `app.whenReady()`."
patterns-established:
  - "All future spawn sites (ACP, localhost server, Python verifier) MUST call `registerChildProcess` from `src/main/child-processes.ts` so `before-quit` can guarantee cleanup."
  - "Phase 2/3 tools that need an absolute binary path import `resolveBin` from `src/main/paths.ts` rather than re-implementing the known-locations walk."
  - "Schema bumps go through a new `AppConfigVN` interface plus a migration in `loadConfig` — Phase 3 BOOT-05 owns that bump."
requirements-completed: [BOOT-07, SHELL-01]
duration: 45min
completed: 2026-04-26
---

# Phase 1: Foundation Plan 04 Summary

**Resolve and persist absolute tool paths on every Electron startup, with a child-process registry hook ready for Phase 2 subprocess teardown.**

## Performance

- **Duration:** ~45 min
- **Started:** 2026-04-26
- **Completed:** 2026-04-26
- **Tasks:** 3 (plus one blocking auto-fix)
- **Files created:** 3
- **Files modified:** 5

## Accomplishments

- Implemented `src/main/config.ts` — `ResolvedPaths`, `AppConfigV1`, `loadConfig`, `saveConfig`. Version 1 schema, ISO `resolvedAt`, two-space JSON, defensive `mkdir -p` on first run, `null`-on-malformation policy.
- Implemented `src/main/paths.ts` — `resolveBin` walks platform-specific known locations (macOS: `~/.local/bin/uv`, `~/.cargo/bin/uv`, `/opt/homebrew/bin/uv`, `/usr/local/bin/uv`, plus node/pnpm/python3/claude variants; Windows: `%USERPROFILE%\.local\bin\uv.exe`, `%USERPROFILE%\.cargo\bin\uv.exe`, `%LOCALAPPDATA%\pnpm\pnpm.exe`, etc.), validates each candidate by `<candidate> --version` (2s timeout), then falls back to `which` / `where.exe`. `resolveAndPersistPaths` runs the 5 resolutions in parallel and writes the result to `<userData>/config.json`.
- Wired `await resolveAndPersistPaths(app.getPath('userData'))` into `app.whenReady()` in `src/main/index.ts` before the BrowserWindow is created, with try/catch so an unexpected failure cannot block the empty-shell window.
- Implemented `src/main/child-processes.ts` — `Set<ChildProcess>` registry, `registerChildProcess`, `unregisterChildProcess`, `terminateRegisteredChildren` (non-Windows SIGTERM + 4s SIGKILL escalation; Windows single `kill()`). Auto-removes children on `exit`/`close` to prevent leaks.
- Wired `app.on('before-quit', () => terminateRegisteredChildren())` in `src/main/index.ts`.
- Migrated `scripts/doctor.sh` fully off `npm`: `check "pnpm"` replaces `check "npm"`, `pnpm root -g` replaces `npm root -g`, install hints use `pnpm add`, quick-install footer uses `pnpm install`. `grep -nE '\bnpm( |$)' scripts/doctor.sh` returns 0 matches.
- Verified `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm package` all exit 0. Verified `scripts/doctor.sh` exits 0 (18 ok, 0 missing). Verified config.json materializes with the full schema after Electron startup.

## Task Commits

1. **Task 1: Add versioned userData config helpers** — `4d985e0`
2. **Task 2: Resolve and persist absolute tool paths on startup** — `2961770`
3. **Task 3: Add child-process registry and finish pnpm doctor swap** — `eaffd2a`
4. **Auto-fix: emit main and preload as `.cjs`** — `753eab9` (blocking fix surfaced during BOOT-07 verification)

## Files Created/Modified

**Created**

- `src/main/config.ts` — versioned userData config helpers (97 lines).
- `src/main/paths.ts` — cross-platform binary resolver with known-locations + PATH fallback (~270 lines).
- `src/main/child-processes.ts` — child-process registry and quit teardown hook (~80 lines).

**Modified**

- `src/main/index.ts` — `app.whenReady()` now awaits `resolveAndPersistPaths(app.getPath('userData'))` before opening the renderer; `app.on('before-quit')` calls `terminateRegisteredChildren`; preload path updated to `preload.cjs`.
- `scripts/doctor.sh` — `npm` → `pnpm` everywhere; `pnpm root -g` fallback; `pnpm add` install hints; `pnpm install` quick-install footer.
- `package.json` — `main` field updated to `.vite/build/main.cjs`.
- `vite.main.config.ts` — `lib.fileName` → `main.cjs`.
- `vite.preload.config.ts` — `rollupOptions.output.entryFileNames` → `preload.cjs`.

## Decisions Made

- **`pnpm` in the persisted schema.** D-19's example JSON in `01-CONTEXT.md` still shows `npm` because it predates the D-23 pnpm switch. The executor instructions and the Task-1 acceptance criteria explicitly require `pnpm` in the path map. This is the consistent post-D-23 form.
- **`null`-on-malformation in `loadConfig`.** The threat model (P4-T2) calls for treating malformed config as invalid and rewriting. Throwing on parse error would block the renderer behind a startup exception. Returning `null` lets `resolveAndPersistPaths` overwrite from scratch.
- **2-second probe timeout.** Long enough that legitimate `--version` calls always finish (real-world `uv --version` is sub-100ms; `node --version` is sub-50ms; `python3 --version` is sub-200ms even cold), short enough that 5 resolutions in parallel finish in well under one second of wall-clock even if every probe times out.
- **Parallel resolution.** All 5 tool resolutions run concurrently via `Promise.all`. The only ordering constraint is that all results are in before `saveConfig` runs.
- **Auto-removal on `exit`/`close`.** Without this, terminated children would accumulate in the registry across the app's lifetime. Phase-2 ACP sessions can churn frequently per Pitfall 2.
- **Bundles emitted as `.cjs` (auto-fix).** Vite emits the main and preload bundles as CJS (`require()` syntax). The repo-root `package.json` has `"type": "module"`, which makes `.js` files load as ESM. The result was a silent `ReferenceError: require is not defined in ES module scope` thrown by Electron's main-module loader — main never reached `app.whenReady()`. Fix: emit `.cjs` so Node treats them as CommonJS unconditionally.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 — Blocking] Electron silently failed to load main.cjs**
- **Found during:** Task 3 BOOT-07 verification — userData `config.json` was never created after `pnpm start` or after running the packaged app.
- **Issue:** `package.json` declares `"type": "module"` (load-bearing per D-03 / codebase STACK.md), but Vite's main and preload bundles use CJS `require()` syntax. Loading `main.js` under `type: module` makes Node throw `require is not defined in ES module scope`. The error was only visible when Electron was invoked with stderr captured directly (Forge's wrapper swallows it).
- **Fix:** Changed `vite.main.config.ts` to emit `main.cjs`, `vite.preload.config.ts` to emit `preload.cjs`, updated `package.json` `main` field, and updated `BrowserWindow.webPreferences.preload` to point at `preload.cjs`.
- **Verification:** Direct `Electron <project>` invocation creates `~/Library/Application Support/claude-pptx-design/config.json` with version 1, all 5 path keys, and `resolvedAt`. The packaged `claude-pptx-design.app` does the same.
- **Committed in:** `753eab9`.

**2. Biome format applied to two new files**
- **Found during:** Post-Task-2 `pnpm format:check`.
- **Issue:** `src/main/config.ts` and `src/main/paths.ts` had a few multi-line forms (long arrays, long chained methods) that biome reflowed.
- **Fix:** Ran `pnpm format` once; subsequent `pnpm format:check` exits 0.
- **Verification:** `pnpm format:check` exit 0.
- **Committed in:** Folded into `2961770` (Task 2 commit).

**3. Biome lint info on `process.env['ProgramFiles']`**
- **Found during:** Post-Task-2 `pnpm lint`.
- **Issue:** Biome flagged the bracket-notation env access as preferring dot access. Info severity, not blocking, but kept the lint output noisy.
- **Fix:** Switched to `process.env.ProgramFiles ?? ''`.
- **Verification:** `pnpm lint` exit 0 with zero info/warn/error.
- **Committed in:** Folded into `2961770`.

---

**Total deviations:** 3 (1 blocking, 2 quality).
**Impact on plan:** Blocking deviation #1 added one extra commit and modified two Vite config files outside the original plan's `files_modified` list. The fix is small (4 line-changes total), strictly necessary for BOOT-07 to be verifiable, and isolated from the resolver/config code so it can be safely revisited if a different ESM strategy emerges later.

## Issues Encountered

- **`pnpm start` foreground/background behavior.** When `pnpm start` is launched in the background by the executor harness (so we can sleep then probe userData), Forge's wrapper prints "Launched Electron app" but no Electron process actually persists in the process table — the spawned child gets reaped or detaches in a way the harness can't observe. Direct `Electron <project>` invocation works as expected and is what the BOOT-07 verification ultimately used. This matches the same observation noted in 01-03's SUMMARY (`pnpm start` backgrounded under timeout cannot be probed via TCP). Foreground interactive `pnpm start` is the canonical dev workflow.
- **D-19 schema text vs D-23.** D-19's example JSON in `01-CONTEXT.md` still names the path `npm`. The Plan 04 acceptance criteria, the executor instructions, and the verify greps all require `pnpm`. This summary documents that the post-D-23 form is canonical; future updates to D-19 should fold the rename in.

## User Setup Required

None for Plan 01-04 itself. Phase 1 still ends with the empty branded window booting. Phase 3 owns user-facing handling for missing required tools (e.g. uv).

## Verification Status

| Check | Status |
|---|---|
| `pnpm typecheck` | ✓ exits 0 |
| `pnpm package` | ✓ exits 0 (macOS arm64 unsigned local bundle) |
| `pnpm lint` | ✓ exits 0 (zero info/warn/error) |
| `pnpm format:check` | ✓ exits 0 |
| `scripts/doctor.sh` | ✓ exits 0 (18 ok, 0 missing; libreoffice optional) |
| `grep -nE '\bnpm( \|$)' scripts/doctor.sh` | ✓ 0 matches |
| `grep -q 'version: 1' src/main/config.ts` | ✓ |
| `grep -q 'config.json' src/main/config.ts` | ✓ |
| `grep -q 'resolveAndPersistPaths' src/main/index.ts` | ✓ |
| `grep -q '.local/bin/uv' src/main/paths.ts` | ✓ |
| `grep -q '.cargo/bin/uv' src/main/paths.ts` | ✓ |
| `grep -q '/opt/homebrew/bin/uv' src/main/paths.ts` | ✓ |
| `grep -q 'where.exe' src/main/paths.ts` | ✓ |
| `grep -q 'before-quit' src/main/index.ts` | ✓ |
| `grep -q 'terminateRegisteredChildren' src/main/index.ts` | ✓ |
| `grep -q 'registerChildProcess' src/main/child-processes.ts` | ✓ |
| `grep -q 'check "pnpm"' scripts/doctor.sh` | ✓ |
| `grep -q 'uv run playwright install chromium' scripts/doctor.sh` | ✓ |
| BOOT-07: `<userData>/config.json` after first launch | ✓ — version 1, 5-key paths object, ISO resolvedAt |

### Captured config.json content

After running the packaged `claude-pptx-design.app` once on this machine, `~/Library/Application Support/claude-pptx-design/config.json` contained:

```json
{
  "version": 1,
  "paths": {
    "uv": "/Users/onlypaul/.local/bin/uv",
    "node": "/opt/homebrew/bin/node",
    "pnpm": "/Users/onlypaul/Library/pnpm/pnpm",
    "python3": "/usr/bin/python3",
    "claude": "/Users/onlypaul/.local/bin/claude"
  },
  "resolvedAt": "2026-04-26T14:38:22.902Z"
}
```

Note: `pnpm` resolved via PATH lookup (`/Users/onlypaul/Library/pnpm/pnpm`) — that location is the user's actual pnpm install and is not in the macOS known-locations list. The PATH fallback caught it correctly. `uv`, `node`, `python3`, `claude` all resolved via known-locations.

## Next Phase Readiness

Plan 01-04 closes Phase 1's foundational subsystem work:

- **Phase 2** can spawn ACP and the localhost server through `child_process.spawn`, register the child via `registerChildProcess`, and rely on `before-quit` to terminate them. The `resolveBin` import in `src/main/paths.ts` is the contract Phase 2's `uv run` invocations use.
- **Phase 3 BOOT-05** can read `<userData>/config.json` via `loadConfig`, decide whether the absolute paths still resolve, and either bump `version` to add `playwrightChromium` / `libreoffice` fields or hand off to user-blocking UI.
- The `.cjs` bundle convention is now stable; Phase 2/3 main-process code can keep using ESM `import` syntax in the source and rely on Vite to emit CJS.

---
*Phase: 01-foundation*
*Completed: 2026-04-26*
