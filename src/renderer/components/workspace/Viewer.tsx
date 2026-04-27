import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { useSessionStatusStore } from '../../store/session-status-store';
import { useViewerStore } from '../../store/viewer-store';
import { useWorkspaceStore, type ViewerStateName } from '../../store/workspace-store';

interface ViewerProps {
  slug: string | null;
}

const WATCHDOG_MS = 5000;

function spinner(): ReactElement {
  return (
    <div
      aria-hidden="true"
      style={{
        width: 16,
        height: 16,
        borderRadius: '50%',
        border: '1px solid var(--muted-soft)',
        borderTopColor: 'var(--accent-deep)',
        animation: 'workspace-spin 1s linear infinite',
      }}
    />
  );
}

export function Viewer({ slug }: ViewerProps): ReactElement {
  const currentPort = useViewerStore((state) => state.currentPort);
  const setPort = useViewerStore((state) => state.setPort);
  const viewerStateBySlug = useWorkspaceStore((state) => state.viewerStateBySlug);
  const viewerLastErrorPathBySlug = useWorkspaceStore((state) => state.viewerLastErrorPathBySlug);
  const setViewerState = useWorkspaceStore((state) => state.setViewerState);
  const sessionStatus = useSessionStatusStore((state) =>
    slug ? state.sessionStateBySlug[slug] : undefined,
  );
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const watchdogRef = useRef<number | null>(null);

  const viewerState: ViewerStateName = slug ? (viewerStateBySlug[slug] ?? 'EMPTY') : 'EMPTY';
  const errorPath = slug ? (viewerLastErrorPathBySlug[slug] ?? '') : '';
  const iframeSrc = useMemo(() => {
    if (!slug || !currentPort) return '';
    return `http://127.0.0.1:${currentPort}/${slug}/presentation.html`;
  }, [currentPort, slug]);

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
        setIframeLoaded(false);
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
    if (currentPort !== null) return;
    void window.electronAPI.serverGetPort().then((port) => setPort(port));
  }, [currentPort, setPort]);

  useEffect(() => {
    if (!slug) return;
    void probe('initial');
  }, [probe, slug]);

  useEffect(() => {
    const offReload = window.electronAPI.onViewerReload((payload) => {
      if (payload.slug !== slug) return;
      void probe('reload');
    });
    return () => {
      offReload();
    };
  }, [probe, slug]);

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
        position: 'relative',
        overflow: 'hidden',
        borderRadius: 24,
        background: 'var(--paper)',
        boxShadow: '0 18px 60px rgba(5, 8, 16, 0.18)',
      }}
    >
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
            opacity: viewerState === 'EMPTY' ? 1 : 0,
            pointerEvents: viewerState === 'EMPTY' ? 'auto' : 'none',
            transition: 'opacity 200ms ease',
          }}
        >
          {spinner()}
          <div style={{ color: 'var(--ink)', font: '500 16px/1.4 var(--sans-font)' }}>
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
            gap: 12,
            padding: 24,
            textAlign: 'center',
          }}
        >
          <div style={{ color: 'var(--ink)', font: '600 20px/1.2 var(--sans-font)' }}>
            Couldn't load the deck.
          </div>
          <div style={{ color: 'var(--err)', font: '400 12px/1.5 var(--mono-font)' }}>
            {errorPath}
          </div>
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

      {iframeSrc ? (
        <iframe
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
            transition: 'opacity 200ms ease',
            background: '#fff',
          }}
        />
      ) : null}
    </div>
  );
}
