<script lang="ts">
  // What a card concludes, large. `sm`: one value in a line.
  import type { Snippet } from 'svelte';
  let {
    size = 'lg',
    as = 'div',
    class: cls,
    children,
    ...rest
  }: {
    size?: 'sm' | 'lg';
    as?: 'div' | 'b';
    class?: string;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

<svelte:element
  this={as}
  {...rest}
  class={['answer', size === 'sm' && 'answer-sm', cls]}
  >{@render children()}</svelte:element
>

<style>
  .answer {
    font-family: var(--font-display);
    font-size: var(--fs-2xl);
    font-weight: var(--fw-semibold);
    line-height: var(--lh-snug);
    letter-spacing: var(--tracking-display);
    /* "Ambiguous" is one word: in large text in a wide font at 320 px it takes some of the card's side padding. */
    margin-inline: min(0px, calc((100% - var(--answer-room)) / 2));
  }
  @media (max-width: 639px) {
    .answer {
      font-size: var(--fs-xl);
    }
  }
  .answer.answer-sm {
    margin: 0;
    font-size: var(--fs-xl);
    line-height: inherit;
    letter-spacing: normal;
  }
</style>
