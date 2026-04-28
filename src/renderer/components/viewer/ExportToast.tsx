// src/renderer/components/viewer/ExportToast.tsx
//
// 04-05 (D-120, EXPORT-02) — In-content toast that surfaces export success.
//
// Listens for `export:detected` push events from main (acp-manager taps
// `tool_call_update` with `status === 'completed'` and runs the recursive
// `.pptx` path detector). Slides in from the top of the viewer pane,
// auto-dismisses after ~6s, Reveal button → IPC → shell.showItemInFolder.
//
// D-120 single-source-of-truth: this is the ONLY Reveal control for
// `.pptx` artifacts in the app. The in-chat artifact card (TurnTool.tsx)
// must not duplicate this affordance.

import { useEffect, useState, type CSSProperties, type ReactElement } from 'react';

interface ExportToastProps {
  slug: string | null;
}

const TOAST_DURATION_MS = 6000;

export function ExportToast({ slug }: ExportToastProps): ReactElement | null {
  const [path, setPath] = useState<string | null>(null);

  useEffect(() => {
    // Reset on slug change so a stale toast from a previous deck never
    // bleeds into a freshly opened workspace.
    setPath(null);
    if (!slug) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = window.electronAPI.onExportDetected((payload) => {
      if (payload.slug !== slug) return;
      setPath(payload.absPath);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setPath(null), TOAST_DURATION_MS);
    });
    return () => {
      off();
      if (timer) clearTimeout(timer);
    };
  }, [slug]);

  if (!path) return null;

  const basename = path.split(/[/\\]/).pop() ?? 'deck.pptx';

  const wrapStyle: CSSProperties = {
    position: 'absolute',
    top: 12,
    left: '50%',
    transform: 'translateX(-50%)',
    background: 'rgba(20,22,32,0.92)',
    border: '1px solid rgba(255,255,255,0.18)',
    borderRadius: 10,
    padding: '8px 14px',
    display: 'flex',
    gap: 12,
    alignItems: 'center',
    boxShadow: '0 10px 30px rgba(0,0,0,0.35)',
    zIndex: 20,
    color: 'rgba(255,255,255,0.92)',
    font: '500 13px/1.2 var(--sans-font)',
    backdropFilter: 'blur(20px) saturate(1.4)',
    WebkitBackdropFilter: 'blur(20px) saturate(1.4)',
  };

  const buttonStyle: CSSProperties = {
    border: '1px solid rgba(255,255,255,0.24)',
    borderRadius: 6,
    padding: '3px 10px',
    background: 'transparent',
    color: 'var(--accent-deep, #6e8aff)',
    cursor: 'pointer',
    font: '600 12px/1 var(--sans-font)',
  };

  return (
    <div style={wrapStyle} role="status" aria-live="polite">
      <span>Exported {basename}</span>
      <button
        type="button"
        onClick={() => {
          void window.electronAPI.exportReveal(path);
        }}
        style={buttonStyle}
      >
        Reveal
      </button>
    </div>
  );
}
