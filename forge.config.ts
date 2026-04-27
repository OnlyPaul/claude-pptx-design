import type { ForgeConfig } from '@electron-forge/shared-types';
import { MakerDMG } from '@electron-forge/maker-dmg';
import { MakerSquirrel } from '@electron-forge/maker-squirrel';
import { MakerZIP } from '@electron-forge/maker-zip';
import { VitePlugin } from '@electron-forge/plugin-vite';

const hasAppleCreds =
  Boolean(process.env.APPLE_ID) &&
  Boolean(process.env.APPLE_APP_SPECIFIC_PASSWORD) &&
  Boolean(process.env.APPLE_TEAM_ID);

if (!hasAppleCreds) {
  // eslint-disable-next-line no-console
  console.warn(
    '[forge] APPLE_ID / APPLE_APP_SPECIFIC_PASSWORD / APPLE_TEAM_ID are not all set; ' +
      'macOS bundle will be unsigned and unnotarized (local dev mode).',
  );
}

const config: ForgeConfig = {
  packagerConfig: {
    name: 'claude-pptx-design',
    asar: true,
    extraResource: ['src/main/bootstrap/help'],
    // macOS arm64-only in Phase 1 (D-14, D-15). No @electron/universal yet.
    ...(process.platform === 'darwin' ? { osxUniversal: undefined } : {}),
    ...(hasAppleCreds
      ? {
          osxSign: {
            optionsForFile: () => ({
              hardenedRuntime: true,
              entitlements: 'build/entitlements.mac.plist',
              'entitlements-inherit': 'build/entitlements.mac.plist',
              'gatekeeper-assess': false,
            }),
          },
          osxNotarize: {
            tool: 'notarytool',
            appleId: process.env.APPLE_ID as string,
            appleIdPassword: process.env.APPLE_APP_SPECIFIC_PASSWORD as string,
            teamId: process.env.APPLE_TEAM_ID as string,
          },
        }
      : {}),
  },
  rebuildConfig: {},
  makers: [
    new MakerSquirrel({}),
    new MakerZIP({}, ['darwin', 'win32']),
    new MakerDMG({}, ['darwin']),
  ],
  plugins: [
    new VitePlugin({
      build: [
        {
          entry: 'src/main/index.ts',
          config: 'vite.main.config.ts',
          target: 'main',
        },
        {
          entry: 'src/preload/index.ts',
          config: 'vite.preload.config.ts',
          target: 'preload',
        },
      ],
      renderer: [
        {
          name: 'main_window',
          config: 'vite.renderer.config.ts',
        },
      ],
    }),
  ],
};

export default config;
