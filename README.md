# claude-pptx-design

Local Claude Code workflow for designing HTML slide decks at 1920×1080,
verifying them in headless Chromium, and exporting to PowerPoint.

This is the open-source equivalent of the slide-deck workflow on
[claude.ai/design](https://claude.ai/design) — same `<deck-stage>` Web
Component, same speaker-notes JSON convention, same verifier loop, same
PPTX export — running entirely from your terminal in Claude Code.

## Quickstart

```bash
# 1. Clone and check the environment
git clone <this-repo> claude-pptx-design
cd claude-pptx-design
scripts/doctor.sh

# 2. Install missing deps (the doctor will tell you exactly what)
npm install                                # Node deps for PPTX export
pip3 install playwright markitdown         # Python deps for verifier
playwright install chromium                # Chromium for headless verify

# 3. Open this folder in Claude Code, then ask for a deck
claude
> /deck make a 10-slide pitch about our new analytics product, exec audience, crisp tone
```

Claude will plan the deck, ask clarifying questions if needed, write
`output/<slug>/presentation.html`, open it in your browser, and run the
verifier subagent to QC it before declaring done.

## What's in here

```
.claude/
├── commands/deck.md              ← /deck slash command (the entry point)
├── agents/slide-verifier.md      ← QC subagent (Playwright + AI-slop checks)
├── skills/                       ← vendored from anthropics/skills
│   ├── pptx/                     ← editable PowerPoint export (PptxGenJS)
│   ├── frontend-design/          ← aesthetic direction
│   └── skill-creator/            ← meta-skill (extend this repo)
└── settings.json                 ← permission allowlist
assets/
├── deck-stage.js                 ← the <deck-stage> Web Component
├── template.html                 ← canonical deck scaffold
├── viewer.html                   ← presenter view + Tweaks bridge
└── style-presets.md              ← curated palettes + font pairings
scripts/
├── doctor.sh                     ← environment check
├── verify.py                     ← Playwright verifier (used by subagent)
└── export_pptx.mjs               ← screenshots-mode PPTX export
output/                           ← decks land here
docs/                             ← reference notes (workflow, sys-prompt)
```

## Three ways to use it

### 1. Generate a deck — `/deck`

Inside Claude Code:

```
/deck make a 6-slide overview of butter history for a curious general audience
```

The slash command is opinionated about quality: it picks a non-AI-slop font
pairing, enforces 24px minimum type, caps density per slide, and refuses to
declare done until the verifier passes.

#### Flags

| Flag | Effect |
|---|---|
| `--use-speak-notes` | Speaker-notes mode ON. Slides become more visual / less verbal; detail moves into a JSON `<script id="speaker-notes">` block as full conversational teleprompter scripts (one entry per slide). The notes auto-attach to PPTX exports and show in `assets/viewer.html`'s side panel. |
| `--no-notes` | Force notes OFF (skip the question). |
| (neither) | Default OFF. Claude only asks if the brief implies a live talk. |

Example:

```
/deck --use-speak-notes 10-slide pitch about our Q1 results, exec audience, crisp tone
```

### 2. Present a deck — `assets/viewer.html`

```bash
open "assets/viewer.html?deck=../output/<slug>/presentation.html"
```

You get the deck on the left and live speaker notes on the right (read from
the deck's `#speaker-notes` JSON via `postMessage`). Click "Tweaks" to
toggle deck-side variant controls if the deck registered them.

### 3. Export — PPTX or PDF

| Format | How |
|---|---|
| **PDF** | Open the deck in any browser → Cmd+P → Save as PDF. The deck-stage `@page` rule produces one page per slide automatically. |
| **PPTX (screenshots)** | `node scripts/export_pptx.mjs output/<slug>/presentation.html` — pixel-perfect, not editable. Speaker notes are attached to each slide's notes pane. |
| **PPTX (editable)** | In your Claude session: *"Use the pptx skill to rebuild output/<slug>/presentation.html as an editable PowerPoint."* The vendored `pptx` skill rebuilds with native PptxGenJS shapes/text. |

## Tool substitutions vs. claude.ai/design

This repo replaces every Claude-Design host tool with a local equivalent:

| Claude Design | Here |
|---|---|
| `questions_v2` | `AskUserQuestion` (built into Claude Code) |
| `copy_starter_component({kind:'deck_stage.js'})` | `cp assets/deck-stage.js output/<slug>/` |
| `done` (open in user pane) | `open <file>` via Bash |
| `fork_verifier_agent` | `Agent(subagent_type="slide-verifier")` |
| `gen_pptx` (editable) | Vendored `pptx` skill (PptxGenJS) |
| `gen_pptx` (screenshots) | `scripts/export_pptx.mjs` |
| Tweaks panel + speaker-notes side panel | `assets/viewer.html` |
| `super_inline_html` | Not bundled (use `single-file` CLI if needed) |
| `window.claude.complete` (in-artifact) | Not available — use Anthropic SDK directly |

## Caveats

- The vendored skills (`pptx`, `frontend-design`, `skill-creator`) are
  source-available under Anthropic's terms — see each `LICENSE.txt`.
- Speaker notes only travel into PPTX exports — PDF prints slides only
  (notes live in the host UI, not the slide DOM).
- The `viewer.html` Tweaks bridge persists edits to `localStorage`, not back
  to the file. Claude Design's host writes back to disk; we don't, because
  there's no sandboxed file-write bridge from the iframe.
- Font swaps in PPTX export: if you use a font not installed locally, the
  screenshot mode is unaffected (the browser already rendered with what it
  had), but a future editable-mode export through the `pptx` skill will fall
  back to web-safe fonts (Arial/Helvetica/Georgia/etc.) per its conventions.
- This repo is for **local** use. It does not replicate the hosted UI
  (live canvas iframe, hot reload, "Send to Canva", etc.).

## Reference

`docs/claude-design-slide-deck-workflow.md` — full reverse-engineered
walkthrough of the claude.ai/design pipeline.
`docs/Claude-Design-Sys-Prompt.txt` — the leaked Claude Design system prompt.
