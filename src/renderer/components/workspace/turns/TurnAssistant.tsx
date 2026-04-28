import type { KeyboardEvent, MouseEvent, ReactElement } from 'react';
import { renderMarkdown } from '../../../lib/markdown';
import { CopyMessageButton } from '../CopyMessageButton';
import type { Turn } from './types';

export function TurnAssistant({
  turn,
  cancelRequested,
}: {
  turn: Extract<Turn, { kind: 'assistant' }>;
  cancelRequested?: boolean;
}): ReactElement {
  function openSafeAnchor(target: HTMLElement): boolean {
    const anchor = target.closest('a[href]');
    if (!(anchor instanceof HTMLAnchorElement)) return false;
    const href = anchor.getAttribute('href')?.trim() ?? '';
    if (!href || href.startsWith('#') || /^javascript:/i.test(href)) {
      return true;
    }
    window.open(anchor.href, '_blank', 'noopener,noreferrer');
    return true;
  }

  function onRenderedClick(event: MouseEvent<HTMLDivElement>): void {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    if (openSafeAnchor(target)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const el = target.closest('[data-copy-text]');
    if (!el) return;
    void navigator.clipboard.writeText(el.getAttribute('data-copy-text') ?? '');
  }

  function onRenderedKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    if (openSafeAnchor(target)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const el = target.closest('[data-copy-text]');
    if (!el) return;
    event.preventDefault();
    void navigator.clipboard.writeText(el.getAttribute('data-copy-text') ?? '');
  }

  return (
    <div
      style={{
        position: 'relative',
        margin: 0,
        maxWidth: '92%',
        color: 'var(--ink)',
        font: '400 14px/1.65 var(--sans-font)',
      }}
    >
      <CopyMessageButton text={turn.text} />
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
      {turn.partial && cancelRequested ? (
        <span
          style={{
            display: 'inline-block',
            marginTop: 8,
            marginLeft: 8,
            padding: '2px 7px',
            border: '1px solid var(--rule)',
            borderRadius: 999,
            color: 'var(--muted)',
            background: 'rgba(255,255,255,0.72)',
            fontFamily: 'var(--mono-font)',
            fontSize: 10.5,
          }}
        >
          Stopped
        </span>
      ) : null}
    </div>
  );
}
