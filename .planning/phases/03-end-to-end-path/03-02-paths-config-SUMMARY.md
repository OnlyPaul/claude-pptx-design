---
phase: 03-end-to-end-path
plan: 02
subsystem: main-process bootstrap config
tags: [paths, config, schema-migration, bootstrap-probes]
requires: [BOOT-05]
provides: [config-v2-schema, libreoffice-probe, playwright-chromium-probe]
affects:
  - src/main/paths.ts
  - src/main/config.ts
tech_stack:
  added: []
  patterns:
    - versioned config migration
    - spawn-with-timeout dependency probes
    - atomic config writes
key_files:
  created:
    - .planning/phases/03-end-to-end-path/03-02-paths-config-SUMMARY.md
  modified:
    - src/main/paths.ts
    - src/main/config.ts
decisions:
  - Keep `loadConfig()` as a v1-compatible shim that can downcast v2 configs for older callers.
  - Preserve `ui.workspaceSplit` during re-probes by reading existing v2 config before saving.
  - Treat Playwright Chromium probing as boolean state derived from `uv run python -c ...` with a hard 5s timeout.
metrics:
  completed_at: 2026-04-27T00:00:00Z
---

# Phase 3 Plan 02: Paths Config Summary

Extended the bootstrap config layer to schema v2 so Phase 3 can persist workspace splitter state and probe the full dependency set, including LibreOffice and Playwright Chromium availability.

## Changes Made

- `src/main/paths.ts` now extends `BinName` with `libreoffice`, adds platform-specific LibreOffice known locations, and exports `probePlaywrightChromium(uvBinPath)`.
- `probePlaywrightChromium` runs `uv run python -c "from playwright.sync_api import sync_playwright; ..."` with `windowsHide: true`, no shell invocation, and a 5 second timeout.
- `resolveAndPersistPaths()` now returns `AppConfigV2`, resolves `libreoffice` in parallel with the existing binaries, probes Playwright Chromium after `uv` resolves, and preserves an existing `ui.workspaceSplit` value when rewriting config.
- `src/main/config.ts` now defines `ResolvedPathsV2`, `UiSlice`, and `AppConfigV2`, plus validators for the new schema.
- Added `migrateConfigToV2()` as an idempotent v1→v2 migration that adds `paths.libreoffice = null`, `paths.playwrightChromium = null`, and `ui.workspaceSplit = 0.38`.
- Added `loadConfigV2()` and `saveConfigV2()`, and upgraded writes to use a temp-file + rename atomic write helper.
- Preserved `loadConfig()` as a compatibility shim by accepting v2 configs and downcasting them to the v1 shape for older callers.

## Verification

- Passed: `rtk pnpm exec biome lint src/main/config.ts src/main/paths.ts`
- Passed: `rtk pnpm exec tsc -p tsconfig.main.json --noEmit`
- Passed: manual migration proof via emitted JS from `tsconfig.main.json`
  Result: v1 input loaded as v2 with `libreoffice: null`, `playwrightChromium: null`, `ui.workspaceSplit: 0.38`, and a second `loadConfigV2()` call returned the same v2 object unchanged.
- Blocked: `rtk pnpm lint`
  Reason: existing lint violation in `src/main/http-server.ts` (`useTemplate` on line 59), outside this plan's owned files.
- Blocked: `rtk pnpm build`
  Reason: the repository currently has no `build` script in `package.json`.
- Blocked: `rtk pnpm run typecheck`
  Reason: existing renderer type error in `src/renderer/App.tsx` with `exactOptionalPropertyTypes`, outside this plan's owned files.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Preserved v1 callers after switching config writes to v2**
- **Found during:** Verification after wiring `saveConfigV2()` into `resolveAndPersistPaths()`
- **Issue:** Legacy callers of `loadConfig()` would have received `null` after the first v2 config write.
- **Fix:** Updated `loadConfig()` to accept v2 configs and downcast them to the v1 shape.
- **Files modified:** `src/main/config.ts`

## Known Stubs

None.

## Self-Check: PASSED

- Confirmed modified files exist: `src/main/paths.ts`, `src/main/config.ts`
- Confirmed summary file exists: `.planning/phases/03-end-to-end-path/03-02-paths-config-SUMMARY.md`
