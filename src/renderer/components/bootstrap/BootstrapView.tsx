import { useEffect, type ReactElement } from 'react';
import type { BootstrapDepRow, DepName } from '../../../main/ipc.js';
import { useBootstrapStore } from '../../store/bootstrap-store.js';
import { BootstrapRow } from './BootstrapRow.js';

const DISPLAY_NAMES: Record<DepName, string> = {
  node: 'Node',
  pnpm: 'pnpm',
  python3: 'Python 3',
  uv: 'uv',
  playwrightChromium: 'Playwright Chromium',
  libreoffice: 'LibreOffice',
};

export interface BootstrapViewProps {
  onAllRequiredGreen: () => void;
}

export function BootstrapView({ onAllRequiredGreen }: BootstrapViewProps): ReactElement {
  const status = useBootstrapStore((state) => state.status);
  const setStatus = useBootstrapStore((state) => state.setStatus);
  const appendInstallLine = useBootstrapStore((state) => state.appendInstallLine);
  const onInstallDone = useBootstrapStore((state) => state.onInstallDone);

  useEffect(() => {
    const offStatus = window.electronAPI.onBootstrapStatus(setStatus);
    const offLine = window.electronAPI.onBootstrapInstallLine(appendInstallLine);
    const offDone = window.electronAPI.onBootstrapInstallDone(onInstallDone);

    void window.electronAPI.bootstrapProbe().then(setStatus);

    return () => {
      offStatus();
      offLine();
      offDone();
    };
  }, [appendInstallLine, onInstallDone, setStatus]);

  const rows: BootstrapDepRow[] = status?.deps ?? [];
  const allRequiredGreen = status?.ok ?? false;
  const regressedRequired = status?.deps.filter((dep) => dep.required && dep.status === 'regressed') ?? [];
  const regressedOptional =
    status?.deps.filter((dep) => !dep.required && dep.status === 'regressed') ?? [];

  const isLocked = (index: number): { locked: boolean; reason?: string } => {
    const row = rows[index];
    if (!row?.required) {
      return { locked: false };
    }

    for (let i = 0; i < index; i += 1) {
      const earlier = rows[i];
      if (earlier?.required && earlier.status !== 'ok') {
        return {
          locked: true,
          reason: `Install ${DISPLAY_NAMES[earlier.name]} first.`,
        };
      }
    }

    return { locked: false };
  };

  return (
    <main
      aria-labelledby="bootstrap-h1"
      style={{
        background: 'var(--paper)',
        color: 'var(--ink)',
        display: 'flex',
        flex: 1,
        flexDirection: 'column',
        overflow: 'auto',
      }}
    >
      <div style={{ margin: '0 auto', maxWidth: 760, padding: '48px 32px 64px', width: '100%' }}>
        <h1
          id="bootstrap-h1"
          style={{ color: 'var(--ink)', font: '600 20px var(--display-font)', marginBottom: 24 }}
        >
          Set up claude-pptx-design
        </h1>

        {regressedRequired.length > 0 && (
          <div
            role="alert"
            style={{
              background: 'rgba(226, 106, 106, 0.08)',
              border: '1px solid var(--err)',
              borderRadius: 8,
              color: 'var(--err)',
              font: '400 14px var(--sans-font)',
              marginBottom: 24,
              padding: 16,
            }}
          >
            {regressedRequired
              .map(
                (dep) =>
                  `${DISPLAY_NAMES[dep.name]} was removed since your last session. Reinstall to continue.`,
              )
              .join(' ')}
          </div>
        )}

        {regressedOptional.length > 0 && regressedRequired.length === 0 && (
          <div
            role="status"
            style={{
              background: 'rgba(224, 168, 74, 0.10)',
              border: '1px solid var(--warn)',
              borderRadius: 8,
              color: 'var(--warn)',
              font: '400 14px var(--sans-font)',
              marginBottom: 24,
              padding: 16,
            }}
          >
            LibreOffice is missing — PPTX export still works via Playwright.
          </div>
        )}

        {status === null ? (
          <div style={{ color: 'var(--muted)', font: '400 14px var(--sans-font)' }}>
            Probing your environment…
          </div>
        ) : (
          <ul
            style={{
              border: '1px solid var(--rule)',
              borderRadius: 12,
              listStyle: 'none',
              margin: 0,
              overflow: 'hidden',
              padding: 0,
            }}
          >
            {rows.map((row, index) => {
              const { locked, reason } = isLocked(index);
              return (
                <BootstrapRow
                  key={row.name}
                  row={row}
                  isLocked={locked}
                  {...(reason ? { lockedReason: reason } : {})}
                />
              );
            })}
          </ul>
        )}

        {allRequiredGreen && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 32 }}>
            <button
              type="button"
              onClick={onAllRequiredGreen}
              style={{
                background: 'linear-gradient(180deg, #6e8aff 0%, #4d6bef 100%)',
                border: 'none',
                borderRadius: 8,
                color: '#fff',
                cursor: 'pointer',
                font: '600 14px var(--sans-font)',
                padding: '12px 24px',
              }}
            >
              Continue to gallery
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
