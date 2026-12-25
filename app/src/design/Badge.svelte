<script lang="ts">
  // The one pill: a short word or value. Colour never says it alone: an icon or the word does. `large`: beside a heading.
  // `plain`: no pill, the word and its icon in the kind's colour (a verdict in a list). `quiet`: a muted note beside a
  // heading, without a pill; `fold` leaves its words to the icon and screen readers where the container
  // is narrower than 290 px. `wrap`: its words take a second line when its row leaves no room. `muted`: a pill that only dates or bounds what it stands by.
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import type { Component, Snippet } from 'svelte';
  let {
    kind = 'neutral',
    icon,
    large = false,
    plain = false,
    quiet = false,
    fold = false,
    wrap = false,
    picture,
    class: cls,
    children,
    ...rest
  }: {
    /** `record`: a recording that runs, with its red dot. */
    kind?: 'ok' | 'warn' | 'danger' | 'accent' | 'neutral' | 'muted' | 'record';
    /** Overrides the default status icon (ok, warn and danger have one; accent and neutral have none). `false`: the word
     *  alone says it. */
    icon?: Component<{ size?: number; 'aria-hidden'?: 'true' }> | false;
    large?: boolean;
    plain?: boolean;
    quiet?: boolean;
    fold?: boolean;
    wrap?: boolean;
    /** In place of an icon: a small drawing of its own, such as a text's mark. */
    picture?: Snippet;
    class?: string;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
  const DEFAULT = { ok: CircleCheck, warn: TriangleAlert, danger: CircleAlert };
  const Icon = $derived(
    icon ??
      (kind in DEFAULT ? DEFAULT[kind as keyof typeof DEFAULT] : undefined),
  );
</script>

<span
  {...rest}
  class={[
    'badge',
    kind,
    large && 'large',
    plain && 'plain',
    quiet && 'quiet',
    fold && 'fold',
    wrap && 'wrap',
    cls,
  ]}
>
  {#if picture}
    {@render picture()}
  {:else if kind === 'record'}
    <span class="rec-mark" aria-hidden="true"></span>
  {:else if Icon}
    <Icon size={16} aria-hidden="true" />
  {/if}
  {#if fold}
    <span class="words">{@render children()}</span>
  {:else}
    {@render children()}
  {/if}
</span>

<style>
  .badge {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
    min-height: 24px;
    padding: 0 var(--sp-2);
    border-radius: var(--r-full);
    background: var(--surface-2);
    color: var(--text);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    white-space: nowrap;
  }
  .badge > :global(svg.lucide) {
    flex: none;
    width: var(--icon-sm);
    height: var(--icon-sm);
  }
  .large {
    gap: var(--sp-icon);
    min-height: 32px;
    padding: 0 var(--sp-3);
    font-size: var(--fs-sm);
  }
  .ok {
    background: var(--ok-soft);
    color: var(--ok);
  }
  .warn {
    background: var(--warn-soft);
    color: var(--warn);
  }
  .rec-mark {
    width: 8px;
    height: 8px;
    border-radius: var(--r-full);
    background: var(--record);
  }
  .danger,
  .record {
    background: var(--danger-soft);
    color: var(--danger);
  }
  .accent {
    background: var(--accent-soft);
    color: var(--accent-link);
  }
  .plain {
    gap: var(--sp-icon);
    min-height: 0;
    padding: 0;
    background: none;
    font-size: var(--fs-sm);
    white-space: normal;
  }
  .plain.neutral {
    color: var(--text-muted);
  }
  .muted {
    color: var(--text-muted);
  }
  .quiet {
    flex-shrink: 0;
    min-height: 0;
    padding: 0;
    background: none;
    color: var(--text-muted);
    font-weight: var(--fw-regular);
  }
  @container (max-width: 290px) {
    .fold .words {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  }
  .wrap {
    justify-content: center;
    min-width: 0;
    line-height: var(--lh-tight);
    text-align: center;
    white-space: normal;
  }
  .quiet.large {
    gap: var(--sp-1);
    min-height: 32px;
  }
</style>
