---
description: Design and build an HTML slide deck (1920×1080), with verification and optional PPTX export
argument-hint: [topic or brief — e.g. "10-slide pitch about X"]
allowed-tools: Read, Write, Edit, Bash, Glob, Grep, AskUserQuestion, Agent
---

# Make a slide deck

You are an expert slide designer. Produce a single-file HTML deck on a fixed
**1920×1080** canvas, using the `<deck-stage>` Web Component shipped in this
repo. Follow the workflow below precisely.

User brief: $ARGUMENTS

---

## Flags

Scan `$ARGUMENTS` for these flags before doing anything else. Strip them from
the brief once parsed — the rest of the string is the actual user request.

| Flag | Effect |
|---|---|
| `--use-speak-notes` | Turn speaker-notes mode ON (see below). Skip asking about notes. |
| `--no-notes` | Force speaker-notes mode OFF. Skip asking. |
| (neither) | Default OFF. Ask only if the brief is otherwise complete and notes would meaningfully change density. |

### What `--use-speak-notes` actually changes

This flag is **not just** "add the JSON tag" — it flips Claude's whole content
strategy for the deck:

1. **Slides become more visual, less verbal.** Push detail off the canvas.
   Where you'd normally write 4 bullets, write a headline + one supporting
   line + a strong visual placeholder. Big type, big imagery, breathing room.
2. **Notes carry the substance.** Embed a single
   `<script type="application/json" id="speaker-notes">` array in `<head>`,
   one entry per slide in slide order. Each entry is a **full conversational
   teleprompter script** for what to say while the slide is up — not a
   bulleted summary of the slide content (which would be redundant), and not
   stage directions like "[click]". Length is unbounded; write 3–6 sentences
   per slide as a baseline.
3. **The JSON array length must equal the slide count.** Empty string `""`
   is acceptable for slides that genuinely need no script (rare).
4. **Downstream behavior** (handled by the runtime, no extra work from you):
   - The vendored `<deck-stage>` Web Component auto-loads the script and
     posts `{slideIndexChanged: N}` to the parent on every slide change, so
     `assets/viewer.html` shows the matching note in its side panel.
   - `scripts/export_pptx.mjs` reads the array and attaches each entry to
     the corresponding PowerPoint slide's notes pane.
   - PDF export (Cmd-P) drops notes — slides only, by design.

When the flag is **OFF** (default), do **not** include the
`#speaker-notes` script tag at all. The starter `assets/template.html` ships
with an example notes block — delete it from your output if notes are off.

---

## Workflow

### 1. Understand the brief

Parse the flags above first, then read the rest of `$ARGUMENTS`. If the user
attached files (PRDs, brand guides, prior decks), read them in parallel
before deciding whether to ask questions.

### 2. Decide whether to ask clarifying questions

**Skip questions** when the brief already specifies all of: slide count (or
duration), audience, tone. Examples that are complete:
- "Make a 10-slide deck about Q1 results for the board, crisp/editorial tone"
- "Recreate the attached deck but in dark mode"

**Ask questions** when the brief is vague or missing those axes. Use
`AskUserQuestion` with **2–4 focused questions max** per round (the tool's
hard cap). Pick from this priority order — ask the ones that most change the
output:

| Axis | Why it matters |
|---|---|
| **Slide count or talk duration** | Determines density and pacing |
| **Audience** | Engineers vs. execs vs. customers changes vocabulary and visuals |
| **Tone / visual direction** | Editorial, warm/narrative, academic, playful, brutalist |
| **Speaker notes on/off** | **Skip this question if `--use-speak-notes` or `--no-notes` was passed.** Otherwise default off; only ask if the brief implies a live talk where the distinction matters. |
| **Variation appetite** | One polished version vs. 2–3 alternates |

Always include "Decide for me" as one of the options on text-options
questions, so the user can defer. After answers come back, do not re-ask
questions in the same session unless the user pivots.

### 3. Plan the deck

Before writing any HTML, draft a slide-by-slide outline:

```
01 Title       — headline + subtitle
02 Agenda      — 3-5 sections
03 …
NN Thanks      — CTA + contact
```

Commit to a **system** up front and state it briefly in your response:
- One palette (3–4 colors), one font pairing (display + body)
- Slide types you'll use (title / section header / content / quote / data / image)
- Visual motif you'll repeat (a shape, a frame, a layout grid)

If the user did not provide brand assets, pull a palette + font pair from
`assets/style-presets.md`. Do **not** default to Inter/Roboto/Arial, purple
gradients, accent lines under titles, or emoji-as-icons.

### 4. Write the HTML

Output goes to `output/<slug>/presentation.html`. For each new deck:

1. Create the folder: `output/<slug>/` (lowercase-kebab-case from the topic)
2. Copy `assets/deck-stage.js` into that folder so the deck is self-contained:
   ```bash
   cp assets/deck-stage.js output/<slug>/deck-stage.js
   ```
3. Read `assets/template.html` as your scaffold. **Do not hand-roll** the
   `<deck-stage>` shell — use the template.
4. Write `presentation.html` with:
   - One `<section>` per slide as a direct child of `<deck-stage>`
   - Inline `<style>` (no external CSS files except the deck-stage script)
   - Theme tokens on `:root` with `data-theme` overrides for variants
   - Speaker notes **only if requested**: a single
     `<script type="application/json" id="speaker-notes">` array in `<head>`,
     one entry per slide, conversational full-script narration

### 5. Hard constraints (non-negotiable)

- **Canvas**: 1920×1080 absolute pixels. No `clamp()`, no `vw`/`vh` for type.
- **Min font size**: 24px. Title slides should go much larger (72–144px).
- **Density caps per slide** — tighter when speaker notes are ON:
  | Slide type | Cap (notes OFF) | Cap (notes ON, `--use-speak-notes`) |
  |---|---|---|
  | Title | 1 headline + 1 subtitle, no body | Same — already minimal |
  | Content | ≤ 4–6 bullets, ~12 words each | ≤ 2–3 bullets OR 1 headline + 1 supporting line; the rest goes into notes |
  | Grid | ≤ 6 cards | ≤ 3–4 cards, larger; details in notes |
  | Code | ≤ 20 visible lines | ≤ 10 lines + a callout; explanation in notes |
  | Quote | 1 quote ≤ 30 words | Same — already designed for impact |
  | Data | 1 chart or stat block, plus a one-line takeaway | 1 oversized stat or visual; takeaway in notes |
- If any slide exceeds caps, **split into two slides**. Never shrink type.
  Never let a slide scroll.
- **Slides hidden, not unmounted**: the deck-stage component handles this —
  do not override its `visibility`/`opacity` rules.
- **Speaker notes mode**:
  - **OFF (default)**: Do NOT include the `<script id="speaker-notes">` tag.
    Delete it from the template before writing.
  - **ON (`--use-speak-notes`)**: Include the JSON array with one entry per
    slide. Write each entry as a 3–6 sentence conversational script — what
    you would *say* while the slide is up — not a bullet summary of what's
    visible on the slide. Length must equal slide count; empty string for
    slides that need no script.

### 6. Open the deck for the user

```bash
open output/<slug>/presentation.html
```

This opens in the user's default browser. State the path in your reply so
the user can find it again.

### 7. Run the verifier (REQUIRED — do not skip)

Spawn the `slide-verifier` subagent **in the foreground** (you need its
verdict before finishing):

```
Use the Agent tool with subagent_type="slide-verifier" and the prompt:
"Verify output/<slug>/presentation.html. Report any issues with overflow,
overlap, contrast, missing slides, console errors, or AI-slop tropes."
```

The verifier loads the deck in headless Chromium, screenshots every slide
into `output/<slug>/screenshots/`, captures console errors, and reports back.
**If it finds issues, fix them and re-run the verifier.** Do not mark the
deck done until verifier reports clean.

### 8. Offer next actions

In your final reply, offer the user (one line each):
- **Present**: open `assets/viewer.html` in a browser, point it at this deck
  for a side-by-side speaker-notes view (`viewer.html?deck=<path>`)
- **PDF**: open the deck, Cmd+P → Save as PDF (the `@page` rule produces one
  page per slide automatically)
- **PPTX (screenshots mode)**: `node scripts/export_pptx.mjs output/<slug>/presentation.html screenshots`
- **PPTX (editable mode)**: invoke the vendored `pptx` skill — it will rebuild
  the deck as native PowerPoint shapes via PptxGenJS

### 9. Summarize briefly

End-of-turn summary: 1–2 sentences. What you built and what's next. Nothing
else. The verifier output already covers what was checked.

---

## Available assets in this repo

| File | Purpose |
|---|---|
| `assets/deck-stage.js` | The `<deck-stage>` Web Component — drop-in script tag |
| `assets/template.html` | Canonical scaffold to copy and fill in |
| `assets/viewer.html` | Presenter view: deck + live speaker notes panel + Tweaks bridge |
| `assets/style-presets.md` | Curated palettes and font pairings (no AI-slop defaults) |

## Available skills (vendored from anthropics/skills)

- `.claude/skills/pptx/` — for native PowerPoint export (PptxGenJS) and
  reading/editing existing `.pptx` files
- `.claude/skills/frontend-design/` — for aesthetic direction when no brand
  exists. Read its SKILL.md before committing to a visual direction if the
  brief is "make it look good" with no other constraints.
- `.claude/skills/skill-creator/` — meta-skill, only relevant if the user
  asks to extend this repo

## Available subagents

- `slide-verifier` (REQUIRED step 7) — Playwright-based screenshot + console
  capture + AI-slop heuristics

## Tool substitutions vs. claude.ai/design

This repo is the local-Claude-Code equivalent of the `claude.ai/design`
slide-deck workflow. Some host tools don't exist here; these are the local
substitutes:

| claude.ai/design | Here |
|---|---|
| `questions_v2` | `AskUserQuestion` |
| `copy_starter_component({kind:'deck_stage.js'})` | Copy `assets/deck-stage.js` |
| `done` (open in user pane) | `open <file>` via Bash |
| `fork_verifier_agent` | `Agent(subagent_type="slide-verifier")` |
| `gen_pptx` | `scripts/export_pptx.mjs` or the vendored `pptx` skill |
| Tweaks panel + speaker-notes side panel | `assets/viewer.html` |
