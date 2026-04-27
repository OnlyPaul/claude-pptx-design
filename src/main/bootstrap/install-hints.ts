import type { DepName } from '../ipc.js';

export type PmName = 'brew' | 'winget' | 'scoop' | 'manual';

export interface InstallHint {
  /** PM-driven argv. Pass to child_process.spawn — shell:false, argv only. */
  argv?: { command: string; args: readonly string[] };
  /** Manual fallback string for the copy-button when PM is null. */
  manual: string;
  /** Official install page URL for the dep. */
  url: string;
  /** Required for /deck workflow vs. optional. */
  required: boolean;
}

export const INSTALL_HINTS: Record<DepName, Partial<Record<PmName, InstallHint>>> = {
  node: {
    brew: {
      argv: { command: 'brew', args: ['install', 'node'] },
      manual: 'Visit https://nodejs.org/ and install Node 20 LTS or later.',
      url: 'https://nodejs.org/',
      required: true,
    },
    winget: {
      argv: {
        command: 'winget',
        args: [
          'install',
          '--id',
          'OpenJS.NodeJS.LTS',
          '-e',
          '--accept-source-agreements',
          '--accept-package-agreements',
        ],
      },
      manual: 'Visit https://nodejs.org/ and install Node 20 LTS or later.',
      url: 'https://nodejs.org/',
      required: true,
    },
    scoop: {
      argv: { command: 'scoop', args: ['install', 'nodejs-lts'] },
      manual: 'Visit https://nodejs.org/ and install Node 20 LTS or later.',
      url: 'https://nodejs.org/',
      required: true,
    },
    manual: {
      manual: 'Visit https://nodejs.org/ and install Node 20 LTS or later.',
      url: 'https://nodejs.org/',
      required: true,
    },
  },
  pnpm: {
    brew: {
      argv: { command: 'brew', args: ['install', 'pnpm'] },
      manual: 'corepack enable pnpm',
      url: 'https://pnpm.io/installation',
      required: true,
    },
    winget: {
      argv: {
        command: 'winget',
        args: [
          'install',
          '--id',
          'pnpm.pnpm',
          '-e',
          '--accept-source-agreements',
          '--accept-package-agreements',
        ],
      },
      manual: 'corepack enable pnpm',
      url: 'https://pnpm.io/installation',
      required: true,
    },
    scoop: {
      argv: { command: 'scoop', args: ['install', 'pnpm'] },
      manual: 'corepack enable pnpm',
      url: 'https://pnpm.io/installation',
      required: true,
    },
    manual: {
      manual: 'corepack enable pnpm',
      url: 'https://pnpm.io/installation',
      required: true,
    },
  },
  python3: {
    brew: {
      argv: { command: 'brew', args: ['install', 'python@3.12'] },
      manual: 'Visit https://www.python.org/downloads/ and install 3.10 or later.',
      url: 'https://www.python.org/downloads/',
      required: true,
    },
    winget: {
      argv: {
        command: 'winget',
        args: [
          'install',
          '--id',
          'Python.Python.3.12',
          '-e',
          '--accept-source-agreements',
          '--accept-package-agreements',
        ],
      },
      manual: 'Visit https://www.python.org/downloads/',
      url: 'https://www.python.org/downloads/',
      required: true,
    },
    scoop: {
      argv: { command: 'scoop', args: ['install', 'python'] },
      manual: 'Visit https://www.python.org/downloads/',
      url: 'https://www.python.org/downloads/',
      required: true,
    },
    manual: {
      manual: 'Visit https://www.python.org/downloads/',
      url: 'https://www.python.org/downloads/',
      required: true,
    },
  },
  uv: {
    brew: {
      argv: { command: 'brew', args: ['install', 'uv'] },
      manual: 'curl -LsSf https://astral.sh/uv/install.sh | sh',
      url: 'https://docs.astral.sh/uv/getting-started/installation/',
      required: true,
    },
    winget: {
      argv: {
        command: 'winget',
        args: [
          'install',
          '--id',
          'astral-sh.uv',
          '-e',
          '--accept-source-agreements',
          '--accept-package-agreements',
        ],
      },
      manual: 'powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"',
      url: 'https://docs.astral.sh/uv/getting-started/installation/',
      required: true,
    },
    scoop: {
      argv: { command: 'scoop', args: ['install', 'uv'] },
      manual: 'powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"',
      url: 'https://docs.astral.sh/uv/getting-started/installation/',
      required: true,
    },
    manual: {
      manual: 'curl -LsSf https://astral.sh/uv/install.sh | sh',
      url: 'https://docs.astral.sh/uv/getting-started/installation/',
      required: true,
    },
  },
  playwrightChromium: {
    manual: {
      manual: 'uv sync --locked && uv run playwright install chromium',
      url: 'https://playwright.dev/python/docs/intro',
      required: true,
    },
  },
  libreoffice: {
    brew: {
      argv: { command: 'brew', args: ['install', '--cask', 'libreoffice'] },
      manual: 'Visit https://www.libreoffice.org/download/download/',
      url: 'https://www.libreoffice.org/download/download/',
      required: false,
    },
    winget: {
      argv: {
        command: 'winget',
        args: [
          'install',
          '--id',
          'TheDocumentFoundation.LibreOffice',
          '-e',
          '--accept-source-agreements',
          '--accept-package-agreements',
        ],
      },
      manual: 'Visit https://www.libreoffice.org/download/download/',
      url: 'https://www.libreoffice.org/download/download/',
      required: false,
    },
    scoop: {
      argv: { command: 'scoop', args: ['install', 'libreoffice'] },
      manual: 'Visit https://www.libreoffice.org/download/download/',
      url: 'https://www.libreoffice.org/download/download/',
      required: false,
    },
    manual: {
      manual: 'Visit https://www.libreoffice.org/download/download/',
      url: 'https://www.libreoffice.org/download/download/',
      required: false,
    },
  },
};

/** BOOT-03 install order: node → pnpm → python3 → uv → playwrightChromium. */
export const REQUIRED_INSTALL_ORDER: readonly DepName[] = [
  'node',
  'pnpm',
  'python3',
  'uv',
  'playwrightChromium',
];

export const OPTIONAL_DEPS: readonly DepName[] = ['libreoffice'];

export const ALL_DEPS_IN_ORDER: readonly DepName[] = [
  ...REQUIRED_INSTALL_ORDER,
  ...OPTIONAL_DEPS,
];
