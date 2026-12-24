<script lang="ts">
  // A card with nothing in it yet: what will stand here and what brings it. The icon is decoration; `picture` can stand
  // under it.
  import type { Component, Snippet } from 'svelte';
  import Card from './Card.svelte';
  import IconBadge from './IconBadge.svelte';
  let {
    icon,
    name,
    iconSize = 88,
    title,
    text,
    picture,
    children,
    ...rest
  }: {
    icon: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    /** The icon's name, for tests. */
    name: string;
    iconSize?: number;
    title: string;
    text: string;
    picture?: Snippet;
    /** The button that brings the first content. */
    children?: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

<Card as="section" pad="tall" {...rest}>
  <div class="empty">
    <IconBadge {icon} {name} size={iconSize} />
    {@render picture?.()}
    <p class="title">{title}</p>
    <p class="muted">{text}</p>
    {@render children?.()}
  </div>
</Card>

<style>
  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: var(--sp-2);
  }
  p {
    margin: 0;
  }
  .title {
    font-family: var(--font-display);
    font-size: var(--fs-lg);
    font-weight: var(--fw-semibold);
  }
</style>
