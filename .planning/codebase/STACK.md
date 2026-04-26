# Technology Stack

**Analysis Date:** 2026-04-26

## Languages

**Primary:**
- JavaScript (ES2022+, ES Modules) — Node tooling and the browser-side `<deck-stage>` Web Component
  - Node entry: `scripts/export_pptx.mjs` (uses `import`, top-level async, `node:` builtins)
  - Browser entry: `assets/deck-stage.js` (IIFE wrapping a `customElements.define('deck-stage', ...)` registration)
- Python 3 (3.10+ recommended per `scripts/doctor.sh`) — verifier subagent
  - Entry: `scripts/verify.py` (asyncio + Playwright async API)
- HTML5 + CSS — slide deck output format and the desktop-shell mockup
  - Canonical scaffold: `assets/template.html`
  - Presenter view: `assets/viewer.html`
  - Shell mockup: `design/app.html`
- JSX (in-browser Babel-compiled, not a build step) — `design/app.jsx`, `design/components/*.jsx`, `design/tweaks-panel.jsx`
- Bash — environment doctor and GSD shell hooks (`scripts/doctor.sh`, `.claude/hooks/*.sh`)

**Secondary:**
- JSON — speaker notes payload embedded in deck HTML as `<script type="application/json" id="speaker-notes">`, plus all GSD config files (`.claude/settings.json`, `.claude/gsd-file-manifest.json`, `package.json`)
- Markdown — vendored skills (`.claude/skills/*/SKILL.md`), agent definitions (`.claude/agents/*.md`), slash commands (`.claude/commands/deck.md`), and project docs (`docs/`, `README.md`)
- TOML — Codex runtime config at `.codex/config.toml`

## Runtime

**Environment:**
- Node.js 20+ (declared in `scripts/doctor.sh` via `Install Node 20+: brew install node`); `package.json` sets `"type": "module"` so all `.mjs`/`.js` Node code runs as ESM
  - Note: the GSD tooling subdirectory `.claude/package.json` overrides locally with `{"type":"commonjs"}` so the `.claude/hooks/*.js` hook scripts can use CommonJS `require()` — this scoping is intentional and prevents the root ESM mode from breaking hooks
- Python 3.10+ with `asyncio` for `scripts/verify.py`
- Headless Chromium (downloaded by Playwright; both Node-side and Python-side share the same browser binary install via `playwright install chromium`)
- Browser: any modern Chromium/Safari/Firefox to view decks and `assets/viewer.html` (uses native `customElements`, ES modules in `<script>` tags via inline UMD React + Babel-Standalone for the `design/` mockup only)

**Package Manager:**
- npm — root `package.json` and `package-lock.json` (lockfileVersion 3) present
- Lockfile: present (`package-lock.json`)
- pip3 — used to install Python deps (`playwright`, `markitdown`); no `requirements.txt` or `pyproject.toml`, deps documented only in `README.md` and `scripts/doctor.sh`

## Frameworks

**Core:**
- Playwright `^1.45.0` (Node) — headless Chromium driver used by `scripts/export_pptx.mjs` to screenshot each slide
- Playwright (Python, version unpinned) — async API used by `scripts/verify.py` for QC verification
- PptxGenJS `^3.12.0` — assembles `.pptx` files from PNG screenshots in `scripts/export_pptx.mjs`; also the authoritative tool referenced by the vendored `.claude/skills/pptx/` skill for editable PPTX export
- Web Components (native, no framework) — the `<deck-stage>` element in `assets/deck-stage.js` provides slide navigation, scaling, and speaker-notes plumbing for every generated deck
- React 18.3.1 + ReactDOM 18.3.1 + Babel-Standalone 7.29.0 (CDN-loaded via `unpkg.com` in `design/app.html`) — only used by the `design/` desktop-shell mockup, not by generated decks

**Testing:**
- Not detected — no `jest.config.*`, `vitest.config.*`, `pytest.ini`, or test files in repo. Verification is performed via the runtime QC subagent (`scripts/verify.py`) rather than a unit-test framework.

**Build/Dev:**
- No bundler, transpiler, or task runner. All Node code runs directly via `node`; all browser code is plain ES (with in-browser Babel only for the `design/` mockup JSX). Scripts are wired through npm:
  - `npm run doctor` → `scripts/doctor.sh`
  - `npm run verify` → `python3 scripts/verify.py`
  - `npm run export` → `node scripts/export_pptx.mjs`

## Key Dependencies

**Critical:**
- `pptxgenjs ^3.12.0` (`package.json`) — the only path from rendered HTML deck to `.pptx`. Used directly in `scripts/export_pptx.mjs` (screenshots mode); referenced by the vendored `.claude/skills/pptx/` skill for editable mode.
- `playwright ^1.45.0` (`package.json`) — headless Chromium for both PPTX screenshot capture and (via the Python sibling install) verifier QC. The single `playwright install chromium` browser binary is shared by both surfaces.

**Infrastructure:**
- `pptxgenjs` transitive: `image-size`, `jszip`, `https`, `core-util-is` (per `package-lock.json`)
- `@types/node 18.19.130` (transitive via Playwright) — present in `node_modules/` but no TypeScript sources exist in this repo
- `markitdown` (Python, optional) — used by the vendored `pptx` skill for reading existing `.pptx` files; flagged by `scripts/doctor.sh`
- `soffice` (LibreOffice, optional system binary) — `pptx → pdf` conversion for the vendored `pptx` skill; flagged by `scripts/doctor.sh`

## Configuration

**Environment:**
- `.gitignore` excludes `.env`, `.env.local`, `.env.*.local` (existence noted; contents never read)
- No runtime env vars are required by `scripts/export_pptx.mjs`, `scripts/verify.py`, or `scripts/doctor.sh` — every input is a CLI argument or a relative file path
- Claude Code permissions and hooks are declared in `.claude/settings.json` (allowlist for `Read`/`Write`/`Edit`/`Glob`/`Grep` plus narrow `Bash(...)` patterns); local override `.claude/settings.local.json` is gitignored
- Codex runtime configured via `.codex/config.toml`

**Build:**
- No build config — direct execution. Project has no `tsconfig.json`, `.nvmrc`, `.python-version`, `eslint.config.*`, or `.prettierrc`.
- The package manifest at `package.json` (16 lines) is the only build-relevant config: scripts, deps, `"type": "module"`.

## Platform Requirements

**Development:**
- macOS or Linux shell (the doctor uses `\033[0;32m` ANSI color escapes and `bash`); README install hints assume `brew` on Mac
- Node 20+, Python 3.10+, npm, pip3
- Local Chromium download via `playwright install chromium` (both Node and Python sides reuse it)
- Optional: LibreOffice (`brew install --cask libreoffice`) for PPTX→PDF, `markitdown` Python package for reading existing `.pptx`

**Production:**
- Local-only workflow; there is no deploy target. `README.md` states explicitly: "This repo is for **local** use." Decks are generated into `output/<slug>/` (gitignored) and presented from the user's machine via `open` or the `assets/viewer.html` presenter.

## Tooling / Configuration (GSD harness)

The `.claude/` and `.codex/` directories carry the Get-Shit-Done agent harness, hooks, and vendored skills that drive the Claude Code workflow but are not part of the application stack:
- `.claude/agents/*.md` — 33 GSD subagent role definitions plus the project-specific `slide-verifier.md`
- `.claude/commands/deck.md` — the `/deck` slash command entry point
- `.claude/skills/{pptx,frontend-design,skill-creator}/` — vendored Anthropic skills (each with its own `LICENSE.txt`)
- `.claude/hooks/*.{js,sh}` — SessionStart / PreToolUse / PostToolUse hook scripts (CommonJS, scoped by `.claude/package.json`)
- `.claude/settings.json` — permission allowlist + hook wiring
- `.claude/gsd-file-manifest.json`, `.codex/gsd-file-manifest.json` — GSD update manifests
- `.codex/config.toml` — Codex runtime config mirror

These files matter when changing how the agent behaves, not when changing slide-deck or export logic.

---

*Stack analysis: 2026-04-26*
