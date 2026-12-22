import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  checkClasses,
  checkFolder,
  checkSource,
  compare,
  compareClasses,
  unstyledClasses,
} from '../scripts/check-components.mjs';

const rules = (src: string) => checkSource(src).map((f) => f.rule);
const css = (s: string) => rules(`<p class="own">x</p><style>${s}</style>`);

describe('the component check', () => {
  it('fails on a raw button, also in a branch, a snippet or a dynamic element', () => {
    expect(
      checkSource('{#if a}\n  <button onclick={f}>Go</button>\n{/if}'),
    ).toEqual([{ rule: 'raw-button', line: 2, what: '<button>' }]);
    expect(rules('{#snippet s()}<button>Go</button>{/snippet}')).toEqual([
      'raw-button',
    ]);
    expect(rules('<svelte:element this="button">Go</svelte:element>')).toEqual([
      'raw-button',
    ]);
  });
  it('fails on an element that takes the class of a primitive', () => {
    for (const src of [
      '<section class="card">x</section>',
      '<div class="wide card {x}">x</div>',
      '<div class:card={on}>x</div>',
      "<div class={['a', on && 'card']}>x</div>",
      '<a class="btn ghost" href="#/">x</a>',
      '<Menu.Trigger class="iconbtn">x</Menu.Trigger>',
    ])
      expect(rules(src), src).toEqual(['raw-primitive']);
    expect(rules('<div class="card-head cards">x</div>')).toEqual([]);
  });
  it('fails on styles that match in other components', () => {
    for (const s of [
      ':global(.iconbtn) { width: 36px }',
      ':global(.own .iconbtn) { width: 36px }',
      '.own, :global(.iconbtn:hover) { color: red }',
      ':global { .iconbtn { color: red } }',
      '@media (width < 400px) { :global(.iconbtn) { color: red } }',
      '@keyframes -global-spin { to { rotate: 1turn } }',
    ])
      expect(css(s), s).toEqual(['leaking-style']);
    for (const s of [
      '.own { color: red }',
      '.own :global(.iconbtn) { width: 36px }',
      '.own { :global(.iconbtn) { width: 36px } }',
      ':global(.dark) .own { color: red }',
      '@keyframes spin { to { rotate: 1turn } }',
    ])
      expect(css(s), s).toEqual([]);
  });
  it('fails on an imported stylesheet', () => {
    expect(rules("<script>import './a.css';</script>")).toEqual(['css-import']);
  });
  it('an exception is an exact count with a reason', () => {
    const one = { 'A.svelte': checkSource('<button>x</button>') };
    expect(compare(one, {})).toHaveLength(2);
    expect(compare(one, { 'A.svelte': { 'raw-button': 1, why: 'x' } })).toEqual(
      [],
    );
    expect(compare(one, { 'A.svelte': { 'raw-button': 2, why: 'x' } })).toEqual(
      [expect.stringContaining('lower it')],
    );
    expect(compare(one, { 'A.svelte': { 'raw-button': 1 } })).toEqual([
      'A.svelte: no reason given',
    ]);
    expect(compare({}, { 'B.svelte': { 'raw-button': 1, why: 'x' } })).toEqual([
      expect.stringContaining('lower it'),
    ]);
  });
  it('passes on the app as it is', () => {
    const allow = JSON.parse(
      readFileSync(
        join(import.meta.dirname, '../scripts/check-components.allow.json'),
        'utf8',
      ),
    );
    expect(compare(checkFolder(import.meta.dirname), allow)).toEqual([]);
  });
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
  it('an exception needs a reason, and goes when it is no longer needed', () => {
    const found = unstyledClasses({ 'A.svelte': '<p class="hook">x</p>' }, []);
    expect(compareClasses(found, {})).toEqual([
      'A.svelte: line 1: class "hook" has no style that reaches it',
    ]);
    expect(compareClasses(found, { 'A.svelte': { hook: 'e2e' } })).toEqual([]);
    expect(compareClasses(found, { 'A.svelte': { hook: '' } })).toHaveLength(1);
    expect(compareClasses([], { 'A.svelte': { hook: 'e2e' } })).toEqual([
      expect.stringContaining('take it off'),
    ]);
  });
  it('passes on the app as it is', () => {
    const allow = JSON.parse(
      readFileSync(
        join(import.meta.dirname, '../scripts/check-components.classes.json'),
        'utf8',
      ),
    );
    expect(compareClasses(checkClasses(import.meta.dirname), allow)).toEqual(
      [],
    );
  });
});
