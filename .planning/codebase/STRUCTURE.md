# Codebase Structure

**Analysis Date:** 2026-04-26

## Directory Layout

```
claude-pptx-design/
├── README.md                       # Quickstart, /deck flags, export modes, caveats
├── package.json                    # Node deps + npm scripts (doctor/verify/export)
├── package-lock.json               # Locked Node deps
├── .gitignore                      # node_modules/, output/, *.pptx, .env*, .venv/, .claude/settings.local.json
│
├── assets/                         # Reusable runtime + author references (committed)
│   ├── deck-stage.js               # <deck-stage> Web Component (slide host)
│   ├── template.html               # Canonical 1920×1080 deck scaffold
│   ├── viewer.html                 # Presenter viewer + Tweaks bridge
│   └── style-presets.md            # Curated font pairings + palettes
│
├── scripts/                        # Tooling invoked by Claude or by humans
│   ├── doctor.sh                   # Environment check (node/python/playwright/etc.)
│   ├── verify.py                   # Headless verifier (Playwright + DOM probe + screenshots)
│   └── export_pptx.mjs             # Screenshots-mode PPTX export (Playwright + pptxgenjs)
│
├── design/                         # Working drafts for the future desktop-app concept
│   ├── app.html                    # HTML shell sketch
│   ├── app.jsx                     # React-flavored app sketch
│   ├── tweaks-panel.jsx
│   └── components/                 # *.jsx sketches (chat, composer, viewer, etc.)
│
├── docs/                           # Reference material (not loaded at runtime)
│   ├── PRD.md                      # Desktop-app product requirements (draft)
│   ├── claude-design-slide-deck-workflow.md   # Reverse-engineered upstream walkthrough
│   └── Claude-Design-Sys-Prompt.txt
│
├── output/                         # Generated decks land here (gitignored)
│   └── <slug>/
│       ├── presentation.html       # The deck (single file)
│       ├── deck-stage.js           # Copied alongside so the deck is self-contained
│       └── screenshots/
│           ├── slide-NN.png        # One per slide, written by verify.py
│           ├── export-NN.png       # Captured by export_pptx.mjs (deviceScaleFactor 2)
│           └── _report.json        # Verifier JSON report
│
├── node_modules/                   # gitignored
│
├── .claude/                        # Claude Code config (committed except settings.local.json)
│   ├── commands/
│   │   ├── deck.md                 # /deck slash command (the entry point for the app)
│   │   └── gsd/                    # GSD project-management slash commands (tooling, not app)
│   ├── agents/
│   │   ├── slide-verifier.md       # QC subagent for /deck (the only app-facing agent)
│   │   └── gsd-*.md                # GSD workflow agents (tooling, not app)
│   ├── skills/
│   │   ├── pptx/                   # Vendored — editable PPTX export via PptxGenJS
│   │   ├── frontend-design/        # Vendored — aesthetic direction
│   │   └── skill-creator/          # Vendored — meta-skill
│   ├── hooks/                      # gsd-* harness hooks (tooling, not app)
│   ├── get-shit-done/              # GSD harness internals (tooling, not app)
│   └── settings.json               # Permission allowlist for /deck Bash commands
│
├── .codex/                         # Codex-runtime mirror of GSD tooling (not app)
│
└── .planning/                      # GSD planning artifacts
    └── codebase/                   # ← these mapping documents live here
```

## Directory Purposes

**`assets/`:**
- Purpose: The reusable, committed pieces every generated deck depends on (Web Component, scaffold, viewer, style references)
- Contains: `.js`, `.html`, `.md` — no build step
- Key files: `assets/deck-stage.js`, `assets/template.html`, `assets/viewer.html`, `assets/style-presets.md`

**`scripts/`:**
- Purpose: Local tooling invoked by Claude (verifier) or humans (doctor, exporter). Each script is single-purpose, no shared library.
- Contains: One Python (`verify.py`), one Node ESM (`export_pptx.mjs`), one Bash (`doctor.sh`)
- Key files: All three

**`design/`:**
- Purpose: Working drafts / mockups for the future desktop-app concept described in `docs/PRD.md`. Not loaded by `/deck` or any tool. Treat as design sandbox.
- Contains: `.html`, `.jsx` sketches
- Key files: `design/app.jsx` (top-level sketch), `design/components/*.jsx`

**`docs/`:**
- Purpose: Reference material for humans (PRD, leaked Claude Design system prompt, workflow walkthrough). Not loaded by any runtime.
- Contains: `.md`, `.txt`
- Key files: `docs/PRD.md`, `docs/claude-design-slide-deck-workflow.md`

**`output/`:**
- Purpose: Generated decks land here, one subdirectory per deck slug. Gitignored.
- Contains: `presentation.html`, copied `deck-stage.js`, `screenshots/`, optional `<slug>.pptx`
- Key files: `output/<slug>/presentation.html`

**`.claude/commands/`:**
- Purpose: Slash commands Claude Code exposes. The app surface here is exactly one file: `deck.md`. Everything inside `.claude/commands/gsd/` is GSD project-management tooling.
- Key file: `.claude/commands/deck.md`

**`.claude/agents/`:**
- Purpose: Subagent definitions. The app surface here is exactly one file: `slide-verifier.md`. Everything matching `gsd-*.md` is GSD tooling.
- Key file: `.claude/agents/slide-verifier.md`

**`.claude/skills/`:**
- Purpose: Vendored Anthropic skills. `pptx` is load-bearing (editable PPTX export). `frontend-design` and `skill-creator` are reference / meta.
- Key files: `.claude/skills/pptx/SKILL.md`, `.claude/skills/frontend-design/SKILL.md`

**`.claude/hooks/`, `.claude/get-shit-done/`, `.codex/`:**
- Purpose: GSD workflow harness (planning, phase tracking, etc.). Orthogonal to deck production.
- Treat as: tooling — do not modify when working on the deck pipeline.

**`.planning/codebase/`:**
- Purpose: Mapping documents (this file, `ARCHITECTURE.md`, future STACK/CONVENTIONS/etc.) consumed by GSD planning commands.
- Generated: Yes (by `gsd-codebase-mapper` agent)
- Committed: Yes (intended to be checked in)

## Key File Locations

**Entry Points:**
- `.claude/commands/deck.md` — `/deck` slash command, the orchestrator prompt
- `.claude/agents/slide-verifier.md` — QC subagent
- `scripts/doctor.sh` — environment bootstrap check
- `assets/viewer.html` — open-in-browser presenter view

**Configuration:**
- `package.json` — Node deps (`pptxgenjs`, `playwright`) + npm scripts (`doctor`, `verify`, `export`)
- `.claude/settings.json` — Bash permission allowlist for `/deck`
- `.gitignore` — keep `output/`, `*.pptx`, `node_modules/`, `.venv/`, `.claude/settings.local.json` out of git

**Core runtime (deck rendering):**
- `assets/deck-stage.js` — `<deck-stage>` custom element (the only runtime dependency every generated deck has)
- `assets/template.html` — canonical scaffold (font link, theme tokens, `<deck-stage>` shell, optional speaker-notes JSON)

**Core tooling:**
- `scripts/verify.py` — Playwright Chromium probe at 1920×1080
- `scripts/export_pptx.mjs` — screenshot-mode PPTX builder
- `.claude/skills/pptx/` — editable PPTX builder (PptxGenJS native shapes)

**Reference (curated content for the agent):**
- `assets/style-presets.md` — pre-vetted font pairings, anti-AI-slop palettes

**Testing:**
- No test suite exists. Quality gate is `scripts/verify.py` (functional QA on the generated deck) plus the `slide-verifier` subagent's image spot-check.

## Naming Conventions

**Files:**
- HTML decks: `presentation.html` inside `output/<slug>/`
- Slugs: `kebab-case` directory names under `output/` (e.g. `output/repo-intro/`). Pick from a short noun phrase summarizing the deck topic.
- Scripts: lowercase with extension marker — `verify.py`, `export_pptx.mjs`, `doctor.sh`
- Web Component file: `deck-stage.js` (matches the custom-element tag name)
- GSD agents: `gsd-<role>.md` (e.g. `gsd-codebase-mapper.md`). App-side agents have no prefix (e.g. `slide-verifier.md`).
- GSD commands: bare names under `.claude/commands/gsd/` (e.g. `plan-phase.md`)

**Directories:**
- One deck per directory under `output/<slug>/`
- Generated PNGs land in `output/<slug>/screenshots/`
- Vendored skills live one per directory under `.claude/skills/<skill-name>/`

**Slide / data attributes (on slides authored as `<section>`):**
- `data-layout="title|closing|…"` — author hint for layout-specific CSS
- `data-theme="dark|dusk|…"` — per-slide theme override
- `data-screen-label="NN Label"` — auto-applied by `<deck-stage>`, do not set manually
- `data-deck-active` — runtime state, do not set manually
- `data-om-validate` — auto-applied, do not set manually

**Web Component contract:**
- Tag: `<deck-stage>` (must remain singular per page)
- Slides: direct-child elements, typically `<section>`
- Speaker notes: `<script type="application/json" id="speaker-notes">…</script>` in `<head>` — id is fixed

## Where to Add New Code

**A new generated deck (the common case):**
- Always under `output/<slug>/presentation.html` — never anywhere else
- Always copy `assets/deck-stage.js` next to it: `cp assets/deck-stage.js output/<slug>/`
- Reference it locally with `<script src="./deck-stage.js"></script>`
- Slug is `kebab-case`, derived from the deck topic
- Speaker notes (if requested) live inline as `<script id="speaker-notes" type="application/json">[…]</script>` in `<head>`
- Output is gitignored — no commit needed unless intentionally archiving

**A new authoring helper (script):**
- Place in `scripts/` as a single file named `<verb>_<noun>.<ext>` (e.g. `scripts/export_pdf.mjs`)
- Pick the runtime that already covers the dependency:
  - Browser-automation tasks → Node ESM (`.mjs`) or Python, both already use Playwright
  - Pure HTML parsing → Node, no Playwright needed (see `export_pptx.mjs` regex pattern at line 67)
  - Quick env / shell glue → Bash
- Add an `npm run` alias in `package.json` if humans should invoke it directly
- Do NOT introduce a build step or a shared utility module — keep each script self-contained
- Add the dependency check to `scripts/doctor.sh` if it requires a new runtime/binary

**A new shared deck asset (template variant, font preset, viewer feature):**
- Templates → new file in `assets/` (e.g. `assets/template-pitch.html`); reference from `.claude/commands/deck.md` if the agent should pick it
- Font/palette additions → new row in `assets/style-presets.md`
- Viewer features → edit `assets/viewer.html` directly (single-file, no build)
- Web Component changes → edit `assets/deck-stage.js`. Preserve the public API (`goTo`, `next`, `prev`, `reset`, `index`, `length`, the `slidechange` event, the `noscale` attribute) — `verify.py` and `export_pptx.mjs` depend on it.

**A new slash command:**
- Place at `.claude/commands/<name>.md` (NOT under `.claude/commands/gsd/`, which is reserved for the GSD harness)
- Follow the frontmatter pattern in `.claude/commands/deck.md` (`description`, `argument-hint`, `allowed-tools`)
- If the command needs new Bash invocations, add them to `.claude/settings.json`'s allowlist

**A new subagent:**
- Place at `.claude/agents/<name>.md` (no `gsd-` prefix unless extending GSD)
- Follow the frontmatter pattern in `.claude/agents/slide-verifier.md` (`name`, `description`, `tools`, `model`)
- Make the agent read its inputs from the prompt, write its outputs as a clear text report — do not depend on a shared state file

**A new vendored skill:**
- Drop it under `.claude/skills/<skill-name>/` with a `SKILL.md` index. Treat the directory as opaque — do not edit beyond what the upstream `LICENSE.txt` allows.

**A doc / spec / PRD:**
- Place under `docs/<name>.md`. Not loaded by any runtime — purely human reference.

**Mockups for the future desktop-app concept:**
- Place under `design/` (loose `.jsx`/`.html` sketches)
- Subcomponents under `design/components/<name>.jsx`
- These are inert design artifacts — no build, no execution

**Planning / mapping documents:**
- `.planning/codebase/<NAME>.md` — written by `gsd-codebase-mapper`
- Other GSD artifacts go under `.planning/` per the GSD harness conventions

## Special Directories

**`output/`:**
- Purpose: Generated decks (one per slug). The PRIMARY artifact directory for the app.
- Generated: Yes (by `/deck`)
- Committed: No (gitignored)
- Convention: One subdirectory per deck slug; never put unrelated files at the top of `output/`

**`node_modules/`:**
- Purpose: Node deps for `export_pptx.mjs`
- Generated: Yes (by `npm install`)
- Committed: No (gitignored)

**`.venv/` (if present):**
- Purpose: Python venv for `verify.py`
- Generated: Yes
- Committed: No (gitignored)

**`.claude/settings.local.json` (if present):**
- Purpose: Per-user overrides of allowlist / preferences
- Committed: No (gitignored)

**`.claude/skills/` (vendored skills):**
- Purpose: Snapshot of upstream Anthropic skills (`pptx`, `frontend-design`, `skill-creator`)
- Generated: No — committed as-is
- Modify: Avoid. Each ships with its own `LICENSE.txt`. Re-vendor from upstream rather than patching in place.

**`.claude/hooks/`, `.claude/get-shit-done/`, `.codex/`:**
- Purpose: GSD workflow harness (planning, phases, codebase mapping)
- Generated: No — installed/updated by the GSD harness
- Modify: Avoid unless extending the GSD workflow itself. Not part of the deck-production app.

**`.planning/`:**
- Purpose: GSD planning artifacts (roadmaps, phases, mapping docs like this one)
- Generated: Partially (codebase maps generated; roadmaps/phases authored)
- Committed: Yes (intended to be checked in)

---

*Structure analysis: 2026-04-26*
