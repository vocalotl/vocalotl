import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { goalOf, seed, setGoal } from './support/seed';

// The menus (session, history row, microphone) are surfaces over the page, work by keyboard and stay on the screen; the
// goal screens put trailing content at the right edge; a failed switch of microphone says so. Synthetic data only.
const MIX = goalOf(
  'mix',
  {
    f0: { o: 'target', lo: 185, hi: 215 },
    var: { o: 'keep' },
    sc: { o: 'target', lo: 1.1, hi: 1.2 },
  },
  [],
);
const LONG = [
  'Default - Microphone Array (Very Long Manufacturer Name Audio Technology for Studio Voices)',
  'Wireless_headset_with_an_unbroken_model_name_XR9000PRO',
];

/** Inputs with long names, and a switch (`window.__failMic`) that makes the microphone busy. */
async function fakeMics(page: Page) {
  await page.addInitScript((labels) => {
    const md = navigator.mediaDevices;
    const real = md.getUserMedia.bind(md);
    md.enumerateDevices = async () =>
      labels.map((label, i) =>
        ({
          kind: 'audioinput',
          deviceId: `d${i}`,
          groupId: `g${i}`,
          label,
        }) as MediaDeviceInfo,
      );
    md.getUserMedia = async (c) => {
      if ((window as unknown as { __failMic?: boolean }).__failMic)
        throw new DOMException('busy', 'NotReadableError');
      const audio = { ...(c!.audio as MediaTrackConstraints) };
      delete audio.deviceId;
      return real({ ...c, audio });
    };
  }, LONG);
}

async function isSurface(menu: Locator) {
  const s = await menu.evaluate((el) => {
    const c = getComputedStyle(el);
    return {
      bg: c.backgroundColor,
      shadow: c.boxShadow,
      border: c.borderTopWidth,
      radius: c.borderTopLeftRadius,
    };
  });
  expect(s.bg, 'the menu has a surface').not.toBe('rgba(0, 0, 0, 0)');
  expect(s.shadow).not.toBe('none');
  expect(s.border).toBe('1px');
  expect(s.radius).toBe('12px');
}
/** Inside the viewport, and no label cut off or running out of its row. */
async function onScreen(page: Page, menu: Locator) {
  await page.evaluate(() =>
    Promise.all(
      document.getAnimations().map((a) => a.finished.catch(() => null)),
    ),
  );
  const vw = page.viewportSize()!.width;
  const b = (await menu.boundingBox())!;
  // the 8 px margin, less than a pixel of rounding: the position is rounded to whole device pixels (bits-ui roundByDPR),
  // the width is the labels' own fraction of a pixel
  expect(b.x).toBeGreaterThan(7);
  expect(b.x + b.width).toBeLessThan(vw - 7);
  const cut = await menu.evaluate((el) =>
    [el, ...el.querySelectorAll('[role^="menuitem"]')]
      .filter((e) => e.scrollWidth > e.clientWidth)
      .map((e) => e.textContent),
  );
  expect(cut).toEqual([]);
  for (const item of await menu.locator('[role^="menuitem"]').all())
    expect((await item.boundingBox())!.height).toBeGreaterThanOrEqual(44);
}
async function keyboard(page: Page, trigger: Locator) {
  await trigger.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu');
  const items = menu.locator('[role^="menuitem"]:not([data-disabled])');
  await expect(items.first()).toBeFocused();
  expect(
    await items.first().evaluate((e) => getComputedStyle(e).outlineStyle),
  ).toBe('solid');
  // a session without a recording has one item that can be chosen
  if ((await items.count()) > 1) {
    await page.keyboard.press('ArrowDown');
    await expect(items.nth(1)).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(items.first()).toBeFocused();
  }
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
}
async function axe(page: Page) {
  const r = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .include('[role="menu"]')
    .analyze();
  expect(
    r.violations.map(
      (v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`,
    ),
  ).toEqual([]);
}

for (const width of [320, 390, 1280]) {
  test.describe(`${width} px`, () => {
    test.use({ viewport: { width, height: 800 } });

    test('the session menu', async ({ page }) => {
      await seed(page);
      await page.goto('./#/session/a');
      await keyboard(page, page.getByTestId('session-menu'));
      await page.getByTestId('session-menu').click();
      const menu = page.getByRole('menu');
      await isSurface(menu);
      await onScreen(page, menu);
      await axe(page);
    });

    test('the microphone menu, with long names', async ({ page }) => {
      await fakeMics(page);
      await page.goto('./#/live');
      const picker = page.getByTestId('mic-picker');
      await picker.click();
      const menu = page.getByRole('menu');
      await expect(page.getByTestId('mic-option')).toHaveCount(2);
      await isSurface(menu);
      await onScreen(page, menu);
      await axe(page);
      await page.keyboard.press('Escape');
      await keyboard(page, picker);
    });
  });
}

// the row's menu button is not shown on a phone
test('the history row menu', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await seed(page);
  await page.goto('./#/progress');
  const trigger = page.getByTestId('row-menu').first();
  await keyboard(page, trigger);
  await trigger.click();
  const menu = page.getByRole('menu');
  await isSurface(menu);
  await onScreen(page, menu);
  await axe(page);
});

/** How far `el` ends from the right edge of the content of `box`. */
const fromRight = async (box: Locator, el: Locator) => {
  const edge = await box.evaluate(
    (e) =>
      e.getBoundingClientRect().right -
      parseFloat(getComputedStyle(e).paddingRight) -
      parseFloat(getComputedStyle(e).borderRightWidth),
  );
  const b = (await el.boundingBox())!;
  return Math.abs(edge - (b.x + b.width));
};

/** One line of text: the words' own boxes all share a row. */
const oneLine = (el: Locator) =>
  el.evaluate((e) => {
    const r = document.createRange();
    r.selectNodeContents(e);
    const texts = [...r.getClientRects()].filter(
      (b) => b.width > 0 && b.height < 30,
    );
    return (
      Math.max(...texts.map((b) => b.top)) -
        Math.min(...texts.map((b) => b.top)) <
      8
    );
  });

for (const width of [320, 360, 390, 1280]) {
  test(`goal screens put trailing content at the right edge, ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await seed(page);
    await setGoal(page, MIX);
    await page.goto('./');
    const card = page.getByTestId('goal-card');
    expect(
      await fromRight(card, page.getByTestId('goal-edit-link')),
    ).toBeLessThanOrEqual(1);
    // the mockup's card: the state sits under the numbers
    const row = page.getByTestId('goal-row-f0');
    const [v, st] = await Promise.all([
      row.locator('.v').boundingBox(),
      row.locator('.stc').boundingBox(),
    ]);
    expect(Math.abs(v!.x - st!.x)).toBeLessThanOrEqual(1);
    expect(st!.y).toBeGreaterThanOrEqual(v!.y + v!.height);

    await page.goto('./#/goal/compare');
    for (const set of ['a', 'b']) {
      const button = page.getByTestId(`play-all-${set}`);
      expect(
        await fromRight(
          page.locator(`section[aria-labelledby="set-${set}"]`),
          button,
        ),
      ).toBeLessThanOrEqual(1);
      expect(await oneLine(button), `play-all-${set} on one line`).toBe(true);
      expect(
        await oneLine(page.locator(`#set-${set}`)),
        `heading ${set} on one line`,
      ).toBe(true);
    }
    await page.goto('./#/goal/edit');
    const aims = page.getByRole('radiogroup', { name: /what to aim for/ });
    await expect(aims).toHaveCount(4);
    const outside = await aims.evaluateAll((groups) =>
      groups.flatMap((g) => {
        const card = g.closest('section')!;
        const s = getComputedStyle(card);
        const edge =
          card.getBoundingClientRect().right -
          parseFloat(s.paddingRight) -
          parseFloat(s.borderRightWidth);
        return [g, ...g.querySelectorAll('[role="radio"]')]
          .filter(
            (e) =>
              e.getBoundingClientRect().right > edge + 0.5 ||
              e.scrollWidth > e.clientWidth,
          )
          .map(
            (e) => `${g.getAttribute('aria-label')}: ${e.textContent!.trim()}`,
          );
      }),
    );
    expect(outside, 'every aim is inside its card').toEqual([]);
    const favs = page.locator('section[aria-labelledby="gf"]');
    expect(await fromRight(favs, favs.getByText('of 10'))).toBeLessThanOrEqual(
      1,
    );
  });
}

test('a failed switch of microphone stays on screen and is announced once', async ({ page }) => {
  await fakeMics(page);
  await page.goto('./');
  await page.getByTestId('start-mic').click();
  await expect(page.getByTestId('check-result')).toBeVisible({
    timeout: 30_000,
  });
  await page.evaluate(() => {
    const w = window as unknown as { __failMic: boolean; __alerts: number };
    w.__failMic = true;
    w.__alerts = 0;
    new MutationObserver((list) => {
      for (const m of list)
        for (const n of m.addedNodes)
          if (n instanceof Element)
            w.__alerts +=
              (n.matches('[role="alert"]') ? 1 : 0) +
              n.querySelectorAll('[role="alert"]').length;
    }).observe(document.body, { childList: true, subtree: true });
  });
  await page.getByTestId('mic-picker').click();
  await page.getByTestId('mic-option').nth(1).click();
  const error = page.getByTestId('error');
  await expect(error).toHaveText(
    'The microphone is in use by another app. Close it and try again.',
  );
  await expect(error).toHaveAttribute('role', 'alert');
  await page.waitForTimeout(1500);
  await expect(error).toBeVisible();
  expect(
    await page.evaluate(
      () => (window as unknown as { __alerts: number }).__alerts,
    ),
  ).toBe(1);
  // acting again clears it
  await page.evaluate(
    () => ((window as unknown as { __failMic: boolean }).__failMic = false),
  );
  await page.getByTestId('start-mic').click();
  await expect(error).toHaveCount(0);
});
