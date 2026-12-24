<script lang="ts">
  import { onDestroy } from 'svelte';
  import PlayButton from '../design/PlayButton.svelte';
  import { player as shared, type PlaySource } from '../lib/player.svelte';

  // Plays a voice: the shared player's state on a PlayButton, read every animation frame while this clip plays. `clip` is
  // the clip name from the reference table; `what` names the voice for screen readers. One clip plays at a time (the
  // shared player stops the other).
  let {
    clip,
    what,
    source = shared,
    large = false,
  }: {
    clip: string;
    what: string;
    source?: PlaySource;
    /** 56 px ring with the time left under it (the map inspector). */
    large?: boolean;
  } = $props();
  const on = $derived(source.active(clip));
  const failed = $derived(source.current === clip && source.state === 'error');
  let p = $state(0);
  let left = $state(NaN);
  let raf = 0;
  function frame() {
    if (source.active(clip)) {
      p = source.progress();
      const { t, d } = source.position();
      left = Number.isFinite(d) ? Math.max(0, d - t) : NaN;
      raf = requestAnimationFrame(frame);
    } else {
      p = 0;
      left = NaN;
      raf = 0;
    }
  }
  $effect(() => {
    if (on && !raf) raf = requestAnimationFrame(frame);
  });
  onDestroy(() => cancelAnimationFrame(raf));
  const label = $derived(
    source.current === clip && source.state === 'loading'
      ? 'Loading'
      : Number.isFinite(left)
        ? `${Math.ceil(left)} s left`
        : on
          ? 'Playing'
          : '',
  );
</script>

<PlayButton
  {on}
  {large}
  {failed}
  label="{on ? 'Stop' : 'Play'} voice: {what}"
  state={source.current === clip ? source.state : 'idle'}
  progress={p}
  left={label}
  onclick={() => source.toggle(clip)}
/>
