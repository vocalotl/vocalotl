<script lang="ts">
  // "Before you record" (design: docs/design/mockups/first-use.html): shown once, before the first sound check. What the
  // app does with your voice, then the three storage decisions. The Back and stepper live in the focus header.
  import ShieldCheck from '@lucide/svelte/icons/shield-check';
  import Mic from '@lucide/svelte/icons/mic';
  import Button from '../design/Button.svelte';
  import Dock from '../design/Dock.svelte';
  import IconBadge from '../design/IconBadge.svelte';
  import TextLink from '../design/TextLink.svelte';
  import Title from '../design/Title.svelte';
  import StorageDecisions from './StorageDecisions.svelte';
  import { registeredDestinations } from '../lib/destination';
  import { storageSettings } from '../lib/settingsStore.svelte';

  let {
    oncontinue,
    opening = false,
    destinations = registeredDestinations(),
  }: {
    oncontinue: () => void;
    opening?: boolean;
    destinations?: ReturnType<typeof registeredDestinations>;
  } = $props();
</script>

<div class="fu">
  <Title size="page" data-autofocus tabindex="-1">Before you record</Title>
  <ul class="facts" aria-label="What happens to your recording">
    <li>
      <IconBadge icon={ShieldCheck} name="shield-check" tile="accent" />
      <b>Analysis happens on this device.</b>
    </li>
    <li>
      <IconBadge icon={Mic} name="mic" tile="accent" />
      <b>The microphone is used only while you record.</b>
    </li>
  </ul>
  <StorageDecisions
    bind:keepRecordings={storageSettings.keepRecordings}
    bind:keepProgress={storageSettings.keepProgress}
    bind:destinationId={storageSettings.destinationId}
    {destinations}
    idPrefix="fu"
  />
  <p class="small muted">
    Change these later in <TextLink href="#/settings">Settings</TextLink>.
  </p>
</div>

<Dock label="Continue">
  <div class="go">
    <Button
      variant="primary"
      size="lg"
      onclick={oncontinue}
      busy={opening}
      data-testid="first-use-continue"
      >Continue</Button
    >
  </div>
</Dock>

<style>
  .fu {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
  }
  .facts {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .facts li {
    display: flex;
    gap: var(--sp-3);
    align-items: center;
  }
  .go {
    flex: 1;
    display: grid;
    max-width: 420px;
    margin: 0 auto;
  }
</style>
