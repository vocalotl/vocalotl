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

  let { verdict, size = 40 }: { verdict: Verdict | 'nocomp'; size?: number } =
    $props();
  const ICON = {
    up: MoveUpRight,
    down: MoveDownRight,
    nocomp: Mic,
    excluded: EqualNot,
  } as Partial<Record<Verdict | 'nocomp', typeof Equal>>;
</script>

<VerdictMark
  icon={ICON[verdict] ?? Equal}
  {size}
  clear={verdict === 'up' || verdict === 'down'}
  dashed={verdict === 'nocomp' || verdict === 'excluded'}
/>
