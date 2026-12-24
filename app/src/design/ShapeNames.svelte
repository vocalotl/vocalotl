<script lang="ts">
  // The names of `VoiceShapes`, over the tops of their shapes: moved apart where they would touch, and under each other
  // where they cannot (large text, narrow box). Hidden from a screen reader.
  let {
    names,
  }: {
    names: {
      text: string;
      /** Where the shape is tallest, 0 to 1 of the width. */
      at: number;
      tone: 'female' | 'male' | 'all';
    }[];
  } = $props();

  const GAP = 8;
  let width = $state(0);
  let sizes = $state<number[]>([]);
  /** Each name's centre in px, or null: under each other. */
  const centres = $derived.by((): number[] | null => {
    const half = names.map((_, i) => (sizes[i] ?? 0) / 2);
    const at = names.map((n) => n.at * width);
    const inside = (x: number, i: number) =>
      Math.max(half[i], Math.min(width - half[i], x));
    if (names.length < 2) return at.map(inside);
    const [i, j] = at[0] <= at[1] ? [0, 1] : [1, 0];
    const need = half[i] + half[j] + GAP;
    if (2 * (half[i] + half[j]) + GAP > width) return null;
    let a = at[i];
    let b = at[j];
    if (b - a < need) {
      const middle = (a + b) / 2;
      [a, b] = [middle - need / 2, middle + need / 2];
    }
    a = Math.max(half[i], Math.min(a, width - half[j] - need));
    b = Math.min(width - half[j], Math.max(b, a + need));
    const out = [0, 0];
    out[i] = a;
    out[j] = b;
    return out;
  });
</script>

<span
  class="names"
  class:fold={!centres}
  aria-hidden="true"
  bind:clientWidth={width}
>
  {#each names as n, i (n.tone)}
    <span
      class={n.tone}
      bind:offsetWidth={sizes[i]}
      style:left={centres ? `${centres[i]}px` : null}
      >{n.text}</span
    >
  {/each}
</span>

<style>
  .names {
    display: block;
    position: relative;
    height: 1.5em;
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
  }
  .names > span {
    position: absolute;
    white-space: nowrap;
    transform: translateX(-50%);
  }
  .fold {
    height: auto;
  }
  .fold > span {
    position: static;
    display: block;
    /* its own width still, which decides whether the names fit side by side again */
    width: max-content;
    transform: none;
  }
  .female {
    color: var(--female-text);
  }
  .male {
    color: var(--male-text);
  }
  .all {
    color: var(--text-muted);
    font-weight: var(--fw-regular);
  }
</style>
