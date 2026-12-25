<script lang="ts">
  // A shaded span from `lo` to `hi` around zero, true to the scale (-max to +max) printed at its ends.
  let {
    lo,
    hi,
    max,
    unit,
  }: { lo: number; hi: number; max: number; unit: string } = $props();
</script>

<div class="rl" aria-hidden="true">
  <div class="rk">
    <span
      class="s"
      style:left="{(50 + (lo / max) * 50).toFixed(1)}%"
      style:right="{(50 - (hi / max) * 50).toFixed(1)}%"
    ></span>
    <span class="m"></span>
  </div>
  <div class="ax">
    <span>−{max}</span><span class="z">0</span
    ><span class="end"
      >+{max} <span class="u">{unit}</span></span
    >
  </div>
</div>

<style>
  .rl {
    container-type: inline-size;
    margin-top: var(--sp-4);
  }
  .rk {
    position: relative;
    height: 24px;
  }
  .rk::before {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    top: 11px;
    height: 2px;
    background: var(--axis);
  }
  .s {
    position: absolute;
    top: 3px;
    bottom: 3px;
    background: var(--accent-soft);
    border: solid var(--accent-data);
    border-width: 1px 3px;
    border-radius: var(--r-xs);
  }
  .m {
    position: absolute;
    left: 50%;
    top: 0;
    bottom: 0;
    width: 2px;
    transform: translateX(-50%);
    background: var(--text);
  }
  .ax {
    position: relative;
    display: flex;
    justify-content: space-between;
    font-size: var(--fs-xs);
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }
  .z {
    position: absolute;
    left: 50%;
    transform: translateX(-50%);
  }
  .end {
    text-align: right;
  }
  /* large text on a narrow screen: the unit takes its own line, under the end of the scale */
  @container (max-width: 16rem) {
    .u {
      display: block;
    }
  }
  @media (forced-colors: active) {
    .s {
      forced-color-adjust: none;
    }
  }
</style>
