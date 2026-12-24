<script lang="ts">
  // The bar at the top of the phone layout: the name (goes to Home), the running recording and Settings.
  import SettingsIcon from '@lucide/svelte/icons/settings';

  let {
    recording,
    time,
    settings,
    onhome,
  }: {
    recording: boolean;
    /** Length of the running recording, as text. */
    time: string;
    /** Settings is the page on screen. */
    settings: boolean;
    onhome: () => void;
  } = $props();
</script>

<header class="topbar">
  <button
    type="button"
    class="brand"
    onclick={onhome}
    aria-label="Vocalotl, go to Home"
  >
    vocalotl
  </button>
  {#if recording}
    <span class="rec-badge" role="status"
      ><span class="rec-dot"></span><span class="sr-only">Recording</span
      ><span aria-hidden="true">REC {time}</span></span
    >
  {/if}
  <a
    class="gear"
    href="#/settings"
    aria-label="Settings"
    aria-current={settings ? 'page' : undefined}
    data-testid="nav-settings"
  >
    <SettingsIcon size={22} aria-hidden="true" />
  </a>
</header>

<style>
  .topbar {
    position: sticky;
    top: 0;
    z-index: var(--z-nav);
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    min-height: var(--topbar-h);
    padding: 0 var(--sp-2) 0 var(--sp-4);
    background: color-mix(in srgb, var(--bg) 88%, transparent);
    backdrop-filter: blur(12px);
    border-bottom: 1px solid var(--border);
  }
  .brand {
    margin-right: auto;
    padding: 0;
    border: 0;
    background: none;
    color: var(--text);
    font-family: var(--font-display);
    font-weight: var(--fw-bold);
    font-size: var(--fs-lg);
    letter-spacing: var(--tracking-display);
    min-height: var(--touch);
    cursor: pointer;
  }
  .gear {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: var(--touch);
    min-height: var(--touch);
    border-radius: var(--r-full);
    color: var(--text-muted);
  }
  .gear:hover {
    background: var(--surface-2);
    color: var(--text);
  }
  .gear[aria-current="page"] {
    background: var(--accent-soft);
    color: var(--accent-link);
  }
  .rec-badge {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-icon);
    height: 24px;
    padding: 0 var(--sp-2);
    border-radius: var(--r-full);
    background: var(--danger-soft);
    color: var(--danger);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
  }
  .rec-dot {
    width: 8px;
    height: 8px;
    border-radius: var(--r-full);
    background: var(--record);
  }
</style>
