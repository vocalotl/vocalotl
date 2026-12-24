<script lang="ts">
  import { tick, type Component } from 'svelte';
  import Card from '../../design/Card.svelte';
  import Button from '../../design/Button.svelte';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import Users from '@lucide/svelte/icons/users';
  import Ear from '@lucide/svelte/icons/ear';
  import Ruler from '@lucide/svelte/icons/ruler';
  import Volume from '@lucide/svelte/icons/volume-2';
  import { GROUPS } from '../../lib/references';

  /** The entry a source link asked for: it gets the focus and a bar at its side. */
  let { here }: { here: string | null } = $props();

  const ICONS: Record<
    string,
    Component<{ size?: number; 'aria-hidden'?: 'true' }>
  > = {
    users: Users,
    ear: Ear,
    ruler: Ruler,
    'volume-2': Volume,
  };
  // the citation's italics are the only markup in it
  const parts = (cite: string) => cite.split(/<\/?i>/);
  const shown = (url: string) => url.replace('https://', '').replace(/\/$/, '');

  $effect(() => {
    const id = here;
    if (!id) return;
    void tick().then(() =>
      requestAnimationFrame(() => {
        const e = document.getElementById(`ref-${id}`);
        e?.scrollIntoView({ block: 'center' });
        e?.focus({ preventScroll: true });
      }),
    );
  });
</script>

<Card as="section" aria-labelledby="o">
  <h2 id="o">The results are our own</h2>
  <p class="tx">
    We ran the tests. The people below made the voices, studies and programs we
    used. They have not checked our results.
  </p>
  <Button
    class="own"
    icon={ExternalLink}
    href="https://github.com/vocalotl/vocalotl"
    target="_blank"
    rel="noreferrer"
    >Our test data and code<span class="sr-only">
      (opens in a new tab)</span
    ></Button
  >
</Card>

{#each GROUPS as g, k (g.title)}
  {@const Icon = ICONS[g.icon]}
  <Card as="section" aria-labelledby="g{k}">
    <div class="ch">
      <span class="ic"><Icon size={22} aria-hidden="true" /></span>
      <h2 id="g{k}">{g.title}</h2>
    </div>
    <ul class="refs">
      {#each g.refs as r (r.id)}
        <li id="ref-{r.id}" tabindex="-1" class={[here === r.id && 'here']}>
          <h3>{r.name}</h3>
          <p>{r.use}</p>
          <p class="cit">
            {#each parts(r.cite) as p, i (i)}
              {#if i % 2}
                <i>{p}</i>
              {:else}
                {p}
              {/if}
            {/each}
          </p>
          <a href={r.url} target="_blank" rel="noreferrer"
            ><ExternalLink size={16} aria-hidden="true" /><span
              >{shown(r.url)}</span
            ><span class="sr-only"> (opens in a new tab)</span></a
          >
        </li>
      {/each}
    </ul>
  </Card>
{/each}
