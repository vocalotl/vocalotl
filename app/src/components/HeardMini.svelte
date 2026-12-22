<script lang="ts">
  // Mini steps of "Heard as" for list rows, table cells and the phone sheet. Hidden from screen readers: the caller says
  // the same in words (lib/heard.ts heardText).
  import type { Heard } from '../lib/heard';

  let { heard }: { heard: Heard | null } = $props();
</script>

<span
  class="mini"
  class:none={!heard}
  aria-hidden="true"
  data-testid="heard-mini"
>
  {#each [0, 1, 2, 3, 4] as k (k)}
    <i
      class:rg={!!heard && k >= heard.lo && k <= heard.hi && k !== heard.band}
      class:on={heard?.band === k}
    ></i>
  {/each}
</span>

<style>
  .mini {
    display: inline-grid;
    grid-template-columns: repeat(5, 12px);
    gap: 2px;
    vertical-align: middle;
    flex: none;
  }
  i {
    display: block;
    height: 8px;
    border-radius: 2px;
    background: var(--surface-2);
    border: 1px solid var(--border-strong);
  }
  .rg {
    background: color-mix(in srgb, var(--accent) 38%, var(--surface));
    border: 2px solid var(--accent);
  }
  .on {
    background: var(--accent);
    border-color: var(--accent);
    height: 12px;
    margin-top: -2px;
  }
  .none i {
    background: transparent;
    border-style: dashed;
  }
</style>
