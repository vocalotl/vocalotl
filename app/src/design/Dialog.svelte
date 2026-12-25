<script lang="ts">
  // A question that must be answered before anything else (Bits UI alert dialog: the focus stays inside, Escape is the
  // cancel button). `text` is its one line; `description` is the same with more than words; `children` stand between it
  // and the buttons. `stacked`: more than two answers, one under the other, cancel last.
  import { AlertDialog } from 'bits-ui';
  import type { Component, Snippet } from 'svelte';
  import Button from './Button.svelte';
  import IconBadge from './IconBadge.svelte';
  let {
    open = $bindable(false),
    title,
    icon,
    text,
    description,
    children,
    cancel,
    cancelVariant = 'ghost',
    stacked = false,
    actions,
    testid,
  }: {
    open?: boolean;
    title: string;
    /** What the answer destroys, beside the title. */
    icon?: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    text?: string;
    description?: Snippet;
    children?: Snippet;
    cancel: string;
    cancelVariant?: 'ghost' | 'secondary';
    stacked?: boolean;
    actions: Snippet;
    testid?: string;
  } = $props();
</script>

{#snippet no()}
  <AlertDialog.Cancel>
    {#snippet child({ props })}
      <Button variant={cancelVariant} {...props}>{cancel}</Button>
    {/snippet}
  </AlertDialog.Cancel>
{/snippet}

<AlertDialog.Root bind:open>
  <AlertDialog.Portal>
    <AlertDialog.Overlay class="overlay" />
    <AlertDialog.Content class="dialog" data-testid={testid}>
      {#if icon}
        <div class="head">
          <span class="ico"><IconBadge {icon} name="danger" beside /></span>
          <AlertDialog.Title class="dialog-title">{title}</AlertDialog.Title>
        </div>
      {:else}
        <AlertDialog.Title class="dialog-title">{title}</AlertDialog.Title>
      {/if}
      <AlertDialog.Description
        class={text ? (children ? 'small muted' : 'muted') : undefined}
      >
        {#if description}
          {@render description()}
        {:else}
          {text}
        {/if}
      </AlertDialog.Description>
      {@render children?.()}
      <div class="actions" class:stacked class:after={!!children}>
        {#if !stacked}
          {@render no()}
        {/if}
        {@render actions()}
        {#if stacked}
          {@render no()}
        {/if}
      </div>
    </AlertDialog.Content>
  </AlertDialog.Portal>
</AlertDialog.Root>

<style>
  .head {
    display: flex;
    gap: var(--sp-3);
    align-items: flex-start;
  }
  .head :global(.dialog-title) {
    margin: 0;
    min-width: 0;
  }
  .ico :global(.badge) {
    background: var(--danger-soft);
    color: var(--danger);
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--sp-3);
    margin-top: var(--sp-5);
  }
  /* large text on a narrow screen: the answers go one under the other */
  @container (max-width: 15rem) {
    .actions:not(.stacked) {
      flex-wrap: wrap;
    }
  }
  .after {
    margin-top: var(--sp-4);
  }
  .stacked {
    flex-direction: column;
    gap: var(--sp-2);
    margin-top: var(--sp-3);
  }
  .stacked > :global(.btn) {
    width: 100%;
  }
  /* large text on a narrow screen: the question goes under its icon */
  .head {
    flex-wrap: wrap;
  }
  .head :global(.dialog-title) {
    flex: 1 1 8rem;
  }
</style>
