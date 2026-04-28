// src/main/export-detector.ts
//
// 04-05 (D-120) — pure detector for `.pptx` absolute paths inside ACP
// `tool_call_update` payloads. Recursively scans every string field in
// `rawOutput` and `content` looking for the first `.pptx` absolute path.
//
// Tier-1 detection: caller (acp-manager.handleFrame) only invokes this
// when `status === 'completed'`, so false positives from in-flight
// progress strings are bounded.
//
// RESEARCH §A5 — primary detection path is `Done. <absPath>` printed by
// scripts/export_pptx.mjs:145. The vendored pptx skill (PptxGenJS) prints
// the absolute path slightly differently; the recursive scan handles both.

const PPTX_PATH_RE = /([/\\][\w.\-/\\ ]+\.pptx)\b/;

/**
 * Recursively scans `payload` for the first `.pptx` absolute path.
 * Returns the matched path string, or `null` if none found.
 *
 * Handles strings, arrays, and plain objects. Functions, symbols, and
 * other exotic values are ignored.
 */
export function detectExportPath(payload: unknown): string | null {
  if (typeof payload === 'string') {
    const m = payload.match(PPTX_PATH_RE);
    return m ? m[1] : null;
  }
  if (Array.isArray(payload)) {
    for (const v of payload) {
      const found = detectExportPath(v);
      if (found) return found;
    }
    return null;
  }
  if (payload && typeof payload === 'object') {
    for (const v of Object.values(payload as Record<string, unknown>)) {
      const found = detectExportPath(v);
      if (found) return found;
    }
  }
  return null;
}
