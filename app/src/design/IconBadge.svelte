<script lang="ts">
  // An icon in a tinted circle: the visual for onboarding, loading and empty states (no drawn illustrations: owner
  // rule, docs/design/design-system.md). Decorative (aria-hidden): the text next to it carries the meaning. `pulse`
  // breathes the ring while something is working; under prefers-reduced-motion it is off (base.css).
  import type { Component } from 'svelte';
  let {
    icon: Icon,
    name,
    size = 96,
    pulse = false,
    tile,
    tone,
    quiet = false,
  }: {
    icon: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    name: string;
    size?: number;
    pulse?: boolean;
    /** A rounded square beside words in place of the circle: `accent` 44 px, `quiet` 36 px. */
    tile?: 'accent' | 'quiet';
    /** The circle of something that did not work out. */
    tone?: 'warn';
    /** The grey 40 px circle beside words: something that is not there. */
    quiet?: boolean;
  } = $props();
  const SMALL = 64; // below this it stands beside words and has the icon of a control
  const side = $derived(
    tile ? (tile === 'accent' ? 44 : 36) : quiet ? 40 : size,
  );
  const drawn = $derived(
    side >= SMALL ? Math.round(side * 0.44) : side < 56 ? 20 : 24,
  );
</script>

<span
  class="badge"
  class:pulse
  class:tile={!!tile}
  class:quiet={quiet || tile === 'quiet'}
  class:warn={tone === 'warn'}
  data-icon={name}
  aria-hidden="true"
  style:width={tile ? `${side / 16}rem` : `${side}px`}
  style:height={tile ? `${side / 16}rem` : `${side}px`}
>
  <Icon size={drawn} aria-hidden="true" />
</span>

<style>
  .badge {
    display: inline-grid;
    place-items: center;
    flex: none;
    border-radius: var(--r-full);
    background: var(--accent-soft);
    color: var(--accent-link);
  }
  .tile {
    border-radius: var(--r-md);
  }
  .tile > :global(svg.lucide) {
    flex: none;
    width: var(--icon-md);
    height: var(--icon-md);
  }
  .quiet {
    background: var(--surface-2);
    color: var(--text-muted);
  }
  .warn {
    background: var(--warn-soft);
    color: var(--warn);
  }
  .pulse {
    animation: breathe var(--dur-pulse) var(--ease-standard) infinite;
  }
  @keyframes breathe {
    0%,
    100% {
      box-shadow: 0 0 0 0
        color-mix(in srgb, var(--accent-soft) 60%, transparent);
    }
    50% {
      box-shadow: 0 0 0 10px
        color-mix(in srgb, var(--accent-soft) 60%, transparent);
    }
  }
</style>
