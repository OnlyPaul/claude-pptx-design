# Coding Conventions

**Analysis Date:** 2026-04-26

This is a small, multi-language slide-deck workflow repo with no automated lint or format tooling configured. Conventions below are derived from the existing files in `assets/`, `scripts/`, and `design/` and MUST be followed when adding new code so the repo stays internally consistent.

## Languages and File Types

Use the right language per surface — do not mix:

- **JavaScript (ESM)** — runtime scripts and the `<deck-stage>` Web Component. Files: `assets/deck-stage.js`, `scripts/export_pptx.mjs`.
- **JSX (in-browser Babel)** — design prototype only. Files: `design/app.jsx`, `design/tweaks-panel.jsx`, `design/components/*.jsx`. Loaded via `@babel/standalone` in `design/app.html`. No build step.
- **Python 3** — verifier and any other CLI tools. Files: `scripts/verify.py`.
- **Bash** — environment checks. Files: `scripts/doctor.sh`.
- **HTML** — deck scaffold and host UIs. Files: `assets/template.html`, `assets/viewer.html`, `design/app.html`, `output/<slug>/presentation.html`.

`package.json` declares `"type": "module"` — write all new Node scripts as ES modules and use the `.mjs` extension when the file lives outside `assets/` (mirrors `scripts/export_pptx.mjs`).

## Naming Patterns

**Files:**
- Use `lowercase-kebab-case` for HTML, JS, Python, and Bash entry points: `deck-stage.js`, `export_pptx.mjs`, `tweaks-panel.jsx`, `doctor.sh`, `style-presets.md`.
- Python scripts MAY use `snake_case` (e.g. `verify.py`, `export_pptx.mjs` — note the underscore). Pick the form that matches the existing sibling files.
- Slide-deck output directories use `lowercase-kebab-case` slugs derived from the topic: `output/repo-intro/presentation.html`. The `/deck` command in `.claude/commands/deck.md` enforces this.
- The deck HTML file MUST be named exactly `presentation.html`.

**Directories:**
- `lowercase` single words at the top level: `assets/`, `scripts/`, `design/`, `output/`, `docs/`.
- Skill, agent, and command directories live under `.claude/` with the names dictated by Claude Code.

**Functions and Variables (JS/JSX):**
- `camelCase` for functions and variables: `_collectSlides`, `designWidth`, `flashOverlay`.
- Underscore-prefix (`_name`) for private instance methods and fields on classes — see `DeckStage` in `assets/deck-stage.js` (`_render`, `_onKey`, `_index`, `_slides`).
- `SCREAMING_SNAKE_CASE` for module-level constants: `DESIGN_W_DEFAULT`, `STORAGE_PREFIX`, `OVERLAY_HIDE_MS`, `SLIDE_W_PX`.
- React components are `PascalCase` (`App`, `Composer`, `Titlebar`).

**Functions and Variables (Python):**
- `snake_case` for functions and locals: `verify`, `deck_path`, `console_messages`, `page_errors`.
- `SCREAMING_SNAKE_CASE` for constants: `PROBE_JS`.

**Bash:**
- `snake_case` for functions: `check`, `check_python_module`, `check_node_module`. Locals declared with `local`.

**HTML / CSS hooks:**
- Custom element name: `deck-stage` (kebab-case, single hyphen — required by Web Components spec).
- Data attributes use kebab-case and the `data-deck-*` or `data-om-*` prefix for component-owned state: `data-deck-active`, `data-deck-slide`, `data-screen-label`, `data-om-validate`. New deck-related attributes MUST use the `data-deck-` prefix to avoid colliding with author CSS.
- CSS custom properties on the deck use `--deck-*` (e.g. `--deck-design-w`); deck content properties use semantic names from `assets/template.html` (`--ink`, `--paper`, `--accent`, `--rule`, `--muted`).

## Code Style

**Formatting:**
- No formatter is configured (no `.prettierrc`, no Black config). Match the surrounding file by hand.
- JS/JSX: 2-space indent, single quotes, trailing semicolons, trailing commas in multi-line literals. Example from `assets/deck-stage.js`:
  ```js
  static get observedAttributes() { return ['width', 'height', 'noscale']; }
  ```
- Python: 4-space indent, double quotes, type hints only where they add clarity (sparse — see `verify.py` using `Path`).
- Bash: 2-space indent inside functions, `set -u` at the top of new scripts (matches `doctor.sh`).
- HTML: 2-space indent, lowercase tags, double-quoted attributes.

**Linting:**
- Not detected. Do not introduce ESLint/Pylint without first updating `package.json` scripts and `scripts/doctor.sh`.

**Line length:**
- Soft target ~100 columns. Existing files (`scripts/verify.py`, `assets/deck-stage.js`) wrap comments around column 80; do not exceed ~120 in code.

## Import Organization

**JavaScript (ESM):**
1. Third-party packages first (`playwright`, `pptxgenjs`).
2. Node built-ins next, using the `node:` prefix — required, see `scripts/export_pptx.mjs`:
   ```js
   import { chromium } from 'playwright';
   import pptxgen from 'pptxgenjs';
   import { readFileSync, mkdirSync, existsSync } from 'node:fs';
   import { resolve, dirname, basename, extname, join } from 'node:path';
   import { pathToFileURL } from 'node:url';
   ```
3. Local imports last (none in current code).

**Python:**
1. Standard library first (`sys`, `json`, `asyncio`, `pathlib`).
2. Third-party second, wrapped in a `try/except ImportError` that prints an actionable install hint, as in `scripts/verify.py`:
   ```python
   try:
       from playwright.async_api import async_playwright
   except ImportError:
       print("ERROR: playwright not installed. Run: scripts/doctor.sh", file=sys.stderr)
       sys.exit(2)
   ```
3. Local imports last (none currently).

**JSX (browser):**
- Do not use ES `import` — components are loaded as `<script type="text/babel" src="...jsx">` from `design/app.html` and reference each other via globals (`window.useTweaks`, `App`, `Composer`, `Workspace`). Stick to that pattern; do not introduce a bundler.

**Path Aliases:**
- Not used. Use relative paths from the file's location, or absolute paths via `path.resolve()` / `Path.resolve()`.

## Error Handling

**JavaScript:**
- Top-level `main()` MUST be wrapped with `.catch(err => { console.error(err); process.exit(1); })`, as in `scripts/export_pptx.mjs`.
- Validate CLI args explicitly and exit `2` for usage errors, `1` for runtime failures, `0` for success — match `verify.py` and `export_pptx.mjs`.
- Optional / best-effort operations (parsing speaker notes, localStorage I/O, postMessage) MUST be wrapped in `try/catch` and either log a `[warn]` line or silently swallow with a `/* ignore */` comment — see `assets/deck-stage.js` `_restoreIndex`, `_persistIndex`, and the speaker-notes parse in `scripts/export_pptx.mjs`.

**Python:**
- Print errors to `sys.stderr` with an `ERROR:` prefix, then `sys.exit(2)` for setup/usage problems and `sys.exit(1)` for verification failures. Reserve `sys.exit(0)` for PASS.
- Catch import errors specifically to surface install instructions — never let an `ImportError` traceback escape (see `verify.py`).

**Bash:**
- Use `set -u` (not `set -e`) — `doctor.sh` deliberately keeps running so it can report ALL missing deps in one pass. Do not switch to `set -e` without changing that pattern.
- Report missing tools with a coloured `✗ label  missing  — install hint` line and increment a `miss` counter; exit non-zero only at the end.

## Logging

**Framework:** `console` (JS) and `print` (Python). Do not add a logging library.

**Patterns:**
- Tag user-facing progress in scripts with bracketed step counters: `[1/3] Launching headless Chromium…`, `[2/3] Capturing 8 slide(s)…`, `[3/3] Building output.pptx…` (see `scripts/export_pptx.mjs`).
- Prefix non-fatal warnings with `[warn]`: `console.warn('[warn] speaker-notes not parseable: ...')`.
- For component-internal warnings in `deck-stage.js`, prefix with the component name: `console.warn('[deck-stage] Failed to parse #speaker-notes JSON:', e)`.
- Python summary output goes to stdout in human-readable form; the machine-readable JSON goes to `<deck-dir>/screenshots/_report.json`.

## Comments

**When to Comment:**
- Every script MUST start with a docstring/header comment that includes: a one-line summary, what the script does, and an exact `Usage:` example. See `scripts/verify.py`, `scripts/export_pptx.mjs`, `scripts/doctor.sh`.
- Every JSX component file MUST start with a `//` block explaining its responsibility and any host-protocol contracts it owns (see `design/tweaks-panel.jsx`).
- Inline comments should explain WHY (constraints, trade-offs, browser quirks) — see `_syncPrintPageRule` in `assets/deck-stage.js` explaining why `@page` cannot live in shadow DOM.

**JSDoc:**
- Use light JSDoc for public class members and exported helpers. Single-sentence `/** … */` blocks are the norm — see `DeckStage`'s `goTo`, `next`, `prev`, `reset`.
- Do not add `@param` / `@returns` boilerplate unless the type is non-obvious.

**Python docstrings:**
- Module-level `"""…"""` docstring is REQUIRED on every script. Function docstrings are optional for short helpers; required for anything async or with non-obvious side effects.

## Function Design

**Size:** Aim to keep functions under ~60 lines. `verify` in `scripts/verify.py` is the upper bound — anything larger should be split.

**Parameters:**
- JS: prefer a single options object with destructuring + defaults for anything past two args — see `_applyIndex({ showOverlay = true, broadcast = true, reason = 'init' } = {})`.
- Python: positional args for required values, keyword args for optional; type-hint `Path` and other domain types.

**Return Values:**
- Scripts return via `process.exit` / `sys.exit` — do not throw out of `main`.
- Library-style helpers return plain data (objects, dicts, arrays). The Playwright DOM probe in `verify.py` returns a single dict; mirror that shape if you add probes.

## Module Design

**Exports:**
- `assets/deck-stage.js` is wrapped in an IIFE and registers itself with `customElements.define('deck-stage', DeckStage)` — there is no module export. New browser-loaded scripts in `assets/` MUST follow the same self-registering IIFE pattern so they can be loaded with a plain `<script src>` tag.
- `scripts/*.mjs` are entry points only — no exports. Run a single `main()` and exit.
- JSX components in `design/components/*.jsx` expose themselves as bare top-level `const Name = …` declarations so other JSX files can reference them as globals.

**Barrel Files:** Not used. Do not add `index.js` re-exports.

## HTML / Deck Authoring Conventions

These are enforced by the `<deck-stage>` component and the `/deck` command:

- The deck canvas is fixed at **1920×1080**. All slide CSS sizes (font, padding, max-width) are written in absolute pixels relative to that canvas — `<deck-stage>` scales the whole canvas with `transform: scale()`.
- One `<section>` per slide as a direct child of `<deck-stage>`. No wrapper divs.
- Body text MUST be ≥ 24px (the verifier flags anything smaller in `scripts/verify.py` `tooSmall` probe).
- Speaker notes, when present, MUST be a `<script type="application/json" id="speaker-notes">` array in `<head>` with one entry per slide; the array length MUST equal the slide count.
- Pick a font pairing from `assets/style-presets.md`. Do NOT default to Inter, Roboto, Arial, or system-ui — the slide-verifier agent flags these as AI-slop.
- Each new deck MUST copy `assets/deck-stage.js` into its own folder (`output/<slug>/deck-stage.js`) so the deck is self-contained.

## Permission Allowlist

`.claude/settings.json` defines the Bash allowlist for this project. When adding a new shell command to a script or skill, check that allowlist first — do not assume new tools are pre-approved.

---

*Convention analysis: 2026-04-26*
