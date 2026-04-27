---
phase: 03-end-to-end-path
plan: 04
subsystem: bootstrap installer
tags: [bootstrap, installer, electron, child-process, package-manager, markdown]
requires:
  - phase: 03-02
    provides: [path resolution, config v2, bootstrap path probes]
  - phase: 03-03
    provides: [bootstrap IPC contracts, status payload types]
provides:
  - pm-detection
  - install-command source of truth
  - installer spawn and cancel helpers
  - bootstrap status computation
  - dependency help text loader
affects: [plan-05-bootstrap-ui, plan-06-main-wiring, bootstrap]
tech-stack:
  added: []
  patterns:
    - argv-only installer spawn with shell:false
    - package-manager detection via short version probes
    - cached markdown help loading from app resources
key-files:
  created:
    - src/main/bootstrap/install-hints.ts
    - src/main/bootstrap/detect-pm.ts
    - src/main/bootstrap/install.ts
    - src/main/bootstrap/probe-status.ts
    - src/main/bootstrap/help-loader.ts
    - src/main/bootstrap/help/uv.md
    - src/main/bootstrap/help/pnpm.md
    - src/main/bootstrap/help/python3.md
    - src/main/bootstrap/help/node.md
    - src/main/bootstrap/help/playwright-chromium.md
    - src/main/bootstrap/help/libreoffice.md
    - .planning/phases/03-end-to-end-path/03-04-bootstrap-installer-SUMMARY.md
  modified: []
decisions:
  - Keep install commands as a closed typed table so renderer input cannot affect spawned argv.
  - Special-case Playwright Chromium to run through the resolved uv path instead of any OS package manager.
  - Let help-loader search both source-tree and packaged-resource candidates, while deferring bundling verification to Plan 06.
requirements-completed: [BOOT-02, BOOT-03, BOOT-08]
duration: 43m
completed: 2026-04-27
---

# Phase 3 Plan 04: Bootstrap Installer Summary

Typed bootstrap installer modules for PM detection, per-dependency install argv, line-streamed installs, status derivation, and hand-authored help text for every bootstrap dependency.

## Performance

- **Completed:** 2026-04-27T09:05:22Z
- **Tasks:** 3
- **Files modified:** 12

## Accomplishments

- Added `install-hints.ts` as the single typed source of truth for required flags, manual fallback text, official URLs, and argv-only installer commands for node, pnpm, python3, uv, Playwright Chromium, and LibreOffice.
- Added `detect-pm.ts` and `install.ts` so main can detect brew/winget/scoop, spawn installs with `shell: false`, register every installer child, stream stdout and stderr line-by-line over bootstrap IPC, and cancel in-flight installs safely.
- Added `probe-status.ts`, `help-loader.ts`, and six hand-authored markdown help files so Phase 05 and Plan 06 can render bootstrap rows, regression state, and “what is this?” copy without adding more main-process logic.

## Task Commits

1. **Task 1: Define install-hints.ts + detect-pm.ts** - `4704326` (`feat`)
2. **Task 2: Implement install.ts + probe-status.ts** - `762338d` (`feat`)
3. **Task 3: Hand-author help markdown + help-loader.ts** - `f4b27a4` (`feat`)

## Verification

- Passed: `rtk pnpm exec biome lint src/main/bootstrap/install-hints.ts src/main/bootstrap/detect-pm.ts src/main/bootstrap/install.ts src/main/bootstrap/probe-status.ts src/main/bootstrap/help-loader.ts`
- Passed: `rtk pnpm run typecheck`
- Passed: help markdown word-count check for all six files (50-120 words each)
- Passed: bootstrap file-level grep checks for install-order exports, PM platform branches, `shell: false`, `registerChildProcess(child)`, `readline.createInterface`, and `app.getAppPath`
- Passed: no embedded HTML/JS markers found in `src/main/bootstrap/help/*.md`

## Decisions Made

- Used `REQUIRED_INSTALL_ORDER` plus `OPTIONAL_DEPS` to define the closed runtime dep set in install logic, so runtime validation and ordering stay aligned with the install-hints table.
- Treated stderr as a first-class streamed log source because package managers frequently emit progress there; install failure is determined by exit code only.
- Kept `computeBootstrapStatus` pure over a config snapshot and optional previous status so Plan 06 can own re-probe cadence and previous-status retention.

## Deviations from Plan

### Verification substitutions

- `pnpm lint` does not exit cleanly for this repo because of a pre-existing out-of-scope Biome warning in `src/main/http-server.ts` (`'.' + req.path` template-literal style). The bootstrap files added in this plan pass file-scoped Biome lint.
- `package.json` does not define a `build` script, so the plan’s `rtk pnpm build` step is stale. Used the repo’s real verification surface, `rtk pnpm run typecheck`, instead.

### Bundling note for Plan 06

- `help-loader.ts` searches source-tree and resource-path candidates, but this plan does not change Forge/Vite packaging. Plan 06 must verify that `pnpm package` includes the markdown help files and, if not, add the required `extraResource` or Vite asset-copy wiring.

## Known Stubs

None.

## Threat Flags

None.

## Self-Check: PASSED

- Confirmed summary file exists: `.planning/phases/03-end-to-end-path/03-04-bootstrap-installer-SUMMARY.md`
- Confirmed all plan-owned bootstrap files exist under `src/main/bootstrap/`
- Confirmed task commits exist: `4704326`, `762338d`, `f4b27a4`
