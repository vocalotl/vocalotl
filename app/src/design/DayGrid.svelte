<script lang="ts">
  // Days as cells, a column for each week with Monday on top: filled for a day with something, and a ring on the latest.
  // Where days open something (`opens`), those with an `onclick` are buttons with their words in a tip.
  let {
    label,
    weeks,
    months,
    opens = false,
    roomy = false,
  }: {
    label: string;
    weeks: {
      n: number;
      future?: boolean;
      latest?: boolean;
      /** A button's name. */
      label?: string;
      tip?: string;
      onclick?: () => void;
      title?: string;
    }[][];
    /** The month names over the columns. */
    months: string[];
    opens?: boolean;
    /** Smaller cells with more room for the day letters. */
    roomy?: boolean;
  } = $props();
  let hot = $state<{ text: string; x: number; y: number } | null>(null);
  const showTip = (e: Event, text = '') => {
    const el = e.currentTarget as HTMLElement;
    hot = { text, x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop };
  };
</script>

<div class="days" class:roomy style:--weeks={weeks.length}>
  <div class="grid" role={opens ? 'group' : 'img'} aria-label={label}>
    <span></span>
    {#each months as m, i (i)}
      <span class="month" aria-hidden="true">{m}</span>
    {/each}
    {#each [0, 1, 2, 3, 4, 5, 6] as d (d)}
      <span class="wd" aria-hidden="true"
        >{d % 2 === 0 && d < 5 ? 'MTWTFSS'[d] : ''}</span
      >
      {#each weeks as wk, i (i)}
        {@const c = wk[d]}
        {#if c.onclick}
          <button
            type="button"
            class="day on"
            class:latest={c.latest}
            data-n={c.n}
            aria-label={c.label}
            onclick={c.onclick}
            onmouseenter={(e) => showTip(e, c.tip)}
            onfocus={(e) => showTip(e, c.tip)}
            onmouseleave={() => (hot = null)}
            onblur={() => (hot = null)}
          ></button>
        {:else}
          <span
            class="day"
            class:on={c.n > 0}
            class:future={c.future}
            class:latest={c.latest}
            data-n={c.n}
            title={c.title}
          ></span>
        {/if}
      {/each}
    {/each}
  </div>
  {#if hot}
    <span
      class="caltip"
      role="presentation"
      style:left="{hot.x}px"
      style:top="{hot.y - 8}px"
      >{hot.text}</span
    >
  {/if}
</div>

<style>
  .days {
    position: relative;
    --name: 1.125rem; /* a line of month names */
    --name-px: 18px; /* and what it takes at the normal text size */
    --cell: 16px;
  }
  .roomy {
    --cell: 14px;
  }
  .grid {
    display: grid;
    grid-template-columns: 1rem repeat(var(--weeks, 12), var(--cell));
    grid-auto-rows: var(--cell);
    gap: var(--sp-1);
    align-items: center;
    width: max-content;
    max-width: 100%;
    padding-top: calc(var(--name) - var(--name-px));
  }
  .roomy .grid {
    grid-template-columns: 22px repeat(var(--weeks, 12), var(--cell));
  }
  .month,
  .wd {
    font-size: var(--fs-sm);
    color: var(--text-muted);
    white-space: nowrap;
    overflow: visible;
  }
  .month {
    height: var(--name);
    line-height: var(--name);
    /* larger text grows upwards, away from the first row of days */
    margin-top: calc(var(--name-px) - var(--name));
  }
  .wd {
    font-size: var(--fs-xs);
  }
  .day {
    display: block;
    width: var(--cell);
    height: var(--cell);
    padding: 0;
    border: 0;
    border-radius: var(--r-xs);
    background: var(--surface-2);
    transition:
      background-color var(--dur-base) var(--ease-standard),
      transform var(--dur-base) var(--ease-standard);
  }
  .day.on {
    background: var(--accent-data);
  }
  .days:not(.roomy) button.day:hover {
    transform: scale(1.2);
  }
  button.day {
    cursor: pointer;
  }
  button.day:hover,
  button.day:focus-visible {
    outline: 2px solid var(--accent-data);
    outline-offset: 2px;
    border-radius: var(--r-xs);
  }
  button.day:focus-visible {
    outline-color: var(--focus-ring);
  }
  .day.latest {
    outline: 2px solid var(--text);
    outline-offset: -1px;
  }
  button.day.latest:hover,
  button.day.latest:focus-visible {
    outline-offset: 2px;
  }
  .day.future {
    visibility: hidden;
  }
  .caltip {
    position: absolute;
    z-index: var(--z-tooltip);
    transform: translate(-50%, -100%);
    padding: var(--sp-1) var(--sp-2);
    border-radius: var(--r-xs);
    background: var(--text);
    color: var(--surface);
    font-size: var(--fs-xs);
    font-weight: var(--fw-medium);
    white-space: nowrap;
    box-shadow: var(--elev-2);
    pointer-events: none;
  }
</style>
