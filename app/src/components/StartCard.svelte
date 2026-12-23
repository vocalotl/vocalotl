<script lang="ts">
  // Home after one session, without a goal: where you started, and what comes next. Not a link: only the goal row is one.
  import { dateText } from '../lib/dates';
  import type { Session } from '../lib/storage';
  import Card from '../design/Card.svelte';
  import CardHead from '../design/CardHead.svelte';
  import GoalRow from './GoalRow.svelte';
  import ChartSpline from '@lucide/svelte/icons/chart-spline';

  let { first }: { first: Session } = $props();
</script>

<Card as="section" aria-labelledby="ch" data-testid="change">
  <div class="fill">
    <CardHead icon={ChartSpline} title="Your start" id="ch" />
    <div class="track">
      <div class="tl">
        <div class="dia">
          <svg width="36" height="36" aria-hidden="true">
            <circle cx="18" cy="18" r="16" fill="var(--you-halo)" />
            <path
              d="M18 8L28 18L18 28L8 18Z"
              fill="var(--you)"
              stroke="var(--you-ring)"
              stroke-width="2"
            />
          </svg>
        </div>
        <div class="ln" aria-hidden="true"></div>
        <div class="dia">
          <svg width="36" height="36" aria-hidden="true">
            <path
              d="M18 7L29 18L18 29L7 18Z"
              fill="none"
              stroke="var(--text-muted)"
              stroke-width="2"
              stroke-dasharray="4 3"
            />
          </svg>
        </div>
        <div>
          <b>First</b><span class="muted">{dateText(first.createdAt)}</span>
        </div>
        <div></div>
        <div><b>Next</b><span class="muted">Another day</span></div>
      </div>
      <p class="muted">Record again to see change.</p>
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
  .tl {
    display: grid;
    grid-template-columns: auto minmax(24px, 1fr) auto;
    column-gap: var(--sp-3);
    width: 100%;
    max-width: 420px;
    margin: 0 auto;
  }
  .tl b,
  .tl span {
    display: block;
  }
  .dia {
    display: grid;
    place-items: center;
    height: 48px;
  }
  .ln {
    align-self: center;
    border-top: 2px dashed var(--border-strong);
  }
  .muted {
    font-size: var(--fs-sm);
  }
  p {
    margin: 0;
  }
</style>
