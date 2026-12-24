<script lang="ts">
  // Live input level: a track with three zones (too quiet, good, too loud), a bar that eases toward the level (quick
  // up, slow down, like a studio meter) and a held peak tick. `level` is the position 0 to 1 (lib/level.ts meterPos).
  // The bar colour follows the verdict (muted, green, amber), never colour alone: the words are next to it. Role meter
  // for assistive technology; the value is rounded to 5% so it is not chatty. Under reduced motion the bar fades.
  // Two still bars are pictures named by `label`: `share` is an amount of a whole (percent), `pull` a lean from the centre
  // to one side (1 right, -1 left) in three steps.
  import { ZONE_GOOD_FROM, ZONE_LOUD_FROM, type Zone } from '../lib/level';
  let {
    level = 0,
    zone = 'good',
    label = 'Input level',
    thin = false,
    share,
    pull,
  }: {
    level?: number;
    zone?: Zone;
    label?: string;
    thin?: boolean;
    share?: number;
    pull?: { dir: -1 | 0 | 1; mag: 0 | 1 | 2 | 3 };
  } = $props();
  const v = $derived(Math.min(1, Math.max(0, level)));
  let peak = $state(0);
  $effect(() => {
    if (v >= peak) {
      peak = v;
      return;
    }
    const t = setTimeout(() => (peak = Math.max(v, peak - 0.1)), 400);
    return () => clearTimeout(t);
  });
</script>

{#if pull}
  <span class="pull" role="img" aria-label={label} title={label}>
    {#if pull.mag === 0}
      <span class="none"></span>
    {:else}
      <span
        class={['side', pull.dir > 0 && 'r', pull.dir < 0 && 'l']}
        style="width:{pull.mag * 15}%"
      ></span>
    {/if}
  </span>
{:else if share !== undefined}
  <div class="bar" role="img" aria-label={label}>
    <i style="width:{share}%"></i>
  </div>
{:else}
  <div
    class="meter"
    class:thin
    role="meter"
    aria-label={label}
    aria-valuemin="0"
    aria-valuemax="1"
    aria-valuenow={Math.round(v * 20) / 20}
    style:--good="{ZONE_GOOD_FROM * 100}%"
    style:--loud="{ZONE_LOUD_FROM * 100}%"
  >
    <div class="lvl {zone}" style:width="{v * 100}%"></div>
    <div class="peak" style:left="{peak * 100}%"></div>
  </div>
{/if}

<style>
  .meter {
    position: relative;
    height: 16px;
    border-radius: var(--r-full);
    background: linear-gradient(
      to right,
      var(--surface-2) 0 var(--good),
      var(--ok-soft) var(--good) var(--loud),
      var(--warn-soft) var(--loud)
    );
    overflow: hidden;
  }
  .meter.thin {
    height: 10px;
  }
  .lvl {
    position: absolute;
    left: 0;
    top: 3px;
    bottom: 3px;
    border-radius: var(--r-full);
    background: var(--ok);
    transition:
      width var(--dur-fast) var(--ease-linear),
      background-color var(--dur-fast) var(--ease-standard);
  }
  .thin .lvl {
    top: 2px;
    bottom: 2px;
  }
  .lvl.quiet,
  .lvl.bit-quiet {
    background: var(--text-muted);
  }
  .lvl.loud,
  .lvl.bit-loud {
    background: var(--warn);
  }
  .peak {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 3px;
    margin-left: -3px;
    background: var(--text);
    transition: left var(--dur-slow) var(--ease-standard);
  }
  .bar {
    flex: 1;
    height: 12px;
    border-radius: var(--r-full);
    background: var(--surface-3);
    overflow: hidden;
  }
  .bar > i {
    display: block;
    height: 100%;
    background: var(--ok);
  }
  .pull {
    position: relative;
    display: block;
    height: 20px;
    min-width: min(72px, 100%);
  }
  .pull::before {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    top: 9px;
    height: 2px;
    border-radius: var(--r-full);
    background: var(--grid);
  }
  .pull::after {
    content: "";
    position: absolute;
    left: 50%;
    top: 1px;
    bottom: 1px;
    width: 2px;
    translate: -50% 0;
    background: var(--text-muted);
  }
  .side {
    position: absolute;
    top: 4px;
    height: 12px;
    background: var(--accent-data);
  }
  .side.r {
    left: 50%;
    border-radius: 0 var(--r-xs) var(--r-xs) 0;
  }
  .side.l {
    right: 50%;
    border-radius: var(--r-xs) 0 0 var(--r-xs);
  }
  .none {
    position: absolute;
    top: 5px;
    left: 50%;
    width: 10px;
    height: 10px;
    translate: -50% 0;
    border-radius: var(--r-full);
    background: var(--surface);
    border: 2px solid var(--text-muted);
    z-index: 1;
  }
</style>
