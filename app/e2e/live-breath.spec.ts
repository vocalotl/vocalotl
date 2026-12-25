// Live breathiness row (B1h, 6 s window, gate G15u5; docs/research/live-vq-gate-results.md, live-octave-ref-breath-floor-results.md): its states with a synthetic microphone.
import { expect, test, type Page } from '@playwright/test';
import { installFakeVoice } from './support/fakeVoice';
import { BREATHY, seed } from './support/seed';

test.use({ viewport: { width: 390, height: 844 } });

const lane = (page: Page) => page.getByTestId('lane-breathiness');
const syll = Array<number>(14).fill(190);
/** A second of the room before speaking: without a pause of 0.6 s the noise cannot be judged and nothing is read. */
const pause = (page: Page) => page.waitForTimeout(1000);

async function ready(
  page: Page,
  opts: Parameters<typeof installFakeVoice>[1] = {},
  seeds = BREATHY,
) {
  const voice = await installFakeVoice(page, opts);
  await seed(page, seeds);
  await page.goto('./#/live');
  await expect(lane(page)).toBeVisible();
  return voice;
}

test('the row is there from the start, asks for recordings when there is no baseline, and is the only extra row', async ({ page }) => {
  await ready(page, {}, []);
  await expect(lane(page)).toHaveAttribute('data-state', 'needbase');
  await expect(page.getByTestId('lane-pill-breathiness')).toHaveText(
    'Needs 3 takes',
  );
  await expect(page.getByTestId('lane-weight')).toHaveCount(0);
  await expect(page.getByTestId('lane-resonance')).toHaveCount(0);
});

test('reading: speech in a quiet room gives a marker and Lower, Usual or Higher', async ({ page }) => {
  const voice = await ready(page, { noise: ['white', 0.0005] });
  await expect(lane(page)).toHaveAttribute('data-state', 'none');
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  await pause(page);
  const done = voice.syllables(syll, 400, 250);
  await expect(lane(page)).toHaveAttribute('data-state', 'reading', {
    timeout: 20000,
  });
  await expect(page.getByTestId('lane-pill-breathiness')).toHaveText(
    /Lower|Usual|Higher/,
  );
  await expect(lane(page).locator('svg[role=img] path')).toHaveCount(1);
  await done;
});

test('Too noisy: speech over loud noise shows the label and no marker', async ({ page }) => {
  const voice = await ready(page, { noise: ['white', 0.012] });
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  await pause(page);
  const done = voice.syllables(syll, 400, 250);
  await expect(lane(page)).toHaveAttribute('data-state', 'noisy', {
    timeout: 20000,
  });
  await expect(page.getByTestId('lane-pill-breathiness')).toHaveText(
    'Too noisy',
  );
  await expect(lane(page).locator('svg[role=img] path')).toHaveCount(0);
  await done;
});

test('Too noisy shows within 20 s when a quiet room gets louder and stays so', async ({ page }) => {
  const voice = await ready(page, { noise: ['white', 0.0005] });
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  await pause(page);
  const done = voice.syllables(Array<number>(40).fill(190), 700, 750);
  await expect(lane(page)).toHaveAttribute('data-state', 'reading', {
    timeout: 20000,
  });
  await page.waitForTimeout(20000);
  await expect(lane(page)).toHaveAttribute('data-state', 'reading');
  await voice.noise('white', 0.012);
  await expect(lane(page)).toHaveAttribute('data-state', 'noisy', {
    timeout: 20000,
  });
  await expect(page.getByTestId('lane-pill-breathiness')).toHaveText(
    'Too noisy',
  );
  await done;
});

test('no speech: silence, or noise alone, gives no pill and no marker', async ({ page }) => {
  await ready(page, { noise: ['white', 0.03] });
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  await page.waitForTimeout(4000);
  await expect(lane(page)).toHaveAttribute('data-state', 'none');
  await expect(page.getByTestId('lane-pill-breathiness')).toHaveCount(0);
  await expect(lane(page).locator('svg[role=img] path')).toHaveCount(0);
});

test('the layout does not move between the states, and the card stays above the dock', async ({ page }) => {
  const voice = await ready(page, { noise: ['white', 0.0005] });
  const box = () =>
    page.evaluate(() => {
      const c = document
        .querySelector('[data-testid=pitch-now]')!
        .getBoundingClientRect();
      const l = document
        .querySelector('[data-testid=lane-breathiness]')!
        .getBoundingClientRect();
      return {
        card: Math.round(c.height),
        lane: Math.round(l.height),
        over:
          c.bottom -
          document.querySelector('.dock')!.getBoundingClientRect().top,
      };
    });
  const before = await box();
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  await pause(page);
  const done = voice.syllables(syll, 400, 250);
  await expect(lane(page)).toHaveAttribute('data-state', 'reading', {
    timeout: 20000,
  });
  const after = await box();
  expect(after.card).toBe(before.card);
  expect(after.lane).toBe(before.lane);
  expect(after.over).toBeLessThanOrEqual(0);
  await done;
});

test('a held vowel is read while it goes on (no pause needed to end it)', async ({ page }) => {
  const voice = await ready(page, { noise: ['white', 0.0005] });
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  await pause(page);
  await voice.set(190);
  await expect(lane(page)).toHaveAttribute('data-state', 'reading', {
    timeout: 20000,
  });
});

test('the row keeps its height while its state changes, with or without a baseline', async ({ page }) => {
  for (const seeds of [[], BREATHY]) {
    const voice = await ready(page, {}, seeds);
    const h = () =>
      page.evaluate(() =>
        Math.round(
          document
            .querySelector('[data-testid=lane-breathiness]')!
            .getBoundingClientRect().height * 10,
        ),
      );
    const seen = new Set([await h()]);
    await page.getByTestId('live-start').click();
    await voice.set(190);
    for (let i = 0; i < 6; i++) {
      await page.waitForTimeout(500);
      seen.add(await h());
    }
    await voice.set(0);
    await page.waitForTimeout(1500);
    seen.add(await h());
    expect([...seen], `baseline ${seeds.length}`).toHaveLength(1);
    await page.goto('about:blank');
  }
});

// `wide`: a runner's or a phone's system font can be a wide one
for (const [w, spacing, font] of [
  [320, '0', 'app'],
  [390, '0.08em', 'app'],
  [320, '0', 'wide'],
  [320, '0.08em', 'wide'],
  [390, '0.08em', 'wide'],
] as const) {
  test(`no horizontal overflow at ${w} px with letter spacing ${spacing}, ${font} font, in the states of the row`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 800 });
    // a constructed sheet and inline properties: the page's policy refuses a <style> element
    await page.addInitScript(
      ({ spacing, wide }) => {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(`*{letter-spacing:${spacing} !important}`);
        document.addEventListener('DOMContentLoaded', () => {
          document.adoptedStyleSheets = [sheet];
          if (wide)
            for (const v of ['--font-sans', '--font-display'])
              document.documentElement.style.setProperty(v, '"DejaVu Sans"');
        });
      },
      { spacing, wide: font === 'wide' },
    );
    const over = () =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      );
    for (const [seeds, noise, expected] of [
      [[], 0.0005, 'needbase'],
      [BREATHY, 0.012, 'noisy'],
    ] as const) {
      const voice = await ready(page, { noise: ['white', noise] }, [...seeds]);
      expect(await over(), `${expected} before Start`).toBeLessThanOrEqual(0);
      await page.getByTestId('live-start').click();
      await expect(page.getByTestId('live-state')).toHaveText('Listening');
      await pause(page);
      const done = voice.syllables(syll, 400, 250);
      await expect(lane(page)).toHaveAttribute('data-state', expected, {
        timeout: 20000,
      });
      expect(await over(), expected).toBeLessThanOrEqual(0);
      const inside = await page.evaluate(() => {
        const c = document
          .querySelector('[data-testid=pitch-now]')!
          .getBoundingClientRect();
        const p = document
          .querySelector('[data-testid=lane-breathiness] .badge.large')
          ?.getBoundingClientRect();
        return !p || (p.right <= c.right && p.left >= c.left);
      });
      expect(inside, `${expected} pill inside the card`).toBe(true);
      const spills = await lane(page)
        .locator('.card-head')
        .evaluate((head) => {
          const end = head.getBoundingClientRect().right + 0.5;
          return [...head.querySelectorAll('.badge')]
            .filter(
              (b) =>
                b.getBoundingClientRect().right > end ||
                b.scrollWidth > b.clientWidth + 1,
            )
            .map((b) => b.textContent!.trim());
        });
      expect(spills, `${expected} pill inside its row, words whole`).toEqual(
        [],
      );
      // the app's font is the system's, so the pill may take a second line: never a third, which would grow the row
      expect(
        await lane(page)
          .locator('.card-head .badge.large')
          .evaluate((b) => b.getBoundingClientRect().height),
      ).toBeLessThanOrEqual(36);
      expect(
        await page.evaluate(
          () => getComputedStyle(document.body).letterSpacing !== 'normal',
        ),
      ).toBe(spacing !== '0');
      await done;
      await page.goto('about:blank');
    }
  });
}

// Review fixes (2026-12-22). Each test failed before its fix.

test('no baseline: Start goes straight to "Needs 3 takes", never a blank Usual band while the row settles', async ({ page }) => {
  await ready(page, { noise: ['white', 0.0005] }, []);
  await expect(lane(page)).toHaveAttribute('data-state', 'needbase');
  await page.evaluate(() => {
    const l = document.querySelector('[data-testid=lane-breathiness]')!;
    const seen: string[] = ((window as unknown as { __seen: string[] }).__seen =
      []);
    const rec = () =>
      seen.push(
        `${l.getAttribute('data-state')}|${l.querySelector('svg[role=img] text')?.textContent ?? ''}`,
      );
    new MutationObserver(rec).observe(l, {
      attributes: true,
      subtree: true,
      childList: true,
      characterData: true,
    });
  });
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  await page.waitForTimeout(1500);
  const seen = await page.evaluate(
    () => (window as unknown as { __seen: string[] }).__seen,
  );
  expect(seen.filter((s) => s !== 'needbase|')).toEqual([]);
  await expect(lane(page)).toHaveAttribute('data-state', 'needbase');
});

// A vowel held 12 s after a loud onset. With G15 (the gate's noise floor expired on every frame) the floor became the onset after 3 s,
// the vowel was gated and, once the chunks read before had left the 6 s window, the row showed no speech although the vowel went on
// (this test's second assertion was then `every(s === 'none')` after 11 s). The floor-fix round shipped G15u5 (the floor moves only on
// unvoiced runs of 50 ms; crates/dsp/src/livebreath.rs the_app_reads_a_held_vowel_after_a_loud_breath_to_its_end): flipped, the row
// reads to the end.
test('a vowel held 12 s after a loud onset is read to its end', async ({ page }) => {
  test.setTimeout(60000);
  const voice = await ready(page, { noise: ['white', 0.0005] });
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  await page.waitForTimeout(2000);
  await voice.noise('white', 0.05);
  await page.waitForTimeout(300);
  await voice.noise('white', 0.0005);
  await voice.set(190);
  const t0 = Date.now();
  const states: [number, string | null][] = [];
  while (Date.now() - t0 < 12000) {
    states.push([Date.now() - t0, await lane(page).getAttribute('data-state')]);
    await page.waitForTimeout(250);
  }
  await voice.set(0);
  expect(
    states.some(([t, s]) => t < 3500 && s === 'reading'),
    JSON.stringify(states),
  ).toBe(true);
  // Flipped by the floor-fix round (G15u5): before, every state after 11 s was 'none'.
  expect(
    states.filter(([t]) => t > 11000).every(([, s]) => s === 'reading'),
    JSON.stringify(states),
  ).toBe(true);
});

test('fails closed: speech with no pause yet shows no reading; after a pause it is read', async ({ page }) => {
  // the voice is already sounding when the microphone opens, so there is no pause to judge the noise by
  const voice = await ready(page, { noise: ['white', 0.0005], hz: 190 });
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  const seen = new Set<string | null>();
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(500);
    seen.add(await lane(page).getAttribute('data-state'));
  }
  expect([...seen]).toEqual(['none']);
  await expect(page.getByTestId('lane-pill-breathiness')).toHaveCount(0);
  await expect(lane(page).locator('svg[role=img] path')).toHaveCount(0);
  await voice.set(0);
  await pause(page);
  await voice.set(190);
  await expect(lane(page)).toHaveAttribute('data-state', 'reading', {
    timeout: 10000,
  });
});

test('Start before the recordings are read: the row is neutral, never "Needs 3 takes" for someone with a baseline', async ({ page }) => {
  await installFakeVoice(page);
  await seed(page, BREATHY);
  // the sessions arrive 3 s late; record every state the row takes
  await page.addInitScript(() => {
    const get = IDBIndex.prototype.getAll;
    IDBIndex.prototype.getAll = function (
      this: IDBIndex,
      ...a: Parameters<IDBIndex['getAll']>
    ) {
      const r = get.apply(this, a);
      if (this.name === 'by-date') {
        const add = r.addEventListener.bind(r);
        r.addEventListener = ((t: string, f: (e: Event) => void, o?: boolean) =>
          add(
            t,
            t === 'success'
              ? (e: Event) => void setTimeout(() => f.call(r, e), 3000)
              : f,
            o,
          )) as IDBRequest['addEventListener'];
      }
      return r;
    };
    const seen: string[] = ((window as unknown as { __seen: string[] }).__seen =
      []);
    new MutationObserver(() => {
      const s = document
        .querySelector('[data-testid=lane-breathiness]')
        ?.getAttribute('data-state');
      if (s && seen.at(-1) !== s) seen.push(s);
    }).observe(document, { subtree: true, childList: true, attributes: true });
  });
  await page.goto('about:blank');
  await page.goto('./#/live');
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  await page.waitForTimeout(4500);
  expect(
    await page.evaluate(
      () => (window as unknown as { __seen: string[] }).__seen,
    ),
  ).toEqual(['none']);
});

test('when the card shrinks the strip is redrawn inside it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await ready(page);
  const fit = () =>
    page.evaluate(() => {
      const c = document
        .querySelector('[data-testid=pitch-now]')!
        .getBoundingClientRect();
      const s = document
        .querySelector('[data-testid=lane-breathiness] svg[role=img]')!
        .getBoundingClientRect();
      return {
        out: Math.max(s.right - c.right, c.left - s.left),
        width: s.width,
      };
    });
  const wide = await fit();
  await page.setViewportSize({ width: 320, height: 800 });
  await expect
    .poll(async () => (await fit()).out, { timeout: 5000 })
    .toBeLessThanOrEqual(0);
  expect((await fit()).width).toBeLessThan(wide.width);
});

for (const w of [1280, 390]) {
  test(`the strip is drawn as the mockup at ${w} px: 36 px tall, a 24 px bar, 12 px text`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await ready(page);
    const m = await page.evaluate(() => {
      const svg = document.querySelector(
        '[data-testid=lane-breathiness] svg[role=img]',
      )!;
      const t = svg.querySelector('text')!;
      return {
        svg: svg.getBoundingClientRect().height,
        bar: svg.querySelector('rect')!.getBoundingClientRect().height,
        font: getComputedStyle(t).fontSize,
        // viewBox units are CSS px: the text is not scaled
        scale:
          svg.getBoundingClientRect().width /
          (svg as SVGSVGElement).viewBox.baseVal.width,
        lane: document
          .querySelector('[data-testid=lane-breathiness]')!
          .getBoundingClientRect().height,
      };
    });
    expect(m.svg).toBe(36);
    expect(m.bar).toBe(24);
    expect(m.font).toBe('12px');
    expect(m.scale).toBeCloseTo(1, 2);
    await lane(page).screenshot({
      path: test.info().outputPath(`lane-${w}.png`),
    });
  });
}

// the wide font stands for a system whose text runs wider
for (const font of ['app', 'wide'] as const)
  test(`at 320 px each row header is one line, ${font} font: "vs you" does not wrap and its icon keeps its size`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    for (const seeds of [[], BREATHY]) {
      await ready(page, {}, [...seeds]);
      if (font === 'wide')
        await page.evaluate(() => {
          for (const v of ['--font-sans', '--font-display'])
            document.documentElement.style.setProperty(v, '"DejaVu Sans"');
        });
      const m = await page.evaluate(() => {
        const r = (s: string) =>
          document
            .querySelector(`[data-testid=lane-breathiness] ${s}`)!
            .getBoundingClientRect();
        const hd = r('.hd');
        const kids = [
          ...document.querySelectorAll(
            '[data-testid=lane-breathiness] .card-head > *',
          ),
        ].map((e) => e.getBoundingClientRect());
        return {
          hd: hd.height,
          own: r('.own').height,
          icon: r('.own svg').width,
          inside: kids.every(
            (k) =>
              k.right <= hd.right + 0.5 &&
              k.top >= hd.top - 0.5 &&
              k.bottom <= hd.bottom + 0.5,
          ),
        };
      });
      expect(m.hd, `baseline ${seeds.length}`).toBe(36);
      expect(m.own).toBeLessThanOrEqual(20);
      expect(m.icon).toBe(16);
      expect(m.inside).toBe(true);
      await page.goto('about:blank');
    }
  });

test('one verdict for screen readers: the strip says what the pill shows, and the pill is hidden from them', async ({ page }) => {
  await ready(page, {}, []);
  const pill = page.getByTestId('lane-pill-breathiness');
  await expect(pill).toHaveText('Needs 3 takes');
  await expect(lane(page).getByRole('img')).toHaveAccessibleName(
    'Breathiness: needs 3 takes',
  );
  await expect(
    pill.locator('xpath=ancestor-or-self::*[@aria-hidden="true"]'),
  ).not.toHaveCount(0);
  const tree = await lane(page).ariaSnapshot();
  expect(tree.match(/needs 3 takes/gi) ?? []).toHaveLength(1);
});
