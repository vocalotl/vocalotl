<svelte:options namespace="svg" />

<script lang="ts">
  // Your position on the map plot (part of its svg): a diamond with "You" beside it, or in a preview the `label`.
  let {
    x,
    y,
    preview = false,
    label,
  }: { x: number; y: number; preview?: boolean; label?: string } = $props();
</script>

<g transform="translate({x} {y})">
  <g class="drop">
    <circle r="15" class="halo-you" />
    <path
      d="M0 -10l10 10l-10 10l-10 -10z"
      class="you"
      data-testid="you"
    />
  </g>
  {#if !preview}
    <g class="youpill" transform="translate(14 -34)" aria-hidden="true">
      <rect x="0" y="0" width="46" height="26" rx="13" />
      <text x="23" y="17.5" text-anchor="middle">You</text>
    </g>
  {/if}
  {#if preview && label}
    <g class="youlabel" transform="translate(14 22)" aria-hidden="true">
      <rect
        x="0"
        y="-12"
        width={label.length * 7.4 + 20}
        height="24"
        rx="12"
      />
      <text x="10" y="4">{label}</text>
    </g>
  {/if}
</g>

<style>
  .halo-you {
    fill: var(--accent);
    fill-opacity: 0.22;
  }
  .you {
    fill: var(--text);
    stroke: var(--surface);
    stroke-width: 2.5;
    paint-order: stroke;
  }
  .drop {
    animation: drop var(--dur-3) var(--ease);
  }
  @keyframes drop {
    from {
      transform: translateY(-14px);
      opacity: 0;
    }
  }
  .youpill rect {
    fill: var(--text);
  }
  .youpill text {
    fill: var(--bg);
    font-size: 13px;
    font-weight: 600;
  }
  .youlabel rect {
    fill: var(--you);
  }
  .youlabel text {
    fill: var(--you-ring);
    font-size: 12px;
    font-weight: 600;
  }
</style>
