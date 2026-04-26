# Codebase Concerns

**Analysis Date:** 2026-04-26

This audit covers the deck-generation pipeline (`scripts/`, `assets/`, `.claude/commands/deck.md`, `.claude/agents/slide-verifier.md`), the prototype shell in `design/`, the workflow docs in `docs/`, and the `package.json` dependency surface. Concerns are tagged **High / Medium / Low** by impact on the core promise: a 1920×1080 deck the user can present, export to PPTX with notes attached, and trust to look the same in the browser as on the slide stage.

---

## Tech Debt

### Editable PPTX export is a stub (Medium)

- Issue: `scripts/export_pptx.mjs` advertises `editable` mode but rejects it with a console message that says "use the vendored `pptx` skill" (`scripts/export_pptx.mjs:48-56`). README and `deck.md` Step 8 also tell users editable export is delegated to a skill. There is no programmatic glue — a user/automation calling `node scripts/export_pptx.mjs <deck> editable` exits 0 with only a print to stderr, which looks like success.
- Files: `scripts/export_pptx.mjs`, `README.md`, `.claude/commands/deck.md`
- Impact: Calling the script `editable` mode silently produces no PPTX; CI / scripts that don't read stderr will think the export succeeded.
- Fix approach: Either (a) exit non-zero with a clearer machine-readable error and rename the stub to `--mode=editable-skill-required`, or (b) shell out to the `pptx` skill from the script. (a) is cheaper.

### `design/` prototype is mounted as React-via-CDN with `@babel/standalone` in the browser (Medium)

- Issue: `design/app.html` loads React 18, ReactDOM, and Babel standalone from `unpkg.com` (`design/app.html:8-10`) and the `design/components/*.jsx` files are run untranspiled in the page. There is no build, no module bundling, and no offline path. The PRD (`docs/PRD.md`) names this folder explicitly as "visual prototype for the app shell, useful for broad layout direction only" — but the file is checked in alongside production assets with no marker (no `prototype/`, no `experimental/`).
- Files: `design/app.html`, `design/app.jsx`, `design/components/*.jsx`
- Impact: Confuses anyone walking the repo — they may think `design/` is the desktop app target. Loading from `unpkg` also breaks the prototype offline and ties it to specific CDN-hosted versions with SRI hashes that will need rotating.
- Fix approach: Move `design/` to `design/prototype/` (or add a `README.md` flagging it as throwaway). When the Electron PRD work begins, build a real bundle.

### Speaker-notes script-tag extraction uses regex on raw HTML (Medium)

- Issue: `scripts/export_pptx.mjs:69-77` parses the deck file as a string and does a regex match for `<script id="speaker-notes">…</script>`. This avoids spinning Playwright twice but is fragile under: (a) script tags split across attributes in unusual order (handled — pattern uses `[^>]*`), (b) `</script>` literally appearing inside a JSON string (e.g., a note quoting JS), (c) HTML comments wrapping the script tag, (d) future authors adding multiple script tags with that id.
- Files: `scripts/export_pptx.mjs`
- Impact: A single edge-case author note could break notes export silently — only a `[warn]` is logged. The PPTX still ships, but with no notes.
- Fix approach: After Playwright is already launched (it is, for screenshots), evaluate `document.getElementById('speaker-notes').textContent` in the page and parse — same as `assets/deck-stage.js:452-462` and `scripts/verify.py:50-58`. Single source of truth.

### `template.html` ships the speaker-notes block by default (Low)

- Issue: `assets/template.html:23-30` includes a `#speaker-notes` JSON example. `.claude/commands/deck.md:54-55` and `:147-149` tell Claude to delete the block when notes are off. Relying on the agent to remember to strip a block from a copied scaffold is a recurring slip-hazard.
- Files: `assets/template.html`, `.claude/commands/deck.md`
- Impact: Decks generated with notes-off may still ship a stale 4-entry example notes block with mismatched count vs. real slide count. The verifier (`scripts/verify.py:168-171`) catches the count mismatch, but only after the deck is open in the browser.
- Fix approach: Move the example notes block to a comment that authors (Claude) uncomment when notes are on, or split `template.html` into `template.html` and `template-with-notes.html`.

### Doctor only checks for `pip3` Python deps; PRD calls for `uv` migration (Medium)

- Issue: `scripts/doctor.sh:80,113,148` instructs users to `pip3 install playwright markitdown`. `docs/PRD.md:189-210` (v1 success criteria) explicitly requires the doctor to switch to `uv` + `pyproject.toml` + `.venv`. There's no `pyproject.toml`, `uv.lock`, or `.venv/` in the repo today.
- Files: `scripts/doctor.sh`, `docs/PRD.md`
- Impact: PRD/code drift — the PRD's "v1 done" criteria includes work that is not started. Anyone trying to bootstrap today gets a global pip3 install with no version pinning.
- Fix approach: Add `pyproject.toml` declaring `playwright` and `markitdown` versions, add `uv.lock`, rewrite `doctor.sh` checks to `uv run python -c "import …"`. Update README install commands.

### `node_modules/` is checked into the repo tree (Low)

- Issue: `ls /Users/onlypaul/Workspace/claude-pptx-design/` shows `node_modules` at the repo root. There is no `.gitignore` visible at the root via the directory listing.
- Files: repo root
- Impact: If `node_modules` is committed, repo size balloons, lockfile becomes redundant, and contributors on a different OS pick up macOS-native binaries (`fsevents`).
- Fix approach: Verify `.gitignore` exists and lists `node_modules/`; if not, add it and `git rm -r --cached node_modules`.

---

## Known Bugs

### Verifier overflow probe forces every slide active in sequence but never restores the original active slide (Low)

- Symptoms: After `scripts/verify.py:62-93` runs the probe loop, the deck DOM is left with whichever slide was `data-deck-active` last (the final one). The screenshot loop afterward (`scripts/verify.py:130-140`) calls `stage.goTo(i)` per slide which re-applies the active state, so screenshots themselves are correct. However, **the speaker-notes broadcast**, `slidechange` event, and `localStorage` persistence inside `_applyIndex` (`assets/deck-stage.js:481-518`) are bypassed because the probe sets `data-deck-active` directly via `setAttribute`. If a deck listens on `slidechange` to mount per-slide React/D3, those mounts are out of sync during overflow measurement — overflow can be computed against an unmounted slide and report false negatives (e.g., missing overflow because the chart hasn't rendered yet).
- Files: `scripts/verify.py`, `assets/deck-stage.js`
- Trigger: Decks that lazily render per-slide content on `slidechange`.
- Workaround: Call `stage.goTo(i)` instead of toggling `data-deck-active` directly inside `PROBE_JS`.

### Verifier overflow threshold is too lenient and may pass clipped content (Low)

- Symptoms: `scripts/verify.py:71-72` flags overflow only when `scrollWidth - clientWidth > 2 || scrollHeight - clientHeight > 2`. Slides set `overflow: hidden` (`assets/deck-stage.js:96`). With overflow hidden, scrollWidth still measures content extent — so this check works for hidden overflow. **But** an inline `<section>` with `text-wrap: balance` and a long word that overflows by 1px (sub-pixel rounding at certain device pixel ratios) is missed.
- Files: `scripts/verify.py`
- Trigger: Long unbreakable words (URLs, email addresses, code identifiers) at near-edge widths.
- Workaround: Tighten the threshold to `> 0`, or add a separate "any text node clipped against slide bounds" check.

### `screenshots/` directory is reused across screenshot-mode export and verifier runs (Low)

- Symptoms: `scripts/verify.py:105` writes `screenshots/slide-NN.png`, while `scripts/export_pptx.mjs:111-125` writes `screenshots/export-NN.png` to the same folder. Filenames differ but the folder isn't cleaned between runs, so stale files from prior verifier runs (with a different slide count) remain. If the deck shrank from 12 → 8 slides, `slide-09.png`..`slide-12.png` linger and could be picked up by a future tool reading the directory listing.
- Files: `scripts/verify.py`, `scripts/export_pptx.mjs`
- Trigger: Iterative deck edits that change slide count.
- Workaround: Empty `screenshots/` (or remove just the matching prefix) at the top of each script run.

### `viewer.html` may silently fail to read speaker notes on `file://` origin (Low)

- Symptoms: `assets/viewer.html:131-139` reads `iframe.contentDocument.getElementById('speaker-notes')`. On `file://` in some browsers (Safari especially), the iframe's contentDocument access throws a SecurityError — the viewer falls back silently with `console.warn`. The `slideIndexChanged` postMessage still works for navigation, but the right-side notes pane stays empty.
- Files: `assets/viewer.html`
- Trigger: Open `viewer.html?deck=…` directly via `file://` in Safari with notes-on deck.
- Workaround: The deck can post `{type: 'speakerNotes', notes: [...]}` (already supported, `assets/viewer.html:158-161`) — but `assets/deck-stage.js` doesn't currently emit that fallback. Adding that emission in `_loadNotes` would close the gap.

### `viewer.html` `sendKey` synthetic events fail across origin boundaries (Low)

- Symptoms: `assets/viewer.html:180-185` constructs a `KeyboardEvent` and dispatches it on `iframe.contentDocument`. On `file://` cross-document this throws and is swallowed. Header buttons (Prev/Next) silently no-op. Comment in `viewer.html:198-204` already acknowledges this for fullscreen but doesn't fix the toolbar buttons.
- Files: `assets/viewer.html`
- Trigger: `file://` viewer + clicking toolbar Prev/Next instead of using keyboard inside the iframe.
- Workaround: Use `postToDeck({ type: 'navigate', dir: 'prev' })` and have `deck-stage.js` honor a `message` listener for nav. Today only the Tweaks bridge listens.

---

## Security Considerations

### Permissions allowlist is overly broad on `Bash(node scripts/*)` and `Bash(scripts/*.sh)` (Medium)

- Risk: `.claude/settings.json` allows `Bash(node scripts/*)`, `Bash(python3 scripts/*)`, `Bash(scripts/*.sh)`. Any script that lands in `scripts/` is auto-permitted. If an agent is tricked into writing `scripts/exfiltrate.sh`, it can immediately run it.
- Files: `.claude/settings.json`
- Current mitigation: `Write|Edit` paths go through GSD prompt/read/workflow guards.
- Recommendations: Pin to the explicit known scripts: `Bash(node scripts/export_pptx.mjs:*)`, `Bash(python3 scripts/verify.py:*)`, `Bash(scripts/doctor.sh)`. Drop the wildcard.

### CDN scripts in `design/app.html` use SRI but no version pinning policy (Low)

- Risk: `design/app.html:8-10` loads React/Babel from `unpkg.com` with `integrity` SRI hashes. SRI is correct, but if the prototype is ever shipped to a user, the network requirement plus implicit trust in unpkg is a real attack surface (DNS hijack, CDN takeover).
- Files: `design/app.html`
- Current mitigation: SRI hashes prevent silent tampering.
- Recommendations: For the prototype this is fine. For the desktop app the PRD defines, vendor React/Babel locally.

### `localStorage` Tweaks state is keyed by deck path with no schema validation (Low)

- Risk: `assets/viewer.html:170-176` reads/writes `__tweaks:<deckPath>` JSON in localStorage with no shape validation. If another page on the same origin (file://) writes a hostile blob there, the deck reads it back uncritically.
- Files: `assets/viewer.html`
- Current mitigation: Tweaks edits are merged into deck JSON only when the desktop-app PRD is implemented; today the viewer doesn't write back to disk.
- Recommendations: Schema-validate the merged object before writing to disk (when that path is built in v1).

### Deck `<script id="speaker-notes">` content is unescaped JSON in the deck HTML (Low)

- Risk: A user-provided note string containing `</script>` would prematurely close the JSON tag. The same risk exists everywhere the speaker-notes block is generated, including future automation that takes user-supplied note text.
- Files: `assets/template.html`, `.claude/commands/deck.md`, future generators
- Current mitigation: Notes today are author-written by Claude; unlikely to contain `</script>` accidentally.
- Recommendations: Document in `deck.md` that note strings must escape `</` to `<\/`. Better: have any generator that materializes notes JSON serialize through `JSON.stringify(notes).replace(/<\/script/gi, '<\\/script')`.

---

## Performance Bottlenecks

### `scripts/verify.py` waits 300ms per slide before screenshotting (Low)

- Problem: `scripts/verify.py:137` sleeps 300ms after each `goTo(i)`. For a 30-slide deck this adds ~9s.
- Files: `scripts/verify.py`
- Cause: Conservative wait for any per-slide animation/render.
- Improvement path: Use `page.wait_for_function(...)` against the `slidechange` event firing, or have `deck-stage.js` resolve a `dataset.deckReady` flag after layout.

### `scripts/export_pptx.mjs` waits 350ms per slide before screenshotting (Low)

- Problem: `scripts/export_pptx.mjs:121` sleeps 350ms per slide; 30-slide deck = ~10.5s.
- Files: `scripts/export_pptx.mjs`
- Cause: Same as above.
- Improvement path: Same — wait on a deck-emitted readiness signal.

### `pres.writeFile` writes synchronously inside an `await`; no streaming (Low)

- Problem: PptxGenJS holds all slide images in memory before writing. For decks with `deviceScaleFactor: 2` at 1920×1080, each PNG can be several MB; a 30-slide deck can hold 100+ MB in memory.
- Files: `scripts/export_pptx.mjs`
- Cause: PptxGenJS API.
- Improvement path: Acceptable for current scale; revisit only if users hit OOM.

---

## Fragile Areas

### Deck dimensions are encoded in three places (High)

- Files: `assets/deck-stage.js:52-53` (`DESIGN_W_DEFAULT = 1920; DESIGN_H_DEFAULT = 1080`), `assets/template.html:121` (`<deck-stage width="1920" height="1080">`), `scripts/export_pptx.mjs:29-33` (`SLIDE_W_PX = 1920; SLIDE_H_PX = 1080`), `scripts/verify.py:114` (`viewport={"width": 1920, "height": 1080}`), `.claude/commands/deck.md:8,131` ("1920×1080" hard-coded as the constraint).
- Why fragile: A user who authors a 16:10 or 4:3 deck (`<deck-stage width="2560" height="1600">`) will get a deck that screen-renders correctly (deck-stage reads its attributes) but the PPTX export forces 1920×1080 letterboxing/cropping, and the verifier screenshots at 1920×1080. There is no propagation from the `<deck-stage>` attributes to the export/verifier pipeline.
- Safe modification: When the deck attributes change, the screenshot pipeline must read them. Have `scripts/export_pptx.mjs` and `scripts/verify.py` evaluate `document.querySelector('deck-stage').getAttribute('width')|| 1920` and use that as the viewport + PPTX layout. Today they don't.
- Test coverage: None. No test asserts dimension parity.

### Font fallback in PPTX-screenshots mode is silent and reverses what the user authored (High)

- Files: `assets/template.html:16` (Fontshare CDN fonts: Clash Display + Satoshi), `assets/style-presets.md` (curated pairings), `scripts/export_pptx.mjs:88` (`waitUntil: 'networkidle'`).
- Why fragile: `networkidle` waits ~500ms after the last network request — this is usually enough for Fontshare CSS to settle. **But** if the fontshare CDN is slow or rate-limited, Chromium falls back to system fonts, screenshots that fallback, and the PPTX captures fallback fonts pixel-perfectly with no warning. README mentions this risk only for editable mode (`README.md:128-131`); the screenshots-mode risk is undocumented.
- Safe modification: Add `await page.evaluate(() => document.fonts.ready)` after `goto` in both `export_pptx.mjs` and `verify.py`. Optionally fail loudly if `document.fonts.check('48px "Clash Display"')` returns false.
- Test coverage: None.

### Slide enumeration filters by tag name in three places with subtly different rules (Medium)

- Files: `assets/deck-stage.js:413-419` (filters `TEMPLATE`, `SCRIPT`, `STYLE`), `scripts/verify.py:43-46` (filters `SCRIPT`, `STYLE`, `TEMPLATE`), `scripts/export_pptx.mjs:99-103` (filters `SCRIPT`, `STYLE`, `TEMPLATE`).
- Why fragile: All three currently agree, but they're independent. A user who slots a `<link>` tag or a `<noscript>` block under `<deck-stage>` gets it counted as a slide everywhere. A future filter change in deck-stage.js (e.g., also skip `<link>`) would diverge silently.
- Safe modification: Expose the slide list as a public method on `<deck-stage>` (`stage.slides` or `stage.querySlides()`) and have both scripts call it.
- Test coverage: None.

### Speaker-notes count mismatch is a verifier FAIL but the export script just `[warn]`s (Medium)

- Files: `scripts/verify.py:168-171` (FAIL on mismatch), `scripts/export_pptx.mjs:144-146` (warn only, exit 0).
- Why fragile: Exporting a deck that the verifier would have rejected is a contract violation. The export silently truncates extra notes or leaves slides without notes.
- Safe modification: Either share the validation logic (extract to a `scripts/_deck_audit.{mjs,py}` module) or make the exporter exit non-zero when count mismatches and the user passes `--strict`.
- Test coverage: None.

### `<deck-stage>` injects `@page` into the parent `document.head` (Medium)

- Files: `assets/deck-stage.js:392-404`.
- Why fragile: The component mutates `document.head` of the host page (necessary for `@page` to work). If two `<deck-stage>` instances exist on a page (unlikely but possible during the desktop app's iframed-many-decks scenario), they overwrite each other's `#deck-stage-print-page` rule. The last one to call `_syncPrintPageRule` wins.
- Safe modification: Scope the `<style id>` per `<deck-stage>` instance (e.g., random suffix) or guard against multiple instances.
- Test coverage: None.

### `slot.assignedElements` ordering depends on DOM order, but verifier and exporter use `stage.children` (Low)

- Files: `assets/deck-stage.js:413-419` (uses `slot.assignedElements({flatten: true})`), `scripts/verify.py:42-46` (uses `stage.children`), `scripts/export_pptx.mjs:99-103` (uses `stage.children`).
- Why fragile: For top-level slotted children with no nested `<slot>`, these match. But if anyone ever wraps slides (e.g., a `<div>` with nested slots inside `<deck-stage>`), the count diverges.
- Safe modification: Standardize on the deck-stage's own enumeration via a public API (see fragile area above).

---

## Scaling Limits

### Single-deck-per-folder convention conflates artifact and workspace (Low)

- Current capacity: One deck per `output/<slug>/` with sibling `screenshots/` and `presentation.html`.
- Limit: A user iterating produces a single `presentation.html` with no version history beyond git. The `screenshots/` directory is overwritten in place each verify run.
- Scaling path: Suffix screenshot folders with verifier run id (`screenshots/2026-04-26T12-00-00/`) when the user wants to compare verifier passes.

### Verifier and exporter both spawn full Chromium browsers serially (Low)

- Current capacity: Each script launches its own browser. For a build that wants both verify + export, that's ~2 cold starts.
- Limit: Roughly 1.5–2s overhead per browser launch.
- Scaling path: A combined `scripts/build.mjs` could launch one browser and run both verify + screenshot capture from it.

---

## Dependencies at Risk

### `playwright` floats on `^1.45.0` and the runtime requires a separate Chromium download (High)

- Risk: `package.json:14` pins `^1.45.0`. Major versions of Playwright periodically change their bundled Chromium revision; the user must re-run `playwright install chromium` after upgrades. The `package-lock.json` snapshot pins one specific minor, but a fresh checkout that ignores the lockfile (e.g., `npm install playwright@latest`) breaks the verifier until Chromium is re-downloaded.
- Impact: Deck verification breaks silently with errors like "browser was not downloaded" — `scripts/verify.py:23` only catches the import error, not the executable_path error.
- Migration plan: Pin to an exact Playwright version. Make `scripts/doctor.sh:83-91` part of the postinstall path (it already checks; should also auto-suggest the install command in error messages from `verify.py`).

### `pptxgenjs ^3.12.0` major-bump risk (Medium)

- Risk: `package.json:13` allows any 3.x. PptxGenJS has had layout API changes between minor versions (`defineLayout`, `addImage` parameter shapes). Specifically, the `LAYOUT_CUSTOM` → `pres.layout = 'CUSTOM'` flow in `scripts/export_pptx.mjs:131-134` is undocumented in some versions; the order of operations is brittle.
- Impact: A future minor could break `pres.layout = 'LAYOUT_CUSTOM'` followed by `defineLayout({name: 'CUSTOM', …})` followed by `pres.layout = 'CUSTOM'` (the script sets it twice). Output would be a garbled PPTX with the wrong slide size.
- Migration plan: Pin exact version, drop the redundant first `pres.layout = 'LAYOUT_CUSTOM'` line, and add a smoke test that opens the resulting PPTX with `unzip -p ... ppt/presentation.xml | grep sldSz` and asserts dimensions.

### Vendored skills (`pptx`, `frontend-design`, `skill-creator`) are a snapshot, not a submodule (Medium)

- Risk: README (`README.md:120-122`) calls these "vendored from anthropics/skills" with their own LICENSE.txt files. There is no version marker, no upstream-tracking note, and no submodule. Drift is invisible.
- Impact: Bug fixes upstream don't reach this repo unless someone manually copies them. The "editable PPTX" path explicitly delegates to the `pptx` skill; if that skill rots, editable export rots.
- Migration plan: Add a `.claude/skills/VENDORED.md` recording the upstream commit hash for each skill and a refresh script.

---

## Missing Critical Features

### No path propagation from deck dimensions to exporter/verifier (High)

- Problem: As noted in "Fragile Areas," dimensions are hardcoded to 1920×1080 in three places. Any deck that authors a different canvas size will produce a wrong-aspect PPTX and verifier screenshots.
- Blocks: Square (1080×1080) social decks, vertical (1080×1920) story decks, 16:10 (2560×1600) wider decks. The README and `deck.md` don't even mention the constraint is enforced by tooling.

### No CI / no automated test for the deck pipeline (Medium)

- Problem: There is no `tests/`, no `npm test` script, no GitHub Actions config. Every change to `deck-stage.js`, `verify.py`, or `export_pptx.mjs` is hand-tested.
- Blocks: Confidence in dependency upgrades, refactors, or PRD-driven rewrites. The verifier itself has no self-test (e.g., a fixture deck known to PASS, a fixture known to FAIL).

### No PRD (`docs/PRD.md`) → roadmap traceability (Low)

- Problem: PRD declares `uv` migration, Electron app, Tweaks edit-mode persistence as v1. None of those are tracked in code or in `.planning/`. Status line: `Status: draft · Owner: TBD · Last updated: 2026-04-26` (`docs/PRD.md:3`).
- Blocks: Knowing which PRD items are in flight vs. backlog.

---

## Test Coverage Gaps

### `scripts/verify.py` has no self-test (High)

- What's not tested: No fixture decks (one valid, one with overflow, one with bad notes JSON, one with too-small text) that exercise each FAIL branch in `scripts/verify.py:157-175`.
- Files: `scripts/verify.py`
- Risk: Regression in any verifier check (e.g., an off-by-one in the small-text threshold) ships without notice.
- Priority: High

### `scripts/export_pptx.mjs` has no smoke test (High)

- What's not tested: There is no script that runs the exporter against `assets/template.html` and unzips the resulting `.pptx` to assert (a) slide count, (b) slide dimensions in `ppt/presentation.xml`, (c) notes presence in `ppt/notesSlides/`.
- Files: `scripts/export_pptx.mjs`
- Risk: A PptxGenJS upgrade or a Playwright change breaks export; no one notices until a user exports a deck.
- Priority: High

### `<deck-stage>` Web Component has no test (Medium)

- What's not tested: 621 lines of component code with: keyboard handling, slot enumeration, slide labeling, localStorage persistence, fit-to-viewport scaling, print sheet injection, postMessage, slidechange CustomEvent. Zero unit tests.
- Files: `assets/deck-stage.js`
- Risk: Refactors could silently break presenter mode, viewer integration, or PPTX `noscale` capture.
- Priority: Medium

### `assets/viewer.html` Tweaks bridge has no test (Medium)

- What's not tested: postMessage protocol (`__edit_mode_available`, `__activate_edit_mode`, `__deactivate_edit_mode`, `__edit_mode_set_keys`) between viewer and a deck.
- Files: `assets/viewer.html`
- Risk: PRD's v1 Tweaks-write-back-to-disk feature is built on top of this protocol with no tests for the existing surface.
- Priority: Medium

### `scripts/doctor.sh` has no self-test (Low)

- What's not tested: The doctor's pass/fail logic (especially the `playwright chromium` executable path probe at `scripts/doctor.sh:83-91`) is shell-only and depends on system state.
- Files: `scripts/doctor.sh`
- Risk: If the doctor's exit code is wrong, the README onboarding silently breaks.
- Priority: Low

---

*Concerns audit: 2026-04-26*
