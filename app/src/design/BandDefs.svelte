<svelte:options namespace="svg" />

<script lang="ts">
  // The hatches of a chart: the Androgynous range, faint (`-h`) and as the target (`-k`), and where there was no voice
  // (`-n`). `prefix` keeps the ids of one svg apart from another's.
  let { prefix }: { prefix: string } = $props();
</script>

<defs>
  {#each [['h', 'faint'], ['k', 'strong'], ['n', 'none']] as [id, look] (id)}
    <pattern
      id="{prefix}-{id}"
      width="6"
      height="6"
      patternUnits="userSpaceOnUse"
      patternTransform="rotate(45)"
    >
      {#if id !== 'n'}
        <rect width="6" height="6" />
      {/if}
      <line class={look} x1="0" y1="0" x2="0" y2="6" />
    </pattern>
  {/each}
</defs>

<style>
  rect {
    fill: var(--surface-3);
  }
  line {
    stroke: var(--text-muted);
  }
  .faint {
    stroke-opacity: 0.3;
    stroke-width: 2;
  }
  .strong {
    stroke-opacity: 0.55;
    stroke-width: 2.5;
  }
  .none {
    stroke-opacity: 0.45;
    stroke-width: 2;
  }
</style>
