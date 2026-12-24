// Finds layout collisions under a root element, for any screen:
// - text that runs into a sibling control or graphic (button, link, field, svg, image, role="img");
// - two controls that overlap each other;
// - SVG text with another shape of the same drawing painted on top of it.
// Only things in the same layer are compared (a fixed sheet over the page is meant to cover it), popups are skipped, and
// screen-reader-only text does not count. An empty list means nothing collides.
// `onTop`: a selector for marks the design draws over everything (they may cover SVG text).
import type { Locator } from '@playwright/test';

export async function overlaps(root: Locator, onTop = ''): Promise<string[]> {
  return root.evaluateAll((roots, onTop) => {
    const CONTROL = 'button, a[href], input, select, textarea, [role="button"]';
    const GRAPHIC = 'svg, img, canvas, [role="img"]';
    const POPUP =
      '[role="tooltip"], [role="menu"], .ctip, .chooser, [data-testid="hear-pop"]';
    const out = new Set<string>();
    // a label clipped to nothing is read out, not seen
    const unseen = (e: Element | null): boolean =>
      !!e &&
      (getComputedStyle(e).clipPath === 'inset(50%)' ||
        unseen(e.parentElement));
    const shown = (e: Element) =>
      !e.closest(`.sr-only, ${POPUP}`) &&
      !unseen(e) &&
      e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const layer = (e: Element | null): Element | null => {
      for (; e; e = e.parentElement)
        if (/fixed|sticky/.test(getComputedStyle(e).position)) return e;
      return null;
    };
    type Box = { left: number; top: number; right: number; bottom: number };
    /** The part of a box that its scrolling or clipping ancestors let through. */
    const clip = (b: Box, e: Element): Box => {
      let { left, top, right, bottom } = b;
      for (
        let p = e.parentElement;
        p && p !== document.body;
        p = p.parentElement
      ) {
        const s = getComputedStyle(p);
        const r = p.getBoundingClientRect();
        if (s.overflowX !== 'visible')
          [left, right] = [Math.max(left, r.left), Math.min(right, r.right)];
        if (s.overflowY !== 'visible')
          [top, bottom] = [Math.max(top, r.top), Math.min(bottom, r.bottom)];
        if (s.position === 'fixed') break;
      }
      return { left, top, right, bottom };
    };
    const hit = (a: Box, b: Box) =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
      Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
    const name = (e: Element) => {
      const label =
        e.getAttribute('aria-label') ||
        e.textContent?.trim().replace(/\s+/g, ' ').slice(0, 30);
      const cls = e
        .getAttribute('class')
        ?.split(' ')
        .find((c) => !c.startsWith('svelte-'));
      return `${e.tagName.toLowerCase()}${cls ? `.${cls}` : ''}${label ? ` "${label}"` : ''}`;
    };
    for (const root of roots) {
      const things = [...root.querySelectorAll(`${CONTROL}, ${GRAPHIC}`)]
        .filter((e) => shown(e) && !e.parentElement?.closest('svg'))
        // a link that wraps is its lines, not the block around them
        .flatMap((e) =>
          [...e.getClientRects()].map((r) => ({
            e,
            box: clip(r, e),
            at: layer(e),
          })),
        );
      const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = texts.nextNode(); n; n = texts.nextNode()) {
        const el = n.parentElement!;
        if (!n.textContent!.trim() || el.closest('svg') || !shown(el)) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const r of range.getClientRects()) {
          const box = clip(r, el);
          for (const t of things)
            if (!t.e.contains(el) && t.at === layer(el) && hit(box, t.box))
              out.add(
                `text "${n.textContent!.trim().slice(0, 30)}" runs into ${name(t.e)}`,
              );
        }
      }
      const controls = things.filter((t) => t.e.matches(CONTROL));
      controls.forEach((a, i) => {
        for (const b of controls.slice(i + 1))
          if (
            a.e !== b.e &&
            !a.e.contains(b.e) &&
            !b.e.contains(a.e) &&
            a.at === b.at &&
            hit(a.box, b.box)
          )
            out.add(`${name(a.e)} overlaps ${name(b.e)}`);
      });
      // SVG: what is on top at a few points of each label
      const [sx, sy] = [scrollX, scrollY];
      for (const text of root.querySelectorAll('svg text')) {
        if (!shown(text)) continue;
        const svg = text.closest('svg')!;
        text.scrollIntoView({ block: 'center', inline: 'nearest' });
        const r = text.getBoundingClientRect();
        for (let i = 0; i <= 12; i++)
          for (const fy of [0.3, 0.5, 0.7]) {
            const top = document.elementFromPoint(
              r.left + 1 + ((r.width - 2) * i) / 12,
              r.top + r.height * fy,
            );
            if (
              top &&
              top !== svg &&
              svg.contains(top) &&
              !top.closest('text') &&
              !text.contains(top) &&
              !(onTop && top.closest(onTop))
            )
              out.add(
                `"${text.textContent!.trim()}" is drawn under ${name(top)}`,
              );
          }
      }
      scrollTo(sx, sy);
    }
    return [...out];
  }, onTop);
}
