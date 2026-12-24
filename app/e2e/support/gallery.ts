// What gallery.spec.ts and visual.spec.ts do with the component gallery (src/components/Gallery.svelte).
import { expect, type Page } from '@playwright/test';

export const CONTROL =
  'a, button, input, select, textarea, summary, [role="slider"], [role="switch"], [role="radio"], [tabindex="0"]';

export async function openGallery(page: Page) {
  await page.goto('./#/gallery');
  // the gallery loads on demand: the first compile of the dev server is slow
  await expect(page.getByTestId('gallery')).toBeVisible({ timeout: 60_000 });
  await page.evaluate(() => document.fonts.ready);
}

/// The screens of the app, with the sessions of `SIX` (seed.ts).
export const SCREENS = {
  home: '#/',
  progress: '#/progress',
  map: '#/map',
  'map-session': '#/map?session=f',
  goal: '#/goal',
  'goal-edit': '#/goal/edit',
  'goal-compare': '#/goal/compare',
  session: '#/session/f',
  live: '#/live',
  settings: '#/settings',
  perception: '#/perception?session=f',
  accuracy: '#/accuracy',
  'accuracy-heard': '#/accuracy/heard-as',
  'accuracy-pitch': '#/accuracy/pitch',
};

export async function openScreen(page: Page, hash: string) {
  await page.goto('about:blank');
  await page.goto(`./${hash}`);
  await expect(page.getByRole('heading').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
}

/// The browser's own text size, in percent.
export const textSize = (page: Page, percent: number) =>
  page.evaluate((p) => {
    document.documentElement.style.fontSize = `${p}%`;
  }, percent);

/// Shows every element that `selector` matches as if it had the pointer or the focus. An empty list ends it.
export async function force(
  page: Page,
  selector: string,
  ...states: ('hover' | 'active' | 'focus-visible')[]
) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument');
  const { nodeIds } = await cdp.send('DOM.querySelectorAll', {
    nodeId: root.nodeId,
    selector,
  });
  expect(nodeIds.length).toBeGreaterThan(0);
  for (const nodeId of nodeIds)
    await cdp.send('CSS.forcePseudoState', {
      nodeId,
      forcedPseudoClasses: states,
    });
}

/// The parts that open over the page: each is opened, looked at and closed.
export const OVERLAYS = [
  { name: 'menu', button: 'Open the menu', role: 'menu' },
  { name: 'microphones', button: /^Microphone: /, role: 'menu' },
  { name: 'sheet', button: 'Open the sheet', role: 'dialog' },
  { name: 'question', button: 'Open the question', role: 'alertdialog' },
  { name: 'warning', button: 'Open the warning', role: 'alertdialog' },
  { name: 'dialog', button: 'Open the dialog', role: 'alertdialog' },
  { name: 'answers', button: 'Open the answers', role: 'alertdialog' },
].map(({ name, button, role }) => ({
  name,
  open: async (page: Page) => {
    await page
      .getByTestId('gallery')
      .getByRole('button', { name: button })
      .first()
      .click();
    await expect(page.getByRole(role as 'menu')).toBeVisible();
  },
  close: async (page: Page) => {
    await page.keyboard.press('Escape');
    await expect(page.getByRole(role as 'menu')).toHaveCount(0);
  },
}));

/// The hover and press styles that something answers which does nothing: `selector: element`. An element may answer
/// when it is a control, is in one, or holds the one whose target it is (a card with a `card-cover`).
export const deadHovers = (page: Page) =>
  page.evaluate((control) => {
    const out = new Set<string>();
    const rules = (list: CSSRuleList): CSSStyleRule[] =>
      [...list].flatMap((r) => [
        ...(r instanceof CSSStyleRule ? [r] : []),
        ...('cssRules' in r ? rules(r.cssRules as CSSRuleList) : []),
      ]);
    for (const sheet of document.styleSheets)
      for (const rule of rules(sheet.cssRules)) {
        if (!/:(hover|active)/.test(rule.selectorText)) continue;
        // what has the pointer: each selector of the list up to its :hover
        const under = rule.selectorText
          .split(/,(?![^(]*\))/)
          .flatMap((s) => s.match(/^.*:(?:hover|active)\b[^\s>+~]*/) ?? [])
          .map((m) => m.replace(/:(hover|active)\b/g, ''));
        for (const e of document.querySelectorAll(under.join()))
          if (!e.closest(`${control}, label`) && !e.querySelector(control))
            out.add(`${rule.selectorText}: ${e.className || e.tagName}`);
      }
    return [...out];
  }, CONTROL);
