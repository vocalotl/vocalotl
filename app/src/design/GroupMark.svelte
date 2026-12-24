<script lang="ts">
  // The mark of a comparison group (circle = Female, triangle = Male) or of you (diamond). Decorative unless `label` names it:
  // the name normally stands beside it.
  let { group, label }: { group: 'female' | 'male' | 'you'; label?: string } =
    $props();
</script>

<span class="mk {group}" aria-hidden={label ? undefined : 'true'}>
  {#if label}
    <span class="sr-only">{label}</span>
  {/if}
</span>

<style>
  .mk {
    display: inline-block;
    flex: none;
  }
  .female {
    width: 10px;
    height: 10px;
    border-radius: var(--r-full);
    background: var(--female);
  }
  .male {
    width: 0;
    height: 0;
    border-left: 6px solid transparent;
    border-right: 6px solid transparent;
    border-bottom: 10px solid var(--male);
  }
  .you {
    width: 10px;
    height: 10px;
    background: var(--you);
    transform: rotate(45deg);
    box-shadow:
      0 0 0 2px var(--you-ring),
      0 0 0 5px var(--you-halo);
  }
</style>
