<script lang="ts">
  // Component gallery (route #/gallery, development only, not in the navigation): every primitive of src/design in
  // every variant and state, without app data. e2e/gallery.spec.ts checks it with axe and forces hover, focus and press;
  // e2e/visual.spec.ts compares its pictures. A variant that is added to a primitive and not here fails the type check
  // (the `Record`s below); a primitive that is missing fails design/primitives.test.ts.
  import type { ComponentProps } from 'svelte';
  import type { Option as ChoiceOption } from '../design/Choice.svelte';
  import Star from '@lucide/svelte/icons/star';
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import ActionMenu from '../design/ActionMenu.svelte';
  import AppNav from '../design/AppNav.svelte';
  import Axis from '../design/Axis.svelte';
  import Answer from '../design/Answer.svelte';
  import BarList from '../design/BarList.svelte';
  import Checks from '../design/Checks.svelte';
  import Facts from '../design/Facts.svelte';
  import ProgressBar from '../design/ProgressBar.svelte';
  import VerdictMark from '../design/VerdictMark.svelte';
  import ChanceRuler from '../design/ChanceRuler.svelte';
  import DotCount from '../design/DotCount.svelte';
  import Heading from '../design/Heading.svelte';
  import IconText from '../design/IconText.svelte';
  import BandDefs from '../design/BandDefs.svelte';
  import Peaks from '../design/Peaks.svelte';
  import PlotPart from '../design/PlotPart.svelte';
  import Cover from '../design/Cover.svelte';
  import DataTable from '../design/DataTable.svelte';
  import SidePanel from '../design/SidePanel.svelte';
  import Trace from '../design/Trace.svelte';
  import Badge from '../design/Badge.svelte';
  import Button from '../design/Button.svelte';
  import Square from '@lucide/svelte/icons/square';
  import Mic from '@lucide/svelte/icons/mic';
  import Card from '../design/Card.svelte';
  import CardHead from '../design/CardHead.svelte';
  import Chip from '../design/Chip.svelte';
  import Choice from '../design/Choice.svelte';
  import Collapsible from '../design/Collapsible.svelte';
  import ConfirmDialog from '../design/ConfirmDialog.svelte';
  import Dialog from '../design/Dialog.svelte';
  import Divided from '../design/Divided.svelte';
  import Dock from '../design/Dock.svelte';
  import Empty from '../design/Empty.svelte';
  import Field from '../design/Field.svelte';
  import FileButton from '../design/FileButton.svelte';
  import FirstNext from '../design/FirstNext.svelte';
  import Hero from '../design/Hero.svelte';
  import FitHeadings from '../design/FitHeadings.svelte';
  import FocusHeader from '../design/FocusHeader.svelte';
  import GroupMark from '../design/GroupMark.svelte';
  import HeardRange from '../design/HeardRange.svelte';
  import IconBadge from '../design/IconBadge.svelte';
  import IconButton from '../design/IconButton.svelte';
  import Legend from '../design/Legend.svelte';
  import LevelMeter from '../design/LevelMeter.svelte';
  import Mark from '../design/Mark.svelte';
  import MeasureRow from '../design/MeasureRow.svelte';
  import Metric from '../design/Metric.svelte';
  import MicPicker from '../design/MicPicker.svelte';
  import Notice from '../design/Notice.svelte';
  import Title from '../design/Title.svelte';
  import Timer from '../design/Timer.svelte';
  import Phases from '../design/Phases.svelte';
  import Passage from '../design/Passage.svelte';
  import Line from '../design/Line.svelte';
  import PassageMark from '../design/PassageMark.svelte';
  import NumberField from '../design/NumberField.svelte';
  import PageHead from '../design/PageHead.svelte';
  import PlayButton from '../design/PlayButton.svelte';
  import EqualNot from '@lucide/svelte/icons/equal-not';
  import CheckTiles from '../design/CheckTiles.svelte';
  import DayGrid from '../design/DayGrid.svelte';
  import Wave from '../design/Wave.svelte';
  import ChangeRow from '../design/ChangeRow.svelte';
  import NoiseBar from '../design/NoiseBar.svelte';
  import VoiceStrip from '../design/VoiceStrip.svelte';
  import LikelyRange from '../design/LikelyRange.svelte';
  import Compare from '../design/Compare.svelte';
  import CompareRow from '../design/CompareRow.svelte';
  import Note from '../design/Note.svelte';
  import Plot from '../design/Plot.svelte';
  import Range from '../design/Range.svelte';
  import RangeSlider from '../design/RangeSlider.svelte';
  import Row from '../design/Row.svelte';
  import Segmented from '../design/Segmented.svelte';
  import ShapeNames from '../design/ShapeNames.svelte';
  import Sheet from '../design/Sheet.svelte';
  import StartPicture from '../design/StartPicture.svelte';
  import Switch from '../design/Switch.svelte';
  import TargetBand from '../design/TargetBand.svelte';
  import TextLink from '../design/TextLink.svelte';
  import Tip from '../design/Tip.svelte';
  import Toast from '../design/Toast.svelte';
  import Trend from '../design/Trend.svelte';
  import TopBar from '../design/TopBar.svelte';
  import VoiceKey from '../design/VoiceKey.svelte';
  import VoiceRange from '../design/VoiceRange.svelte';
  import VoiceShapes from '../design/VoiceShapes.svelte';
  import ClipButton from './ClipButton.svelte';
  import type { PlaySource } from '../lib/player.svelte';
  import { PASSAGES } from '../lib/passages';

  /** Every value of a prop, with what the gallery shows for it. */
  type Every<Props, Name extends keyof Props, Shown = string> = Record<
    NonNullable<Props[Name]> & string,
    Shown
  >;
  const entries = <K extends string, V>(all: Record<K, V>) =>
    Object.entries(all) as [K, V][];

  const BUTTONS: Every<ComponentProps<typeof Button>, 'variant'> = {
    primary: 'Primary',
    secondary: 'Secondary',
    tonal: 'Tonal',
    ghost: 'Ghost',
    danger: 'Danger',
    'danger-outline': 'Danger outline',
    stop: 'Stop',
    record: 'Record',
    option: 'One of a list',
  };
  const SIZES: Every<ComponentProps<typeof Button>, 'size'> = {
    md: 'Medium',
    lg: 'Large',
  };
  const BADGES: Every<ComponentProps<typeof Badge>, 'kind'> = {
    neutral: 'Neutral',
    ok: 'Fine',
    warn: 'Note',
    danger: 'Problem',
    accent: 'Accent',
    record: 'Recording',
    muted: 'Muted',
  };
  const DISCLOSURES: Every<ComponentProps<typeof Chip>, 'tone'> = {
    ok: 'Fine',
    warn: 'Note',
    more: 'More',
    pick: 'Chosen: opens the screen that changes it',
  };
  const GROUPS: Every<ComponentProps<typeof GroupMark>, 'group'> = {
    female: 'Female',
    male: 'Male',
    you: 'You',
  };
  const ZONES: Every<ComponentProps<typeof LevelMeter>, 'zone', number> = {
    quiet: 0.2,
    'bit-quiet': 0.4,
    good: 0.7,
    'bit-loud': 0.9,
    loud: 1,
  };
  const METRICS: Every<ComponentProps<typeof Metric>, 'size'> = {
    lg: 'Large',
    md: 'Medium',
    live: 'Running',
  };
  const PADS: Every<ComponentProps<typeof Card>, 'pad'> = {
    normal: 'Normal',
    none: 'None: rows bring their own',
    row: 'Row',
    line: 'Line',
    even: 'Even',
    list: 'List',
    wide: 'Wide',
    tall: 'Tall',
    hero: 'Hero: the first card of Home',
  };
  const NOTICES: Every<ComponentProps<typeof Notice>, 'kind'> = {
    warn: 'Something to look at',
    info: 'Good to know',
    idle: 'Nothing to show yet',
  };
  /** Marks that only a chart draws. */
  const CHART_MARKS = {
    'you-label': 'You',
    'you-tall': 'You on a lane',
    dot: 'A vowel',
    'dot-off': 'A vowel past the scale',
    span: 'Range of voices',
    value: 'A value',
    favourite: 'A favourite voice',
    picked: 'The picked session',
    period: 'The first recordings',
  };
  const PICTURES: Every<ComponentProps<typeof StartPicture>, 'kind'> = {
    higher: 'Higher',
    lower: 'Lower',
    mix: 'A mix',
    custom: 'Custom',
  };
  let aim = $state('ignore');
  const AIMS = ['Ignore', 'Keep', 'Raise', 'Lower', 'Target'].map((label) => ({
    id: label.toLowerCase(),
    label,
  }));
  const MARKS: Record<
    Exclude<ComponentProps<typeof Mark>['kind'], keyof typeof CHART_MARKS>,
    string
  > = {
    you: 'You',
    female: 'Female',
    male: 'Male',
    'you-range': 'Your range',
    start: 'Start',
    'start-line': 'Start in a time chart',
    'start-bar': 'Start on a strip',
    session: 'Session and its range',
    inside: 'Inside the noise',
    outside: 'Outside it',
    'other-mic': 'Other microphone',
    'other-mic-session': 'Session with another microphone',
    'not-compared': 'Not compared',
    'noise-band': 'Noise',
    target: 'Target',
    'target-outline': 'Target on the map',
    voice: 'A voice with a letter',
    voices: 'Other voices',
    band: 'A target range',
    ambiguous: 'Heard as ambiguous',
  };
  const TARGETS: Every<ComponentProps<typeof TargetBand>, 'look'> = {
    band: 'To reach, on a strip',
    area: 'To reach, on a map',
    near: 'To stay near',
    toward: 'The way to go',
    'over-time': 'To reach, over time',
    usual: 'Your usual, on a lane',
    trace: 'Own range on a trace',
    'trace-preset': 'Reference range on a trace, chosen',
    'trace-side': 'Side of a start on a trace',
    lane: 'Own range on a dot lane',
    'lane-preset': 'Reference range on a dot lane',
    'lane-side': 'Side of a start on a dot lane',
    start: 'Start',
    strip: 'Own range on the target strip, movable',
    'strip-preset': 'Reference range on the strip, chosen',
    'strip-side': 'Side of a start on the strip',
    'strip-start': 'Start on the strip',
  };
  let range = $state({ lo: 180, hi: 220 });
  let single = $state(40);
  const AXIS: Every<ComponentProps<typeof Axis>, 'part'> = {
    grid: 'Gridline',
    rule: 'Gridline over time',
    track: 'Track',
    tick: '200',
    name: 'Pitch (Hz)',
    note: 'brighter',
    base: 'Base line',
    say: 'Speak',
  };
  const CHOICES: Every<
    ComponentProps<typeof Choice<ChoiceOption>>,
    'look',
    boolean
  > = { card: true, tile: true, preset: true, row: false };
  const CHOICE_OPTIONS: ChoiceOption[] = [
    { id: 'one', name: 'One', text: 'A line about it', hint: 'And a hint' },
    { id: 'two', name: 'Two', text: 'A line about it' },
    { id: 'three', name: 'Three' },
  ];
  const LINKS: Every<ComponentProps<typeof TextLink>, 'kind'> = {
    plain: 'Edit',
    back: 'Back',
    onward: 'Open',
    away: 'Source',
    inline: 'A link in a sentence',
  };
  const HEADINGS: Every<ComponentProps<typeof Heading>, 'size'> = {
    card: 'Head of a card',
    sub: 'Smaller head of a card',
    item: 'One thing in a card',
    minor: 'Above a few lines',
    group: 'Over a card of rows',
  };
  const ICON_TEXTS: Every<ComponentProps<typeof IconText>, 'size'> = {
    sm: 'Small',
    md: 'Medium',
    lg: 'Large',
  };
  const BARS = [
    { label: 'First', text: '4 %', value: 4 },
    { label: 'The weakest', text: '9 %', value: 9, weak: true },
  ];
  const MICS = [
    { id: 'a', label: 'Built-in microphone' },
    { id: 'b', label: 'A USB microphone with a long name (2 channels)' },
  ];
  const OPTIONS = [
    { id: 'one', label: 'One', icon: Star },
    { id: 'two', label: 'Two', icon: Star },
    { id: 'three', label: 'Three', icon: Star },
  ];
  const STEPS = ['Sound check', 'Read', 'Result'];
  const none = () => {};

  let segment = $state('two');
  let word = $state('');
  let lowest = $state(185);
  let sheet = $state(false);
  let typing = $state(false);
  let several = $state(false);
  let dialog = $state(false);
  let question = $state(false);

  /** A play source that stands still, so the ring can be seen without sound. */
  const still = (playing: boolean): PlaySource => ({
    current: playing ? 'x' : '',
    state: playing ? 'playing' : 'idle',
    active: () => playing,
    toggle: none,
    position: () => ({ t: 2.2, d: 5.5 }),
    progress: () => 0.4,
  });

  // made-up voices for the measurement pieces
  const bell = (at: number) =>
    Array.from({ length: 61 }, (_, i) => Math.exp(-(((i - at) / 8) ** 2)));
  const CURVES = {
    axis: [0, 60],
    F: bell(42),
    M: bell(18),
    all: bell(30),
  };
  const VOICE = [34, 38, 42, 46, 52];
  const YOU = [20, 24, 28, 32, 38];
  const TAKES = [
    { who: 'This voice', value: '192 Hz', range: '170 to 216' },
    { who: 'You', value: '148 Hz', range: '131 to 167' },
  ];
  const HEARD = { lo: 0.4, at: 0.8, hi: 1.2, mid: { lo: 0.6, hi: 1 } };
  const HEARD_YOU = { lo: -0.6, at: -0.2, hi: 0.3, mid: { lo: -0.4, hi: 0 } };
  const MARKS_WIDTH = 120;
  let measureOpen = $state(false);
  const BIG_BADGE = 56;
</script>

<div class="gallery" data-testid="gallery">
  <h1>Components and states</h1>

  <section aria-labelledby="g-button">
    <h2 id="g-button">Button</h2>
    {#each entries(SIZES) as [size, sizeName] (size)}
      {#each entries(BUTTONS).filter(([v]) => v !== 'record') as [variant, name] (variant)}
        <div class="line">
          <Button {variant} {size}>{name}</Button>
          <Button {variant} {size} icon={Star}>{sizeName}</Button>
          <Button {variant} {size} icon={Star} busy>Starting</Button>
          <Button {variant} {size} icon={Star} disabled>Disabled</Button>
          <Button {variant} {size} href="#/gallery">Link</Button>
        </div>
      {/each}
    {/each}
    <div class="line">
      <Button variant="record" icon={Mic}>Start recording</Button>
      <Button variant="record" icon={Square} progress={0.4}
        >Stop and measure</Button
      >
      <Button variant="record" icon={Square} progress={1} cue
        >{BUTTONS.record}, pointed at</Button
      >
      <Button variant="record" icon={Mic} disabled
        >{BUTTONS.record}, disabled</Button
      >
    </div>
  </section>

  <section aria-labelledby="g-iconbutton">
    <h2 id="g-iconbutton">IconButton</h2>
    <div class="line">
      <IconButton icon={Star} label="Plain" data-testid="tip" />
      <IconButton icon={Star} label="Plain, disabled" disabled />
      <IconButton icon={Star} label="Boxed" shortcut="+" boxed />
      <IconButton icon={Star} label="Boxed, disabled" boxed disabled />
      <IconButton icon={Star} label="Round" round />
      <IconButton icon={Star} label="Round, disabled" round disabled />
      <IconButton icon={Star} label="Link" href="#/gallery" />
      <IconButton icon={Star} label="Round link" round href="#/gallery" />
      <IconButton icon={Star} label="Tool with words" words="Tool" />
      <IconButton
        icon={Star}
        label="Tool, on"
        words="Tool, on"
        aria-pressed="true"
      />
    </div>
  </section>

  <section aria-labelledby="g-metric">
    <h2 id="g-metric">Metric</h2>
    {#each entries(METRICS) as [size, name] (size)}
      <Metric
        {size}
        label={name}
        icon={Star}
        value="192"
        unit="Hz"
        range="170–216 Hz"
        verdict={{ groups: ['female', 'male'], text: 'Both ranges' }}
      >
        {#snippet after()}
          <Badge>G3</Badge>
        {/snippet}
        {#snippet more()}
          <span>p90 230 Hz</span>
        {/snippet}
      </Metric>
      <Metric
        {size}
        label="{name}, not measured"
        unit="Hz"
        missing={{ headline: 'No pitch', line: 'Too little voice.' }}
      />
    {/each}
  </section>

  <section aria-labelledby="g-clipbutton">
    <h2 id="g-clipbutton">ClipButton</h2>
    <div class="line">
      <ClipButton clip="x" what="still" source={still(false)} />
      <ClipButton clip="x" what="playing" source={still(true)} />
    </div>
  </section>

  <section aria-labelledby="g-playbutton">
    <h2 id="g-playbutton">PlayButton, FileButton</h2>
    <div class="line">
      <PlayButton label="Play" on={false} onclick={none} />
      <PlayButton
        label="Stop"
        on
        progress={0.4}
        left="4 s left"
        onclick={none}
      />
      <PlayButton label="Play, failed" on={false} failed onclick={none} />
      <FileButton onfile={none} />
      <FileButton
        look="button"
        label="Import"
        testid="gallery-import"
        onfile={none}
      />
    </div>
  </section>

  <section aria-labelledby="g-passagemark">
    <h2 id="g-passagemark">PassageMark</h2>
    <p class="line">
      {#each PASSAGES as p (p.id)}
        <PassageMark id={p.id} />
        <PassageMark id={p.id} size={24} label={p.name} />
        <PassageMark id={p.id} large plain />
      {/each}
    </p>
  </section>

  <section aria-labelledby="g-recording">
    <h2 id="g-recording">Line, Passage, Phases, Timer, Title</h2>
    <Line icon={Star}>Saved to this browser.</Line>
    <Line icon={Star} warn>Waiting to upload.</Line>
    <Passage>When the sunlight strikes raindrops in the air.</Passage>
    <Phases
      phases={[
        { name: 'Done', icon: Star },
        { name: 'Running', icon: Star },
        { name: 'Next', icon: Star },
      ]}
      current={1}
      fraction={0.4}
    />
    <Timer time="0:12" note="about 0:30 left" />
    <Timer time="0:12" note="Stop first" strong />
    <Title size="hero">Hero</Title>
    <Title size="page">Page</Title>
    <Title size="card">Card</Title>
    <Title size="section">Section</Title>
  </section>

  <section aria-labelledby="g-choice">
    <h2 id="g-choice">Choice</h2>
    {#each entries(CHOICES) as [look, pictures] (look)}
      <Choice
        {look}
        aria-label="Choice, {look}"
        options={CHOICE_OPTIONS}
        value={segment}
        onpick={(id) => (segment = id)}
        picture={pictures ? star : undefined}
      />
    {/each}
    <Choice
      look="card"
      aria-label="Choice, disabled"
      disabled
      options={[
        { id: 'here', name: 'Chosen' },
        { id: 'there', name: 'Not chosen', heading: 'A group' },
      ]}
      value="here"
      onpick={none}
      picture={star}
    />
    <Choice
      look="tile"
      aria-label="Choice, counted"
      options={[
        { id: 'none', name: 'Never', count: 0 },
        { id: 'some', name: 'Three', count: 3 },
        { id: 'many', name: 'Often', count: 12 },
      ]}
      value="some"
      onpick={none}
    />
  </section>

  <section aria-labelledby="g-field">
    <h2 id="g-field">Field</h2>
    <Field id="g-name" label="Text" bind:value={word} />
    <Field id="g-word" label="A word to copy" code bind:value={word} />
  </section>

  <section aria-labelledby="g-number">
    <h2 id="g-number">NumberField</h2>
    <p class="line">
      From
      <NumberField
        label="From"
        unit="Hz"
        min={60}
        max={400}
        value={lowest}
        onchange={(v) => (lowest = v)}
      />
      to
      <NumberField label="To" step={0.1} value={7.5} onchange={none} />
    </p>
  </section>

  <section aria-labelledby="g-slider">
    <h2 id="g-slider">RangeSlider</h2>
    <RangeSlider
      class="slide"
      min={100}
      max={300}
      gap={2}
      y={22}
      thumbs={[
        {
          id: 'lo',
          value: range.lo,
          label: 'Lower end',
          text: `${range.lo} Hz`,
        },
        {
          id: 'hi',
          value: range.hi,
          label: 'Upper end',
          text: `${range.hi} Hz`,
        },
      ]}
      onchange={(id, v) => (range = { ...range, [id]: v })}
    >
      <p class="track">{range.lo} to {range.hi} Hz</p>
    </RangeSlider>
    <RangeSlider
      class="slide"
      min={0}
      max={100}
      y={22}
      thumbs={[
        {
          id: 'at',
          value: single,
          label: 'Position',
          text: `${single} s`,
        },
      ]}
      onchange={(_, v) => (single = v)}
    >
      <p class="track">{single} s</p>
    </RangeSlider>
    <RangeSlider
      class="slide"
      look="knob"
      min={0}
      max={100}
      y={22}
      thumbs={[{ id: 'knob', value: single, label: 'Flat', text: `${single}` }]}
      onchange={(_, v) => (single = v)}
    >
      <p class="track">Flat thumb, its box the whole target</p>
    </RangeSlider>
    <RangeSlider
      class="slide"
      min={0}
      max={100}
      y={22}
      disabled
      thumbs={[{ id: 'off', value: 70, label: 'Disabled', text: '70' }]}
      onchange={none}
    >
      <p class="track">Disabled</p>
    </RangeSlider>
  </section>

  <section aria-labelledby="g-target">
    <h2 id="g-target">TargetBand</h2>
    {#each entries(TARGETS) as [look, name] (look)}
      <p class="line">
        <svg class="aim" viewBox="0 0 96 44" aria-hidden="true">
          <BandDefs prefix="g-{look}" />
          {#if look === 'toward' || look === 'start'}
            <TargetBand {look} x={8} y={22} width={80} />
          {:else}
            <TargetBand
              {look}
              x={8}
              y={10}
              width={80}
              height={24}
              preset={look.endsWith('-preset') ? 'fem' : undefined}
              chosen
            />
          {/if}
        </svg>
        {name}
      </p>
    {/each}
    <svg class="chart" viewBox="0 0 320 44" aria-hidden="true">
      <BandDefs prefix="g-p" />
      {#each ['masc', 'andro', 'fem'] as const as preset, i (preset)}
        <TargetBand
          look="strip-preset"
          {preset}
          prefix="g-p"
          x={8 + i * 100}
          y={4}
          width={90}
          height={14}
        />
        <TargetBand
          look="strip-preset"
          {preset}
          prefix="g-p"
          chosen
          x={8 + i * 100}
          y={24}
          width={90}
          height={14}
        />
      {/each}
    </svg>
  </section>

  <section aria-labelledby="g-trace">
    <h2 id="g-trace">Trace, Peaks</h2>
    <svg class="chart" viewBox="0 0 320 120" aria-hidden="true">
      <BandDefs prefix="g-t" />
      <Trace part="ground" x={0} y={0} width={320} height={120} />
      <Trace part="line" d="M10 80L80 40" />
      <Trace part="line" unsure d="M80 40L130 60" />
      <Trace part="now" x={130} y={60} />
      <Trace part="past" d="M150 14l6 -6l6 6" />
      <Trace part="guide" x1={10} x2={130} y1={100} y2={90} />
      <Trace
        part="silence"
        prefix="g-t"
        x={180}
        y={10}
        width={60}
        height={90}
      />
      <Trace
        part="silence"
        prefix="g-t"
        strong
        x={250}
        y={10}
        width={60}
        height={90}
      />
      <Trace part="pill" x={190} y={20} width={80} height={28} rx={14} />
    </svg>
    <div class="line">
      <Peaks peaks={[0.1, 0.5, 0.9, 0.3, 0.7]} label="A take" />
    </div>
  </section>

  <section aria-labelledby="g-axis">
    <h2 id="g-axis">Axis</h2>
    {#each entries(AXIS) as [part, name] (part)}
      <p class="line">
        <svg class="aim" viewBox="0 0 96 44" aria-hidden="true">
          {#if part === 'grid' ||
          part === 'rule' ||
          part === 'track' ||
          part === 'base'}
            <Axis {part} x1={8} x2={88} y1={22} y2={22} />
          {:else}
            <Axis {part} x={48} y={26} text-anchor="middle">{name}</Axis>
          {/if}
        </svg>
        {name}
      </p>
    {/each}
    <p class="line">
      <svg class="aim" viewBox="0 0 96 44" aria-hidden="true">
        <Axis part="track" thin x1={8} x2={88} y1={30} y2={30} />
        <Axis part="tick" strong x={48} y={16} text-anchor="middle">Start</Axis>
        <Axis part="name" fixed x={48} y={42} text-anchor="middle">Fixed</Axis>
      </svg>
      Thin track, strong tick
    </p>
    <p class="line">
      <svg class="aim" viewBox="0 0 96 44" aria-hidden="true">
        <Axis part="note" thin x={48} y={26} text-anchor="middle">Name</Axis>
      </svg>
      Note with a slimmer edge
    </p>
  </section>

  <section aria-labelledby="g-mapparts">
    <h2 id="g-mapparts">PlotPart, DataTable, Cover, SidePanel</h2>
    <svg class="aim" viewBox="0 0 320 60" aria-label="Plot parts" role="group">
      <PlotPart part="area" color="var(--female)" d="M4 4h40v30h-40z" />
      <PlotPart part="area-core" color="var(--male)" d="M14 10h20v18h-20z" />
      <PlotPart
        part="dots"
        color="var(--female)"
        dot={8}
        d="M56 14h0M64 30h0"
      />
      <PlotPart part="shapes" color="var(--male)" d="M80 10l8 14h-16z" />
      <PlotPart part="you-range" d="M100 8h30v30h-30z" />
      <PlotPart part="layer" fade={0.4}>
        <PlotPart part="between" cx={130} cy={50} r={5} />
      </PlotPart>
      <PlotPart part="between" cx={148} cy={22} r={5} />
      <PlotPart part="appear">
        <PlotPart part="picked" color="var(--female)" d="M172 17l8 14h-16z" />
        <PlotPart part="ring" cx={172} cy={24} r={14} />
      </PlotPart>
      <PlotPart part="trail" d="M190 40l60 -30" />
      <PlotPart part="link" href="#/gallery" aria-label="A point of the line">
        <PlotPart part="hit" cx={220} cy={25} r={14} />
        <PlotPart part="session" d="M220 19l6 6l-6 6l-6 -6z" />
      </PlotPart>
      <PlotPart part="session" on d="M250 4l6 6l-6 6l-6 -6z" />
      <PlotPart part="drop">
        <Mark kind="you" large x={280} y={24} />
      </PlotPart>
      <PlotPart part="overview" color="var(--female)" d="M8 52h0M14 50h0" />
      <PlotPart part="overview-you" d="M30 46l4 4l-4 4l-4 -4z" />
      <PlotPart part="overview-frame" x={2} y={42} width={40} height={16} />
    </svg>
    <p class="line">
      <Mark kind="ambiguous" />Ambiguous <Mark kind="favourite" />Favourite
    </p>
    <DataTable aria-label="Values">
      <thead>
        <tr>
          <th>Name</th>
          <th class="r">Value</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Pitch</td>
          <td class="r">200 Hz</td>
        </tr>
      </tbody>
    </DataTable>
    <Cover href="#/gallery" label="Open the picture">
      <p class="line">A picture that is one link</p>
    </Cover>
    <!-- the panel is fixed to the screen: a transform keeps it in this box -->
    <div style="position: relative; height: 12rem; transform: translateZ(0)">
      <SidePanel open aria-label="A side panel">
        <h2>Title</h2>
        <h3>A part</h3>
        <Button variant="option">One to pick</Button>
      </SidePanel>
    </div>
    <div style="position: relative; height: 80px">
      <Tip x={0} y={0} pick>
        <Button variant="option">First</Button>
        <Button variant="option">Second</Button>
      </Tip>
    </div>
  </section>

  <section aria-labelledby="g-timechart">
    <h2 id="g-timechart">Range, Trend</h2>
    <svg class="chart" viewBox="0 0 320 120" aria-hidden="true">
      <Range kind="session" x={20} top={30} bottom={70} height={110} />
      <Range kind="session" x={40} top={-10} bottom={130} height={110} />
      {#each ['female', 'male'] as const as group, i (group)}
        <Range
          kind="spread"
          {group}
          x={60 + i * 12}
          usual={[20, 90]}
          middle={[40, 70]}
          height={110}
        />
        <Range
          kind="spread"
          {group}
          x={90 + i * 12}
          usual={[130, 180]}
          middle={[140, 160]}
          height={110}
        />
      {/each}
      <Trend part="line" d="M120 90L150 60L180 70" />
      <Trend part="area" d="M190 80L220 50L250 60V90L190 100Z" />
      <Trend part="small" d="M190 90L220 70L250 75" />
      <Trend part="ghost" d="M260 90C270 90 290 40 310 40" />
      <Trend part="guide" x1={270} x2={270} y1={0} y2={110} />
      <Trend part="zero" x1={120} x2={250} y1={105} y2={105} />
      <Trend part="point">
        <Mark kind="session" x={300} y={90} r={5.5} />
      </Trend>
    </svg>
  </section>

  <section aria-labelledby="g-note">
    <h2 id="g-note">Note</h2>
    <Note icon={EqualNot}><b>Not compared</b> · too much noise</Note>
  </section>

  <section aria-labelledby="g-compare">
    <h2 id="g-compare">Compare</h2>
    <Compare label="Since the last one" note="Dec 1">
      <CompareRow note="180 → 190 Hz">
        {#snippet mark()}
          <IconBadge icon={Star} name="star" tile="quiet" />
        {/snippet}
        Pitch <b>rose</b>
      </CompareRow>
    </Compare>
    <Compare label="Since the last one" note="Dec 1" stacked>
      <CompareRow wide note="too much noise">
        {#snippet mark()}
          <IconBadge icon={Star} name="star" quiet />
        {/snippet}
        <b>Not compared</b>
      </CompareRow>
    </Compare>
  </section>

  <section aria-labelledby="g-checktiles">
    <h2 id="g-checktiles">CheckTiles</h2>
    <CheckTiles
      tiles={[
        {
          id: 'g-ok',
          icon: Star,
          label: 'Volume',
          value: '-18 dB',
          status: 'ok',
        },
        {
          id: 'g-warn',
          icon: Star,
          label: 'Noise',
          value: 'high',
          status: 'warn',
        },
        {
          id: 'g-skip',
          icon: Star,
          label: 'Band',
          value: 'not checked',
          status: 'skip',
        },
      ]}
    />
  </section>

  <section aria-labelledby="g-daygrid">
    <h2 id="g-daygrid">DayGrid</h2>
    {#each [false, true] as roomy (roomy)}
      <DayGrid
        label={roomy ? 'Days that open' : 'Days'}
        {roomy}
        opens={roomy}
        months={['Nov', '']}
        weeks={[0, 1].map((w) =>
          [0, 1, 2, 3, 4, 5, 6].map((d) => ({
            n: (w + d) % 3 === 0 ? 1 : 0,
            latest: w === 1 && d === 2,
            future: w === 1 && d > 4,
            ...(roomy && (w + d) % 3 === 0
              ? {
                  label: `Day ${w * 7 + d}`,
                  tip: 'Dec 1',
                  onclick: () => {},
                }
              : {}),
          })),
        )}
      />
    {/each}
  </section>

  <section aria-labelledby="g-wave">
    <h2 id="g-wave">Wave</h2>
    <RangeSlider
      look="line"
      y={28}
      min={0}
      max={10}
      thumbs={[
        {
          id: 'g-at',
          value: 4,
          label: 'Place in a recording',
          text: '4 s',
        },
      ]}
      onchange={() => {}}
    >
      <Wave peaks={[0.2, 0.6, 1, 0.5, 0.3, 0.8, 0.4, 0.2]} played={0.4} />
    </RangeSlider>
  </section>

  <section aria-labelledby="g-change">
    <h2 id="g-change">ChangeRow and NoiseBar</h2>
    <ChangeRow
      name="Weight"
      id="g-weight"
      said={{ icon: Star, text: 'Higher', out: true }}
      value="+2.0 dB"
    >
      <NoiseBar
        label="Above the noise band"
        band={[35, 65]}
        at={80}
        zero
        span={3}
      />
    </ChangeRow>
    <ChangeRow
      name="Breathiness"
      id="g-breath"
      said={{ icon: Star, text: 'Baseline' }}
      value="12.0 dB"
    >
      <NoiseBar
        label="The limit of this measure"
        band={[10, 90]}
        at={50}
        inside
      />
    </ChangeRow>
  </section>

  <section aria-labelledby="g-likely">
    <h2 id="g-likely">LikelyRange</h2>
    <LikelyRange
      lo={20}
      hi={80}
      you={60}
      ends={['1.0', '2.0']}
      summary="Likely range 1.0 to 2.0"
    />
  </section>

  <section aria-labelledby="g-voicestrip">
    <h2 id="g-voicestrip">VoiceStrip</h2>
    {#each [false, true] as hollow (hollow)}
      <VoiceStrip
        dom={[0, 10]}
        grid={[0, 2.5, 5, 7.5, 10]}
        densities={[
          [0, 1, 2, 1, 0],
          [0, 2, 1, 0, 0],
        ]}
        female={{ n: 5, p10: 3, p25: 4, p50: 5, p75: 6, p90: 7 }}
        male={{ n: 5, p10: 1, p25: 2, p50: 3, p75: 4, p90: 5 }}
        value={6}
        ci={[5, 7]}
        p90={8}
        ticks={() => [2, 5, 8]}
        tickText={(v) => v}
        summary={
          hollow ? 'A value that is not compared' : 'A value among voices'
        }
        labels
        {hollow}
      />
    {/each}
  </section>

  <section aria-labelledby="g-plot">
    <h2 id="g-plot">Plot</h2>
    {#each [false, true] as link (link)}
      <Plot {link} aria-label={link ? 'A chart that opens' : 'A chart'}>
        <svg class="aim" viewBox="0 0 96 44" aria-hidden="true">
          <Axis part="rule" x1={8} x2={88} y1={22} y2={22} />
        </svg>
      </Plot>
    {/each}
  </section>

  <section aria-labelledby="g-linked">
    <h2 id="g-linked">Row that opens</h2>
    {#snippet rowWords()}
      <b>Dec 1</b>
      <span>microphone</span>
    {/snippet}
    {#each [false, true] as on (on)}
      <Row
        words={rowWords}
        picture={rowPicture}
        link={{ href: '#/gallery', label: 'Open Dec 1 microphone' }}
        selected={on}
        data-testid="g-linked"
      >
        <Badge>200 Hz</Badge>
      </Row>
    {/each}
    {#snippet rowPicture()}
      <IconBadge icon={Star} name="star" tile="quiet" />
    {/snippet}
  </section>

  <section aria-labelledby="g-divided">
    <h2 id="g-divided">Divided, StartPicture</h2>
    <Divided>
      {#each entries(PICTURES) as [kind, name] (kind)}
        <p class="line"><StartPicture {kind} />{name}</p>
      {/each}
    </Divided>
    <Divided first>
      <p class="line">With a line over the first</p>
    </Divided>
  </section>

  <section aria-labelledby="g-heading">
    <h2 id="g-heading">Heading, IconText</h2>
    {#each entries(HEADINGS) as [size, name] (size)}
      <Heading level={3} {size}>{name}</Heading>
    {/each}
    {#each entries(ICON_TEXTS) as [size, name] (size)}
      <IconText icon={Star} {size}>{name}: words beside an icon</IconText>
    {/each}
    <IconText icon={Star} tone="muted" strong
      >A quiet icon, strong words</IconText
    >
    <IconText icon={Star} tone="ok">An icon that says it is fine</IconText>
    <p class="tnum">111 000 digits of one width</p>
  </section>

  <section aria-labelledby="g-figures">
    <h2 id="g-figures">BarList, ChanceRuler, DotCount</h2>
    <BarList max={10} rows={BARS} />
    <BarList max={10} rows={BARS} inline />
    <ChanceRuler lo={-1.4} hi={1.4} max={6} unit="semitones" />
    <DotCount n={10} on={7} />
    <DotCount n={100} on={88} />
    <Metric value="1.4" unit="semitones" />
  </section>

  <section aria-labelledby="g-first">
    <h2 id="g-first">Hero, FirstNext</h2>
    <Hero
      id="g-hero"
      title="What the app does, in a few words."
      lead="One line on how, and what comes out."
      icon={Star}
      name="star"
      caption="Example of your result"
    >
      {#snippet pills()}
        <Badge kind="accent" icon={Star}>A fact</Badge>
      {/snippet}
      {#snippet actions()}
        <Button size="lg">Start</Button>
      {/snippet}
      {#snippet example()}
        <BarList max={10} rows={BARS} />
      {/snippet}
    </Hero>
    <Card tint pad="hero">A pale accent ground</Card>
    <FirstNext
      first={{ name: 'First', text: '2 December' }}
      next={{ name: 'Next', text: 'Another day' }}
    />
    <Metric heading size="md" label="A heading" value="190" unit="Hz" />
  </section>

  <section aria-labelledby="g-result">
    <h2 id="g-result">Answer, Checks, Facts, ProgressBar, VerdictMark</h2>
    <Answer>Ambiguous</Answer>
    <Answer size="sm" as="b">193 Hz</Answer>
    <Checks
      label="What was checked"
      rows={[
        { ok: true, label: 'Volume', value: 'Fine' },
        { ok: false, label: 'Noise', value: '12 dB' },
      ]}
    />
    <Facts rows={[['What', 'How high the voice is.']]} />
    <ProgressBar label="Answers given" value={3} max={8} />
    <VerdictMark icon={Star} />
    <VerdictMark icon={Star} clear />
    <VerdictMark icon={Star} dashed />
  </section>

  <section aria-labelledby="g-textlink">
    <h2 id="g-textlink">TextLink</h2>
    <div class="line">
      {#each entries(LINKS) as [kind, name] (kind)}
        <TextLink {kind} href="#/gallery">{name}</TextLink>
      {/each}
    </div>
  </section>

  <section aria-labelledby="g-menu">
    <h2 id="g-menu">ActionMenu, MicPicker</h2>
    <div class="line">
      <ActionMenu
        items={[
          { label: 'Action', icon: Star, onselect: none },
          {
            label: 'With a value',
            icon: Star,
            onselect: none,
            detail: { text: '1.2 MB' },
          },
          {
            label: 'Disabled',
            icon: Star,
            onselect: none,
            disabled: true,
          },
          {
            label: 'Danger',
            icon: Star,
            onselect: none,
            danger: true,
            separated: true,
          },
        ]}
      >
        {#snippet trigger({ props })}
          <Button {...props}>Open the menu</Button>
        {/snippet}
      </ActionMenu>
      <MicPicker label={MICS[1].label} mics={MICS} current="b" onpick={none} />
      <MicPicker
        label={MICS[0].label}
        mics={MICS}
        current="a"
        onpick={none}
        disabled
      />
    </div>
  </section>

  <section aria-labelledby="g-chip">
    <h2 id="g-chip">Chip</h2>
    <div class="line">
      <Chip>Off</Chip>
      <Chip pressed>On</Chip>
      <Chip icon={Star}>With an icon</Chip>
      {#snippet picture()}
        <span aria-hidden="true">Aa</span>
      {/snippet}
      <Chip {picture} count={3}>With a picture</Chip>
      <Chip icon={Star} pressed count="1,918">With a count</Chip>
      <Chip group="female" count={986}>Female</Chip>
      <Chip group="female" count={986} pressed>Female</Chip>
      <Chip group="male" count={1037}>Male</Chip>
      <Chip group="male" count={1037} pressed>Male</Chip>
    </div>
  </section>

  <section aria-labelledby="g-disclosure">
    <h2 id="g-disclosure">Chip that opens a panel</h2>
    <div class="line">
      {#each entries(DISCLOSURES).filter(([t]) => t !== 'pick') as [tone, name] (tone)}
        <Chip
          {tone}
          icon={tone === 'more' ? Star : undefined}
          controls="g-panel"
          >{name}</Chip
        >
        <Chip
          {tone}
          icon={tone === 'more' ? Star : undefined}
          open
          controls="g-panel"
          >{name}, open</Chip
        >
      {/each}
    </div>
    <p id="g-panel">The panel.</p>
    <Chip tone="pick">
      {#snippet lead()}
        <Mark kind="band" preset="fem" />
      {/snippet}
      {DISCLOSURES.pick}
    </Chip>
  </section>

  <section aria-labelledby="g-segmented">
    <h2 id="g-segmented">Segmented</h2>
    <div class="line">
      <Segmented
        label="Three"
        bind:value={segment}
        options={OPTIONS.map(({ id, label }) => ({ id, label }))}
      />
      <Segmented
        label="Radio group that fills a narrow row"
        radio
        fill
        options={AIMS}
        bind:value={aim}
      />
      <Segmented label="With icons" bind:value={segment} options={OPTIONS} />
      <Segmented label="Edged" edged bind:value={segment} options={OPTIONS} />
      <div class="narrowbox">
        <Segmented
          label="Narrow, words only"
          bind:value={segment}
          options={OPTIONS}
        />
      </div>
    </div>
  </section>

  <section aria-labelledby="g-switch">
    <h2 id="g-switch">Switch</h2>
    <div class="line">
      <Switch label="Off" />
      <Switch label="On" checked />
      <Switch label="Off, disabled" disabled />
      <Switch label="On, disabled" checked disabled />
    </div>
  </section>

  <section aria-labelledby="g-badge">
    <h2 id="g-badge">Badge, GroupMark</h2>
    <div class="line">
      {#each entries(BADGES) as [kind, name] (kind)}
        <Badge {kind}>{name}</Badge>
        <Badge {kind} icon={Star}>{name}</Badge>
      {/each}
    </div>
    <div class="line">
      {#each entries(BADGES) as [kind, name] (kind)}
        <Badge {kind} large icon={Star}>{name}</Badge>
      {/each}
      <Badge large {picture}>With a drawing</Badge>
      <Badge class="num">200 Hz</Badge>
    </div>
    <div class="line">
      {#each entries(GROUPS) as [group, name] (group)}
        <span><GroupMark {group} /> {name}</span>
      {/each}
    </div>
  </section>

  <section aria-labelledby="g-iconbadge">
    <h2 id="g-iconbadge">IconBadge</h2>
    <IconBadge icon={Star} name="star" size={BIG_BADGE} tone="warn" />
    <div class="line">
      <IconBadge icon={Star} name="star" />
      <IconBadge icon={Star} name="star" pulse />
      <IconBadge icon={Star} name="star" hero />
      <IconBadge icon={Star} name="star" tone="warn" />
    </div>
    <p class="line">
      <IconBadge icon={Star} name="star" tile="accent" />
      <IconBadge icon={Star} name="star" tile="quiet" />
    </p>
    <Card>
      <Row href="#/gallery" icon={Star} title="The way on" />
    </Card>
    <p class="line">
      <Badge plain kind="ok">Plain verdict</Badge>
      <Badge plain>Plain words</Badge>
      <IconButton
        icon={Star}
        label="Filled when pressed"
        fill
        aria-pressed="true"
      />
      <NumberField
        label="With decimals"
        value="3.0"
        step={0.1}
        onchange={none}
      />
    </p>
  </section>

  <section aria-labelledby="g-level">
    <h2 id="g-level">LevelMeter</h2>
    {#each entries(ZONES) as [zone, level] (zone)}
      <LevelMeter {level} {zone} label="Level, {zone}" />
      <LevelMeter {level} {zone} label="Level, {zone}, thin" thin />
      <LevelMeter
        {level}
        {zone}
        label="Level, {zone}, captioned"
        caption="Level"
        word={zone}
        thin
      />
    {/each}
    <LevelMeter level={0.7} label="Level, with the zones named" scale />
    <LevelMeter
      level={0.38}
      need={0.8}
      amount={{ name: 'Words heard', value: '38 of 100' }}
      label="38 of 100 words heard; 80 needed."
    />
    <div class="line">
      <LevelMeter share={60} label="60 percent of it" />
    </div>
    <LevelMeter pull={{ dir: -1, mag: 2 }} label="Leans left" />
    <LevelMeter pull={{ dir: 0, mag: 0 }} label="No lean" />
    <LevelMeter pull={{ dir: 1, mag: 3 }} label="Leans right" />
  </section>

  <section aria-labelledby="g-fit">
    <h2 id="g-fit">FitHeadings</h2>
    <FitHeadings>
      <h3>Headings shrink in a narrow box, so no word is cut</h3>
    </FitHeadings>
  </section>

  <section aria-labelledby="g-card">
    <h2 id="g-card">Card, CardHead</h2>
    <Card>
      <CardHead icon={Star} title="Card" />
      Text
    </Card>
    <Card as="section" aria-labelledby="g-landmark">
      <CardHead icon={Star} title="Section" id="g-landmark" level={3} wrap>
        <Badge>Beside the title</Badge>
        {#snippet end()}
          <Button variant="ghost">At the end</Button>
        {/snippet}
      </CardHead>
      Text
    </Card>
    <Card href="#/gallery">Link</Card>
    <Card float pad="list">
      <Card inset
        ><CardHead
          icon={Star}
          title="Inset line in a floating panel"
          level={0}
          tall={36}
      /></Card>
    </Card>
    <Card>
      <CardHead
        icon={Star}
        title="A name, no heading"
        level={0}
        semi
        gap={0}
        tall={32}
      >
        <Badge quiet icon={Star}>Beside it</Badge>
      </CardHead>
      <div class="line">
        <Badge quiet large icon={Star}>And larger</Badge>
        <Badge quiet fold icon={Star}>Folds</Badge>
        <Badge large wrap icon={Star}>Wraps when narrow</Badge>
      </div>
    </Card>
    <Card lift>
      <CardHead icon={Star} title="Card with one action" gap={1} />
      <CardHead icon={Star} title="A title that wraps beside its link" endWhole>
        {#snippet end()}
          <TextLink href="#/gallery">Explore map</TextLink>
        {/snippet}
      </CardHead>
      <CardHead icon={Star} title="Small icon" iconSize={16} level={3} />
      <CardHead icon={Star} title="A title with a note under it" under>
        <Badge>Beside or under</Badge>
      </CardHead>
      <Button class="card-cover">Open</Button>
    </Card>
  </section>

  <section aria-labelledby="g-pads">
    <h2 id="g-pads">Card, padding</h2>
    {#each entries(PADS) as [pad, name] (pad)}
      <Card {pad}>{name}</Card>
    {/each}
  </section>

  <section aria-labelledby="g-row">
    <h2 id="g-row">Row</h2>
    <Card pad="none">
      <Row icon={Star} title="Name" text="A word on it">
        <Button>Action</Button>
        <Button variant="danger-outline">Second</Button>
      </Row>
      <Row icon={Star} title="Name" short><Button>Short</Button></Row>
      <Row icon={Star} title="Nothing to act on" dim>
        <Button disabled>Disabled</Button>
      </Row>
      <Row icon={Star} title="Danger" danger>
        <Button variant="danger">Delete</Button>
      </Row>
      <Row icon={Star}>
        {#snippet words()}
          <b>Own words</b><span role="status">Changes while you look</span>
        {/snippet}
      </Row>
      <Row text="More on the row above" />
      <Row sub title="3 · 96 KB"><Button variant="ghost">Refresh</Button></Row>
    </Card>
    <Card pad="none">
      <Divided as="ul">
        <li>
          <Row
            href="#/gallery"
            list
            icon={Star}
            title="The whole row is a link"
            text="Its words keep their size"
          />
        </li>
        <li>
          <Row href="#/gallery" list icon={Star} title="Another" text="Words" />
        </li>
      </Divided>
    </Card>
    <Card edge
      ><Divided>
        <p>One</p>
        <p class="here">The one asked for</p>
      </Divided></Card
    >
  </section>

  <section aria-labelledby="g-notice">
    <h2 id="g-notice">Notice, Empty</h2>
    {#each entries(NOTICES) as [kind, name] (kind)}
      <Notice {kind}>{name}</Notice>
      <Notice {kind} icon={CircleAlert}>{name}</Notice>
    {/each}
    <Empty
      icon={Star}
      name="star"
      title="Nothing here yet"
      text="What will stand here."
    >
      {#snippet picture()}
        <LevelMeter level={0} zone="quiet" />
      {/snippet}
      <Button>What brings it</Button>
    </Empty>
  </section>

  <section aria-labelledby="g-legend">
    <h2 id="g-legend">Legend, Mark</h2>
    <Legend>
      {#each entries(MARKS) as [kind, name] (kind)}
        <li><Mark {kind} preset="fem" />{name}</li>
      {/each}
      <li><Mark kind="band" preset="masc" />Masculine</li>
      <li><Mark kind="band" preset="andro" />Androgynous</li>
      <li><Mark kind="band" preset="goal" />A goal</li>
      <li><Mark kind="band" preset="none" />Not known yet</li>
    </Legend>
    <Mark kind="you" large />
    <Mark kind="voice" large letter="B" />
    <svg class="chart" viewBox="0 0 320 120" aria-hidden="true">
      <Mark kind="voices" d="M10 10h0M18 16h0M14 24h0" />
      <Mark kind="span" x={30} y={6} width={50} height={30} />
      <Mark kind="start" x={100} y={20} />
      <Mark kind="start-line" x={120} y={20} height={32} />
      <Mark kind="you" x={140} y={20} />
      <Mark kind="you" hollow x={160} y={20} />
      <Mark kind="value" x={180} y={20} />
      <Mark kind="favourite" x={200} y={20} />
      <Mark kind="voice" letter="C" x={250} y={20} from={{ x: 215, y: 30 }} />
      <Mark kind="you-range" x={10} y={60} width={60} height={30} />
      <Mark kind="you-range" x={90} y={75} width={60} />
      <Mark kind="you-range" hollow x={170} y={75} width={60} />
      <Mark kind="you-label" x={250} y={80}>{CHART_MARKS['you-label']}</Mark>
      <Mark kind="period" x={10} y={96} width={60} height={20} />
      <Mark kind="start-line" x={80} y={108} width={50} />
      <Mark kind="female" x={145} y={108} />
      <Mark kind="male" x={160} y={108} />
      <Mark kind="session" x={180} y={108} r={5.5} />
      <Mark kind="session" x={198} y={108} r={7} hollow />
      <Mark kind="picked" x={198} y={108} />
      <Mark kind="inside" x={220} y={108} />
      <Mark kind="outside" x={236} y={108} />
      <Mark kind="other-mic" x={252} y={108} />
      <Mark kind="other-mic-session" x={272} y={108} />
      <Mark kind="not-compared" x={292} y={108} />
      <Mark kind="you-tall" x={20} y={95} />
      <Mark kind="dot" x={50} y={108} r={5} />
      <Mark kind="dot-off" x={80} y={108} way={1} />
    </svg>
    <Legend size="xs" gap={3} near={1} above={2}>
      <li><Mark kind="you" />Small</li>
      <li><Mark kind="target-outline" />Tight</li>
    </Legend>
    <Legend size="xs" near={2} close>
      <li><Mark kind="inside" />Small</li>
      <li><Mark kind="outside" />Wide</li>
    </Legend>
  </section>

  <section aria-labelledby="g-tip">
    <h2 id="g-tip">Tip</h2>
    <div class="frame tips">
      <Tip x={0} y={0}>A point</Tip>
      <Tip x={0} y={150} above open="click or Enter">A session</Tip>
    </div>
  </section>

  <section aria-labelledby="g-measure">
    <h2 id="g-measure">
      MeasureRow, VoiceShapes, VoiceRange, VoiceKey, ShapeNames
    </h2>
    <VoiceKey you />
    <ShapeNames
      names={[
        { text: 'Male', at: 0.3, tone: 'male' },
        { text: 'Female', at: 0.7, tone: 'female' },
      ]}
    />
    <VoiceShapes curves={CURVES} labels voice={VOICE} you={YOU} />
    <VoiceShapes curves={CURVES} labels={false} voice={VOICE} />
    <svg
      width={MARKS_WIDTH}
      height="34"
      role="img"
      aria-label="The two range marks"
    >
      <VoiceRange
        points={[10, 35, 55, 75, 110]}
        y={9}
        width={120}
        who="voice"
        size="large"
      />
      <VoiceRange
        points={[20, 40, 60, 90, 130]}
        y={26}
        width={120}
        who="you"
        size="large"
      />
    </svg>
    <ul>
      <MeasureRow
        name="Pitch"
        number="192"
        unit="Hz"
        diff={{ text: '+44 Hz', spoken: '44 hertz higher than you' }}
        curves={CURVES}
        labels
        voice={VOICE}
        you={YOU}
        takes={TAKES}
        means="How high the voice is."
        picture="Typical female and male voices."
        heading
        open={measureOpen}
        ontoggle={() => (measureOpen = !measureOpen)}
      />
    </ul>
  </section>

  <section aria-labelledby="g-heard">
    <h2 id="g-heard">HeardRange</h2>
    <HeardRange
      lanes={[{ range: HEARD, voice: true }, { range: HEARD_YOU }]}
      label="Two voices from masculine to feminine"
    />
    <HeardRange small ends="two" lanes={[{ range: HEARD }]} />
  </section>

  <section aria-labelledby="g-collapsible">
    <h2 id="g-collapsible">Collapsible</h2>
    <Collapsible title="Closed" icon={Star}>Text</Collapsible>
    <Collapsible title="Open" open>Text</Collapsible>
    <Collapsible title="Fine" icon={Star} tone="ok">Text</Collapsible>
    <Collapsible title="A note" icon={Star} tone="warn">
      {#snippet after()}
        <Badge kind="warn">1 note</Badge>
      {/snippet}
      Text
    </Collapsible>
    <Collapsible title="Text" look="text" open>Text</Collapsible>
    <Collapsible title="Arrow by the title" look="text" near>Text</Collapsible>
    <Collapsible look="more" title="More measurements">
      <p>Text</p>
    </Collapsible>
    <Collapsible title="Line" look="line" open>Text</Collapsible>
  </section>

  <section aria-labelledby="g-toast">
    <h2 id="g-toast">Toast</h2>
    <Toast message="Saved" ms={Infinity} />
    <Toast message="Deleted" icon={Star} action="Undo" ms={Infinity} />
    <Toast message="Not saved" icon={CircleAlert} error ms={Infinity} />
  </section>

  <section aria-labelledby="g-over">
    <h2 id="g-over">Sheet, ConfirmDialog, Dialog</h2>
    <div class="line">
      <Button onclick={() => (sheet = true)}>Open the sheet</Button>
      <Button onclick={() => (question = true)}>Open the question</Button>
      <Button onclick={() => (dialog = true)}>Open the warning</Button>
      <Button onclick={() => (typing = true)}>Open the dialog</Button>
      <Button onclick={() => (several = true)}>Open the answers</Button>
    </div>
  </section>

  <section aria-labelledby="g-focus">
    <h2 id="g-focus">FocusHeader</h2>
    {#each STEPS as step, i (step)}
      <div class="frame">
        <FocusHeader
          steps={STEPS}
          current={i}
          onclose={none}
          mic={MICS[0].label}
          mics={MICS}
          micId="a"
          micLocked={i === 1}
          onmic={none}
        />
      </div>
    {/each}
    <div class="frame">
      <FocusHeader steps={[]} title="Title" closeLabel="Back" onclose={none} />
    </div>
  </section>

  <section aria-labelledby="g-page">
    <h2 id="g-page">PageHead, Dock</h2>
    <PageHead title="Page" />
    <PageHead
      title="A page"
      sub="A short line"
      back={{ href: '#/gallery', label: 'Back' }}
    >
      {#snippet beside()}
        <Badge kind="accent">Beside</Badge>
      {/snippet}
    </PageHead>
    <PageHead title="Page" sub="A short line">
      <Button>Action</Button>
    </PageHead>
    <div class="frame dock">
      <Dock label="One action"><Button variant="primary">Go on</Button></Dock>
    </div>
    <div class="frame dock">
      <Dock label="With a row above" wide>
        {#snippet above()}
          <Switch label="Save" checked />
        {/snippet}
        <span>State</span>
        <Button>Stop</Button>
      </Dock>
    </div>
  </section>

  <section aria-labelledby="g-nav">
    <h2 id="g-nav">AppNav, TopBar</h2>
    <div class="frame">
      <TopBar recording={false} time="" settings onhome={none} />
    </div>
    <div class="frame">
      <TopBar recording time="0:12" settings={false} onhome={none} />
    </div>
    {#each [{}, { opening: true }, { live: true, time: '0:12' }] as state, i (i)}
      <div class="frame tabs">
        <AppNav where="tabs" onrecord={none} {...state} />
      </div>
      <div class="frame side">
        <AppNav where="side" onrecord={none} {...state} />
      </div>
    {/each}
  </section>
</div>

{#snippet picture()}
  <GroupMark group="female" />
{/snippet}

{#snippet star()}
  <Star size={20} aria-hidden="true" />
{/snippet}

<Sheet bind:open={sheet} title="Sheet">Text</Sheet>
<Dialog
  bind:open={typing}
  title="Delete everything?"
  icon={Star}
  text="This cannot be undone."
  cancel="Cancel"
  cancelVariant="secondary"
>
  <Field id="g-confirm" label="Type DELETE to confirm" code bind:value={word} />
  {#snippet actions()}
    <Button variant="danger" onclick={none}>Delete everything</Button>
  {/snippet}
</Dialog>
<Dialog bind:open={several} title="Sign out?" cancel="Cancel" stacked>
  {#snippet description()}
    <b>2 sessions waiting</b>
  {/snippet}
  {#snippet actions()}
    <Button variant="primary" onclick={none}>Sync now</Button>
    <Button onclick={none}>Sign out</Button>
  {/snippet}
</Dialog>
<ConfirmDialog
  bind:open={question}
  title="Start again?"
  body="Your reading so far is not kept."
  confirm="Start again"
  cancel="Keep reading"
  danger={false}
  onconfirm={none}
/>
<ConfirmDialog
  bind:open={dialog}
  title="Delete this session?"
  body="This cannot be undone."
  confirm="Delete session"
  cancel="Keep session"
  onconfirm={none}
/>

<style>
  .narrowbox {
    container-type: inline-size;
    width: 18rem;
  }
  section > :global(.slide) {
    max-width: 320px;
    margin: 0 var(--sp-3);
    height: 44px;
  }
  .chart {
    width: 100%;
    max-width: 320px;
  }
  .aim {
    width: 96px;
    height: 44px;
  }
  .track {
    padding-top: var(--sp-8);
  }
  .gallery,
  section {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--sp-4);
  }
  .gallery {
    row-gap: var(--sp-10);
  }
  h1,
  h2,
  p {
    margin: 0;
  }
  .line {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-4);
    align-items: center;
  }
  /* what is fixed to the window stays inside its frame */
  .frame {
    position: relative;
    contain: layout;
    overflow: hidden;
  }
  .tabs {
    height: 120px;
  }
  .tips {
    height: 160px;
  }
  .dock {
    height: 140px;
  }
  .side {
    width: var(--sidebar-w);
    height: 480px;
  }
</style>
