<script lang="ts">
  // What was checked and how it went: an icon says which are fine, and each has its value.
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  let {
    rows,
    label,
  }: {
    rows: { ok: boolean; label: string; value: string }[];
    label: string;
  } = $props();
</script>

<ul class="checks" aria-label={label}>
  {#each rows as r (r.label)}
    <li class={[!r.ok && 'bad']}>
      {#if r.ok}
        <CircleCheck size={20} aria-hidden="true" />
      {:else}
        <TriangleAlert size={20} aria-hidden="true" />
      {/if}
      <span>{r.label}</span><span class="value">{r.value}</span>
    </li>
  {/each}
</ul>

<style>
  .checks {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--r-md);
    background: var(--surface-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  li > :global(svg.lucide) {
    flex: none;
    width: var(--icon-md);
    height: var(--icon-md);
    color: var(--ok);
  }
  .bad {
    background: var(--warn-soft);
  }
  .bad > :global(svg.lucide) {
    color: var(--warn);
  }
  .value {
    margin-left: auto;
    color: var(--text-muted);
    font-weight: var(--fw-regular);
    text-align: right;
  }
</style>
