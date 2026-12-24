<script lang="ts">
  // What a test page rests on: when, on whom, what is not known, and the sources.
  import Card from '../../design/Card.svelte';
  import { accuracyHref } from '../../lib/accuracy';
  import { refName } from '../../lib/references';
  let { rows, refs }: { rows: [string, string][]; refs: string[] } = $props();
</script>

<Card as="section" aria-labelledby="ab">
  <h2 id="ab">About our tests</h2>
  <dl class="ab">
    {#each rows as [term, text] (term)}
      <div>
        <dt>{term}</dt>
        <dd>{text}</dd>
      </div>
    {/each}
  </dl>
  <h3 class="srch" id="srch">Sources</h3>
  <ul class="srcs" aria-labelledby="srch">
    {#each refs as r (r)}
      <li>
        <a href={accuracyHref('references', r)}>{refName(r)}</a>
      </li>
    {/each}
  </ul>
</Card>

<style>
  .ab {
    display: grid;
    gap: var(--sp-3);
  }
  .ab > div {
    display: grid;
    grid-template-columns: 7rem minmax(0, 1fr);
    gap: 0 var(--sp-3);
  }
  dt {
    color: var(--text-muted);
  }
  .srcs {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--sp-5);
  }
  .srcs a {
    display: inline-flex;
    align-items: center;
    min-height: var(--touch);
    min-width: var(--touch);
  }
  @media (max-width: 639px) {
    .ab > div {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
