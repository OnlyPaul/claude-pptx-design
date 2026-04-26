import type { ReactElement } from 'react';

// Phase 1 (D-07, D-09): empty branded surface only — one centered line.
// No gallery, chat, viewer, titlebar controls, or design/ migration.
export default function App(): ReactElement {
  return (
    <div className="flex h-screen items-center justify-center text-2xl tracking-tight">
      <span style={{ color: 'var(--color-accent)' }}>claude-pptx-design</span>
    </div>
  );
}
