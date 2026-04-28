import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import { useAppShellStore } from '../../store/app-shell';
import { useSessionStatusStore } from '../../store/session-status-store';
import { useWorkspaceStore } from '../../store/workspace-store';
import { ComposerBackChip } from './ComposerBackChip';
import { ComposerMasthead } from './ComposerMasthead';
import { ComposerStarters } from './ComposerStarters';

const STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'for',
  'with',
  'on',
  'in',
  'to',
  'of',
  'and',
  'or',
  'is',
  'are',
  'be',
  'as',
  'at',
  'by',
  'from',
  'into',
  'this',
  'that',
]);

const SLUG_COLLISION_ERR = 'A deck with this name exists. Try a slightly different prompt.';

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function todayStamp(): string {
  const date = new Date();
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function slugWords(prompt: string): string[] {
  const cleaned = prompt
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter(Boolean);
  const significant = cleaned.filter((word) => !STOP_WORDS.has(word));
  return (significant.length > 0 ? significant : cleaned).slice(0, 3);
}

async function generateSlug(prompt: string): Promise<string | null> {
  const words = slugWords(prompt);
  const suffix = words.length > 0 ? words.join('-') : 'deck';
  const base = `${todayStamp()}-${suffix}`;
  const decks = await window.electronAPI.galleryList();
  const taken = new Set(decks.map((deck) => deck.slug));
  if (!taken.has(base)) return base;
  for (let index = 2; index <= 50; index += 1) {
    const candidate = `${base}-${index}`;
    if (!taken.has(candidate)) return candidate;
  }
  return null;
}

function commandPreview(prompt: string, includeSpeakerNotes: boolean): string {
  const trimmed = prompt.trim() || '...';
  return includeSpeakerNotes ? `→ /deck --use-speak-notes ${trimmed}` : `→ /deck ${trimmed}`;
}

function SendIcon(): ReactElement {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m22 2-7 20-4-9-9-4z" />
      <path d="M22 2 11 13" />
    </svg>
  );
}

export function Composer(): ReactElement {
  const activeSlug = useAppShellStore((state) => state.activeSlug);
  const openWorkspaceForSlug = useAppShellStore((state) => state.openWorkspaceForSlug);
  const isFirstMessageBySlug = useWorkspaceStore((state) => state.isFirstMessageBySlug);
  const includesSpeakerNotesBySlug = useWorkspaceStore((state) => state.includesSpeakerNotesBySlug);
  const setIsFirstMessage = useWorkspaceStore((state) => state.setIsFirstMessage);
  const setSpeakerNotes = useWorkspaceStore((state) => state.setSpeakerNotes);
  const setViewerState = useWorkspaceStore((state) => state.setViewerState);
  const sessionState = useSessionStatusStore((state) =>
    activeSlug ? state.sessionStateBySlug[activeSlug] : undefined,
  );
  const requestCancel = useSessionStatusStore((state) => state.requestCancel);
  const clearCancel = useSessionStatusStore((state) => state.clearCancel);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [draft, setDraft] = useState('');
  const [draftSpeakerNotes, setDraftSpeakerNotes] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isFirstMessage = activeSlug ? (isFirstMessageBySlug[activeSlug] ?? false) : true;
  const includeSpeakerNotes = activeSlug
    ? (includesSpeakerNotesBySlug[activeSlug] ?? false)
    : draftSpeakerNotes;
  const placeholder = isFirstMessage
    ? 'A 10-slide pitch about analytics, brand-aware, exec audience…'
    : 'Iterate on the deck…';
  const preview = useMemo(
    () => commandPreview(draft, includeSpeakerNotes),
    [draft, includeSpeakerNotes],
  );
  const canStop = sessionState === 'STREAMING' || sessionState === 'TOOL_PENDING';

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  function setIncludeSpeakerNotes(on: boolean): void {
    if (activeSlug) {
      setSpeakerNotes(activeSlug, on);
    } else {
      setDraftSpeakerNotes(on);
    }
  }

  async function submit(): Promise<void> {
    const trimmed = draft.trim();
    if (!trimmed || isSending) return;
    if (canStop) {
      setError('Agent is still running. Click Stop or wait for completion before sending another message.');
      return;
    }

    setError(null);
    setIsSending(true);

    try {
      if (isFirstMessage) {
        const slug = await generateSlug(trimmed);
        if (!slug) {
          setError(SLUG_COLLISION_ERR);
          return;
        }

        setSpeakerNotes(slug, includeSpeakerNotes);
        setViewerState(slug, 'EMPTY');
        openWorkspaceForSlug(slug);
        const acquired = await window.electronAPI.sessionAcquire(slug);
        if (!acquired.ok) {
          setError('Unable to start the agent session.');
          return;
        }

        const command = includeSpeakerNotes
          ? `/deck --use-speak-notes ${trimmed}`
          : `/deck ${trimmed}`;
        clearCancel(slug);
        const sent = await window.electronAPI.acpSend(slug, command);
        if (!sent.ok) {
          setError('Unable to send your prompt.');
          return;
        }

        setIsFirstMessage(slug, false);
        setDraft('');
        return;
      }

      if (!activeSlug) return;
      const acquired = await window.electronAPI.sessionAcquire(activeSlug);
      if (!acquired.ok) {
        setError('Unable to start the agent session.');
        return;
      }
      clearCancel(activeSlug);
      const sent = await window.electronAPI.acpSend(activeSlug, trimmed);
      if (!sent.ok) {
        setError('Unable to send your prompt.');
        return;
      }
      setDraft('');
    } finally {
      setIsSending(false);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key !== 'Enter') return;
    if (event.shiftKey) return; // Shift+Enter = newline
    // Plain Enter, Cmd+Enter, and Ctrl+Enter all submit (D-88)
    event.preventDefault();
    void submit();
  }

  async function stopTurn(): Promise<void> {
    if (!activeSlug) return;
    requestCancel(activeSlug);
    await window.electronAPI.chatStop(activeSlug);
  }

  if (isFirstMessage) {
    return (
      <div
        style={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          minHeight: 0,
        }}
      >
        <div style={{ padding: '20px 28px' }}>
          <ComposerBackChip onClick={() => useAppShellStore.getState().goToGallery()} />
        </div>
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            padding: '0 64px 80px',
            maxWidth: 920,
            margin: '0 auto',
            width: '100%',
            boxSizing: 'border-box',
          }}
        >
          <ComposerMasthead />

          <div
            className="glass-strong fade-up"
            style={{
              padding: 4,
              borderRadius: 16,
              animationDelay: '180ms',
              background: 'rgba(255,255,255,0.78)',
              border: '0.5px solid rgba(255,255,255,0.85)',
              boxShadow:
                '0 1px 0 rgba(255,255,255,0.8) inset, 0 0 0 0.5px rgba(14,17,25,0.08), 0 12px 40px rgba(14,17,25,0.10), 0 2px 8px rgba(14,17,25,0.06)',
              backdropFilter: 'blur(24px) saturate(1.7)',
              WebkitBackdropFilter: 'blur(24px) saturate(1.7)',
            }}
          >
            <div style={{ position: 'relative', padding: '20px 22px 14px' }}>
              <textarea
                ref={textareaRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onKeyDown}
                disabled={isSending}
                placeholder={placeholder}
                rows={3}
                style={{
                  width: '100%',
                  border: 'none',
                  outline: 'none',
                  resize: 'none',
                  background: 'transparent',
                  font: '400 18px/1.5 var(--sans-font)',
                  color: 'var(--ink)',
                  minHeight: 84,
                  boxSizing: 'border-box',
                }}
              />
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 14px',
                borderTop: '0.5px solid var(--rule)',
                background: 'rgba(245,246,249,0.6)',
                borderRadius: '0 0 14px 14px',
              }}
            >
              {/* Speaker-notes 2-state pill toggle (D-86) */}
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '3px 4px 3px 10px',
                  borderRadius: 999,
                  border: '0.5px solid var(--rule)',
                  background: 'rgba(14,17,25,0.02)',
                  fontSize: 12,
                }}
              >
                <span style={{ color: 'var(--muted)', fontWeight: 500 }}>Speaker notes</span>
                {(['off', 'on'] as const).map((id) => {
                  const active = (includeSpeakerNotes ? 'on' : 'off') === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setIncludeSpeakerNotes(id === 'on')}
                      style={{
                        border: 0,
                        padding: '4px 9px',
                        borderRadius: 999,
                        background: active ? 'var(--ink)' : 'transparent',
                        color: active ? '#fff' : 'var(--muted)',
                        font: '500 11px var(--sans-font)',
                        cursor: 'pointer',
                        transition: 'background 140ms ease, color 140ms ease',
                      }}
                    >
                      {id === 'on' ? 'On' : 'Off'}
                    </button>
                  );
                })}
              </div>

              {/* Attach design system — disabled stub (D-93) */}
              <button
                type="button"
                disabled
                title="Coming in a later phase"
                style={{
                  border: '0.5px dashed var(--rule-strong)',
                  background: 'rgba(110,138,255,0.06)',
                  color: 'var(--accent-deep)',
                  borderRadius: 999,
                  padding: '6px 11px',
                  font: '500 11.5px var(--sans-font)',
                  cursor: 'not-allowed',
                  opacity: 0.6,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 12 12"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <title>sparkle</title>
                  <path d="M6 1.5L7 5l3.5 1L7 7l-1 3.5L5 7 1.5 6 5 5z" />
                </svg>
                Attach design system
              </button>

              <span style={{ flex: 1 }} />

              {/* ⌘↵ hint (D-88) */}
              <span
                style={{
                  font: '11px var(--mono-font)',
                  color: 'var(--muted-soft)',
                  marginRight: 8,
                }}
              >
                ⌘↵
              </span>

              {/* Submit button — Start on first message, Send afterwards (D-89) */}
              <button
                type="button"
                onClick={() => void submit()}
                disabled={isSending || canStop || !draft.trim()}
                aria-label={isFirstMessage ? 'Start deck generation' : 'Send message'}
                style={{
                  border: 0,
                  borderRadius: 9999,
                  width: 34,
                  height: 28,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 0,
                  color: '#fff',
                  background:
                    !draft.trim() || isSending || canStop
                      ? 'var(--muted-soft)'
                      : 'var(--accent-deep)',
                  cursor: !draft.trim() || isSending || canStop ? 'not-allowed' : 'pointer',
                }}
              >
                <SendIcon />
              </button>
            </div>
          </div>

          {/* Command preview — separate chip BELOW card (D-87) */}
          <div
            className="fade-up"
            style={{
              marginTop: 14,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontSize: 12,
              color: 'var(--muted)',
              animationDelay: '240ms',
            }}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 14 14"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              style={{ color: 'var(--muted)', flexShrink: 0 }}
            >
              <title>terminal</title>
              <rect x="1.5" y="2.5" width="11" height="9" rx="1" />
              <path d="M3.5 5.5l2 1.5-2 1.5" />
              <path d="M7 9h3" />
            </svg>
            <span>First message to Claude Code:</span>
            <code
              style={{
                fontFamily: 'var(--mono-font)',
                fontSize: 12,
                padding: '3px 9px',
                borderRadius: 6,
                background: 'rgba(14,17,25,0.05)',
                color: 'var(--ink-soft)',
                border: '0.5px solid var(--rule)',
                maxWidth: 600,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {preview}
            </code>
          </div>

          {error && <div style={{ marginTop: 12, color: 'var(--err)', fontSize: 13 }}>{error}</div>}

          <ComposerStarters
            onPick={(label) => {
              setDraft(label);
              textareaRef.current?.focus();
            }}
          />
        </div>
      </div>
    );
  }

  // Streaming-flow shape (isFirstMessage === false) — preserved unchanged per D-104.
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div
        style={{
          borderTop: '1px solid var(--rule)',
          padding: 16,
          background: 'rgba(245, 246, 249, 0.92)',
        }}
      >
        <div
          style={{
            border: '1px solid var(--rule)',
            borderRadius: 12,
            background: 'rgba(255,255,255,0.85)',
            boxShadow: '0 8px 24px rgba(14, 17, 25, 0.06)',
            padding: '10px 12px',
          }}
        >
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            rows={2}
            style={{
              width: '100%',
              resize: 'none',
              border: 0,
              outline: 'none',
              background: 'transparent',
              padding: 0,
              font: '400 13px/1.45 var(--sans-font)',
              color: 'var(--ink)',
              boxSizing: 'border-box',
            }}
          />
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginTop: 6,
            }}
          >
            <span style={{ flex: 1 }} />
            {canStop ? (
              <button
                type="button"
                onClick={() => {
                  void stopTurn();
                }}
                style={{
                  border: '1px solid var(--rule)',
                  borderRadius: 999,
                  padding: '6px 12px',
                  font: '600 12px/1 var(--sans-font)',
                  color: 'var(--ink)',
                  background: 'transparent',
                  cursor: 'pointer',
                }}
                onMouseEnter={(event) => {
                  event.currentTarget.style.background = 'var(--rule)';
                }}
                onMouseLeave={(event) => {
                  event.currentTarget.style.background = 'transparent';
                }}
              >
                Stop
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                void submit();
              }}
              disabled={!draft.trim() || isSending || canStop}
              aria-label="Send message"
              style={{
                border: 0,
                borderRadius: 9999,
                width: 34,
                height: 28,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 0,
                color: '#fff',
                background:
                  !draft.trim() || isSending || canStop
                    ? 'var(--muted-soft)'
                    : 'var(--accent-deep)',
                cursor: !draft.trim() || isSending || canStop ? 'not-allowed' : 'pointer',
              }}
            >
              <SendIcon />
            </button>
          </div>
        </div>
      </div>
      {error ? (
        <div
          style={{
            marginTop: 8,
            font: '400 12px/1.5 var(--sans-font)',
            color: 'var(--err)',
          }}
        >
          {error}
        </div>
      ) : null}
    </div>
  );
}
