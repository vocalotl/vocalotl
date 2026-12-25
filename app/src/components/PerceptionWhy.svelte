<script lang="ts">
  // The cues and limits behind the estimate (`#/perception`, optionally `?session=<id>` for one recording's values).
  // docs/design/mockups/perception-why.html, shortened by the owner's "fewer words, more visual cues" rule (2026-12-18):
  // each cue is its name, value, range bar with marker, Experimental tag and pull arrow; the explanation sits behind a tap.
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import Check from '@lucide/svelte/icons/check';
  import X from '@lucide/svelte/icons/x';
  import Info from '@lucide/svelte/icons/info';
  import Minus from '@lucide/svelte/icons/minus';
  import FlaskConical from '@lucide/svelte/icons/flask-conical';
  import Gauge from '@lucide/svelte/icons/gauge';
  import EyeOff from '@lucide/svelte/icons/eye-off';
  import Badge from '../design/Badge.svelte';
  import Button from '../design/Button.svelte';
  import Card from '../design/Card.svelte';
  import Answer from '../design/Answer.svelte';
  import Collapsible from '../design/Collapsible.svelte';
  import Divided from '../design/Divided.svelte';
  import Facts from '../design/Facts.svelte';
  import Heading from '../design/Heading.svelte';
  import IconBadge from '../design/IconBadge.svelte';
  import IconText from '../design/IconText.svelte';
  import PageHead from '../design/PageHead.svelte';
  import ConfirmDialog from '../design/ConfirmDialog.svelte';
  import PullBar from './PullBar.svelte';
  import RangeBar from './RangeBar.svelte';
  import HeardRange from '../design/HeardRange.svelte';
  import { heardText } from '../lib/heard';
  import { CUE_ICON } from './perceptionIcons';
  import { fmtCue, MEASURES, MIN_VOICED_S, noiseFigure } from '../lib/measures';
  import { loadM3Model, type M3Model } from '../lib/m3';
  import { LEFT_OUT_BAND } from '../lib/measures';
  import {
    NO_ESTIMATE,
    TOO_SHORT,
    CUES,
    PULL_WORDS,
    effectWords,
    likelyRange,
    perceptionView,
    type CueView,
  } from '../lib/perception';
  import { perception, setPerception } from '../lib/perceptionStore.svelte';
  import { perceptionSessionOf } from '../lib/router.svelte';
  import { listSessions, type Session } from '../lib/storage';

  let hash = $state(location.hash);
  $effect(() => {
    const on = () => (hash = location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  });
  const sessionId = $derived(perceptionSessionOf(hash));
  let model = $state<M3Model | null>(null);
  let session = $state<Session | null>(null);
  let confirmOpen = $state(false);
  void loadM3Model().then((m) => (model = m));
  $effect(() => {
    const id = sessionId;
    session = null;
    if (id)
      void listSessions().then(
        (l) =>
          (session =
            id === sessionId ? (l.find((s) => s.id === id) ?? null) : session),
      );
  });

  const view = $derived(
    model && session && perception.setting === 'on'
      ? perceptionView(model, session.result)
      : null,
  );
  const cues = $derived<CueView[]>(
    view && 'cues' in view
      ? view.cues
      : model
        ? CUES.map((meta) => {
            const range = likelyRange(model!, meta.id);
            return {
              meta,
              missing: false,
              leftOut: false,
              value: NaN,
              text: '',
              range,
              rangeText: [
                fmtCue(meta.id, range.lo),
                fmtCue(meta.id, range.hi),
              ] as [string, string],
              effect: { dir: 0 as const, mag: 0 as const },
            };
          })
        : [],
  );
  const hasValues = $derived(!!view && 'cues' in view);
  const version = $derived(
    model
      ? `Model version ${model.version} · ${model.provenance.frozen_json_sha256.slice(0, 8)}`
      : '',
  );
  const back = $derived(
    sessionId ? `#/session/${encodeURIComponent(sessionId)}` : '#/settings',
  );
</script>

<div class="page">
  <PageHead
    title="How it works"
    back={{ href: back, label: 'Back', testid: 'perception-back' }}
  >
    {#snippet beside()}
      <Badge large icon={FlaskConical}>Experimental</Badge>
    {/snippet}
  </PageHead>
  <p class="sub sm muted">{version}</p>

  <Card as="section" aria-labelledby="c0">
    <h2 id="c0" class="sr-only">About this estimate</h2>
    <p class="line" data-testid="perception-limit">
      A model’s estimate of how a recording may sound to listeners. People may
      hear it differently. It can’t determine your gender.
    </p>
    {#if view?.kind === 'estimate'}
      <div class="scale" data-testid="perception-scale">
        <HeardRange
          lanes={[{ range: view.heard }]}
          label={heardText(view.heard)}
        />
        <p class="line">The diamond marks this recording.</p>
        <p class="line">
          The line: where about 9 in 10 of your other recordings land.
        </p>
        <p class="line">The thick part: the middle half.</p>
        <p class="line">
          Near the ends: typical voices the model learned from. Not a share of
          listeners.
        </p>
      </div>
    {/if}
    <IconText as="p" class="test sm muted" icon={FlaskConical}>
      Uses labelled reference voices. Agreement with listeners is still being
      tested.
    </IconText>
  </Card>

  {#if view && view.kind === 'less'}
    <Card as="section" aria-labelledby="cl">
      <Heading size="sub" class="h" id="cl">No estimate: unusual recording</Heading>
      <ul class="unusual">
        {#each view.unusual as u (u.name)}
          <li>
            <b>{u.name}</b><span class="num">{u.text}</span
            ><span class="muted">{u.tag}</span>
          </li>
        {/each}
      </ul>
    </Card>
  {/if}

  {#if view?.kind === 'band' || view?.kind === 'noise' || view?.kind === 'vowels' || view?.kind === 'short'}
    {@const why = view.kind === 'short' ? TOO_SHORT : NO_ESTIMATE[view.kind]}
    <Card
      as="section"
      aria-labelledby="cb"
      data-testid="perception-{view.kind}"
    >
      <Heading size="sub" class="h" id="cb">No estimate: {why.title.toLowerCase()}</Heading>
      <p class="line">{why.text}</p>
    </Card>
  {/if}

  <Card as="section" aria-labelledby="c1">
    <Heading size="sub" class="h" id="c1">Seven cues</Heading>
    <div class="key">
      <IconText as="p" class="xs muted" icon={Info}
        >Noise band: a change between two recordings smaller than this is within
        noise.</IconText
      >
      <IconText as="p" class="xs muted" icon={FlaskConical}
        >Experimental: did not repeat closely enough in our test. Never used for
        progress.</IconText
      >
    </div>
    <Divided
      as="ul"
      aria-label="Cues"
      data-testid="perception-cues"
    >
      {#each cues as c (c.meta.id)}
        {@const Icon = CUE_ICON[c.meta.icon]}
        {@const exp = MEASURES[c.meta.id].noise.experimental}
        {@const noise = noiseFigure(c.meta.id, session?.result.cues)}
        <li class="qcue" data-testid="perception-cue-{c.meta.id}">
          <div class="qh">
            <IconBadge icon={Icon} name={c.meta.icon} tile="quiet" />
            <Heading level={3} size="item">{c.meta.name}</Heading>
            {#if exp}
              <Badge icon={FlaskConical}>Experimental</Badge>
            {/if}
            <span class="grow"></span>
            {#if c.missing}
              <IconText as="span" class="muted" strong icon={Minus}
                >Not measured</IconText
              >
            {:else if hasValues}
              <Answer size="sm" as="b" class="num">{c.text}</Answer>
            {/if}
          </div>
          <RangeBar
            range={c.range}
            rangeText={c.rangeText}
            value={c.value}
            text={c.text}
            name={c.meta.name}
          />
          <div class="pull">
            <span
              class="pa muted"
              title={PULL_WORDS[c.meta.pull]}
              role="img"
              aria-label={PULL_WORDS[c.meta.pull]}
            >
              {#if c.meta.pull === 1}
                <ArrowRight size={16} aria-hidden="true" />
              {:else}
                <Minus size={16} aria-hidden="true" />
              {/if}
            </span>
            <span class="xs muted"
              >{
                c.meta.pull === 1
                  ? 'higher → feminine'
                  : 'no steady direction'
              }</span
            >
            {#if hasValues && !c.missing}
              <span class="grow"></span>
              <span class="eff"
                ><PullBar dir={c.effect.dir} mag={c.effect.mag}
              /></span>
            {/if}
          </div>
          <Collapsible look="text" title="Details">
            <Facts
              rows={[
                ['What', c.meta.what],
                ...(noise ? [['Noise band', noise] as [string, string]] : []),
                ['Likely range', `${c.rangeText[0]} to ${c.rangeText[1]}`],
                ['Pull', PULL_WORDS[c.meta.pull]],
                ...(hasValues
                  ? [
                      [
                        'Here',
                        c.leftOut
                          ? LEFT_OUT_BAND
                          : c.missing
                            ? c.meta.missing
                            : effectWords(c.effect),
                      ] as [string, string],
                    ]
                  : []),
              ]}
            />
          </Collapsible>
        </li>
      {/each}
    </Divided>
    <p class="xs muted foot">
      Likely range: middle 90 % of the model’s reference voices. Dark mark: this
      recording.
    </p>
  </Card>

  <Card as="section" aria-labelledby="c2">
    <Heading size="sub" class="h" id="c2">Limits</Heading>
    <div class="limits">
      <ul class="sm" aria-label="Works best with">
        <IconText as="li" tone="ok" icon={Check}>English, read aloud</IconText>
        <IconText as="li" tone="ok" icon={Check}
          >{MIN_VOICED_S} s or more of voice</IconText
        >
        <IconText as="li" tone="ok" icon={Check}
          >Quiet room, mic a hand away</IconText
        >
      </ul>
      <ul class="sm" aria-label="Cannot">
        <IconText as="li" tone="muted" icon={X}>Tell anyone’s gender</IconText>
        <IconText as="li" tone="muted" icon={X}
          >Say how one listener hears you</IconText
        >
        <IconText as="li" tone="muted" icon={X}
          >Compare different microphones</IconText
        >
        <IconText as="li" tone="muted" icon={X}
          >Cover children, singing, whispering, other languages</IconText
        >
      </ul>
    </div>
    <p class="xs muted foot">Never changes goals or progress.</p>
  </Card>

  <Card as="section" aria-label="Evidence and settings">
    <div class="row">
      <Button
        variant="secondary"
        icon={Gauge}
        href="#/accuracy/heard-as"
        data-testid="perception-accuracy-link"
        >How accurate is it?</Button
      >
      <span class="grow"></span>
      {#if perception.setting === 'on'}
        <Button
          variant="secondary"
          icon={EyeOff}
          onclick={() => (confirmOpen = true)}
          data-testid="perception-hide"
          >Hide for good…</Button
        >
      {/if}
    </div>
  </Card>
</div>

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
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    max-width: 860px;
    width: 100%;
    margin: 0 auto;
  }
  .sub {
    margin: calc(var(--sp-3) * -1) 0 0;
  }
  .page :global(.heading.h) {
    margin: 0 0 var(--sp-3);
  }
  .scale {
    display: grid;
    gap: var(--sp-4);
    margin: var(--sp-4) 0 var(--sp-2);
  }
  .line {
    margin: 0;
    max-width: var(--measure);
  }
  .page :global(.test) {
    margin: var(--sp-2) 0 0;
  }
  .key {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    margin: 0 0 var(--sp-4);
  }
  .key :global(p) {
    margin: 0;
  }
  .qcue {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-4) 0;
  }
  .qcue:first-child {
    padding-top: 0;
  }
  .qh {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    flex-wrap: wrap;
  }
  .grow {
    flex: 1;
  }
  .pull {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2);
  }
  .pa {
    display: grid;
  }
  .eff {
    width: 140px;
  }
  .foot {
    margin: var(--sp-3) 0 0;
  }
  .unusual {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .unusual li {
    display: flex;
    gap: var(--sp-3);
    align-items: baseline;
    flex-wrap: wrap;
  }
  .limits {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--sp-5);
  }
  .limits ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  @media (max-width: 899px) {
    .limits {
      grid-template-columns: 1fr;
    }
  }
</style>
