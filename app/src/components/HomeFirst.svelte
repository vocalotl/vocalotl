<script lang="ts">
  import FitHeadings from '../design/FitHeadings.svelte';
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
    { icon: Ear, name: 'Sound check', text: '5 seconds. Skip any time.' },
    {
      icon: BookOpen,
      name: 'Read aloud',
      text: 'Read the text shown on screen.',
    },
    {
      icon: ChartSpline,
      name: 'See your result',
      text: 'See your pitch and resonance on a map. The result is saved in Progress.',
    },
  ];
</script>

<FitHeadings>
  <section class="hero" aria-labelledby="home-h">
    <div class="copy">
      <div class="trust" data-testid="banner">
        <Badge kind="accent" icon={ShieldCheck}
          >Saved only on this device</Badge
        >
        <Badge icon={Info}>Early version</Badge>
      </div>
      <h1 id="home-h">See how your voice compares.</h1>
      <p class="lead">
        Read a short passage aloud for about a minute. You get your pitch and
        resonance, shown next to {voices ?? 'thousands of'} other voices.
      </p>
      <div class="ctas">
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
      </div>
    </div>
    <div class="art">
      {#if reference}
        <div class="preview" aria-hidden="true">
          <div class="cap">Example of your result</div>
          <MapPlot
            {reference}
            user={SAMPLE}
            past={NONE}
            {mask}
            selected={null}
            onselect={() => {}}
            interactive={false}
            preview
            describe={() => ''}
          />
        </div>
      {/if}
      <div class="badge-art">
        <IconBadge icon={AudioLines} name="audio-lines" size={88} />
      </div>
    </div>
  </section>
</FitHeadings>
<section class="steps" aria-label="How it works">
  {#each STEPS as s (s.name)}
    <div class="step">
      <span class="n"><s.icon size={22} aria-hidden="true" /></span>
      <div>
        <b>{s.name}</b>
        <span class="small muted">{s.text}</span>
      </div>
    </div>
  {/each}
</section>

<style>
  .small {
    font-size: var(--fs-sm);
  }
  .hero {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
    gap: var(--sp-8);
    align-items: center;
    background: linear-gradient(160deg, var(--accent-soft), var(--surface) 60%);
    border: 1px solid var(--border);
    border-radius: var(--r-xl);
    padding: var(--sp-12) var(--sp-10);
    box-shadow: var(--elev-1);
  }
  .trust {
    display: flex;
    gap: var(--sp-2);
    flex-wrap: wrap;
    margin-bottom: var(--sp-5);
  }
  .trust :global(.badge) {
    max-width: 100%;
    white-space: normal;
  }
  .hero h1 {
    display: block;
    margin: 0 0 var(--sp-4);
    font-size: var(--fs-4xl);
    line-height: 1.05;
  }
  .lead {
    max-width: 30rem;
    margin: 0 0 var(--sp-6);
    font-size: var(--fs-lg);
    color: var(--text-muted);
  }
  .ctas {
    display: flex;
    gap: var(--sp-3);
    flex-wrap: wrap;
    align-items: center;
  }
  .art {
    display: grid;
    place-items: center;
  }
  .preview {
    width: 100%;
    max-width: 360px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    box-shadow: var(--elev-2);
    padding: var(--sp-3);
  }
  .cap {
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    color: var(--text-muted);
    margin-bottom: var(--sp-1);
  }
  .badge-art {
    display: none;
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
  .n {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: var(--r-md);
    background: var(--accent-soft);
    color: var(--accent-link);
    flex: none;
  }
  @media (max-width: 899px) {
    .steps {
      grid-template-columns: minmax(0, 1fr);
    }
    .hero {
      grid-template-columns: minmax(0, 1fr);
      padding: var(--sp-6);
      text-align: center;
    }
    .lead {
      margin-inline: auto;
    }
    .ctas,
    .trust {
      justify-content: center;
    }
    .art {
      order: -1;
    }
    .preview {
      display: none;
    }
    .badge-art {
      display: block;
    }
  }
  @media (max-width: 639px) {
    .hero h1 {
      font-size: var(--fs-2xl);
    }
    .lead {
      font-size: var(--fs-md);
    }
    .hero {
      padding: var(--sp-6) var(--sp-4);
    }
  }
  /* large text on a wide screen: one column, so the title's words stay whole */
  .hero {
    container-type: inline-size;
  }
  @container (max-width: 34rem) {
    .hero > * {
      grid-column: 1 / -1;
    }
  }
</style>
