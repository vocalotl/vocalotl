<script lang="ts">
  // Likely range of one cue (the middle 90 % of the model's reference voices) with this recording marked.
  import LikelyRange from '../design/LikelyRange.svelte';
  import { posOf } from '../lib/perception';
  let {
    range,
    rangeText,
    value = NaN,
    text = '',
    name,
  }: {
    range: { lo: number; hi: number; min: number; max: number };
    rangeText: [string, string];
    value?: number;
    text?: string;
    name: string;
  } = $props();
  const pct = (v: number) => ((v - range.min) / (range.max - range.min)) * 100;
</script>

<LikelyRange
  lo={pct(range.lo)}
  hi={pct(range.hi)}
  you={Number.isFinite(value) ? posOf(range, value) : undefined}
  ends={rangeText}
  summary="{name}: likely range {rangeText[0]} to {rangeText[1]}.{Number.isFinite(
    value,
  )
    ? ` This recording: ${text}.`
    : ''}"
/>
