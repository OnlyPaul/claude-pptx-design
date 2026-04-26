<!-- refreshed: 2026-04-26 -->
# Architecture

**Analysis Date:** 2026-04-26

## System Overview

```text
┌─────────────────────────────────────────────────────────────────────┐
│                  Author / Operator Surface                          │
├──────────────────┬──────────────────────┬───────────────────────────┤
│  Claude Code     │  Author / Browser    │   Human (terminal)        │
│  /deck command   │  (presenter view)    │   doctor + manual exports │
│  `.claude/       │  `assets/            │   `scripts/doctor.sh`     │
│   commands/      │   viewer.html`       │   `package.json` scripts  │
│   deck.md`       │                      │                           │
└────────┬─────────┴──────────┬───────────┴──────────┬────────────────┘
         │                    │                       │
         ▼                    ▼                       ▼
┌─────────────────────────────────────────────────────────────────────┐
│              Deck runtime (single-file HTML deck)                   │
│  `output/<slug>/presentation.html`                                  │
│   ├─ <deck-stage> Web Component (`assets/deck-stage.js`, copied in) │
│   ├─ <section> slides (light-DOM children of <deck-stage>)          │
│   └─ optional <script id="speaker-notes" type="application/json">   │
└──────────────┬──────────────────────────────────┬───────────────────┘
               │                                  │
               ▼                                  ▼
┌──────────────────────────────┐   ┌──────────────────────────────────┐
│ Verifier (Python + Playwright│   │ PPTX exporter (Node + Playwright │
│ Chromium @ 1920×1080)        │   │ + pptxgenjs)                     │
│ `scripts/verify.py`          │   │ `scripts/export_pptx.mjs`        │
│  invoked by                  │   │  invoked manually or by `/deck`  │
│  `slide-verifier` subagent   │   │  pptx skill for editable mode    │
│  `.claude/agents/            │   │  `.claude/skills/pptx/SKILL.md`  │
│   slide-verifier.md`         │   │                                  │
└──────────────┬───────────────┘   └────────────────┬─────────────────┘
               │                                    │
               ▼                                    ▼
┌─────────────────────────────────────────────────────────────────────┐
│  Build artifacts on local filesystem                                │
│   `output/<slug>/screenshots/slide-NN.png`                          │
│   `output/<slug>/screenshots/_report.json`                          │
│   `output/<slug>/<slug>.pptx`                                       │
└─────────────────────────────────────────────────────────────────────┘
```

## Component Responsibilities

| Component | Responsibility | File |
|-----------|----------------|------|
| `/deck` slash command | Opinionated agent prompt that drives the whole authoring workflow (parse flags, ask clarifying Qs, write deck, run verifier, export) | `.claude/commands/deck.md` |
| `slide-verifier` subagent | Runs `verify.py`, reads `_report.json`, spot-checks screenshots for AI-slop tropes, reports PASS/FAIL to parent Claude | `.claude/agents/slide-verifier.md` |
| `<deck-stage>` Web Component | Slide stacking, keyboard/tap nav, auto-scaling 1920×1080 canvas, `@page` print rule, `slidechange` events, `postMessage` slide sync, localStorage persistence | `assets/deck-stage.js` |
| Deck template | Canonical scaffold for new decks: font link, `:root` theme tokens, `<deck-stage>` shell, optional speaker-notes JSON | `assets/template.html` |
| Presenter viewer | Iframes a deck, renders speaker-notes side panel, implements Tweaks bridge over `postMessage`, fullscreen present mode | `assets/viewer.html` |
| Style presets | Curated font pairings + palettes the agent picks from to avoid AI-slop defaults | `assets/style-presets.md` |
| Verifier script | Headless Chromium probe — slide count, overflow, small-text, speaker-notes JSON, console errors; emits per-slide PNG + JSON report | `scripts/verify.py` |
| PPTX exporter (screenshots) | Captures one PNG per slide via Playwright, wraps each as full-bleed image in PPTX, attaches speaker notes to notes pane | `scripts/export_pptx.mjs` |
| Environment doctor | Checks node/npm/python3/playwright/chromium/pptxgenjs/markitdown/soffice + critical repo files; prints install hints | `scripts/doctor.sh` |
| Vendored `pptx` skill | Authoritative path for *editable* PPTX export — rebuilds deck as native PptxGenJS shapes/text | `.claude/skills/pptx/` |
| Vendored `frontend-design` skill | Aesthetic direction guidance the agent consults during authoring | `.claude/skills/frontend-design/` |
| GSD tooling | Project-management workflow (planning, phases, codebase mapping). Orthogonal to deck production. | `.claude/commands/gsd/`, `.claude/agents/gsd-*.md`, `.claude/hooks/gsd-*.{js,sh}`, `.codex/` |

## Pattern Overview

**Overall:** Agent-driven artifact pipeline — Claude (operating inside Claude Code) is the orchestrator; everything else is a small, stateless tool it invokes.

**Key Characteristics:**
- **Single-file HTML deck is the source of truth.** Slides, theme, speaker notes, and embedded `<deck-stage>` runtime all live in one file under `output/<slug>/presentation.html`. There is no build step.
- **Web Component encapsulates all runtime behavior.** Slides are authored as plain `<section>` elements; `<deck-stage>` (`assets/deck-stage.js`) handles stacking, navigation, scaling, print, and event broadcasting. Authors write content, not deck plumbing.
- **Verify-then-ship loop.** `/deck` is forbidden from declaring done until `slide-verifier` returns PASS. The verifier is a separate subagent so its findings don't pollute the orchestrator's context.
- **Two PPTX export modes.** Screenshots mode (`scripts/export_pptx.mjs`) is pixel-perfect but uneditable; editable mode is delegated to the vendored `pptx` skill which rebuilds via PptxGenJS native shapes.
- **No server, no database.** All state is the filesystem (`output/<slug>/`) plus per-deck `localStorage` keys for last-viewed slide.
- **GSD tooling is non-application.** Everything under `.claude/commands/gsd/`, `.claude/agents/gsd-*`, `.claude/hooks/gsd-*`, and the entire `.codex/` tree is project-management workflow. It does not participate in deck rendering, verification, or export.

## Layers

**Author surface (entry layer):**
- Purpose: Receive a brief from the user, drive the authoring loop
- Location: `.claude/commands/deck.md`
- Contains: Slash-command prompt with flags (`--use-speak-notes`, `--no-notes`), workflow steps, font/density rules
- Depends on: `assets/template.html`, `assets/style-presets.md`, `assets/deck-stage.js`, `slide-verifier` subagent
- Used by: User typing `/deck …` inside Claude Code

**Deck runtime (browser layer):**
- Purpose: Render and navigate slides at design size, broadcast events for outer tools
- Location: `assets/deck-stage.js` (copied alongside each `output/<slug>/presentation.html`)
- Contains: A single `<deck-stage>` custom element with shadow DOM, slotted light-DOM `<section>` slides, scaling math, key/tap handlers, `@page` print injector, speaker-notes parser
- Depends on: nothing — vanilla browser APIs only
- Used by: every generated deck, the presenter viewer, the verifier, the PPTX exporter

**Tooling layer (filesystem-side scripts):**
- Purpose: Headless verification and binary export
- Location: `scripts/`
- Contains: `verify.py` (Python+Playwright probe), `export_pptx.mjs` (Node+Playwright+pptxgenjs), `doctor.sh` (env check)
- Depends on: Playwright Chromium, pptxgenjs, the deck's exposed `<deck-stage>` API and `#speaker-notes` JSON contract
- Used by: `slide-verifier` subagent (verify.py), user / `/deck` (export_pptx.mjs), README quickstart (doctor.sh)

**Output layer (artifacts):**
- Purpose: Human-consumable deliverables
- Location: `output/<slug>/`
- Contains: `presentation.html`, `deck-stage.js`, `screenshots/slide-NN.png`, `screenshots/_report.json`, `<slug>.pptx`
- Depends on: nothing
- Used by: presenter (`assets/viewer.html`), end users (PPTX/PDF)

**Working drafts (`design/`):**
- Purpose: Mockup / sketch space for the future desktop-app concept (`docs/PRD.md`). Not loaded by any runtime.
- Location: `design/app.html`, `design/app.jsx`, `design/tweaks-panel.jsx`, `design/components/*.jsx`
- Contains: React-flavored JSX sketches for a chat+viewer UI shell
- Depends on: nothing currently — these are inert design artifacts
- Used by: humans reading them as reference

## Data Flow

### Primary deck-authoring path

1. User types `/deck <brief>` in Claude Code (`.claude/commands/deck.md` is loaded as the system prompt)
2. Claude parses `--use-speak-notes` / `--no-notes` flags, then optionally calls `AskUserQuestion` for missing axes (audience, tone, count)
3. Claude reads `assets/template.html` and `assets/style-presets.md` for scaffold + font/palette choices
4. Claude writes `output/<slug>/presentation.html` and copies `assets/deck-stage.js` next to it
5. Claude opens the deck via `Bash: open <file>` so the user sees it in a real browser
6. Claude spawns the `slide-verifier` subagent with the deck path
7. Subagent (`.claude/agents/slide-verifier.md`) shells out to `python3 scripts/verify.py <deck>`
8. `verify.py` launches Playwright Chromium @ 1920×1080, runs the inline `PROBE_JS` (`scripts/verify.py:27`), screenshots each slide via `stage.goTo(i)`, writes `screenshots/_report.json` (`scripts/verify.py:177`)
9. Subagent reads JSON report + spot-checks 1st/middle/last screenshots for AI-slop, returns PASS/FAIL summary to parent
10. If FAIL, parent Claude edits the deck and re-verifies; if PASS, declares done

### PPTX export (screenshots mode)

1. User (or `/deck`) runs `node scripts/export_pptx.mjs output/<slug>/presentation.html`
2. Script parses `#speaker-notes` JSON straight from the HTML file (regex, no eval) (`scripts/export_pptx.mjs:67`)
3. Launches Playwright @ deviceScaleFactor 2, sets `noscale` attribute on `<deck-stage>` so scaling math is bypassed (`scripts/export_pptx.mjs:92`)
4. Iterates slides via `stage.goTo(i)`, screenshots a `1920×1080` clip per slide
5. Builds a custom-layout `pptxgen` deck (20" × 11.25" at 96dpi), attaches each PNG full-bleed and the matching notes entry
6. Writes `output/<slug>/<slug>.pptx`

### Presenter view

1. User opens `assets/viewer.html?deck=../output/<slug>/presentation.html`
2. Viewer iframes the deck, listens for `postMessage({slideIndexChanged: N})` from `<deck-stage>` (`assets/deck-stage.js:494`)
3. Viewer renders the matching `speaker-notes[N]` entry in the right pane
4. Optional Tweaks bridge: deck announces `__edit_mode_available`, viewer enables Tweaks button, edits flow back via `__edit_mode_set_keys` and persist to `localStorage`

**State Management:**
- Active slide index → `localStorage[deck-stage:slide:<pathname>]` (`assets/deck-stage.js:466,477`)
- Tweaks values → `localStorage` (managed by `assets/viewer.html`, never written back to disk)
- Speaker notes → embedded in deck HTML as JSON; parsed once on mount
- No server-side or cross-deck state

## Key Abstractions

**`<deck-stage>` Web Component:**
- Purpose: One element that turns a list of `<section>` children into a navigable, scaling, printable, exportable deck
- Examples: `assets/deck-stage.js`, used by `assets/template.html`, `output/repo-intro/presentation.html`, every future deck
- Pattern: Custom Element with shadow-DOM chrome + `<slot>` for light-DOM slides, plus a one-time `<style id="deck-stage-print-page">` injected into document `<head>` for `@page` (which is a no-op inside shadow DOM)

**Speaker-notes contract:**
- Purpose: Single source of truth for per-slide narration that flows into both the viewer side panel and the PPTX notes pane
- Examples: `<script type="application/json" id="speaker-notes">[…]</script>` block in `assets/template.html`, parsed by `assets/deck-stage.js:452`, `scripts/verify.py:51`, and `scripts/export_pptx.mjs:67`
- Pattern: JSON array, length must equal slide count; empty string allowed for genuinely silent slides

**Slide identity:**
- Purpose: Stable label for verifier reports and comment flow
- Examples: `<deck-stage>` auto-tags every slotted child with `data-screen-label="NN Label"`, `data-deck-slide="<i>"`, `data-om-validate="…"` (`assets/deck-stage.js:421`)
- Pattern: Authors don't manage indices — the component does

**Slide-active state:**
- Purpose: Show one slide at a time without unmounting any (preserves video / iframe / form state)
- Examples: `::slotted([data-deck-active])` CSS in `assets/deck-stage.js:100`
- Pattern: Visibility/opacity toggle, never `display: none` and never DOM removal

**Verifier report:**
- Purpose: Machine-readable QC result the verifier subagent can read with one `cat`
- Examples: `output/<slug>/screenshots/_report.json`
- Pattern: Single JSON object with `status`, `fail_reasons[]`, `probe`, `console_errors`, `console_warnings`

## Entry Points

**`/deck` slash command:**
- Location: `.claude/commands/deck.md`
- Triggers: User types `/deck <brief>` inside Claude Code
- Responsibilities: Parse flags, ask clarifying questions, choose font/palette from `assets/style-presets.md`, write `output/<slug>/presentation.html`, copy `assets/deck-stage.js` alongside, open in browser, dispatch `slide-verifier` subagent, iterate until PASS

**`slide-verifier` subagent:**
- Location: `.claude/agents/slide-verifier.md`
- Triggers: `Agent(subagent_type="slide-verifier")` from the `/deck` orchestrator
- Responsibilities: Run `verify.py`, read JSON report, image-read 3 screenshots, report PASS/FAIL with concrete remediation pointers

**`scripts/verify.py`:**
- Location: `scripts/verify.py`
- Triggers: Bash invocation by `slide-verifier` (or `npm run verify`)
- Responsibilities: Headless probe + per-slide screenshots + JSON report

**`scripts/export_pptx.mjs`:**
- Location: `scripts/export_pptx.mjs`
- Triggers: `node scripts/export_pptx.mjs <deck.html>` (or `npm run export`)
- Responsibilities: Screenshot-mode PPTX build with notes pane

**`scripts/doctor.sh`:**
- Location: `scripts/doctor.sh`
- Triggers: README quickstart, `npm run doctor`
- Responsibilities: Probe environment, print missing-dep install commands, verify critical repo files exist

**Vendored `pptx` skill:**
- Location: `.claude/skills/pptx/SKILL.md`
- Triggers: User asks Claude to "use the pptx skill" for editable export
- Responsibilities: Rebuild deck as native PptxGenJS shapes/text

**Presenter viewer:**
- Location: `assets/viewer.html`
- Triggers: `open assets/viewer.html?deck=…` in a browser
- Responsibilities: Side-by-side deck + notes, fullscreen, Tweaks bridge

## Architectural Constraints

- **Threading:** Single-process per tool. `verify.py` and `export_pptx.mjs` each spawn a single Playwright Chromium instance and walk slides sequentially (`stage.goTo(i)` + `wait_for_timeout`). The deck runtime is single-threaded JavaScript in the browser.
- **Global state:** `<deck-stage>` is a singleton per page (the constructor is gated on `customElements.get('deck-stage')` at `assets/deck-stage.js:618`). Active-slide index is persisted under a `pathname`-keyed `localStorage` key (`assets/deck-stage.js:279`). The `@page` print rule lives as a single `<style id="deck-stage-print-page">` element injected into document `<head>` (`assets/deck-stage.js:392`); a second `<deck-stage>` on the same page would overwrite it.
- **Circular imports:** None. Three runtimes (browser, Node, Python) with no shared module graph; the only cross-runtime contract is the deck HTML's `<deck-stage>` API + `#speaker-notes` JSON.
- **Canvas size:** Authored at 1920×1080. Anything else means setting `width`/`height` attributes on `<deck-stage>` — but `verify.py:114`, `export_pptx.mjs:30`, and the recommended PDF flow all assume 1920×1080.
- **Speaker-notes count must equal slide count.** Enforced in `verify.py:168`. The exporter warns but does not fail (`scripts/export_pptx.mjs:144`).
- **Slides are slotted, not unmounted.** Authors must not assume only the active slide is in the DOM — every slide is mounted at all times with visibility/opacity toggled.
- **`<deck-stage>` slotted children are reflowed via `position: absolute; inset: 0` with `!important`.** Custom slide layout must work inside that contract (use inner wrappers for non-fullbleed designs).

## Anti-Patterns

### Bypassing `<deck-stage>` for slide navigation

**What happens:** A deck adds its own keyboard listeners or shows/hides slides directly with `display: none`.
**Why it's wrong:** Conflicts with `<deck-stage>`'s key handler (`assets/deck-stage.js:561`), breaks the `slidechange` event broadcast, defeats `localStorage` persistence, and breaks the verifier+exporter (which both call `stage.goTo(i)`).
**Do this instead:** Use `document.querySelector('deck-stage').addEventListener('slidechange', …)` and call `stage.goTo(i)` for programmatic moves. See the public API at `assets/deck-stage.js:605`.

### Putting substance on the slide AND in speaker notes

**What happens:** Slides are bullet-heavy AND notes restate the same bullets.
**Why it's wrong:** `--use-speak-notes` is meant to *flip* density — slides become more visual and notes carry the script. Doubling up bloats both surfaces.
**Do this instead:** When notes are on, treat the slide as the visual and notes as a teleprompter. Authoritative guidance in `.claude/commands/deck.md` (the "What `--use-speak-notes` actually changes" section).

### Using AI-slop default fonts/palettes

**What happens:** Deck ships with Inter / Roboto / Arial / system-ui, purple-on-white gradient, accent line under titles.
**Why it's wrong:** The `slide-verifier` subagent flags these as failure conditions (`.claude/agents/slide-verifier.md` AI-slop tropes list).
**Do this instead:** Pick a pairing from `assets/style-presets.md`. Load via the single `<link>` tag pattern in `assets/template.html`.

### Reading `#speaker-notes` by booting Chromium

**What happens:** A tool that needs the notes JSON spins up Playwright just to read it.
**Why it's wrong:** Slow and unnecessary — the JSON is statically embedded in the HTML.
**Do this instead:** Regex-extract the script tag, like `scripts/export_pptx.mjs:67` does.

### Running the screenshot exporter against a scaled deck

**What happens:** Exporter screenshots before setting `noscale`, capturing the letterboxed scaled canvas.
**Why it's wrong:** Output is the wrong size and shows black bars.
**Do this instead:** Always set the `noscale` attribute on `<deck-stage>` before capture (`scripts/export_pptx.mjs:92`); `<deck-stage>` honors it at `assets/deck-stage.js:534`.

### Editing under `output/`

**What happens:** Hand-editing files inside `output/<slug>/` and expecting the next `/deck` run to preserve them.
**Why it's wrong:** `output/` is in `.gitignore` and is treated as build output. Re-running the workflow may overwrite.
**Do this instead:** If a generated deck needs durable changes, copy it out of `output/` or commit deliberately. Otherwise iterate via `/deck` so the agent owns the file.

## Error Handling

**Strategy:** Fail loudly at script boundaries; let Claude (the orchestrator) interpret and remediate.

**Patterns:**
- `verify.py` exits non-zero on FAIL and writes a structured `_report.json` so the subagent doesn't have to parse human prose (`scripts/verify.py:174`)
- `export_pptx.mjs` `process.exit(1)` on missing slides or unknown mode (`scripts/export_pptx.mjs:108`); warns (does not fail) on speaker-notes count mismatch (`scripts/export_pptx.mjs:144`)
- `<deck-stage>` swallows storage failures and notes-parse errors with `console.warn` to keep the deck rendering even if persistence breaks (`assets/deck-stage.js:459,473`)
- `doctor.sh` never installs anything — it prints exact commands the user can run, then exits non-zero if anything is missing (`scripts/doctor.sh:154`)

## Cross-Cutting Concerns

**Logging:** `console.log` / `console.warn` in browser and Node; Python uses `print` to stdout. The verifier intentionally captures all browser console messages and includes them in `_report.json` (`scripts/verify.py:117`).

**Validation:** DOM-time validation lives in `<deck-stage>` (auto-tagged `data-om-validate` attribute) and `verify.py`'s `PROBE_JS` (overflow, small text, empty, speaker-notes JSON).

**Authentication:** None — fully local workflow, filesystem-only.

**Settings / permissions:** `.claude/settings.json` allowlists the bash commands `/deck` is permitted to run. Never edit `.claude/settings.local.json` (gitignored).

---

*Architecture analysis: 2026-04-26*
