// src/renderer/components/viewer/ExportButton.tsx
//
// 04-05 (D-119, EXPORT-01) — Export trigger in the viewer toolbar.
//
// Click sends a synthetic ACP user message verbatim:
//   "Export this deck to PPTX. Editable mode preferred; fall back to
//    screenshots mode if needed."
//
// The agent picks `scripts/export_pptx.mjs` (screenshots mode) vs the
// vendored `.claude/skills/pptx/` skill (editable mode) per its own
// judgement (`.claude/commands/deck.md` lines 188–211). The desktop app
// does NOT spawn export tools — D-119 is "delegate, don't fork".

import { useState, type CSSProperties, type ReactElement } from 'react';

interface ExportButtonProps {
  slug: string | null;
}

const SYNTHETIC_MESSAGE =
  'Export this deck to PPTX. Editable mode preferred; fall back to screenshots mode if needed.';

export function ExportButton({ slug }: ExportButtonProps): ReactElement {
  const [busy, setBusy] = useState(false);
  const disabled = busy || !slug;

  async function onClick(): Promise<void> {
    if (disabled || !slug) return;
    setBusy(true);
    try {
      // Mirrors Composer.tsx:135 acquire-then-send pattern. Acquire is a
      // warm-reuse if the session is already live; spawn-blocked returns
      // ok=false and we silently no-op (the agent will surface an error
      // through the existing error chip if relevant).
      const acquired = await window.electronAPI.sessionAcquire(slug);
      if (!acquired.ok) return;
      await window.electronAPI.acpSend(slug, SYNTHETIC_MESSAGE);
    } finally {
      setBusy(false);
    }
  }

  const style: CSSProperties = {
    border: '1px solid rgba(255,255,255,0.18)',
    borderRadius: 6,
    padding: '4px 10px',
    background: 'transparent',
    color: 'rgba(255,255,255,0.85)',
    opacity: disabled ? 0.6 : 1,
    cursor: disabled ? (busy ? 'wait' : 'not-allowed') : 'pointer',
    font: '500 12px/1 var(--sans-font)',
    flex: '0 0 auto',
  };

  return (
    <button
      type="button"
      onClick={() => {
        void onClick();
      }}
      disabled={disabled}
      title="Export to PPTX"
      style={style}
    >
      Export
    </button>
  );
}
