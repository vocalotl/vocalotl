<script module lang="ts">
  import type { Component } from 'svelte';

  export interface MenuAction {
    label: string;
    icon: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    onselect: () => void;
    /** Deletes something. */
    danger?: boolean;
    disabled?: boolean;
    /** A line above it. */
    separated?: boolean;
    /** A short value at the right edge, e.g. a size. */
    detail?: { text: string; testid?: string };
    testid?: string;
  }
</script>

<script lang="ts">
  // The `...` menu: a list of actions. The caller draws the trigger with the props it is given.
  import type { Snippet } from 'svelte';
  import { DropdownMenu } from 'bits-ui';
  let {
    items,
    trigger,
    sideOffset = 4,
  }: {
    items: MenuAction[];
    trigger: Snippet<[{ props: Record<string, unknown> }]>;
    sideOffset?: number;
  } = $props();
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger child={trigger} />
  <DropdownMenu.Portal>
    <DropdownMenu.Content class="menu" align="end" {sideOffset}>
      {#each items as a (a.label)}
        {#if a.separated}
          <DropdownMenu.Separator class="menu-sep" />
        {/if}
        <DropdownMenu.Item
          class={a.danger ? 'menu-item danger' : 'menu-item'}
          disabled={a.disabled}
          onSelect={a.onselect}
          data-testid={a.testid}
        >
          <a.icon size={16} aria-hidden="true" />{a.label}
          {#if a.detail}
            <span class="detail muted num" data-testid={a.detail.testid}
              >{a.detail.text}</span
            >
          {/if}
        </DropdownMenu.Item>
      {/each}
    </DropdownMenu.Content>
  </DropdownMenu.Portal>
</DropdownMenu.Root>

<style>
  .detail {
    margin-left: auto;
    padding-left: var(--sp-3);
    font-size: var(--fs-xs);
  }
</style>
