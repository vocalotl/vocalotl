<script lang="ts">
  // A text that is read aloud: large, with room between the lines.
  import type { Snippet } from 'svelte';
  let { children, ...rest }: { children: Snippet; [k: string]: unknown } =
    $props();
</script>

<blockquote {...rest} class="passage">{@render children()}</blockquote>

<style>
  .passage {
    margin: 0 auto;
    max-width: var(--measure);
    font-size: var(--fs-xl);
    line-height: var(--lh-reading);
    color: var(--text);
  }
  @media (max-width: 639px) {
    .passage {
      font-size: var(--fs-reading);
    }
  }
</style>
