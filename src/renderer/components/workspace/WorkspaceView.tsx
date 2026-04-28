import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { useAppShellStore } from '../../store/app-shell';
import { useWorkspaceStore } from '../../store/workspace-store';
import { Chat } from './Chat';
import { ChatHeader } from './ChatHeader';
import { Composer } from './Composer';
import { Splitter } from './Splitter';
import { Viewer } from './Viewer';

export function WorkspaceView(): ReactElement {
  const activeSlug = useAppShellStore((state) => state.activeSlug);
  const workspaceSplit = useWorkspaceStore((state) => state.workspaceSplit);
  const setWorkspaceSplit = useWorkspaceStore((state) => state.setWorkspaceSplit);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const didApplyInitialDefaultRef = useRef(false);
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

  // D-96 part 1: First-launch initial-default. When persisted ratio still equals
  // the schema default 0.38, compute a 360px-aware ratio (capped at 0.45 on
  // narrow windows). LOCAL-ONLY — does not write to config; uses the local
  // setter only. The 0.38-equality heuristic ensures this is a no-op once the
  // user drags (Splitter persists on mouseup, which moves the ratio away from
  // the default).
  useEffect(() => {
    if (containerWidth <= 0) return;
    if (didApplyInitialDefaultRef.current) return;
    if (Math.abs(workspaceSplit - 0.38) < 0.001) {
      const target = Math.min(0.45, 360 / containerWidth);
      setWorkspaceSplit(target);
    }
    didApplyInitialDefaultRef.current = true;
  }, [containerWidth, setWorkspaceSplit, workspaceSplit]);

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
        }}
      >
        <ChatHeader slug={activeSlug} />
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
