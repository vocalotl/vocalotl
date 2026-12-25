<script lang="ts">
  // An icon in a tinted circle: the visual for onboarding, loading and empty states (no drawn illustrations: owner
  // rule, docs/design/design-system.md). Decorative (aria-hidden): the text next to it carries the meaning. `pulse`
  // breathes the ring while something is working; under prefers-reduced-motion it is off (base.css).
  import type { Component } from 'svelte';
  let {
    icon: Icon,
    name,
    size,
    pulse = false,
    tile,
    beside = false,
    tone,
    hero = false,
    quiet = false,
  }: {
    icon: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    name: string;
    size?: number;
    pulse?: boolean;
    /** A rounded square beside words in place of the circle: `accent` 44 px, `quiet` 36 px. */
    tile?: 'accent' | 'quiet';
    /** A 44 px circle beside words. */
    beside?: boolean;
    /** Something went wrong with what the screen was for: 72 px. */
    tone?: 'warn';
    /** The one picture of a screen: 96 px, 72 on a phone. */
    hero?: boolean;
    /** The grey 40 px circle beside words: something that is not there. */
    quiet?: boolean;
  } = $props();
  const SMALL = 64; // below this it stands beside words and has the icon of a control
  const side = $derived(
    tile
      ? tile === 'accent'
        ? 44
        : 36
      : beside
        ? 44
        : quiet
          ? 40
          : (size ?? (tone ? 72 : 96)),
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
  class:hero
  data-icon={name}
  aria-hidden="true"
  style:width={hero || tile ? undefined : `${side}px`}
  style:height={hero || tile ? undefined : `${side}px`}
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
  /* 44 px beside words, and larger only by what its icon grows */
  .tile {
    width: calc(var(--icon-md) + 24px);
    height: calc(var(--icon-md) + 24px);
    border-radius: var(--r-md);
  }
  .tile > :global(svg.lucide) {
    flex: none;
    width: var(--icon-md);
    height: var(--icon-md);
  }
  .tile.quiet {
    width: calc(var(--icon-md) + 16px);
    height: calc(var(--icon-md) + 16px);
  }
  .quiet {
    background: var(--surface-2);
    color: var(--text-muted);
  }
  .warn {
    background: var(--warn-soft);
    color: var(--warn);
  }
  .hero {
    width: 96px;
    height: 96px;
  }
  @media (max-width: 639px) {
    .hero {
      width: 72px;
      height: 72px;
    }
    .hero > :global(svg.lucide) {
      width: 32px;
      height: 32px;
    }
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
