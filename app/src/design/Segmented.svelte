<script lang="ts">
  // Segmented control, 2 to 5 options; the selected one is a raised surface. Buttons with aria-pressed, or with `radio`
  // a radio group whose arrow keys choose. `fill`: the options share the row where it is narrow. In a narrow size
  // container, three or more lose their icons, so that the words stay on one line.
  import { tick, type Component } from 'svelte';
  let {
    options,
    value = $bindable(),
    label,
    radio = false,
    fill = false,
    edged = false,
    onpick,
  }: {
    options: {
      id: string;
      label: string;
      testid?: string;
      icon?: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    }[];
    value: string;
    label: string;
    radio?: boolean;
    fill?: boolean;
    /** The chosen one has an edge besides its fill. */
    edged?: boolean;
    onpick?: (id: string) => void;
  } = $props();
  let group: HTMLElement | undefined = $state();
  function pick(id: string) {
    value = id;
    onpick?.(id);
  }
  const STEP: Record<string, number> = {
    ArrowRight: 1,
    ArrowDown: 1,
    ArrowLeft: -1,
    ArrowUp: -1,
  };
  async function move(e: KeyboardEvent, i: number) {
    const d = STEP[e.key];
    if (!radio || !d) return;
    e.preventDefault();
    const next = (i + d + options.length) % options.length;
    pick(options[next].id);
    await tick();
    (group?.children[next] as HTMLElement | undefined)?.focus();
  }
</script>

<div
  class={[
    'wrap',
    fill && 'fill',
    edged && 'edged',
    options.length > 2 && options.some((o) => o.icon) && 'iconed',
  ]}
>
  <div
    class="seg"
    role={radio ? 'radiogroup' : 'group'}
    aria-label={label}
    bind:this={group}
  >
    {#each options as o, i (o.id)}
      {@const on = value === o.id}
      <button
        type="button"
        role={radio ? 'radio' : undefined}
        aria-checked={radio ? on : undefined}
        aria-pressed={radio ? undefined : on}
        tabindex={radio ? (on ? 0 : -1) : undefined}
        data-testid={o.testid}
        onclick={() => pick(o.id)}
        onkeydown={(e) => move(e, i)}
      >
        {#if o.icon}
          <o.icon size={16} aria-hidden="true" />
        {/if}
        {o.label}
      </button>
    {/each}
  </div>
</div>

<style>
  .wrap {
    display: contents;
  }
  .fill {
    display: block;
    container-type: inline-size;
  }
  @container (max-width: 22rem) {
    .fill .seg {
      display: flex;
    }
    .fill button {
      flex: 1 0 auto;
      justify-content: center;
      padding: 0 var(--sp-1);
    }
  }
  @container (max-width: 23rem) {
    .iconed button {
      padding: 0 var(--sp-3);
    }
    .iconed button > :global(svg.lucide) {
      display: none;
    }
  }
  /* the whole 44 px answers the pointer; the raised part is drawn inside it */
  .seg {
    display: inline-flex;
    flex-wrap: wrap;
    max-width: 100%;
    border-radius: var(--r-full);
    background: var(--surface-2);
  }
  button {
    position: relative;
    z-index: 0;
    display: inline-flex;
    align-items: center;
    gap: var(--sp-icon);
    min-height: var(--touch);
    padding: 0 var(--sp-4);
    border: 0;
    border-radius: var(--r-full);
    background: transparent;
    color: var(--text-muted);
    font: inherit;
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    cursor: pointer;
    transition: color var(--dur-fast) var(--ease-standard);
  }
  button > :global(svg.lucide) {
    flex: none;
    width: var(--icon-sm);
    height: var(--icon-sm);
  }
  button::before {
    content: "";
    position: absolute;
    inset: var(--sp-1);
    z-index: -1;
    border-radius: var(--r-full);
    transition: background-color var(--dur-base) var(--ease-standard);
  }
  button:hover {
    color: var(--text);
  }
  button:is([aria-pressed="true"], [aria-checked="true"]) {
    color: var(--text);
  }
  button:is([aria-pressed="true"], [aria-checked="true"])::before {
    background: var(--surface);
    box-shadow: var(--elev-1);
  }
  .edged button:is([aria-pressed="true"], [aria-checked="true"]) {
    font-weight: var(--fw-semibold);
  }
  .edged button:is([aria-pressed="true"], [aria-checked="true"])::before {
    box-shadow: var(--ring-inset), var(--elev-1);
  }
</style>
