<script lang="ts">
  // A pill to press. A filter (`aria-pressed`): neutral chips show a check when on; `group` chips are tinted with the
  // group colour and carry its glyph (circle = female, triangle = male); `count` is part of the accessible name. With
  // `controls` it opens and closes that panel of the page instead (`aria-expanded`), and its `tone` says how the panel's
  // subject is: `ok` or `warn`, with their icon and a chevron, or `more` for a plain action.
  import Check from '@lucide/svelte/icons/check';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import type { Component, Snippet } from 'svelte';
  import GroupMark from './GroupMark.svelte';
  let {
    pressed = $bindable(false),
    group,
    count,
    icon: Icon,
    picture,
    controls,
    open = false,
    tone = 'ok',
    children,
    ...rest
  }: {
    pressed?: boolean;
    group?: 'female' | 'male';
    count?: number | string;
    /** A filter shows it while off (a check takes its place when it is on); a `more` chip shows it always. */
    icon?: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    /** In place of an icon: a small drawing of its own, such as a text's mark. */
    picture?: Snippet;
    controls?: string;
    open?: boolean;
    tone?: 'ok' | 'warn' | 'more';
    children: Snippet;
    [k: string]: unknown;
  } = $props();
  const Lead = $derived(
    Icon ??
      (tone === 'ok' ? CircleCheck : tone === 'warn' ? TriangleAlert : null),
  );
</script>

{#if controls}
  <button
    type="button"
    {...rest}
    class="chip opens {tone}"
    aria-expanded={open}
    aria-controls={controls}
  >
    {#if Lead}
      <span class="lead"><Lead size={16} aria-hidden="true" /></span>
    {/if}
    {@render children()}
    {#if tone !== 'more'}
      <span class="chev"><ChevronDown size={16} aria-hidden="true" /></span>
    {/if}
  </button>
{:else}
  <button
    type="button"
    class="chip {group ?? ''}"
    class:pictured={!!picture}
    aria-pressed={pressed}
    onclick={() => (pressed = !pressed)}
    {...rest}
  >
    {#if picture}
      {@render picture()}
    {:else if group}
      <GroupMark {group} />
    {:else if pressed}
      <Check size={16} aria-hidden="true" />
    {:else if Icon}
      <Icon size={16} aria-hidden="true" />
    {/if}
    {@render children()}
    {#if count !== undefined}
      <span class="count">{count}</span>
    {/if}
  </button>
{/if}

<style>
  .chip {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-icon);
    min-height: 36px;
    padding: 0 var(--sp-3);
    border-radius: var(--r-full);
    border: 1px solid var(--border-strong);
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    cursor: pointer;
    white-space: nowrap;
    transition:
      background-color var(--dur-fast) var(--ease-standard),
      border-color var(--dur-fast) var(--ease-standard);
  }
  .chip:hover:where(:not(:disabled)) {
    background: var(--surface-2);
  }
  .chip[aria-pressed="true"] {
    background: var(--accent-soft);
    border-color: var(--accent);
  }
  .chip[aria-pressed="false"] {
    color: var(--text-muted);
  }
  .chip.female[aria-pressed="true"] {
    background: var(--female-band);
    border-color: var(--female);
  }
  .chip.male[aria-pressed="true"] {
    background: var(--male-band);
    border-color: var(--male);
  }
  /* a picture is 24 px: the chip is as tall as a thumb needs, on a desktop too */
  .pictured {
    min-height: var(--touch);
  }
  .opens {
    min-height: var(--touch);
    border-color: var(--ok);
    text-align: left;
    white-space: normal;
  }
  .opens.warn {
    border-color: var(--warn);
  }
  .opens.more {
    background: var(--accent-soft);
    border-color: var(--accent);
  }
  .opens.more:hover:where(:not(:disabled)) {
    background: var(--surface-2);
  }
  .opens:focus-visible {
    outline: 3px solid var(--focus-ring);
    outline-offset: 2px;
  }
  .lead,
  .chev {
    display: contents;
  }
  .ok .lead {
    color: var(--ok);
  }
  .warn .lead {
    color: var(--warn);
  }
  .chev {
    color: var(--text-muted);
  }
  .count {
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }
  @media (pointer: coarse) {
    .chip {
      min-height: var(--touch);
    }
  }
</style>
