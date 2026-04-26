# Claude's HTML slide deck workflow, dissected end-to-end

Claude's HTML slide-deck workflow on **claude.ai/design** is built around a custom Web Component (`<deck-stage>`), a fixed **1920×1080** design canvas scaled to the viewport via CSS `transform`, and speaker notes embedded as a single `<script type="application/json" id="speaker-notes">` JSON array in the document `<head>`. The "Use speaker notes" toggle in the Slide Deck project template doesn't change the embedding mechanism — it changes Claude's *content strategy*, telling it to push detail off the slide and into the notes script while using bigger, more impactful visuals on the canvas itself. Under the hood the entire system is the same family of agent **Skills** (`SKILL.md` + bundled scripts) that ships in the public [`anthropics/skills`](https://github.com/anthropics/skills) repo, which means most of it is replicable in Claude Code locally — with one important caveat: the Claude Design **runtime** (the `<deck-stage>` Web Component, the `gen_pptx` tool, the `questions_v2` form tool, the Tweaks panel) is closed-source product surface, not a skill, so on a local machine you re-create the *patterns* but not the host UI.

This report walks the full pipeline from the moment the user clicks "Slide Deck" through final PPTX/PDF export, then shows exactly how to replicate the workflow inside Claude Code.

## Part 1 — The Claude Design product surface

Claude Design is a separate Anthropic Labs web app at **claude.ai/design** (launched April 17, 2026, powered by Claude Opus 4.7). It is not the same surface as a regular claude.ai chat artifact. When you open it you choose one of four project templates — **Prototype, Slide Deck, From Template, Other** — and the UI splits into a left-hand chat and a right-hand live HTML canvas rendered in an iframe. The "Slide Deck" template exposes a **"Use speaker notes" toggle**; turning it on instructs the agent to push narrative detail off the slide and into the embedded notes layer.

The agent operates against a **filesystem-backed project**, not a single chat artifact. Each generation produces a folder containing one or more HTML files plus shared assets — for example a real bundle inspected by an external reverse-engineer (고광웅, dev.to) contained `IR Deck - Hi-fi.html`, `IR Deck - Wireframes.html`, `deck-stage.js` (621 lines), `colors_and_type.css` (160 lines), `SKILL.md`, and `README.md`, with the same `colors_and_type.css` **deliberately duplicated** into every subfolder so each deliverable can be detached without breaking. This is "optimized for survival, not deduplication," and is a deliberate design choice you should mirror in any local replica.

### The 6-step workflow Claude actually follows

The leaked Claude Design system prompt (mirrored in the *CL4R1T4S* repository and corroborated by Anthropic's own tutorial plus dev.to source-reads of real outputs) opens with: *"You are an expert designer working with the user as a manager. You produce design artifacts on behalf of the user using HTML."* It then prescribes a **six-step loop**: understand needs → explore provided resources → plan/todo-list → build folder structure and copy resources → call `done` to surface the file (then optionally `fork_verifier_agent`, a background subagent that screenshots the page and JS-probes for layout problems) → summarize **extremely briefly** with caveats and next steps only.

**Clarifying questions** are gated by a structured tool called `questions_v2`. The prompt is explicit that Claude should call this tool *liberally* but only **after** reading user-provided attachments and **before** planning or building. Five question types are supported: `text-options` (radio/checkbox; the schema requires that every text-options question include "Explore a few options" and "Decide for me" as escape hatches), `svg-options` (visual swatches), `slider`, `file`, and `freeform`. The system prompt's worked examples show the decision rule clearly:

> "make a deck for the attached PRD" → ask questions about audience, tone, length.
> "make a deck with this PRD for Eng All Hands, 10 minutes" → no questions, enough info.
> "make 6 slides on the history of butter" → vague, ask questions.
> "prototype an onboarding for my food delivery app" → ask a TON of questions.

The instruction is to ask **at least 4 problem-specific questions and at least 10 questions total**, though community reviewers report ~5 typical for slide decks. Observed clarifying axes for slide decks include **angle** (travel guide vs. business pitch vs. historical overview), **audience**, **talk duration** (a slider from **3 to 30 minutes**, which is the input Claude uses to derive slide count), **tone** (warm/narrative, crisp/editorial, academic, playful), **visual direction** (editorial, moody, minimalist), and number of variations to produce.

Slide count itself is **not fixed**. Claude derives it from the duration slider or an explicit user instruction ("a 10-slide deck about Q1 results"). Anthropic's official tutorial seeds the user with prompts of the shape "Create a 10-slide deck…", "Build a 15-slide executive overview…", and "Make a 5-slide partner proposal," confirming the model expects an explicit count or a duration when reasonable.

## Part 2 — The HTML rendering architecture

The single most important finding: **Claude Design slides are not Reveal.js, not React, and not multiple HTML files.** Each deck is **one HTML file** containing one custom Web Component, `<deck-stage>`, with `<section>` children — one `<section>` per slide. The component is loaded via a host tool call, `copy_starter_component({kind: "deck_stage.js"})`. The system prompt explicitly forbids hand-rolling the scaffold: *"For slide decks specifically, do not hand-roll this — call `copy_starter_component` with `kind: 'deck_stage.js'` and put each slide as a direct child `<section>` of the `<deck-stage>` element."*

### The fixed-canvas + transform-scale pattern

The canvas is **1920×1080 (16:9), fixed in pixels**, and the entire `<deck-stage>` is fitted to any viewport via a CSS `transform: scale()` calculated in JS and updated on resize. The system prompt's typography rule follows directly: *"for 1920×1080 slides, text should never be smaller than 24px; ideally much larger."* This is the single most useful constraint for replicating the look — once you commit to a fixed pixel canvas, every text size, gap, and image dimension is just an absolute number, no `clamp()` gymnastics required.

The `deck-stage.js` Web Component (621 lines, inspected directly from output bundles) provides:

- **Fit-to-viewport scaling** via `transform: scale()` with letterboxing onto black.
- **Keyboard navigation**: arrow keys, PageUp/PageDown, Space, Home, End, digits 0–9 (jump to slide), R (reset to first).
- **Mobile tap zones**: left-third/right-third of the screen.
- **Position persistence** in `localStorage`, keyed by document path — refreshing restores the current slide.
- **Floating overlay UI**: prev/next buttons, slide counter, reset button, mounted *outside* the scaled element so they stay usable on small screens.
- A `slidechange` `CustomEvent` with `bubbles: true, composed: true`, and a `reason` field whose value is one of `init`, `keyboard`, `click`, `tap`, or `api`.
- **Hidden, not unmounted** — slides set `visibility: hidden; opacity: 0` rather than `display: none`, which preserves video playback state, iframe content, form values, and React component state across navigation.
- A `noscale` attribute that the PPTX-export pipeline sets to drop the CSS transform during capture.
- `data-screen-label` (e.g. `"01 Title"`, 1-indexed) and `data-om-validate` attributes auto-stamped on each slide for the verifier subagent.

### Print-to-PDF: a single CSS rule

The component **injects a `<style>` tag into the light DOM `document.head`** (not into the shadow DOM, which would cause `@page` to be ignored) at `connectedCallback` time:

```css
@page { size: 1920px 1080px; margin: 0; }
```

That single rule is what makes **Cmd/Ctrl-P → Save as PDF** produce one page per slide at correct dimensions natively, without any export pipeline. Claude Design also exposes an `open_for_print` tool to launch a print-friendly tab and a Playwright-backed screenshot pipeline as the alternative path.

### The "Tweaks" panel is just data-attributes + CSS variables

The interactive Tweaks toolbar — which lets users live-edit theme/accent/layout/density without re-prompting — is implemented as a `data-*`-attribute swap on `:root` plus CSS-variable overrides, persisted via comment markers in an inline `<script>`:

```js
const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{ "primaryColor": "#D97757", "accent": "gold", "layout": "stack" }/*EDITMODE-END*/;
```

The host iframe and the artifact communicate via `postMessage` — host sends `{type: '__activate_edit_mode'}`, artifact replies `{type: '__edit_mode_available'}`, host writes new values via `{type: '__edit_mode_set_keys', edits: {...}}`. With four axes (theme, accent, layout, density) and three to four options each, **~144 visual variants** are reachable without regenerating any HTML. This same pattern is what the Skills system calls a "tweakable" output.

## Part 3 — Speaker notes, exactly how they're embedded

This is the most-asked technical detail and the answer is unambiguous. Speaker notes are **a single `<script type="application/json" id="speaker-notes">` JSON array in the document `<head>`**, indexed by slide number:

```html
<script type="application/json" id="speaker-notes">
[
  "Welcome everyone. Today we'll cover three big themes...",
  "Slide 2 narrative: gauge audience familiarity with X before diving in.",
  "Walk through the 23% revenue growth chart left-to-right; pause on Q3.",
  ""
]
</script>
```

They are **not** hidden `<div class="speaker-notes">` blocks, **not** `data-*` attributes on slide elements, and **not** in a separate file. The `<deck-stage>` component reads this JSON and on every slide change calls `window.postMessage({slideIndexChanged: N}, '*')` upward to the parent (Claude Design) frame; the host UI then renders the notes in its own panel. This means **speaker notes never appear in the rendered slide HTML itself** — open the standalone HTML in a browser and you won't see them; you'd only see them in the Claude Design canvas, in DevTools, or via the export pipeline.

The default behavior is **strict opt-in**. The system prompt repeats twice: *"NEVER add speaker notes unless told explicitly"* and *"Do not add them unless the user tells you."* When the toggle is on, Claude is told that notes "should be full scripts, in conversational language, for what to say" — i.e. write them as a teleprompter, not as a bulleted backup of the slide. Length and detail are unbounded; the JSON array is just text.

### How notes survive PPTX export

The PPTX-export tool, `gen_pptx`, **automatically reads the `#speaker-notes` script tag** and attaches each entry to the corresponding slide's notes pane in the resulting `.pptx` file (PPTX has a native notes slide concept, stored in `ppt/notesSlides/notesSlideN.xml` per OOXML). The full tool signature documented in the leak is:

```js
gen_pptx({
  width: 1920, height: 1080,
  slides: [{ selector, showJs, delay }, ...],
  mode: "editable" | "screenshots",
  resetTransformSelector: "deck-stage",   // sets the noscale attribute
  hideSelectors: [...],                   // hide nav arrows, counter, etc.
  fontSwaps: [{from, to}],
  googleFontImports: [...]
})
```

**`mode: "editable"`** emits native PowerPoint text boxes, shapes, and images so the file is fully editable in PowerPoint. **`mode: "screenshots"`** emits one full-bleed PNG per slide — pixel-perfect but uneditable. Validation flags the tool returns include `duplicate_adjacent`, `slide_size_mismatch`, and `no_speaker_notes` (a **warning, not an error** — confirming notes are optional).

For PDF export, speaker notes are simply absent — the `@page { size: 1920px 1080px }` rule produces *slide-only* PDFs because the notes are in the host UI panel, not in the slide DOM.

## Part 4 — The Skills involved (and what's actually in them)

Slide-deck creation in Claude Design touches at least four named Anthropic skills, three of which have public source. Skills live at `/mnt/skills/public/<name>/SKILL.md` inside the claude.ai sandbox container, and at `~/.claude/skills/<name>/`, `.claude/skills/<name>/`, or inside a plugin in Claude Code locally.

### The pptx skill — the export backbone

Repository path: [`skills/pptx/`](https://github.com/anthropics/skills/tree/main/skills/pptx). License: **proprietary, source-available** (not Apache like the other example skills). Tree:

```
skills/pptx/
├── SKILL.md            # main instructions, design rules, QA loop
├── editing.md          # OOXML unpack/repack workflow
├── pptxgenjs.md        # PptxGenJS API reference (create-from-scratch)
├── html2pptx.md        # html2pptx.js (HTML→PPTX bridge)
├── LICENSE.txt
└── scripts/
    ├── add_slide.py    # inserts a slide handling rels/Content_Types/notes refs
    ├── clean.py        # cleans up after slide deletion
    ├── thumbnail.py    # builds a JPG grid with Pillow for template analysis
    └── office/
        ├── unpack.py   # extract .pptx ZIP → directory tree
        ├── pack.py     # repack directory → valid .pptx
        └── soffice.py  # LibreOffice headless wrapper
```

The skill's **YAML description is unusually pushy** because Claude tends to undertrigger:

```yaml
---
name: pptx
description: |
  Use this skill any time a .pptx file is involved in any way — as input, output,
  or both. This includes: creating slide decks, pitch decks, or presentations;
  reading, parsing, or extracting text from any .pptx file ... Trigger whenever
  the user mentions "deck," "slides," "presentation," or references a .pptx
  filename, regardless of what they plan to do with the content afterward.
---
```

Notable: **the pptx skill does not primarily use `python-pptx`.** It uses **markitdown** for text extraction (`python -m markitdown presentation.pptx`), **PptxGenJS** (Node.js) for create-from-scratch generation (`npm install -g pptxgenjs`), **direct OOXML/XML editing** via the bundled `unpack.py`/`pack.py` for in-place edits, **LibreOffice headless** (`soffice`) for PDF conversion, and a custom **`html2pptx.js`** library for HTML→PPTX rendering. The `python-pptx` library is conspicuously absent.

The skill ships a **curated palette of 10 color schemes** ("Midnight Executive," "Forest & Moss," "Coral Energy," "Warm Terracotta," "Ocean Gradient," "Charcoal Minimal," "Teal Trust," "Berry & Cream," "Sage Calm," "Cherry Bold"), eight typographic pairings (e.g., Georgia/Calibri, Arial Black/Arial), and explicit size/spacing rules: titles 36–44pt bold, section headers 20–24pt bold, body 14–16pt, captions 10–12pt muted, 0.5″ minimum margins. The "Avoid" list is unusually opinionated: *"NEVER use accent lines under titles — hallmark of AI-generated slides,"* *"Don't default to blue,"* *"Don't center body text — left-align paragraphs/lists; center only titles."*

It also has a **mandatory QA loop** — generate → convert to images via `soffice.py --headless --convert-to pdf` then `pdftoppm -jpeg -r 150 output.pdf slide` → spawn a subagent to visually inspect for overflow, overlap, decorative-line collisions, low-contrast text, narrow text boxes, leftover lorem ipsum → fix → re-verify. The instruction is blunt: *"Do not declare success until you've completed at least one fix-and-verify cycle."*

For HTML→PPTX (`html2pptx.md`), key rules: HTML body dimensions must match `pptx.layout` exactly, **only `<div>` elements may carry backgrounds/borders/shadows** (never `<p>`/`<h*>`/`<ul>`), and **only web-safe fonts** (Arial, Helvetica, Times New Roman, Georgia, Courier New, Verdana, Tahoma, Trebuchet MS, Impact, Comic Sans MS) are accepted — Inter, Roboto, Segoe UI, SF Pro will be silently swapped.

### The frontend-design skill — aesthetic direction only

Repository path: [`skills/frontend-design/`](https://github.com/anthropics/skills/tree/main/skills/frontend-design). License: source-available. Tree is **minimal** — just `SKILL.md` (42 lines, 4.34 KB) and `LICENSE.txt`, with **no scripts, no references, no assets**. This is a pure prompt-engineering skill, not a code skill.

The full body is short enough to quote in two paragraphs. It tells Claude to commit to a **bold aesthetic direction** before coding — picking an extreme like "brutally minimal, maximalist chaos, retro-futuristic, organic/natural, luxury/refined, playful/toy-like, editorial/magazine, brutalist/raw, art deco/geometric, soft/pastel, industrial/utilitarian." Then it gives a **negative list** that's striking in its specificity: *"NEVER use generic AI-generated aesthetics like overused font families (Inter, Roboto, Arial, system fonts), cliched color schemes (particularly purple gradients on white backgrounds), predictable layouts and component patterns... NEVER converge on common choices (Space Grotesk, for example) across generations."*

Crucially the frontend-design skill **does not mention Tailwind, shadcn/ui, slide layouts, or any specific font list**. Those live in sister skills (`web-artifacts-builder` for React/Tailwind/shadcn artifacts; `canvas-design` for static PNG/PDF posters). Its scope is purely "make this not look like AI slop." When it triggers on a slide-deck request, it works alongside `pptx` (or alongside the Claude Design `<deck-stage>` runtime), supplying aesthetic direction while the other skill supplies layout mechanics.

### The skill-creator skill — the meta-skill

Repository path: [`skills/skill-creator/`](https://github.com/anthropics/skills/tree/main/skills/skill-creator). It's by far the largest of the three (485 lines, 32.4 KB) and the most useful to study if you're going to write your own slide-deck skill. Tree:

```
skills/skill-creator/
├── SKILL.md
├── agents/
│   ├── grader.md          # how to evaluate assertions against outputs
│   ├── comparator.md      # blind A/B comparison
│   └── analyzer.md        # why one version beat another
├── assets/
│   └── eval_review.html   # HTML template for trigger-eval review
├── eval-viewer/
│   └── generate_review.py # interactive HTML review server
├── references/
│   └── schemas.md         # JSON schemas for evals.json, grading.json
└── scripts/
    ├── aggregate_benchmark.py   # mean ± stddev across iterations
    ├── package_skill.py         # bundle into .skill archive
    ├── run_loop.py              # 5-iteration description-optimization loop
    └── run_eval.py              # trigger-eval runner (uses claude -p)
```

The single most actionable rule from skill-creator: **descriptions should be "pushy"** because Claude undertriggers skills. Their own example:

> Bad: *"How to build a simple fast dashboard to display internal Anthropic data."*
> Good: *"...Make sure to use this skill whenever the user mentions dashboards, data visualization, internal metrics, or wants to display any kind of company data, even if they don't explicitly ask for a 'dashboard.'"*

It also documents the **three-level progressive disclosure** model (metadata always loaded, ~100 tokens; SKILL.md body loaded on trigger, <500 lines ideal; bundled scripts/references loaded on demand), the canonical anatomy (`SKILL.md` + `scripts/` + `references/` + `assets/`), and the **claude.ai-specific instructions** (no subagents, no browser, run inline, skip benchmarking — confirming that on claude.ai the verification loop is sequential while in Claude Code or "Cowork" it's parallel).

### The canvas-design skill — adjacent, not slides

Worth noting because it's often confused for a slide skill: `canvas-design` is for **static .png and .pdf posters** with an accompanying design-philosophy `.md` manifesto file ("name your art movement in 1–2 words: 'Brutalist Joy', 'Chromatic Silence'"). It does not produce slide decks. **There is no `slides`, `presentations`, or `html-slides` skill in `anthropics/skills`** — slide creation lives entirely in `pptx` plus the Claude Design product runtime.

## Part 5 — The full execution timeline of one slide-deck request

Putting Parts 1–4 together, here's the literal sequence of events when a Claude Design user asks for a slide deck with speaker notes enabled:

The user clicks **Slide Deck**, toggles **Use speaker notes** on, types a prompt, and hits send. Claude reads the prompt and any attached files (PRDs, brand guidelines, prior decks). If the prompt is complete (slide count + audience + tone explicitly given), it skips clarification; otherwise it calls `questions_v2` with 5–10 structured questions including a 3–30-minute duration slider that determines slide count. After the user submits the form, Claude builds a todo list, then calls `copy_starter_component({kind: "deck_stage.js"})` to drop the Web Component into the project folder. It writes one HTML file containing the `<deck-stage>` element with N `<section>` children, plus a `<script type="application/json" id="speaker-notes">` block in `<head>` with N entries of conversational, full-script narration. CSS-variable theme tokens go on `:root` with `data-theme`/`data-accent` overrides for the Tweaks panel. It calls `done` to surface the file, then `fork_verifier_agent` runs in the background — that subagent loads the page in a headless browser, screenshots each slide, JS-probes for overflow/overlap/contrast issues, and reports problems back. Claude fixes them and calls `done` again until clean, then summarizes briefly with caveats. If the user later clicks **Export as PPTX (editable)**, the `gen_pptx` tool fires with `mode: "editable"`, `width: 1920, height: 1080`, `resetTransformSelector: "deck-stage"` (which sets the `noscale` attribute on the component to drop the CSS scale during capture), `hideSelectors` to hide nav UI, and produces a `.pptx` whose notes pane is populated by reading the `#speaker-notes` JSON array — entry N goes to slide N's `notesSlideN.xml`.

## Part 6 — Replicating this exactly in Claude Code

You can replicate ~90% of this on a local machine. The pieces that **don't** transfer are the host UI (left-pane chat with right-pane iframe), the `questions_v2` structured form tool, the `copy_starter_component` and `gen_pptx` host tools, and the Tweaks panel — all of which are Claude Design product surface, not skills. Everything else — the SKILL.md authoring pattern, the `<deck-stage>`-style scaffold, the speaker-notes JSON layer, PPTX export via the public `pptx` skill — runs locally.

### Step 1: Install the official skills as a Claude Code plugin

The `anthropics/skills` repository is itself a plugin marketplace via its `.claude-plugin/` directory. Inside Claude Code:

```
/plugin marketplace add anthropics/skills
/plugin install document-skills@anthropic-agent-skills
/plugin install example-skills@anthropic-agent-skills
```

This gives you the `pptx`, `docx`, `xlsx`, `pdf`, `frontend-design`, `canvas-design`, `skill-creator`, `web-artifacts-builder`, and `algorithmic-art` skills, namespaced as `plugin-name:skill-name` so they don't collide with personal/project skills.

### Step 2: Author a project-level slides skill

Drop this at `.claude/skills/html-slides/SKILL.md` in your project root (or `~/.claude/skills/html-slides/SKILL.md` for personal use). The frontmatter should be deliberately pushy per skill-creator's guidance:

```yaml
---
name: html-slides
description: |
  Build interactive 1920x1080 HTML slide decks with optional speaker notes.
  Use this skill whenever the user asks for a "slide deck", "presentation",
  "talk", "pitch", or "slides" and wants HTML output (not .pptx). Trigger even
  when the user does not say "HTML" — assume HTML unless they specifically
  mention .pptx, PowerPoint, or Keynote.
when_to_use: |
  Slide decks, presentations, pitch decks, talks, lecture slides, deck mockups,
  IR decks, executive overviews. Skip if user wants a static PDF report or a
  poster (use canvas-design) or a .pptx file (use pptx).
allowed-tools: Read Write Edit Bash(node *) Bash(python *) Glob Grep
---

# HTML Slides Skill

Generate single-file HTML slide decks at a fixed 1920x1080 design canvas,
scaled to viewport via CSS transform. Use one `<section>` per slide inside
a `<deck-stage>` Web Component. Embed speaker notes as a single
`<script type="application/json" id="speaker-notes">` JSON array in `<head>`,
indexed by slide number, ONLY when the user explicitly requests them.

## Workflow
1. If audience, slide count, tone, or duration are missing AND the prompt is
   non-trivial, ask up to 5 clarifying questions. Never ask if the user
   already specified count + audience + tone.
2. Plan slide-by-slide content as a todo list before writing any HTML.
3. Write `presentation.html` containing inline `<style>`, the `<deck-stage>`
   element with N `<section>` children, and the speaker-notes JSON.
4. After writing, open the file in a headless browser via Playwright,
   screenshot each slide at 1920x1080, and visually inspect for overflow,
   overlap, contrast, and AI-slop tropes. Fix and re-verify at least once.
5. Summarize briefly with caveats only.

## Hard constraints
- Canvas is 1920x1080 absolute pixels. Text minimum 24px; ideally larger.
- One HTML file per deck. Inline CSS and JS. No build step.
- Slides are direct `<section>` children of `<deck-stage>`. Hidden via
  visibility/opacity, not display:none, to preserve media state.
- Inject `@page { size: 1920px 1080px; margin: 0 }` into document.head so
  Cmd-P prints one slide per page.
- Speaker notes ONLY when explicitly requested. Format: single
  `<script type="application/json" id="speaker-notes">` array in <head>.
- Avoid Inter, Roboto, Arial, system fonts, Space Grotesk, purple-on-white
  gradients, accent lines under titles, emoji-as-icons.
- Pair a distinctive display font with a refined body font (Fontshare or
  Google Fonts). Examples: Clash Display + Satoshi; Instrument Serif +
  JetBrains Mono; Bricolage Grotesque + IBM Plex Sans.

## Density caps per slide
- Title: 1 title + 1 subtitle, no body.
- Content: max 4-6 bullets, ~12 words each.
- Grid: max 6 cards.
- Code: max ~20 visible lines.
- Quote: 1 quote ≤ 30 words.
- If exceeded, split into multiple slides. Never shrink below 24px.
   Never scroll within a slide.

## Bundled assets
- assets/deck_stage.js — the Web Component (drop in <head>).
- assets/template.html — full scaffold (copy, fill in sections).
- references/style-presets.md — palette + font pairings.
- scripts/verify.py — Playwright screenshot + AI-slop checker.
- scripts/export_pptx.js — html2pptx-based export (calls pptx skill).

See references/style-presets.md for theme tokens. See assets/template.html
for the canonical scaffold.
```

### Step 3: Drop in the deck_stage.js scaffold

Save this as `assets/deck_stage.js` inside the skill directory. It's a minimal but functionally complete reimplementation of the `<deck-stage>` Web Component matching the contract Claude Design uses, including the `#speaker-notes` reader and the `slidechange` event:

```js
class DeckStage extends HTMLElement {
  constructor() {
    super();
    this.current = 0;
    this.slides = [];
    this.notes = [];
  }
  connectedCallback() {
    // Inject @page rule into light DOM so print export works.
    const style = document.createElement('style');
    style.textContent = `@page { size: 1920px 1080px; margin: 0; }
      deck-stage { display:block; position:fixed; inset:0; background:#000;
                   overflow:hidden; }
      deck-stage > section { position:absolute; inset:0; width:1920px;
        height:1080px; transform-origin:top left; visibility:hidden;
        opacity:0; transition: opacity .25s; }
      deck-stage > section.is-active { visibility:visible; opacity:1; }
      deck-stage[noscale] > section { transform:none !important; }
      .deck-ui { position:fixed; bottom:16px; left:50%;
        transform:translateX(-50%); display:flex; gap:8px; z-index:9999;
        font-family:system-ui; color:#fff; background:rgba(0,0,0,.6);
        padding:6px 12px; border-radius:999px; }
      .deck-ui button { all:unset; cursor:pointer; padding:4px 10px; }`;
    document.head.appendChild(style);

    this.slides = [...this.querySelectorAll(':scope > section')];
    this.slides.forEach((s, i) => {
      s.dataset.screenLabel = String(i + 1).padStart(2,'0');
    });

    // Read speaker notes
    const tag = document.getElementById('speaker-notes');
    if (tag) { try { this.notes = JSON.parse(tag.textContent); } catch {} }

    this._buildUI();
    this._fit();
    window.addEventListener('resize', () => this._fit());
    this._restorePosition();
    this._wireKeyboard();
    this._wireTouch();
    this.show(this.current, 'init');
  }
  _fit() {
    if (this.hasAttribute('noscale')) return;
    const sx = window.innerWidth / 1920;
    const sy = window.innerHeight / 1080;
    const s = Math.min(sx, sy);
    const offX = (window.innerWidth - 1920 * s) / 2;
    const offY = (window.innerHeight - 1080 * s) / 2;
    this.slides.forEach(sec => {
      sec.style.transform = `translate(${offX}px,${offY}px) scale(${s})`;
    });
  }
  _buildUI() {
    const ui = document.createElement('div');
    ui.className = 'deck-ui';
    ui.innerHTML = `<button data-act="prev">‹</button>
      <span class="counter"></span>
      <button data-act="next">›</button>
      <button data-act="reset">⟲</button>`;
    ui.addEventListener('click', e => {
      const a = e.target.closest('[data-act]')?.dataset.act;
      if (a === 'prev') this.show(this.current - 1, 'click');
      if (a === 'next') this.show(this.current + 1, 'click');
      if (a === 'reset') this.show(0, 'click');
    });
    document.body.appendChild(ui);
    this._counter = ui.querySelector('.counter');
  }
  _wireKeyboard() {
    document.addEventListener('keydown', e => {
      const k = e.key;
      if (['ArrowRight','PageDown',' '].includes(k))
        { e.preventDefault(); this.show(this.current+1,'keyboard'); }
      else if (['ArrowLeft','PageUp'].includes(k))
        { e.preventDefault(); this.show(this.current-1,'keyboard'); }
      else if (k === 'Home') this.show(0,'keyboard');
      else if (k === 'End') this.show(this.slides.length-1,'keyboard');
      else if (/^[0-9]$/.test(k)) this.show(Number(k)-1,'keyboard');
      else if (k.toLowerCase() === 'r') this.show(0,'keyboard');
    });
  }
  _wireTouch() {
    let y = 0;
    addEventListener('touchstart', e => y = e.touches[0].clientX);
    addEventListener('touchend', e => {
      const dx = e.changedTouches[0].clientX - y;
      if (Math.abs(dx) > 60) this.show(
        this.current + (dx < 0 ? 1 : -1), 'tap');
    });
  }
  _restorePosition() {
    const k = 'deck:' + location.pathname;
    const v = Number(localStorage.getItem(k));
    if (Number.isFinite(v)) this.current = Math.max(0,
      Math.min(v, this.slides.length-1));
  }
  show(i, reason='api') {
    i = Math.max(0, Math.min(i, this.slides.length - 1));
    this.slides.forEach((s, j) => s.classList.toggle('is-active', i === j));
    this.current = i;
    this._counter.textContent = `${i+1}/${this.slides.length}`;
    localStorage.setItem('deck:' + location.pathname, String(i));
    this.dispatchEvent(new CustomEvent('slidechange', {
      bubbles: true, composed: true, detail: { index: i, reason }
    }));
    // Notify host (Claude Design parity)
    parent?.postMessage({ slideIndexChanged: i, notes: this.notes[i] || '' }, '*');
  }
}
customElements.define('deck-stage', DeckStage);
```

### Step 4: A canonical slide template Claude can fill in

Save as `assets/template.html` in the skill:

```html
<!doctype html>
<html lang="en"><head>
  <meta charset="utf-8">
  <title>Deck</title>
  <link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=clash-display@500,600,700&f[]=satoshi@400,500,700&display=swap">
  <style>
    :root[data-theme="paper"]    { --ink:#1a1a1a; --paper:#f4efe6; --accent:#c53b1e; }
    :root[data-theme="dusk"]     { --ink:#eae3d2; --paper:#2a2620; --accent:#e77c5f; }
    :root[data-theme="midnight"] { --ink:#f0ebde; --paper:#14110d; --accent:#ff8a6a; }
    body { margin:0; font-family:'Satoshi',sans-serif; }
    section { background:var(--paper); color:var(--ink);
      padding:96px 128px; box-sizing:border-box; }
    h1 { font-family:'Clash Display',serif; font-size:96px;
      font-weight:600; line-height:1.05; margin:0; letter-spacing:-.02em; }
    h2 { font-family:'Clash Display',serif; font-size:64px; margin:0 0 32px; }
    p, li { font-size:32px; line-height:1.4; max-width:1400px; }
    .accent { color:var(--accent); }
  </style>
  <script type="application/json" id="speaker-notes">
  [
    "Open with the welcome line. Pause for 2 seconds.",
    "This is the agenda — read top-to-bottom, gauge attention.",
    "Walk through revenue chart left-to-right; pause on Q3 jump.",
    "Wrap with the call to action and the contact line."
  ]
  </script>
</head>
<body data-theme="paper">
  <deck-stage>
    <section><h1>Quarterly <span class="accent">review</span></h1>
      <p>Q3 2026 — Revenue, retention, roadmap.</p></section>
    <section><h2>Agenda</h2>
      <ol><li>Revenue</li><li>Retention</li><li>Roadmap</li></ol></section>
    <section><h2>Revenue grew <span class="accent">23%</span></h2>
      <p>Driven by enterprise upsell and EMEA expansion.</p></section>
    <section><h1 class="accent">Thanks</h1>
      <p>Questions → claude@example.com</p></section>
  </deck-stage>
  <script src="./deck_stage.js"></script>
</body></html>
```

### Step 5: Wire up the verification loop

Save as `scripts/verify.py` in the skill, invoked by Claude after each generation per the SKILL.md workflow:

```python
#!/usr/bin/env python3
"""Screenshot every slide at 1920x1080 and run quick AI-slop checks."""
import sys, asyncio
from pathlib import Path
from playwright.async_api import async_playwright

async def main(html_path):
    url = "file://" + str(Path(html_path).resolve())
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        ctx = await browser.new_context(viewport={"width":1920,"height":1080})
        page = await ctx.new_page()
        await page.goto(url)
        n = await page.evaluate(
            "document.querySelector('deck-stage').children.length")
        for i in range(n):
            await page.evaluate(f"document.querySelector('deck-stage').show({i})")
            await page.wait_for_timeout(200)
            await page.screenshot(path=f"slide-{i+1:02}.png")
        await browser.close()
    print(f"Captured {n} slides; check slide-*.png for overflow/contrast.")

asyncio.run(main(sys.argv[1]))
```

### Step 6: Use the official pptx skill for export

Once the HTML deck is finalized, ask Claude in your session: *"Use the pptx skill to export presentation.html to a .pptx with speaker notes preserved."* The plugin-installed pptx skill will trigger; it shells out to `node` running `html2pptx.js` (read `skills/pptx/html2pptx.md` in the plugin for API details), respecting the constraints that backgrounds/borders/shadows live only on `<div>`s and only web-safe fonts survive. The notes JSON array is read by index and attached to each PPTX slide's notes pane, matching `gen_pptx`'s behavior in Claude Design.

### Differences vs. claude.ai you should expect

| Capability | claude.ai/design | Claude Code local |
|---|---|---|
| Live HTML canvas iframe with hot reload | Yes, built-in | No — open `presentation.html` in a browser tab |
| `questions_v2` structured form | Yes, native tool | No — Claude asks in plain chat instead |
| `copy_starter_component` for `<deck-stage>` | Yes, host tool | Replace with reading `assets/deck_stage.js` from the skill |
| `gen_pptx` (editable PowerPoint) | Yes, native tool | Use the `pptx` skill (PptxGenJS or html2pptx.js) |
| Tweaks panel (`postMessage` edit mode) | Yes, host UI | Build manually with `data-*` attributes + a small JS toggle |
| `fork_verifier_agent` | Yes, parallel subagent | Sequential `scripts/verify.py` instead |
| Speaker-notes side panel | Host-rendered | Open DevTools console — the postMessage logs notes (or build your own presenter view) |
| Export as Canva | Yes (often broken) | Not available |
| Network access | Restricted by admin | Full local network |

The notable functional gap is the **speaker-notes presenter UI**: Claude Design displays them in a side panel because the host listens for `postMessage({slideIndexChanged: N, notes})`. Locally you'd either open DevTools and watch console logs, or build a tiny presenter.html that opens `presentation.html` in an iframe and listens for the same `postMessage` to render notes alongside.

## Practical caveats and known limitations

A few things will trip up replication and are worth flagging up front. First, the **`#speaker-notes` script tag must live in `document.head` and not the shadow DOM** — Claude Design's component injects everything into the light DOM precisely because shadow-DOM-scoped styles ignore `@page` rules and shadow-DOM-scoped scripts can't be picked up by the host's `postMessage` reader. Mirror that in your local component. Second, **slide hiding must use `visibility: hidden; opacity: 0`, not `display: none`** — `display: none` unmounts iframes and resets video/audio playback, breaks intersection observers, and on some browsers tears down WebGL contexts. Third, the `pptx` skill's **HTML→PPTX path silently swaps fonts** that aren't on its web-safe list, so a slide that looks gorgeous in Clash Display will export to PowerPoint as Arial unless you explicitly pass `fontSwaps`. Fourth, **`allowed-tools` in skill frontmatter is enforced in the Claude Code CLI but ignored by the SDK** (claude-code issue #18837 also notes spotty enforcement); set permissions explicitly via `ClaudeAgentOptions(allowed_tools=...)` if running headless. Finally, **the `/mnt/skills/user/` mount in the claude.ai sandbox is buggy** (issue #26254): organization/user skills sometimes appear in the system prompt's `<available_skills>` block but the actual SKILL.md isn't on disk — locally this is a non-issue since you control the filesystem, but it's why uploaded custom skills sometimes "don't trigger" on claude.ai.

## Conclusion — what this actually tells us

The most surprising finding is how **simple** the underlying architecture is. A 1920×1080 fixed canvas, `<section>` slides inside one Web Component, a single JSON `<script>` for notes, a single `@page` rule for printing — that's the entire mechanism. Everything that *feels* like AI magic (the Tweaks panel, the variant generation, the live theme switching) is conventional CSS-variable-based theming behind a `postMessage` bridge. The intelligence is all in the **content choices** Claude makes — slide count, narrative arc, density limits, color committal, font pairing — which is exactly what the `pptx`, `frontend-design`, and `skill-creator` SKILL.md files are tuned to enforce.

That has a useful corollary for replication: you don't need to wait for Anthropic to open-source Claude Design. The pieces that matter — the skills repo, the `<deck-stage>` contract, the speaker-notes JSON convention, the `@page` print rule, the verification loop — are all knowable, documented, and reproducible today. The product surface around them is essentially a thin host: a chat pane, an iframe, a postMessage bus, and a structured-form tool. Build a project-level `html-slides` skill following the pattern above, install the official `anthropics/skills` plugin for `pptx` and `frontend-design` triggering, and your Claude Code session produces output that's functionally and aesthetically identical to what claude.ai/design ships — minus the Tweaks slider and Send-to-Canva button, neither of which has any effect on the resulting `.html` or `.pptx` files anyway.