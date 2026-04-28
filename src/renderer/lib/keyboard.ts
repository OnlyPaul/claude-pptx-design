import { useEffect } from 'react';

export function isInputFocused(): boolean {
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return true;
  return el.getAttribute('contenteditable') === 'true';
}

export function isViewerFocused(viewerEl: HTMLElement | null): boolean {
  if (!viewerEl) return false;
  const active = document.activeElement as HTMLElement | null;
  if (!active) return false;
  if (viewerEl.contains(active)) return true;
  if (active.tagName === 'IFRAME') return true;
  return false;
}

export interface KeyboardCallbacks {
  newDeck: () => void;
  toggleChatCollapsed: () => void;
  flashSettingsTooltip: () => void;
  toggleFullscreen: () => void;
  exitFullscreen: () => void;
  navigatePrev: () => void;
  navigateNext: () => void;
  getViewerEl: () => HTMLElement | null;
}

export function useGlobalShortcuts(cb: KeyboardCallbacks): void {
  useEffect(() => {
    function onKey(e: KeyboardEvent): void {
      const meta = e.metaKey || e.ctrlKey;
      const inInput = isInputFocused();

      if (meta && (e.key === 'n' || e.key === 'N')) {
        e.preventDefault();
        cb.newDeck();
        return;
      }

      if (meta && e.key === ',') {
        e.preventDefault();
        cb.flashSettingsTooltip();
        return;
      }

      if (meta && (e.key === 'b' || e.key === 'B')) {
        if (inInput) return;
        e.preventDefault();
        cb.toggleChatCollapsed();
        return;
      }

      if (e.key === 'Escape') {
        cb.exitFullscreen();
        return;
      }

      if (inInput) return;

      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        cb.toggleFullscreen();
        return;
      }

      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (!isViewerFocused(cb.getViewerEl())) return;
        e.preventDefault();
        if (e.key === 'ArrowLeft') cb.navigatePrev();
        else cb.navigateNext();
      }
    }

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cb]);
}
