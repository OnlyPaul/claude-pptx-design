#!/usr/bin/env python3
"""
verify.py — headless verification for HTML slide decks.

Loads the deck in Chromium at 1920×1080, screenshots every slide, captures
console messages, probes the DOM for layout problems, and emits a JSON report.

Usage:
    python3 scripts/verify.py output/<slug>/presentation.html

Outputs:
    <deck-dir>/screenshots/slide-NN.png   one PNG per slide
    <deck-dir>/screenshots/_report.json   structured findings
"""
import sys
import json
import asyncio
from pathlib import Path

try:
    from playwright.async_api import async_playwright
except ImportError:
    print("ERROR: playwright not installed. Run: scripts/doctor.sh", file=sys.stderr)
    sys.exit(2)


PROBE_JS = r"""
() => {
  const out = {
    has_deck_stage: false,
    slide_count: 0,
    speaker_notes_count: null,
    speaker_notes_error: null,
    overflow_slides: [],
    small_text_slides: [],
    empty_slides: [],
  };

  const stage = document.querySelector('deck-stage');
  out.has_deck_stage = !!stage;
  if (!stage) return out;

  // Slides are slotted children — query the light DOM.
  const slides = [...stage.children].filter(el =>
    !['SCRIPT','STYLE','TEMPLATE'].includes(el.tagName)
  );
  out.slide_count = slides.length;

  // Speaker notes
  const notesTag = document.getElementById('speaker-notes');
  if (notesTag) {
    try {
      const arr = JSON.parse(notesTag.textContent || '[]');
      if (Array.isArray(arr)) out.speaker_notes_count = arr.length;
      else out.speaker_notes_error = 'not an array';
    } catch (e) {
      out.speaker_notes_error = String(e.message || e);
    }
  }

  // Per-slide probes. Force each slide active so layout is meaningful.
  slides.forEach((slide, i) => {
    slides.forEach(s => s.removeAttribute('data-deck-active'));
    slide.setAttribute('data-deck-active', '');

    // Empty?
    const txt = (slide.textContent || '').trim();
    if (!txt) out.empty_slides.push(i + 1);

    // Overflow?
    if (slide.scrollWidth - slide.clientWidth > 2 ||
        slide.scrollHeight - slide.clientHeight > 2) {
      out.overflow_slides.push({
        slide: i + 1,
        scrollW: slide.scrollWidth, clientW: slide.clientWidth,
        scrollH: slide.scrollHeight, clientH: slide.clientHeight,
      });
    }

    // Small text (< 24px on body-like elements)?
    const tooSmall = [];
    slide.querySelectorAll('p, li, span, div').forEach(el => {
      if (!(el.textContent || '').trim()) return;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs && fs < 24 && el.children.length === 0) {
        tooSmall.push({ tag: el.tagName.toLowerCase(), size: fs,
                        text: (el.textContent || '').trim().slice(0, 40) });
      }
    });
    if (tooSmall.length) {
      out.small_text_slides.push({ slide: i + 1, samples: tooSmall.slice(0, 5) });
    }
  });

  return out;
};
"""


async def verify(deck_path: Path):
    if not deck_path.exists():
        print(f"ERROR: {deck_path} does not exist", file=sys.stderr)
        sys.exit(2)

    out_dir = deck_path.parent / "screenshots"
    out_dir.mkdir(exist_ok=True)
    url = "file://" + str(deck_path.resolve())

    console_messages = []
    page_errors = []

    async with async_playwright() as p:
        browser = await p.chromium.launch()
        ctx = await browser.new_context(viewport={"width": 1920, "height": 1080})
        page = await ctx.new_page()

        page.on("console", lambda msg: console_messages.append({
            "type": msg.type, "text": msg.text
        }))
        page.on("pageerror", lambda exc: page_errors.append(str(exc)))

        await page.goto(url, wait_until="networkidle")
        await page.wait_for_timeout(400)

        # DOM probes (also force each slide active during the probe).
        probe = await page.evaluate(PROBE_JS)

        # Reset and screenshot each slide.
        n = probe.get("slide_count", 0)
        for i in range(n):
            await page.evaluate(f"""
                (() => {{
                    const stage = document.querySelector('deck-stage');
                    if (stage && typeof stage.goTo === 'function') stage.goTo({i});
                }})();
            """)
            await page.wait_for_timeout(300)
            shot_path = out_dir / f"slide-{i + 1:02}.png"
            await page.screenshot(path=str(shot_path), full_page=False)

        await browser.close()

    errors = [m for m in console_messages if m["type"] == "error"] + \
             [{"type": "pageerror", "text": e} for e in page_errors]
    warnings = [m for m in console_messages if m["type"] == "warning"]

    report = {
        "deck": str(deck_path),
        "screenshots_dir": str(out_dir),
        "probe": probe,
        "console_errors": errors,
        "console_warnings": warnings,
        "console_log_count": sum(1 for m in console_messages if m["type"] == "log"),
    }

    # Compute pass/fail headline
    fails = []
    if not probe.get("has_deck_stage"):
        fails.append("no <deck-stage> element found")
    if probe.get("slide_count", 0) == 0:
        fails.append("zero slides")
    if errors:
        fails.append(f"{len(errors)} console error(s)")
    if probe.get("overflow_slides"):
        fails.append(f"{len(probe['overflow_slides'])} slide(s) with overflow")
    if probe.get("speaker_notes_error"):
        fails.append(f"speaker-notes JSON: {probe['speaker_notes_error']}")
    if probe.get("speaker_notes_count") is not None and \
       probe.get("speaker_notes_count") != probe.get("slide_count"):
        fails.append(f"speaker-notes count ({probe['speaker_notes_count']}) "
                     f"!= slide count ({probe['slide_count']})")
    if probe.get("empty_slides"):
        fails.append(f"empty slide(s): {probe['empty_slides']}")
    report["status"] = "FAIL" if fails else "PASS"
    report["fail_reasons"] = fails

    report_path = out_dir / "_report.json"
    report_path.write_text(json.dumps(report, indent=2))

    # Human-readable summary to stdout
    print(f"STATUS: {report['status']}")
    print(f"Deck:        {deck_path}")
    print(f"Slides:      {probe.get('slide_count', 0)}")
    print(f"Notes:       {probe.get('speaker_notes_count', 'none')}"
          + (f" (ERROR: {probe['speaker_notes_error']})" if probe.get('speaker_notes_error') else ""))
    print(f"Console:     {len(errors)} error(s), {len(warnings)} warning(s)")
    print(f"Overflow:    {len(probe.get('overflow_slides', []))} slide(s)")
    print(f"Small text:  {len(probe.get('small_text_slides', []))} slide(s)")
    print(f"Empty:       {len(probe.get('empty_slides', []))} slide(s)")
    print(f"Screenshots: {out_dir}")
    print(f"Report:      {report_path}")
    if fails:
        print("\nFail reasons:")
        for f in fails:
            print(f"  - {f}")

    sys.exit(0 if report["status"] == "PASS" else 1)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(2)
    asyncio.run(verify(Path(sys.argv[1])))
