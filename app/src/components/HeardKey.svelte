<script lang="ts">
  // The marks of the range mark (HeardRange) with their words, in a row or (`column`) one explanation to a line. The words
  // are read out only in a column: elsewhere the image's label already says it.
  import MoveHorizontal from '@lucide/svelte/icons/move-horizontal';

  let {
    items,
    column = false,
  }: {
    /** take: the diamond. range: your bar. voice: a voice's bar. you: your bar with the diamond. ends: the scale's ends. */
    items: {
      mark: 'take' | 'range' | 'voice' | 'you' | 'ends';
      text: string;
    }[];
    column?: boolean;
  } = $props();
</script>

<ul
  class="hkey"
  class:column
  aria-hidden={column ? undefined : true}
  data-testid="heard-key"
>
  {#each items as it (it.mark)}
    <li>
      <span class="sym" aria-hidden="true">
        {#if it.mark === 'take'}
          <i class="diamond"></i>
        {:else if it.mark === 'ends'}
          <MoveHorizontal size={18} />
        {:else}
          <i
            class="swatch"
            class:voice={it.mark === 'voice'}
            class:you={it.mark === 'you'}
          >
            {#if it.mark === 'you'}
              <i class="cut"></i>
            {/if}
          </i>
        {/if}
      </span>
      <span>{it.text}</span>
    </li>
  {/each}
</ul>

<style>
  .hkey {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2) var(--sp-4);
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--fs-sm);
    color: var(--text-muted);
  }
  li {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
  }
  .sym {
    display: grid;
    place-items: center;
    flex: none;
    min-width: 16px;
  }
  .column {
    flex-direction: column;
    gap: var(--sp-3);
    color: var(--text);
  }
  .column li {
    display: flex;
    gap: var(--sp-3);
  }
  .column .sym {
    width: 28px;
    color: var(--text-muted);
  }
  .diamond {
    width: 11px;
    height: 11px;
    transform: rotate(45deg);
    border: 2px solid var(--you);
    background: var(--you-ring);
  }
  .swatch {
    --rc: var(--you);
    position: relative;
    width: 24px;
    height: 6px;
    background: var(--rc);
  }
  .column .swatch {
    width: 28px;
  }
  .swatch.voice {
    --rc: var(--accent);
  }
  .swatch::before,
  .swatch::after {
    content: "";
    position: absolute;
    top: -3px;
    bottom: -3px;
    width: 3px;
    border-radius: 2px;
    background: var(--rc);
  }
  .swatch::before {
    left: 0;
  }
  .swatch::after {
    right: 0;
  }
  .swatch.you {
    height: 10px;
  }
  .cut {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 6px;
    height: 6px;
    margin: -3px 0 0 -3px;
    transform: rotate(45deg);
    background: var(--you-ring);
  }
  i {
    display: block;
    font-style: normal;
  }
</style>
