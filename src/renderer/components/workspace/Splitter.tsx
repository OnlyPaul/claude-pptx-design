import { useCallback, useEffect, useRef, type KeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactElement } from 'react';
import { useWorkspaceStore } from '../../store/workspace-store';

interface SplitterProps {
  containerWidth: number;
}

const MIN_CHAT_PX = 320;
const MIN_VIEWER_PX = 640;
const RATIO_MIN = 0.20;
const RATIO_MAX = 0.70;
const SNAP_TARGET_PX = 360;
const SNAP_RADIUS_PX = 20;

function clamp(proposed: number, containerWidth: number): number {
  if (containerWidth <= 0) {
    return Math.max(RATIO_MIN, Math.min(RATIO_MAX, proposed));
  }

  const minByChat = MIN_CHAT_PX / containerWidth;
  const maxByViewer = (containerWidth - MIN_VIEWER_PX) / containerWidth;
  const lower = Math.max(RATIO_MIN, minByChat);
  const upper = Math.min(RATIO_MAX, maxByViewer);
  return Math.max(lower, Math.min(upper, proposed));
}

/**
 * D-96 part 2: 360px snap zone. Runs clamp() FIRST, then if the clamped result
 * lands within ±20px of 360px, snaps to 360px (re-applying clamp to honor
 * MIN_CHAT_PX/MIN_VIEWER_PX). Snap operates STRICTLY INSIDE clamp's output —
 * never as an equality bypass (RESEARCH Pitfall 6).
 */
function clampWithSnap(proposed: number, containerWidth: number): number {
  const clamped = clamp(proposed, containerWidth);
  if (containerWidth <= 0) return clamped;
  const proposedPx = clamped * containerWidth;
  if (Math.abs(proposedPx - SNAP_TARGET_PX) <= SNAP_RADIUS_PX) {
    return clamp(SNAP_TARGET_PX / containerWidth, containerWidth);
  }
  return clamped;
}

export function Splitter({ containerWidth }: SplitterProps): ReactElement {
  const workspaceSplit = useWorkspaceStore((state) => state.workspaceSplit);
  const chatCollapsed = useWorkspaceStore((state) => state.chatCollapsed);
  const setWorkspaceSplit = useWorkspaceStore((state) => state.setWorkspaceSplit);
  const setChatCollapsed = useWorkspaceStore((state) => state.setChatCollapsed);
  const draggingRef = useRef(false);
  const lastCommittedRef = useRef(workspaceSplit);

  const commit = useCallback((ratio: number): void => {
    void window.electronAPI.appSetWorkspaceSplit(ratio).then((result) => {
      if (result.ok) lastCommittedRef.current = ratio;
    });
  }, []);

  const onMouseMove = useCallback(
    (event: MouseEvent) => {
      if (!draggingRef.current || containerWidth <= 0) return;
      setWorkspaceSplit(clampWithSnap(event.clientX / containerWidth, containerWidth));
    },
    [containerWidth, setWorkspaceSplit],
  );

  const onMouseUp = useCallback(() => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', onMouseUp);
    const ratio = useWorkspaceStore.getState().workspaceSplit;
    if (Math.abs(ratio - lastCommittedRef.current) > 0.001) {
      commit(ratio);
    }
  }, [commit, onMouseMove]);

  const onMouseDown = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      event.preventDefault();
      draggingRef.current = true;
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    },
    [onMouseMove, onMouseUp],
  );

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (containerWidth <= 0) return;
      const step = 8 / containerWidth;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        const next = clampWithSnap(workspaceSplit - step, containerWidth);
        setWorkspaceSplit(next);
        commit(next);
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        const next = clampWithSnap(workspaceSplit + step, containerWidth);
        setWorkspaceSplit(next);
        commit(next);
      }
    },
    [commit, containerWidth, setWorkspaceSplit, workspaceSplit],
  );

  useEffect(
    () => () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    },
    [onMouseMove, onMouseUp],
  );

  if (chatCollapsed) {
    return (
      <button
        type="button"
        aria-label="Re-expand chat"
        title="Show chat"
        onClick={() => setChatCollapsed(false)}
        style={{
          width: 8,
          flexShrink: 0,
          border: 0,
          margin: 0,
          padding: 0,
          cursor: 'pointer',
          background:
            'linear-gradient(90deg, rgba(110,138,255,0.05) 0, rgba(110,138,255,0.32) 50%, rgba(110,138,255,0.05) 100%)',
        }}
      />
    );
  }

  return (
    <hr
      aria-orientation="vertical"
      aria-valuemin={RATIO_MIN * 100}
      aria-valuemax={RATIO_MAX * 100}
      aria-valuenow={Math.round(workspaceSplit * 100)}
      tabIndex={0}
      onMouseDown={onMouseDown}
      onKeyDown={onKeyDown}
      style={{
        width: 8,
        cursor: 'col-resize',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'stretch',
        flexShrink: 0,
        outline: 'none',
        border: 0,
        margin: 0,
        background:
          'linear-gradient(90deg, transparent 0, transparent 2px, var(--rule-strong) 2px, var(--rule-strong) 6px, transparent 6px, transparent 100%)',
      }}
    />
  );
}
