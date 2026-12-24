<script lang="ts">
  import { clock } from '../lib/level';
  import { onDestroy } from 'svelte';
  import Card from '../design/Card.svelte';
  import RangeSlider from '../design/RangeSlider.svelte';
  import TextLink from '../design/TextLink.svelte';
  import Wave from '../design/Wave.svelte';
  import ClipButton from './ClipButton.svelte';
  import { localPlayer, type LocalPlayer } from '../lib/localplayer.svelte';
  import { isRemoteAudio, loadAudio } from '../lib/storage';
  import { peaks } from '../lib/pcm';

  // Your own recording as a waveform: precomputed peaks (scaled to the loudest part), a playhead that follows the
  // audio, and a slider you can drag, tap or step with the arrow keys; the shared play ring starts and stops it.
  let {
    id,
    source = localPlayer,
    bins = 120,
    where,
  }: {
    id: string;
    source?: LocalPlayer;
    bins?: number;
    /** Where the copy being played lives, shown after the time ("temporary copy", "from this browser"). */
    where?: string;
  } = $props();

  let pk = $state<number[] | null>(null);
  let dur = $state(0);
  let missing = $state(false);
  // The recording lives in the cloud: "Loading from Google Drive" while it is fetched, a sign-in hint if it cannot be.
  let remote = $state(false);
  let signInNeeded = $state(false);
  let pos = $state(0);
  let raf = 0;

  $effect(() => {
    const want = id;
    pk = null;
    missing = false;
    remote = false;
    signInNeeded = false;
    void isRemoteAudio(want).then((v) => {
      if (want === id) remote = v;
    });
    void loadAudio(want).then(
      (r) => {
        if (want !== id) return;
        remote = false;
        if (!r) missing = true;
        else {
          pk = peaks(r.pcm, bins);
          dur = r.pcm.length / r.rate;
        }
      },
      (e: unknown) => {
        if (want !== id) return;
        remote = false;
        if ((e as { kind?: string })?.kind === 'auth') signInNeeded = true;
        else missing = true;
      },
    );
  });
  const on = $derived(source.active(id));
  function frame() {
    if (source.active(id)) {
      pos = source.progress();
      raf = requestAnimationFrame(frame);
    } else {
      pos = 0;
      raf = 0;
    }
  }
  $effect(() => {
    if (on && !raf) raf = requestAnimationFrame(frame);
  });
  onDestroy(() => {
    cancelAnimationFrame(raf);
    if (source.current === id) source.stop();
  });

  function seek(seconds: number) {
    pos = dur > 0 ? Math.min(1, Math.max(0, seconds / dur)) : 0;
    source.seek(id, pos);
  }
</script>

{#if pk}
  <Card pad="line" data-testid="waveform">
    <div class="wave">
      <ClipButton clip={id} what="your recording" {source} />
      <div class="track">
        <RangeSlider
          class="scrub"
          look="line"
          y={28}
          min={0}
          max={dur}
          step={0.01}
          arrow={2}
          thumbs={[
            {
              id: 'at',
              value: pos * dur,
              label: 'Position in your recording',
              text: `${clock(pos * dur)} of ${clock(dur)}`,
            },
          ]}
          onchange={(_, v) => seek(v)}
          data-pos={pos.toFixed(3)}
        >
          <Wave peaks={pk} played={pos} />
        </RangeSlider>
      </div>
      <span class="num small muted times" data-testid="wave-time"
        >{clock(pos * dur)} / {clock(dur)}
        {#if where}
          <span> · {where}</span>
        {/if}
      </span>
    </div>
  </Card>
{:else if remote}
  <p class="small muted" role="status" data-testid="audio-loading">
    Loading from Google Drive…
  </p>
{:else if signInNeeded}
  <p class="small muted" data-testid="audio-signin">
    Sign in with Google in <TextLink href="#/settings">Settings</TextLink> to
    play this recording.
  </p>
{:else if missing}
  <p class="small muted" data-testid="no-recording">
    There is no saved recording for this session.
  </p>
{/if}

<style>
  .wave {
    display: flex;
    align-items: center;
    gap: var(--sp-4);
  }
  .track {
    flex: 1;
    min-width: 0;
  }
  .track :global(.scrub) {
    height: 56px;
  }
  .wave :global(.ring) {
    width: 56px;
    height: 56px;
  }
  .times {
    flex: none;
    white-space: nowrap;
  }
  @media (max-width: 639px) {
    .wave {
      gap: var(--sp-3);
    }
  }
</style>
