// src/main/editmode-writer.ts
//
// EDITMODE block parser + atomic merge-writer (D-116, RESEARCH §Pattern 8).
//
// Contract (DECK-CLI-10): the deck's presentation.html contains a JS block
// delimited by `/*EDITMODE-BEGIN*/` ... `/*EDITMODE-END*/` whose body assigns
// `window.__EDITMODE = { ... };`. This module:
//   - Parses the existing object literal (best-effort eval inside a sandboxed
//     `Function('"use strict";return (...)')` so we never depend on JSON5).
//   - Merges incoming key/value updates onto the existing record.
//   - Recomposes the JS body using `JSON.stringify(merged, null, 2)` — Phase 4
//     Threat T-04-12 mitigation: edits are values, never expressions.
//   - Writes atomically via tmp + rename (Pitfall 5 / D-116).
//
// If the markers are missing (e.g., the agent overwrote the deck without
// preserving them) we no-op and report `{ ok: false, reason: 'no-markers' }`.
// D-116: last-write-wins; the agent's next turn will reintroduce markers and
// the very next event from the deck will hit them again. Do NOT re-inject.

import { promises as fs } from 'node:fs';
import path from 'node:path';

const BEGIN = '/*EDITMODE-BEGIN*/';
const END = '/*EDITMODE-END*/';

export interface ParsedBlock {
  before: string;
  jsBody: string;
  after: string;
  existing: Record<string, unknown>;
}

export function parseEditmodeBlock(html: string): ParsedBlock | null {
  const i = html.indexOf(BEGIN);
  if (i < 0) return null;
  const j = html.indexOf(END, i + BEGIN.length);
  if (j < 0) return null;
  const jsBody = html.slice(i + BEGIN.length, j);
  const m = jsBody.match(/=\s*(\{[\s\S]*?\})\s*;?\s*$/);
  let existing: Record<string, unknown> = {};
  if (m) {
    try {
      const value = Function(`"use strict";return (${m[1]})`)();
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        existing = value as Record<string, unknown>;
      }
    } catch {
      // Keep empty — recompose will overwrite the body cleanly.
    }
  }
  return {
    before: html.slice(0, i + BEGIN.length),
    jsBody,
    after: html.slice(j),
    existing,
  };
}

export function mergeEdits(
  existing: Record<string, unknown>,
  updates: Record<string, unknown>,
): Record<string, unknown> {
  return { ...existing, ...updates };
}

export interface WriteResult {
  ok: boolean;
  merged?: Record<string, unknown>;
  reason?: 'no-markers' | string;
}

export async function writeMergedEditmode(
  slug: string,
  outputRoot: string,
  updates: Record<string, unknown>,
): Promise<WriteResult> {
  const filePath = path.join(outputRoot, slug, 'presentation.html');
  const html = await fs.readFile(filePath, 'utf8');
  const parsed = parseEditmodeBlock(html);
  if (!parsed) {
    // D-116 + Pitfall 4: do NOT re-inject; agent overwrite owns next turn.
    return { ok: false, reason: 'no-markers' };
  }
  const merged = mergeEdits(parsed.existing, updates);
  const newJsBody = `\nwindow.__EDITMODE = ${JSON.stringify(merged, null, 2)};\n`;
  const newHtml = parsed.before + newJsBody + parsed.after;
  // Distinct suffix from `.transcript.json.tmp` (file-watcher already ignores
  // *.tmp variants, but the watcher's ignore list is regex-based — we ensure
  // `\\.tmp\\.editmode$` is included alongside `\\.transcript\\.json(\\.tmp)?$`.)
  const tmp = `${filePath}.tmp.editmode`;
  await fs.writeFile(tmp, newHtml, 'utf8');
  await fs.rename(tmp, filePath);
  return { ok: true, merged };
}
