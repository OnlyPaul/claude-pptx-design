# Phase 1: Foundation - Context

**Gathered:** 2026-04-26
**Status:** Ready for planning

<domain>
## Phase Boundary

Make the repo `uv`-managed (replacing the existing `pip3` model) and have a packaged-but-empty Electron app booting with the chosen toolchain. Concretely: add `pyproject.toml` + `uv.lock`, rewrite `scripts/doctor.sh` from `pip3` checks to `uv`/`.venv` checks, switch existing Python invocations to `uv run`, and stand up an Electron 41 + Forge 7 + Vite 8 + React 19 + TS 6 + Tailwind v4 scaffold that produces an empty branded window and packages on macOS (signed `.dmg`/`.zip`) and Windows (unsigned-but-installable Squirrel `.exe` + `.zip`).

The scaffold is intentionally empty — no chat, no viewer, no gallery, no ACP transport, no localhost server. Those land in Phases 2–4.

</domain>

<decisions>
## Implementation Decisions

### Repo layout & coexistence
- **D-01:** Root-level project — single `package.json`, single `node_modules`, single lockfile (`pnpm-lock.yaml`). No `app/` subfolder; no pnpm workspaces. The Forge `vite-typescript` template is used as the starting skeleton with toolchain swaps (pnpm + biome) layered on top; existing `scripts/`, `assets/`, `design/`, `docs/`, `output/` stay where they are.
- **D-02:** Source layout inside the root: `src/main/`, `src/preload/`, `src/renderer/` as three sibling folders. Each has its own tsconfig (`tsconfig.main.json` Node-flavored, `tsconfig.preload.json`, `tsconfig.renderer.json` DOM-flavored). Forge's Vite plugin wires three Vite configs against these.
- **D-03:** The repo-root `"type": "module"` setting in `package.json` is preserved. The `.claude/package.json` `"type": "commonjs"` override is preserved verbatim — it's load-bearing for the `.claude/hooks/*.js` scripts (codebase STACK.md §Runtime).

### Phase 1 dependency boundary
- **D-04:** Install ONLY the deps the SHELL-01 scaffold strictly needs:
  - Runtime: `electron`, `react`, `react-dom`, `tailwindcss`
  - Build/dev: `@electron-forge/cli`, `@electron-forge/plugin-vite`, `@electron-forge/maker-dmg`, `@electron-forge/maker-zip`, `@electron-forge/maker-squirrel`, `@electron/notarize`, `@electron/osx-sign`, `vite`, `@tailwindcss/vite`, `typescript`, `@types/react`, `@types/react-dom`, `electron-devtools-installer`, `@biomejs/biome`
  - The existing root deps (`pptxgenjs`, `playwright`) are kept — they're consumed by `scripts/export_pptx.mjs` and stay in scope.
- **D-05:** Phase 2 transport deps (`@agentclientprotocol/claude-agent-acp`, `chokidar`, `ws`, `@types/ws`, `express`, `@types/express`, `zustand`, `zutron`) are NOT installed in Phase 1. Phase 2 owns adding them.
- **D-06:** `update-electron-app` is NOT installed in Phase 1 (auto-update is deferred — see Deferred Ideas).

### Renderer scaffold depth
- **D-07:** `npm run start` opens an **empty branded window**: frameless, dark background matching the `design/app.html` aurora palette (CSS variable `--color-accent: #6e8aff` declared at `:root` even if not yet used), app name ("claude-pptx-design") centered as a single line of text. No chat, no viewer, no gallery, no titlebar controls beyond the Electron defaults. The window is sized to a desktop-comfortable default (e.g. 1280×800).
- **D-08:** Tailwind v4 is wired via `@tailwindcss/vite`. A single `src/renderer/theme.css` declares the design tokens (`--color-accent`, glass-related CSS variables) at `:root`/`@theme` so the Tailwind v4 CSS-first approach is verified end-to-end. No `tailwind.config.js`.
- **D-09:** No migration of `design/app.html` or `design/components/*.jsx` happens in Phase 1. SHELL-02 (Phase 3) owns the visual chrome work. Phase 1 only proves the visual stack (Tailwind v4 CSS variables + glass primitives) compiles and renders inside production Electron.
- **D-10:** Renderer security defaults: `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true` (where compatible). No `ipcRenderer` exposed via `contextBridge` yet — only a typed empty `electronAPI` placeholder so Phase 2 has a known mounting point. (PITFALLS.md §4 baseline.)

### uv migration scope
- **D-11:** Full migration in Phase 1. Concretely:
  - Add `pyproject.toml` at repo root with `[project] requires-python = ">=3.10"`, `dependencies = ["playwright>=1.45.0", "markitdown>=0.1.0"]`, and `[tool.uv] managed = true`.
  - Add `uv.lock` (committed; never edited manually).
  - Rewrite `scripts/doctor.sh` to probe `uv --version`, `.venv/` presence, and `uv sync --locked` exit status — replacing the existing `pip3` probes.
  - Switch the `npm run verify` script in `package.json` from `python3 scripts/verify.py` to `uv run python scripts/verify.py`. This automatically migrates the `slide-verifier` subagent's invocation path because it goes through `npm run verify`.
  - Update `.gitignore` to exclude `.venv/`.
- **D-12:** The vendored `.claude/skills/pptx/` skill's `markitdown` invocations are NOT modified in Phase 1. The skill is a vendored Anthropic skill with its own LICENSE; modifying it has a cost. Markitdown is also flagged as optional in `scripts/doctor.sh`. Migration deferred (see Deferred Ideas).
- **D-13:** `uv sync --locked` is the canonical invariant. Doctor must verify it succeeds; downstream Python invocations assume it has run.

### Packaging
- **D-14:** **macOS arm64-only** in Phase 1 — no `@electron/universal` wrapping yet. Bundle is signed + notarized via Forge's `osxSign` (calls `@electron/osx-sign`) and `osxNotarize` (calls `@electron/notarize`, `tool: 'notarytool'`). Credentials read from env vars: `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`. If env vars are absent on a dev machine, `npm run package` produces an unsigned bundle locally with a clear warning — not a hard failure (so unsigned local iteration works).
- **D-15:** Universal macOS binary (x64 + arm64) is deferred to a later phase. Trade noted: Intel Mac users cannot run Phase-1 packaged builds.
- **D-16:** **Windows**: Squirrel.Windows `.exe` installer + `.zip` portable, both unsigned. Forge maker `@electron-forge/maker-squirrel`. This matches success criterion #3 wording verbatim.
- **D-17:** No CI workflow (no `.github/workflows/build.yml`) in Phase 1. `npm run package` works locally on the developer machine. CI is deferred (see Deferred Ideas).
- **D-18:** Required entitlements for the macOS bundle (per STACK.md §8): `com.apple.security.cs.allow-unsigned-executable-memory`, `com.apple.security.cs.disable-library-validation`. These will be needed once child processes spawn in Phase 2 — but the entitlements file is defined in Phase 1 so the signing pipeline is complete.

### Bootstrap path persistence (BOOT-07)
- **D-19:** Persisted config file: `app.getPath('userData')/config.json`. Schema:
  ```json
  {
    "version": 1,
    "paths": {
      "uv": "/absolute/path/to/uv",
      "node": "/absolute/path/to/node",
      "npm": "/absolute/path/to/npm",
      "python3": "/absolute/path/to/python3",
      "claude": "/absolute/path/to/claude or null"
    },
    "resolvedAt": "2026-04-26T12:34:56Z"
  }
  ```
  Future-Phase-3 BOOT-* fields (e.g. `playwrightChromium: boolean`, `libreoffice: string|null`) are added by Phase 3 by bumping `version` and migrating.
- **D-20:** Resolution **runs on every Electron `app.whenReady()`**, before the renderer window opens. Probes follow STACK.md §6's known-locations strategy:
  - macOS: `~/.local/bin/uv`, `/opt/homebrew/bin/uv`, `/usr/local/bin/uv`, then PATH lookup.
  - Windows: `%USERPROFILE%\.local\bin\uv.exe`, `%USERPROFILE%\.cargo\bin\uv.exe`, then PATH lookup.
  - Same pattern for `node`, `npm`, `python3`.
- **D-21:** If a path moved or disappeared since the last launch, `config.json` is rewritten with the new value (or `null` if missing). Phase-3 BOOT-05 (silent recheck on returning launches) reads the same file and decides whether to block or warn.
- **D-22:** A small main-process module — `src/main/paths.ts` — exposes `resolveBin(name)` and `loadConfig()` / `saveConfig()`. The same module is what Phase 2 imports to spawn `uv run python scripts/verify.py` for SC #2.

### TS-side toolchain (added 2026-04-26)
- **D-23:** **Package manager: pnpm** — replaces npm. The repo commits `pnpm-lock.yaml` (not `package-lock.json`). All script invocations move from `npm run X`/`npm install` to `pnpm X`/`pnpm install`. A root `.npmrc` sets `node-linker=hoisted` and `public-hoist-pattern[]=*electron*` (and `*@electron-forge*`, `*vite*`) so Electron and Forge native module resolution works under pnpm's strict store layout (Forge resolves Electron at install time and chokes on pnpm's symlinked default). The existing `package-lock.json` (committed by 01-01) is removed during 01-02 in favor of `pnpm-lock.yaml`.
- **D-24:** **Linter/formatter: biome** — replaces the implicit Prettier/ESLint-shaped slot (none was previously installed). A root `biome.json` configures `formatter` (2-space indent, line width 100, trailing commas), `linter` (recommended preset), and a `files.includes` glob covering `src/**` and `scripts/**.{mjs,ts}`. Three scripts are added: `lint` = `biome lint`, `format` = `biome format --write`, `format:check` = `biome format`. Biome is the only formatter — no Prettier, no ESLint. Biome version pinned to `>=2.0.0`.

### Claude's Discretion
- Exact shape of the renderer's `<html>`/`<body>` element styling, font choice for the centered app name, and the precise dark-background hex (within the design/ aurora palette range).
- Whether `tsconfig.base.json` exists and the three subprojects extend from it, vs. each being independent.
- Whether to add a `npm run typecheck` script that runs all three tsconfigs (recommended but not required).
- Whether `electron-devtools-installer` runs only in dev (`process.env.NODE_ENV !== 'production'`) — yes, but the planner can decide the exact gate.
- Vite config details (port number, source-map mode, hot-reload preferences) inside the constraints set above.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope & requirements
- `.planning/ROADMAP.md` §"Phase 1: Foundation — uv migration + Electron scaffold" — phase goal, requirements, success criteria, dependencies
- `.planning/REQUIREMENTS.md` — BOOT-06, BOOT-07, SHELL-01 requirement statements (verify wording is consistent with this CONTEXT.md)
- `.planning/PROJECT.md` §Constraints — locked tech-stack constraints (Electron over Tauri, uv canonical, no bundled runtimes); §"Key Decisions" — Electron rationale

### Stack pinning (versions are LOCKED — do not re-research)
- `.planning/research/STACK.md` §"Recommended Stack" — Electron 41.3.0, Forge 7.x, Vite 8.0.8, React 19, TypeScript 6.0.3, Tailwind v4, uv 0.11.7
- `.planning/research/STACK.md` §1 (Electron Forge) — Forge over electron-builder rationale; macOS signing pipeline (`osxSign` + `osxNotarize` + `notarytool`); entitlements
- `.planning/research/STACK.md` §2 (Renderer Toolchain) — `@electron-forge/plugin-vite` over `electron-vite`; Tailwind v4 CSS-variable pattern compatible with `design/` prototype
- `.planning/research/STACK.md` §6 (uv) — `pyproject.toml` shape; `resolveUvBin` cross-platform pattern (informs D-20/D-22)
- `.planning/research/STACK.md` §8 (Packaging) — macOS notarization config; entitlements XML; Windows Squirrel maker
- `.planning/research/STACK.md` §"Installation" — exact `npx create-electron-app@latest --template vite-typescript` invocation and post-scaffold `npm install` order

### Pitfalls relevant to Phase 1
- `.planning/research/PITFALLS.md` §1 (Zombie subprocesses) — Phase 1 doesn't spawn long-lived children, but the **child-process registry** scaffolding lives in `src/main/` from this phase so Phase 2 can adopt it without retrofit
- `.planning/research/PITFALLS.md` §"Phase to address: Foundational" entries — items flagged as foundational that this phase should not foreclose

### Existing codebase contracts (DO NOT BREAK)
- `.planning/codebase/STACK.md` §Runtime — `"type": "module"` at repo root is load-bearing; `.claude/package.json` `"type": "commonjs"` override is intentional and must be preserved
- `.planning/codebase/STRUCTURE.md` — existing directory layout (scripts/, assets/, design/, docs/, output/) that the scaffold must coexist with
- `.planning/codebase/ARCHITECTURE.md` §"Architectural Constraints" — `<deck-stage>` API and `#speaker-notes` JSON contract are load-bearing; Phase 1 doesn't touch them but must not break the existing `npm run verify` / `npm run export` flows
- `.planning/codebase/CONVENTIONS.md` — repo conventions to follow

### Files this phase rewrites or adds
- `package.json` — gets new deps (D-04), new scripts, `"type": "module"` preserved
- `scripts/doctor.sh` — rewritten from `pip3` probes to `uv`/`.venv` probes (D-11)
- `pyproject.toml` (new) — D-11 schema
- `uv.lock` (new) — committed
- `.gitignore` — add `.venv/`, plus Forge build outputs (`out/`, `.vite/`, etc.)
- `forge.config.ts` (new) — Phase-1 packaging config (D-14, D-16, D-18)
- `src/main/`, `src/preload/`, `src/renderer/` (new) — D-02
- Three tsconfigs (new) — D-02
- `src/main/paths.ts` (new) — D-22

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable assets
- **Forge `vite-typescript` template** — `npx create-electron-app@latest --template vite-typescript` is the canonical starting skeleton. Don't hand-roll; let the template scaffold then layer React + Tailwind v4 + the three-tsconfig split on top.
- **`scripts/doctor.sh`** — existing structure (per-dep probe + ANSI-colored hints) is the right shape; only the probe commands change. Keep the colored output, keep the install-hint pattern, swap `pip3 list` for `uv --version` + `uv sync --locked` exit-code check.
- **`scripts/verify.py`** — the verifier's actual logic does not change in Phase 1; only how it's invoked (`uv run python scripts/verify.py` instead of `python3 scripts/verify.py`) via the `npm run verify` script.
- **`scripts/export_pptx.mjs`** — Node-side, ESM, uses `playwright` + `pptxgenjs`. Untouched in Phase 1; both deps stay in `package.json`.
- **`design/app.html` + `design/components/*.jsx`** — inert React-flavored JSX with CSS variables (`--color-accent: #6e8aff`, glass primitives). Phase 1 declares these CSS variables in `src/renderer/theme.css` so the production Vite build proves Tailwind v4's CSS-first approach works against the same tokens. Actual layout migration is Phase 3.
- **`assets/viewer.html`** — load-bearing presenter contract; not touched in Phase 1, but planner must be aware it exists and its iframe-host shape is what Phase 3 wires to.

### Established patterns
- **ESM at root, CommonJS in `.claude/`** (`.claude/package.json` overrides `"type": "commonjs"`). Phase 1 must preserve this scoping — Tailwind/Vite/Forge configs at root MUST be ESM-compatible.
- **No build step today** (codebase STACK.md §Frameworks). Phase 1 introduces the first build step (Vite for renderer, Forge for packaging). The existing `scripts/export_pptx.mjs` and `scripts/verify.py` continue to run directly via `node`/`uv run` — they are NOT part of the Vite build graph.
- **No tests** (codebase STACK.md §Testing). Phase 1 does not introduce a unit-test framework; verification continues via the runtime QC subagent (`scripts/verify.py`) and the phase verifier per `config.json` `workflow.verifier: true`.
- **GUI app PATH limitation on macOS/Windows** — Electron-spawned children do NOT inherit the user's terminal PATH. D-20/D-22 codify the probe-known-locations workaround from STACK.md §6.

### Integration points
- `package.json` `scripts.verify` — the single point where the existing slide-verifier subagent meets the new `uv run` flow (D-11). Subagent itself doesn't change.
- `package.json` `scripts.export` — keeps invoking `node scripts/export_pptx.mjs`; not touched.
- `forge.config.ts` `osxSign` / `osxNotarize` — env-var gated (D-14) so unsigned local iteration still works.
- `app.getPath('userData')/config.json` — the contract Phase 3 BOOT-* will read (D-19/D-21).
- `src/main/paths.ts` — the module Phase 2 imports to spawn `uv run` and `claude-agent-acp` (D-22 anticipates Phase 2's needs without doing Phase 2's work).

</code_context>

<specifics>
## Specific Ideas

- **Visual direction reference**: `design/app.html` and `design/app.jsx` define the aurora desktop + glass primitives + `#6e8aff` accent palette. Phase 1 only declares the CSS variables; Phase 3 builds the chrome.
- **Forge entrypoint scaffold**: prefer the upstream Forge `vite-typescript` template's defaults wherever this CONTEXT.md doesn't override them. Lower deviation = lower drift from upstream maintenance.
- **`uv` as project-managed**: `[tool.uv] managed = true` in `pyproject.toml` so `uv sync` and `uv run` operate against the committed `uv.lock`, not a global env.

</specifics>

<deferred>
## Deferred Ideas

- **Universal macOS binary (x64 + arm64)** — added in a later phase via `@electron/universal`. Phase-1 builds are arm64-only.
- **CI workflow (`.github/workflows/build.yml`)** — runs `npm run package` on macOS + Windows runners; needs Apple ID / app-specific password / team ID secrets management. Likely Phase 3 or 4 once the visible product surface stabilizes.
- **Auto-update via `update-electron-app`** — wired to `update.electronjs.org` proxying GitHub Releases. Deferred — no published artifacts yet.
- **Vendored `.claude/skills/pptx/` markitdown migration to `uv run`** — touches a vendored Anthropic skill with its own LICENSE. Out of scope for Phase 1; revisit when the skill is next updated upstream.
- **Windows code signing** — out of scope for v1 per success criterion #3 ("unsigned-but-installable Windows artifact"). Revisit when an EV/OV cert is acquired.
- **`tsconfig.base.json` extension pattern** — recommended but planner's discretion (D-Discretion).
- **`npm run typecheck` script** — recommended but planner's discretion (D-Discretion).

</deferred>

---

*Phase: 01-foundation*
*Context gathered: 2026-04-26*
