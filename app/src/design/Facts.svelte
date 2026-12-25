<script lang="ts">
  // Short facts under their names: the name in small capitals beside, or above where there is little room.
  let { rows }: { rows: [name: string, fact: string][] } = $props();
</script>

<dl class="facts">
  {#each rows as [name, fact] (name)}
    <div>
      <dt>{name}</dt>
      <dd>{fact}</dd>
    </div>
  {/each}
</dl>

<style>
  .facts {
    display: grid;
    gap: var(--sp-2);
    margin: 0;
    font-size: var(--fs-sm);
    container-type: inline-size;
  }
  .facts > div {
    display: grid;
    grid-template-columns: 6.875rem minmax(0, 1fr);
    gap: var(--sp-3);
  }
  dt {
    padding-top: calc(var(--sp-1) / 2);
    color: var(--text-muted);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    text-transform: uppercase;
    letter-spacing: var(--tracking-label);
  }
  dd {
    margin: 0;
  }
  @container (max-width: 24rem) {
    .facts > div {
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
    }
  }
</style>
