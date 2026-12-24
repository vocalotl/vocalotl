<script lang="ts">
  // Which mark is whose: the two sizes of `VoiceRange` with their words. Hidden from a screen reader, which is told whose
  // each value is where it reads it.
  import VoiceRange from './VoiceRange.svelte';

  let { you = false }: { you?: boolean } = $props();
  const whose = $derived<('voice' | 'you')[]>(
    you ? ['voice', 'you'] : ['voice'],
  );
  const POINTS = [1, 8, 15, 22, 29];
</script>

<div class="key" aria-hidden="true">
  {#each whose as who (who)}
    <span class={who}>
      <svg width="30" height="12">
        <VoiceRange points={POINTS} y={6} width={30} {who} />
      </svg>
      {who === 'voice' ? 'This voice' : 'You'}
    </span>
  {/each}
</div>

<style>
  .key {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-1) var(--sp-4);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
  }
  span {
    display: flex;
    align-items: center;
    gap: var(--sp-icon);
  }
  .you {
    color: var(--text-muted);
    font-weight: var(--fw-regular);
  }
</style>
