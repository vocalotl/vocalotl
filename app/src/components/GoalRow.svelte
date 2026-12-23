<script lang="ts">
  // The way to a goal, as the last row of a Home card (docs/design/mockups/small-fixes.html).
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Target from '@lucide/svelte/icons/target';
</script>

<div class="cut"></div>
<a class="gorow" href="#/goal" data-testid="set-goal">
  <span class="tile"><Target size={22} aria-hidden="true" /></span>
  Set a goal
  <span class="chev"><ChevronRight size={20} aria-hidden="true" /></span>
</a>

<style>
  .cut {
    height: 1px;
    margin-bottom: var(--sp-2);
    background: var(--border);
  }
  /* above a card's cover link */
  .gorow {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-height: 56px;
    margin: 0 calc(-1 * var(--sp-3)) calc(-1 * var(--sp-2));
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--r-md);
    color: var(--text);
    font-weight: var(--fw-semibold);
    text-decoration: none;
  }
  .gorow:hover {
    background: var(--surface-2);
  }
  .gorow:focus-visible {
    outline: 2px solid var(--focus-ring);
    outline-offset: 2px;
  }
  .tile {
    display: grid;
    place-items: center;
    flex: none;
    width: 44px;
    height: 44px;
    border-radius: var(--r-md);
    background: var(--accent-soft);
    color: var(--accent-link, var(--accent));
  }
  .chev {
    display: grid;
    margin-left: auto;
    color: var(--text-muted);
  }
</style>
