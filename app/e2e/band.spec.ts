import { expect, test } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { lowpass, wav } from './support/synth';

// A band edge under 5 kHz is the one band problem the microphone flow still shows (5 kHz and above shows
// nothing, see flow.spec.ts). The fake microphone plays the usual mic.wav cut at 4 kHz (synthetic, deterministic).
const src = readFileSync(
  resolve(import.meta.dirname, '../tests/fixtures/mic.wav'),
);
const x = new Float32Array((src.length - 44) >> 1);
for (let i = 0; i < x.length; i++) x[i] = src.readInt16LE(44 + 2 * i) / 32768;
// Not under test-results: Playwright empties that folder before it launches the browser.
const cut = resolve(tmpdir(), `vocalotl-lp4k-${process.pid}.wav`);
writeFileSync(cut, wav(lowpass(x.subarray(0, 16000 * 14), 4000)));

test.use({
  launchOptions: {
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      `--use-file-for-fake-audio-capture=${cut}`,
      ...(process.env.E2E_NO_SANDBOX ? ['--no-sandbox'] : []),
    ],
    ...(process.env.E2E_CHROME
      ? { executablePath: process.env.E2E_CHROME }
      : {}),
  },
});

test('sound check with no sounds above 4 kHz: the microphone chip and the problem', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('start-mic').click();
  await expect(page.getByTestId('check-result')).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByTestId('chip-mic')).toHaveAttribute(
    'data-verdict',
    'bad',
  );
  await expect(page.getByTestId('problems')).toContainText(
    'does not pick up high sounds',
  );
});
