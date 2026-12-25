<script lang="ts">
  // The bar at the bottom of a focus screen: the one thing to do now. `above` is a row over the actions, `wide` follows the
  // two columns of Live. What does not fit beside the rest goes to a new line.
  import type { Snippet } from 'svelte';
  let {
    label,
    wide = false,
    tight = false,
    above,
    children,
  }: {
    label: string;
    wide?: boolean;
    /** Actions with a reading beside them: the smallest phones give the space between them to the reading. */
    tight?: boolean;
    above?: Snippet;
    children: Snippet;
  } = $props();
</script>

<section class="dock" class:wide class:tight aria-label={label}>
  {#if above}
    <div class="above">{@render above()}</div>
  {/if}
  <div class="in">{@render children()}</div>
</section>

<style>
  .dock {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: var(--z-nav);
    background: var(--surface);
    border-top: 1px solid var(--border);
    box-shadow: var(--elev-3);
  }
  .above,
  .in {
    max-width: 760px;
    margin: 0 auto;
    display: flex;
    align-items: center;
  }
  .above {
    gap: var(--sp-3);
    padding: var(--sp-2) var(--sp-6) 0;
  }
  .in {
    flex-wrap: wrap;
    gap: var(--sp-5);
    padding: var(--sp-4) var(--sp-6);
  }
  .wide > * {
    max-width: 640px;
  }
  @media (min-width: 1024px) {
    .wide > * {
      max-width: 1040px;
    }
  }
  /* nothing beside a running measurement moves or fades */
  @media (prefers-reduced-motion: reduce) {
    .wide :global(*) {
      transition: none !important;
    }
  }
  @media (max-width: 639px) {
    .above {
      padding: var(--sp-2) var(--sp-4) 0;
    }
    .in {
      gap: var(--sp-3);
      padding: var(--sp-3) var(--sp-4);
    }
  }
  .tight {
    container-type: inline-size;
  }
  @container (max-width: 22rem) {
    .tight .in {
      gap: var(--sp-2);
      padding-inline: var(--sp-2);
    }
  }
</style>
