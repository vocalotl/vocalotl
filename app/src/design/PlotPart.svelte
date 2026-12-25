<svelte:options namespace="svg" />

<script lang="ts">
  // The parts of the map plot and its overview, inside their svg, in the svg's units. `dots` and `shapes` are the voices
  // as one path each (round dots are zero-length strokes `dot` wide; other shapes are filled), `area` and `area-core`
  // where a group mostly lies, `you-range` your 95% range, `between` a voice heard as ambiguous, `picked` the voice under
  // the ring and `ring` the ring around it, `trail` the line through your sessions, `session` one of them (`on`: under
  // the pointer), `hit` what takes the pointer for it, `link` the way to its page. `overview`, `overview-you` and
  // `overview-frame` draw the inset. `appear` and `drop` hold a mark that arrives, and `layer` one drawn faintly.
  import type { Snippet } from 'svelte';
  let {
    part,
    color,
    dot = 0,
    on = false,
    fade,
    cx,
    cy,
    r,
    d,
    transform,
    'data-part': dataPart,
    'aria-hidden': hidden,
    children,
    ...rest
  }: {
    part:
      | 'dots'
      | 'shapes'
      | 'area'
      | 'area-core'
      | 'you-range'
      | 'between'
      | 'picked'
      | 'ring'
      | 'trail'
      | 'session'
      | 'hit'
      | 'link'
      | 'overview'
      | 'overview-you'
      | 'overview-frame'
      | 'appear'
      | 'drop'
      | 'layer';
    color?: string;
    /** `dots`: how wide each is. */
    dot?: number;
    on?: boolean;
    /** `layer`: how strongly it is drawn, 0 to 1. */
    fade?: number;
    /** A circle's place, set one by one: hundreds of them move with every frame of a drag. */
    cx?: number;
    cy?: number;
    r?: number | string;
    /** A path and a place, set one by one too: a spread is gone through again whenever one of its values changes. */
    d?: string;
    transform?: string;
    'data-part'?: string;
    'aria-hidden'?: boolean | 'true' | 'false';
    children?: Snippet;
    [k: string]: unknown;
  } = $props();
  const anchor = 'a';
  // not derived: it is only worked out by the branches that spread it
  const attrs = () => ({
    ...rest,
    d,
    transform,
    'data-part': dataPart,
    'aria-hidden': hidden,
  });
</script>

{#if part === 'dots'}
  <path
    {...attrs()}
    fill="none"
    stroke={color}
    stroke-width={dot}
    stroke-linecap="round"
  />
{:else if part === 'shapes'}
  <path {...attrs()} fill={color} stroke={color} stroke-width="0.6" />
{:else if part === 'area' || part === 'area-core'}
  <path
    {...attrs()}
    class="area"
    fill={color}
    fill-opacity={part === 'area' ? 0.12 : 0.22}
    stroke={color}
    stroke-opacity={part === 'area' ? 0.45 : 0.8}
    fill-rule="evenodd"
  />
{:else if part === 'you-range'}
  <path {...attrs()} class="you-range" />
{:else if part === 'between'}
  <circle {cx} {cy} {r} class="between" />
{:else if part === 'picked'}
  <path {...attrs()} fill={color} />
{:else if part === 'ring'}
  <circle {...attrs()} {cx} {cy} {r} class="ring" style:stroke={color} />
{:else if part === 'trail'}
  <path {...attrs()} class="trail" />
{:else if part === 'session' && !Object.keys(rest).length}
  <path {d} class={['session', on && 'on']} />
{:else if part === 'session'}
  <path {...attrs()} class={['session', on && 'on']}
    >{@render children?.()}</path
  >
{:else if part === 'hit'}
  <circle {...attrs()} {cx} {cy} {r} class="hit" />
{:else if part === 'link'}
  <!-- an `a` by itself in a branch would be made as HTML, which draws and links nothing inside an svg -->
  <svelte:element
    this={anchor}
    xmlns="http://www.w3.org/2000/svg"
    {...attrs()}
    class="link"
    >{@render children?.()}</svelte:element
  >
{:else if part === 'overview'}
  <path
    {...attrs()}
    stroke={color}
    stroke-width="2"
    stroke-linecap="round"
    opacity="0.4"
  />
{:else if part === 'overview-you'}
  <path {...attrs()} class="small-you" />
{:else if part === 'overview-frame'}
  <rect {...attrs()} class="frame" rx="3" />
{:else if part === 'layer'}
  <g {transform} opacity={fade} data-part={dataPart} aria-hidden={hidden}>
    {@render children?.()}
  </g>
{:else}
  <g {...attrs()} class={part}>{@render children?.()}</g>
{/if}

<style>
  .area {
    vector-effect: non-scaling-stroke;
    stroke-width: 1.2;
  }
  /* a soft teal band with a dashed outline, under the dots */
  .you-range {
    fill: var(--accent);
    fill-opacity: 0.1;
    stroke: var(--text);
    stroke-dasharray: 4 3;
    stroke-width: 1.25;
    vector-effect: non-scaling-stroke;
  }
  .between {
    fill: var(--surface);
    stroke: var(--text);
    stroke-width: 2;
  }
  .ring {
    fill: none;
    stroke: var(--text);
    stroke-width: 2;
  }
  .trail {
    fill: none;
    stroke: var(--text);
    stroke-opacity: 0.3;
    stroke-width: 1.5;
    stroke-dasharray: 4 4;
    vector-effect: non-scaling-stroke;
  }
  .session {
    fill: var(--surface);
    stroke: var(--text-muted);
    stroke-width: 1.5;
  }
  .link {
    cursor: pointer;
    outline: none;
  }
  .hit {
    fill: transparent;
  }
  .link:focus-visible > :global(.session),
  .session.on {
    stroke: var(--text);
  }
  .small-you {
    fill: var(--you);
    stroke: var(--surface);
  }
  .frame {
    fill: var(--text-muted);
    fill-opacity: 0.08;
    stroke: var(--text);
    stroke-width: 2;
  }
  .appear {
    animation: appear var(--dur-instant) var(--ease-standard);
  }
  @keyframes appear {
    from {
      transform: scale(0.625);
    }
  }
  .drop {
    animation: drop var(--dur-slow) var(--ease-standard);
  }
  @keyframes drop {
    from {
      transform: translateY(-14px);
      opacity: 0;
    }
  }
</style>
