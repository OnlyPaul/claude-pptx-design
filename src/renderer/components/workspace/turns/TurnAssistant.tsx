import type { KeyboardEvent, MouseEvent, ReactElement } from 'react';
import { renderMarkdown } from '../../../lib/markdown';
import type { Turn } from './types';

export function TurnAssistant({
  turn,
}: {
  turn: Extract<Turn, { kind: 'assistant' }>;
}): ReactElement {
  function onRenderedClick(event: MouseEvent<HTMLDivElement>): void {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const el = target.closest('[data-copy-text]');
    if (!el) return;
    void navigator.clipboard.writeText(el.getAttribute('data-copy-text') ?? '');
  }

  function onRenderedKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const el = target.closest('[data-copy-text]');
    if (!el) return;
    event.preventDefault();
    void navigator.clipboard.writeText(el.getAttribute('data-copy-text') ?? '');
  }

  return (
    <div
      style={{
        margin: 0,
        maxWidth: '92%',
        color: 'var(--ink)',
        font: '400 14px/1.65 var(--sans-font)',
      }}
    >
      {/* biome-ignore lint/a11y/useSemanticElements: the markdown root delegates copy clicks from nested code fences, not a single button action. */}
      <div
        role="button"
        tabIndex={0}
        onClick={onRenderedClick}
        onKeyDown={onRenderedKeyDown}
        // biome-ignore lint/security/noDangerouslySetInnerHtml: markdown-it is configured with html:false in renderMarkdown.
        dangerouslySetInnerHTML={{ __html: renderMarkdown(turn.text) }}
      />
      {turn.partial ? (
        <span
          style={{
            display: 'inline-block',
            marginTop: 2,
            color: 'var(--muted)',
            fontFamily: 'var(--mono-font)',
            fontSize: 12,
          }}
        >
          ...
        </span>
      ) : null}
    </div>
  );
}
