<script lang="ts">
  // M3c: "how this recording may sound" on a result (docs/design/mockups/perception-result.html, round 2, with the owner's
  // "fewer words, more visual cues" rule of 2026-12-18). Optional and hideable for good. The estimate never feeds goals,
  // progress, Home or the measures; nothing here is sent anywhere (the model file is a static file of this app).
  import Ear from '@lucide/svelte/icons/ear';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import Eye from '@lucide/svelte/icons/eye';
  import EyeOff from '@lucide/svelte/icons/eye-off';
  import FlaskConical from '@lucide/svelte/icons/flask-conical';
  import ListChecks from '@lucide/svelte/icons/list-checks';
  import CircleHelp from '@lucide/svelte/icons/circle-help';
  import Hourglass from '@lucide/svelte/icons/hourglass';
  import AudioWaveform from '@lucide/svelte/icons/audio-waveform';
  import Minus from '@lucide/svelte/icons/minus';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import Mic from '@lucide/svelte/icons/mic';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import Badge from '../design/Badge.svelte';
  import Button from '../design/Button.svelte';
  import Card from '../design/Card.svelte';
  import ActionMenu, { type MenuAction } from '../design/ActionMenu.svelte';
  import IconButton from '../design/IconButton.svelte';
  import ConfirmDialog from '../design/ConfirmDialog.svelte';
  import PullBar from './PullBar.svelte';
  import HeardRange from '../design/HeardRange.svelte';
  import { heardText } from '../lib/heard';
  import { LEFT_OUT_BAND, MIN_VOICED_S } from '../lib/measures';
  import { CUE_ICON } from './perceptionIcons';
  import { loadM3Model, type M3Model } from '../lib/m3';
  import { HEARD_LIMITS, heardUse } from '../lib/quality';
  import {
    NO_ESTIMATE,
    TOO_SHORT,
    perceptionView,
    type CueView,
    type PerceptionView,
  } from '../lib/perception';
  import { perception, setPerception } from '../lib/perceptionStore.svelte';
  import { checkTiles } from '../lib/sessionview';
  import type { Session } from '../lib/storage';

  let { session, onnew }: { session: Session; onnew: () => void } = $props();

  let model = $state<M3Model | null>(null);
  let failed = $state(false);
  $effect(() => {
    if (perception.setting !== 'on' || model) return;
    loadM3Model().then(
      (m) => (model = m),
      () => (failed = true),
    );
  });
  const v = $derived<PerceptionView | null>(
    model && perception.setting === 'on'
      ? perceptionView(model, session.result)
      : null,
  );
  const tiles = $derived(checkTiles(session.result));
  const tile = (id: string) => tiles.find((t) => t.id === id);

  let confirmOpen = $state(false);
  const whyHref = $derived(
    `#/perception?session=${encodeURIComponent(session.id)}`,
  );
  const actions: MenuAction[] = [
    {
      label: 'How it was made',
      icon: CircleHelp,
      onselect: () => (location.hash = whyHref),
      testid: 'perception-menu-why',
    },
    {
      label: 'Hide for good…',
      icon: EyeOff,
      onselect: () => (confirmOpen = true),
      testid: 'perception-menu-hide',
    },
  ];
</script>

{#snippet head()}
  <div class="head">
    <span class="ico"><Ear size={18} aria-hidden="true" /></span>
    <h2 id="ph">Heard as</h2>
    <Badge kind="accent" icon={FlaskConical}>Experimental</Badge>
    <span class="spacer"></span>
    <span class="more">
      <ActionMenu items={actions} sideOffset={6}>
        {#snippet trigger({ props })}
          <IconButton
            {...props}
            icon={Ellipsis}
            label="Perception estimate options"
            data-testid="perception-menu"
          />
        {/snippet}
      </ActionMenu>
    </span>
  </div>
{/snippet}

{#snippet cuerow(c: CueView)}
  {@const Icon = CUE_ICON[c.meta.icon]}
  <li class="cuerow" data-testid="perception-cue">
    <span class="nm"
      ><span class="cic"><Icon size={18} aria-hidden="true" /></span>
      <span
        ><b>{c.meta.name}</b><span class="val num">{c.text}</span></span
      ></span
    >
    <PullBar dir={c.effect.dir} mag={c.effect.mag} />
    <span class="arrow" aria-hidden="true">
      {#if c.effect.mag === 0}
        <Minus size={16} />
      {:else if c.effect.dir > 0}
        <ArrowRight size={16} />
      {:else}
        <ArrowLeft size={16} />
      {/if}
    </span>
  </li>
{/snippet}

{#if perception.setting === 'ask' && !perception.snoozed}
  <Card as="section" aria-labelledby="ph" data-testid="perception-invite">
    <div class="invite">
      <span class="bigico"><Ear size={32} aria-hidden="true" /></span>
      <div class="inv">
        <h2 id="ph">See how you may sound?</h2>
        <div class="acts">
          <Button
            variant="secondary"
            icon={Eye}
            onclick={() => setPerception('on')}
            data-testid="perception-show"
            >Show</Button
          >
          <Button
            variant="ghost"
            onclick={() => (perception.snoozed = true)}
            data-testid="perception-later"
            >Not now</Button
          >
          <Button
            variant="ghost"
            icon={EyeOff}
            onclick={() => setPerception('map')}
            data-testid="perception-never"
            >Never</Button
          >
        </div>
      </div>
    </div>
  </Card>
{:else if perception.setting === 'on'}
  <Card as="section" aria-labelledby="ph" data-testid="perception-card">
    <div class="perc">
      {@render head()}
      {#if failed}
        <p class="muted">The estimate could not be loaded.</p>
      {:else if !v}
        <p class="muted" role="status">…</p>
      {:else if v.kind === 'estimate'}
        <div class="answer" role="status" data-testid="perception-answer">
          {v.title}
        </div>
        <div>
          <HeardRange lanes={[{ range: v.heard }]} label={heardText(v.heard)} />
        </div>
        <ul class="cuelist" aria-label="Cues that moved it most">
          {#each v.top as c (c.meta.id)}
            {@render cuerow(c)}
          {/each}
        </ul>
        {@const gone = v.missing.filter((c) => !c.leftOut)}
        {#if gone.length}
          <p class="miss" data-testid="perception-missing">
            <Minus size={16} aria-hidden="true" />{
              gone.map((c) => c.meta.name).join(', ')

            }: not measured
          </p>
        {/if}
        {#each v.missing.filter((c) => c.leftOut) as c (c.meta.id)}
          <p class="miss" data-testid="perception-left-out">
            <Minus size={16} aria-hidden="true" />{c.meta.name}. {LEFT_OUT_BAND}
          </p>
        {/each}
        <div class="foot">
          <Button href={whyHref} icon={ListChecks} data-testid="perception-why"
            >Cues and evidence</Button
          >
          <span class="xs muted">Not your gender.</span>
        </div>
      {:else if v.kind === 'less'}
        <div class="lessrow">
          <span class="bigico warn"
            ><CircleHelp size={26} aria-hidden="true"
          /></span>
          <div class="answer" role="status" data-testid="perception-answer">
            Less certain
          </div>
        </div>
        {#if v.unusual.length}
          <ul class="cuelist" aria-label="Unusual cues">
            {#each v.unusual as u (u.name)}
              <li class="cuerow two">
                <span class="nm"
                  ><b>{u.name}</b><span class="val num">{u.text}</span></span
                ><span class="tag">{u.tag}</span>
              </li>
            {/each}
          </ul>
        {/if}
        <div class="foot">
          <Button href={whyHref} icon={ListChecks} data-testid="perception-why"
            >Cues and evidence</Button
          >
          <span class="xs muted"
            >Unusual for the reference voices. No estimate.</span
          >
        </div>
      {:else}
        {@const short = v.kind === 'short'}
        {@const band = v.kind === 'band'}
        {@const snr = session.result.passage.snrDb}
        {@const noisy = snr !== null && snr < HEARD_LIMITS.snrDb}
        {@const none =
          v.kind === 'short' || v.kind === 'noisy'
            ? null
            : NO_ESTIMATE[v.kind]}
        <div class="lessrow">
          <span class="bigico warn">
            {#if short}
              <Hourglass size={26} aria-hidden="true" />
            {:else}
              <AudioWaveform size={26} aria-hidden="true" />
            {/if}
          </span>
          <div class="answer" role="status" data-testid="perception-answer">
            {#if none}
              {none.title}
            {:else}
              {short ? TOO_SHORT.title : 'Too noisy'}
            {/if}
          </div>
        </div>
        <ul class="chk" aria-label="What was checked">
          {#each [{ ok: v.voicedS >= MIN_VOICED_S, label: 'Voiced speech', value: `${(v.voicedS || 0).toFixed(1)} s` }, { ok: tile('level')?.status !== 'warn', label: 'Volume', value: tile('level')?.status === 'warn' ? (tile('level')?.value ?? '') : 'Fine' }, { ok: !noisy, label: 'Noise', value: noisy ? `${Math.floor(snr!)} dB` : 'Fine' }, { ok: !band && tile('band')?.status !== 'warn', label: 'High sounds', value: band ? 'missing' : tile('band')?.status === 'warn' ? (tile('band')?.value ?? '') : 'Fine' }, ...(heardUse(session.result).vowelsShort ? [{ ok: false, label: 'Clear vowels', value: `${session.result.passage.vowelTokens}` }] : [])] as r (r.label)}
            <li class:bad={!r.ok}>
              {#if r.ok}
                <CircleCheck size={18} aria-hidden="true" />
              {:else}
                <TriangleAlert size={18} aria-hidden="true" />
              {/if}
              <span>{r.label}</span><span class="s">{r.value}</span>
            </li>
          {/each}
        </ul>
        <div class="foot">
          <Button
            variant="secondary"
            icon={Mic}
            onclick={onnew}
            data-testid="perception-new"
            >New recording</Button
          >
          <span class="xs muted">
            {#if none}
              {none.text}
            {:else}
              {short ? TOO_SHORT.text : 'Try a quieter room.'}
            {/if}
          </span>
        </div>
      {/if}
    </div>
  </Card>
{/if}

<ConfirmDialog
  bind:open={confirmOpen}
  title="Hide the estimate?"
  body="It goes from every result and from the map. Turn it back on in Settings."
  confirm="Hide for good"
  cancel="Keep showing"
  danger={false}
  onconfirm={() => setPerception('off')}
  testid="perception-hide-dialog"
/>

<style>
  .perc {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
  .head {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
  }
  .head h2,
  .inv h2 {
    margin: 0;
    font-size: var(--fs-md);
    font-weight: var(--fw-semibold);
    font-family: var(--font-display);
  }
  .inv h2 {
    font-size: var(--fs-lg);
  }
  .ico {
    display: grid;
    color: var(--text-muted);
  }
  .spacer {
    flex: 1;
  }
  .head h2 {
    white-space: nowrap;
  }
  .more {
    display: grid;
    margin: -6px -8px -6px 0;
  }
  .answer {
    font-family: var(--font-display);
    font-size: var(--fs-2xl);
    font-weight: var(--fw-semibold);
    line-height: var(--lh-snug);
    letter-spacing: var(--tracking-display);
    /* "Ambiguous" is one word: in large text in a wide font at 320 px it takes some of the card's side padding. */
    margin-inline: min(0px, calc((100% - 6.25em) / 2));
  }
  .lessrow {
    display: flex;
    align-items: center;
    gap: var(--sp-4);
  }
  .bigico {
    display: grid;
    place-items: center;
    flex: none;
    width: 56px;
    height: 56px;
    border-radius: var(--r-full);
    background: var(--accent-soft);
    color: var(--accent-link);
  }
  .bigico.warn {
    background: var(--warn-soft);
    color: var(--warn);
  }
  .invite {
    display: flex;
    gap: var(--sp-4);
    align-items: flex-start;
  }
  .inv {
    flex: 1;
    min-width: 0;
  }
  .acts {
    display: flex;
    gap: var(--sp-2);
    flex-wrap: wrap;
    margin-top: var(--sp-3);
  }
  .cuelist {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .cuerow {
    display: grid;
    grid-template-columns: minmax(8.125rem, 12.5rem) minmax(72px, 1fr) 24px;
    gap: var(--sp-4);
    align-items: center;
    padding: var(--sp-3) 0;
  }
  .cuerow.two {
    grid-template-columns: minmax(130px, 1fr) auto;
  }
  .cuerow + .cuerow {
    border-top: 1px solid var(--border);
  }
  .nm {
    display: flex;
    gap: var(--sp-3);
    align-items: center;
    min-width: 0;
  }
  .nm b {
    display: block;
    line-height: 1.25;
  }
  .val {
    display: block;
    color: var(--text-muted);
    font-size: var(--fs-sm);
    font-weight: var(--fw-regular);
  }
  .cic {
    flex: none;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: var(--r-sm);
    background: var(--surface-2);
    color: var(--text-muted);
  }
  .arrow {
    color: var(--text-muted);
    display: grid;
  }
  .tag {
    font-size: var(--fs-sm);
    color: var(--text-muted);
    font-weight: var(--fw-medium);
  }
  .miss {
    display: flex;
    align-items: flex-start;
    gap: var(--sp-2);
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--text-muted);
  }
  .miss :global(svg) {
    flex: none;
    margin-top: calc((1lh - 16px) / 2);
  }
  .foot {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    flex-wrap: wrap;
  }
  .chk {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .chk li {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--r-md);
    background: var(--surface-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  .chk li :global(svg:first-child) {
    color: var(--ok);
  }
  .chk li.bad {
    background: var(--warn-soft);
  }
  .chk li.bad :global(svg:first-child) {
    color: var(--warn);
  }
  .s {
    margin-left: auto;
    color: var(--text-muted);
    font-weight: var(--fw-regular);
    text-align: right;
  }
  .xs {
    font-size: var(--fs-xs);
  }
  @media (max-width: 639px) {
    .answer {
      font-size: var(--fs-xl);
    }
    .invite {
      flex-direction: column;
    }
    .cuerow {
      grid-template-columns: minmax(min-content, 1fr) minmax(40px, 110px) 20px; /* the name keeps its longest word; the bar gives way */
      gap: var(--sp-3);
    }
  }
  /* large text on a phone: the name takes its own line, the bar and arrow the next */
  @media (max-width: 639px) {
    :global([data-large-text]) .cuerow:not(.two) {
      grid-template-columns: minmax(0, 1fr) 24px;
      row-gap: var(--sp-2);
    }
    :global([data-large-text]) .cuerow:not(.two) .nm {
      grid-column: 1 / -1;
    }
  }
  :global([data-large-text]) .head {
    flex-wrap: wrap;
  }
  /* the spacer needs no gap of its own: it takes up what is free anyway, and a narrow card needs the 8 px */
  .head .spacer {
    margin-left: calc(-1 * var(--sp-2));
  }
</style>
