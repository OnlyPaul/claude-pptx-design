import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { useSessionStatusStore } from '../../store/session-status-store';
import { useViewerStore } from '../../store/viewer-store';
import { useWorkspaceStore, type ViewerStateName } from '../../store/workspace-store';
import { ExportToast } from '../viewer/ExportToast';
import { ViewerToolbar } from './ViewerToolbar';

interface ViewerProps {
  slug: string | null;
}

const WATCHDOG_MS = 5000;
// D-99 — flash chip + brightness pulse window. Inlined as 800ms (mirrors
// file-watcher.ts:33's trailing-edge debounce so one settled write burst =
// one flash) with an 850ms clear so the chip stays visible until just after
// the brightness pulse settles.

function spinner(): ReactElement {
  return (
    <div
      aria-hidden="true"
      style={{
        width: 32,
        height: 32,
        borderRadius: '50%',
        border: '1px solid rgba(255,255,255,0.18)',
        borderTopColor: 'var(--accent-deep)',
        animation: 'workspace-spin 900ms linear infinite',
      }}
    />
  );
}

export function Viewer({ slug }: ViewerProps): ReactElement {
  const currentPort = useViewerStore((state) => state.currentPort);
  const setPort = useViewerStore((state) => state.setPort);
  const setSlidePagerState = useViewerStore((state) => state.setSlidePagerState);
  const deckNavigation = useViewerStore((state) =>
    slug ? state.deckNavigationBySlug[slug] : undefined,
  );
  const viewerStateBySlug = useWorkspaceStore((state) => state.viewerStateBySlug);
  const viewerLastErrorPathBySlug = useWorkspaceStore((state) => state.viewerLastErrorPathBySlug);
  const setViewerState = useWorkspaceStore((state) => state.setViewerState);
  const sessionStatus = useSessionStatusStore((state) =>
    slug ? state.sessionStateBySlug[slug] : undefined,
  );
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [flashUntil, setFlashUntil] = useState<number>(0);
  const watchdogRef = useRef<number | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const viewerState: ViewerStateName = slug ? (viewerStateBySlug[slug] ?? 'EMPTY') : 'EMPTY';
  const errorPath = slug ? (viewerLastErrorPathBySlug[slug] ?? '') : '';
  const iframeSrc = useMemo(() => {
    if (!slug || !currentPort) return '';
    return `http://127.0.0.1:${currentPort}/${slug}/presentation.html`;
  }, [currentPort, slug]);

  const isFlashing = flashUntil > Date.now();

  const clearWatchdog = useCallback(() => {
    if (watchdogRef.current !== null) {
      window.clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
  }, []);

  const probe = useCallback(
    async (mode: 'initial' | 'reload' | 'manual') => {
      if (!slug) return;
      const result = await window.electronAPI.viewerProbe(slug);
      if (result.ok && result.status === 200) {
        setViewerState(slug, 'MOUNTED');
        return;
      }

      if (mode === 'manual') {
        setViewerState(slug, 'ERROR', result.path);
        return;
      }

      const existing = useWorkspaceStore.getState().viewerStateBySlug[slug];
      if (mode === 'initial' && existing === undefined) {
        setViewerState(slug, 'ERROR', result.path);
        return;
      }

      setViewerState(slug, 'EMPTY');
    },
    [setViewerState, slug],
  );

  useEffect(() => {
    setIframeLoaded(false);
  }, [iframeSrc]);

  useEffect(() => {
    if (currentPort !== null) return;
    void window.electronAPI.serverGetPort().then((port) => setPort(port));
  }, [currentPort, setPort]);

  useEffect(() => {
    if (!slug) return;
    void probe('initial');
  }, [probe, slug]);

  // D-99 — viewer:reload subscription. Reuses the existing 800ms trailing-edge
  // debounce in src/main/file-watcher.ts:33 — NO new debounce here. The flash
  // window auto-clears ~850ms after the last burst; bursts collapse cleanly
  // because each new reload clears the pending clear-timeout (Pitfall 5).
  useEffect(() => {
    let flashTimer: ReturnType<typeof setTimeout> | null = null;
    const offReload = window.electronAPI.onViewerReload((payload) => {
      if (payload.slug !== slug) return;
      void probe('reload');
      setFlashUntil(Date.now() + 800);
      if (flashTimer) clearTimeout(flashTimer);
      flashTimer = setTimeout(() => setFlashUntil(0), 850);
    });
    return () => {
      offReload();
      if (flashTimer) clearTimeout(flashTimer);
    };
  }, [probe, slug]);

  // D-100 — postMessage bridge listener. Pin source AND origin to reject
  // any other message (Pitfall 3, T-03.6-07). The bridge <script> is injected
  // by src/main/http-server.ts into served *.html responses.
	  useEffect(() => {
	    const onMessage = (e: MessageEvent): void => {
      if (!iframeRef.current) return;
      if (e.source !== iframeRef.current.contentWindow) return;
      if (!currentPort) return;
      if (e.origin !== `http://127.0.0.1:${currentPort}`) return;
      const data = e.data as { type?: string; slideIndex?: number; total?: number } | null;
      if (!data || data.type !== 'deck-stage:slide') return;
      if (typeof data.slideIndex !== 'number' || typeof data.total !== 'number') return;
      if (!slug) return;
      setSlidePagerState(slug, data.slideIndex, data.total);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
	  }, [currentPort, setSlidePagerState, slug]);

  useEffect(() => {
    if (!deckNavigation || !currentPort) return;
    const targetWindow = iframeRef.current?.contentWindow;
    if (!targetWindow) return;
    const targetOrigin = `http://127.0.0.1:${currentPort}`;
    if (typeof deckNavigation.label === 'string') {
      targetWindow.postMessage(
        { type: 'deck-stage:navigate', label: deckNavigation.label },
        targetOrigin,
      );
      return;
    }
    if (typeof deckNavigation.index === 'number') {
      targetWindow.postMessage(
        { type: 'deck-stage:navigate', index: deckNavigation.index },
        targetOrigin,
      );
      return;
    }
    if (deckNavigation.direction === 'prev' || deckNavigation.direction === 'next') {
      targetWindow.postMessage(
        { type: 'deck-stage:navigate', direction: deckNavigation.direction },
        targetOrigin,
      );
    }
  }, [currentPort, deckNavigation]);

  useEffect(() => {
    clearWatchdog();
    if (viewerState !== 'MOUNTED' || !slug || !iframeSrc) return;
    watchdogRef.current = window.setTimeout(() => {
      setViewerState(slug, 'ERROR', `/${slug}/presentation.html`);
    }, WATCHDOG_MS);
    return clearWatchdog;
  }, [clearWatchdog, iframeSrc, setViewerState, slug, viewerState]);

  useEffect(() => clearWatchdog, [clearWatchdog]);

  return (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        minHeight: 0,
        display: 'grid',
        gridTemplateRows: '44px minmax(0, 1fr)',
        background: 'linear-gradient(180deg, #1a1d28 0%, #0f1220 100%)',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <ViewerToolbar slug={slug} iframeRef={iframeRef} flashing={isFlashing} />
      <div style={{ position: 'relative', overflow: 'hidden', minHeight: 0 }}>
        {viewerState !== 'MOUNTED' ? (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
              padding: 24,
              textAlign: 'center',
              color: 'rgba(255,255,255,0.85)',
              opacity: viewerState === 'EMPTY' ? 1 : 0,
              pointerEvents: viewerState === 'EMPTY' ? 'auto' : 'none',
              transition: 'opacity 200ms ease',
            }}
          >
            {spinner()}
            <div style={{ font: '500 14px/1.4 var(--sans-font)', color: 'rgba(255,255,255,0.85)' }}>
              {sessionStatus === 'SPAWNING' ? 'Spawning agent…' : 'Generating your deck…'}
            </div>
          </div>
        ) : null}

        {viewerState === 'ERROR' ? (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 16,
              padding: 24,
              textAlign: 'center',
            }}
          >
            <div
              style={{
                color: 'rgba(255,255,255,0.85)',
                font: '600 20px/1.2 var(--sans-font)',
              }}
            >
              Couldn't load the deck.
            </div>
            <code
              style={{
                fontFamily: 'var(--mono-font)',
                fontSize: 12,
                color: 'var(--err)',
                lineHeight: 1.5,
              }}
            >
              {errorPath}
            </code>
            <button
              type="button"
              onClick={() => {
                if (!slug) return;
                setViewerState(slug, 'EMPTY');
                void probe('manual');
              }}
              style={{
                border: 0,
                borderRadius: 999,
                padding: '10px 16px',
                font: '600 13px/1 var(--sans-font)',
                color: '#fff',
                background: 'var(--accent-deep)',
                cursor: 'pointer',
              }}
            >
              Reload
            </button>
          </div>
        ) : null}

        <ExportToast slug={slug} />

        {iframeSrc ? (
          <iframe
            ref={iframeRef}
            key={iframeSrc}
            title={slug ?? 'presentation'}
            src={iframeSrc}
            onLoad={() => {
              clearWatchdog();
              setIframeLoaded(true);
            }}
            style={{
              width: '100%',
              height: '100%',
              border: 0,
              opacity: viewerState === 'MOUNTED' && iframeLoaded ? 1 : 0,
              transition: 'opacity 200ms ease, filter 240ms ease',
              filter: isFlashing ? 'brightness(1.04)' : undefined,
              background: '#0f1220',
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
