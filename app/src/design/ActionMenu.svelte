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

  /** One of several, under a heading (the microphone menu). */
  export interface MenuChoice {
    heading: string;
    value: string;
    options: {
      value: string;
      label: string;
      /** The full text of a shortened label. */
      title?: string;
      testid?: string;
    }[];
    onpick: (value: string) => void;
  }
</script>

<script lang="ts">
  // The app's menu: the `...` list of actions, or one choice among several. The caller draws the trigger with the props
  // it is given. The menu styles live here, for every menu: surface and elevation as in the approved mockups
  // (docs/design/mockups/session.html, progress.html).
  import type { Snippet } from 'svelte';
  import { DropdownMenu } from 'bits-ui';
  let {
    items = [],
    choice,
    trigger,
    sideOffset = 4,
    disabled = false,
    onopen,
  }: {
    items?: MenuAction[];
    choice?: MenuChoice;
    trigger: Snippet<[{ props: Record<string, unknown> }]>;
    sideOffset?: number;
    disabled?: boolean;
    onopen?: () => void;
  } = $props();
</script>

<DropdownMenu.Root onOpenChange={(o) => o && onopen?.()}>
  <DropdownMenu.Trigger child={trigger} {disabled} />
  <DropdownMenu.Portal>
    <DropdownMenu.Content
      class="menu"
      align="end"
      {sideOffset}
      collisionPadding={8}
    >
      {#if choice}
        <DropdownMenu.Group>
          <DropdownMenu.GroupHeading class="menu-head"
            >{choice.heading}</DropdownMenu.GroupHeading
          >
          <DropdownMenu.RadioGroup
            value={choice.value}
            onValueChange={choice.onpick}
          >
            {#each choice.options as o (o.value)}
              <DropdownMenu.RadioItem
                value={o.value}
                class="menu-item"
                title={o.title}
                data-testid={o.testid}
              >
                {o.label}
              </DropdownMenu.RadioItem>
            {/each}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Group>
      {/if}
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
  /* :where keeps these weak, so a menu with its own look (the Heard-as card's) still wins */
  :global(:where(.menu)) {
    z-index: var(--z-sheet);
    min-width: 220px;
    max-width: min(360px, calc(100vw - 2 * var(--sp-2)));
    max-height: var(--bits-dropdown-menu-content-available-height);
    overflow-y: auto;
    padding: var(--sp-1);
    background: var(--surface);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    box-shadow: var(--elev-3);
    font-size: var(--fs-sm);
    animation: menu-in var(--dur-base) var(--ease-standard);
  }
  :global(:where(.menu-head)) {
    padding: var(--sp-2) var(--sp-3) var(--sp-1);
    color: var(--text-muted);
  }
  :global(:where(.menu-item)) {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-height: var(--touch);
    padding: var(--sp-1) var(--sp-3);
    border-radius: var(--r-sm);
    overflow-wrap: anywhere;
    cursor: pointer;
  }
  :global(.menu-item > svg.lucide) {
    flex: none;
    width: var(--icon-sm);
    height: var(--icon-sm);
  }
  :global(:where(.menu-item[data-highlighted])) {
    background: var(--surface-2);
  }
  :global(.menu-item:focus-visible) {
    outline: 2px solid var(--focus-ring);
    outline-offset: -2px;
  }
  :global(.menu-item[data-state="checked"]) {
    color: var(--accent-link);
    font-weight: var(--fw-semibold);
  }
  :global(.menu-item.danger) {
    color: var(--danger);
  }
  :global(.menu-item[data-disabled]) {
    color: var(--text-muted);
    opacity: 0.6;
    cursor: default;
  }
  :global(:where(.menu-sep)) {
    height: 1px;
    margin: var(--sp-1) 0;
    background: var(--border);
  }
  @keyframes -global-menu-in {
    from {
      opacity: 0;
      scale: 0.97;
    }
  }
  .detail {
    margin-left: auto;
    padding-left: var(--sp-3);
    font-size: var(--fs-xs);
  }
</style>
