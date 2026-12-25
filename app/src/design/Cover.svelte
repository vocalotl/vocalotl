<script lang="ts">
  // A picture that is one link: an empty link laid over it, named by its label, not by what the picture draws.
  import type { Snippet } from 'svelte';
  let {
    href,
    label,
    children,
  }: { href: string; label: string; children: Snippet } = $props();
</script>

<div class="covered">
  {@render children()}
  <a class="cover-link" {href} aria-label={label}></a>
</div>

<style>
  .covered {
    position: relative;
    display: block;
    border-radius: var(--r-sm);
    transition: box-shadow var(--dur-base) var(--ease-standard);
  }
  .covered:hover {
    box-shadow: var(--elev-2);
  }
  .cover-link {
    position: absolute;
    inset: 0;
    border-radius: var(--r-sm);
  }
  .cover-link:focus-visible {
    outline: 3px solid var(--focus-ring);
    outline-offset: 2px;
  }
</style>
