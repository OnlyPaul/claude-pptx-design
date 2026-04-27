import type { AppConfigV2 } from '../config.js';
import type { BootstrapDepRow, BootstrapStatusPayload, DepName } from '../ipc.js';
import { ALL_DEPS_IN_ORDER, INSTALL_HINTS } from './install-hints.js';

function getRequiredFlag(dep: DepName): boolean {
  const hint = Object.values(INSTALL_HINTS[dep]).find(Boolean);
  return hint?.required ?? false;
}

function getPathOrFlag(config: AppConfigV2 | null, dep: DepName): string | boolean | null {
  if (!config) return null;
  return config.paths[dep];
}

function rowStatus(
  dep: DepName,
  value: string | boolean | null,
  previousStatus?: BootstrapStatusPayload | null,
): 'ok' | 'missing' | 'regressed' {
  if (value !== null) return 'ok';
  const previous = previousStatus?.deps.find((entry) => entry.name === dep);
  return previous?.status === 'ok' ? 'regressed' : 'missing';
}

export function computeBootstrapStatus(
  config: AppConfigV2 | null,
  previousStatus?: BootstrapStatusPayload | null,
): BootstrapStatusPayload {
  const deps: BootstrapDepRow[] = ALL_DEPS_IN_ORDER.map((dep) => {
    const pathOrFlag = getPathOrFlag(config, dep);
    return {
      name: dep,
      required: getRequiredFlag(dep),
      status: rowStatus(dep, pathOrFlag, previousStatus),
      pathOrFlag,
    };
  });

  const missingRequired = deps
    .filter((dep) => dep.required && dep.status !== 'ok')
    .map((dep) => dep.name);
  const regressedOptional = deps
    .filter((dep) => !dep.required && dep.status === 'regressed')
    .map((dep) => dep.name);

  return {
    ok: missingRequired.length === 0,
    missingRequired,
    regressedOptional,
    deps,
  };
}
