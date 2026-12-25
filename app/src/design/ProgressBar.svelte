<script lang="ts">
  // How much of a task is done.
  let { label, value, max }: { label: string; value: number; max: number } =
    $props();
</script>

<div
  class="progress"
  role="progressbar"
  aria-label={label}
  aria-valuemin={0}
  aria-valuemax={max}
  aria-valuenow={value}
>
  <span style:width="{(100 * value) / max}%"></span>
</div>

<style>
  .progress {
    height: 8px;
    border-radius: var(--r-xs);
    background: var(--surface-2);
    overflow: hidden;
  }
  span {
    display: block;
    height: 100%;
    background: var(--accent);
  }
</style>
