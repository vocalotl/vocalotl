<script lang="ts">
  // Where someone stands after one recording: your mark for the first one, a dashed line, and the next one not yet made.
  import Mark from './Mark.svelte';
  let {
    first,
    next,
  }: {
    first: { name: string; text: string };
    next: { name: string; text: string };
  } = $props();
</script>

<div class="firstnext">
  <div class="dia"><Mark kind="you" large /></div>
  <div class="ln" aria-hidden="true"></div>
  <div class="dia">
    <svg width="36" height="36" viewBox="-18 -18 36 36" aria-hidden="true">
      <path d="M0 -11L11 0L0 11L-11 0Z" />
    </svg>
  </div>
  <div>
    <b>{first.name}</b><span class="muted sm">{first.text}</span>
  </div>
  <div></div>
  <div>
    <b>{next.name}</b><span class="muted sm">{next.text}</span>
  </div>
</div>

<style>
  .firstnext {
    display: grid;
    grid-template-columns: auto minmax(24px, 1fr) auto;
    column-gap: var(--sp-3);
    width: 100%;
    max-width: 420px;
    margin: 0 auto;
    text-align: center;
  }
  b,
  span {
    display: block;
  }
  .dia {
    display: grid;
    place-items: center;
    height: 48px;
  }
  path {
    fill: none;
    stroke: var(--text-muted);
    stroke-width: 2;
    stroke-dasharray: 4 3;
  }
  .ln {
    align-self: center;
    border-top: 2px dashed var(--border-strong);
  }
</style>
