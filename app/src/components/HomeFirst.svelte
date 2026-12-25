<script lang="ts">
  import Hero from '../design/Hero.svelte';
  // Home before the first session: what the app does, an example of a result, and the three steps.
  import type { Reference } from '../lib/reference';
  import { visibleMask, ALL_ON } from '../lib/mapfilter';
  import Badge from '../design/Badge.svelte';
  import Button from '../design/Button.svelte';
  import IconBadge from '../design/IconBadge.svelte';
  import FileButton from '../design/FileButton.svelte';
  import MapPlot from './MapPlot.svelte';
  import AudioLines from '@lucide/svelte/icons/audio-lines';
  import BookOpen from '@lucide/svelte/icons/book-open';
  import ChartSpline from '@lucide/svelte/icons/chart-spline';
  import Ear from '@lucide/svelte/icons/ear';
  import Info from '@lucide/svelte/icons/info';
  import MicIcon from '@lucide/svelte/icons/mic';
  import ShieldCheck from '@lucide/svelte/icons/shield-check';

  let {
    reference,
    onrecord,
    onfile,
    opening = false,
  }: {
    reference: Reference | null;
    onrecord: () => void;
    onfile: (e: Event) => void;
    opening?: boolean;
  } = $props();
  const mask = $derived(reference ? visibleMask(reference, ALL_ON) : []);
  const voices = $derived(reference ? reference.n.toLocaleString('en') : null);
  // the "you" of the example
  const NONE: never[] = [];
  const SAMPLE = {
    f0: 193,
    f0Ci: [183, 204] as [number, number],
    scale: 0.99,
    ci: [0.95, 1.28] as [number, number],
  };
  const STEPS = [
    {
      icon: Ear,
      id: 'ear',
      name: 'Sound check',
      text: '5 seconds. Skip any time.',
    },
    {
      icon: BookOpen,
      id: 'book-open',
      name: 'Read aloud',
      text: 'Read the text shown on screen.',
    },
    {
      icon: ChartSpline,
      id: 'chart-spline',
      name: 'See your result',
      text: 'See your pitch and resonance on a map. The result is saved in Progress.',
    },
  ];
</script>

<Hero
  id="home-h"
  title="See how your voice compares."
  lead="Read a short passage aloud for about a minute. You get your pitch and resonance, shown next to {voices ??
    'thousands of'} other voices."
  icon={AudioLines}
  name="audio-lines"
  example={reference ? example : undefined}
  caption="Example of your result"
>
  {#snippet pills()}
    <span class="trust" data-testid="banner">
      <Badge kind="accent" icon={ShieldCheck}>Saved only on this device</Badge>
      <Badge icon={Info}>Early version</Badge>
    </span>
  {/snippet}
  {#snippet actions()}
    <Button
      variant="secondary"
      size="lg"
      icon={MicIcon}
      onclick={onrecord}
      busy={opening}
      data-testid="start-mic"
      >Start recording</Button
    >
    <FileButton {onfile} />
  {/snippet}
</Hero>
{#snippet example()}
  <MapPlot
    reference={reference!}
    user={SAMPLE}
    past={NONE}
    {mask}
    selected={null}
    onselect={() => {}}
    interactive={false}
    preview
    describe={() => ''}
  />
{/snippet}
<section class="steps" aria-label="How it works">
  {#each STEPS as s (s.name)}
    <div class="step">
      <IconBadge icon={s.icon} name={s.id} tile="accent" />
      <div>
        <b>{s.name}</b>
        <span class="sm muted">{s.text}</span>
      </div>
    </div>
  {/each}
</section>

<style>
  .trust {
    display: contents;
  }
  .steps {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--sp-4);
  }
  .step {
    display: flex;
    gap: var(--sp-3);
    align-items: flex-start;
  }
  .step b {
    display: block;
  }
  @media (max-width: 899px) {
    .steps {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
