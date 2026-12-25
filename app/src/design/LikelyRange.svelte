<script lang="ts">
  // The likely range of one cue on its line, with this recording as a stroke across it. Places are percentages of the
  // line; `summary` says it all in words.
  let {
    lo,
    hi,
    you,
    ends,
    summary,
  }: {
    lo: number;
    hi: number;
    you?: number;
    /** The words under the two ends of the range. */
    ends: [string, string];
    summary: string;
  } = $props();
</script>

<div class="qrange" role="img" aria-label={summary}>
  <span class="rail"></span>
  <span class="span" style="left:{lo}%;width:{hi - lo}%"></span>
  {#if you !== undefined}
    <span class="you" style="left:{you}%"></span>
  {/if}
  <span class="ends">
    <span class="lbl lo" style:--at="{lo}%">{ends[0]}</span>
    <span class="lbl hi" style:--at="{100 - hi}%">{ends[1]}</span>
  </span>
</div>

<style>
  .qrange {
    container-type: inline-size;
    position: relative;
    min-width: 0;
  }
  .rail {
    position: absolute;
    left: 0;
    right: 0;
    top: 8px;
    height: 8px;
    border-radius: var(--r-full);
    background: var(--surface-2);
    border: 1px solid var(--border);
  }
  .span {
    position: absolute;
    top: 8px;
    height: 8px;
    border-radius: var(--r-full);
    background: var(--accent-data);
    opacity: 0.55;
  }
  .you {
    position: absolute;
    top: 2px;
    width: 4px;
    height: 20px;
    translate: -50% 0;
    border-radius: var(--r-xs);
    background: var(--text);
  }
  /* as tall as its words, so large text makes its own room */
  .ends {
    display: block;
    position: relative;
    height: calc(22px + 1.6em);
    font-size: var(--fs-xs);
  }
  .lbl {
    position: absolute;
    top: 22px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .lo {
    left: var(--at);
  }
  .hi {
    right: var(--at);
  }
  /* large text on a narrow screen: the two numbers go to the ends, clear of each other */
  @container (max-width: 16rem) {
    .lo {
      left: 0;
    }
    .hi {
      right: 0;
    }
  }
</style>
