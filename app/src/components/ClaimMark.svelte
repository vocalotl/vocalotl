<script lang="ts">
  // The icon of one claim (docs/design/mockups progress.html?v=): an arrow for a clear change, "=" for no clear change,
  // a dashed microphone for "not compared" (another microphone), a crossed "=" when a recording problem leaves the measure out. The meaning is in the shape, never in the colour alone.
  import MoveUpRight from '@lucide/svelte/icons/move-up-right';
  import MoveDownRight from '@lucide/svelte/icons/move-down-right';
  import Equal from '@lucide/svelte/icons/equal';
  import Mic from '@lucide/svelte/icons/mic';
  import EqualNot from '@lucide/svelte/icons/equal-not';
  import VerdictMark from '../design/VerdictMark.svelte';
  import type { Verdict } from '../lib/claims';

  /** 28 px in a line of words, 40 px in a card, 44 px heading a page. */
  const PX = { sm: 28, md: 40, lg: 44 };
  let {
    verdict,
    size = 'md',
  }: { verdict: Verdict | 'nocomp'; size?: keyof typeof PX } = $props();
  const ICON = {
    up: MoveUpRight,
    down: MoveDownRight,
    nocomp: Mic,
    excluded: EqualNot,
  } as Partial<Record<Verdict | 'nocomp', typeof Equal>>;
</script>

<VerdictMark
  icon={ICON[verdict] ?? Equal}
  size={PX[size]}
  clear={verdict === 'up' || verdict === 'down'}
  dashed={verdict === 'nocomp' || verdict === 'excluded'}
/>
