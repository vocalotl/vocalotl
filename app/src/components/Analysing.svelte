<script lang="ts">
  // Shown while a take is analysed.
  import IconBadge from '../design/IconBadge.svelte';
  import AudioLines from '@lucide/svelte/icons/audio-lines';
</script>

<div class="analysing">
  <IconBadge icon={AudioLines} name="audio-lines" pulse size={96} />
  <h1>Analysing</h1>
  <p role="status" data-testid="analyzing">
    Measuring your recording. This takes a few seconds.
  </p>
</div>

<style>
  .analysing {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    padding: var(--sp-6) 0;
  }
</style>
