import { defineConfig } from '@playwright/test';
import { resolve } from 'node:path';
import { freePorts } from './e2e/support/servedBuild';

const fixture = resolve(import.meta.dirname, 'tests/fixtures/mic.wav'); // the fake microphone: fixture.wav with a 5 s sound check in front (make_mic_fixture.py)
const external = process.env.E2E_BASE_URL; // e.g. the GitHub Pages URL
// Each run takes its own free ports and never reuses a server: another checkout's server must not be what gets tested.
// The workers load this file again, so the ports are kept in the environment.
process.env.VOCALOTL_E2E_PORTS ??= freePorts(2).join(',');
const [previewPort, devPort] = process.env.VOCALOTL_E2E_PORTS.split(',');
const prodUrl = external ?? `http://localhost:${previewPort}/`;
const devUrl = `http://localhost:${devPort}/`;
process.env.E2E_PROD_URL = prodUrl; // read by the specs and by globalSetup

/// Storage settings every spec starts with, except the ones that test the first visit (they use an empty state): the
/// person has been through "Before you record" and keeps recordings, as before the settings existed. The key is
/// `STORAGE_SETTINGS_KEY` (src/lib/storageSettings.ts).
const seeded = (origin: string) => ({
  cookies: [],
  origins: [
    {
      origin,
      localStorage: [
        {
          name: 'vocalotl-storage',
          value: JSON.stringify({
            keepRecordings: true,
            keepProgress: true,
            destinationId: 'browser',
            introduced: true,
          }),
        },
      ],
    },
  ],
});

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/support/globalSetup.ts',
  timeout: 180_000,
  retries: 0,
  snapshotPathTemplate: `${process.env.VISUAL_DIR}/{arg}{ext}`, // visual.spec.ts, the only one that takes pictures
  reporter: [['list']],
  use: {
    baseURL: prodUrl,
    permissions: ['microphone'],
    deviceScaleFactor: 1,
    launchOptions: {
      args: [
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
        `--use-file-for-fake-audio-capture=${fixture}`,
      ],
    },
  },
  // "prod": the built site (vite preview, or E2E_BASE_URL). "dev": only the gallery and listening specs, on the dev server,
  // because the component gallery and the listening audit are not part of the production build. The picture spec uses both.
  projects: [
    {
      name: 'prod',
      testIgnore: /(gallery|listen)\.spec\.ts/,
      use: {
        storageState: seeded(new URL(prodUrl).origin),
      },
    },
    {
      name: 'dev',
      testMatch: /(gallery|listen|visual)\.spec\.ts/,
      use: {
        baseURL: devUrl,
        storageState: seeded(new URL(devUrl).origin),
      },
    },
  ],
  webServer: [
    ...(external
      ? []
      : [
          {
            command: `npm run build && npx vite preview --port ${previewPort} --strictPort --bypass-lock`,
            // the Drive specs need a build with the flag
            env:
              process.env.E2E_DRIVE === '1' ? { VITE_CLOUD_STORAGE: '1' } : {},
            url: prodUrl,
            reuseExistingServer: false,
            timeout: 300_000,
          },
        ]),
    {
      command: `npx vite --port ${devPort} --strictPort --bypass-lock`,
      url: devUrl,
      reuseExistingServer: false,
    },
  ],
});
