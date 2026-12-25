<script lang="ts">
  // The time of a take, with a line under it about what is left. `strong`: the line says what to do now. It is not read
  // aloud; the screen announces the time less often.
  let {
    time,
    note,
    strong = false,
  }: { time: string; note: string; strong?: boolean } = $props();
</script>

<div class="time" aria-hidden="true">
  <span class="timer">{time}</span>
  <span class={strong ? 'first' : 'note'}>{note}</span>
</div>

<style>
  .time {
    display: flex;
    flex-direction: column;
    min-width: 7.5rem;
  }
  .timer {
    font-family: var(--font-display);
    font-size: var(--fs-xl);
    font-weight: var(--fw-semibold);
    font-variant-numeric: tabular-nums;
  }
  .note {
    font-size: var(--fs-xs);
    color: var(--text-muted);
    white-space: nowrap;
  }
  .first {
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
  }
  @media (max-width: 639px) {
    .time {
      min-width: 0;
    }
  }
</style>
