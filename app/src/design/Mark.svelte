<script lang="ts">
  // What a chart draws, small, for its legend: the same shape, line and colour as in the chart. The word beside it says
  // what it means, so it is decoration.
  let {
    kind,
    letter = 'A',
    large = false,
    x = 0,
    y = 0,
  }: {
    kind:
      | 'you'
      | 'female'
      | 'male'
      | 'you-range'
      | 'start'
      | 'start-line'
      | 'session'
      | 'inside'
      | 'outside'
      | 'other-mic'
      | 'other-mic-session'
      | 'not-compared'
      | 'noise-band'
      | 'target'
      | 'target-outline'
      | 'voice'
      | 'voices';
    /** For `voice`: the name it has in the chart. */
    letter?: string;
    /** `you` on a map: with a halo. In a chart `x` and `y` are its centre. */
    large?: boolean;
    x?: number;
    y?: number;
  } = $props();
</script>

{#if kind === 'you' && large}
  <svg
    x={x - 18}
    y={y - 18}
    width="36"
    height="36"
    viewBox="-18 -18 36 36"
    aria-hidden="true"
  >
    <path class="halo" d="M0 -16L16 0L0 16L-16 0Z" />
    <path class="you ring" d="M0 -10L10 0L0 10L-10 0Z" />
  </svg>
{:else if kind === 'you'}
  <svg width="10" height="10" viewBox="-5 -5 10 10" aria-hidden="true">
    <path class="you" d="M0 -4.2L4.2 0L0 4.2L-4.2 0Z" />
  </svg>
{:else if kind === 'female'}
  <svg width="10" height="10" aria-hidden="true">
    <circle class="female" cx="5" cy="5" r="5" />
  </svg>
{:else if kind === 'male'}
  <svg width="12" height="10" aria-hidden="true">
    <path class="male" d="M6 0L12 10H0Z" />
  </svg>
{:else if kind === 'you-range'}
  <svg width="16" height="12" aria-hidden="true">
    <rect class="you-range" x="1" y="1" width="14" height="10" rx="2" />
  </svg>
{:else if kind === 'start'}
  <svg width="12" height="12" aria-hidden="true">
    <path class="start" d="M6 1L11 6L6 11L1 6Z" />
  </svg>
{:else if kind === 'start-line'}
  <svg width="22" height="6" aria-hidden="true">
    <line class="start-line" x1="0" x2="22" y1="3" y2="3" />
  </svg>
{:else if kind === 'session'}
  <svg width="18" height="14" aria-hidden="true">
    <rect class="data range" x="5" y="0" width="8" height="14" rx="4" />
    <circle class="data" cx="9" cy="7" r="4" />
  </svg>
{:else if kind === 'inside' || kind === 'other-mic'}
  <svg width="16" height="16" aria-hidden="true">
    <circle
      class="hollow"
      class:dash={kind === 'other-mic'}
      cx="8"
      cy="8"
      r="5"
    />
  </svg>
{:else if kind === 'outside'}
  <svg width="16" height="16" aria-hidden="true">
    <circle class="data" cx="8" cy="8" r="6" />
  </svg>
{:else if kind === 'other-mic-session'}
  <svg width="16" height="16" aria-hidden="true">
    <rect class="hollow dash" x="2" y="2" width="12" height="12" />
  </svg>
{:else if kind === 'not-compared'}
  <svg width="14" height="14" aria-hidden="true">
    <rect class="not-compared" x="2" y="2" width="10" height="10" rx="2" />
  </svg>
{:else if kind === 'noise-band'}
  <svg width="22" height="14" aria-hidden="true">
    <rect class="noise" x="1" y="2" width="20" height="10" />
  </svg>
{:else if kind === 'target'}
  <svg width="18" height="12" aria-hidden="true">
    <rect class="target" width="18" height="12" rx="2" />
  </svg>
{:else if kind === 'target-outline'}
  <svg width="16" height="12" aria-hidden="true">
    <rect class="target-outline" x="1" y="1" width="14" height="10" rx="2" />
  </svg>
{:else if kind === 'voice'}
  <svg width="16" height="16" aria-hidden="true">
    <circle class="voice" cx="8" cy="8" r="7" />
    <text x="8" y="11.5" text-anchor="middle">{letter}</text>
  </svg>
{:else}
  <svg width="10" height="10" aria-hidden="true">
    <circle class="voices" cx="5" cy="5" r="3.5" />
  </svg>
{/if}

<style>
  svg {
    flex: none;
  }
  .you {
    fill: var(--you);
    stroke: var(--you-ring);
  }
  .ring {
    stroke-width: 2;
  }
  .halo {
    fill: var(--you-halo);
  }
  .female {
    fill: var(--female);
  }
  .male {
    fill: var(--male);
  }
  .you-range {
    fill: var(--you-halo);
    fill-opacity: 0.35;
    stroke: var(--you);
    stroke-width: 1.25;
    stroke-dasharray: 4 3;
  }
  .start {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
  }
  .start-line {
    stroke: var(--text-muted);
    stroke-dasharray: 6 4;
  }
  .data {
    fill: var(--accent-data);
  }
  .range {
    fill-opacity: 0.28;
  }
  .hollow {
    fill: var(--surface);
    stroke: var(--text-muted);
    stroke-width: 2;
  }
  .dash {
    stroke-dasharray: 3 2;
  }
  .not-compared {
    fill: none;
    stroke: var(--warn);
    stroke-width: 1.5;
    stroke-dasharray: 2 2;
  }
  .noise {
    fill: var(--surface-2);
    stroke: var(--border-strong);
    stroke-dasharray: 3 2;
  }
  .target {
    fill: var(--accent-soft);
    stroke: var(--accent-data);
    stroke-dasharray: 2 2;
  }
  .target-outline {
    fill: none;
    stroke: var(--accent-data);
    stroke-width: 1.5;
    stroke-dasharray: 3 2;
  }
  .voice {
    fill: var(--surface);
    stroke: var(--text);
    stroke-width: 1.5;
  }
  .voices {
    fill: var(--text-muted);
    fill-opacity: 0.5;
  }
  text {
    font-size: 9px;
    font-weight: var(--fw-bold);
    fill: var(--text);
  }
</style>
