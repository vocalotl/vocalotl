<script lang="ts">
  // Live (design: docs/design/mockups/live.html, live-target.html; docs/design/live.md). The microphone is read as it comes:
  // nothing is recorded or saved, the page makes no request, and the last 60 s of audio stay in memory for the replay
  // until the screen is left. Pitch and breathiness are on; the others sit behind flags (lib/livemeasures.ts), resonance with its dots built.
  import { onDestroy, onMount, tick as flushed, untrack } from 'svelte';
  import {
    LIVE_STOPPED,
    MIC_LOST,
    NO_MIC_ACCESS,
  } from '../lib/errors';
  import AudioLines from '@lucide/svelte/icons/audio-lines';
  import Headphones from '@lucide/svelte/icons/headphones';
  import TrendingUp from '@lucide/svelte/icons/trending-up';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import Compass from '@lucide/svelte/icons/compass';
  import Pencil from '@lucide/svelte/icons/pencil';
  import History from '@lucide/svelte/icons/history';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import Check from '@lucide/svelte/icons/check';
  import LiveShell from './LiveShell.svelte';
  import LiveTrace from './LiveTrace.svelte';
  import LiveLane from './LiveLane.svelte';
  import LiveTargetSheet from './LiveTargetSheet.svelte';
  import ClipButton from './ClipButton.svelte';
  import ErrorMessage from './ErrorMessage.svelte';
  import LiveDock from './LiveDock.svelte';
  import { LiveMic, startError } from '../lib/livemic.svelte';
  import LiveSwatch from './LiveSwatch.svelte';
  import { LiveSession, warmUp } from '../lib/liveclient';
  import { HOP_S, reading, type Frame } from '../lib/livepitch';
  import { startAndLatest } from '../lib/goal';
  import { resonanceOf } from '../lib/quality';
  import { goalState } from '../lib/goalStore.svelte';
  import { listSessions, type AudioRecord } from '../lib/storage';
  import { LocalPlayer } from '../lib/localplayer.svelte';
  import { peaks } from '../lib/pcm';
  import { reducedMotion } from '../lib/motion';
  import type { Reference } from '../lib/reference';
  import { pickVoice, tone } from '../lib/liveexamples';
  import { Announcer, Settle } from '../lib/liveannounce';
  import { gapOf, GAP_TEXT, heard, type LiveReading } from '../lib/livestate';
  import { availableMeasures, type MeasureId } from '../lib/livemeasures';
  import { ReplayBuffer } from '../lib/livereplay';
  import { breathState, lanePos, usualBreath, verdict, type OwnState, type Verdict } from '../lib/liveown';
  import type { BreathReading } from '../lib/dsp';
  import { dotTarget, needsWords, type Dot } from '../lib/livedots';
  import { liveTarget } from '../lib/livetargetStore.svelte';
  import {
    choiceName,
    defaultChoice,
    inRangeShare,
    isMet,
    pitchStatus,
    axisFor,
    resolvePitch,
    PILL_TEXT,
    STATUS_TEXT,
    toneHz,
    type PitchStatus,
    type TargetChoice,
  } from '../lib/livetarget';

  let { reference = null }: { reference?: Reference | null } = $props();

  const pm = new LiveMic();
  let session = null as LiveSession | null;
  let buffer: ReplayBuffer | null = null;
  let listening = $state(false);
  let starting = $state(false);
  let done = $state(false);
  let tick = $state(0);
  let t0 = 0;
  let heardS = $state(0);
  let timer: ReturnType<typeof setInterval> | undefined;
  let held = $state.raw<Frame[]>([]);
  let startHz = $state<number | null>(null);
  let own = $state<[number, number] | null>(null);
  let usual = $state<number | null>(null);
  let heldBreath = $state<BreathReading | null>(null);
  let heldDots = $state.raw<Dot[]>([]);
  let startScale = $state<number | null>(null);
  // A status and what stands beside it are one value, settled as one: the number, the pill's word, arrow and colour,
  // the breathiness marker and what a screen reader hears all come from it.
  type PitchNow = { status: PitchStatus | null; met: boolean; hz: number | null };
  type BreathNow = { state: OwnState; verdict: Verdict | null; pos: number | null };
  const NO_PITCH: PitchNow = { status: null, met: false, hz: null };
  const NO_BREATH: BreathNow = { state: 'none', verdict: null, pos: null };
  let breathShown = $state.raw(NO_BREATH);
  let sessionsLoaded = $state(false);
  let axisHeld = $state<[number, number] | null>(null);
  let sheet = $state(false);
  let draft = $state<TargetChoice>({ kind: 'none' });
  let open = $state<'hear' | 'guide' | null>(null);
  let guide = $state<'glide' | 'hold' | null>(null);
  let announced = $state('');
  let shown = $state.raw(NO_PITCH);

  const mem = new Map<string, AudioRecord>();
  const local = new LocalPlayer(async (k) => mem.get(k) ?? null);
  let takePeaks = $state<number[]>([]);

  const goal = $derived(goalState.goal);
  const choice = $derived(liveTarget.choice ?? defaultChoice(goal, startHz));
  const target = $derived(resolvePitch(choice, goal, startHz));
  const measures = $derived(availableMeasures().filter((m): m is Exclude<MeasureId, 'pitch'> => m !== 'pitch'));

  onMount(() => {
    void listSessions()
      .then(
        (all) => {
          const f = startAndLatest(goal, all).base?.result?.cues.f0MedianHz;
          if (f && Number.isFinite(f)) startHz = f;
          const b = startAndLatest(goal, all).base?.result;
          startScale = (b?.cues && resonanceOf(b).scale) || null;
          const medians = all.map((a) => a.result?.cues.f0MedianHz).filter((v): v is number => !!v && Number.isFinite(v));
          if (medians.length) own = [Math.min(...medians), Math.max(...medians)];
          usual = usualBreath(all);
        },
        () => {},
      )
      .finally(() => (sessionsLoaded = true));
    // after the person's own data: a browser may refuse a worker outright (Start then says so)
    try {
      warmUp();
    } catch (e) {
      console.warn('Live workers not started', e);
    }
  });
  onDestroy(() => {
    stop();
    local.stop();
    for (const k of [...mem.keys()]) local.forget(k);
    mem.clear();
  });

  const slow = reducedMotion();
  let lastTick = 0;
  let lastHz = $state<number | null>(null);
  function changed() {
    const now = performance.now();
    if (slow && now - lastTick < 250) return;
    lastTick = now;
    tick++;
  }

  async function start() {
    if (starting || listening) return;
    starting = true;
    release();
    const mic = await pm.open();
    // abandoned: `stop` has tidied up
    if (mic === undefined) return;
    if (!mic) {
      starting = false;
      return;
    }
    let s: LiveSession | null = null;
    try {
      buffer = new ReplayBuffer(mic.rate);
      s = new LiveSession(mic, changed, 60, (b) => buffer?.push(b));
      session = s;
      mic.onEnded(() => {
        if (session !== s) return;
        stop();
        pm.error = MIC_LOST;
      });
      await s.start();
    } catch (e) {
      if (session !== s) return;
      stop();
      pm.error = startError(e);
      return;
    }
    // stopped while waiting (the microphone went away, or the screen was left): `stop` has ended it, or another has started
    if (session !== s) return;
    s.onFail(() => {
      stop();
      pm.error = LIVE_STOPPED;
    });
    axisHeld = axisFor(target, startHz, own);
    t0 = performance.now();
    heardS = 0;
    announcer.reset();
    settle.reset(NO_PITCH);
    shown = NO_PITCH;
    // a new session has no reading yet (without a baseline, breathNow says so at once)
    breathShown = NO_BREATH;
    breathSettle.reset(breathShown);
    listening = true;
    done = false;
    starting = false;
    timer = setInterval(() => {
      heardS = (performance.now() - t0) / 1000;
      changed();
    }, slow ? 250 : 200);
  }
  function stop() {
    clearInterval(timer);
    announced = '';
    if (session) {
      held = session.frames.slice();
      heldBreath = session.breath;
      heldDots = session.vowels?.dots.slice() ?? [];
      session.stop();
      const pcm = buffer?.take() ?? new Int16Array(0);
      if (pcm.length) {
        mem.set('take', { id: 'take', rate: 16000, pcm });
        takePeaks = peaks(pcm, 90);
        done = true;
      }
    }
    session = null;
    buffer = null;
    axisHeld = null;
    pm.close();
    listening = false;
    starting = false;
  }
  function hidden() {
    if (document.hidden && (listening || starting)) stop();
  }
  function release() {
    local.forget('take');
    mem.delete('take');
    takePeaks = [];
    lastHz = null;
    held = [];
    heldBreath = null;
    heldDots = [];
    done = false;
  }
  // A failure is brought into view, and the focus goes to the dock's button: the one that says what now. Without access
  // to the microphone that button is off, and the focus goes to the message.
  let message: ErrorMessage | undefined = $state();
  let dockBar: LiveDock | undefined = $state();
  const focusAction = () => void flushed().then(() => dockBar?.focusAction());
  $effect(() => {
    if (!pm.error || starting) return;
    untrack(() => {
      void flushed().then(() => message?.reveal());
      if (pm.error === NO_MIC_ACCESS && !sheet)
        void flushed().then(() => message?.focus());
      else focusAction();
    });
  });
  const retry = $derived(pm.error === LIVE_STOPPED || pm.error === MIC_LOST);
  const word = $derived(
    pm.error
      ? retry
        ? 'Stopped'
        : 'Not started'
      : listening
        ? 'Listening'
        : starting
          ? 'Starting'
          : done
            ? 'Done'
            : 'Ready',
  );
  // the target sheet keeps Listening and Stop while the microphone is opening or on
  const running = $derived(listening || starting);
  let stopped = $state(false);
  function stopInSheet() {
    stop();
    stopped = true;
    focusAction();
  }
  function again() {
    local.stop();
    void start();
  }
  function leave() {
    if (sheet) sheet = false;
    else location.hash = '#/';
  }
  async function pick(id: string) {
    pm.id = id;
    if (listening) {
      stop();
      await start();
    }
  }

  const frames = $derived.by(() => {
    void tick;
    // a Live that broke off shows no reading: an empty trace and a dash
    if (retry) return [];
    return session ? session.frames.slice(-1100) : held.slice(-1100);
  });
  const r = $derived<LiveReading>(reading(frames));
  const newest = $derived(frames.length ? frames[frames.length - 1].i : 0);
  const from = $derived(newest - Math.round(10 / HOP_S) + 1);
  const axis = $derived(axisHeld ?? axisFor(target, startHz, own));
  const sheetAxis = $derived(axisFor({ kind: 'none' }, startHz, own));
  const chipReady = $derived(sessionsLoaded || liveTarget.choice !== null);
  const gap = $derived(gapOf(r, listening, heard(frames.length, heardS)));
  const pitchOf = (hz: number | null): PitchNow => ({ status: pitchStatus(target, hz), met: hz !== null && isMet(target, hz), hz });
  const pitch = $derived(listening ? shown : pitchOf(done && !retry ? lastHz : null));
  $effect(() => {
    if (listening && shown.hz !== null) lastHz = shown.hz;
  });
  const settle = new Settle(NO_PITCH, 300, (a, b) => a.status === b.status && a.met === b.met);
  const announcer = new Announcer();
  const breathSettle = new Settle(
    NO_BREATH,
    1000,
    (a, b) => a.state === b.state && a.verdict === b.verdict,
    (a, b) => a.state === b.state,
  );
  const breath = $derived.by(() => {
    void tick;
    return session ? session.breath : retry ? null : heldBreath;
  });
  const breathRaw = $derived.by((): BreathNow => {
    const state = breathState(breath, usual);
    const value = state === 'reading' ? (breath?.value ?? null) : null;
    if (value === null || usual === null) return { ...NO_BREATH, state };
    return { state, verdict: verdict(value, usual), pos: lanePos(value, usual) };
  });
  const dots = $derived.by(() => {
    void tick;
    return session?.vowels ? session.vowels.dots.slice() : retry ? [] : heldDots;
  });
  const wordsNeeded = $derived.by(() => {
    void tick;
    return listening && !gap && !!session?.vowels && needsWords(frames, session.vowels.dots, session.vowels.heardS);
  });
  // where the silence began, on the trace's 10 s
  const dotGap = $derived(gap ? ((frames.filter((f) => f.f > 0 && f.st !== 'gap').at(-1)?.i ?? from) - from) * HOP_S : null);
  $effect(() => {
    void tick;
    if (listening && sessionsLoaded) breathShown = breathSettle.update(untrack(() => breathRaw), performance.now());
  });
  // Until the sessions are read there is no telling whether there is a baseline, so the row is neutral. Without one it asks for
  // recordings at once, also while listening, so it never shows a blank "Usual" band while the state settles.
  const breathNow = $derived<BreathNow>(
    !sessionsLoaded ? NO_BREATH : usual === null ? { ...NO_BREATH, state: 'needbase' } : listening ? breathShown : breathRaw,
  );
  // a new target judges the present reading at once, and takes back what was said under the old one
  $effect.pre(() => {
    void target;
    untrack(() => {
      if (!listening) return;
      shown = gap ? NO_PITCH : pitchOf(r.hz);
      settle.reset(shown);
      announcer.reset();
      announced = '';
    });
  });
  $effect(() => {
    void tick;
    if (!listening) return;
    const now = performance.now();
    let next = NO_PITCH;
    if (gap) settle.reset(NO_PITCH);
    else next = settle.update(pitchOf(r.hz), now);
    shown = next;
    const text = gap ? GAP_TEXT[gap] : wordsNeeded ? 'Resonance needs words' : next.status ? STATUS_TEXT[next.status] : '';
    // what was said before is taken back once it no longer holds
    if (untrack(() => announced) !== text) announced = '';
    const said = announcer.update(text, now);
    if (said !== null) announced = said;
  });
  const pill = $derived.by(() => {
    const s = pitch.status;
    if (!s || gap) return null;
    return { s, Ic: s === 'in' ? CircleCheck : s === 'above' || s === 'abovestart' ? ArrowUp : ArrowDown, cls: pitch.met ? 'in' : 'out' };
  });
  const label = $derived(
    `Pitch, last 10 seconds, smoothed. ${gap ? (gap === 'noise' ? 'Noise now, no reading.' : 'No voice now.') : listening && pitch.hz !== null ? `Now ${Math.round(pitch.hz)} hertz.${pitch.status ? ` ${STATUS_TEXT[pitch.status]}.` : ''}` : 'No reading now.'}`,
  );

  const hz = $derived(toneHz(target));
  $effect(() => {
    const f = hz;
    untrack(() => local.forget('tone'));
    mem.set('tone', { id: 'tone', rate: 16000, pcm: tone(f) });
  });
  const voice = $derived(reference ? pickVoice(reference, hz, 'typical') : null);

  const toggle = (k: 'hear' | 'guide') => (open = open === k ? null : k);
  function outside(e: MouseEvent) {
    if (open && !(e.target as HTMLElement).closest('[data-pop]')) open = null;
  }
  function openSheet() {
    draft = choice;
    stopped = false;
    sheet = true;
  }
  function use() {
    liveTarget.choice = draft;
    sheet = false;
  }
  const swatch = $derived(choice.kind === 'goal' ? 'goal' : choice.kind === 'preset' ? choice.id : null);
  const share = $derived(
    done
      ? inRangeShare(
          target,
          held.filter((f) => f.st === 'ok').map((f) => f.f),
        )
      : null,
  );
  const pct = $derived(share === null ? null : Math.round(share * 100));
</script>

<svelte:window onclick={outside} onkeydown={(e) => e.key === 'Escape' && (open = null)} />
<svelte:document onvisibilitychange={hidden} />

<LiveShell
  title={sheet ? 'Target' : 'Live'}
  onclose={leave}
  mic={pm.label}
  mics={pm.mics}
  micId={pm.id}
  micLocked={listening || (sheet && starting)}
  onmic={(id) => void pick(id)}
  onmics={() => void pm.refresh()}
  tallDock={sheet && running}
>
  {#if pm.error}
    <ErrorMessage bind:this={message} message={pm.error} />
  {/if}
  {#if sheet}
    <LiveTargetSheet choice={draft} {goal} {startHz} axis={sheetAxis} ontarget={(c) => (draft = c)} />
  {:else}
    <div class="lvgrid">
      <div class="lvctl" data-pop>
        <button type="button" class="tchip" data-testid="target-chip" aria-label={chipReady ? `Target: ${choiceName(choice, goal)}. Change` : 'Target. Change'} onclick={openSheet}>
          {#if !chipReady}<span class="skel" aria-hidden="true"></span>{:else if swatch}<LiveSwatch kind={swatch} />{:else if choice.kind === 'custom'}<Pencil size={16} aria-hidden="true" />{:else}<Compass size={16} aria-hidden="true" />{/if}
          <span class="t">{chipReady ? choiceName(choice, goal) : ""}</span><ChevronDown size={16} aria-hidden="true" />
        </button>
        <button type="button" class="ibtn" data-testid="hear-btn" aria-label="Hear it: a tone or an example voice" aria-expanded={open === 'hear'} onclick={() => toggle('hear')}>
          <Headphones size={20} aria-hidden="true" /><span class="lbl">Hear it</span>
        </button>
        {#if open === 'hear'}
          <div class="pop" role="group" aria-label="Examples" data-testid="hear-pop">
            <div class="ex"><ClipButton clip="tone" what="a tone at {hz} hertz" source={local} /><div class="et"><b>Tone</b><span class="sm muted">{hz} Hz</span></div></div>
            {#if voice}<div class="ex"><ClipButton clip={voice.clip} what="an example voice" /><div class="et"><b>Voice</b></div></div>{/if}
          </div>
        {/if}
        <button type="button" class="ibtn" data-testid="guide-btn" aria-label="Guide on the trace: {guide === 'glide' ? 'glide up' : guide === 'hold' ? 'hold' : 'off'}" aria-pressed={!!guide} aria-expanded={open === 'guide'} onclick={() => toggle('guide')}>
          <TrendingUp size={20} aria-hidden="true" /><span class="lbl">Guide</span>
        </button>
        {#if open === 'guide'}
          <div class="pop" role="group" aria-label="Guide on the trace">
            {#each [['glide', 'Glide up'], ['hold', 'Hold']] as [g, name] (g)}
              <button type="button" class="ex gbtn" aria-pressed={guide === g} data-testid="guide-{g}" onclick={() => (guide = guide === g ? null : (g as 'glide' | 'hold'))}>
                <b>{name}</b>{#if guide === g}<Check size={18} aria-hidden="true" />{/if}
              </button>
            {/each}
          </div>
        {/if}
      </div>
      <div class="lvmeter">
        <section class="card" aria-label="Live meter" data-testid="pitch-now">
          <div class="phead">
            <span class="ico"><AudioLines size={20} aria-hidden="true" /></span><b>Pitch</b>
            <span class="slot" data-testid="live-pill-slot">
              {#if pill}
                <span class="pillx {pill.cls}" data-testid="live-pill"><pill.Ic size={16} aria-hidden="true" />{PILL_TEXT[pill.s]}</span>
              {:else}
                <span class="pillx ph" aria-hidden="true"></span>
              {/if}
            </span>
            <span class="sr-only" role="status" data-testid="live-announce">{announced}</span>
          </div>
          <div class="num1"><span class="big" class:dim={pitch.hz === null} data-testid="pitch-hz">{pitch.hz === null ? '—' : Math.round(pitch.hz)}</span><span class="unit">Hz</span></div>
          <LiveTrace {frames} {from} {target} {axis} {guide} {gap} current={listening} crowded={measures.includes('resonance')} {label} prompt={!pm.error} />
          {#each measures as m (m)}
            {#if m === 'breathiness'}
              <LiveLane id={m} {...breathNow} />
            {:else if m === 'resonance'}
              <LiveLane
                id={m}
                needsWords={wordsNeeded}
                dots={{ dots, from, target: dotTarget(choice, goal, startScale), gapFrom: dotGap === null ? null : Math.max(0, dotGap), ready: !listening && !done }}
              />
            {:else}
              <LiveLane id={m} />
            {/if}
          {/each}
        </section>
        {#if done}
          <section class="card rep" aria-labelledby="rp" data-testid="replay">
            <div class="phead"><span class="ico"><History size={20} aria-hidden="true" /></span><b id="rp">Replay</b><span class="tag">Last 60 s</span></div>
            <div class="row3">
              <ClipButton clip="take" what="your take" source={local} />
              <svg class="wave" viewBox="0 0 {takePeaks.length * 6} 48" preserveAspectRatio="none" role="img" aria-label="Waveform of your take">
                {#each takePeaks as p, i (i)}<rect x={i * 6} y={24 - Math.max(1, p * 22)} width="4" height={Math.max(2, p * 44)} rx="2" fill="var(--accent-data)" opacity=".6" />{/each}
              </svg>
            </div>
            {#if pct !== null}
              <div class="row3" data-testid="inrange">
                <span class="sm">In range</span>
                <div class="bar" role="img" aria-label="In range {pct} percent of the time you were speaking"><i style="width:{pct}%"></i></div>
                <b class="num">{pct}%</b>
              </div>
            {/if}
            {#if voice}
              <div class="exs">
                <div class="ex"><ClipButton clip="take" what="you" source={local} /><b>You</b></div>
                <div class="ex"><ClipButton clip={voice.clip} what="the example" /><b>Example</b></div>
              </div>
            {/if}
          </section>
        {/if}
      </div>
    </div>
  {/if}
  {#snippet dock()}
    <LiveDock
      bind:this={dockBar}
      {sheet}
      {listening}
      {starting}
      {done}
      {word}
      {retry}
      {stopped}
      error={pm.error}
      onuse={use}
      onstop={stop}
      onstopinsheet={stopInSheet}
      onstart={() => void start()}
      onagain={again}
    />
  {/snippet}
</LiveShell>

<style>
  .lvgrid {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
  .lvctl {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    align-items: center;
  }
  .tchip {
    flex: 1;
    /* large text: the two buttons go under the target's name instead of cutting it */
    min-width: min(9rem, 100%);
    display: inline-flex;
    align-items: center;
    justify-content: flex-start;
    min-height: 44px;
    padding: 0 var(--sp-4);
    gap: var(--sp-2);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-full);
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: var(--fs-md);
    font-weight: var(--fw-semibold);
    cursor: pointer;
  }
  .skel {
    width: 28px;
    height: 12px;
    border-radius: var(--r-full);
    background: var(--surface-3);
  }
  .tchip .t {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-align: left;
  }
  .ibtn {
    width: 44px;
    height: 44px;
    flex: none;
    display: grid;
    place-items: center;
    border-radius: var(--r-full);
    border: 1px solid var(--border-strong);
    background: var(--surface);
    color: var(--text);
    cursor: pointer;
    padding: 0;
  }
  .tchip:hover,
  .ibtn:hover {
    background: var(--surface-2);
  }
  .ibtn[aria-pressed='true'] {
    background: var(--accent-soft);
    border: 2px solid var(--accent);
  }
  .ibtn .lbl {
    display: none;
  }
  .tchip:focus-visible,
  .ibtn:focus-visible,
  .gbtn:focus-visible {
    outline: 2px solid var(--focus-ring);
    outline-offset: 2px;
  }
  .pop {
    position: absolute;
    left: 0;
    right: 0;
    top: 52px;
    z-index: 5;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    box-shadow: var(--elev-3);
    padding: var(--sp-3);
    display: grid;
    gap: var(--sp-2);
  }
  .ex {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-height: 56px;
    padding: 0 var(--sp-3);
    border-radius: var(--r-md);
    background: var(--surface-2);
  }
  .et {
    display: flex;
    flex-direction: column;
  }
  .gbtn {
    justify-content: space-between;
    border: 0;
    font: inherit;
    color: var(--text);
    cursor: pointer;
  }
  .gbtn:hover {
    background: var(--surface-3);
  }
  .gbtn[aria-pressed='true'] {
    background: var(--accent-soft);
    box-shadow: inset 0 0 0 2px var(--accent);
  }
  .lvmeter {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
  .card:hover {
    transform: none;
    box-shadow: var(--elev-1);
  }
  .phead {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    min-height: 32px;
  }
  .ico {
    display: grid;
    color: var(--text-muted);
  }
  .slot {
    margin-left: auto;
    display: flex;
  }
  .pillx {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--sp-icon);
    height: 32px;
    min-width: 116px;
    padding: 0 var(--sp-3);
    border-radius: var(--r-full);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    white-space: nowrap;
  }
  .pillx.in {
    background: var(--ok-soft);
    color: var(--ok);
  }
  .pillx.out {
    background: var(--warn-soft);
    color: var(--warn);
  }
  .pillx.ph {
    background: transparent;
  }
  .num1 {
    display: flex;
    align-items: baseline;
    gap: var(--sp-2);
    min-height: 48px;
  }
  /* the digits' box grows with the text; this keeps it off the trace below */
  .num1 {
    padding-bottom: calc(0.75rem - 12px);
  }
  .big {
    font-family: var(--font-display);
    font-size: var(--fs-4xl);
    font-weight: var(--fw-semibold);
    line-height: var(--lh-none);
    letter-spacing: var(--tracking-metric);
    font-variant-numeric: tabular-nums;
  }
  .big.dim {
    color: var(--text-muted);
  }
  .unit {
    font-size: var(--fs-lg);
    font-weight: var(--fw-medium);
    color: var(--text-muted);
  }
  .rep {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
  .tag {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    height: 24px;
    padding: 0 var(--sp-2);
    border-radius: var(--r-full);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    background: var(--surface-2);
    color: var(--text-muted);
  }
  .row3 {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
  }
  .wave {
    flex: 1;
    min-width: 0;
    height: 48px;
  }
  .bar {
    flex: 1;
    height: 12px;
    border-radius: 6px;
    background: var(--surface-3);
    overflow: hidden;
  }
  .bar > i {
    display: block;
    height: 100%;
    background: var(--ok);
  }
  .exs {
    display: grid;
    gap: var(--sp-2);
  }
  .sm {
    font-size: var(--fs-sm);
  }
  @media (min-width: 640px) {
    .exs {
      grid-template-columns: 1fr 1fr;
    }
  }
  @media (min-width: 1024px) {
    .lvgrid {
      display: grid;
      grid-template-columns: 280px minmax(0, 1fr);
      gap: var(--sp-6);
      align-items: start;
    }
    .lvctl {
      flex-direction: column;
      align-items: stretch;
    }
    .tchip {
      flex: none;
    }
    .ibtn {
      width: 100%;
      border-radius: var(--r-full);
      display: flex;
      align-items: center;
      gap: var(--sp-2);
      justify-content: flex-start;
      padding: 0 var(--sp-4);
      font: inherit;
      font-weight: var(--fw-semibold);
    }
    .ibtn .lbl {
      display: inline;
    }
    .pop {
      position: static;
    }
  }
</style>
