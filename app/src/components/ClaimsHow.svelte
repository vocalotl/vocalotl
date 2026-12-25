<script lang="ts">
  // "How we decide": the rule and the registered rates, in one disclosure (owner round 2: the rates only here).
  import Collapsible from '../design/Collapsible.svelte';
  import BarList from '../design/BarList.svelte';
  import CircleHelp from '@lucide/svelte/icons/circle-help';
  import { MEASURES } from '../lib/measures';
  import evidence from '../../../data/app/evidence.json';

  let { open = $bindable(false) }: { open?: boolean } = $props();
  const st = MEASURES.f0_med.noise.value.toFixed(1);
  const res = MEASURES.ln_s.noise.value.toFixed(1);
  // how often a real change of this size shows as clear in our tests
  const RATES = [
    ...evidence.changes.pitch_shown.map((r) => ({
      label: `Pitch ${r.st} st`,
      pct: Number(r.pct),
    })),
    ...evidence.changes.resonance_shown.map((r) => ({
      label: `Resonance ${r.pct_change}%`,
      pct: Number(r.pct),
    })),
  ];
</script>

<div data-testid="claims-how">
  <Collapsible title="How we decide" icon={CircleHelp} bind:open>
    <p class="tnum">
      <b>Clear</b> = more than measurement error: pitch <b>{st} st</b>,
      resonance <b>{res}%</b>
    </p>
    <p class="cap sm muted">A real change shows as clear</p>
    <div class="rates">
      <BarList
        inline
        max={100}
        rows={RATES.map((r) => ({
          label: r.label,
          text: `${r.pct}%`,
          value: r.pct,
        }))}
      />
    </div>
    <p class="cap sm muted">
      Same microphone only. False alarms: under 1 in
      {evidence.changes.false_alarm_under_one_in}.
    </p>
  </Collapsible>
</div>

<style>
  p {
    margin: 0;
  }
  .cap {
    margin-top: var(--sp-2);
  }
  .rates {
    margin-top: var(--sp-2);
  }
</style>
