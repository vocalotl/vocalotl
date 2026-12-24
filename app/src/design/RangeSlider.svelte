<script lang="ts" module>
  export interface Thumb {
    id: string;
    value: number;
    label: string;
    /** What a screen reader is told in place of the number. */
    text: string;
    testid?: string;
  }
</script>

<script lang="ts">
  // One or two thumbs on a drawn line: drag them, or use the arrow keys (Shift or Page for `big` steps, Home and End).
  // The drawing under them is the caller's; `position` and `valueAt` say where a value sits on it, as a share of its
  // width. Two thumbs never come closer than `gap`; with one, pressing anywhere on the drawing moves it there.
  // `look="knob"`: the thumb's box is the whole 44 px target, with the ring drawn inside it, flat.
  import type { Snippet } from 'svelte';
  let {
    thumbs = [],
    min,
    max,
    step = 1,
    arrow = step,
    big = arrow * 10,
    gap = 0,
    y,
    look = 'thumb',
    position = (v: number) => (v - min) / (max - min),
    valueAt = (share: number) => min + share * (max - min),
    disabled = false,
    onchange,
    onhold,
    children,
    ...rest
  }: {
    thumbs?: Thumb[];
    min: number;
    max: number;
    step?: number;
    /** What an arrow key moves by, when that is more than a drag's `step`. */
    arrow?: number;
    big?: number;
    gap?: number;
    /** The thumbs' centre line, in px from the top. */
    y: number;
    /** `knob`: see above. `line`: a playhead over the whole height of the drawing, `2 * y` tall. */
    look?: 'thumb' | 'knob' | 'line';
    position?: (value: number) => number;
    valueAt?: (share: number) => number;
    disabled?: boolean;
    onchange: (id: string, value: number) => void;
    /** A thumb is taken or let go: a caller whose scale follows the values keeps it still meanwhile. */
    onhold?: (held: boolean) => void;
    children?: Snippet;
    [k: string]: unknown;
  } = $props();
  let host: HTMLDivElement | undefined = $state();
  const decimals = $derived(String(step).split('.')[1]?.length ?? 0);

  function set(i: number, to: number) {
    const rounded = Number(
      (Math.round(to / step) * step).toFixed(decimals + 1),
    );
    let v = Math.min(max, Math.max(min, rounded));
    if (thumbs.length > 1)
      v =
        i === 0
          ? Math.min(v, thumbs[1].value - gap)
          : Math.max(v, thumbs[0].value + gap);
    if (v !== thumbs[i].value) onchange(thumbs[i].id, v);
  }
  function drag(e: PointerEvent, i: number, el: HTMLElement) {
    if (disabled) return;
    e.preventDefault();
    onhold?.(true);
    el.setPointerCapture(e.pointerId);
    el.focus();
    const move = (ev: PointerEvent) => {
      const r = host!.getBoundingClientRect();
      set(
        i,
        valueAt(Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width))),
      );
    };
    const up = () => {
      onhold?.(false);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    return move;
  }
  function press(e: PointerEvent) {
    if (thumbs.length !== 1) return;
    const thumb = host!.querySelector<HTMLElement>('[role="slider"]')!;
    drag(e, 0, thumb)?.(e);
  }
  function key(e: KeyboardEvent, i: number) {
    if (disabled) return;
    const way: Record<string, number> = {
      ArrowRight: 1,
      ArrowUp: 1,
      ArrowLeft: -1,
      ArrowDown: -1,
      PageUp: 1,
      PageDown: -1,
    };
    const by = e.shiftKey || e.key.startsWith('Page') ? big : arrow;
    if (e.key === 'Home') set(i, min);
    else if (e.key === 'End') set(i, max);
    else if (way[e.key]) set(i, thumbs[i].value + way[e.key] * by);
    else return;
    e.preventDefault();
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  {...rest}
  class={[
    'rangeslider',
    thumbs.length === 1 && 'one',
    look === 'line' && 'lined',
    rest.class,
  ]}
  bind:this={host}
  onpointerdown={press}
>
  {@render children?.()}
  {#each thumbs as t, i (t.id)}
    <span
      role="slider"
      tabindex={disabled ? -1 : 0}
      class={look === 'line' ? ['thumb', look] : look}
      data-testid={t.testid}
      aria-label={t.label}
      aria-disabled={disabled || undefined}
      aria-valuemin={Number(min.toFixed(3))}
      aria-valuemax={Number(max.toFixed(3))}
      aria-valuenow={t.value}
      aria-valuetext={t.text}
      style="left:{position(t.value) * 100}%;top:{y}px"
      onpointerdown={(e) => {
        e.stopPropagation();
        drag(e, i, e.currentTarget);
      }}
      onkeydown={(e) => key(e, i)}
    >
      {#if look === 'knob'}
        <span></span>
      {/if}
    </span>
  {/each}
</div>

<style>
  .rangeslider {
    position: relative;
  }
  .one {
    touch-action: none;
  }
  .thumb {
    position: absolute;
    width: 24px;
    height: 24px;
    translate: -50% -50%;
    border: 2.5px solid var(--accent);
    border-radius: var(--r-full);
    background: var(--surface);
    box-shadow: var(--elev-1);
    cursor: grab;
    touch-action: none;
  }
  .lined {
    cursor: pointer;
  }
  .thumb.line {
    width: 2px;
    height: 100%;
    border: 0;
    background: var(--text);
    box-shadow: none;
    pointer-events: none;
  }
  /* the target is 44 px */
  .thumb::after {
    content: "";
    position: absolute;
    inset: -10px;
    border-radius: var(--r-full);
  }
  .thumb:focus-visible {
    outline: 2px solid var(--focus-ring);
    outline-offset: 3px;
  }
  .thumb:active {
    cursor: grabbing;
  }
  .knob {
    position: absolute;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    translate: -50% -50%;
    border-radius: var(--r-full);
    cursor: grab;
    touch-action: none;
  }
  .knob span {
    width: 24px;
    height: 24px;
    border-radius: var(--r-full);
    background: var(--surface);
    border: 2.5px solid var(--accent);
  }
  .knob:focus-visible {
    outline: none;
  }
  .knob:focus-visible span {
    outline: 2px solid var(--focus-ring);
    outline-offset: 2px;
  }
  .thumb[aria-disabled="true"] {
    border-color: var(--border-strong);
    cursor: default;
  }
</style>
