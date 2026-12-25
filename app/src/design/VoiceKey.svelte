<script lang="ts">
  // Which mark is whose: the two sizes of `VoiceRange` with their words. Hidden from a screen reader, which is told whose
  // each value is where it reads it.
  import Legend from './Legend.svelte';
  import VoiceRange from './VoiceRange.svelte';

  let { you = false }: { you?: boolean } = $props();
  const whose = $derived<('voice' | 'you')[]>(
    you ? ['voice', 'you'] : ['voice'],
  );
  const POINTS = [1, 8, 15, 22, 29];
</script>

<Legend size="xs" close aria-hidden="true">
  {#each whose as who (who)}
    <li class={who}>
      <svg width="30" height="12">
        <VoiceRange points={POINTS} y={6} width={30} {who} />
      </svg>
      {who === 'voice' ? 'This voice' : 'You'}
    </li>
  {/each}
</Legend>

<style>
  .voice {
    color: var(--text);
    font-weight: var(--fw-semibold);
  }
</style>
