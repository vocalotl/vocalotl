<script lang="ts">
  // `on` of `n` as dots, the rest as rings. The text beside it says the same.
  let { n, on }: { n: number; on: number } = $props();
</script>

<div class={['dotcount', n <= 10 && 'ten']} aria-hidden="true">
  {#each { length: n }, i (i)}
    <i class={[i >= on && 'o']}></i>
  {/each}
</div>

<style>
  .dotcount {
    display: grid;
    grid-template-columns: repeat(20, minmax(0, 10px));
    gap: var(--sp-1);
  }
  i {
    aspect-ratio: 1;
    border-radius: var(--r-full);
    background: var(--accent-data);
  }
  i.o {
    background: none;
    border: 2px solid var(--text);
  }
  .ten {
    grid-template-columns: repeat(10, minmax(0, 16px));
    gap: var(--sp-icon);
  }
  @media (min-width: 640px) {
    .dotcount:not(.ten) {
      grid-template-columns: repeat(20, 10px);
      gap: var(--sp-icon);
    }
  }
  @media (forced-colors: active) {
    i {
      forced-color-adjust: none;
    }
  }
</style>
