// src/renderer/App.tsx
//
// Phase 2 stub renderer (D-45). Three sections, each exercising specific
// success criteria from ROADMAP §"Phase 2 success criteria":
//   1. AcpTestSection     — SC#1, SC#2 (send/stream + crash/respawn)
//   2. ViewerTestSection  — SC#3, SC#4 (debounced reload + slide-index restore)
//   3. SessionTestSection — SC#5       (never kill mid-tool-call)
//
// Every component is marked PHASE-2-STUB: remove in Phase 3 (SHELL-02).

import { useEffect, useRef, useState, type ReactElement } from 'react';
import { useAcpStore } from './store/acp-store';
import { useViewerStore } from './store/viewer-store';

const EMPTY_LOG: ReadonlyArray<ReturnType<typeof useAcpStore.getState>['streamLogBySlug'][string][number]> = [];

// ============================================================================
// PHASE-2-STUB: remove in Phase 3 (SHELL-02)
// ============================================================================
function AcpTestSection(): ReactElement {
  const [slug, setSlug] = useState('demo-deck');
  const [msg, setMsg] = useState('');
  const log = useAcpStore((s) => s.streamLogBySlug[slug] ?? EMPTY_LOG);
  const lastTurnEnd = useAcpStore((s) => s.lastTurnEndBySlug[slug] ?? null);
  const append = useAcpStore((s) => s.appendChunk);
  const appendErr = useAcpStore((s) => s.appendError);
  const appendCrash = useAcpStore((s) => s.appendCrash);
  const appendSys = useAcpStore((s) => s.appendSystem);
  const clear = useAcpStore((s) => s.clear);

  useEffect(() => {
    const offChunk = window.electronAPI.onAcpChunk((p) => append(p));
    const offErr = window.electronAPI.onAcpError((p) => appendErr(p));
    const offCrash = window.electronAPI.onAcpCrash((p) => appendCrash(p));
    return () => {
      offChunk();
      offErr();
      offCrash();
    };
  }, [append, appendErr, appendCrash]);

  const onAcquire = async (): Promise<void> => {
    const r = await window.electronAPI.sessionAcquire(slug);
    appendSys(slug, `sessionAcquire ok=${r.ok}`);
  };
  const onSend = async (): Promise<void> => {
    if (!msg.trim()) return;
    const r = await window.electronAPI.acpSend(slug, msg);
    appendSys(slug, `acpSend ok=${r.ok} msg=${msg.slice(0, 60)}`);
    setMsg('');
  };

  return (
    <section className="rounded-md border border-white/10 p-4">
      <h2 className="mb-3 text-lg font-semibold" style={{ color: 'var(--color-accent)' }}>
        ACP test (SC#1, SC#2)
      </h2>
      <div className="mb-2 flex gap-2">
        <input
          className="flex-1 rounded bg-black/30 px-2 py-1 text-sm"
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          placeholder="slug"
        />
        <button type="button" className="rounded bg-white/10 px-3 py-1 text-sm" onClick={() => void onAcquire()}>
          Acquire
        </button>
        <button type="button" className="rounded bg-white/10 px-3 py-1 text-sm" onClick={() => clear(slug)}>
          Clear log
        </button>
      </div>
      <div className="mb-2 flex gap-2">
        <textarea
          className="flex-1 rounded bg-black/30 px-2 py-1 text-sm"
          rows={2}
          value={msg}
          onChange={(e) => setMsg(e.target.value)}
          placeholder="message to send (try /help)"
        />
        <button type="button" className="rounded bg-white/10 px-3 py-1 text-sm" onClick={() => void onSend()}>
          Send
        </button>
      </div>
      {lastTurnEnd !== null ? (
        <div className="mb-1 text-xs" style={{ color: 'var(--color-accent)' }}>
          turn complete @ {new Date(lastTurnEnd).toISOString().slice(11, 23)}
        </div>
      ) : null}
      <div className="max-h-60 overflow-y-auto rounded bg-black/40 p-2 font-mono text-xs">
        {log.length === 0 ? (
          <div className="opacity-50">no events yet — acquire a session and send a message</div>
        ) : (
          log.map((e) => (
            <div key={`${e.ts}-${e.kind}-${e.text.slice(0, 12)}`}>
              <span className="opacity-60">{new Date(e.ts).toISOString().slice(11, 23)} </span>
              <span className={e.kind === 'crash' ? 'text-orange-400' : e.kind === 'error' ? 'text-red-400' : 'opacity-90'}>
                [{e.kind}]
              </span>{' '}
              {e.text}
            </div>
          ))
        )}
      </div>
    </section>
  );
}

// ============================================================================
// PHASE-2-STUB: remove in Phase 3 (SHELL-02)
// ============================================================================
function ViewerTestSection(): ReactElement {
  const [slug, setSlug] = useState('demo-deck');
  const port = useViewerStore((s) => s.currentPort);
  const slideIndex = useViewerStore((s) => s.slideIndexBySlug[slug] ?? 0);
  const setSlideIndex = useViewerStore((s) => s.setSlideIndex);
  const setPort = useViewerStore((s) => s.setPort);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  // Subscribe to server:ready so we know what port to embed.
  useEffect(() => {
    let cancelled = false;
    void window.electronAPI.serverGetPort().then((p) => {
      if (!cancelled && p > 0) setPort(p);
    });
    const off = window.electronAPI.onServerReady((p) => setPort(p.port));
    return () => {
      cancelled = true;
      off();
    };
  }, [setPort]);

  // Subscribe to viewer:reload so we re-set the iframe src (with cache-bust)
  // for the slug that just changed (LIVE-01 + Pitfall #5 mitigation).
  useEffect(() => {
    const off = window.electronAPI.onViewerReload((p) => {
      if (p.slug !== slug) return;
      if (!iframeRef.current || port === null) return;
      iframeRef.current.src = `http://127.0.0.1:${port}/${slug}/presentation.html?_=${Date.now()}`;
    });
    return off;
  }, [slug, port]);

  // On iframe load, postMessage { type: 'goto', index } so deck-stage.js
  // restores the previously-selected slide (D-44, LIVE-02).
  const onIframeLoad = (): void => {
    if (!iframeRef.current?.contentWindow || port === null) return;
    const targetOrigin = `http://127.0.0.1:${port}`;
    iframeRef.current.contentWindow.postMessage({ type: 'goto', index: slideIndex }, targetOrigin);
  };

  // Listen for slideIndexChanged postMessages from deck-stage.js (D-44).
  useEffect(() => {
    if (port === null) return;
    const expected = `http://127.0.0.1:${port}`;
    const handler = (e: MessageEvent): void => {
      if (e.origin !== expected) return;
      const data = e.data as { slideIndexChanged?: number } | null;
      if (data && typeof data.slideIndexChanged === 'number') {
        setSlideIndex(slug, data.slideIndexChanged);
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [port, slug, setSlideIndex]);

  const onPickerChange = (n: number): void => {
    setSlideIndex(slug, n);
    if (!iframeRef.current?.contentWindow || port === null) return;
    iframeRef.current.contentWindow.postMessage(
      { type: 'goto', index: n },
      `http://127.0.0.1:${port}`,
    );
  };

  return (
    <section className="rounded-md border border-white/10 p-4">
      <h2 className="mb-3 text-lg font-semibold" style={{ color: 'var(--color-accent)' }}>
        Viewer test (SC#3, SC#4)
      </h2>
      <div className="mb-2 flex items-center gap-2">
        <input
          className="rounded bg-black/30 px-2 py-1 text-sm"
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          placeholder="slug"
        />
        <span className="text-xs opacity-60">port: {port ?? 'pending'}</span>
        <span className="text-xs opacity-60">slide:</span>
        <input
          type="number"
          className="w-16 rounded bg-black/30 px-2 py-1 text-sm"
          value={slideIndex}
          min={0}
          onChange={(e) => onPickerChange(Number(e.target.value) || 0)}
        />
      </div>
      {port !== null ? (
        <iframe
          ref={iframeRef}
          title="deck"
          className="h-96 w-full rounded bg-black/40"
          src={`http://127.0.0.1:${port}/${slug}/presentation.html`}
          onLoad={onIframeLoad}
        />
      ) : (
        <div className="h-96 rounded bg-black/40 p-3 text-sm opacity-60">waiting for server:ready…</div>
      )}
    </section>
  );
}

// ============================================================================
// PHASE-2-STUB: remove in Phase 3 (SHELL-02)
// ============================================================================
function SessionTestSection(): ReactElement {
  const [slug, setSlug] = useState('demo-deck');
  const appendSys = useAcpStore((s) => s.appendSystem);
  const isDev = import.meta.env.DEV; // D-47 — kill-debug only in dev

  const onRelease = async (): Promise<void> => {
    const r = await window.electronAPI.sessionRelease(slug);
    appendSys(slug, `sessionRelease ok=${r.ok}`);
  };
  const onForceKill = async (): Promise<void> => {
    const r = await window.electronAPI.sessionKillDebug(slug);
    appendSys(slug, `sessionKillDebug ok=${r.ok}`);
  };
  // Plan 02-09 — SC#2 crash-loop deterministic harness.
  // Two kills 1500 ms apart sit well inside the 30 s crash-loop window
  // documented in 02-04-SUMMARY.md / acp-manager. Both calls logged so
  // the operator can correlate the resulting acp:error code='crash-loop'.
  const onCrashLoop = async (): Promise<void> => {
    const r1 = await window.electronAPI.sessionKillDebug(slug);
    appendSys(slug, `crash-loop kill 1/2 ok=${r1.ok}`);
    setTimeout(() => {
      void (async () => {
        const r2 = await window.electronAPI.sessionKillDebug(slug);
        appendSys(slug, `crash-loop kill 2/2 ok=${r2.ok} (within 30s window)`);
      })();
    }, 1500);
  };
  // Plan 02-09 — SC#5 mid-tool-call release harness.
  // Arms a one-shot acp:chunk listener; the moment a tool_call chunk
  // arrives for the current slug, it unsubscribes and fires sessionRelease
  // — guaranteeing the release lands while a tool is in flight.
  const onArmReleaseOnToolCall = (): void => {
    appendSys(slug, 'armed: release-on-next-tool_call');
    const off = window.electronAPI.onAcpChunk((p) => {
      if (p.slug !== slug || p.kind !== 'tool_call') return;
      off();
      void window.electronAPI.sessionRelease(slug).then((r) => {
        appendSys(slug, `fired on tool_call → sessionRelease ok=${r.ok}`);
      });
    });
  };

  return (
    <section className="rounded-md border border-white/10 p-4">
      <h2 className="mb-3 text-lg font-semibold" style={{ color: 'var(--color-accent)' }}>
        Session test (SC#5)
      </h2>
      <div className="flex gap-2">
        <input
          className="rounded bg-black/30 px-2 py-1 text-sm"
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          placeholder="slug"
        />
        <button type="button" className="rounded bg-white/10 px-3 py-1 text-sm" onClick={() => void onRelease()}>
          Release session
        </button>
        {isDev ? (
          <>
            <button
              type="button"
              className="rounded bg-orange-700/50 px-3 py-1 text-sm"
              onClick={() => void onForceKill()}
              title="dev-only force kill (D-47) — production builds hide this"
            >
              Force kill (debug)
            </button>
            <button
              type="button"
              className="rounded bg-orange-700/50 px-3 py-1 text-sm"
              onClick={() => void onCrashLoop()}
              title="SC#2 harness — fires two kills 1.5s apart to trip crash-loop branch"
            >
              Force crash-loop (2 kills &lt;30s)
            </button>
            <button
              type="button"
              className="rounded bg-orange-700/50 px-3 py-1 text-sm"
              onClick={onArmReleaseOnToolCall}
              title="SC#5 harness — arms a one-shot release on the next tool_call chunk"
            >
              Release on next tool_call
            </button>
          </>
        ) : null}
      </div>
    </section>
  );
}

// ============================================================================
// App
// ============================================================================
export default function App(): ReactElement {
  return (
    <div className="min-h-screen p-6">
      <header className="mb-6">
        <h1 className="text-2xl tracking-tight" style={{ color: 'var(--color-accent)' }}>
          claude-pptx-design — Phase 2 stub
        </h1>
        <p className="mt-1 text-xs opacity-60">
          PHASE-2-STUB: this UI is replaced in Phase 3 (SHELL-02).
        </p>
      </header>
      <main className="grid gap-6">
        <AcpTestSection />
        <ViewerTestSection />
        <SessionTestSection />
      </main>
    </div>
  );
}
