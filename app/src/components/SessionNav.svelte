<script lang="ts">
  // Previous and next session of a session page; an end of the list is a disabled button.
  import type { Session } from '../lib/storage';
  import { sessionDay } from '../lib/dates';
  import RoundButton from '../design/RoundButton.svelte';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';

  let { older, newer }: { older: Session | null; newer: Session | null } =
    $props();
  const steps = $derived([
    {
      s: older,
      name: 'Previous session',
      icon: ChevronLeft,
      testid: 'prev-session',
    },
    {
      s: newer,
      name: 'Next session',
      icon: ChevronRight,
      testid: 'next-session',
    },
  ]);
</script>

<div class="sessnav" role="group" aria-label="Sessions">
  {#each steps as { s, name, icon, testid } (name)}
    {#if s}
      {@const label = `${name}, ${sessionDay(s.createdAt)}`}
      <RoundButton
        {icon}
        {label}
        title={label}
        href="#/session/{s.id}"
        data-testid={testid}
      />
    {:else}
      <RoundButton {icon} label="{name} (none)" disabled />
    {/if}
  {/each}
</div>

<style>
  .sessnav {
    display: flex;
    gap: var(--sp-1);
    align-self: center;
  }
</style>
