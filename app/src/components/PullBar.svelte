<script lang="ts">
  // The effect of one cue in one recording: a bar from the centre, to the right toward feminine, to the left toward masculine.
  // Position and length carry the meaning; the words are in the accessible name.
  import LevelMeter from '../design/LevelMeter.svelte';
  import { effectWords } from '../lib/perception';
  let { dir, mag }: { dir: -1 | 0 | 1; mag: 0 | 1 | 2 | 3 } = $props();
</script>

<LevelMeter pull={{ dir, mag }} label={effectWords({ dir, mag })} />
