<script lang="ts">
  // Several voices at one spot of the map: a small list to pick one from.
  import Button from '../design/Button.svelte';
  import Mark from '../design/Mark.svelte';
  import Tip from '../design/Tip.svelte';
  import type { Box } from '../lib/mapgeom';

  let {
    spot,
    box,
    voices,
    onpick,
    onclose,
  }: {
    /** The spot, in px of the plot. */
    spot: { x: number; y: number };
    box: Box;
    voices: {
      i: number;
      shape: 'circle' | 'triangle';
      color: string;
      /** Pitch and resonance in words. */
      text: string;
      /** Group and dataset. */
      about: string;
    }[];
    onpick: (i: number) => void;
    onclose: () => void;
  } = $props();
  const left = $derived(Math.max(0, Math.min(spot.x, box.w - 240)));
  const top = $derived(
    Math.max(
      0,
      Math.min(spot.y + 12, box.h - 60 - Math.min(voices.length, 4) * 44),
    ),
  );
  let el: HTMLElement | undefined = $state();
  // opened, or opened at another spot: the first voice has the focus
  $effect(() => {
    void spot;
    el?.querySelector('button')?.focus();
  });
</script>

<Tip
  bind:el
  pick
  x={left}
  y={top}
  role="group"
  aria-label="{voices.length} voices at this spot"
>
  <strong>{voices.length} voices at this spot</strong>
  {#each voices as v (v.i)}
    <Button variant="option" onclick={() => onpick(v.i)}>
      <Mark
        kind={
          v.color === 'var(--female)'
            ? 'female'
            : v.shape === 'triangle'
              ? 'male'
              : 'voices'
        }
      />
      {v.text}
      <span class="muted">{v.about}</span>
    </Button>
  {/each}
  <Button variant="option" onclick={onclose}>
    <span class="muted">Close</span>
  </Button>
</Tip>
