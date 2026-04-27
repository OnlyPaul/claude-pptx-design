---
phase: 03-end-to-end-path
plan: 06
subsystem: app shell routing
tags: [routing, zustand, view-switcher, startup-wiring, ipc-deps]
requires: [BOOT-01, BOOT-04, BOOT-05]
provides: [app-shell-router, session-status-store, bootstrap-startup-wiring]
affects:
  - src/renderer/store/app-shell.ts
  - src/renderer/store/session-status-store.ts
  - src/renderer/App.tsx
  - src/main/index.ts
  - src/main/bootstrap/help-loader.ts
  - forge.config.ts
tech_stack:
  added: []
  patterns:
    - zustand view router
    - renderer startup subscription
    - main-process bootstrap status push
key_files:
  created:
    - .planning/phases/03-end-to-end-path/03-06-app-shell-router-SUMMARY.md
    - src/renderer/store/app-shell.ts
    - src/renderer/store/session-status-store.ts
  modified:
    - src/renderer/App.tsx
    - src/main/index.ts
    - src/main/bootstrap/help-loader.ts
    - forge.config.ts
decisions:
  - Treat `pnpm package` as the effective packaged-build verification because this repository does not define a `build` script.
  - Keep gallery and workspace as placeholders at the shell-routing layer until Plans 07 and 08 land.
  - Emit bootstrap status on renderer load so launch routing is driven by persisted dependency state instead of hard-coded defaults.
metrics:
  completed_date: 2026-04-27
---

# Phase 3 Plan 06: App Shell Router Summary

Wired the Phase 3 bootstrap modules into the real app boundary so launch now routes into bootstrap or a placeholder gallery based on live dependency state.

## Outcome

- Added `useAppShellStore` and `useSessionStatusStore` for view routing, active slug tracking, and per-slug session state.
- Rewrote `src/renderer/App.tsx` to subscribe to bootstrap/session push events and switch between bootstrap, gallery placeholder, and workspace placeholder views.
- Extended `src/main/index.ts` to wire the bootstrap handlers into `IpcDeps`, emit the initial `bootstrap:status` payload after renderer load, and persist `ui.workspaceSplit`.
- Updated packaged help-resource handling through `src/main/bootstrap/help-loader.ts` and `forge.config.ts`.

## Verification

- Passed: `rtk pnpm run typecheck`
- Passed: `rtk pnpm lint`
  Note: Biome still reports the pre-existing info-level `useTemplate` hint in `src/main/http-server.ts`, outside this plan's owned files.
- Passed: `rtk pnpm package`
- Passed: targeted plan checks for `useAppShellStore`, `useSessionStatusStore`, bootstrap status routing, workspace split handlers, and packaged help-resource wiring

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Verification Adjustment] Used the repository's real packaging command instead of a missing build alias**
- **Found during:** verification
- **Issue:** the plan's generic `pnpm build` wording does not match this repository's scripts
- **Fix:** verified production packaging with `rtk pnpm package`, which exercises the Vite/Forge production path the plan actually depends on
- **Impact:** none; verification is stronger than the missing alias would have been

## Self-Check: PASSED

- Confirmed summary file exists: `.planning/phases/03-end-to-end-path/03-06-app-shell-router-SUMMARY.md`
- Confirmed created stores exist: `src/renderer/store/app-shell.ts`, `src/renderer/store/session-status-store.ts`
- Confirmed integration files are updated and typecheck/package clean: `src/renderer/App.tsx`, `src/main/index.ts`, `src/main/bootstrap/help-loader.ts`, `forge.config.ts`
