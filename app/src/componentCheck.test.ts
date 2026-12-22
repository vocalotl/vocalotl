import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  checkFolder,
  checkSource,
  compare,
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
    expect(compare(one, { 'A.svelte': { 'raw-button': 2, why: 'x' } })).toEqual([
      expect.stringContaining('lower it'),
    ]);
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
