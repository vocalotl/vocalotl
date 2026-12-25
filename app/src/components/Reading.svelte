<script lang="ts">
  // Focus-mode reading (design: docs/design/mockups/reading.html): the passage on screen and a dock with the
  // record or stop button (its ring fills as the take runs, against the expected reading time), the timer, the live
  // level and "again". The passage is not highlighted as it is read: that needs live alignment, which the
  // capture pipeline does not do (the aligner runs on the finished take).
  import Square from '@lucide/svelte/icons/square';
  import Mic from '@lucide/svelte/icons/mic';
  import Repeat from '@lucide/svelte/icons/repeat';
  import EqualNot from '@lucide/svelte/icons/equal-not';
  import Info from '@lucide/svelte/icons/info';
  import Badge from '../design/Badge.svelte';
  import Button from '../design/Button.svelte';
  import Choice from '../design/Choice.svelte';
  import Dock from '../design/Dock.svelte';
  import Switch from '../design/Switch.svelte';
  import IconButton from '../design/IconButton.svelte';
  import LevelMeter from '../design/LevelMeter.svelte';
  import Passage from '../design/Passage.svelte';
  import Timer from '../design/Timer.svelte';
  import { clock, ZONE_LABEL, type Zone } from '../lib/level';
  import {
    PASSAGES,
    passageCounts,
    passageInfo,
    type PassageId,
  } from '../lib/passages';
  import PassageMark from '../design/PassageMark.svelte';

  let {
    text,
    passage = $bindable('rainbow'),
    counts = passageCounts([]),
    sayOnce = false,
    recording,
    elapsed,
    expected,
    pos,
    zone,
    saveSession = $bindable(true),
    locked = false,
    cue = false,
    onstart,
    onstop,
    onagain,
  }: {
    text: string;
    /** The text to read (`lib/passages.ts`). Chosen on the tiles above the text while nothing is recording. */
    passage?: PassageId;
    /** Your sessions per text: the dots under each tile. */
    counts?: Record<PassageId, number>;
    /** A text other than your usual one is chosen and you have sessions of another: say once that it is compared only with itself. */
    sayOnce?: boolean;
    recording: boolean;
    elapsed: number;
    expected: number;
    pos: number;
    zone: Zone | null;
    /** This session is stored as the settings say (on), or nothing of it is written (off). */
    saveSession?: boolean;
    /** Both Keep recordings and Keep progress are off: there is nothing to save. */
    locked?: boolean;
    /** Live or a goal screen led back here while recording: Stop is pointed out. */
    cue?: boolean;
    onstart: () => void;
    onstop: () => void;
    onagain: () => void;
  } = $props();

  const frac = $derived(
    recording ? Math.min(1, elapsed / Math.max(1, expected)) : 0,
  );
  const left = $derived(Math.max(0, expected - elapsed));
  const note = $derived(
    cue
      ? 'Stop first'
      : !recording
        ? `about ${clock(expected)}`
        : left > 0
          ? `about ${clock(left)} left`
          : 'You can take more time',
  );
  // For screen readers: the time every 15 s, not every tick.
  const spoken = $derived(
    recording
      ? `Recording, ${Math.floor(elapsed / 15) * 15} seconds`
      : 'Ready to record',
  );
</script>

{#snippet save()}
  <div class="t">
    <b id="sc-save">Save this session</b>
    {#if locked}
      <span id="sc-why" class="small muted"
        >Turn on Keep recordings or Keep progress in Settings.</span
      >
    {/if}
  </div>
  <Switch
    checked={locked ? false : saveSession}
    onCheckedChange={(v: boolean) => (saveSession = v)}
    labelledby="sc-save"
    disabled={locked}
    aria-describedby={locked ? 'sc-why' : undefined}
    data-testid="save-session"
  />
{/snippet}

<div class="reading">
  <h1 class="sr-only" tabindex="-1" data-autofocus-reading>
    Read the passage aloud
  </h1>
  <div class="chips">
    {#if recording}
      <Badge large kind="record">Recording</Badge>
      <Badge large>
        {#snippet picture()}
          <PassageMark id={passage} size={20} />
        {/snippet}
        {passageInfo(passage).name}
      </Badge>
    {:else}
      <Badge large>Ready</Badge>
    {/if}
    <Badge large icon={Info} class="desk"
      >Read at your normal speed and voice</Badge
    >
  </div>
  {#if !recording}
    <div class="picker">
      <Choice
        look="tile"
        aria-label="Text to read"
        data-testid="picker"
        options={PASSAGES.map((p) => ({
          id: p.id,
          name: p.name,
          label: `${p.name}, ${counts[p.id]} ${counts[p.id] === 1 ? 'session' : 'sessions'}`,
          testid: `pick-${p.id}`,
          count: counts[p.id],
        }))}
        value={passage}
        onpick={(id) => (passage = id)}
      >
        {#snippet picture(p, on)}
          <PassageMark id={p.id} large plain={on} />
        {/snippet}
      </Choice>
    </div>
    {#if sayOnce}
      <div class="newnote" data-testid="compared-only">
        <Badge large kind="warn" icon={EqualNot}
          >Compared only with {passageInfo(passage).name}</Badge
        >
      </div>
    {/if}
  {/if}
  <Passage data-testid="passage">{text}</Passage>
</div>

<p class="sr-only" role="status">
  {cue ? 'Still recording. Stop first.' : spoken}
</p>
<Dock label="Recording controls" above={recording ? undefined : save} tight>
  {#if recording}
    <Button
      variant="record"
      icon={Square}
      progress={frac}
      {cue}
      onclick={onstop}
      data-testid="stop-reading"
      data-autofocus
      >Stop and measure</Button
    >
  {:else}
    <Button
      variant="record"
      icon={Mic}
      onclick={onstart}
      data-testid="start-reading"
      data-autofocus
      >Start recording</Button
    >
  {/if}
  <Timer time={clock(elapsed)} {note} strong={cue} />
  <div class="lv">
    <LevelMeter
      level={recording ? pos : 0}
      zone={zone ?? 'good'}
      thin
      label="Input level"
      caption="Level"
      word={recording && zone ? ZONE_LABEL[zone] : undefined}
    />
  </div>
  <IconButton
    icon={Repeat}
    label="Again"
    onclick={onagain}
    disabled={!recording}
    data-testid="read-again"
  />
</Dock>

<style>
  .reading {
    display: flex;
    flex-direction: column;
    gap: var(--sp-6);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--sp-2);
  }
  /* The picker: one tile per text; dots = your sessions with it (docs/design/mockups/passage-pick.html). */
  .picker {
    max-width: var(--measure);
    margin: 0 auto var(--sp-4);
    width: 100%;
  }
  .newnote {
    display: flex;
    justify-content: center;
    margin: 0 auto var(--sp-4);
  }
  .t {
    flex: 1;
    min-width: 0;
  }
  .t span {
    display: block;
  }
  .lv {
    flex: 1;
  }
  @media (max-width: 639px) {
    .chips :global(.desk) {
      display: none;
    }
  }
</style>
