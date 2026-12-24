<script lang="ts">
  import { onMount } from 'svelte';
  import { mapSessionOf, mapVoiceOf } from '../lib/router.svelte';
  import { listSessions } from '../lib/storage';
  import type { Reference } from '../lib/reference';
  import type { MapPast, MapUser } from '../lib/mapgeom';
  import VoiceMap from './VoiceMap.svelte';
  import type { AnalysisResult } from '../lib/analysis';
  import { loadM3Model } from '../lib/m3';
  import { perceptionView, type YourHeard } from '../lib/perception';
  import { perception } from '../lib/perceptionStore.svelte';
  import { goalState } from '../lib/goalStore.svelte';
  import { startAndLatest } from '../lib/goal';
  import { resonanceOf } from '../lib/quality';
  import { yourValues } from '../lib/voicePanel';

  let { reference }: { reference: Reference | null } = $props();
  // The map shows you from your latest saved session, and the earlier ones as a faded trail.
  let user = $state<MapUser | undefined>();
  let past = $state<MapPast[]>([]);
  // where you started: the goal's start session
  let start = $state<{ f0: number; scale: number } | null>(null);
  // The plot's scales come from the reference voices, you and your trail, so the map is drawn only once all three are
  // read. Before that its domain would be computed from nothing (NaN); a plain loading state stands in.
  let sessionsRead = $state(false);
  const focusVoice = mapVoiceOf(location.hash);
  // Your own result next to the voices', only while the estimate is shown everywhere
  let result = $state.raw<AnalysisResult | undefined>();
  let you = $state.raw<YourHeard | undefined>();
  $effect(() => {
    const r = result;
    you = undefined;
    if (perception.setting !== 'on' || !r) return;
    let stale = false;
    loadM3Model().then(
      (m) => {
        const v = perceptionView(m, r);
        if (stale) return;
        if (v.kind === 'estimate') you = v.heard;
        else if (v.kind === 'less') you = null;
        else if (v.kind === 'band' || v.kind === 'noise' || v.kind === 'vowels')
          you = v.kind;
      },
      () => {}, // no model file: your result is left out
    );
    return () => (stale = true);
  });
  onMount(async () => {
    let all: Awaited<ReturnType<typeof listSessions>> = [];
    try {
      all = await listSessions(); // newest first
    } catch {
      all = []; // storage unavailable: the map still shows the reference voices
    }
    // `#/map?session=<id>` focuses the map on that session; otherwise on the latest one
    const wanted = mapSessionOf(location.hash);
    const at = Math.max(
      0,
      all.findIndex((s) => s.id === wanted),
    );
    const latest = all[at];
    if (latest) {
      const c = latest.result.cues;
      const r = resonanceOf(latest.result);
      result = latest.result;
      user = {
        id: latest.id,
        date: latest.createdAt,
        f0: c.f0MedianHz,
        scale: r.scale,
        f0Ci: c.f0MedianCi,
        ci: r.ci ?? [NaN, NaN],
        why: r.why,
      };
      past = all
        .slice(at + 1, at + 31)
        .reverse() // oldest first
        .map((s) => ({
          id: s.id,
          f0: s.result.cues.f0MedianHz,
          scale: resonanceOf(s.result).scale,
          date: s.createdAt,
        }));
    }
    if (goalState.goal) {
      const b = startAndLatest(goalState.goal, all).base;
      const f0 = b?.result.cues.f0MedianHz ?? NaN;
      const scale = b ? resonanceOf(b.result).scale : NaN;
      if (Number.isFinite(f0) && Number.isFinite(scale)) start = { f0, scale };
    }
    sessionsRead = true;
  });
</script>

{#if reference && sessionsRead}
  <VoiceMap
    {reference}
    {user}
    {past}
    measured={result && yourValues(result)}
    {focusVoice}
    {start}
    {you}
  />
{:else}
  <div class="loading" data-testid="map-loading">
    <h1>Map</h1>
    <p class="muted" role="status">Loading the voices…</p>
  </div>
{/if}

<style>
  .loading h1 {
    margin: 0 0 var(--sp-3);
    font-size: var(--fs-2xl);
  }
</style>
