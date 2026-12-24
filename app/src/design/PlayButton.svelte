<script lang="ts">
  // The one play control: a round button whose ring fills with the position, an icon that turns between play and pause,
  // and the time left beside it (`large`: 56 px, with the time under it).
  import Play from '@lucide/svelte/icons/play';
  import Pause from '@lucide/svelte/icons/pause';
  let {
    label,
    on,
    state = 'idle',
    progress = 0,
    left = '',
    large = false,
    failed = false,
    onclick,
  }: {
    /** What the button does and to what: "Play voice: ...". */
    label: string;
    on: boolean;
    state?: string;
    /** 0 to 1. */
    progress?: number;
    /** Time left, or what it waits for. */
    left?: string;
    large?: boolean;
    failed?: boolean;
    onclick: () => void;
  } = $props();
  const R = 19;
  const C = 2 * Math.PI * R;
</script>

<span class="clip" class:large>
  <button
    type="button"
    class="ring"
    class:on
    aria-pressed={on}
    data-state={state}
    data-progress={progress.toFixed(3)}
    aria-label={label}
    {onclick}
  >
    <svg viewBox="0 0 44 44" aria-hidden="true">
      <circle class="track" cx="22" cy="22" r={R} />
      <circle
        class="fill"
        cx="22"
        cy="22"
        r={R}
        stroke-dasharray={C}
        stroke-dashoffset={C * (1 - progress)}
        transform="rotate(-90 22 22)"
      />
    </svg>
    <span class="icon i-play"><Play size={18} aria-hidden="true" /></span>
    <span class="icon i-pause"><Pause size={18} aria-hidden="true" /></span>
  </button>
  {#if left}
    <span class="num small muted left" aria-hidden="true">{left}</span>
  {/if}
</span>
{#if failed}
  <span class="small warn" role="alert">This clip is not available.</span>
{/if}

<style>
  .clip {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
  }
  .ring {
    position: relative;
    width: var(--touch);
    height: var(--touch);
    padding: 0;
    border: 0;
    border-radius: var(--r-full);
    background: var(--surface-2);
    color: var(--text);
    cursor: pointer;
    flex: none;
    transition:
      background-color var(--dur-instant) var(--ease-standard),
      transform var(--dur-instant) var(--ease-standard);
  }
  .large {
    flex-direction: column;
    gap: var(--sp-1);
  }
  .large .ring {
    width: 56px;
    height: 56px;
  }
  .large .left {
    font-size: var(--fs-xs);
    min-width: 0;
  }
  .ring:hover {
    background: var(--surface-3);
  }
  .ring.on {
    background: var(--accent-soft);
    color: var(--accent-link);
  }
  .ring:active {
    transform: scale(0.94);
  }
  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .track,
  .fill {
    fill: none;
    stroke-width: 3;
  }
  .track {
    stroke: var(--border);
  }
  .fill {
    stroke: var(--accent);
    stroke-linecap: round;
  }
  .icon {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    transition:
      opacity var(--dur-base) var(--ease-standard),
      transform var(--dur-base) var(--ease-standard);
  }
  .i-pause,
  .on .i-play {
    opacity: 0;
    transform: scale(0.5) rotate(-90deg);
  }
  .on .i-pause {
    opacity: 1;
    transform: none;
  }
  .i-play {
    padding-left: 2px;
  }
  .left {
    min-width: 4.5ch;
  }
  .warn {
    color: var(--warn);
  }
</style>
