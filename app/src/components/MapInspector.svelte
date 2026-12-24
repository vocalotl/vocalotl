<script lang="ts">
  import { sessionDay } from '../lib/dates';
  import { resPct, fmtResRange } from '../lib/resonance';
  // The inspector of the map: a side panel from 1024 px (an overlay on the medium layout, only while something is
  // selected) and a bottom sheet on a phone. It shows one reference voice (clip, its measurements with yours below,
  // Heard as, nearby voices) or your session (its numbers and a link to its page). Not modal: the map stays usable.
  import { markerPath, type Hit, type MapUser } from '../lib/mapgeom';
  import { TEXT } from '../lib/measures';
  import {
    panelRows,
    voiceValues,
    written,
    type Yours,
  } from '../lib/voicePanel';
  import MeasureRow from '../design/MeasureRow.svelte';
  import VoiceKey from '../design/VoiceKey.svelte';
  import Collapsible from '../design/Collapsible.svelte';
  import { noteName } from '../lib/describe';
  import { nearestVoices, type Reference } from '../lib/reference';
  import ClipButton from './ClipButton.svelte';
  import HeardRange, { type Lane } from '../design/HeardRange.svelte';
  import Badge from '../design/Badge.svelte';
  import {
    crossesMiddle,
    heardOf,
    heardText,
    rangeTitle,
    type HeardTable,
  } from '../lib/heard';
  import type { YourHeard } from '../lib/perception';
  import Ear from '@lucide/svelte/icons/ear';
  import FlaskConical from '@lucide/svelte/icons/flask-conical';
  import Button from '../design/Button.svelte';
  import IconButton from '../design/IconButton.svelte';
  import X from '@lucide/svelte/icons/x';
  import Locate from '@lucide/svelte/icons/locate-fixed';
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
  import Star from '@lucide/svelte/icons/star';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import CircleAlert from '@lucide/svelte/icons/circle-alert';

  let {
    reference,
    user,
    measured,
    selected,
    sheet,
    onclose,
    onpick,
    labels = true,
    heard = undefined,
    you = undefined,
    highlight = false,
    goal = null,
    isFav = () => false,
    onfav,
    height = $bindable(0),
  }: {
    reference: Reference;
    user?: MapUser;
    /** The measurements of your latest result; absent without a recording. */
    measured?: Yours;
    selected: Hit | null;
    /** Phone: a bottom sheet. */
    sheet: boolean;
    onclose: () => void;
    /** Show a reference voice on the map (select it and centre it). */
    onpick: (i: number) => void;
    /** Gender labels shown (off: "Comparison voice", a grey dot). */
    labels?: boolean;
    /** How the voices may be heard; absent when the estimate is hidden. */
    heard?: HeardTable;
    /** Your latest result (only while the estimate is shown everywhere), null when less certain. */
    you?: YourHeard;
    /** "Heard as ambiguous" is on: those voices are drawn as rings. */
    highlight?: boolean;
    /** The goal's target bands. */
    goal?: { f0: [number, number] | null; sc: [number, number] | null } | null;
    isFav?: (clip: string) => boolean;
    /** Star or unstar the voice; absent when there is no goal to hold favourites. */
    onfav?: (clip: string) => void;
    /** Its height now: it changes as what it shows does. */
    height?: number;
  } = $props();

  let el: HTMLElement | undefined = $state();
  /** Where it begins: the sheet's top, or the side panel's left edge; Infinity while it is not in the way. Layout
   *  positions, which the sheet's entrance animation does not move. */
  export function edges() {
    const shown = !!el?.offsetWidth;
    return {
      top: shown && sheet ? el!.offsetTop : Infinity,
      left: shown && !sheet ? el!.offsetLeft : Infinity,
    };
  }

  // Another voice's panel starts at its top.
  $effect(() => {
    void i;
    el?.scrollTo?.({ top: 0 });
  });

  // Escape from anywhere inside closes it, as its Close button does.
  $effect(() => {
    const panel = el;
    const onkey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      onclose();
    };
    panel?.addEventListener('keydown', onkey);
    return () => panel?.removeEventListener('keydown', onkey);
  });

  const i = $derived(selected?.kind === 'ref' ? selected.index : -1);
  const voice = $derived(heardOf(heard, i));
  const ringed = $derived(highlight && crossesMiddle(heard, i));
  const mineHeard = $derived(typeof you === 'string' ? undefined : you);
  /** The voice above, you below, on one scale; one sentence for both. */
  const lanes = $derived.by((): Lane[] => {
    if (!voice) return [];
    const mine = mineHeard ? [{ range: mineHeard }] : [];
    return [{ range: voice, voice: true }, ...mine];
  });
  const lanesText = $derived(
    voice
      ? [heardText(voice, 'This voice'), mineHeard ? heardText(mineHeard) : '']
          .join(' ')
          .trim()
      : '',
  );
  const female = $derived(i >= 0 && reference.label[i] === 'F');
  const title = $derived(
    !labels ? 'Comparison voice' : female ? 'Female voice' : 'Male voice',
  );
  const clip = $derived(i >= 0 ? (reference.clip?.[i] ?? '') : '');
  const source = $derived(
    i < 0 || !reference.corpus?.[i] ? '' : `${reference.corpus[i]} dataset`,
  );
  const what = (j: number) =>
    `${reference.f0[j].toFixed(0)} Hz, resonance ${Math.round(reference.scale[j] * 100)} %`;

  const rows = $derived(i < 0 ? [] : panelRows(reference, i, measured, labels));
  /** One row is open at a time. */
  let openRow = $state('');
  /** Phone: pitch and resonance stay in view, the rest is behind a line. */
  let more = $state(false);
  const inView = $derived(sheet ? rows.slice(0, 2) : rows);
  const behind = $derived(sheet ? rows.slice(2) : []);
  const near = $derived.by(() => {
    if (i < 0) return [];
    return nearestVoices(reference, reference.f0[i], reference.scale[i], 4)
      .filter((n) => n.index !== i)
      .slice(0, 3);
  });
  /** The nearby rows, written as the panel writes the same two measurements. */
  const nearRows = $derived(
    near.map(({ index }) => {
      const v = voiceValues(reference, index);
      return {
        j: index,
        f0: written('f0_med', v.f0_med),
        scale: written('ln_s', v.ln_s),
      };
    }),
  );
  const resonance = TEXT.ln_s.name.toLowerCase();
  // Where this voice sits against your target, one line per axis.
  const inTarget = $derived.by(() => {
    if (!goal || i < 0) return [];
    const out: { ok: boolean; text: string }[] = [];
    const chk = (
      name: string,
      v: number,
      b: [number, number] | null,
      d: number,
      u: string,
    ) => {
      if (!b) return;
      const t =
        u === ' %'
          ? fmtResRange(b[0], b[1])
          : `${b[0].toFixed(d)}–${b[1].toFixed(d)}${u}`;
      out.push(
        v < b[0]
          ? { ok: false, text: `${name} below ${t}` }
          : v > b[1]
            ? { ok: false, text: `${name} above ${t}` }
            : { ok: true, text: `${name} inside ${t}` },
      );
    };
    chk('Pitch', reference.f0[i], goal.f0, 0, ' Hz');
    chk('Resonance', reference.scale[i], goal.sc, 2, ' %');
    return out;
  });
  const dayOf = (iso?: string) => (iso ? sessionDay(iso) : '');
  const showYou = $derived(selected?.kind === 'you' && !!user);
</script>

{#snippet marker(isF: boolean, size = 14)}
  <svg width={size} height={size} viewBox="-8 -8 16 16" aria-hidden="true">
    <path
      d={markerPath([[0, 0]], !labels || isF ? 'circle' : 'triangle', 5.5)}
      fill={
        !labels ? 'var(--text-muted)' : isF ? 'var(--female)' : 'var(--male)'
      }
    />
  </svg>
{/snippet}
{#snippet headMark(size: number)}
  {#if ringed}
    <svg width={size} height={size} viewBox="-8 -8 16 16" aria-hidden="true">
      <circle
        r="5.5"
        fill="var(--surface)"
        stroke="var(--text)"
        stroke-width="2.5"
      />
    </svg>
  {:else}
    {@render marker(female, size)}
  {/if}
{/snippet}
{#snippet measureRow(r: (typeof rows)[number], first: boolean)}
  <MeasureRow
    name={r.name}
    number={r.number}
    unit={r.unit}
    word={r.word}
    diff={r.diff}
    curves={r.curves}
    {labels}
    voice={r.voice?.model}
    you={r.you?.model}
    takes={r.takes}
    means={r.means}
    picture={r.picture}
    heading={first}
    open={openRow === r.id}
    ontoggle={() => (openRow = openRow === r.id ? '' : r.id)}
  />
{/snippet}
{#snippet heardSection()}
  {#if heard}
    <section class="col heard" aria-label="Heard as" data-testid="heard">
      <div class="hh">
        <span class="hic"><Ear size={20} aria-hidden="true" /></span>
        <h3>Heard as</h3>
        {#if !sheet}
          <Badge kind="accent" icon={FlaskConical}>Experimental</Badge>
        {:else}
          <b class="sm">{voice ? rangeTitle(voice) : 'Less certain'}</b>
        {/if}
      </div>
      {#if !sheet}
        <div class="hans">{voice ? rangeTitle(voice) : 'Less certain'}</div>
      {/if}
      {#if voice}
        <HeardRange {lanes} label={lanesText} />
      {:else}
        <p class="sm muted">This voice is unlike most voices on the map.</p>
      {/if}
    </section>
  {/if}
{/snippet}
{#snippet star()}
  {#if onfav && clip}
    <span class="favbtn" class:on={isFav(clip)}>
      <IconButton
        icon={Star}
        label={isFav(clip) ? 'Remove from favourites' : 'Add to favourites'}
        aria-pressed={isFav(clip)}
        data-testid="inspector-fav"
        onclick={() => onfav?.(clip)}
      />
    </span>
  {/if}
{/snippet}

<aside
  bind:this={el}
  bind:offsetHeight={height}
  class="inspector"
  class:sheet
  data-scroll-contain={sheet || undefined}
  class:open={showYou || i >= 0}
  aria-label="Selected voice"
  data-testid="inspector"
  hidden={sheet && !(showYou || i >= 0)}
>
  {#if sheet}
    <span class="grab" aria-hidden="true"></span>
  {/if}
  {#if i >= 0}
    <div class="headbox">
      <div class="row top">
        {#if clip}
          <ClipButton {clip} what={what(i)} />
        {/if}
        <div class="title">
          <div class="named">
            {@render headMark(14)}
            <h2 class="name">{title}</h2>
          </div>
          <span class="xs muted">{source}</span>
          {#if !clip}
            <span class="xs muted">No clip for this voice.</span>
          {/if}
        </div>
        {@render star()}
        <IconButton icon={X} label="Close" onclick={onclose} />
      </div>
    </div>
    <section class="measures" aria-label="Measurements">
      <div class="mhead">
        <h3>Measurements</h3>
        <VoiceKey you={!!measured} />
      </div>
      <ul>
        {#each inView as r, n (r.id)}
          {@render measureRow(r, n === 0)}
        {/each}
      </ul>
      {#if behind.length}
        <Collapsible
          plain
          title="More measurements"
          openTitle="Fewer measurements"
          bind:open={more}
        >
          <ul>
            {#each behind as r (r.id)}
              {@render measureRow(r, false)}
            {/each}
          </ul>
        </Collapsible>
      {/if}
    </section>
    {@render heardSection()}
    {#if !measured}
      <p class="sm muted">Make a recording to see yours here.</p>
    {/if}
    {#if inTarget.length && !sheet}
      <section
        class="col"
        aria-label="Compared with your target"
        data-testid="vs-target"
      >
        <h3>Compared with your target</h3>
        <ul class="tlist">
          {#each inTarget as t (t.text)}
            <li class="row sm">
              <span class:ok={t.ok} class="mkc">
                {#if t.ok}
                  <CircleCheck size={16} aria-hidden="true" />
                {:else}
                  <CircleAlert size={16} aria-hidden="true" />
                {/if}</span
              >{t.text}
            </li>
          {/each}
        </ul>
      </section>
    {/if}
    {#if near.length && !sheet}
      <section aria-label="Near this voice">
        <h3>Near this voice</h3>
        <ul class="list">
          {#each nearRows as n (n.j)}
            {@const j = n.j}
            <li class="li">
              <ClipButton
                clip={reference.clip?.[j] ?? ''}
                what={`${n.f0}, ${resonance} ${n.scale}`}
              />
              {@render marker(reference.label[j] === 'F', 12)}
              <span class="main-t num grow">{n.f0} · {n.scale}</span>
              <IconButton
                icon={Locate}
                size={18}
                label="Show {n.f0}, {resonance} {n.scale} on the map"
                onclick={() => onpick(j)}
              />
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  {:else if showYou && user}
    <div class="row top">
      <svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden="true">
        <path d="M0 -7L7 0L0 7L-7 0Z" fill="var(--text)" />
      </svg>
      <div class="grow">
        <h2>{user.id ? 'Your session' : 'You'}</h2>
        {#if user.date}
          <div class="xs muted">{dayOf(user.date)}</div>
        {/if}
      </div>
      <IconButton icon={X} label="Close" onclick={onclose} />
    </div>
    <div class="kv">
      <div>
        <div class="xs muted">Pitch</div>
        <span class="num big">{user.f0.toFixed(0)}</span>
        <span class="muted sm">Hz · {noteName(user.f0)}</span>
        {#if user.f0Ci}
          <div class="xs muted">
            95% range {user.f0Ci[0].toFixed(0)} to {user.f0Ci[1].toFixed(0)}
          </div>
        {/if}
      </div>
      <div>
        <div class="xs muted">Resonance</div>
        <span class="num big">{resPct(user.scale)}</span>
        <span class="muted sm">%</span>
        <div class="xs muted">
          95% range {resPct(user.ci[0])} to {resPct(user.ci[1])} %
        </div>
      </div>
    </div>
    {#if user.id}
      <Button
        variant="secondary"
        icon={ArrowUpRight}
        href="#/session/{encodeURIComponent(user.id)}"
        >Open session</Button
      >
    {/if}
  {:else}
    <p class="sm muted empty">
      Select a voice on the map to hear it, see its numbers and compare it with
      your voice.
    </p>
  {/if}
</aside>

<style>
  .inspector {
    position: fixed;
    margin: 0; /* the page's stack rule would push a sibling down */
    z-index: var(--z-sheet);
    top: 0;
    right: 0;
    bottom: 0;
    width: var(--inspector-w);
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
    padding: var(--sp-6);
    background: var(--surface);
    border-left: 1px solid var(--border);
    box-shadow: var(--elev-2);
  }
  /* medium layout: an overlay, only while something is selected */
  @media (max-width: 1023px) {
    .inspector:not(.open):not(.sheet) {
      display: none;
    }
  }
  .inspector.sheet {
    z-index: calc(
      var(--z-nav) - 1
    ); /* the tab bar and its Record button stay on top of the sheet */
    top: auto;
    left: 0;
    width: auto;
    bottom: var(--tabbar-h);
    gap: var(--sp-2);
    /* the screen less the top bar, the bottom bar and a strip of map */
    max-height: calc(100dvh - var(--tabbar-h) - 2 * var(--topbar-h));
    padding: var(--sp-2) var(--sp-4) var(--sp-6); /* the last line ends clear of the raised Record button */
    border-left: 0;
    border-bottom: 1px solid var(--border);
    border-radius: var(--r-xl) var(--r-xl) 0 0;
    box-shadow: var(--elev-3);
    overflow: auto;
    animation: up var(--dur-slow) var(--ease-standard);
  }
  .inspector[hidden] {
    display: none;
  }
  @keyframes up {
    from {
      transform: translateY(24px);
      opacity: 0;
    }
  }
  .inspector > :global(*) {
    flex-shrink: 0;
  }
  .grab {
    width: 40px;
    height: 5px;
    margin: var(--sp-1) auto 0;
    border-radius: var(--r-full);
    background: var(--border-strong);
    opacity: 0.6;
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
  }
  /* One row: the star and close stay at the top right, and the name wraps where it must. The time left stands under
     the play button, and its failure message takes a line of its own below the row. */
  .row.top {
    flex-wrap: wrap;
    align-items: center;
  }
  .row.top :global(.clip) {
    flex-direction: column;
    gap: 0;
  }
  .row.top > :global(.warn) {
    order: 2;
    flex-basis: 100%;
  }
  .sheet .row.top {
    gap: var(--sp-2);
  }
  .title {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  /* large text in a narrow panel: the name takes a line of its own, under the buttons */
  .headbox {
    container-type: inline-size;
  }
  @container (max-width: 16rem) {
    .row.top {
      flex-wrap: wrap;
      justify-content: flex-end;
    }
    .row.top .title {
      order: 1;
      flex-basis: 100%;
    }
    .row.top > :global(:first-child:not(.title)) {
      margin-right: auto;
    }
  }
  .named {
    display: flex;
    align-items: center;
    gap: var(--sp-icon);
  }
  .mhead {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-1) var(--sp-3);
  }
  .mhead h3 {
    margin: 0;
  }
  .measures ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  h2 {
    margin: 0;
    font-size: var(--fs-lg);
    line-height: var(--lh-snug);
  }
  h3 {
    margin: 0 0 var(--sp-3);
    font-size: var(--fs-sm);
    font-family: var(--font-sans);
    letter-spacing: normal;
  }
  .name {
    font-family: var(--font-display);
    font-size: var(--fs-md);
  }
  .xs {
    font-size: var(--fs-xs);
  }
  .sm {
    font-size: var(--fs-sm);
  }
  .muted {
    color: var(--text-muted);
  }
  .num {
    font-variant-numeric: tabular-nums;
  }
  p {
    margin: 0;
  }
  .kv {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--sp-3);
  }
  .kv > div {
    padding: var(--sp-3);
    border-radius: var(--r-md);
    background: var(--surface-2);
  }
  .big {
    font-size: var(--fs-2xl);
    font-weight: var(--fw-semibold);
  }
  .col {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .col h3 {
    margin: 0;
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
  }
  .li {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-height: 56px;
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--r-md);
  }
  .li + .li {
    border-top: 1px solid var(--border);
  }
  .main-t {
    font-weight: var(--fw-semibold);
  }
  .empty {
    max-width: 24ch;
  }
  .tlist {
    list-style: none;
    margin: var(--sp-2) 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
  }
  .mkc {
    color: var(--text-muted);
    display: inline-flex;
  }
  .mkc.ok {
    color: var(--ok);
  }
  .hh {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2);
  }
  .hh h3 {
    margin: 0;
  }
  .hic {
    display: grid;
    color: var(--text-muted);
  }
  .sheet .heard {
    gap: var(--sp-1);
  }
  .hans {
    font-family: var(--font-display);
    font-size: var(--fs-md);
    font-weight: var(--fw-semibold);
    line-height: var(--lh-tight);
  }
  .favbtn :global(.iconbtn) {
    color: var(--text-muted);
  }
  .favbtn.on :global(.iconbtn) {
    color: var(--accent-link);
  }
  .favbtn.on :global(svg) {
    fill: currentColor;
  }
</style>
