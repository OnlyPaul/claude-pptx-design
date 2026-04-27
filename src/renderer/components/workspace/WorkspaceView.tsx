import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { useAppShellStore } from '../../store/app-shell';
import { useWorkspaceStore } from '../../store/workspace-store';
import { Chat } from './Chat';
import { Composer } from './Composer';
import { Splitter } from './Splitter';
import { Viewer } from './Viewer';

export function WorkspaceView(): ReactElement {
  const activeSlug = useAppShellStore((state) => state.activeSlug);
  const workspaceSplit = useWorkspaceStore((state) => state.workspaceSplit);
  const setWorkspaceSplit = useWorkspaceStore((state) => state.setWorkspaceSplit);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(0);

  useEffect(() => {
    void window.electronAPI.appGetWorkspaceSplit().then((ratio) => {
      setWorkspaceSplit(ratio);
    });
  }, [setWorkspaceSplit]);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const resizeObserver = new ResizeObserver((entries) => {
      const nextWidth = entries[0]?.contentRect.width ?? node.clientWidth;
      setContainerWidth(nextWidth);
    });
    resizeObserver.observe(node);
    setContainerWidth(node.clientWidth);
    return () => resizeObserver.disconnect();
  }, []);

  const leftWidth = useMemo(() => {
    if (containerWidth <= 0) return '38%';
    return Math.round(containerWidth * workspaceSplit);
  }, [containerWidth, workspaceSplit]);

  return (
    <div
      ref={containerRef}
      style={{
        flex: 1,
        minHeight: 0,
        display: 'flex',
        gap: 0,
        padding: 24,
        boxSizing: 'border-box',
      }}
    >
      <section
        aria-label="Chat workspace"
        style={{
          width: leftWidth,
          minWidth: 320,
          maxWidth: '70%',
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          borderRadius: '24px 0 0 24px',
          overflow: 'hidden',
          boxShadow: '0 18px 60px rgba(5, 8, 16, 0.18)',
        }}
      >
        <Chat slug={activeSlug} />
        <Composer />
      </section>
      <Splitter containerWidth={containerWidth} />
      <section
        aria-label="Presentation viewer"
        style={{
          flex: 1,
          minWidth: 640,
          minHeight: 0,
          display: 'flex',
        }}
      >
        <Viewer slug={activeSlug} />
      </section>
    </div>
  );
}
