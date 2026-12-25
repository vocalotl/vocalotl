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
    /** How often it has been used (`tile`): up to five dots, then a number. */
    count?: number;
    /** A line above this option: it is the first of a group. */
    heading?: string;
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
    disabled = false,
    picture,
    after,
    ...rest
  }: {
    look: 'card' | 'tile' | 'preset' | 'row';
    options: readonly T[];
    value: string | undefined;
    onpick: (id: T['id']) => void;
    press?: boolean;
    /** Nothing can be chosen for now. */
    disabled?: boolean;
    /** Before the name: an icon or a small drawing. */
    picture?: Snippet<[T, boolean]>;
    /** Under an option, outside it: what belongs to it and can be pressed itself. */
    after?: Snippet<[T]>;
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
    group?.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
  }
</script>

<div
  {...rest}
  class="choice-{look}"
  role="radiogroup"
  aria-disabled={disabled || undefined}
  bind:this={group}
>
  {#each options as o, i (o.id)}
    {@const on = o.id === value}
    {#if o.heading}
      <div class="heading">{o.heading}</div>
    {/if}
    <button
      type="button"
      role="radio"
      class:boxed={look !== 'row'}
      aria-checked={on}
      aria-label={o.label}
      tabindex={o.id === entry ? 0 : -1}
      data-testid={o.testid}
      {disabled}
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
          <span class="corner"><Check size={16} aria-hidden="true" /></span>
        {/if}
        {@render picture?.(o, on)}
        <span class="name">{o.name}</span>
        {#if o.count !== undefined}
          <span class="count" class:none={o.count === 0} aria-hidden="true">
            {#if o.count > 5}
              <i></i><i></i><i></i>{o.count}
            {:else}
              {#each Array(Math.max(1, o.count)) as _, k (k)}
                <i></i>
              {/each}
            {/if}
          </span>
        {/if}
      {:else}
        {@render picture?.(o, on)}
        <span class="name">
          {o.name}
          <span class="tick" aria-hidden="true"><CircleCheck size={20} /></span>
        </span>
      {/if}
    </button>
    {@render after?.(o)}
  {/each}
</div>

<style>
  button {
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .boxed {
    border: 1px solid var(--border-strong);
    border-radius: var(--r-md);
    background: var(--surface);
  }
  .boxed:hover:where(:not(:disabled)) {
    background: var(--surface-2);
  }
  .boxed[aria-checked="true"] {
    border-color: var(--accent);
    background: var(--accent-soft);
    box-shadow: var(--edge-chosen);
  }
  .boxed[aria-checked="true"]:hover:where(:not(:disabled)) {
    background: var(--accent-soft-hover);
  }
  button:disabled {
    color: var(--text-muted);
    cursor: not-allowed;
  }
  .boxed:disabled,
  .boxed:disabled[aria-checked="true"] {
    background: var(--surface-2);
    border-style: dashed;
  }
  .heading {
    padding-top: var(--sp-1);
    color: var(--text-muted);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
  }
  .dot {
    flex: none;
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    border: 2px solid var(--border-strong);
    border-radius: var(--r-full);
  }
  [aria-checked="true"] .dot {
    border-color: var(--accent);
  }
  [aria-checked="true"] .dot::after {
    content: "";
    width: 10px;
    height: 10px;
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
    text-align: left;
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
    color: var(--text);
  }
  .choice-tile .name {
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    line-height: 1.2;
    text-align: center;
  }
  .count {
    display: flex;
    gap: var(--sp-dot);
    align-items: center;
    height: 10px;
    font-size: var(--fs-xs);
    color: var(--text-muted);
  }
  .count i {
    width: 6px;
    height: 6px;
    border-radius: var(--r-full);
    background: var(--text-muted);
  }
  .count.none i {
    background: none;
    border: 1px solid var(--border-strong);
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
    color: var(--text);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    text-align: left;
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
  /* large text on a narrow screen: the picture makes room for the words */
  .choice-card {
    container-type: inline-size;
  }
  @container (max-width: 12rem) {
    .pic {
      display: none;
    }
  }
</style>
