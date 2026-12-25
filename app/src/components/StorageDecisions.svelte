<script lang="ts">
  // The three storage decisions (design: docs/design/mockups/first-use.html, `assets/storage.js` decisions()): Keep
  // recordings, Keep progress, Where to store. One card and one heading each, always in this order; the place applies to
  // both kinds of data and is dimmed while both switches are off. A cloud destination is one more row under "Cloud
  // storage" (the group is absent when the build has none). Shared by "Before you record" and, later, Settings.
  import HardDrive from '@lucide/svelte/icons/hard-drive';
  import Cloud from '@lucide/svelte/icons/cloud';
  import Switch from '../design/Switch.svelte';
  import Button from '../design/Button.svelte';
  import Card from '../design/Card.svelte';
  import Badge from '../design/Badge.svelte';
  import Choice from '../design/Choice.svelte';
  import Notice from '../design/Notice.svelte';
  import Title from '../design/Title.svelte';
  import type { StorageDestination } from '../lib/destination';
  import { isFramed } from '../lib/framed';

  let {
    keepRecordings = $bindable(false),
    keepProgress = $bindable(true),
    destinationId = $bindable('browser'),
    destinations,
    idPrefix = 'dec',
    compact = false,
  }: {
    keepRecordings?: boolean;
    keepProgress?: boolean;
    destinationId?: string;
    destinations: StorageDestination[];
    idPrefix?: string;
    /** Settings: the switch names speak for themselves; the one-line explanations, the "Cloud storage" label and the sign-in note stay on the first-use screen. */
    compact?: boolean;
  } = $props();

  const none = $derived(!keepRecordings && !keepProgress);
  const local = $derived(destinations.filter((d) => d.kind === 'local'));
  const cloud = $derived(destinations.filter((d) => d.kind === 'cloud'));
  const BLURB: Record<string, string> = {
    browser: 'Anyone who uses this browser can play them.',
    drive:
      'Anyone with access to your Google account can play these recordings.',
  };
  // A cloud row can be chosen before signing in (data then stays on this device until sign-in, then uploads); its own
  // button signs in (docs/design/mockups/first-use.html?c=drive).
  const framed = isFramed();
  const signedIn = (d: StorageDestination) =>
    ['connected', 'offline'].includes(d.status().state);
  let signErr = $state('');
  let signing = $state(false);
  // one radio group: what is on this device first, then the cloud
  const places = $derived(
    [...local, ...cloud].map((d) => ({
      id: d.id,
      name: d.displayName,
      text: compact ? undefined : BLURB[d.id],
      heading: !compact && d === cloud[0] ? 'Cloud storage' : undefined,
      dest: d,
    })),
  );
  async function signIn(d: StorageDestination) {
    signErr = '';
    signing = true;
    try {
      await d.connect();
    } catch (e) {
      signErr = e instanceof Error ? e.message : 'Could not sign in.';
    } finally {
      signing = false;
    }
  }
</script>

<Card as="section" pad="even" aria-labelledby="{idPrefix}-rec">
  <div class="decrow">
    <div class="t">
      <Title size="section" id="{idPrefix}-rec">Keep recordings</Title>
      {#if !compact}
        <p class="small muted">Save your recordings to play them later.</p>
      {/if}
    </div>
    <Switch bind:checked={keepRecordings} labelledby="{idPrefix}-rec" />
  </div>
</Card>

<Card as="section" pad="even" aria-labelledby="{idPrefix}-prog">
  <div class="decrow">
    <div class="t">
      <Title size="section" id="{idPrefix}-prog">Keep progress</Title>
      {#if !compact}
        <p class="small muted">Save your results to track changes over time.</p>
      {/if}
    </div>
    <Switch bind:checked={keepProgress} labelledby="{idPrefix}-prog" />
  </div>
</Card>

<Card
  as="section"
  pad="even"
  aria-labelledby="{idPrefix}-where"
  data-testid="where-card"
  data-off={none || undefined}
>
  <div class="dec">
    <Title size="section" id="{idPrefix}-where">Where to store</Title>
    {#if none}
      <p id="{idPrefix}-why" class="small muted">
        Turn on Keep recordings or Keep progress first.
      </p>
    {/if}
    <Choice
      look="card"
      options={places}
      value={destinationId}
      onpick={(id) => (destinationId = id)}
      disabled={none}
      aria-labelledby="{idPrefix}-where"
      aria-describedby={none ? `${idPrefix}-why` : undefined}
    >
      {#snippet picture(p)}
        {#if p.dest.kind === 'local'}
          <HardDrive size={24} />
        {:else}
          <Cloud size={24} />
        {/if}
      {/snippet}
      {#snippet after(p)}
        {@const d = p.dest}
        <!-- Settings (compact) says "signed in" in the Drive group right below. -->
        {#if d.kind === 'cloud' && d.needsConnection && !(compact && signedIn(d))}
          <div class="extra">
            {#if signedIn(d)}
              <Badge kind="ok">Signed in</Badge>
            {:else}
              <Button
                variant={
                  destinationId === d.id && !none
                    ? 'primary'
                    : 'secondary'
                }
                disabled={none || framed || signing}
                onclick={() => signIn(d)}
                aria-label="Sign in with Google"
                data-testid="sign-in-{d.id}"
                >{compact ? 'Sign in' : 'Sign in with Google'}</Button
              >
              {#if destinationId === d.id && !none && !compact}
                <span class="small muted"
                  >Recordings stay on this device until you sign in.</span
                >
              {/if}
              {#if framed}
                <span class="small muted" role="alert"
                  >Open Vocalotl in its own tab to sign in.</span
                >
              {/if}
              {#if signErr}
                <Notice role="alert" data-testid="sign-in-error"
                  >{signErr}</Notice
                >
              {/if}
            {/if}
          </div>
        {/if}
      {/snippet}
    </Choice>
  </div>
</Card>

<style>
  .dec {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  p {
    margin: 0;
  }
  /* large text on a narrow screen: the switch goes under its words */
  .decrow {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-4);
  }
  .t {
    flex: 1 1 8rem;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
  }
  /* one under another at every width */
  .dec :global([role="radiogroup"]) {
    grid-template-columns: minmax(0, 1fr);
  }
  .extra {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--sp-2);
    padding: 0 var(--sp-4);
  }
</style>
