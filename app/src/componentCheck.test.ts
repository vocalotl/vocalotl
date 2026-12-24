import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  checkFolder,
  compare,
  count,
  lower,
  risen,
  write,
  type Counts,
} from '../scripts/check-components.mjs';
import {
  checkSource,
  primitiveClasses,
  readTokens,
  RULES,
  unstyledClasses,
  type Rule,
} from '../scripts/component-rules.mjs';

const tokens = readTokens(
  ':root { --sp-1: 4px; --sp-2: 8px; --accent: #0e7490; --r-md: 12px; --space-1: var(--sp-1); }',
);
const rules = (src: string, design = false) =>
  checkSource(src, { tokens, design }).map((f) => f.rule);
const css = (s: string, design = false) =>
  rules(`<p class="own">x</p><style>${s}</style>`, design);
const own = (s: string) => css(`.own { ${s} }`, true);

/// Planted examples: every `bad` one is found by its rule, and no `good` one is found by any rule.
function planted(
  rule: Rule,
  find: (s: string) => Rule[],
  { bad, good }: { bad: string[]; good: string[] },
) {
  it(`${rule}: ${RULES[rule]}`, () => {
    for (const s of bad) expect(find(s), s).toContain(rule);
    for (const s of good) expect(find(s), s).not.toContain(rule);
  });
}

describe('what a screen may not do', () => {
  it('names the rule, the line and the thing', () => {
    expect(
      checkSource('{#if a}\n  <button onclick={f}>Go</button>\n{/if}'),
    ).toEqual([{ rule: 'raw-control', line: 2, what: '<button>' }]);
  });
  planted('raw-control', rules, {
    bad: [
      '<button>Go</button>',
      '{#snippet s()}<button>Go</button>{/snippet}',
      '<svelte:element this="button">Go</svelte:element>',
      "<svelte:element this={href ? 'a' : 'button'}>Go</svelte:element>",
      '<a href="#/map">Map</a>',
      '<input type="text" />',
      '<select><option>1</option></select>',
      '<details><summary>More</summary>x</details>',
      '<div role="slider" tabindex="0">x</div>',
      "<div role={many ? 'radio' : 'checkbox'}>x</div>",
      '<svg tabindex="0"></svg>',
    ],
    good: [
      '<Button>Go</Button>',
      '<main tabindex="-1">x</main>',
      '<svg role="img" aria-label="x"></svg>',
      '<ul role="list"><li>x</li></ul>',
      '<p role="status">x</p>',
      '<label for="a">x</label>',
      '<!-- <button> -->',
    ],
  });
  planted('headless-import', rules, {
    bad: ["<script>import { Dialog } from 'bits-ui';</script>"],
    good: ["<script>import Sheet from '../design/Sheet.svelte';</script>"],
  });
  planted('raw-primitive', rules, {
    bad: [
      '<section class="card">x</section>',
      '<div class="wide card {x}">x</div>',
      '<div class:card={on}>x</div>',
      "<div class={['a', on && 'card']}>x</div>",
      '<span class="btn ghost">x</span>',
      '<Menu.Trigger class="iconbtn">x</Menu.Trigger>',
    ],
    good: [
      '<div class="card-head cards">x</div>',
      '<Card class="own">x</Card>',
    ],
  });
  planted('drawn-mark', rules, {
    bad: ['<svg width="12" height="12"><circle r="4" /></svg>'],
    good: [
      '<svg viewBox="0 0 {w} {h}" width={w} height={h}></svg>',
      '<svg width="100%" height="40"></svg>',
      '<GroupMark group="you" />',
    ],
  });
  planted('look', rules, {
    bad: [
      ...[
        'color: var(--accent)',
        'font-weight: var(--fw-bold)',
        'border-top: 1px solid var(--accent)',
        'cursor: pointer',
        'transition: none',
      ].map((s) => `<p class="own">x</p><style>.own { ${s} }</style>`),
      '<p style="color: var(--accent)">x</p>',
      '<p style:color="var(--accent)">x</p>',
      '<circle fill="var(--accent)" />',
      '<path stroke={on ? a : b} />',
    ],
    good: [
      ...[
        'display: grid; grid-template-columns: 1fr 1fr; gap: var(--sp-2)',
        'position: absolute; inset: 0; z-index: var(--z-nav)',
        'padding: var(--sp-1) 0; margin-inline: auto; max-width: 40ch',
        'text-align: center; white-space: nowrap; overflow-x: auto',
        '--own-width: 10px',
      ].map((s) => `<p class="own">x</p><style>.own { ${s} }</style>`),
      '<p style="left: {x}px; --own-x: {x}">x</p>',
      '<path fill="none" d="M0 0" />',
    ],
  });
  planted('hover-style', css, {
    bad: [
      '.own:hover { left: 0 }',
      '.own:active { left: 0 }',
      '.own { &:hover { left: 0 } }',
      '@media (hover: hover) { .own:hover { left: 0 } }',
    ],
    good: [
      '.own.hovered { left: 0 }',
      '@media (hover: none) { .own { left: 0 } }',
    ],
  });
  planted('leaking-style', css, {
    bad: [
      ':global(.iconbtn) { width: 36px }',
      ':global(.own .iconbtn) { width: 36px }',
      '.own, :global(.iconbtn:hover) { width: 36px }',
      ':global { .iconbtn { width: 36px } }',
      '@media (width < 400px) { :global(.iconbtn) { width: 36px } }',
      '@keyframes -global-spin { to { rotate: 1turn } }',
    ],
    good: [
      '.own { width: 36px }',
      '.own :global(.iconbtn) { width: 36px }',
      '.own { :global(.iconbtn) { width: 36px } }',
      ':global(.dark) .own { width: 36px }',
      '@keyframes spin { to { rotate: 1turn } }',
    ],
  });
  planted('css-import', rules, {
    bad: ["<script>import './a.css';</script>"],
    good: ["<script>import a from './a.ts';</script>"],
  });
  it('does not hold for src/design, which owns the looks and the controls', () => {
    expect(
      rules(
        "<script>import { Dialog } from 'bits-ui';</script><button>x</button><style>button:hover { color: var(--accent) }</style>",
        true,
      ),
    ).toEqual([]);
  });
});

describe('what no component may do', () => {
  planted('typed-colour', own, {
    bad: [
      'color: #fff',
      'background: rgb(0 0 0 / 0.1)',
      'border: 1px solid black',
      'fill: white',
      'background: color-mix(in srgb, var(--accent) 50%, transparent)',
      '--own-tint: #123456',
    ],
    good: [
      'color: var(--accent)',
      'background: transparent',
      'color: inherit',
      'fill: currentColor',
      'border: 0 solid var(--accent)',
      'mask: linear-gradient(#000, transparent)',
      'white-space: nowrap',
      'fill: var(--white-ish)',
    ],
  });
  planted('typed-type', own, {
    bad: [
      'font-size: 13px',
      'font-size: 0.9em',
      'font-weight: 600',
      'font-weight: bold',
      'line-height: 1.2',
      'letter-spacing: 0.06em',
      'font: 600 12px sans-serif',
      'font-family: Arial',
    ],
    good: [
      'font-size: var(--fs-sm)',
      'font: inherit',
      'letter-spacing: normal',
      'font-weight: inherit',
      'font-style: normal',
    ],
  });
  planted('typed-radius', own, {
    bad: ['border-radius: 6px', 'border-top-left-radius: 50%'],
    good: [
      'border-radius: var(--r-md)',
      'border-radius: 0',
      'border-radius: inherit',
    ],
  });
  planted('typed-shadow', own, {
    bad: [
      'box-shadow: 0 1px 2px var(--accent)',
      'box-shadow: inset 0 0 0 2px red',
    ],
    good: ['box-shadow: var(--elev-1)', 'box-shadow: none'],
  });
  planted('typed-motion', own, {
    bad: [
      'transition: opacity 250ms var(--ease-exit)',
      'transition: opacity var(--dur-fast) ease-in-out',
      'animation: spin 1.6s infinite',
      'animation-timing-function: cubic-bezier(0, 0, 1, 1)',
    ],
    good: [
      'transition: opacity var(--dur-fast) var(--ease-exit)',
      'transition: none',
      'animation-name: ease-1',
    ],
  });
  planted('typed-space', own, {
    bad: [
      'gap: 6px',
      'padding: var(--sp-2) 5px',
      'margin: -0.5rem',
      'padding-left: calc(var(--sp-2) - 1px)',
    ],
    good: [
      'gap: var(--sp-2)',
      'margin: 0 auto',
      'padding: 0',
      'margin-left: calc(-1 * var(--sp-2))',
      'padding-top: 50%',
      'padding: max(var(--sp-2), env(safe-area-inset-bottom))',
    ],
  });
  planted('typed-size', rules, {
    bad: [
      '<Star size={14} />',
      '<Star size={big ? 22 : 16} />',
      '<Star size="18" />',
    ],
    good: [
      '<Star size={16} />',
      '<Star size={20} />',
      '<Star {size} />',
      '<Button size="lg">x</Button>',
    ],
  });
  planted('typed-breakpoint', css, {
    bad: ['@media (max-width: 1100px) { .own { left: 0 } }'],
    good: [
      '@media (max-width: 639px) { .own { left: 0 } }',
      '@media (min-width: 640px) and (max-width: 1023px) { .own { left: 0 } }',
      '@media (prefers-reduced-motion: reduce) { .own { left: 0 } }',
    ],
  });
  planted('text-switch', css, {
    bad: [
      ':global([data-large-text]) .own { display: block }',
      ':global(html[data-large-text]) .own { display: block }',
    ],
    good: [
      '@container (max-width: 20rem) { .own { display: block } }',
      ':global([data-theme="dark"]) .own { display: block }',
    ],
  });
  planted('token-name', own, {
    bad: [
      'gap: var(--space-1)',
      'gap: var(--sp-7)',
      'color: var(--accent, #123)',
    ],
    good: [
      'gap: var(--sp-1)',
      '--own-gap: 1px; gap: var(--own-gap)',
      'width: var(--bits-select-anchor-width)',
    ],
  });
  it('holds for svg attributes and inline styles too', () => {
    expect(rules('<circle fill="#fff" />')).toContain('typed-colour');
    expect(rules('<text font-size="12">x</text>')).toContain('typed-type');
    expect(rules('<p style="gap: 6px">x</p>')).toContain('typed-space');
    expect(rules('<p style:gap="6px">x</p>')).toContain('typed-space');
  });
  it('holds for a stylesheet, with its own line numbers', () => {
    expect(
      checkSource('.a {\n  color: #fff;\n}', { css: true, design: true }),
    ).toEqual([{ rule: 'typed-colour', line: 2, what: 'color: #fff' }]);
  });
});

it('the classes of the primitives are read from src/design itself', () => {
  expect([
    ...primitiveClasses(
      [
        '<i class="btn">x</i><style>:global(.btn) { left: 0 } :global(.btn .deep) { left: 0 } .own :global(.x) { left: 0 }</style>',
      ],
      'a { left: 0 } .notice { left: 0 } a.linked { left: 0 } .muted { left: 0 }',
    ),
  ]).toEqual(['notice', 'linked', 'btn']);
});

describe('the unstyled class check', () => {
  const names = (components: Record<string, string>, sheets: string[] = []) =>
    unstyledClasses(components, sheets).map((f) => `${f.file} ${f.name}`);

  it('fails on a class that another component styles for itself', () => {
    // the goal card's spacer: History had a scoped .spacer, which does not reach here
    expect(
      names({
        'Card.svelte': '<span class="spacer"></span>',
        'List.svelte':
          '<span class="spacer"></span><style>.spacer { flex: 1 }</style>',
      }),
    ).toEqual(['Card.svelte spacer']);
  });
  it('fails on a portal menu nobody styles, although its items have a modifier', () => {
    expect(
      names(
        {
          'Menu.svelte':
            '<Menu.Content class="menu"><Menu.Item class="menu-item">x</Menu.Item></Menu.Content>',
        },
        ['.menu-item.danger { color: red }'],
      ),
    ).toEqual(['Menu.svelte menu']);
  });
  it('a scoped style does not reach the element of another component', () => {
    const src = '<Card class="own">x</Card><style>.own { color: red }</style>';
    expect(names({ 'A.svelte': src })).toEqual(['A.svelte own']);
    expect(
      names({
        'A.svelte':
          '<div><Card class="own">x</Card></div><style>div > :global(.own) { color: red }</style>',
      }),
    ).toEqual([]);
  });
  it('reads expressions, directives and every kind of global style', () => {
    expect(
      names(
        {
          'A.svelte':
            "<p class=\"a b-{k} {k === 'z' ? 'c' : ''}\" class:d={k}>x</p><p class={['e', k && 'f', { g: k }]}>x</p>",
        },
        ['@media (width < 1px) { .a, .c { color: red } }'],
      ),
    ).toEqual(['d', 'e', 'f', 'g'].map((n) => `A.svelte ${n}`));
    expect(
      names({
        'A.svelte': '<p class="a b c">x</p>',
        'B.svelte':
          '<style>:global(:where(.a)) { color: red } :global { .b { color: red } } p:not(.c) { color: red }</style>',
      }),
    ).toEqual(['A.svelte c']);
  });
});

describe('the counts only go down', () => {
  const found = (n: number) => ({
    'A.svelte': checkSource('<button>x</button>'.repeat(n)),
  });
  const two: Counts = { 'A.svelte': { 'raw-control': 2 } };

  it('one more than counted fails and names every line; so does a file that is not counted', () => {
    expect(compare(found(2), two)).toEqual([]);
    expect(compare(found(3), two)).toEqual([
      expect.stringContaining('A.svelte: 3 raw-control, 2 counted'),
      ...Array(3).fill('  line 1: <button>'),
    ]);
    expect(compare(found(1), {})).toHaveLength(2);
  });
  it('one fewer fails until the count is lowered, also when the file is gone', () => {
    for (const now of [found(1), {}]) {
      expect(compare(now, two)).toEqual([
        expect.stringContaining('npm run check:lower'),
      ]);
      expect(compare(now, lower(now, two))).toEqual([]);
    }
  });
  it('lowering never raises a count or adds a file', () => {
    expect(lower(found(3), two)).toEqual(two);
    expect(lower(found(3), {})).toEqual({});
  });
  it('a total that rose since the last commit is named; moved findings are not', () => {
    expect(risen(two, { 'B.svelte': { 'raw-control': 2 } })).toEqual([]);
    expect(risen(two, { 'A.svelte': { 'raw-control': 3 } })).toEqual([
      'raw-control: 2 before, 3 now',
    ]);
  });
  it('the file holds the counts as they are', () => {
    expect(JSON.parse(write(two))).toEqual(two);
    expect(count(found(2))).toEqual(two);
  });
  it('passes on the app as it is', () => {
    const counts = JSON.parse(
      readFileSync(
        join(import.meta.dirname, '../scripts/check-components.counts.json'),
        'utf8',
      ),
    );
    expect(compare(checkFolder(import.meta.dirname), counts)).toEqual([]);
  });
});
