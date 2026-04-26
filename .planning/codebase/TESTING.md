# Testing Patterns

**Analysis Date:** 2026-04-26

## Test Framework

**Runner:**
- Not detected. There is no Jest, Vitest, Mocha, pytest, or unittest configuration in this repo. `package.json` exposes only `doctor`, `verify`, and `export` scripts — no `test` script.
- Do not introduce a JS test runner without first updating `package.json`, `scripts/doctor.sh`, and this document. The repo's verification model is intentionally a black-box headless-browser check, not unit tests.

**Assertion Library:**
- Not applicable. Verification asserts via DOM probes and a JSON pass/fail report (`scripts/verify.py`), not assertion library calls.

**Run Commands:**
```bash
npm run doctor                                  # Environment check
npm run verify -- output/<slug>/presentation.html   # Headless verification of a deck
python3 scripts/verify.py output/<slug>/presentation.html   # Same, direct
scripts/doctor.sh                               # Environment check (direct)
```

`npm run verify` requires the deck path as an argument — `npm` forwards args after `--`. Exits `0` on PASS, `1` on FAIL, `2` on missing/invalid input.

## Verification Model

This repo replaces a unit-test suite with **three layers of verification** for the only thing that matters here: a slide deck looks right, runs without console errors, and exports correctly.

### Layer 1 — `scripts/doctor.sh` (environment)

Run before anything else. Reports presence/version of every dependency the workflow needs and prints exact install hints for what is missing. Checks:
- `node`, `npm`, `python3`, `pip3`
- Python `playwright` module + downloaded Chromium browser
- Node `pptxgenjs` and `playwright` packages (local `node_modules/` or global)
- Python `markitdown` and `soffice` (for the vendored `pptx` skill)
- Repo files: `assets/deck-stage.js`, `assets/template.html`, `assets/viewer.html`, `assets/style-presets.md`, `.claude/commands/deck.md`, `.claude/agents/slide-verifier.md`, `.claude/skills/pptx/SKILL.md`, `.claude/skills/frontend-design/SKILL.md`

Exit: `0` if all checks pass, `1` if anything is missing.

### Layer 2 — `scripts/verify.py` (automated headless QC)

Loads the deck in headless Chromium at 1920×1080, screenshots every slide, captures console messages, and runs DOM probes. Required after every deck generation/edit; the `/deck` command refuses to declare done until this passes.

Probes performed (see `PROBE_JS` in `scripts/verify.py`):
- `<deck-stage>` element exists
- Slide count > 0
- Speaker-notes JSON parses AND its length equals slide count
- No slide has `scrollWidth > clientWidth` or `scrollHeight > clientHeight` (text overflow)
- No body text element (`p`, `li`, `span`, `div` leaf) renders below 24px
- No empty slides

Outputs:
- `<deck-dir>/screenshots/slide-NN.png` — one per slide
- `<deck-dir>/screenshots/_report.json` — structured findings
- Human-readable summary on stdout

Status is `PASS` only if ALL of these are clean: deck-stage present, slide count > 0, zero console errors, no overflow, speaker-notes JSON parses with matching count, no empty slides.

Example PASS report (`output/repo-intro/screenshots/_report.json`):
```json
{
  "deck": "output/repo-intro/presentation.html",
  "probe": {
    "has_deck_stage": true,
    "slide_count": 8,
    "speaker_notes_count": 8,
    "speaker_notes_error": null,
    "overflow_slides": [],
    "small_text_slides": [],
    "empty_slides": []
  },
  "console_errors": [],
  "status": "PASS",
  "fail_reasons": []
}
```

### Layer 3 — `slide-verifier` subagent (visual QC)

Defined in `.claude/agents/slide-verifier.md`. Spawned by the `/deck` command after layer 2 passes. The agent:
1. Re-runs `python3 scripts/verify.py <deck-path>` and reads `_report.json`.
2. Reads the first, middle, and last screenshot via the `Read` tool (multimodal PNG view).
3. Spot-checks for AI-slop tropes the script cannot detect: Inter/Roboto/Arial fonts, purple-on-white gradients, centered body paragraphs, generic icons, accent lines under titles, "Lorem ipsum", overlapping elements, off-canvas text, low contrast.
4. Returns a structured `VERIFIER REPORT` with `STATUS: PASS | FAIL` and a numbered issues list (slide N + suggested fix).

A deck is shippable only when both layer 2 (DOM/script) and layer 3 (visual + slop) pass.

## Test File Organization

**Location:**
- Not applicable. There are no `*.test.*`, `*.spec.*`, or `test_*.py` files in the repo.
- Verification artefacts (screenshots + JSON report) live next to the deck under `output/<slug>/screenshots/`. Do not commit `output/` — `.gitignore` excludes it.

**Naming:**
- Screenshots: `slide-NN.png` (`scripts/verify.py`) and `export-NN.png` (`scripts/export_pptx.mjs`), zero-padded to 2 digits.
- Report: `_report.json` (underscore prefix to sort it above the screenshots in directory listings).

**Structure:**
```
output/<slug>/
├── presentation.html         # the deck
├── deck-stage.js             # copied from assets/ for self-containment
└── screenshots/
    ├── _report.json          # verifier output
    ├── slide-01.png          # one PNG per slide (verify.py)
    ├── slide-02.png
    └── export-01.png         # exporter PNGs (export_pptx.mjs)
```

## Mocking

**Framework:** None.

**Patterns:**
- Verification runs against the real deck file in real headless Chromium. Do not mock the browser, the deck DOM, or the file system.
- Speaker-notes parsing in `scripts/export_pptx.mjs` reads the HTML file directly with a regex (cheaper than a Playwright eval). When you need quick read-side data outside the browser, prefer the same approach:
  ```js
  const html = readFileSync(deckPath, 'utf-8');
  const m = html.match(/<script[^>]*id=["']speaker-notes["'][^>]*>([\s\S]*?)<\/script>/i);
  if (m) { const arr = JSON.parse(m[1].trim()); /* ... */ }
  ```

**What to Mock:**
- Nothing. Side-effect-free helpers can be exercised by writing a temporary deck HTML and pointing the verifier at it.

**What NOT to Mock:**
- Chromium / Playwright. The whole point of the verifier is real-browser layout truth.
- The deck HTML. Always test against actual files in `output/`.

## Fixtures and Factories

**Test Data:**
- Use `output/repo-intro/presentation.html` as the canonical reference deck. It passes all probes (8 slides, 8 speaker notes, zero errors) and is the closest thing to a fixture in this repo.
- For new verifier features, generate a minimal deck from `assets/template.html`, write it under `output/<slug>/`, and run `scripts/verify.py` against it.

**Location:**
- `output/<slug>/` for generated decks (gitignored).
- `assets/template.html` is the canonical scaffold — treat it as the seed fixture for any deck-shape test.

## Coverage

**Requirements:** None enforced. There is no coverage tool, threshold, or report.

**View Coverage:**
- Not applicable.

## Test Types

**Unit Tests:**
- Not used. The codebase is small enough (one Web Component, one verifier script, one exporter, one host UI) that black-box verification is the chosen substitute.

**Integration Tests:**
- `scripts/verify.py` IS the integration test — it loads a real deck in a real browser and asserts on real DOM. Re-use it; do not write parallel integration suites.

**E2E Tests:**
- The full pipeline (generate → verify → export PPTX) is exercised manually via `/deck` and the slide-verifier subagent. There is no automated end-to-end harness.

**Manual Browser Checks:**
- Open the deck directly: `open output/<slug>/presentation.html` — keyboard nav (←/→/Space/PgUp/PgDn/Home/End/R/0–9), the bottom overlay, and `@media print` (Cmd+P → Save as PDF) all need a real browser to verify.
- Open the presenter view: `open "assets/viewer.html?deck=../output/<slug>/presentation.html"` — confirms speaker-notes wiring (`postMessage({slideIndexChanged: N})`) and the Tweaks bridge.
- Open the design prototype: `open design/app.html` — confirms the host-UI mock still loads under in-browser Babel.

## Common Patterns

**Adding a New Probe to `scripts/verify.py`:**
1. Add the check inside `PROBE_JS` (the inline JS string evaluated in the page). Push findings into a new key on the `out` object.
2. Add a corresponding `if probe.get("your_key"): fails.append(...)` branch in `verify()` to influence pass/fail.
3. Add a one-line summary to the stdout block at the bottom of `verify()` so humans see it without opening the JSON.
4. Run against `output/repo-intro/presentation.html` to confirm a known-good deck still passes.

**Async Verification Pattern (Python):**
```python
async with async_playwright() as p:
    browser = await p.chromium.launch()
    ctx = await browser.new_context(viewport={"width": 1920, "height": 1080})
    page = await ctx.new_page()
    page.on("console", lambda msg: console_messages.append({"type": msg.type, "text": msg.text}))
    page.on("pageerror", lambda exc: page_errors.append(str(exc)))
    await page.goto(url, wait_until="networkidle")
    await page.wait_for_timeout(400)
    probe = await page.evaluate(PROBE_JS)
    # ... per-slide screenshot loop ...
    await browser.close()
```
Always: `viewport=1920×1080`, `wait_until="networkidle"`, a small `wait_for_timeout` after navigation and after each slide change, and explicit `console`/`pageerror` listeners.

**Error Surface Pattern:**
```python
if not deck_path.exists():
    print(f"ERROR: {deck_path} does not exist", file=sys.stderr)
    sys.exit(2)
```
Use exit `2` for input/usage errors, `1` for verification failures, `0` for PASS. The `/deck` workflow and CI-style scripts depend on these codes.

## CI / Pre-commit

- Not detected. There is no GitHub Actions workflow, no `.husky/`, no `lint-staged`, no pre-commit hooks. Verification is invoked manually by the human or by the `/deck` command's slide-verifier subagent step.

---

*Testing analysis: 2026-04-26*
