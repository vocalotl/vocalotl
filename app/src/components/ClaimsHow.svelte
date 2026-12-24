<script lang="ts">
  // "How we decide": the rule and the registered rates, in one disclosure (owner round 2: the rates only here).
  import Collapsible from '../design/Collapsible.svelte';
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
    <p class="rule">
      <b>Clear</b> = more than measurement error: pitch <b>{st} st</b>,
      resonance <b>{res}%</b>
    </p>
    <p class="cap">A real change shows as clear</p>
    <ul class="rates">
      {#each RATES as r (r.label)}
        <li>
          <span>{r.label}</span>
          <span class="bar" aria-hidden="true"
            ><i style:width="{r.pct}%"></i
          ></span>
          <b>{r.pct}%</b>
        </li>
      {/each}
    </ul>
    <p class="cap">
      Same microphone only. False alarms: under 1 in
      {evidence.changes.false_alarm_under_one_in}.
    </p>
  </Collapsible>
</div>

<style>
  p {
    margin: 0;
  }
  .rule {
    font-variant-numeric: tabular-nums;
  }
  .cap {
    color: var(--text-muted);
    font-size: var(--fs-sm);
    margin-top: var(--sp-2);
  }
  .rates {
    list-style: none;
    margin: var(--sp-2) 0 0;
    padding: 0;
    display: grid;
    gap: var(--sp-2);
    max-width: 420px;
    font-size: var(--fs-sm);
    font-variant-numeric: tabular-nums;
  }
  .rates li {
    display: grid;
    grid-template-columns: minmax(0, 8.5em) minmax(0, 1fr) 3em;
    align-items: center;
    gap: var(--sp-3);
  }
  .rates b {
    text-align: right;
  }
  .bar {
    height: 8px;
    border-radius: var(--r-full);
    background: var(--surface-2);
    overflow: hidden;
  }
  .bar i {
    display: block;
    height: 100%;
    background: var(--accent-data);
    border-radius: var(--r-full);
  }
  /* large text on a narrow screen: each bar takes its own line, under its name and figure */
  .rates {
    container-type: inline-size;
  }
  @container (max-width: 14rem) {
    .rates li {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
    }
    .bar {
      order: 1;
      flex: 1 1 100%;
    }
  }
</style>
