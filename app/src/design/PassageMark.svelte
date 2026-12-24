<script lang="ts">
  // The mark of a text: its icon in a tinted square (docs/design/mockups/assets/passages.css). The tint is decoration; the
  // name always goes with the mark, or `label` names it for a screen reader when the name is not beside it. Beside words it
  // grows with them; `large` is the picture on a tile.
  import { PASSAGE_ICON } from '../lib/passageIcons';
  import { passageInfo, type PassageId } from '../lib/passages';

  let {
    id,
    size = 28,
    large = false,
    plain = false,
    label,
  }: {
    id: PassageId | undefined;
    size?: number;
    /** 36 px at every text size. */
    large?: boolean;
    /** A plain surface behind the icon: on a tile that already has the accent wash. */
    plain?: boolean;
    label?: string;
  } = $props();
  const info = $derived(passageInfo(id));
  const Icon = $derived(PASSAGE_ICON[info.id]);
  const side = $derived(large ? 36 : size);
  const length = (px: number) => (large ? `${px}px` : `${px / 16}rem`);
</script>

<span
  class="pmark pm-{info.id}"
  class:plain
  style:width={length(side)}
  style:height={length(side)}
  style:--icon={length(Math.round(side * 0.6))}
  role={label ? 'img' : undefined}
  aria-label={label}
  aria-hidden={label ? undefined : 'true'}
  data-passage={info.id}
  ><Icon size={Math.round(side * 0.6)}
/></span>

<style>
  .pmark {
    display: inline-grid;
    place-items: center;
    flex: none;
    border-radius: var(--r-sm);
  }
  .pmark :global(svg) {
    width: var(--icon);
    height: var(--icon);
  }
  .pm-rainbow {
    background: var(--accent-soft);
    color: var(--accent-link);
  }
  .pm-wind {
    background: var(--warn-soft);
    color: var(--warn);
  }
  .pm-bakery {
    background: var(--ok-soft);
    color: var(--ok);
  }
  .pm-storm {
    background: var(--surface-3);
    color: var(--text);
  }
  .plain {
    background: var(--surface);
  }
</style>
