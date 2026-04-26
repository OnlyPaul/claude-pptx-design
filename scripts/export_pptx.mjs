#!/usr/bin/env node
/**
 * export_pptx.mjs — local equivalent of Claude Design's gen_pptx tool.
 *
 * MODES
 *   screenshots — Playwright captures one PNG per slide at 1920×1080,
 *                 wraps each as a full-bleed image in a PowerPoint slide
 *                 (pixel-perfect, not editable).
 *   editable    — Stub. The vendored `pptx` skill is the authoritative path
 *                 for editable mode (it uses PptxGenJS to author native
 *                 shapes). This script tells you to invoke that skill.
 *
 * Speaker notes are read from the deck's
 *   <script type="application/json" id="speaker-notes">
 * tag and attached to each slide's notes pane.
 *
 * Usage:
 *   node scripts/export_pptx.mjs <deck.html> [screenshots|editable] [out.pptx]
 *
 * Default mode: screenshots. Default output: <deck-dir>/<deck-name>.pptx
 */

import { chromium } from 'playwright';
import pptxgen from 'pptxgenjs';
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, dirname, basename, extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const SLIDE_W_PX = 1920;
const SLIDE_H_PX = 1080;
// PptxGenJS uses inches at 96dpi default — 1920×1080 = 20" × 11.25"
const SLIDE_W_IN = SLIDE_W_PX / 96;
const SLIDE_H_IN = SLIDE_H_PX / 96;

async function main() {
  const [deckArg, modeArg = 'screenshots', outArg] = process.argv.slice(2);
  if (!deckArg) {
    console.error(
      'Usage: node scripts/export_pptx.mjs <deck.html> [screenshots|editable] [out.pptx]',
    );
    process.exit(2);
  }

  const deckPath = resolve(deckArg);
  if (!existsSync(deckPath)) {
    console.error(`Deck not found: ${deckPath}`);
    process.exit(2);
  }

  if (modeArg === 'editable') {
    console.error(
      'Editable PPTX export is delegated to the vendored `pptx` skill.\n' +
        'In your Claude Code session, ask:\n' +
        `  "Use the pptx skill to rebuild ${deckArg} as an editable PowerPoint with PptxGenJS."\n` +
        'The skill will read your slide structure and emit native shapes/text.',
    );
    process.exit(0);
  }
  if (modeArg !== 'screenshots') {
    console.error(`Unknown mode: ${modeArg}. Use "screenshots" or "editable".`);
    process.exit(2);
  }

  const deckDir = dirname(deckPath);
  const deckName = basename(deckPath, extname(deckPath));
  const outPath = outArg ? resolve(outArg) : join(deckDir, `${deckName}.pptx`);

  // Pull speaker notes by reading the file directly (cheaper than evaling).
  let notes = [];
  try {
    const html = readFileSync(deckPath, 'utf-8');
    const m = html.match(/<script[^>]*id=["']speaker-notes["'][^>]*>([\s\S]*?)<\/script>/i);
    if (m) {
      const arr = JSON.parse(m[1].trim());
      if (Array.isArray(arr)) notes = arr;
    }
  } catch (e) {
    console.warn(`[warn] speaker-notes not parseable: ${e.message}`);
  }

  // Capture one PNG per slide via Playwright.
  console.log(`[1/3] Launching headless Chromium…`);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: SLIDE_W_PX, height: SLIDE_H_PX },
    deviceScaleFactor: 2, // for sharper exports
  });
  const page = await ctx.newPage();
  const url = pathToFileURL(deckPath).toString();
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);

  // Force unscaled rendering for accurate capture.
  await page.evaluate(() => {
    const stage = document.querySelector('deck-stage');
    if (stage) stage.setAttribute('noscale', '');
  });
  await page.waitForTimeout(200);

  const slideCount = await page.evaluate(() => {
    const stage = document.querySelector('deck-stage');
    if (!stage) return 0;
    return [...stage.children].filter((el) => !['SCRIPT', 'STYLE', 'TEMPLATE'].includes(el.tagName))
      .length;
  });

  if (!slideCount) {
    console.error('No slides found (no <deck-stage> with <section> children).');
    await browser.close();
    process.exit(1);
  }

  const shotsDir = join(deckDir, 'screenshots');
  if (!existsSync(shotsDir)) mkdirSync(shotsDir, { recursive: true });

  console.log(`[2/3] Capturing ${slideCount} slide(s) at ${SLIDE_W_PX}×${SLIDE_H_PX}…`);
  const shotPaths = [];
  for (let i = 0; i < slideCount; i++) {
    await page.evaluate((idx) => {
      const stage = document.querySelector('deck-stage');
      if (stage && typeof stage.goTo === 'function') stage.goTo(idx);
    }, i);
    await page.waitForTimeout(350);
    const p = join(shotsDir, `export-${String(i + 1).padStart(2, '0')}.png`);
    // Capture just the slide region (not the deck-stage chrome).
    await page.screenshot({ path: p, clip: { x: 0, y: 0, width: SLIDE_W_PX, height: SLIDE_H_PX } });
    shotPaths.push(p);
  }
  await browser.close();

  // Build the PPTX.
  console.log(`[3/3] Building ${outPath}…`);
  const pres = new pptxgen();
  pres.layout = 'LAYOUT_CUSTOM';
  pres.defineLayout({ name: 'CUSTOM', width: SLIDE_W_IN, height: SLIDE_H_IN });
  pres.layout = 'CUSTOM';

  shotPaths.forEach((p, i) => {
    const slide = pres.addSlide();
    slide.addImage({ path: p, x: 0, y: 0, w: SLIDE_W_IN, h: SLIDE_H_IN });
    if (notes[i]) slide.addNotes(notes[i]);
  });

  await pres.writeFile({ fileName: outPath });
  console.log(`Done. ${outPath}`);
  if (notes.length && notes.length !== slideCount) {
    console.warn(
      `[warn] notes count (${notes.length}) != slide count (${slideCount}) — extras ignored, missing left blank.`,
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
