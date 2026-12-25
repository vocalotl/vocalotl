<script lang="ts">
  import { UNITS } from '../lib/measures';
  import { resPct } from '../lib/resonance';
  // The Map's List view: the voices closest to you with the difference on each axis and its 95% range, clip or no clip, the
  // dataset, and the gender label only when labels are on. A table on a wide screen, a list on a phone.
  // Mockup: docs/design/mockups/map-free.html (?v=list).
  import Star from '@lucide/svelte/icons/star';
  import Locate from '@lucide/svelte/icons/locate-fixed';
  import Volume2 from '@lucide/svelte/icons/volume-2';
  import VolumeX from '@lucide/svelte/icons/volume-x';
  import ClipButton from './ClipButton.svelte';
  import HeardRange from '../design/HeardRange.svelte';
  import Ear from '@lucide/svelte/icons/ear';
  import CircleHelp from '@lucide/svelte/icons/circle-help';
  import {
    heardOf,
    heardText,
    rangeTitle,
    type HeardTable,
  } from '../lib/heard';
  import { NO_ESTIMATE, type YourHeard } from '../lib/perception';
  import IconButton from '../design/IconButton.svelte';
  import Card from '../design/Card.svelte';
  import CardHead from '../design/CardHead.svelte';
  import DataTable from '../design/DataTable.svelte';
  import Mark from '../design/Mark.svelte';
  import Row from '../design/Row.svelte';
  import { closestList } from '../lib/maplist';
  import type { MapUser } from '../lib/mapgeom';
  import type { Reference } from '../lib/reference';
  import { media } from '../lib/media.svelte';

  let {
    reference,
    mask,
    user,
    favs,
    canFav,
    labels,
    heard = undefined,
    you = undefined,
    onfav,
    onshow,
  }: {
    reference: Reference;
    mask: boolean[];
    user?: MapUser;
    favs: ReadonlySet<string>;
    /** There is a goal to hold favourites. */
    canFav: boolean;
    labels: boolean;
    /** How the voices may be heard; absent when the estimate is hidden. */
    heard?: HeardTable;
    /** Your own result (only while the estimate is shown everywhere), null when less certain. */
    you?: YourHeard;
    onfav: (clip: string) => void;
    onshow: (i: number) => void;
  } = $props();

  let root = $state<HTMLElement>();
  /** Focus goes back to the row voice `i` was opened from, or to the list's heading when it has no row. */
  export function focusVoice(i: number) {
    (
      root?.querySelector<HTMLElement>(`[data-show="${i}"]`) ??
      root?.querySelector<HTMLElement>('h2')
    )?.focus();
  }

  const anchor = $derived(
    user ?? {
      id: undefined,
      date: undefined,
      f0: [...reference.f0].sort((a, b) => a - b)[reference.n >> 1] ?? 180,
      scale: [...reference.scale].sort((a, b) => a - b)[reference.n >> 1] ?? 1,
      f0Ci: null,
      ci: null,
    },
  );
  const rows = $derived(
    closestList(
      reference,
      mask,
      anchor as Parameters<typeof closestList>[2],
      media.compact ? 6 : 10,
    ),
  );
  // The table (map-free-list-1440) only where it fits. A card narrower than the table's own width, such as
  // the map page next to its inspector, shows the row list instead of clipping the right columns.
  let cardW = $state(0);
  let need = $state(0);
  let tbl = $state<HTMLTableElement>();
  const table = $derived(!media.compact && cardW >= need);
  $effect(() => {
    void [labels, !!user, res, canFav, !!heard, you];
    need = 0;
  });
  $effect(() => {
    if (tbl && table && tbl.scrollWidth > cardW + 1) need = tbl.scrollWidth;
  });
  // false where the page rejects your resonance: nothing of yours to print beside the others' or to differ from
  const res = $derived(!!user && Number.isFinite(user.scale));
  const sg = (v: number, d: number) => {
    const r = Number(v.toFixed(d));
    return r === 0
      ? (0).toFixed(d)
      : `${r < 0 ? '−' : '+'}${Math.abs(r).toFixed(d)}`;
  };
</script>

{#snippet less()}
  <span class="less xs"
    ><CircleHelp size={16} aria-hidden="true" />Less certain</span
  >
{/snippet}

<!-- No words beside the bars: a screen reader hears them instead. -->
{#snippet heardCell(i: number)}
  {@const h = heardOf(heard, i) ?? null}
  {#if h}
    <span class="sr-only"
      >Heard as: {rangeTitle(h)}. {heardText(h, 'This voice')}</span
    >
    <div class="bar">
      <HeardRange small ends="none" lanes={[{ range: h, voice: true }]} />
    </div>
  {:else}
    <span class="sr-only">Heard as:</span> {@render less()}
  {/if}
{/snippet}

<!-- your own, on the same scale; the two ends are named under it -->
{#snippet youCell()}
  {#if typeof you === 'string'}
    <span class="sr-only">Heard as: {NO_ESTIMATE[you].text}</span>
    <span class="less xs" aria-hidden="true" data-testid="you-{you}"
      ><CircleHelp size={16} />{NO_ESTIMATE[you].title}</span
    >
  {:else if you}
    <span class="sr-only">Heard as: {rangeTitle(you)}. {heardText(you)}</span>
    <div class="bar">
      <HeardRange small ends="two" lanes={[{ range: you }]} />
    </div>
  {:else if you === null}
    <span class="sr-only">Heard as:</span> {@render less()}
  {/if}
{/snippet}

<!-- without your bar the ends are named under the key -->
{#snippet key()}
  {#if heard}
    <div class="keys">
      {#if !you || typeof you === 'string'}
        <span class="xs muted" aria-hidden="true">Masculine ↔ Feminine</span>
      {/if}
    </div>
  {/if}
{/snippet}

<div bind:this={root} bind:clientWidth={cardW}>
  <Card as="section" pad="none" aria-labelledby="lt" data-testid="map-list">
    <div class="head">
      <CardHead
        id="lt"
        tabindex={-1}
        title={user ? 'Closest to you' : 'Typical voices'}
        gap={0}
      >
        <span class="xs muted"
          >{mask.filter(Boolean).length.toLocaleString('en')} voices</span
        >
        {@render key()}
      </CardHead>
    </div>
    {#if rows.length === 0}
      <p class="sm muted pad">No voices match these filters.</p>
    {:else if table}
      <DataTable bind:el={tbl}>
        <caption class="sr-only">
          Comparison voices{
          user ? ' closest to you' : ''
          }, with the difference from you and its 95% range
        </caption>
        <thead>
          <tr>
            {#if canFav}
              <th scope="col"><span class="sr-only">Favourite</span></th>
            {/if}
            <th scope="col">Play</th>
            <th scope="col" class="r">Pitch</th>
            <th scope="col" class="r">Resonance</th>
            {#if user}
              <th scope="col" class="wrap">Pitch vs you</th>
              {#if res}
                <th scope="col" class="wrap">Resonance vs you</th>
              {/if}
            {/if}
            {#if heard}
              <th scope="col">Heard as</th>
            {/if}
            <th scope="col">Clip</th>
            {#if labels}
              <th scope="col">Label</th>
            {/if}
            <th scope="col">Dataset</th>
            <th scope="col"><span class="sr-only">Show on map</span></th>
          </tr>
        </thead>
        <tbody>
          {#if user}
            <tr data-testid="list-you">
              {#if canFav}
                <td></td>
              {/if}
              <td>
                <span class="youm"><Mark kind="you" /></span>
              </td>
              <td class="r">
                <b>{user.f0.toFixed(0)}</b> Hz
              </td>
              <td class="r">
                {#if res}
                  <b>{resPct(user.scale)}</b> %
                {:else}
                  <span class="sr-only">Not compared</span
                  ><span aria-hidden="true">–</span>
                {/if}
              </td>
              <td colspan={res ? 2 : 1}><b>You</b></td>
              {#if heard}
                <td class="hd">{@render youCell()}</td>
              {/if}
              <td></td>
              {#if labels}
                <td></td>
              {/if}
              <td></td>
              <td></td>
            </tr>
          {/if}
          {#each rows as r (r.i)}
            <tr data-testid="list-row">
              {#if canFav}
                <td>
                  <IconButton
                    icon={Star}
                    fill
                    label={
                      favs.has(r.clip)
                        ? 'Remove from favourites'
                        : 'Add to favourites'
                    }
                    aria-pressed={favs.has(r.clip)}
                    disabled={!r.clip}
                    onclick={() => onfav(r.clip)}
                  />
                </td>
              {/if}
              <td>
                {#if r.clip}
                  <ClipButton
                    clip={r.clip}
                    what="{r.f0.toFixed(0)} Hz, resonance {resPct(r.scale)} %"
                  />
                {:else}
                  <span class="sr-only">No clip</span>
                {/if}
              </td>
              <td class="r">
                <b>{r.f0.toFixed(0)}</b> Hz
              </td>
              <td class="r">
                <b>{resPct(r.scale)}</b> %
              </td>
              {#if user}
                <td>
                  <b>{sg(r.st[0], 1)}</b>
                  <span class="muted"
                    >{sg(r.st[1], 1)} to {sg(r.st[2], 1)} {UNITS.st.short}</span
                  >
                </td>
                {#if r.sc}
                  <td>
                    <b>{sg(r.sc[0] * 100, 0)}</b>
                    <span class="muted"
                      >{sg(r.sc[1] * 100, 0)} to
                      {sg(r.sc[2] * 100, 0)} pts</span
                    >
                  </td>
                {/if}
              {/if}
              {#if heard}
                <td class="hd">{@render heardCell(r.i)}</td>
              {/if}
              <td>
                <span class="aud muted">
                  {#if r.clip}
                    <Volume2 size={16} aria-hidden="true" />{
                      r.dur ? `${r.dur.toFixed(1)} s` : 'Clip'
                    }
                  {:else}
                    <VolumeX size={16} aria-hidden="true" />No clip
                  {/if}
                </span>
              </td>
              {#if labels}
                <td>{r.label}</td>
              {/if}
              <td class="muted">{r.corpus}</td>
              <td>
                <IconButton
                  icon={Locate}
                  label="Show {r.f0.toFixed(0)} Hz, resonance {resPct(r.scale)} % on the map"
                  data-show={r.i}
                  onclick={() => onshow(r.i)}
                />
              </td>
            </tr>
          {/each}
        </tbody>
      </DataTable>
    {:else}
      <ul class="vrows">
        {#if user}
          <Row as="li" short flush data-testid="list-you">
            {#snippet picture()}
              <span class="start">
                <span class="youm"><Mark kind="you" /></span>
              </span>
            {/snippet}
            {#snippet words()}
              <b class="num"
                >You
                <span class="xs muted nw"
                  >{user.f0.toFixed(0)} Hz{
                  res ? ` · ${resPct(user.scale)} %` : ''}</span
                ></b
              >
              {#if heard && you !== undefined}
                <div class="hline top">
                  <span class="hic muted"
                    ><Ear size={16} aria-hidden="true"
                  /></span>
                  <div class="g">{@render youCell()}</div>
                </div>
              {/if}
            {/snippet}
            <span class="gap"></span>
          </Row>
        {/if}
        {#each rows as r (r.i)}
          <Row as="li" short flush data-testid="list-row">
            {#snippet picture()}
              <span class="start">
                {#if r.clip}
                  <ClipButton
                    clip={r.clip}
                    what="{r.f0.toFixed(0)} Hz, resonance {resPct(r.scale)} %"
                  />
                {:else}
                  <span class="noclip muted" aria-hidden="true"
                    ><VolumeX size={20}
                  /></span>
                {/if}
              </span>
            {/snippet}
            {#snippet words()}
              <b class="num"
                ><span class="nw"
                  >{r.f0.toFixed(0)} Hz · {resPct(r.scale)} %</span
                >
                {#if labels}
                  <span class="xs muted">{r.label}</span>
                {/if}
              </b>
              {#if user}
                <div class="xs num">
                  Pitch <b>{sg(r.st[0], 1)}</b>
                  <span class="muted nw"
                    >{sg(r.st[1], 1)} to {sg(r.st[2], 1)} {UNITS.st.short}</span
                  >
                </div>
                {#if r.sc}
                  <div class="xs num">
                    Resonance <b>{sg(r.sc[0] * 100, 0)}</b>
                    <span class="muted nw"
                      >{sg(r.sc[1] * 100, 0)} to
                      {sg(r.sc[2] * 100, 0)} pts</span
                    >
                  </div>
                {/if}
              {/if}
              {#if heard}
                <div class="hline">
                  <span class="hic muted"
                    ><Ear size={16} aria-hidden="true"
                  /></span>
                  <div class="g">{@render heardCell(r.i)}</div>
                </div>
              {/if}
              <div class="xs muted">
                {
                  r.clip
                    ? r.dur
                      ? `${r.dur.toFixed(1)} s clip`
                      : 'Clip'
                    : 'No clip'
                }
                · {r.corpus}
              </div>
            {/snippet}
            <div class="acts">
              {#if canFav}
                <IconButton
                  icon={Star}
                  fill
                  label={
                    favs.has(r.clip)
                      ? 'Remove from favourites'
                      : 'Add to favourites'
                  }
                  aria-pressed={favs.has(r.clip)}
                  disabled={!r.clip}
                  onclick={() => onfav(r.clip)}
                />
              {/if}
              <IconButton
                icon={Locate}
                label="Show {r.f0.toFixed(0)} Hz, resonance {resPct(r.scale)} % on the map"
                data-show={r.i}
                onclick={() => onshow(r.i)}
              />
            </div>
          </Row>
        {/each}
      </ul>
    {/if}
  </Card>
</div>

<style>
  .head {
    display: flex;
    flex-direction: column;
    padding: var(--sp-4) var(--sp-5) var(--sp-2);
  }
  .pad {
    padding: 0 var(--sp-5) var(--sp-4);
  }
  .aud {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
  }
  .vrows {
    container-type: inline-size;
    list-style: none;
    margin: 0;
    padding: 0 var(--sp-2) var(--sp-2);
  }
  .nw {
    white-space: nowrap;
  }
  /* Favourite and show-on-map stacked in one column so the text keeps the row's width (map-free-list-390). */
  .acts {
    display: flex;
    flex-direction: column;
    flex: none;
  }
  .noclip,
  .youm {
    display: grid;
    place-items: center;
    flex: none;
    width: var(--touch);
    height: var(--touch);
  }
  .keys {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    margin-left: auto;
  }
  .hd .bar {
    width: 140px;
  }
  .hline {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
  }
  /* the two words under your bar do not centre the ear on them */
  .hline.top {
    align-items: flex-start;
  }
  .g {
    flex: 1;
    min-width: 0;
    max-width: 260px;
  }
  .less {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-icon);
    min-height: 20px;
  }
  .gap {
    display: block;
    width: var(--touch);
  }
  .hic {
    display: grid;
  }
  .start {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--sp-icon);
  }
</style>
