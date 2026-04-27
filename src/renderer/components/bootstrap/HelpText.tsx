import MarkdownIt from 'markdown-it';
import { useEffect, useState, type ReactElement } from 'react';
import type { DepName } from '../../../main/ipc.js';

const markdown = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: true,
});

const cache = new Map<DepName, string>();

interface HelpTextProps {
  dep: DepName;
}

export function HelpText({ dep }: HelpTextProps): ReactElement {
  const [html, setHtml] = useState<string | null>(cache.get(dep) ?? null);

  useEffect(() => {
    if (cache.has(dep)) {
      return;
    }

    let cancelled = false;
    void window.electronAPI
      .bootstrapGetHelp(dep)
      .then((source) => {
        if (cancelled) {
          return;
        }
        const rendered = markdown.render(source);
        cache.set(dep, rendered);
        setHtml(rendered);
      })
      .catch(() => {
        if (cancelled) {
          return;
        }
        setHtml('<p>Help text is unavailable right now.</p>');
      });

    return () => {
      cancelled = true;
    };
  }, [dep]);

  return (
    <div
      style={{
        background: 'var(--paper)',
        borderTop: '1px solid var(--rule)',
        color: 'var(--ink-soft)',
        font: '400 14px var(--sans-font)',
        lineHeight: 1.55,
        padding: '12px 16px',
      }}
    >
      {html === null ? (
        <span style={{ color: 'var(--muted)' }}>Loading…</span>
      ) : (
        // biome-ignore lint/security/noDangerouslySetInnerHtml: markdown-it runs with html:false for sanitized help copy.
        <div dangerouslySetInnerHTML={{ __html: html }} />
      )}
    </div>
  );
}
