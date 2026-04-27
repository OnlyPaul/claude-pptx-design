---
phase: 03-end-to-end-path
plan: 02
type: execute
wave: 1
depends_on: []
files_modified:
  - src/main/paths.ts
  - src/main/config.ts
autonomous: true
requirements: [BOOT-05]
tags: [paths, config, schema-migration, bootstrap-probes]

must_haves:
  truths:
    - "src/main/paths.ts probes new dep keys: libreoffice (path|null) and playwrightChromium (boolean|null) (D-67)"
    - "src/main/config.ts schema bumps from version 1 to version 2 with a deterministic migration that adds libreoffice=null, playwrightChromium=null under paths.*, and adds ui.workspaceSplit=0.38 (D-63, D-67)"
    - "Migration is idempotent — loading a v2 config returns it unchanged; loading a v1 config rewrites it as v2 with defaults"
    - "loadConfigV2() and saveConfigV2() are exported and used by Phase 3 callers; loadConfig() (v1) remains as a back-compat shim"
    - "playwrightChromium probe runs `<uvBinPath> run python -c \"from playwright.sync_api import sync_playwright; sync_playwright().__enter__().chromium.executable_path\"` with a 5s timeout, exit 0 → true (D-67)"
    - "libreoffice probe checks platform-specific known locations and falls back to PATH (D-67)"
  artifacts:
    - path: "src/main/paths.ts"
      provides: "Extended bin probes for libreoffice and playwrightChromium"
      contains: "BinName = 'uv' | 'node' | 'pnpm' | 'python3' | 'claude' | 'libreoffice'"
      exports: ["resolveAndPersistPaths", "resolveBin", "probePlaywrightChromium"]
    - path: "src/main/config.ts"
      provides: "Schema v2 with migration from v1"
      contains: "version: 2, ui: { workspaceSplit: number }, paths: { ..., libreoffice, playwrightChromium }"
      exports: ["loadConfigV2", "saveConfigV2", "AppConfigV2", "ResolvedPathsV2", "UiSlice"]
  key_links:
    - from: "src/main/paths.ts resolveAndPersistPaths"
      to: "src/main/config.ts saveConfigV2"
      via: "writes AppConfigV2 to userData/config.json"
      pattern: "saveConfigV2\\(userDataDir"
    - from: "src/main/paths.ts probePlaywrightChromium"
      to: "child_process.spawn"
      via: "spawn(uvBin, ['run', 'python', '-c', '...'], { stdio: 'ignore', windowsHide: true })"
      pattern: "spawn\\(.*'run',\\s*'python'"
---

<objective>
Extend `src/main/paths.ts` with two new dependency probes (`libreoffice`, `playwrightChromium`) and bump `src/main/config.ts` to schema v2 with a deterministic migration that adds the new path keys and a top-level `ui.workspaceSplit` slice (default 0.38). This is the data-layer foundation Phase 3 surfaces read from: bootstrap routing (Plan 04 + 06), workspace splitter persistence (Plan 08).

Purpose: BOOT-05 (silent re-check on returning launches; required regressions block) needs the resolver to understand the full Phase-3 dep set. D-63 (workspace splitter persistence) and D-67 (schema bump) require a v2 schema. Doing both in one plan keeps the schema migration atomic.
Output: Extended paths.ts with two new probes; config.ts with v1→v2 migration; idempotent loadConfigV2 / saveConfigV2 used by all downstream Phase-3 callers.
</objective>

<execution_context>
@/Users/onlypaul/Workspace/claude-pptx-design/.claude/get-shit-done/workflows/execute-plan.md
@/Users/onlypaul/Workspace/claude-pptx-design/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/PROJECT.md
@.planning/ROADMAP.md
@.planning/STATE.md
@.planning/phases/03-end-to-end-path/03-CONTEXT.md
@.planning/phases/03-end-to-end-path/03-PATTERNS.md
@.planning/phases/01-foundation/01-CONTEXT.md
@.planning/phases/02-transport-backbone/02-CONTEXT.md
@CLAUDE.md
@src/main/paths.ts
@src/main/config.ts

<interfaces>
<!-- Current Phase-1 contracts that must be preserved + extended. -->

From src/main/config.ts (current v1 schema):
```typescript
export interface ResolvedPaths {
  uv: string | null;
  node: string | null;
  pnpm: string | null;
  python3: string | null;
  claude: string | null;
}

export interface AppConfigV1 {
  version: 1;
  paths: ResolvedPaths;
  resolvedAt: string;
}

// Existing exports (preserve):
export function loadConfig(userDataDir: string): AppConfigV1 | null;
export async function saveConfig(userDataDir: string, c: AppConfigV1): Promise<void>;
function isValidConfig(value: unknown): value is AppConfigV1;
```

From src/main/paths.ts (current Phase-1 surface):
```typescript
export type BinName = 'uv' | 'node' | 'pnpm' | 'python3' | 'claude';
export function resolveBin(name: BinName): Promise<string | null>;
function probeVersion(candidate: string): Promise<boolean>; // 2s timeout, --version exit 0
export function knownLocationsFor(name: BinName): string[];
export async function resolveAndPersistPaths(userDataDir: string): Promise<AppConfigV1>;
```

V2 target shape (this plan introduces):
```typescript
export type BinName = 'uv' | 'node' | 'pnpm' | 'python3' | 'claude' | 'libreoffice';

export interface ResolvedPathsV2 extends ResolvedPaths {
  libreoffice: string | null;
  playwrightChromium: boolean | null; // null = unknown / probe failed; true|false = probed
}

export interface UiSlice {
  workspaceSplit: number; // 0.20–0.70, default 0.38
}

export interface AppConfigV2 {
  version: 2;
  paths: ResolvedPathsV2;
  ui: UiSlice;
  resolvedAt: string;
}
```
</interfaces>
</context>

<tasks>

<task type="auto" tdd="false">
  <name>Task 1: Extend paths.ts with libreoffice + playwrightChromium probes (D-67)</name>
  <files>src/main/paths.ts</files>

  <read_first>
    - src/main/paths.ts (full file — current `BinName`, `resolveBin`, `probeVersion`, `knownLocationsFor`, `resolveAndPersistPaths`)
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md D-67
    - .planning/phases/03-end-to-end-path/03-PATTERNS.md §"src/main/paths.ts (extend — add Phase 3 dep probes, D-67)" — exact extension shape
    - .planning/research/STACK.md §6 (uv) — `resolveUvBin` known-locations strategy mirror
    - .planning/research/PITFALLS.md §1 (zombie subprocesses) — every `spawn` in this task uses `stdio: 'ignore'` or pipes that close on exit; no orphan risk
  </read_first>

  <action>
    Open `src/main/paths.ts`. Make the following extensions; preserve every existing export and helper.

    1. **Extend `BinName`:**
       ```typescript
       export type BinName = 'uv' | 'node' | 'pnpm' | 'python3' | 'claude' | 'libreoffice';
       ```

    2. **Extend `knownLocationsFor`:** add a `'libreoffice'` branch.
       - macOS: `['/Applications/LibreOffice.app/Contents/MacOS/soffice', '/usr/local/bin/soffice', '/opt/homebrew/bin/soffice']`
       - Windows: `[path.join(process.env['ProgramFiles'] ?? 'C:\\\\Program Files', 'LibreOffice', 'program', 'soffice.exe'), path.join(process.env['ProgramFiles(x86)'] ?? 'C:\\\\Program Files (x86)', 'LibreOffice', 'program', 'soffice.exe')]`
       - Linux: `['/usr/bin/soffice', '/usr/local/bin/soffice']`

       After known-locations exhausted, `resolveBin('libreoffice')` falls back to PATH lookup (use the existing `which`/`where` shell-out helper or `process.env.PATH` split — match whatever pattern the current `resolveBin` already uses for `claude`).

    3. **Add `probePlaywrightChromium(uvBinPath: string): Promise<boolean>`:** new exported function. Mirror `probeVersion`'s spawn-with-timeout pattern (PATTERNS.md §"src/main/paths.ts" lines 372-401):
       ```typescript
       export function probePlaywrightChromium(uvBinPath: string): Promise<boolean> {
         return new Promise<boolean>((resolve) => {
           let settled = false;
           const child = spawn(uvBinPath, [
             'run',
             'python',
             '-c',
             "from playwright.sync_api import sync_playwright; sync_playwright().__enter__().chromium.executable_path",
           ], {
             stdio: 'ignore',
             windowsHide: true,
             cwd: process.cwd(), // repo root for uv project context
           });
           const timer = setTimeout(() => {
             if (settled) return;
             settled = true;
             try { child.kill('SIGKILL'); } catch { /* ignore */ }
             resolve(false);
           }, 5000); // 5s — Playwright import + import-time init can be slow on cold disk cache
           child.once('error', () => {
             if (settled) return;
             settled = true;
             clearTimeout(timer);
             resolve(false);
           });
           child.once('exit', (code) => {
             if (settled) return;
             settled = true;
             clearTimeout(timer);
             resolve(code === 0);
           });
         });
       }
       ```

    4. **Update `resolveAndPersistPaths`:** signature now returns `Promise<AppConfigV2>` (import from updated config.ts in Task 2). Add `libreoffice` to the parallel `Promise.all`; after `uv` resolves, run `probePlaywrightChromium(uv)` (if `uv === null`, set `playwrightChromium = null`). Build the v2 config:
       ```typescript
       export async function resolveAndPersistPaths(userDataDir: string): Promise<AppConfigV2> {
         const [uv, node, pnpm, python3, claude, libreoffice] = await Promise.all([
           resolveBin('uv'),
           resolveBin('node'),
           resolveBin('pnpm'),
           resolveBin('python3'),
           resolveBin('claude'),
           resolveBin('libreoffice'),
         ]);
         const playwrightChromium = uv ? await probePlaywrightChromium(uv) : null;

         // Read existing config (v1 or v2) to preserve `ui.workspaceSplit` if present.
         const existing = loadConfigV2(userDataDir);
         const uiSlice: UiSlice = existing?.ui ?? { workspaceSplit: 0.38 };

         const config: AppConfigV2 = {
           version: 2,
           paths: { uv, node, pnpm, python3, claude, libreoffice, playwrightChromium },
           ui: uiSlice,
           resolvedAt: new Date().toISOString(),
         };
         await saveConfigV2(userDataDir, config);
         return config;
       }
       ```
       Import `loadConfigV2`, `saveConfigV2`, `AppConfigV2`, `UiSlice` from `./config`.

    5. **Logging:** every probe path should log via `logLine` if a probe fails or times out. Tag: `[paths]` (matches Phase 1 convention).

    6. **DO NOT** modify `resolveBin`, `probeVersion`, or `knownLocationsFor`'s existing branches. Just add the new branches.
  </action>

  <acceptance_criteria>
    - `rtk grep -c "'libreoffice'" src/main/paths.ts` returns ≥ 2 (BinName + knownLocationsFor branch)
    - `rtk grep -c "BinName.*'libreoffice'" src/main/paths.ts` returns ≥ 1
    - `rtk grep -c "export function probePlaywrightChromium" src/main/paths.ts` returns 1
    - `rtk grep -c "from playwright.sync_api import sync_playwright" src/main/paths.ts` returns 1
    - `rtk grep -c "5000" src/main/paths.ts` returns ≥ 1 (5s timeout for Playwright probe)
    - `rtk grep -c "AppConfigV2" src/main/paths.ts` returns ≥ 2 (return type + intermediate var)
    - `rtk grep -c "/Applications/LibreOffice.app/Contents/MacOS/soffice" src/main/paths.ts` returns 1
    - `rtk grep -c "playwrightChromium:" src/main/paths.ts` returns ≥ 1
    - `rtk grep -c "windowsHide: true" src/main/paths.ts` ≥ 2 (existing probeVersion + new playwright probe)
    - `rtk grep -c "shell: true" src/main/paths.ts` returns 0 (D-33 invariant)
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build</automated>
  </verify>

  <done>paths.ts probes the two new deps; resolveAndPersistPaths returns AppConfigV2; no shell:true; lint+build green.</done>
</task>

<task type="auto" tdd="false">
  <name>Task 2: Bump config.ts to v2 with migration (D-63, D-67)</name>
  <files>src/main/config.ts</files>

  <read_first>
    - src/main/config.ts (full file — current v1 schema, validators, loadConfig, saveConfig, atomic write helpers)
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md D-63, D-67
    - .planning/phases/03-end-to-end-path/03-PATTERNS.md §"src/main/config.ts (extend — schema v2 with migration, D-67, D-63)" — exact extension shape
    - .planning/phases/01-foundation/01-CONTEXT.md D-19 (v1 schema is load-bearing — preserve all v1 exports)
  </read_first>

  <action>
    Open `src/main/config.ts`. Preserve every existing export (`loadConfig`, `saveConfig`, `AppConfigV1`, `ResolvedPaths`, validators). Add v2 alongside, plus a deterministic v1→v2 migration.

    1. **Add v2 types:**
       ```typescript
       export interface ResolvedPathsV2 extends ResolvedPaths {
         libreoffice: string | null;
         playwrightChromium: boolean | null;
       }

       export interface UiSlice {
         workspaceSplit: number; // 0.20–0.70, default 0.38
       }

       export interface AppConfigV2 {
         version: 2;
         paths: ResolvedPathsV2;
         ui: UiSlice;
         resolvedAt: string;
       }
       ```

    2. **Add v2 validators (mirror v1 shape, lines 44-62):**
       ```typescript
       function isValidPathsV2(value: unknown): value is ResolvedPathsV2 {
         if (!isValidPaths(value)) return false;
         const paths = value as Record<string, unknown>;
         const lo = paths.libreoffice;
         if (lo !== null && typeof lo !== 'string') return false;
         const pc = paths.playwrightChromium;
         if (pc !== null && typeof pc !== 'boolean') return false;
         return true;
       }

       function isValidUiSlice(value: unknown): value is UiSlice {
         if (!value || typeof value !== 'object') return false;
         const ui = value as Record<string, unknown>;
         const ws = ui.workspaceSplit;
         if (typeof ws !== 'number') return false;
         if (!Number.isFinite(ws)) return false;
         if (ws < 0.20 || ws > 0.70) return false;
         return true;
       }

       function isValidConfigV2(value: unknown): value is AppConfigV2 {
         if (!value || typeof value !== 'object') return false;
         const cfg = value as Record<string, unknown>;
         if (cfg.version !== 2) return false;
         if (!isValidPathsV2(cfg.paths)) return false;
         if (!isValidUiSlice(cfg.ui)) return false;
         if (typeof cfg.resolvedAt !== 'string') return false;
         return true;
       }
       ```

    3. **Add migration helper (idempotent):**
       ```typescript
       /**
        * Migrate v1 → v2: extend ResolvedPaths with libreoffice=null + playwrightChromium=null,
        * add ui.workspaceSplit = 0.38, bump version to 2, preserve resolvedAt.
        * Idempotent: if input is already v2, returns it unchanged.
        */
       export function migrateConfigToV2(input: AppConfigV1 | AppConfigV2): AppConfigV2 {
         if ((input as AppConfigV2).version === 2) return input as AppConfigV2;
         const v1 = input as AppConfigV1;
         return {
           version: 2,
           paths: {
             ...v1.paths,
             libreoffice: null,
             playwrightChromium: null,
           },
           ui: { workspaceSplit: 0.38 },
           resolvedAt: v1.resolvedAt,
         };
       }
       ```

    4. **Add `loadConfigV2`:** reads file, accepts v1 or v2 JSON, runs migration if needed, **rewrites the file as v2** in the v1 case (one-time migration cost), returns AppConfigV2 or null if unparseable. Mirror existing `loadConfig` structure.
       ```typescript
       export function loadConfigV2(userDataDir: string): AppConfigV2 | null {
         const filePath = path.join(userDataDir, 'config.json');
         try {
           const raw = fs.readFileSync(filePath, 'utf8');
           const parsed = JSON.parse(raw);
           if (isValidConfigV2(parsed)) return parsed;
           if (isValidConfig(parsed)) {
             const migrated = migrateConfigToV2(parsed);
             // best-effort write; do not throw if write fails — caller will retry on next save
             try {
               fs.writeFileSync(filePath, JSON.stringify(migrated, null, 2), 'utf8');
             } catch { /* ignore — migration is opportunistic on read */ }
             return migrated;
           }
           return null;
         } catch {
           return null;
         }
       }
       ```

    5. **Add `saveConfigV2`:** atomic-write mirror of existing `saveConfig`. Use the same temp-file + rename pattern that `saveConfig` already implements (read the file, copy the pattern verbatim, just swap the validator).

    6. **Preserve `loadConfig` (v1):** keep as a back-compat shim. Existing callers that haven't been updated to v2 still work. Internally, `loadConfig` may call `loadConfigV2` and downcast (lossy: drop ui slice + new paths) — or simply preserve the original v1-only read. Choose whichever is safer; prefer keeping `loadConfig` reading the v1 shape directly (no behavior change) so Phase 1 tests still pass.

    7. **Imports:** ensure `path`, `fs` are already imported (they are). No new external deps.
  </action>

  <acceptance_criteria>
    - `rtk grep -c "export interface AppConfigV2" src/main/config.ts` returns 1
    - `rtk grep -c "export interface ResolvedPathsV2" src/main/config.ts` returns 1
    - `rtk grep -c "export interface UiSlice" src/main/config.ts` returns 1
    - `rtk grep -c "version: 2" src/main/config.ts` returns ≥ 1
    - `rtk grep -c "workspaceSplit: 0.38" src/main/config.ts` returns ≥ 1 (default in migrator)
    - `rtk grep -c "ws < 0.20 || ws > 0.70" src/main/config.ts` returns ≥ 1 (range guard)
    - `rtk grep -c "export function migrateConfigToV2" src/main/config.ts` returns 1
    - `rtk grep -c "export function loadConfigV2" src/main/config.ts` returns 1
    - `rtk grep -c "export async function saveConfigV2" src/main/config.ts` returns 1
    - `rtk grep -c "export function loadConfig\\b" src/main/config.ts` returns ≥ 1 (v1 shim preserved)
    - `rtk grep -c "export interface AppConfigV1\\|export interface ResolvedPaths\\b" src/main/config.ts` returns ≥ 2
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
    - **Migration round-trip check (manual via repl during execution; not strictly required to pass)**: `loadConfigV2` on a v1-shaped JSON returns a v2 object with libreoffice=null, playwrightChromium=null, ui.workspaceSplit=0.38.
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build</automated>
  </verify>

  <done>config.ts exports v2 types, validators, migration, loadConfigV2, saveConfigV2; v1 shim preserved; v1→v2 migration is idempotent; lint+build green.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| Disk → main process | `userData/config.json` is read at every `app.whenReady()` — input is parsed JSON; any tampering is local-only |
| Main → child_process (`uv run python -c "..."`) | Probe argv is fixed string literal — no user input crosses the boundary |
| Main → filesystem (atomic write) | Write target is fixed (`<userData>/config.json`) — no user-controlled path |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-03-05 | Tampering | Local user edits `userData/config.json` between launches | mitigate | `isValidConfigV2` validator rejects malformed/out-of-range input; `loadConfigV2` returns null on invalid → caller treats as missing config and re-probes (one-time migration cost). `workspaceSplit` is range-clamped 0.20–0.70 in validator. |
| T-03-06 | Information disclosure | `config.json` stores absolute paths to user's `uv`, `node`, etc. | accept | Already exists in v1 (Phase 1 D-19); local-only file. No PII, no credentials. |
| T-03-07 | Tampering | Probe argv contains a Python `-c` script — prompt-injection via uvBinPath | mitigate | `uvBinPath` source is `paths.ts resolveBin('uv')` which only returns paths from a fixed known-locations list or `which`/`where` PATH lookup; never user-supplied. The `-c` script body is a fixed string literal — no concatenation with user input. `shell: false` (default for spawn argv form) — script body is a single arg, not shell-evaluated. |
| T-03-08 | Denial of service | Hung Playwright probe blocks `resolveAndPersistPaths` | mitigate | 5s `setTimeout` SIGKILLs the child. `resolveAndPersistPaths` continues with `playwrightChromium = false`. |
| T-03-09 | Tampering | Race: two `app.whenReady()` runs (single-instance lock NOT enforced if dev runs without it) overwrite config.json simultaneously | mitigate | `saveConfigV2` uses the existing atomic-write pattern (temp file + rename) inherited from Phase 1 `saveConfig`. Single-instance lock (Phase 2 D-49) prevents concurrent runs in production. |

</threat_model>

<verification>
- `rtk pnpm lint` exits 0
- `rtk pnpm build` exits 0
- `rtk grep -c "AppConfigV2" src/main/config.ts` ≥ 4 (interface + at least 3 usages)
- `rtk grep -c "BinName.*libreoffice" src/main/paths.ts` ≥ 1
- `rtk grep -c "probePlaywrightChromium" src/main/paths.ts` ≥ 2 (export + call site in resolveAndPersistPaths)
- Migration is idempotent (manual exec: `loadConfigV2` on a v1 JSON file returns v2; second call returns same v2 unchanged)
- No `shell: true` in either file
</verification>

<success_criteria>
- BinName extended with 'libreoffice'; libreoffice known-locations defined per platform
- probePlaywrightChromium runs `uv run python -c '<fixed script>'` with 5s timeout
- AppConfigV2 schema with paths.libreoffice + paths.playwrightChromium + ui.workspaceSplit
- Idempotent v1→v2 migration; v1 shim preserved
- pnpm lint + pnpm build green
</success_criteria>

<output>
After completion, create `.planning/phases/03-end-to-end-path/03-02-paths-config-SUMMARY.md` summarizing: BinName extension, knownLocationsFor branches added, probePlaywrightChromium signature, ResolvedPathsV2 + UiSlice + AppConfigV2 types, migration semantics, v1 shim preservation, lint+build green.
</output>
