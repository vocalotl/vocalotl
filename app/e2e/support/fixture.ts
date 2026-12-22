import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** The committed synthetic reading (16 kHz, 16 bit, mono WAV). The fake microphone plays it from the moment it opens. */
export const fixture = resolve(
  import.meta.dirname,
  '../../tests/fixtures/fixture.wav',
);
export const fixtureSeconds = (readFileSync(fixture).length - 44) / 32000;

/** Wait until `leadS` seconds before the fixture ends, counted from `t0`, when the microphone opened. */
export async function untilFixtureEnds(
  page: Page,
  t0: number,
  leadS = 0.7,
): Promise<void> {
  await page.waitForTimeout(
    Math.max(0, t0 + (fixtureSeconds - leadS) * 1000 - Date.now()),
  );
}
