<script lang="ts">
  // Your value on a line with the band that chance alone covers. Places are percentages of the line. `zero`: where no
  // change is, with the numbers under the line's ends; `inside`: the dot is hollow, nothing left the band.
  let {
    label,
    band,
    at,
    inside = false,
    zero = false,
    span,
    ...rest
  }: {
    label: string;
    band: [number, number];
    at: number;
    inside?: boolean;
    zero?: boolean;
    /** What the ends of the line stand for, either side of zero. */
    span?: number;
    [k: string]: unknown;
  } = $props();
</script>

<div {...rest} class="noise" role="img" aria-label={label}>
  <div class="track" aria-hidden="true">
    <div class="rail"></div>
    <div class="band" style="left:{band[0]}%;width:{band[1] - band[0]}%"></div>
    {#if zero}
      <div class="zero"></div>
    {/if}
    <div class={['dot', inside && 'in']} style="left:{at}%"></div>
  </div>
  {#if span !== undefined}
    <div class="axis" aria-hidden="true">
      <span>−{span}</span><span class="mid">0</span><span>+{span}</span>
    </div>
  {/if}
</div>

<style>
  .noise {
    flex: 1;
    min-width: 0;
  }
  .track {
    position: relative;
    height: 36px;
    margin: var(--sp-1) 0;
  }
  .rail {
    position: absolute;
    left: 0;
    right: 0;
    top: 17px;
    height: 2px;
    background: var(--border-strong);
  }
  .band {
    position: absolute;
    top: 6px;
    height: 24px;
    background: var(--surface-2);
    border: 1px dashed var(--border-strong);
    border-radius: var(--r-sm);
  }
  .zero {
    position: absolute;
    left: 50%;
    top: 2px;
    bottom: 2px;
    width: 2px;
    background: var(--text-muted);
    translate: -50% 0;
  }
  .dot {
    position: absolute;
    top: 10px;
    width: 16px;
    height: 16px;
    translate: -50% 0;
    border-radius: var(--r-full);
    background: var(--accent-data);
    border: 2px solid var(--surface);
  }
  .dot.in {
    background: var(--surface);
    border: 2px solid var(--text-muted);
  }
  .axis {
    position: relative;
    display: flex;
    justify-content: space-between;
    font-size: var(--fs-xs);
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }
  .mid {
    position: absolute;
    left: 50%;
    transform: translateX(-50%);
  }
</style>
