<script lang="ts">
  // The dock of the Live screen and its target sheet: the state in words and the one button that says what now.
  import Mic from '@lucide/svelte/icons/mic';
  import Square from '@lucide/svelte/icons/square';
  import Repeat from '@lucide/svelte/icons/repeat';
  import RotateCw from '@lucide/svelte/icons/rotate-cw';
  import Check from '@lucide/svelte/icons/check';
  import Button from '../design/Button.svelte';
  import { LIVE_NOT_STARTED, NO_MIC_ACCESS, type Message } from '../lib/errors';

  let {
    sheet,
    listening,
    starting,
    done,
    word,
    retry,
    stopped,
    error,
    onuse,
    onstop,
    onstopinsheet,
    onstart,
    onagain,
  }: {
    /** The target sheet is open. */
    sheet: boolean;
    listening: boolean;
    starting: boolean;
    /** There is a take to replay. */
    done: boolean;
    word: string;
    /** Live broke off: Again goes on. */
    retry: boolean;
    /** It was stopped from the sheet. */
    stopped: boolean;
    error: Message | null;
    onuse: () => void;
    onstop: () => void;
    onstopinsheet: () => void;
    onstart: () => void;
    onagain: () => void;
  } = $props();

  // the target sheet keeps Listening and Stop while the microphone is opening or on
  const running = $derived(listening || starting);
  let state: HTMLDivElement | undefined = $state();
  export function focusAction() {
    state?.parentElement
      ?.querySelector<HTMLElement>('[data-action]')
      ?.focus({ preventScroll: true });
  }
</script>

{#if sheet}
  <div class="use" class:run={running}>
    <Button
      variant="primary"
      size="lg"
      icon={Check}
      onclick={onuse}
      data-testid="target-use"
      data-action
      >Use</Button
    >
  </div>
{/if}
<div class="dockl" class:off={sheet && !running} bind:this={state}>
  {#if sheet}
    <div>
      <b role="status" class:sr-only={!running} data-testid="live-state"
        >{running ? word : stopped || retry ? 'Stopped' : ''}</b
      >
      {#if running}
        <div class="xs muted">Nothing is saved.</div>
      {/if}
    </div>
  {:else}
    <div>
      <b data-testid="live-state">{word}</b>
      <div class="xs muted">Nothing is saved.</div>
    </div>
  {/if}
</div>
{#if listening}
  <button
    type="button"
    class="btn secondary lg stop"
    onclick={sheet ? onstopinsheet : onstop}
    data-testid="live-stop"
    data-action={sheet ? undefined : true}
  >
    <Square size={18} aria-hidden="true" />Stop
  </button>
{:else if sheet}
  {#if starting}
    <div class="last">
      <Button
        variant="primary"
        size="lg"
        icon={Mic}
        disabled
        data-testid="live-start"
        >Start</Button
      >
    </div>
  {/if}
{:else if error === LIVE_NOT_STARTED}
  <Button
    variant="primary"
    size="lg"
    icon={RotateCw}
    onclick={() => location.reload()}
    data-testid="live-reload"
    data-action
    >Reload</Button
  >
{:else if retry || (done && !error)}
  <Button
    variant="primary"
    size="lg"
    icon={Repeat}
    onclick={onagain}
    data-testid="live-again"
    data-action
    >Again</Button
  >
{:else}
  <Button
    variant="primary"
    size="lg"
    icon={Mic}
    onclick={onstart}
    disabled={starting || error === NO_MIC_ACCESS}
    data-testid="live-start"
    data-action
    >Start</Button
  >
{/if}

<style>
  .dockl {
    display: flex;
    align-items: center;
    gap: var(--sp-4);
    flex: 1;
    min-width: min-content;
  }
  .xs {
    font-size: var(--fs-xs);
  }
  .stop {
    border: 2px solid var(--text);
  }
  /* the target sheet: Use comes first for the keyboard, and stands right of the state; below 640 px above it */
  .dockl.off {
    order: -1;
  }
  .use {
    display: grid;
  }
  @media (max-width: 639px) {
    .use.run {
      width: 100%;
    }
  }
  @media (min-width: 640px) {
    .use {
      order: 1;
    }
    .stop,
    .last {
      order: 2;
    }
  }
</style>
