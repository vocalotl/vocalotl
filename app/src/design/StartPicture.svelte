<script lang="ts">
  // What a starting point changes, drawn in the two axes of the map: up and right, down and left, one of each, or a
  // box to fill in yourself. Decoration: the card's words say it.
  let { kind }: { kind: 'higher' | 'lower' | 'mix' | 'custom' } = $props();
</script>

<svg width="48" height="48" viewBox="0 0 48 48" aria-hidden="true">
  <path class="axes" d="M8 40H42M8 40V6" />
  {#if kind === 'higher'}
    <path class="way" d="M17 31L33 15M25 15H33V23" />
  {:else if kind === 'lower'}
    <path class="way" d="M33 15L17 31M17 23V31H25" />
  {:else if kind === 'mix'}
    <rect class="band" x="19" y="8" width="8" height="30" rx="2" />
    <rect class="band" x="11" y="17" width="30" height="8" rx="2" />
    <rect class="both" x="19" y="17" width="8" height="8" rx="1.5" />
  {:else}
    <rect class="box" x="15" y="12" width="20" height="18" rx="3" />
  {/if}
</svg>

<style>
  path,
  .box {
    fill: none;
    stroke: currentColor;
  }
  .axes {
    stroke-opacity: 0.45;
    stroke-width: 1.5;
  }
  .way {
    stroke-width: 2.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .band {
    fill: currentColor;
    fill-opacity: 0.28;
  }
  .both {
    fill: currentColor;
  }
  .box {
    stroke-width: 2;
    stroke-dasharray: 4 3;
  }
</style>
