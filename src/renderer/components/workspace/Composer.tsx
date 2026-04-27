import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import { useAppShellStore } from '../../store/app-shell';
import { useWorkspaceStore } from '../../store/workspace-store';
import { ComposerMasthead } from './ComposerMasthead';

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
  return includeSpeakerNotes
    ? `→ /deck --use-speak-notes ${trimmed}`
    : `→ /deck ${trimmed}`;
}

export function Composer(): ReactElement {
  const activeSlug = useAppShellStore((state) => state.activeSlug);
  const openWorkspaceForSlug = useAppShellStore((state) => state.openWorkspaceForSlug);
  const isFirstMessageBySlug = useWorkspaceStore((state) => state.isFirstMessageBySlug);
  const includesSpeakerNotesBySlug = useWorkspaceStore((state) => state.includesSpeakerNotesBySlug);
  const setIsFirstMessage = useWorkspaceStore((state) => state.setIsFirstMessage);
  const setSpeakerNotes = useWorkspaceStore((state) => state.setSpeakerNotes);
  const setViewerState = useWorkspaceStore((state) => state.setViewerState);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [draft, setDraft] = useState('');
  const [draftSpeakerNotes, setDraftSpeakerNotes] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isFirstMessage = activeSlug ? (isFirstMessageBySlug[activeSlug] ?? false) : true;
  const includeSpeakerNotes = activeSlug
    ? (includesSpeakerNotesBySlug[activeSlug] ?? false)
    : draftSpeakerNotes;
  const placeholder = isFirstMessage ? 'Describe your deck…' : 'Reply to the agent…';
  const preview = useMemo(
    () => commandPreview(draft, includeSpeakerNotes),
    [draft, includeSpeakerNotes],
  );

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  async function submit(): Promise<void> {
    const trimmed = draft.trim();
    if (!trimmed || isSending) return;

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
    if (event.key !== 'Enter' || event.shiftKey || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    void submit();
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: isFirstMessage ? 1 : undefined,
      }}
    >
      {isFirstMessage ? <ComposerMasthead /> : null}
      <div
        style={{
          borderTop: isFirstMessage ? 0 : '1px solid var(--rule)',
          padding: 16,
          background: 'rgba(245, 246, 249, 0.92)',
        }}
      >
        <div
          style={{
            border: '1px solid var(--rule)',
            borderRadius: 16,
            background: 'var(--paper)',
            boxShadow: '0 12px 30px rgba(14, 17, 25, 0.06)',
          }}
        >
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            rows={4}
            style={{
              width: '100%',
              resize: 'none',
              border: 0,
              outline: 'none',
              background: 'transparent',
              padding: '18px 18px 12px',
              font: '400 16px/1.5 var(--sans-font)',
              color: 'var(--ink)',
              boxSizing: 'border-box',
            }}
          />
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              borderTop: '1px solid var(--rule)',
              padding: '12px 16px 14px',
            }}
          >
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                font: '500 12px/1 var(--sans-font)',
                color: 'var(--muted)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={includeSpeakerNotes}
                onChange={(event) => {
                  if (activeSlug) {
                    setSpeakerNotes(activeSlug, event.target.checked);
                  } else {
                    setDraftSpeakerNotes(event.target.checked);
                  }
                }}
              />
              Include speaker notes
            </label>
            <div
              style={{
                flex: 1,
                minWidth: 0,
                font: '400 12px/1.5 var(--mono-font)',
                color: 'var(--muted)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {preview}
            </div>
            <button
              type="button"
              onClick={() => {
                void submit();
              }}
              disabled={!draft.trim() || isSending}
              style={{
                border: 0,
                borderRadius: 999,
                padding: '10px 16px',
                font: '600 13px/1 var(--sans-font)',
                color: '#fff',
                background: !draft.trim() || isSending ? 'var(--muted-soft)' : 'var(--accent-deep)',
                cursor: !draft.trim() || isSending ? 'not-allowed' : 'pointer',
              }}
            >
              Send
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
