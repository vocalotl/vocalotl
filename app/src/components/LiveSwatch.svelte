<script lang="ts">
  // The small colour bar that names a target: a preset's tint or hatch, or your goal.
  let {
    kind,
    block = false,
  }: { kind: 'masc' | 'andro' | 'fem' | 'goal'; block?: boolean } = $props();
</script>

<span class="sw {kind}" class:block aria-hidden="true"></span>

<style>
  .sw {
    display: inline-block;
    width: 28px;
    height: 12px;
    border-radius: var(--r-full);
    flex: none;
  }
  .sw.block {
    width: 100%;
  }
  .masc {
    background: var(--male-band-core);
    box-shadow: inset 0 0 0 1.5px var(--male);
  }
  .fem {
    background: var(--female-band-core);
    box-shadow: inset 0 0 0 1.5px var(--female);
  }
  .andro {
    background: repeating-linear-gradient(
      45deg,
      var(--surface-3) 0 4px,
      var(--border-strong) 4px 6px
    );
    box-shadow: inset 0 0 0 1.5px var(--text-muted);
  }
  .goal {
    background: var(--accent-soft);
    box-shadow: inset 0 0 0 1.5px var(--accent-data);
  }
</style>
