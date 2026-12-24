<script lang="ts">
  // A failure, as one alert: icon, title, and what to do (docs/design/mockups/small-fixes.html).
  import MicOff from '@lucide/svelte/icons/mic-off';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import WifiOff from '@lucide/svelte/icons/wifi-off';
  import type { Message } from '../lib/errors';

  let { message }: { message: Message } = $props();
  const Icon = $derived(
    {
      'mic-off': MicOff,
      'triangle-alert': TriangleAlert,
      'wifi-off': WifiOff,
    }[message.icon],
  );
  let box: HTMLDivElement | undefined = $state();
  export function reveal() {
    box?.scrollIntoView?.({ block: 'nearest' });
  }
  export function focus() {
    box?.focus({ preventScroll: true });
  }
</script>

<div class="msg" role="alert" tabindex="-1" data-testid="error" bind:this={box}>
  <span class="ico"><Icon size={24} aria-hidden="true" /></span>
  <div>
    {#if message.title}
      <b>{message.title}</b>
    {/if}
    {#if message.fix}
      <span class="fix">{message.fix}</span>
    {/if}
  </div>
</div>

<style>
  .msg {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    padding: var(--sp-3) var(--sp-4);
    border-left: 6px solid var(--warn);
    border-radius: var(--r-md);
    background: var(--warn-soft);
    /* clear of the header above it */
    scroll-margin: 80px 0;
  }
  .ico {
    display: grid;
    color: var(--warn);
  }
  b,
  .fix {
    display: block;
  }
  .fix {
    font-size: var(--fs-sm);
  }
</style>
