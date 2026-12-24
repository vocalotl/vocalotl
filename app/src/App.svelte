<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { preloadWhenIdle } from './lib/preload';
  import { loadReference, type Reference } from './lib/reference';
  import { listSessions, type Session } from './lib/storage';
  import {
    commitDelete,
    endDelete,
    pendingDelete,
    requestDelete,
    undoDelete,
  } from './lib/deferredDelete.svelte';
  import { PASSAGES } from './lib/passages';
  import { activeDestination, placeName } from './lib/destination';
  import { placeDisabled, STORAGE_SETTINGS_KEY } from './lib/storageSettings';
  import { reloadSettings, storageSettings } from './lib/settingsStore.svelte';
  import {
    bumpSessions,
    justSaved,
    sessionsRev,
  } from './lib/sessionsStore.svelte';
  import { applyTheme, loadTheme, THEME_KEY, type Theme } from './design/theme';
  import { listenToOtherTabs } from './lib/crosstab';
  import { PERCEPTION_KEY } from './lib/perceptionSetting';
  import { GOAL_KEY } from './lib/goal';
  import { reloadPerception } from './lib/perceptionStore.svelte';
  import { reloadGoal } from './lib/goalStore.svelte';
  import { clock as fmtClock, expectedReadingS } from './lib/level';
  import {
    isFocusStep,
    stepperOf,
    TakeFlow,
    type Step,
  } from './lib/takeflow.svelte';
  import { pageOf } from './lib/accuracy';
  import { loadThresholds } from './lib/thresholds';
  import { NO_VOICES } from './lib/errors';
  import { FEATURES } from './lib/features';
  import { startLiveSync } from './lib/drive/destination';
  import { media, startMedia } from './lib/media.svelte';
  import {
    drawsOwnHeader,
    router,
    startRouter,
    type Route,
    sessionHash,
  } from './lib/router.svelte';
  import AppNav from './design/AppNav.svelte';
  import ConfirmDialog from './design/ConfirmDialog.svelte';
  import FocusHeader from './design/FocusHeader.svelte';
  import Toast from './design/Toast.svelte';
  import Accuracy from './components/Accuracy.svelte';
  import Analysing from './components/Analysing.svelte';
  import DriveChip from './components/DriveChip.svelte';
  import ErrorMessage from './components/ErrorMessage.svelte';
  import FirstUse from './components/FirstUse.svelte';
  import GoalCompare from './components/GoalCompare.svelte';
  import GoalEdit from './components/GoalEdit.svelte';
  import GoalStart from './components/GoalStart.svelte';
  import Home from './components/Home.svelte';
  import Live from './components/Live.svelte';
  import MapPage from './components/MapPage.svelte';
  import NotSaved from './components/NotSaved.svelte';
  import PerceptionWhy from './components/PerceptionWhy.svelte';
  import Progress from './components/Progress.svelte';
  import Reading from './components/Reading.svelte';
  import SessionPage from './components/SessionPage.svelte';
  import SettingsPage from './components/Settings.svelte';
  import SoundCheck from './components/SoundCheck.svelte';
  import TopBar from './components/TopBar.svelte';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import CircleAlert from '@lucide/svelte/icons/circle-alert';

  const VERSION = '0.1.0';
  const base = import.meta.env.BASE_URL;
  const flow = new TakeFlow(VERSION);

  let theme = $state<Theme>(loadTheme());
  let reference = $state<Reference | null>(null);
  // Every text is fetched at start, so the offline preload holds them all.
  let texts = $state<Record<string, string>>({});
  const passageText = $derived(texts[flow.passage] ?? '');
  $effect(() => {
    void sessionsRev.n;
    void listSessions().then(flow.setSessions, () => {});
  });
  const locked = $derived(placeDisabled(storageSettings));
  const place = $derived(placeName(activeDestination(storageSettings)));
  let message = $state('');
  let messageError = $state(false);
  let mainEl: HTMLElement | undefined = $state();

  // Goals and Live are full-screen too; they draw their own header (components/LiveShell.svelte).
  const ownHeader = $derived(drawsOwnHeader(router.route));
  const focus = $derived(router.route === 'home' && isFocusStep(flow.step));
  const stepper = $derived(stepperOf(flow.step));
  let leaveOpen = $state(false);
  const recording = $derived(flow.step === 'recording');
  const clock = $derived(fmtClock(flow.elapsed));

  // Live and the goal screens led back to the running take: its Stop is pointed out, for as long as a toast stays.
  const CUE_MS = 6000;
  let cue = $state(false);
  let cueTimer: ReturnType<typeof setTimeout> | undefined;
  function showCue() {
    cue = true;
    clearTimeout(cueTimer);
    cueTimer = setTimeout(() => (cue = false), CUE_MS);
  }
  $effect(() => {
    if (recording) return;
    clearTimeout(cueTimer);
    cue = false;
  });

  // Another route, by a link, Back, Forward or a changed address. Live and the goal screens draw no navigation, so a
  // running take could not be seen there: it is not left for them. A page put away is covered by `pagehide` below.
  $effect(() => {
    if (router.route === 'home') return;
    untrack(() => {
      if (flow.step === 'recording' && ownHeader) {
        location.replace('#/');
        showCue();
      } else flow.leaveHome();
    });
  });
  // Leaving the site would lose a take that is recording or analysed: the browser asks. Listening only then, so that the
  // page stays eligible for the back/forward cache.
  const busy = $derived(flow.step === 'recording' || flow.step === 'analyzing');
  $effect(() => {
    if (!busy) return;
    const ask = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  });
  // iOS Safari never asks, so then a link that would leave the app opens in a new tab.
  function keepTake(e: MouseEvent) {
    if (!busy || e.defaultPrevented) return;
    // by attribute: a link inside an SVG has no string `href`
    const a = (e.target as Element).closest?.('a[href]');
    if (!a || a.getAttribute('target') === '_blank') return;
    if (a.hasAttribute('download')) return;
    const to = new URL(a.getAttribute('href')!, location.href).href;
    if (to.split('#')[0] === location.href.split('#')[0]) return;
    e.preventDefault();
    window.open(to, '_blank', 'noopener,noreferrer');
  }
  // The question belongs to the take's screen.
  $effect(() => {
    if (!focus) leaveOpen = false;
  });

  // Delete on the result page waits for its Undo toast; leaving the result, or closing the page, carries it out.
  $effect(() => {
    const r = router.route;
    const id = router.id;
    const st = flow.step;
    const p = pendingDelete.session;
    if (!p) return;
    const here =
      (r === 'session' && id === p.id) ||
      (r === 'home' && st === 'results' && flow.unsaved?.id === p.id);
    if (!here) untrack(() => void endDelete());
  });
  // Another tab changed the sessions or a setting: follow it (nothing here writes back, so the tabs cannot loop).
  onMount(() =>
    listenToOtherTabs(bumpSessions, (key) => {
      const all = key === null;
      if (all || key === STORAGE_SETTINGS_KEY) reloadSettings();
      if (all || key === PERCEPTION_KEY) reloadPerception();
      if (all || key === GOAL_KEY) reloadGoal();
      if (all || key === THEME_KEY) {
        theme = loadTheme();
        document.documentElement.toggleAttribute('data-theme', false);
        if (theme !== 'auto')
          document.documentElement.setAttribute('data-theme', theme);
      }
    }),
  );
  onMount(() => {
    const onHide = () => {
      flow.release();
      void commitDelete();
    };
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  });

  // A new page (a route, or a take's result shown in place) starts at its top, with the focus on it so keyboard and
  // screen-reader users start there too.
  const pageKey = () =>
    flow.step === 'results'
      ? `${router.route} results`
      : router.route === 'accuracy'
        ? `accuracy ${pageOf(router.hash)}`
        : router.route;
  let lastPage = pageKey();
  let byBrand = false;
  function brand() {
    byBrand = flow.step === 'recording';
    flow.home();
  }
  $effect(() => {
    const p = pageKey();
    if (p === lastPage) return;
    const from = lastPage as Route;
    lastPage = p;
    untrack(() => {
      // led back to a running take, by the brand button or from Live or a goal screen: the focus is on its Stop
      const toStop =
        p === 'home' &&
        flow.step === 'recording' &&
        (byBrand || drawsOwnHeader(from));
      byBrand = false;
      if (toStop)
        void tick().then(() =>
          mainEl?.querySelector<HTMLElement>('[data-autofocus]')?.focus(),
        );
      else mainEl?.focus();
      window.scrollTo({ top: 0 });
    });
  });

  // After a step change inside focus mode, move focus to the screen's own target: the heading, or the record and stop
  // button while reading (so Enter or Space starts and stops the take).
  let lastStep: Step = 'start';
  $effect(() => {
    const st = flow.step;
    if (st === lastStep) return;
    lastStep = st;
    if (!isFocusStep(st)) return;
    void tick().then(() => {
      const t = mainEl?.querySelector<HTMLElement>('[data-autofocus]');
      (t ?? mainEl)?.focus();
    });
  });
  // Drive: sync when the app opens, when the page is visible again and when the connection returns (only with a token).
  onMount(() => (FEATURES.cloudStorage ? startLiveSync() : undefined));
  onMount(() => {
    const stopRouter = startRouter(
      () => flow.step === 'recording' || flow.step === 'analyzing',
    );
    const stopMedia = startMedia();
    applyTheme(theme);
    const loads: Promise<unknown>[] = [];
    loads.push(
      loadReference(`${base}data/voices.json`).then(
        (r) => (reference = r),
        () => (flow.error = NO_VOICES),
      ),
    );
    loads.push(
      loadThresholds(`${base}data/thresholds.json`).then(
        (t) => (flow.thresholds = t),
        () => (flow.thresholds = null),
      ),
    );
    for (const p of PASSAGES)
      loads.push(
        fetch(`${base}data/${p.text}`)
          .then((r) => r.text())
          .then((t) => (texts[p.id] = t.trim())),
      );
    preloadWhenIdle(loads);
    return () => {
      flow.dispose();
      stopRouter();
      stopMedia();
    };
  });
  function setTheme(t: Theme) {
    theme = t;
    applyTheme(t);
  }

  // The close button of focus mode: leaving mid-take asks first.
  function leave() {
    if (flow.step === 'checking' || flow.step === 'recording') leaveOpen = true;
    else flow.reset();
  }
  // Escape does what the close button does. An open dialog or menu takes its own Escape first.
  function onEscape(e: KeyboardEvent) {
    if (e.key !== 'Escape' || e.defaultPrevented || !focus) return;
    if (
      leaveOpen ||
      document.querySelector(
        '[role="dialog"], [role="alertdialog"], [role="menu"], [aria-expanded="true"]',
      )
    )
      return;
    e.preventDefault();
    leave();
  }
  function leaveNow() {
    leaveOpen = false;
    flow.reset();
  }
  // Every saved session has its own page; the lists (Home, Progress) link to it.
  function openSession(s: Session) {
    location.hash = sessionHash(s.id);
  }
</script>

<svelte:window onkeydown={onEscape} onclick={keepTake} />

<div
  class="app"
  class:focus={focus || ownHeader}
  class:compact={media.compact}
  class:inspector={router.route === 'map' && !focus && !media.compact}
>
  {#if router.route === 'goal'}
    <GoalStart />
  {:else if router.route === 'goaledit'}
    <GoalEdit {reference} />
  {:else if router.route === 'live'}
    <Live {reference} />
  {:else}
    {#if focus}
      <FocusHeader
        steps={stepper.steps}
        current={stepper.current}
        onclose={leave}
        closeLabel={flow.step === 'first-use' ? 'Back' : undefined}
        mic={flow.micLabel}
        mics={flow.mics}
        micId={flow.micId}
        micLocked={flow.step === 'checking' || recording}
        onmic={(id) => void flow.pickMic(id)}
        onmics={flow.refreshMics}
      />
    {:else if media.compact}
      <TopBar
        {recording}
        time={clock}
        settings={router.route === 'settings' || router.route === 'accuracy'}
        onhome={brand}
      />
    {:else}
      <AppNav
        where="side"
        live={recording}
        time={clock}
        onrecord={flow.record}
        onhome={brand}
        opening={flow.opening}
      />
    {/if}

    <main
      class="stack page"
      class:focusmain={focus}
      class:session={router.route === 'session'}
      class:accuracy={router.route === 'accuracy'}
      class:wide={
        router.route === 'map' ||
        router.route === 'compare' ||
        router.route === 'progress' ||
        router.route === 'session' ||
        router.route === 'settings' ||
        (router.route === 'home' &&
          (flow.step === 'start' || flow.step === 'results'))
      }
      id="main"
      tabindex="-1"
      bind:this={mainEl}
    >
      {#if FEATURES.cloudStorage && !focus}
        <DriveChip />
      {/if}
      {#if flow.error}
        <ErrorMessage message={flow.error} />
      {/if}

      {#if router.route === 'progress'}
        <Progress onopen={openSession} {reference} />
      {:else if router.route === 'map'}
        <MapPage {reference} />
      {:else if router.route === 'compare'}
        <GoalCompare {reference} />
      {:else if router.route === 'settings'}
        <SettingsPage
          {theme}
          onTheme={setTheme}
          onMessage={(m, kind) => {
            messageError = kind === 'error';
            message = m;
          }}
          version={VERSION}
        />
      {:else if router.route === 'perception'}
        <PerceptionWhy />
      {:else if router.route === 'accuracy'}
        <Accuracy />
      {:else if router.route === 'gallery' && import.meta.env.DEV}
        {#await import('./components/Gallery.svelte') then m}
          <m.default />
        {/await}
      {:else if router.route === 'listen' && import.meta.env.DEV}
        {#await import('./components/ListenPage.svelte') then m}
          <m.default />
        {/await}
      {:else if router.route === 'session' && router.id}
        <SessionPage
          id={router.id}
          {reference}
          fresh={justSaved.id === router.id}
          note={justSaved.id === router.id ? justSaved.note : ''}
          transient={
            pendingDelete.session?.id === router.id
              ? pendingDelete.session
              : undefined
          }
          status={flow.statusOf(router.id)}
          {place}
          ondelete={(x) => void requestDelete(x)}
          onnew={flow.record}
        />
      {:else if flow.step === 'start'}
        <Home
          {reference}
          onrecord={flow.startMic}
          onfile={flow.chooseFile}
          onopen={openSession}
          opening={flow.opening}
        />
      {:else if flow.step === 'first-use'}
        <FirstUse
          oncontinue={() => void flow.firstUseDone()}
          opening={flow.opening}
        />
      {:else if flow.step === 'checking' || flow.step === 'check-result'}
        <SoundCheck
          stage={flow.step === 'checking' ? 'checking' : 'result'}
          elapsed={flow.elapsed}
          pos={flow.pos}
          zone={flow.zone}
          flags={flow.checkFlags}
          blocked={flow.blocked}
          report={flow.check}
          onskip={flow.skipCheck}
          onagain={flow.runCheck}
          oncontinue={flow.toPassage}
        />
      {:else if flow.step === 'passage' || flow.step === 'recording'}
        <Reading
          text={passageText}
          bind:passage={flow.passage}
          counts={flow.counts}
          sayOnce={flow.sayOnce}
          {recording}
          elapsed={flow.elapsed}
          expected={expectedReadingS(passageText)}
          pos={flow.pos}
          zone={flow.zone}
          bind:saveSession={flow.saveThis}
          {locked}
          {cue}
          onstart={flow.startReading}
          onstop={flow.pressStop}
          onagain={flow.restartReading}
        />
      {:else if flow.step === 'analyzing'}
        <Analysing />
      {:else if flow.step === 'not-saved' && flow.notSaved}
        <NotSaved fatal={flow.notSaved} onretake={flow.retake} />
      {:else if flow.step === 'results' && flow.unsaved}
        <SessionPage
          id={flow.unsaved.id}
          {reference}
          fresh
          note={flow.unsavedNote}
          transient={flow.unsaved}
          status={flow.statusOf(flow.unsaved.id)}
          {place}
          ondelete={(x) => void requestDelete(x)}
          onnew={flow.record}
        />
      {/if}
    </main>

    {#if media.compact && !focus}
      <AppNav
        where="tabs"
        live={recording}
        time={clock}
        onrecord={flow.record}
        onhome={brand}
        opening={flow.opening}
      />
    {/if}
  {/if}
  {#if !ownHeader}
    <p class="sr-only" role="status">
      {flow.opening ? 'Starting the microphone' : ''}
    </p>
  {/if}
</div>

{#if message}
  {#key message}
    <div class="toasts" class:high={media.compact && !focus}>
      <Toast
        {message}
        icon={messageError ? CircleAlert : CircleCheck}
        error={messageError}
        ms={6000}
        onclose={() => (message = '')}
      />
    </div>
  {/key}
{/if}

{#if pendingDelete.session && !pendingDelete.committed}
  <div class="toasts" class:high={media.compact && !focus}>
    <Toast
      message="Session deleted"
      action="Undo"
      onaction={undoDelete}
      onclose={() => void commitDelete()}
    />
  </div>
{/if}

<ConfirmDialog
  bind:open={leaveOpen}
  title="Leave this recording?"
  body="This recording will be deleted. Your saved sessions are kept."
  confirm="Delete and leave"
  cancel="Keep recording"
  onconfirm={leaveNow}
  testid="confirm-leave"
/>

<style>
  /* Layout by breakpoint (design system, section 6): compact < 640 px top bar + tab bar; medium 640 to 1023 px an 88 px
     rail; expanded >= 1024 px a 240 px sidebar. Focus mode and compact are one column. */
  .app {
    display: grid;
    grid-template-columns: var(--sidebar-w) minmax(0, 1fr);
    min-height: 100dvh;
  }
  .app.focus,
  .app.compact {
    display: block;
  }
  /* The sidebar/rail background and divider: one grid cell as tall as the page, behind the sticky 100dvh nav. */
  .app:not(.focus, .compact)::before {
    content: "";
    grid-column: 1;
    grid-row: 1;
    background: var(--surface);
    border-right: 1px solid var(--border);
  }
  .app:not(.focus, .compact) > :global(.sidebar) {
    grid-column: 1;
    grid-row: 1;
  }
  .app:not(.focus, .compact) > main {
    grid-column: 2;
    grid-row: 1;
  }
  @media (max-width: 1023px) {
    .app {
      grid-template-columns: var(--rail-w) minmax(0, 1fr);
    }
  }
  /* the Map's inspector is a fixed 360 px panel at the right edge: the page makes room for it on the expanded layout */
  @media (min-width: 1024px) {
    .app.inspector {
      padding-right: var(--inspector-w);
    }
  }
  .toasts {
    position: fixed;
    left: 50%;
    bottom: var(--sp-6);
    transform: translateX(-50%);
    z-index: var(--z-toast);
    width: max-content;
    max-width: calc(100vw - var(--sp-8));
  }
  .toasts.high {
    bottom: calc(var(--tabbar-h) + var(--sp-8));
  }
  main:focus {
    outline: none;
  }
  .page {
    width: 100%;
    max-width: 46rem;
    margin: 0 auto;
    padding: var(--sp-8) var(--sp-10) var(--sp-12);
  }
  .page.wide {
    max-width: var(--content-max);
  }
  /* the session page uses the mockup's 1080 px content column, padding outside it (header fits one row) */
  .page.session {
    max-width: calc(var(--content-max) + 2 * var(--sp-10));
  }
  /* "How accurate is it?": the design's 720 px column, padding outside it */
  .page.accuracy {
    max-width: calc(720px + 2 * var(--sp-10));
  }
  .page.focusmain {
    max-width: 760px;
    padding: var(--sp-8) var(--sp-6) 10rem; /* room for the reading dock */
  }
  .compact .page {
    padding: var(--sp-4) var(--sp-4) calc(var(--tabbar-h) + var(--sp-8));
  }
  .compact .page.focusmain {
    padding: var(--sp-5) var(--sp-4) 9.375rem;
  }
</style>
