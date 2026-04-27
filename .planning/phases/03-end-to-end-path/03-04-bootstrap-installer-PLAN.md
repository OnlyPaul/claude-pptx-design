---
phase: 03-end-to-end-path
plan: 04
type: execute
wave: 2
depends_on: ["03-02", "03-03"]
files_modified:
  - src/main/bootstrap/install.ts
  - src/main/bootstrap/detect-pm.ts
  - src/main/bootstrap/install-hints.ts
  - src/main/bootstrap/help/uv.md
  - src/main/bootstrap/help/pnpm.md
  - src/main/bootstrap/help/python3.md
  - src/main/bootstrap/help/node.md
  - src/main/bootstrap/help/playwright-chromium.md
  - src/main/bootstrap/help/libreoffice.md
  - src/main/bootstrap/probe-status.ts
  - src/main/bootstrap/help-loader.ts
autonomous: true
requirements: [BOOT-02, BOOT-03, BOOT-08]
tags: [bootstrap, installer, child-process, package-manager, help-text]

must_haves:
  truths:
    - "src/main/bootstrap/install.ts dispatches install-by-PM via child_process.spawn with shell:false, argv only (D-51 + threat T-03-17)"
    - "Every spawned installer child is registered with registerChildProcess (D-51, PITFALLS §1)"
    - "Installer stdout AND stderr are line-buffered through readline.createInterface and emitted as bootstrap:install-line push events (D-51)"
    - "Installer exit fires bootstrap:install-done with { dep, ok, exitCode }; SIGTERM cancellation supported via bootstrap:cancel-install (D-51)"
    - "src/main/bootstrap/detect-pm.ts probes brew (mac), winget then scoop (win) by spawning '<pm> --version' with 2s timeout, returns first PM whose probe exits 0; null if none found (D-51)"
    - "src/main/bootstrap/install-hints.ts is the single source of truth for per-dep, per-PM install argv + manual fallback + URL + required flag (D-51)"
    - "Six help-text Markdown files exist under src/main/bootstrap/help/ (uv, pnpm, python3, node, playwright-chromium, libreoffice), 60-100 words each, hand-authored per UI-SPEC §Copywriting (D-54)"
    - "src/main/bootstrap/help-loader.ts reads help/<dep>.md from the packaged app resources and returns sanitized markdown source (sanitization happens renderer-side per Plan 05; here we just read the file)"
    - "src/main/bootstrap/probe-status.ts computes BootstrapStatusPayload from AppConfigV2 — required deps in BOOT-03 order: node → pnpm → python3 → uv → playwrightChromium; libreoffice is optional"
    - "Plan 06 wires these handlers into IpcDeps in src/main/index.ts; this plan does NOT modify index.ts itself — it provides the modules"
  artifacts:
    - path: "src/main/bootstrap/install-hints.ts"
      provides: "INSTALL_HINTS table — per-dep, per-PM install argv + manual fallback"
      contains: "DepName, PmName, InstallHint, INSTALL_HINTS"
      exports: ["INSTALL_HINTS", "InstallHint", "PmName"]
    - path: "src/main/bootstrap/detect-pm.ts"
      provides: "detectPackageManager() probes brew/winget/scoop with 2s timeout"
      exports: ["detectPackageManager"]
    - path: "src/main/bootstrap/install.ts"
      provides: "installDep(dep) + cancelInstall(dep) + in-flight Map<DepName, ChildProcess>"
      exports: ["installDep", "cancelInstall", "isInstalling"]
    - path: "src/main/bootstrap/probe-status.ts"
      provides: "computeBootstrapStatus(config: AppConfigV2): BootstrapStatusPayload"
      exports: ["computeBootstrapStatus"]
    - path: "src/main/bootstrap/help-loader.ts"
      provides: "getHelpText(dep: DepName): Promise<string>"
      exports: ["getHelpText"]
    - path: "src/main/bootstrap/help/uv.md"
      provides: "Hand-authored markdown — what uv is, why we need it, what breaks if missing"
      contains: "uv"
  key_links:
    - from: "src/main/bootstrap/install.ts"
      to: "src/main/child-processes.ts registerChildProcess"
      via: "registerChildProcess(child) immediately after spawn"
      pattern: "registerChildProcess\\(child\\)"
    - from: "src/main/bootstrap/install.ts"
      to: "src/main/ipc.ts pushToRenderer + CHANNELS.bootstrapInstallLine"
      via: "every stdout/stderr line forwarded as push event"
      pattern: "pushToRenderer\\(CHANNELS\\.bootstrapInstallLine"
    - from: "src/main/bootstrap/install.ts"
      to: "src/main/log-sink.ts logLine"
      via: "double-write every line to file log with [bootstrap:install:<dep>] tag"
      pattern: "logLine\\('INFO', '\\[bootstrap:install:"
---

<objective>
Build the main-process side of the bootstrap installer: PM detection (`detect-pm.ts`), install-command source-of-truth (`install-hints.ts`), child-process dispatch with line-buffered streaming (`install.ts`), help-text loader (`help-loader.ts`), and a probe→payload helper (`probe-status.ts`). Hand-author the six per-dep help-text Markdown files. The renderer side (BootstrapView, BootstrapRow, InstallLogPane, HelpText) is Plan 05; the wiring into `IpcDeps` is Plan 06.

Purpose: BOOT-02 (one-click install per missing dep with progress + logs), BOOT-03 (required-install order enforced), BOOT-08 (per-dep "what is this?" help text). All four must-have artifacts (probe, install, hints, help) exist as discrete modules so Plan 06 can wire them into a single `IpcDeps` object without dragging in cross-module concerns.
Output: 11 new files under `src/main/bootstrap/` (5 TS modules + 6 markdown help files), each typed and lint-clean, exporting the surface Plan 06 imports.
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
@.planning/phases/03-end-to-end-path/03-UI-SPEC.md
@.planning/phases/03-end-to-end-path/03-PATTERNS.md
@.planning/phases/01-foundation/01-CONTEXT.md
@.planning/phases/02-transport-backbone/02-CONTEXT.md
@.planning/research/PITFALLS.md
@CLAUDE.md
@scripts/doctor.sh
@src/main/acp-bridge.ts
@src/main/paths.ts
@src/main/child-processes.ts
@src/main/log-sink.ts

<interfaces>
<!-- After Plan 02 + Plan 03 ship, these are the contracts in scope. -->

From src/main/ipc.ts (after Plan 03):
```typescript
export type DepName = 'node' | 'pnpm' | 'python3' | 'uv' | 'playwrightChromium' | 'libreoffice';
export interface BootstrapStatusPayload {
  ok: boolean;
  missingRequired: DepName[];
  regressedOptional: DepName[];
  deps: Array<{ name: DepName; required: boolean; status: 'ok' | 'missing' | 'regressed'; pathOrFlag: string | boolean | null }>;
}
export interface BootstrapInstallLinePayload { dep: DepName; line: string; stream: 'stdout' | 'stderr' }
export interface BootstrapInstallDonePayload { dep: DepName; ok: boolean; exitCode: number }
export const CHANNELS = { /* ... */ bootstrapInstallLine: 'bootstrap:install-line', bootstrapInstallDone: 'bootstrap:install-done' };
export function pushToRenderer<T>(channel, payload, getMainWebContents): boolean;
```

From src/main/config.ts (after Plan 02):
```typescript
export interface AppConfigV2 {
  version: 2;
  paths: { uv, node, pnpm, python3, claude, libreoffice, playwrightChromium };
  ui: { workspaceSplit: number };
  resolvedAt: string;
}
export function loadConfigV2(userDataDir: string): AppConfigV2 | null;
```

From src/main/child-processes.ts (Phase 1):
```typescript
export function registerChildProcess(child: ChildProcess): void;
export function terminateRegisteredChildren(): void;
```

From src/main/log-sink.ts (Phase 2):
```typescript
export function logLine(level: 'INFO' | 'WARN' | 'ERROR', tag: string, message: string): Promise<void>;
```

From src/main/acp-bridge.ts (Phase 2 — analog spawn pattern, lines 110-184):
```typescript
const child = spawn(opts.binPath, [], {
  cwd, env, stdio: ['pipe', 'pipe', 'pipe'], shell: false, windowsHide: true, detached: false,
});
const rl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
rl.on('line', (line) => { /* process */ });
child.stderr.setEncoding('utf8');
child.stderr.on('data', (chunk) => { /* tail buffer + log */ });
child.on('exit', (code, signal) => { /* notify */ });
```
</interfaces>
</context>

<tasks>

<task type="auto" tdd="false">
  <name>Task 1: Define install-hints.ts (single source of truth) + detect-pm.ts (D-51)</name>
  <files>src/main/bootstrap/install-hints.ts, src/main/bootstrap/detect-pm.ts</files>

  <read_first>
    - scripts/doctor.sh (lines 90-160 — current install-hint strings, the source-of-truth content to lift)
    - src/main/paths.ts (lines 100-150 — `probeVersion` 2s spawn-with-timeout pattern; reuse exactly)
    - .planning/phases/03-end-to-end-path/03-PATTERNS.md §"src/main/bootstrap/install-hints.ts" §"src/main/bootstrap/detect-pm.ts"
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md D-51
    - .planning/research/PITFALLS.md §1 (every spawn registers; probe spawns are short-lived but use stdio:'ignore' to avoid pipe leaks)
  </read_first>

  <action>
    Create two new files under `src/main/bootstrap/` (mkdir -p the directory; verify it doesn't exist beforehand).

    **1. `src/main/bootstrap/install-hints.ts`:**
    ```typescript
    // src/main/bootstrap/install-hints.ts
    //
    // Single source of truth for bootstrap install commands. Mirrors the install
    // hints baked into `scripts/doctor.sh` (currently inline literals; this table
    // becomes the canonical reference). When `scripts/doctor.sh` is next edited,
    // its hint strings should be updated to match this table by hand. Eventual
    // consolidation (codegen / shared lib) is deferred per CONTEXT §code_context.
    //
    // D-51: PM-driven install + manual fallback + official URL + required flag.

    import type { DepName } from '../ipc';

    export type PmName = 'brew' | 'winget' | 'scoop' | 'manual';

    export interface InstallHint {
      /** PM-driven argv. Pass to child_process.spawn — shell:false, argv only. */
      argv?: { command: string; args: readonly string[] };
      /** Manual fallback string for the copy-button when PM is null. */
      manual: string;
      /** Official install page URL for the dep. */
      url: string;
      /** Required for /deck workflow vs. optional. Optional deps regress non-blockingly. */
      required: boolean;
    }

    export const INSTALL_HINTS: Record<DepName, Partial<Record<PmName, InstallHint>>> = {
      node: {
        brew: {
          argv: { command: 'brew', args: ['install', 'node'] },
          manual: 'Visit https://nodejs.org/ and install Node 20 LTS or later.',
          url: 'https://nodejs.org/',
          required: true,
        },
        winget: {
          argv: { command: 'winget', args: ['install', '--id', 'OpenJS.NodeJS.LTS', '-e', '--accept-source-agreements', '--accept-package-agreements'] },
          manual: 'Visit https://nodejs.org/ and install Node 20 LTS or later.',
          url: 'https://nodejs.org/',
          required: true,
        },
        scoop: {
          argv: { command: 'scoop', args: ['install', 'nodejs-lts'] },
          manual: 'Visit https://nodejs.org/ and install Node 20 LTS or later.',
          url: 'https://nodejs.org/',
          required: true,
        },
        manual: {
          manual: 'Visit https://nodejs.org/ and install Node 20 LTS or later.',
          url: 'https://nodejs.org/',
          required: true,
        },
      },
      pnpm: {
        brew: {
          argv: { command: 'brew', args: ['install', 'pnpm'] },
          manual: 'corepack enable pnpm  (Node 20+ ships corepack)',
          url: 'https://pnpm.io/installation',
          required: true,
        },
        winget: {
          argv: { command: 'winget', args: ['install', '--id', 'pnpm.pnpm', '-e', '--accept-source-agreements', '--accept-package-agreements'] },
          manual: 'corepack enable pnpm',
          url: 'https://pnpm.io/installation',
          required: true,
        },
        scoop: {
          argv: { command: 'scoop', args: ['install', 'pnpm'] },
          manual: 'corepack enable pnpm',
          url: 'https://pnpm.io/installation',
          required: true,
        },
        manual: { manual: 'corepack enable pnpm', url: 'https://pnpm.io/installation', required: true },
      },
      python3: {
        brew: {
          argv: { command: 'brew', args: ['install', 'python@3.12'] },
          manual: 'Visit https://www.python.org/downloads/ and install 3.10 or later.',
          url: 'https://www.python.org/downloads/',
          required: true,
        },
        winget: {
          argv: { command: 'winget', args: ['install', '--id', 'Python.Python.3.12', '-e', '--accept-source-agreements', '--accept-package-agreements'] },
          manual: 'Visit https://www.python.org/downloads/',
          url: 'https://www.python.org/downloads/',
          required: true,
        },
        scoop: {
          argv: { command: 'scoop', args: ['install', 'python'] },
          manual: 'Visit https://www.python.org/downloads/',
          url: 'https://www.python.org/downloads/',
          required: true,
        },
        manual: { manual: 'Visit https://www.python.org/downloads/', url: 'https://www.python.org/downloads/', required: true },
      },
      uv: {
        brew: {
          argv: { command: 'brew', args: ['install', 'uv'] },
          manual: 'curl -LsSf https://astral.sh/uv/install.sh | sh',
          url: 'https://docs.astral.sh/uv/getting-started/installation/',
          required: true,
        },
        winget: {
          argv: { command: 'winget', args: ['install', '--id', 'astral-sh.uv', '-e', '--accept-source-agreements', '--accept-package-agreements'] },
          manual: 'powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"',
          url: 'https://docs.astral.sh/uv/getting-started/installation/',
          required: true,
        },
        scoop: {
          argv: { command: 'scoop', args: ['install', 'uv'] },
          manual: 'powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"',
          url: 'https://docs.astral.sh/uv/getting-started/installation/',
          required: true,
        },
        manual: { manual: 'curl -LsSf https://astral.sh/uv/install.sh | sh', url: 'https://docs.astral.sh/uv/getting-started/installation/', required: true },
      },
      playwrightChromium: {
        // No PM-driven install — always invoked via uv. We special-case in install.ts.
        manual: { manual: 'uv sync --locked && uv run playwright install chromium', url: 'https://playwright.dev/python/docs/intro', required: true },
      },
      libreoffice: {
        brew: {
          argv: { command: 'brew', args: ['install', '--cask', 'libreoffice'] },
          manual: 'Visit https://www.libreoffice.org/download/download/',
          url: 'https://www.libreoffice.org/download/download/',
          required: false,
        },
        winget: {
          argv: { command: 'winget', args: ['install', '--id', 'TheDocumentFoundation.LibreOffice', '-e', '--accept-source-agreements', '--accept-package-agreements'] },
          manual: 'Visit https://www.libreoffice.org/download/download/',
          url: 'https://www.libreoffice.org/download/download/',
          required: false,
        },
        scoop: {
          argv: { command: 'scoop', args: ['install', 'libreoffice'] },
          manual: 'Visit https://www.libreoffice.org/download/download/',
          url: 'https://www.libreoffice.org/download/download/',
          required: false,
        },
        manual: { manual: 'Visit https://www.libreoffice.org/download/download/', url: 'https://www.libreoffice.org/download/download/', required: false },
      },
    };

    /** BOOT-03 install order: node → pnpm → python3 → uv → playwrightChromium → libreoffice (optional). */
    export const REQUIRED_INSTALL_ORDER: readonly DepName[] = [
      'node',
      'pnpm',
      'python3',
      'uv',
      'playwrightChromium',
    ] as const;
    export const OPTIONAL_DEPS: readonly DepName[] = ['libreoffice'] as const;
    export const ALL_DEPS_IN_ORDER: readonly DepName[] = [...REQUIRED_INSTALL_ORDER, ...OPTIONAL_DEPS] as const;
    ```

    **2. `src/main/bootstrap/detect-pm.ts`:**
    ```typescript
    // src/main/bootstrap/detect-pm.ts
    //
    // D-51: detect available package manager once per app launch (or on demand).
    // Probe priority — mac: brew; win: winget then scoop; linux: null (no v1 PM).

    import { spawn } from 'node:child_process';
    import { logLine } from '../log-sink';
    import type { PmName } from './install-hints';

    const PROBE_TIMEOUT_MS = 2000;

    function probeCommand(command: string): Promise<boolean> {
      return new Promise<boolean>((resolve) => {
        let settled = false;
        let child;
        try {
          child = spawn(command, ['--version'], {
            stdio: 'ignore',
            shell: false,
            windowsHide: true,
          });
        } catch {
          resolve(false);
          return;
        }
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          try { child.kill('SIGKILL'); } catch { /* ignore */ }
          resolve(false);
        }, PROBE_TIMEOUT_MS);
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

    let cached: PmName | null | undefined;

    /**
     * Detect the first available PM in the platform priority order.
     * Cached per process; re-detect by passing { force: true }.
     */
    export async function detectPackageManager(opts: { force?: boolean } = {}): Promise<PmName | null> {
      if (!opts.force && cached !== undefined) return cached;
      const platform = process.platform;
      const candidates: ReadonlyArray<Exclude<PmName, 'manual'>> =
        platform === 'darwin' ? ['brew'] :
        platform === 'win32' ? ['winget', 'scoop'] :
        [];
      for (const pm of candidates) {
        const ok = await probeCommand(pm);
        if (ok) {
          cached = pm;
          void logLine('INFO', '[bootstrap:detect-pm]', `detected ${pm}`);
          return pm;
        }
      }
      cached = null;
      void logLine('INFO', '[bootstrap:detect-pm]', `no PM detected (platform=${platform})`);
      return null;
    }
    ```

    **Notes:**
    - Both files pass `pnpm lint` (biome 2-space, line 100, trailing commas).
    - `install-hints.ts` exports a typed table; runtime code never constructs install commands from user input.
    - `detect-pm.ts` reuses the 2s `probeVersion` spawn-with-timeout pattern from `paths.ts` exactly.
  </action>

  <acceptance_criteria>
    - File `src/main/bootstrap/install-hints.ts` exists and exports `INSTALL_HINTS`, `InstallHint`, `PmName`, `REQUIRED_INSTALL_ORDER`, `OPTIONAL_DEPS`, `ALL_DEPS_IN_ORDER`
    - File `src/main/bootstrap/detect-pm.ts` exists and exports `detectPackageManager`
    - `rtk grep -c "uv: {" src/main/bootstrap/install-hints.ts` returns ≥ 1
    - `rtk grep -c "brew.*install.*'uv'" src/main/bootstrap/install-hints.ts` returns ≥ 1
    - `rtk grep -c "winget.*install.*astral-sh.uv" src/main/bootstrap/install-hints.ts` returns ≥ 1
    - `rtk grep -c "REQUIRED_INSTALL_ORDER" src/main/bootstrap/install-hints.ts` returns ≥ 1
    - `rtk grep -c "playwrightChromium" src/main/bootstrap/install-hints.ts` returns ≥ 2
    - `rtk grep -c "required: false" src/main/bootstrap/install-hints.ts` returns ≥ 1 (libreoffice)
    - `rtk grep -c "shell: false" src/main/bootstrap/detect-pm.ts` returns ≥ 1 (D-33 invariant)
    - `rtk grep -c "windowsHide: true" src/main/bootstrap/detect-pm.ts` returns ≥ 1
    - `rtk grep -c "PROBE_TIMEOUT_MS" src/main/bootstrap/detect-pm.ts` returns ≥ 2
    - `rtk grep -c "platform === 'darwin'" src/main/bootstrap/detect-pm.ts` returns ≥ 1
    - `rtk grep -c "platform === 'win32'" src/main/bootstrap/detect-pm.ts` returns ≥ 1
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build</automated>
  </verify>

  <done>install-hints.ts has the full per-dep, per-PM matrix; BOOT-03 install order exported; detect-pm.ts probes platform-specific PMs with 2s timeout; lint+build green.</done>
</task>

<task type="auto" tdd="false">
  <name>Task 2: Implement install.ts (spawn + line-buffered IPC + cancel) and probe-status.ts (D-51, D-67)</name>
  <files>src/main/bootstrap/install.ts, src/main/bootstrap/probe-status.ts</files>

  <read_first>
    - src/main/acp-bridge.ts (lines 110-184 — analog spawn + readline + stderr-tail + exit pattern)
    - src/main/child-processes.ts (registerChildProcess + terminateRegisteredChildren)
    - src/main/paths.ts (full file — knows libreoffice + playwrightChromium probes from Plan 02)
    - src/main/config.ts (loadConfigV2 + AppConfigV2 from Plan 02)
    - src/main/ipc.ts (CHANNELS, pushToRenderer, BootstrapInstallLinePayload, BootstrapInstallDonePayload, BootstrapStatusPayload from Plan 03)
    - .planning/phases/03-end-to-end-path/03-PATTERNS.md §"src/main/bootstrap/install.ts (new — installer dispatch, D-51)"
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md D-51, D-53 (recheck cadence — probe-status feeds D-53)
  </read_first>

  <action>
    Create two new files under `src/main/bootstrap/`.

    **1. `src/main/bootstrap/install.ts`:**

    Implement:
    - `installDep(dep: DepName, deps: { getMainWebContents }): Promise<{ ok: boolean; exitCode: number }>` — main entrypoint. Internally:
      1. Call `detectPackageManager()` to pick a PM.
      2. Look up `INSTALL_HINTS[dep][pm ?? 'manual']`.
      3. **Special case `playwrightChromium`:** ignore PM, always run `uv run playwright install chromium`. Resolve `uv` path via `loadConfigV2(app.getPath('userData'))?.paths.uv`; if null, push a single `install-line` saying "uv not resolved — install uv first" and return `{ ok: false, exitCode: -1 }`.
      4. If `INSTALL_HINTS[dep][pm].argv` is undefined (PM-undetected fallback path), push a single `install-line` with `'No package manager detected. Use the manual command shown below.'` and return `{ ok: false, exitCode: -1 }`. The renderer surfaces the manual command via `INSTALL_HINTS[dep].manual.manual` (passed in BootstrapStatusPayload deps row metadata; available from Plan 05's UI side).
      5. Otherwise, spawn:
         ```typescript
         const child = spawn(hint.argv.command, [...hint.argv.args], {
           stdio: ['ignore', 'pipe', 'pipe'], // no stdin needed
           shell: false,
           windowsHide: true,
           detached: false,
         });
         registerChildProcess(child);
         IN_FLIGHT.set(dep, child);
         ```
      6. Pipe stdout via `readline.createInterface({ input: child.stdout, crlfDelay: Infinity })`; on each `line`, push `BootstrapInstallLinePayload { dep, line, stream: 'stdout' }` AND `void logLine('INFO', '[bootstrap:install:'+dep+']', line)`.
      7. Same for stderr (note: many PMs print progress to stderr — DO NOT treat stderr as fatal; just stream it).
      8. On `child.on('exit', (code) => ...)`: clean up (`IN_FLIGHT.delete(dep)`), push `BootstrapInstallDonePayload { dep, ok: code === 0, exitCode: code ?? -1 }`, log final line.
      9. Return a Promise that resolves with the exit result.

    - `cancelInstall(dep: DepName): { ok: boolean }` — looks up `IN_FLIGHT.get(dep)`, sends `child.kill('SIGTERM')`, fallback `SIGKILL` after 4s if still alive (mirror `child-processes.ts terminateRegisteredChildren` pattern). Return `{ ok: true }` if a child was killed, `{ ok: false }` if no in-flight install for that dep.

    - `isInstalling(dep: DepName): boolean` — simple `IN_FLIGHT.has(dep)`.

    - **Module-level state:**
      ```typescript
      const IN_FLIGHT = new Map<DepName, ChildProcess>();
      ```

    - **Validation guard at entry:** every public function must validate `dep` against `Object.keys(INSTALL_HINTS)` (or the closed `DepName` union via TS). Add a runtime check: `if (!(dep in INSTALL_HINTS)) throw new Error('unknown dep: ' + dep)` to neutralize T-03-10 from Plan 03's threat model.

    - **Imports:** `spawn, ChildProcess` from `node:child_process`; `readline` from `node:readline`; `app` from `electron`; `registerChildProcess` from `../child-processes`; `logLine` from `../log-sink`; `pushToRenderer, CHANNELS` and types from `../ipc`; `INSTALL_HINTS, REQUIRED_INSTALL_ORDER` from `./install-hints`; `detectPackageManager` from `./detect-pm`; `loadConfigV2` from `../config`.

    **2. `src/main/bootstrap/probe-status.ts`:**

    Implement `computeBootstrapStatus(config: AppConfigV2 | null, previousStatus?: BootstrapStatusPayload | null): BootstrapStatusPayload`.

    - Iterate `ALL_DEPS_IN_ORDER` from `install-hints.ts`.
    - For each dep, derive `status: 'ok' | 'missing' | 'regressed'`:
      - `ok` if the corresponding paths.* field is non-null (string for path deps, `true` for `playwrightChromium` boolean).
      - `missing` if the field is null AND `previousStatus?.deps.find(d => d.name === dep)?.status !== 'ok'` (never been ok before).
      - `regressed` if the field is null AND it was `ok` in `previousStatus` (was-ok-now-null).
    - `pathOrFlag` = the actual value: `config.paths.uv` (string|null), `config.paths.playwrightChromium` (boolean|null).
    - `required` per `INSTALL_HINTS[dep][any-pm].required` (look up the first defined PM-or-manual entry; all entries for the same dep share the same `required` value).
    - Compute `missingRequired: deps.filter(d => d.required && d.status !== 'ok').map(d => d.name)`.
    - Compute `regressedOptional: deps.filter(d => !d.required && d.status === 'regressed').map(d => d.name)`.
    - `ok = missingRequired.length === 0` (D-53 routing: ok→gallery, !ok→bootstrap).
    - If `config === null` (config file missing), all deps are `missing`, `ok = false`.

    **Note: D-53 says "Recheck cadence = once at app.whenReady() only."** This module's `computeBootstrapStatus` is pure given a config snapshot — it does NOT itself trigger a re-probe. The actual probe happens via Plan 02's `resolveAndPersistPaths`. Plan 06 calls `computeBootstrapStatus(loadConfigV2(userDataDir))` once after probes complete and pushes the result via `bootstrap:status`.

    **`previousStatus` parameter:** for the first launch, `previousStatus` is null; all missing deps are `'missing'`. For a returning launch, Plan 06 passes the in-memory copy of the previous status (or persists it under `userData/last-bootstrap-status.json` — a tiny extra slice not worth its own schema bump). Easiest: Plan 06 keeps `previousStatus` in module-scope memory; on first launch it's null, and the regressed-vs-missing distinction only matters across multiple launches in the same process anyway. Document this in the SUMMARY.
  </action>

  <acceptance_criteria>
    - File `src/main/bootstrap/install.ts` exists; exports `installDep`, `cancelInstall`, `isInstalling`
    - File `src/main/bootstrap/probe-status.ts` exists; exports `computeBootstrapStatus`
    - `rtk grep -c "spawn(.*hint.argv.command" src/main/bootstrap/install.ts` returns ≥ 1
    - `rtk grep -c "shell: false" src/main/bootstrap/install.ts` returns ≥ 1
    - `rtk grep -c "windowsHide: true" src/main/bootstrap/install.ts` returns ≥ 1
    - `rtk grep -c "registerChildProcess(child)" src/main/bootstrap/install.ts` returns ≥ 1
    - `rtk grep -c "readline.createInterface" src/main/bootstrap/install.ts` returns ≥ 2 (stdout + stderr)
    - `rtk grep -c "pushToRenderer(CHANNELS.bootstrapInstallLine" src/main/bootstrap/install.ts` returns ≥ 2 (stdout + stderr each push)
    - `rtk grep -c "pushToRenderer(CHANNELS.bootstrapInstallDone" src/main/bootstrap/install.ts` returns ≥ 1
    - `rtk grep -c "logLine('INFO', '\\[bootstrap:install:" src/main/bootstrap/install.ts` returns ≥ 2
    - `rtk grep -c "IN_FLIGHT" src/main/bootstrap/install.ts` returns ≥ 3 (declaration + set + delete + cancel lookup)
    - `rtk grep -c "child.kill('SIGTERM')" src/main/bootstrap/install.ts` returns ≥ 1
    - `rtk grep -c "if (!(dep in INSTALL_HINTS))\\|throw new Error.*unknown dep" src/main/bootstrap/install.ts` returns ≥ 1 (T-03-10 mitigation)
    - `rtk grep -c "playwrightChromium" src/main/bootstrap/install.ts` returns ≥ 1 (special case)
    - `rtk grep -c "uv run playwright install chromium\\|'playwright',\\s*'install',\\s*'chromium'" src/main/bootstrap/install.ts` returns ≥ 1
    - `rtk grep -c "export function computeBootstrapStatus" src/main/bootstrap/probe-status.ts` returns 1
    - `rtk grep -c "missingRequired" src/main/bootstrap/probe-status.ts` returns ≥ 2
    - `rtk grep -c "regressedOptional" src/main/bootstrap/probe-status.ts` returns ≥ 2
    - `rtk grep -c "ALL_DEPS_IN_ORDER" src/main/bootstrap/probe-status.ts` returns ≥ 1
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build</automated>
  </verify>

  <done>install.ts dispatches per-PM child-process installs with line-buffered IPC streaming, register+cancel support, dep validation; probe-status.ts computes BootstrapStatusPayload from AppConfigV2; lint+build green.</done>
</task>

<task type="auto" tdd="false">
  <name>Task 3: Hand-author six help-text Markdown files + help-loader.ts (D-54, BOOT-08)</name>
  <files>src/main/bootstrap/help/uv.md, src/main/bootstrap/help/pnpm.md, src/main/bootstrap/help/python3.md, src/main/bootstrap/help/node.md, src/main/bootstrap/help/playwright-chromium.md, src/main/bootstrap/help/libreoffice.md, src/main/bootstrap/help-loader.ts</files>

  <read_first>
    - .planning/phases/03-end-to-end-path/03-CONTEXT.md D-54 ("hand-authored Markdown, ~60-100 words each: what it is, why we need it, what breaks if missing")
    - .planning/phases/03-end-to-end-path/03-UI-SPEC.md §"Bootstrap 'what is this?' body" (Inter 14 · 400 · `--ink-soft`, line-height 1.55)
    - scripts/doctor.sh (lines 90-160 — for tone reference; existing install hints describe each dep tersely)
    - .planning/research/STACK.md §6 (uv) — context for what uv does
    - .planning/PROJECT.md — for the `/deck` workflow context
  </read_first>

  <action>
    Create the `src/main/bootstrap/help/` directory and write six Markdown files. **Write each yourself — do NOT copy from the executor's web search.** Tone: friendly, concrete, no filler. Length: 60-100 words. Three short sections per file: **What it is**, **Why we need it**, **What breaks if missing**. No headings (the renderer adds the dep name as the heading). No embedded HTML or scripts (D-54 sanitization).

    **Templates (revise wording during execution; these are starting points the executor can polish):**

    **`uv.md`:**
    ```markdown
    A fast, project-managed Python package manager from Astral. We use it to install and run the deck verifier, the screenshot tool, and any Python helpers that the agent invokes.

    Without uv, the `/deck` workflow can't verify the slides it generates — exports may ship broken. uv also pins our Python toolchain to the project's lockfile so your machine matches every other contributor's environment exactly.
    ```

    **`pnpm.md`:**
    ```markdown
    The package manager for our JavaScript dependencies. pnpm uses a content-addressable store on disk, which makes installs fast and avoids the duplication that `npm install` produces across projects.

    Without pnpm, the app can't install Electron, Vite, or any of the renderer dependencies it needs to run. Our lockfile is `pnpm-lock.yaml` — using `npm install` will drift from the locked versions and break the build.
    ```

    **`python3.md`:**
    ```markdown
    Python 3.10 or newer. The `/deck` workflow uses Python to render slides via Playwright, validate them with the verifier subagent, and generate screenshots for the gallery thumbnails.

    Without Python 3, the agent can't generate or verify decks. macOS and most Linux distros ship a usable Python 3; Windows users typically install it from python.org. uv will install its own copy of Python if needed, but the system one keeps tooling like `playwright` discoverable.
    ```

    **`node.md`:**
    ```markdown
    Node.js 20 LTS or newer. The desktop app, the build pipeline, and the PPTX export script all run on Node. The Electron main process is itself a Node runtime under the hood.

    Without Node, the app can't start, package, or export. Use `node --version` to check; anything below 20 is below our minimum (Vite 8 + Electron 41 require modern Node).
    ```

    **`playwright-chromium.md`:**
    ```markdown
    A bundled Chromium browser used by Playwright to render and verify slides. The deck verifier opens each slide in this Chromium instance and checks layout, fonts, and image loading; the PPTX export pipeline uses it to take screenshots of every slide at presentation resolution.

    Without it, slide verification fails and screenshot-based PPTX export can't run — the agent will surface verification errors and refuse to ship a broken deck.
    ```

    **`libreoffice.md`:**
    ```markdown
    Optional. LibreOffice's headless `soffice` binary converts our PPTX exports to PDF for users who want a portable handout copy alongside the slides.

    Without it, PPTX export still works — the screenshot-mode pipeline produces a fully editable `.pptx` directly. You only lose the optional one-step PDF conversion. Most users on Windows skip this; Mac users on Apple Silicon get the cleanest install via Homebrew Cask.
    ```

    **Then create `src/main/bootstrap/help-loader.ts`:**
    ```typescript
    // src/main/bootstrap/help-loader.ts
    //
    // D-54: read hand-authored Markdown help text per dep; renderer sanitizes + renders.
    // We return the raw Markdown source — sanitization happens in the BootstrapView
    // (Plan 05) using markdown-it/marked with HTML disabled, so a single sanitization
    // boundary lives in one place.

    import { promises as fs } from 'node:fs';
    import path from 'node:path';
    import { app } from 'electron';
    import { logLine } from '../log-sink';
    import type { DepName } from '../ipc';

    // Markdown lookup map — runtime-validates that the dep is one of the known six.
    const HELP_FILES: Record<DepName, string> = {
      uv: 'uv.md',
      pnpm: 'pnpm.md',
      python3: 'python3.md',
      node: 'node.md',
      playwrightChromium: 'playwright-chromium.md',
      libreoffice: 'libreoffice.md',
    };

    /**
     * Resolve the help/ directory. In development (Vite dev) the source path is
     * src/main/bootstrap/help/; in a packaged Electron build the bundler may copy
     * the .md files into resources. Try both, prefer the dev path when present.
     *
     * The Vite main config must include the help/ folder as a `copyPublicDir` /
     * `assetsInclude` target (or be wired via Forge's `extraResource` array).
     * Plan 06 verifies the bundling step end-to-end.
     */
    function helpDir(): string {
      // app.getAppPath() returns the source root in dev, the resources/app dir in production.
      return path.join(app.getAppPath(), 'src', 'main', 'bootstrap', 'help');
    }

    const cache = new Map<DepName, string>();

    export async function getHelpText(dep: DepName): Promise<string> {
      if (!(dep in HELP_FILES)) {
        void logLine('WARN', '[bootstrap:help]', `unknown dep requested: ${String(dep)}`);
        return '';
      }
      const cached = cache.get(dep);
      if (cached !== undefined) return cached;
      const filePath = path.join(helpDir(), HELP_FILES[dep]);
      try {
        const text = await fs.readFile(filePath, 'utf8');
        cache.set(dep, text);
        return text;
      } catch (err) {
        void logLine('ERROR', '[bootstrap:help]', `read failed dep=${dep} path=${filePath}: ${String(err)}`);
        return '';
      }
    }
    ```

    **Bundling note:** the help/*.md files must be present in the packaged app. Forge config may need an `extraResource` entry or Vite main config may need an `assetsInclude` glob. **This bundling step is verified by Plan 06's `pnpm package` task** — flag it in the SUMMARY of this plan. If `pnpm build` works but `pnpm package` doesn't include the .md files, Plan 06 adds the appropriate Forge config.

    **For Phase-3 lint+build verification in this plan, just confirm `pnpm build` succeeds.** End-to-end verification (file actually readable from packaged app) is a Plan 06 responsibility.
  </action>

  <acceptance_criteria>
    - File `src/main/bootstrap/help/uv.md` exists, word count is 50–120 (D-54 ~60-100 with tolerance)
    - File `src/main/bootstrap/help/pnpm.md` exists, word count 50–120
    - File `src/main/bootstrap/help/python3.md` exists, word count 50–120
    - File `src/main/bootstrap/help/node.md` exists, word count 50–120
    - File `src/main/bootstrap/help/playwright-chromium.md` exists, word count 50–120
    - File `src/main/bootstrap/help/libreoffice.md` exists, word count 50–120
    - `rtk grep -c "<script\\|<iframe\\|<style\\|onerror=\\|javascript:" src/main/bootstrap/help/*.md` returns 0 (no embedded HTML/JS)
    - File `src/main/bootstrap/help-loader.ts` exists, exports `getHelpText`
    - `rtk grep -c "fs.readFile" src/main/bootstrap/help-loader.ts` returns ≥ 1
    - `rtk grep -c "HELP_FILES" src/main/bootstrap/help-loader.ts` returns ≥ 2
    - `rtk grep -c "if (!(dep in HELP_FILES))" src/main/bootstrap/help-loader.ts` returns ≥ 1 (T-03-10 mitigation)
    - `rtk grep -c "app.getAppPath" src/main/bootstrap/help-loader.ts` returns ≥ 1
    - All six DepName keys present: `rtk grep -cE "(uv|pnpm|python3|node|playwrightChromium|libreoffice):" src/main/bootstrap/help-loader.ts` returns 6
    - `rtk pnpm lint` exits 0
    - `rtk pnpm build` exits 0
  </acceptance_criteria>

  <verify>
    <automated>rtk pnpm lint && rtk pnpm build && for f in src/main/bootstrap/help/*.md; do words=$(wc -w < "$f"); echo "$f: $words"; if [ "$words" -lt 50 ] || [ "$words" -gt 120 ]; then echo "FAIL word count out of range" && exit 1; fi; done</automated>
  </verify>

  <done>Six help.md files hand-authored, no embedded HTML/JS, 50-120 words each; help-loader.ts reads from app.getAppPath() with caching + dep validation; lint+build green.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| Renderer → main (`bootstrap:install(dep)`) | `dep` arg crosses contextIsolation; main MUST validate against closed set |
| Main → spawned PM child | argv only — no shell expansion; argv values are fixed strings from `INSTALL_HINTS` |
| Main → renderer (`bootstrap:install-line`) | PM stdout/stderr piped through to renderer; renderer must NOT eval |
| Disk → main (help/*.md) | Hand-authored content shipped in app bundle; not user-modifiable in the runtime path |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-03-17 | Tampering | Renderer sends arbitrary `dep` to `bootstrap:install` (e.g., `'../../etc/passwd'`, `'rm -rf /'`) | mitigate | `installDep` runtime guard `if (!(dep in INSTALL_HINTS)) throw` (Task 2 acceptance criterion). The TS `DepName` union prevents accidental misuse; the runtime check neutralizes a hostile renderer. |
| T-03-18 | Elevation of privilege | PM install runs as the launching user — could bypass app-sandbox | accept | Per D-51, no `sudo` is requested; deps targeted (`uv`, `pnpm`, `node` via PM, `playwright chromium` into `.venv`) all install to user-scope directories. PMs may prompt for admin elevation themselves (winget UAC); that's the OS's gate, not ours. |
| T-03-19 | Tampering | PM (`brew`/`winget`) runs an attacker-controlled formula | accept | First-party PMs install signed packages from official sources. Trust transferred to the PM. |
| T-03-20 | Injection | PM stdout containing ANSI/control sequences could mislead the renderer log pane | mitigate | Plan 05 (renderer InstallLogPane) renders lines as plain `<div>{line}</div>` text content — no `dangerouslySetInnerHTML`, no eval. Already locked in by D-51 ("renderer must NOT eval"). |
| T-03-21 | Spoofing | Help-text Markdown contains `<script>` or `<iframe>` | mitigate | (a) Files are hand-authored and version-controlled — Task 3 acceptance criterion grep enforces no embedded HTML. (b) Plan 05 sanitizes via markdown-it/marked with HTML disabled (single sanitization boundary). |
| T-03-22 | Tampering | Help-text path traversal — `getHelpText('../../secret')` | mitigate | `HELP_FILES` is a closed map; `dep in HELP_FILES` runtime guard rejects anything not in the six known keys. `path.join` against `helpDir()` cannot escape because the filename is from the closed set, not from the input. |
| T-03-23 | Resource exhaustion | Hung install child blocks the user indefinitely | mitigate | `cancelInstall(dep)` SIGTERMs the child; renderer exposes Cancel button per UI-SPEC §"Cancel-install confirmation". `terminateRegisteredChildren` (Phase 1) cleans up on app quit. |
| T-03-24 | Repudiation | Install failures lost between sessions | mitigate | Every line + completion event double-writes via `logLine` to the rotating file log (Phase 2 D-48); `[bootstrap:install:<dep>]` tag makes failures traceable. |

</threat_model>

<verification>
- `rtk pnpm lint` exits 0
- `rtk pnpm build` exits 0
- 11 new files exist under `src/main/bootstrap/`
- All public exports compile
- No `shell: true` anywhere in `src/main/bootstrap/`
- All six help.md files within 50-120 word bounds, no embedded HTML
</verification>

<success_criteria>
- detect-pm.ts probes brew/winget/scoop with 2s timeout; returns first PM that succeeds or null
- install-hints.ts is the typed source of truth for per-dep, per-PM install argv + manual fallbacks + URLs + required flags; BOOT-03 install order exported
- install.ts spawns argv-only with shell:false, registers child, line-buffers stdout+stderr through readline, pushes bootstrap:install-line + bootstrap:install-done, supports cancel, validates dep against closed union
- probe-status.ts computes BootstrapStatusPayload from AppConfigV2 honoring missing-vs-regressed semantics
- help-loader.ts reads bundled .md files with cache + dep validation
- Six help.md files hand-authored, sanitized-input-safe (no HTML/JS)
- All shell:true forbidden; every spawn registers with registerChildProcess
</success_criteria>

<output>
After completion, create `.planning/phases/03-end-to-end-path/03-04-bootstrap-installer-SUMMARY.md` summarizing: 11 files added, install argv per dep, PM detection logic, runtime dep-validation guard at every entrypoint, help-text bundling note for Plan 06 (Forge extraResource or Vite assetsInclude — flag if `pnpm package` doesn't pick up the .md files).
</output>
