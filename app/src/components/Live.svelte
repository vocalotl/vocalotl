<script lang="ts">
  // Live (design: docs/design/mockups/live.html, live-target.html; docs/design/live.md). The microphone is read as it comes:
  // nothing is recorded or saved, the page makes no request, and the last 60 s of audio stay in memory for the replay
  // until the screen is left. Pitch and breathiness are on; the others sit behind flags (lib/livemeasures.ts), resonance with its dots built.
  import { onDestroy, onMount, tick as flushed, untrack } from 'svelte';
  import { LIVE_STOPPED, MIC_LOST, NO_MIC_ACCESS } from '../lib/errors';
  import AudioLines from '@lucide/svelte/icons/audio-lines';
  import Headphones from '@lucide/svelte/icons/headphones';
  import TrendingUp from '@lucide/svelte/icons/trending-up';
  import Compass from '@lucide/svelte/icons/compass';
  import Pencil from '@lucide/svelte/icons/pencil';
  import History from '@lucide/svelte/icons/history';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import Badge from '../design/Badge.svelte';
  import Card from '../design/Card.svelte';
  import CardHead from '../design/CardHead.svelte';
  import Chip from '../design/Chip.svelte';
  import IconButton from '../design/IconButton.svelte';
  import LevelMeter from '../design/LevelMeter.svelte';
  import Mark from '../design/Mark.svelte';
  import Metric from '../design/Metric.svelte';
  import Peaks from '../design/Peaks.svelte';
  import Segmented from '../design/Segmented.svelte';
  import LiveShell from './LiveShell.svelte';
  import LiveTrace from './LiveTrace.svelte';
  import LiveLane from './LiveLane.svelte';
  import LiveTargetSheet from './LiveTargetSheet.svelte';
  import ClipButton from './ClipButton.svelte';
  import ErrorMessage from './ErrorMessage.svelte';
  import LiveDock from './LiveDock.svelte';
  import { LiveMic, startError } from '../lib/livemic.svelte';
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
  import {
    breathState,
    lanePos,
    usualBreath,
    verdict,
    type OwnState,
    type Verdict,
  } from '../lib/liveown';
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
  type PitchNow = {
    status: PitchStatus | null;
    met: boolean;
    hz: number | null;
  };
  type BreathNow = {
    state: OwnState;
    verdict: Verdict | null;
    pos: number | null;
  };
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
  const measures = $derived(
    availableMeasures().filter(
      (m): m is Exclude<MeasureId, 'pitch'> => m !== 'pitch',
    ),
  );

  onMount(() => {
    void listSessions()
      .then(
        (all) => {
          const f = startAndLatest(goal, all).base?.result?.cues.f0MedianHz;
          if (f && Number.isFinite(f)) startHz = f;
          const b = startAndLatest(goal, all).base?.result;
          startScale = (b?.cues && resonanceOf(b).scale) || null;
          const medians = all
            .map((a) => a.result?.cues.f0MedianHz)
            .filter((v): v is number => !!v && Number.isFinite(v));
          if (medians.length)
            own = [Math.min(...medians), Math.max(...medians)];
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
    timer = setInterval(
      () => {
        heardS = (performance.now() - t0) / 1000;
        changed();
      },
      slow ? 250 : 200,
    );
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
  const pitchOf = (hz: number | null): PitchNow => ({
    status: pitchStatus(target, hz),
    met: hz !== null && isMet(target, hz),
    hz,
  });
  const pitch = $derived(
    listening ? shown : pitchOf(done && !retry ? lastHz : null),
  );
  $effect(() => {
    if (listening && shown.hz !== null) lastHz = shown.hz;
  });
  const settle = new Settle(
    NO_PITCH,
    300,
    (a, b) => a.status === b.status && a.met === b.met,
  );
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
    return {
      state,
      verdict: verdict(value, usual),
      pos: lanePos(value, usual),
    };
  });
  const dots = $derived.by(() => {
    void tick;
    return session?.vowels
      ? session.vowels.dots.slice()
      : retry
        ? []
        : heldDots;
  });
  const wordsNeeded = $derived.by(() => {
    void tick;
    return (
      listening &&
      !gap &&
      !!session?.vowels &&
      needsWords(frames, session.vowels.dots, session.vowels.heardS)
    );
  });
  // where the silence began, on the trace's 10 s
  const dotGap = $derived(
    gap
      ? ((frames.filter((f) => f.f > 0 && f.st !== 'gap').at(-1)?.i ?? from) -
          from) *
          HOP_S
      : null,
  );
  $effect(() => {
    void tick;
    if (listening && sessionsLoaded)
      breathShown = breathSettle.update(
        untrack(() => breathRaw),
        performance.now(),
      );
  });
  // Until the sessions are read there is no telling whether there is a baseline, so the row is neutral. Without one it asks for
  // recordings at once, also while listening, so it never shows a blank "Usual" band while the state settles.
  const breathNow = $derived<BreathNow>(
    !sessionsLoaded
      ? NO_BREATH
      : usual === null
        ? { ...NO_BREATH, state: 'needbase' }
        : listening
          ? breathShown
          : breathRaw,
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
    const text = gap
      ? GAP_TEXT[gap]
      : wordsNeeded
        ? 'Resonance needs words'
        : next.status
          ? STATUS_TEXT[next.status]
          : '';
    // what was said before is taken back once it no longer holds
    if (untrack(() => announced) !== text) announced = '';
    const said = announcer.update(text, now);
    if (said !== null) announced = said;
  });
  const pill = $derived.by(() => {
    const s = pitch.status;
    if (!s || gap) return null;
    const Ic =
      s === 'in'
        ? CircleCheck
        : s === 'above' || s === 'abovestart'
          ? ArrowUp
          : ArrowDown;
    return { s, Ic, kind: pitch.met ? ('ok' as const) : ('warn' as const) };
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
  const voice = $derived(
    reference ? pickVoice(reference, hz, 'typical') : null,
  );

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
  const swatch = $derived(
    choice.kind === 'goal'
      ? 'goal'
      : choice.kind === 'preset'
        ? choice.id
        : null,
  );
  const GUIDES = [
    { id: 'glide', label: 'Glide up', testid: 'guide-glide' },
    { id: 'hold', label: 'Hold', testid: 'guide-hold' },
  ];
  const pickGuide = (g: string) =>
    (guide = guide === g ? null : (g as 'glide' | 'hold'));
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

<svelte:window
  onclick={outside}
  onkeydown={(e) => e.key === 'Escape' && (open = null)}
/>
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
    <LiveTargetSheet
      choice={draft}
      {goal}
      {startHz}
      axis={sheetAxis}
      ontarget={(c) => (draft = c)}
    />
  {:else}
    <div class="lvgrid">
      <div class="lvctl" data-pop>
        <div class="tslot">
          <Chip
            tone="pick"
            data-testid="target-chip"
            aria-label={
              chipReady
                ? `Target: ${choiceName(choice, goal)}. Change`
                : 'Target. Change'
            }
            onclick={openSheet}
          >
            {#snippet lead()}
              {#if !chipReady}
                <Mark kind="band" preset="none" />
              {:else if swatch}
                <Mark kind="band" preset={swatch} />
              {:else if choice.kind === 'custom'}
                <Pencil size={16} aria-hidden="true" />
              {:else}
                <Compass size={16} aria-hidden="true" />
              {/if}
            {/snippet}
            {chipReady ? choiceName(choice, goal) : ''}
          </Chip>
        </div>
        <!-- the two stay on one line, so that what they open hangs under both -->
        <div class="aids">
        <IconButton
          icon={Headphones}
          words="Hear it"
          label="Hear it: a tone or an example voice"
          data-testid="hear-btn"
          aria-expanded={open === 'hear'}
          onclick={() => toggle('hear')}
        />
        {#if open === 'hear'}
          <div class="pop">
            <Card
              float
              pad="list"
              role="group"
              aria-label="Examples"
              data-testid="hear-pop"
            >
              <div class="exl">
                <Card inset class="ex"
                  ><ClipButton
                    clip="tone"
                    what="a tone at {hz} hertz"
                    source={local}
                  />
                  <div class="et">
                    <b>Tone</b><span class="sm muted">{hz} Hz</span>
                  </div>
                </Card>
                {#if voice}
                  <Card inset class="ex"
                    ><ClipButton clip={voice.clip} what="an example voice" />
                    <div class="et"><b>Voice</b></div>
                  </Card>
                {/if}
              </div>
            </Card>
          </div>
        {/if}
        <IconButton
          icon={TrendingUp}
          words="Guide"
          label="Guide on the trace: {guide === 'glide' ? 'glide up' : guide === 'hold' ? 'hold' : 'off'}"
          data-testid="guide-btn"
          aria-pressed={!!guide}
          aria-expanded={open === 'guide'}
          onclick={() => toggle('guide')}
        />
        {#if open === 'guide'}
          <div class="pop">
            <Card float pad="list">
              <Segmented
                fill
                label="Guide on the trace"
                options={GUIDES}
                value={guide ?? ''}
                onpick={pickGuide}
              />
            </Card>
          </div>
        {/if}
        </div>
      </div>
      <div class="lvmeter">
        <Card as="section" aria-label="Live meter" data-testid="pitch-now">
          <div class="phead">
            <CardHead
              icon={AudioLines}
              title="Pitch"
              level={0}
              gap={0}
              tall={32}
              wrap={false}
            >
              <span class="slot" data-testid="live-pill-slot">
                {#if pill}
                  <Badge
                    large
                    kind={pill.kind}
                    icon={pill.Ic}
                    class="status"
                    data-testid="live-pill"
                    >{PILL_TEXT[pill.s]}</Badge
                  >
                {:else}
                  <span class="status" aria-hidden="true"></span>
                {/if}
              </span>
              <span class="sr-only" role="status" data-testid="live-announce"
                >{announced}</span
              >
            </CardHead>
          </div>
          <div class="num1">
            <Metric
              size="live"
              value={pitch.hz === null ? '—' : String(Math.round(pitch.hz))}
              quiet={pitch.hz === null}
              unit="Hz"
              testid="pitch-hz"
            />
          </div>
          <LiveTrace
            {frames}
            {from}
            {target}
            {axis}
            {guide}
            {gap}
            current={listening}
            crowded={measures.includes('resonance')}
            {label}
            prompt={!pm.error}
          />
          {#each measures as m (m)}
            {#if m === 'breathiness'}
              <LiveLane id={m} {...breathNow} />
            {:else if m === 'resonance'}
              <LiveLane
                id={m}
                needsWords={wordsNeeded}
                dots={{
                  dots,
                  from,
                  target: dotTarget(choice, goal, startScale),
                  gapFrom:
                    dotGap === null ? null : Math.max(0, dotGap),
                  ready: !listening && !done,
                }}
              />
            {:else}
              <LiveLane id={m} />
            {/if}
          {/each}
        </Card>
        {#if done}
          <Card as="section" aria-labelledby="rp" data-testid="replay">
            <div class="rep">
              <CardHead
                icon={History}
                title="Replay"
                id="rp"
                level={0}
                gap={0}
                tall={32}
              >
                <span class="slot"><Badge kind="muted">Last 60 s</Badge></span>
              </CardHead>
              <div class="row3">
                <ClipButton clip="take" what="your take" source={local} />
                <Peaks peaks={takePeaks} label="Waveform of your take" />
              </div>
              {#if pct !== null}
                <div class="row3" data-testid="inrange">
                  <span class="sm">In range</span>
                  <LevelMeter
                    share={pct}
                    label="In range {pct} percent of the time you were speaking"
                  />
                  <b class="num">{pct}%</b>
                </div>
              {/if}
              {#if voice}
                <div class="exs">
                  <Card inset class="ex"
                    ><ClipButton clip="take" what="you" source={local} /><b
                      >You</b
                    ></Card
                  >
                  <Card inset class="ex"
                    ><ClipButton clip={voice.clip} what="the example" /><b
                      >Example</b
                    ></Card
                  >
                </div>
              {/if}
            </div>
          </Card>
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
  .aids {
    display: flex;
    gap: var(--sp-2);
  }
  .tslot {
    display: flex;
    flex: 1;
    /* large text: the two buttons go under the target's name instead of cutting it */
    min-width: min(9rem, 100%);
  }
  .phead,
  .num1 {
    min-width: 0;
  }
  .pop {
    position: absolute;
    left: 0;
    right: 0;
    /* under the row of buttons, however many lines it takes */
    top: calc(100% + var(--sp-1));
    z-index: 5;
  }
  .exl {
    display: grid;
    gap: var(--sp-2);
  }
  .lvctl :global(.ex),
  .rep :global(.ex) {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-height: 56px;
  }
  .et {
    display: flex;
    flex-direction: column;
  }
  .lvmeter {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
  .slot {
    margin-left: auto;
    display: flex;
  }
  .slot :global(.status) {
    justify-content: center;
    min-width: 116px;
    height: 32px;
  }
  .rep {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
  .row3 {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
  }
  .exs {
    display: grid;
    gap: var(--sp-2);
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
    .tslot {
      flex: none;
    }
    /* one under another, each with what it opens */
    .aids {
      display: contents;
    }
    .pop {
      position: static;
    }
  }
</style>
