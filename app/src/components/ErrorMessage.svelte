<script lang="ts">
  // A failure, as one alert: icon, title, and what to do (docs/design/mockups/small-fixes.html).
  import MicOff from '@lucide/svelte/icons/mic-off';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import WifiOff from '@lucide/svelte/icons/wifi-off';
  import Notice from '../design/Notice.svelte';
  import type { Message } from '../lib/errors';

  let { message }: { message: Message } = $props();
  const icon = $derived(
    {
      'mic-off': MicOff,
      'triangle-alert': TriangleAlert,
      'wifi-off': WifiOff,
    }[message.icon],
  );
  let box: HTMLElement | undefined = $state();
  export function reveal() {
    box?.scrollIntoView?.({ block: 'nearest' });
  }
  export function focus() {
    box?.focus({ preventScroll: true });
  }
</script>

<div class="msg">
  <Notice {icon} role="alert" tabindex={-1} data-testid="error" bind:el={box}>
    {#if message.title}
      <b>{message.title}</b>
    {/if}
    {#if message.fix}
      <span class="fix">{message.fix}</span>
    {/if}
  </Notice>
</div>

<style>
  .msg > :global(*) {
    /* clear of the header above it */
    scroll-margin: 80px 0;
  }
  b,
  .fix {
    display: block;
  }
  .fix {
    font-size: var(--fs-sm);
  }
</style>
