// src/renderer/components/viewer/TweaksToggle.tsx
//
// D-114, D-115 — Tweaks toggle in the viewer toolbar. Bridges the deck-side
// Tweaks contract (DECK-CLI-05, assets/viewer.html L158–177) to the main-side
// EDITMODE writer + ACP notice via the `tweaks:set-keys` IPC channel.
//
// Bridge contract (deck → renderer):
//   - `__edit_mode_available`     — toggle becomes enabled.
//   - `__edit_mode_set_keys`      — { edits } forwarded to main IPC.
// Bridge contract (renderer → deck):
//   - `__activate_edit_mode`      — sent on toggle ON.
//   - `__deactivate_edit_mode`    — sent on toggle OFF.
//
// Pitfall 3 (postMessage origin pinning): the listener checks
// `e.source === iframeRef.contentWindow` AND
// `e.origin === http://127.0.0.1:${port}`. Outgoing posts use the same
// explicit `targetOrigin` (never wildcard).
//
// D-115 disabled-stub pattern: when `__edit_mode_available` has not arrived,
// the button is disabled with the tooltip "Deck does not expose Tweaks".

import {
  useEffect,
  useState,
  type CSSProperties,
  type ReactElement,
  type RefObject,
} from 'react';

interface TweaksToggleProps {
  slug: string | null;
  iframeRef: RefObject<HTMLIFrameElement | null>;
  port: number | null;
}

export function TweaksToggle({ slug, iframeRef, port }: TweaksToggleProps): ReactElement {
  const [available, setAvailable] = useState(false);
  const [active, setActive] = useState(false);

  // When the slug changes, the iframe remounts; reset bridge state.
  // biome-ignore lint/correctness/useExhaustiveDependencies: slug is the trigger; setters are stable.
  useEffect(() => {
    setAvailable(false);
    setActive(false);
  }, [slug]);

  useEffect(() => {
    if (!port || !slug) return;
    const onMessage = (e: MessageEvent): void => {
      if (!iframeRef.current) return;
      if (e.source !== iframeRef.current.contentWindow) return;
      if (e.origin !== `http://127.0.0.1:${port}`) return;
      const data = e.data as
        | { type?: string; edits?: Record<string, unknown> }
        | null;
      if (!data || typeof data.type !== 'string') return;
      if (data.type === '__edit_mode_available') {
        setAvailable(true);
        return;
      }
      if (data.type === '__edit_mode_set_keys') {
        const edits = data.edits;
        if (!edits || typeof edits !== 'object') return;
        void window.electronAPI.tweaksSetKeys(slug, edits);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [iframeRef, port, slug]);

  const disabled = !available || !port || !slug;

  function toggle(): void {
    if (disabled) return;
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    const next = !active;
    setActive(next);
    const msg = next ? { type: '__activate_edit_mode' } : { type: '__deactivate_edit_mode' };
    win.postMessage(msg, `http://127.0.0.1:${port}`);
  }

  const style: CSSProperties = {
    border: '1px solid rgba(255,255,255,0.18)',
    borderRadius: 6,
    padding: '4px 10px',
    background: active ? 'var(--accent-deep, #6e8aff)' : 'transparent',
    color: active ? '#fff' : 'rgba(255,255,255,0.85)',
    opacity: disabled ? 0.6 : 1,
    cursor: disabled ? 'not-allowed' : 'pointer',
    font: '500 12px/1 var(--sans-font)',
    flex: '0 0 auto',
  };

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={disabled}
      title={
        disabled
          ? 'Deck does not expose Tweaks'
          : active
            ? 'Tweaks on — deck-authored controls active'
            : 'Tweaks off'
      }
      style={style}
    >
      Tweaks
    </button>
  );
}
