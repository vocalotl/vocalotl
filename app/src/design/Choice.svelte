<script lang="ts" module>
  export interface Option {
    id: string;
    name: string;
    /** A line under the name (`card`), or beside it (`row`). */
    text?: string;
    /** A second, smaller line (`card`). */
    hint?: string;
    /** What a screen reader is told in place of the name. */
    label?: string;
    testid?: string;
  }
</script>

<script lang="ts" generics="T extends Option">
  // One of several, each with more than a word: a radio group in which the whole option is the target. The arrow keys
  // choose the next one; with `press` (choosing also closes or goes on) they only move the focus. A word each: Segmented.
  import { tick, type Snippet } from 'svelte';
  import Check from '@lucide/svelte/icons/check';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  let {
    look,
    options,
    value,
    onpick,
    press = false,
    picture,
    more,
    ...rest
  }: {
    look: 'card' | 'tile' | 'preset' | 'row';
    options: readonly T[];
    value: string | undefined;
    onpick: (id: T['id']) => void;
    press?: boolean;
    /** Before the name: an icon or a small drawing. */
    picture?: Snippet<[T, boolean]>;
    /** Under the name (`tile`). */
    more?: Snippet<[T]>;
    [k: string]: unknown;
  } = $props();
  let group: HTMLElement | undefined = $state();
  // without a choice the first one takes the focus
  const entry = $derived(
    options.some((o) => o.id === value) ? value : options[0]?.id,
  );
  const STEP: Record<string, number> = {
    ArrowRight: 1,
    ArrowDown: 1,
    ArrowLeft: -1,
    ArrowUp: -1,
  };
  async function move(e: KeyboardEvent, i: number) {
    const d = STEP[e.key];
    if (!d) return;
    e.preventDefault();
    const next = (i + d + options.length) % options.length;
    if (!press) onpick(options[next].id);
    await tick();
    (group?.children[next] as HTMLElement | undefined)?.focus();
  }
</script>

<div {...rest} class="choice-{look}" role="radiogroup" bind:this={group}>
  {#each options as o, i (o.id)}
    {@const on = o.id === value}
    <button
      type="button"
      role="radio"
      aria-checked={on}
      aria-label={o.label}
      tabindex={o.id === entry ? 0 : -1}
      data-testid={o.testid}
      onclick={() => onpick(o.id)}
      onkeydown={(e) => move(e, i)}
    >
      {#if look === 'card'}
        <span class="pic" aria-hidden="true">{@render picture?.(o, on)}</span>
        <span class="words">
          <b>{o.name}</b>
          {#if o.text}
            <span class="text">{o.text}</span>
          {/if}
          {#if o.hint}
            <span class="hint">{o.hint}</span>
          {/if}
        </span>
        <span class="dot" aria-hidden="true"></span>
      {:else if look === 'row'}
        <span class="dot" aria-hidden="true"></span>
        <span class="num">{o.name}</span>
        {#if o.text}
          <span class="muted num">{o.text}</span>
        {/if}
      {:else if look === 'tile'}
        {#if on}
          <span class="corner"><Check size={14} aria-hidden="true" /></span>
        {/if}
        {@render picture?.(o, on)}
        <span class="name">{o.name}</span>
        {@render more?.(o)}
      {:else}
        {@render picture?.(o, on)}
        <span class="name">
          {o.name}
          <span class="tick" aria-hidden="true"><CircleCheck size={18} /></span>
        </span>
      {/if}
    </button>
  {/each}
</div>

<style>
  button {
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .dot {
    display: grid;
    place-items: center;
    border: 2px solid var(--border-strong);
    border-radius: var(--r-full);
  }
  [aria-checked="true"] .dot {
    border-color: var(--accent);
  }
  [aria-checked="true"] .dot::after {
    content: "";
    border-radius: var(--r-full);
    background: var(--accent);
  }

  .choice-card {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--sp-3);
  }
  @media (min-width: 900px) {
    .choice-card {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  .choice-card button {
    display: flex;
    align-items: center;
    gap: var(--sp-4);
    min-height: var(--touch);
    padding: var(--sp-3) var(--sp-4);
    border: 1.5px solid var(--border);
    border-radius: var(--r-lg);
    background: var(--surface);
    box-shadow: var(--elev-1);
    text-align: left;
  }
  .choice-card button:hover {
    border-color: var(--border-strong);
    box-shadow: var(--elev-2);
  }
  .choice-card [aria-checked="true"],
  .choice-card [aria-checked="true"]:hover {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent-soft) 70%, var(--surface));
    box-shadow: 0 0 0 1px var(--accent);
  }
  .pic {
    flex: none;
    display: grid;
    place-items: center;
    width: 52px;
    height: 52px;
    border-radius: var(--r-md);
    background: var(--surface-2);
    color: var(--text-muted);
  }
  [aria-checked="true"] .pic {
    background: var(--surface);
    color: var(--accent-link);
  }
  .words {
    flex: 1;
    min-width: 0;
  }
  .words > * {
    display: block;
    text-wrap: pretty;
  }
  .text {
    font-size: var(--fs-sm);
    color: var(--text-muted);
  }
  .hint {
    margin-top: 2px;
    font-size: var(--fs-xs);
    color: var(--text-muted);
  }
  .choice-card .dot {
    flex: none;
    width: 22px;
    height: 22px;
  }
  .choice-card .dot::after {
    width: 10px;
    height: 10px;
  }

  .choice-row {
    display: flex;
    flex-direction: column;
  }
  .choice-row button {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-height: var(--touch);
    padding: 0 var(--sp-2);
    border: 0;
    border-top: 1px solid var(--border);
    background: transparent;
    text-align: left;
  }
  .choice-row .dot {
    width: 20px;
    height: 20px;
  }
  .choice-row .dot::after {
    width: 9px;
    height: 9px;
  }

  .choice-tile {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 3.5rem), 1fr));
    gap: var(--sp-2);
  }
  .choice-tile button {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-icon);
    min-height: var(--touch);
    padding: var(--sp-3) var(--sp-2);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    background: var(--surface);
    color: var(--text);
  }
  .choice-tile [aria-checked="true"] {
    border: 2px solid var(--accent);
    padding: calc(var(--sp-3) - 1px) calc(var(--sp-2) - 1px);
    background: var(--accent-soft);
  }
  .choice-tile .name {
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    line-height: 1.2;
    text-align: center;
  }
  .corner {
    position: absolute;
    top: 6px;
    right: 6px;
    display: grid;
    color: var(--accent-link);
  }

  .choice-preset {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: var(--sp-2);
  }
  .choice-preset button {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: var(--sp-2);
    min-height: 64px;
    padding: var(--sp-3);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-md);
    background: var(--surface);
    color: var(--text);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    text-align: left;
  }
  .choice-preset button:hover {
    background: var(--surface-2);
  }
  .choice-preset [aria-checked="true"],
  .choice-preset [aria-checked="true"]:hover {
    padding: calc(var(--sp-3) - 1px);
    border: 2px solid var(--accent);
    background: var(--accent-soft);
  }
  .choice-preset .name {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-1);
  }
  .tick {
    display: none;
    color: var(--accent-link);
  }
  [aria-checked="true"] .tick {
    display: grid;
  }
  @media (max-width: 639px) {
    .choice-tile button {
      padding: var(--sp-2) var(--sp-1);
    }
    .choice-tile [aria-checked="true"] {
      padding: calc(var(--sp-2) - 1px) 3px;
    }
    .choice-tile .name {
      font-size: var(--fs-xs);
    }
  }
  @media (max-width: 459px) {
    /* two across; one when the text is too large for two */
    .choice-preset {
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 8.5rem), 1fr));
    }
  }
</style>
