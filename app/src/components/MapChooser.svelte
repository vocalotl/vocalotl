<script lang="ts">
  // Several voices at one spot of the map: a small list to pick one from.
  import { markerPath, type Box } from '../lib/mapgeom';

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

<div
  bind:this={el}
  class="chooser"
  role="group"
  aria-label="{voices.length} voices at this spot"
  style="left:{left}px;top:{top}px"
>
  <strong>{voices.length} voices at this spot</strong>
  {#each voices as v (v.i)}
    <button type="button" class="choice" onclick={() => onpick(v.i)}>
      <svg width="14" height="14" viewBox="-8 -8 16 16" aria-hidden="true">
        <path d={markerPath([[0, 0]], v.shape, 5)} fill={v.color} />
      </svg>
      {v.text}
      <span class="muted">{v.about}</span>
    </button>
  {/each}
  <button type="button" class="choice closer" onclick={onclose}>Close</button>
</div>

<style>
  .chooser {
    position: absolute;
    display: grid;
    gap: 2px;
    width: 15rem;
    max-height: 18rem;
    overflow: auto;
    padding: var(--sp-2);
    background: var(--surface);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-sm);
    box-shadow: var(--elev-2);
    font-size: var(--fs-sm);
    animation: grow var(--dur-instant) var(--ease-standard);
  }
  @keyframes grow {
    from {
      transform: scale(0.625);
    }
  }
  .choice {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--sp-1) var(--sp-2);
    min-height: var(--touch);
    padding: 0 var(--sp-2);
    text-align: left;
    font: inherit;
    color: var(--text);
    background: transparent;
    border: 0;
    border-radius: var(--r-xs);
    cursor: pointer;
    transition: background-color var(--dur-instant) var(--ease-standard);
  }
  .choice:hover {
    background: var(--accent-soft);
  }
  .choice.closer {
    color: var(--text-muted);
  }
</style>
