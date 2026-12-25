<script lang="ts">
  import TextLink from '../../design/TextLink.svelte';
  import Heading from '../../design/Heading.svelte';
  // What a test page rests on: when, on whom, what is not known, and the sources.
  import Card from '../../design/Card.svelte';
  import { accuracyHref } from '../../lib/accuracy';
  import { refName } from '../../lib/references';
  let { rows, refs }: { rows: [string, string][]; refs: string[] } = $props();
</script>

<Card as="section" aria-labelledby="ab">
  <Heading id="ab">About our tests</Heading>
  <dl class="ab">
    {#each rows as [term, text] (term)}
      <div>
        <dt class="muted">{term}</dt>
        <dd>{text}</dd>
      </div>
    {/each}
  </dl>
  <Heading level={3} size="item" class="srch" id="srch">Sources</Heading>
  <ul class="srcs" aria-labelledby="srch">
    {#each refs as r (r)}
      <li>
        <TextLink href={accuracyHref('references', r)}>{refName(r)}</TextLink>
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
  .srcs {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--sp-5);
  }
  .srcs li > :global(a) {
    min-width: var(--touch);
  }
  @media (max-width: 639px) {
    .ab > div {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
