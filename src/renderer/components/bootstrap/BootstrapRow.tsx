import { type ReactElement, useState } from 'react';
import type { BootstrapDepRow, DepName } from '../../../main/ipc.js';
import { useBootstrapStore, type InstallStatus } from '../../store/bootstrap-store.js';
import { HelpText } from './HelpText.js';
import { InstallLogPane } from './InstallLogPane.js';

const DISPLAY_NAMES: Record<DepName, string> = {
  node: 'Node',
  pnpm: 'pnpm',
  python3: 'Python 3',
  uv: 'uv',
  playwrightChromium: 'Playwright Chromium',
  libreoffice: 'LibreOffice',
};

interface BootstrapRowProps {
  row: BootstrapDepRow;
  isLocked: boolean;
  lockedReason?: string;
}

export function BootstrapRow({ row, isLocked, lockedReason }: BootstrapRowProps): ReactElement {
  const installStatus: InstallStatus = useBootstrapStore(
    (state) => state.installStatusByDep[row.name] ?? 'idle',
  );
  const expanded = useBootstrapStore((state) => state.expandedDeps.has(row.name));
  const toggleExpanded = useBootstrapStore((state) => state.toggleExpanded);
  const setInstallStatus = useBootstrapStore((state) => state.setInstallStatus);
  const setStatus = useBootstrapStore((state) => state.setStatus);
  const clearInstallLog = useBootstrapStore((state) => state.clearInstallLog);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const isInstalling = installStatus === 'installing';
  const isFailed = installStatus === 'failed';
  const showLog = isInstalling || isFailed;

  const onInstall = async (): Promise<void> => {
    setConfirmCancel(false);
    clearInstallLog(row.name);
    setInstallStatus(row.name, 'installing');
    const result = await window.electronAPI.bootstrapInstall(row.name);
    if (!result.ok) {
      setInstallStatus(row.name, 'failed');
    }
  };

  const onRecheck = async (): Promise<void> => {
    const nextStatus = await window.electronAPI.bootstrapProbe();
    setStatus(nextStatus);
  };

  const onCancel = async (): Promise<void> => {
    await window.electronAPI.bootstrapCancelInstall(row.name);
    setInstallStatus(row.name, 'failed');
    setConfirmCancel(false);
  };

  const bulletColor =
    row.status === 'ok' ? 'var(--ok)' : row.required ? 'var(--err)' : 'var(--warn)';

  const description =
    row.status === 'ok'
      ? `Installed${typeof row.pathOrFlag === 'string' ? ` at ${row.pathOrFlag}` : ''}`
      : row.required
        ? `${DISPLAY_NAMES[row.name]} is required to continue. Install it to proceed.`
        : `${DISPLAY_NAMES[row.name]} is optional. PPTX export still works without it via Playwright.`;

  const buttonLabel =
    installStatus === 'installing'
      ? 'Installing…'
      : installStatus === 'failed'
        ? 'Try again'
        : 'Install';

  return (
    <li
      // biome-ignore lint/a11y/noRedundantRoles: kept for the plan's explicit accessibility acceptance check.
      role="listitem"
      aria-busy={isInstalling}
      style={{
        background: 'var(--paper)',
        borderBottom: '1px solid var(--rule)',
        opacity: isLocked && row.status !== 'ok' ? 0.5 : 1,
        listStyle: 'none',
      }}
    >
      <div style={{ alignItems: 'center', display: 'flex', gap: 16, padding: '24px' }}>
        <span
          aria-hidden="true"
          style={{
            background: row.required ? bulletColor : 'transparent',
            border: `2px solid ${bulletColor}`,
            borderRadius: '50%',
            flexShrink: 0,
            height: 12,
            width: 12,
          }}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ color: 'var(--ink)', font: '600 14px var(--sans-font)' }}>
            {DISPLAY_NAMES[row.name]}
          </div>
          <div
            style={{
              color: 'var(--muted)',
              font: '400 14px var(--sans-font)',
              lineHeight: 1.5,
              marginTop: 4,
            }}
          >
            {description}
          </div>
          {isFailed && (
            <div
              style={{
                color: 'var(--err)',
                font: '400 14px var(--sans-font)',
                lineHeight: 1.5,
                marginTop: 8,
              }}
            >
              Install failed. See log below for details, or run the command manually.
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => toggleExpanded(row.name)}
          aria-controls={`help-${row.name}`}
          aria-expanded={expanded}
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--muted)',
            cursor: 'pointer',
            font: '400 12px var(--mono-font)',
            letterSpacing: '0.08em',
            padding: '4px 8px',
            textTransform: 'uppercase',
          }}
        >
          {expanded ? '▾' : '▸'} What is this?
        </button>
        {row.status !== 'ok' && !isInstalling && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              onClick={onInstall}
              disabled={isLocked}
              title={isLocked ? lockedReason : undefined}
              style={{
                background: isFailed ? 'transparent' : 'linear-gradient(180deg, #6e8aff 0%, #4d6bef 100%)',
                border: isFailed ? '1px solid var(--err)' : 'none',
                borderRadius: 8,
                color: isFailed ? 'var(--err)' : '#fff',
                cursor: isLocked ? 'not-allowed' : 'pointer',
                font: '600 14px var(--sans-font)',
                opacity: isLocked ? 0.5 : 1,
                padding: '8px 16px',
              }}
            >
              {buttonLabel}
            </button>
            <button
              type="button"
              onClick={onRecheck}
              style={{
                background: 'transparent',
                border: '1px solid var(--rule-strong)',
                borderRadius: 8,
                color: 'var(--ink)',
                cursor: 'pointer',
                font: '600 14px var(--sans-font)',
                padding: '8px 16px',
              }}
            >
              I installed it, recheck
            </button>
          </div>
        )}
        {isInstalling && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              onClick={() => setConfirmCancel((value) => !value)}
              style={{
                background: 'linear-gradient(180deg, #6e8aff 0%, #4d6bef 100%)',
                border: 'none',
                borderRadius: 8,
                color: '#fff',
                cursor: 'pointer',
                font: '600 14px var(--sans-font)',
                padding: '8px 16px',
              }}
            >
              Installing…
            </button>
            <button
              type="button"
              onClick={confirmCancel ? onCancel : () => setConfirmCancel(true)}
              style={{
                background: 'transparent',
                border: '1px solid var(--err)',
                borderRadius: 8,
                color: 'var(--err)',
                cursor: 'pointer',
                font: '600 14px var(--sans-font)',
                padding: '8px 16px',
              }}
            >
              {confirmCancel ? 'Cancel install?' : 'Cancel'}
            </button>
          </div>
        )}
      </div>
      {expanded && (
        <div id={`help-${row.name}`}>
          <HelpText dep={row.name} />
        </div>
      )}
      {showLog && <InstallLogPane dep={row.name} />}
    </li>
  );
}
