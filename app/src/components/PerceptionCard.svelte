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
  import Badge from '../design/Badge.svelte';
  import Button from '../design/Button.svelte';
  import Card from '../design/Card.svelte';
  import Answer from '../design/Answer.svelte';
  import CardHead from '../design/CardHead.svelte';
  import Checks from '../design/Checks.svelte';
  import Divided from '../design/Divided.svelte';
  import Heading from '../design/Heading.svelte';
  import IconBadge from '../design/IconBadge.svelte';
  import IconText from '../design/IconText.svelte';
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

  const BIG = 56; // the picture of a card that has no estimate, or asks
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
  <CardHead icon={Ear} title="Heard as" id="ph" gap={0} under>
    <Badge icon={FlaskConical}>Experimental</Badge>
    {#snippet end()}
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
    {/snippet}
  </CardHead>
{/snippet}

{#snippet cuerow(c: CueView)}
  {@const Icon = CUE_ICON[c.meta.icon]}
  <li class="cuerow" data-testid="perception-cue">
    <span class="nm"
      ><IconBadge icon={Icon} name={c.meta.icon} tile="quiet" />
      <span
        ><b>{c.meta.name}</b
        ><span class="val sm muted num">{c.text}</span></span
      ></span
    >
    <PullBar dir={c.effect.dir} mag={c.effect.mag} />
    <span class="arrow muted" aria-hidden="true">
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
      <IconBadge icon={Ear} name="ear" size={BIG} />
      <div class="inv">
        <Heading id="ph">See how you may sound?</Heading>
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
        <Answer role="status" data-testid="perception-answer">{v.title}</Answer>
        <div>
          <HeardRange lanes={[{ range: v.heard }]} label={heardText(v.heard)} />
        </div>
        <div class="cuelist">
          <Divided as="ul" aria-label="Cues that moved it most">
            {#each v.top as c (c.meta.id)}
              {@render cuerow(c)}
            {/each}
          </Divided>
        </div>
        {@const gone = v.missing.filter((c) => !c.leftOut)}
        {#if gone.length}
          <IconText
            as="p"
            class="sm muted"
            icon={Minus}
            data-testid="perception-missing"
          >
            {gone.map((c) => c.meta.name).join(', ')}: not measured
          </IconText>
        {/if}
        {#each v.missing.filter((c) => c.leftOut) as c (c.meta.id)}
          <IconText
            as="p"
            class="sm muted"
            icon={Minus}
            data-testid="perception-left-out"
          >
            {c.meta.name}. {LEFT_OUT_BAND}
          </IconText>
        {/each}
        <div class="foot">
          <Button href={whyHref} icon={ListChecks} data-testid="perception-why"
            >Cues and evidence</Button
          >
          <span class="xs muted">Not your gender.</span>
        </div>
      {:else if v.kind === 'less'}
        <div class="lessrow">
          <IconBadge
            icon={CircleHelp}
            name="circle-help"
            size={BIG}
            tone="warn"
          />
          <Answer role="status" data-testid="perception-answer"
            >Less certain</Answer
          >
        </div>
        {#if v.unusual.length}
          <Divided as="ul" aria-label="Unusual cues">
            {#each v.unusual as u (u.name)}
              <li class="cuerow two">
                <span class="nm"
                  ><b>{u.name}</b
                  ><span class="val sm muted num">{u.text}</span></span
                ><span class="sm muted">{u.tag}</span>
              </li>
            {/each}
          </Divided>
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
          <IconBadge
            icon={short ? Hourglass : AudioWaveform}
            name={short ? 'hourglass' : 'audio-waveform'}
            size={BIG}
            tone="warn"
          />
          <Answer role="status" data-testid="perception-answer">
            {#if none}
              {none.title}
            {:else}
              {short ? TOO_SHORT.title : 'Too noisy'}
            {/if}
          </Answer>
        </div>
        <Checks
          label="What was checked"
          rows={[
            {
              ok: v.voicedS >= MIN_VOICED_S,
              label: 'Voiced speech',
              value: `${(v.voicedS || 0).toFixed(1)} s`,
            },
            {
              ok: tile('level')?.status !== 'warn',
              label: 'Volume',
              value:
                tile('level')?.status === 'warn'
                  ? (tile('level')?.value ?? '')
                  : 'Fine',
            },
            {
              ok: !noisy,
              label: 'Noise',
              value: noisy ? `${Math.floor(snr!)} dB` : 'Fine',
            },
            {
              ok: !band && tile('band')?.status !== 'warn',
              label: 'High sounds',
              value: band
                ? 'missing'
                : tile('band')?.status === 'warn'
                  ? (tile('band')?.value ?? '')
                  : 'Fine',
            },
            ...(heardUse(session.result).vowelsShort
              ? [
                  {
                    ok: false,
                    label: 'Clear vowels',
                    value: `${session.result.passage.vowelTokens}`,
                  },
                ]
              : []),
          ]}
        />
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
  .perc :global(.card-head h2) {
    white-space: nowrap;
  }
  /* the spacer needs no gap of its own: it takes up what is free anyway, and a narrow card needs the 8 px */
  .perc :global(.card-head > .spacer) {
    margin-left: calc(-1 * var(--sp-2));
  }
  /* the menu button reaches into the card's padding, so the head stays as tall as its words */
  .more {
    display: grid;
    margin: calc(-1 * var(--sp-icon)) calc(-1 * var(--sp-2))
      calc(-1 * var(--sp-icon)) 0;
  }
  .lessrow {
    display: flex;
    align-items: center;
    gap: var(--sp-4);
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
    container-type: inline-size;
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
  .nm {
    display: flex;
    gap: var(--sp-3);
    align-items: center;
    min-width: 0;
  }
  .nm b,
  .val {
    display: block;
  }
  .arrow {
    display: grid;
  }
  .foot {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    flex-wrap: wrap;
  }
  @media (max-width: 639px) {
    .invite {
      flex-direction: column;
    }
    .cuerow {
      grid-template-columns: minmax(min-content, 1fr) minmax(40px, 110px) 20px; /* the name keeps its longest word; the bar gives way */
      gap: var(--sp-3);
    }
  }
  /* large text on a phone: the name takes its own line, the bar and arrow the next */
  @container (max-width: 12rem) {
    .cuerow:not(.two) {
      grid-template-columns: minmax(0, 1fr) 24px;
      row-gap: var(--sp-2);
    }
    .cuerow:not(.two) .nm {
      grid-column: 1 / -1;
    }
  }
</style>
