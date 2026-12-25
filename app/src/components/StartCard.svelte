<script lang="ts">
  // Home after one session, without a goal: where you started, and what comes next. Not a link: only the goal row is one.
  import { dateText } from '../lib/dates';
  import type { Session } from '../lib/storage';
  import Card from '../design/Card.svelte';
  import CardHead from '../design/CardHead.svelte';
  import FirstNext from '../design/FirstNext.svelte';
  import GoalRow from './GoalRow.svelte';
  import ChartSpline from '@lucide/svelte/icons/chart-spline';

  let { first }: { first: Session } = $props();
</script>

<Card as="section" aria-labelledby="ch" data-testid="change">
  <div class="fill">
    <CardHead icon={ChartSpline} title="Your start" id="ch" />
    <div class="track">
      <FirstNext
        first={{ name: 'First', text: dateText(first.createdAt) }}
        next={{ name: 'Next', text: 'Another day' }}
      />
      <p class="muted sm">Record again to see change.</p>
    </div>
    <GoalRow />
  </div>
</Card>

<style>
  .fill {
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  .track {
    flex: 1;
    display: grid;
    align-content: center;
    gap: var(--sp-5);
    padding: var(--sp-5) 0;
    text-align: center;
  }
  p {
    margin: 0;
  }
</style>
