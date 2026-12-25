<script lang="ts">
  // The first thing someone sees: pills, a large title, one line on what the app does and its two actions; beside them an
  // example of what comes out. On a narrow screen a picture stands above, centred, in place of the example.
  import type { Component, Snippet } from 'svelte';
  import FitHeadings from './FitHeadings.svelte';
  import IconBadge from './IconBadge.svelte';
  let {
    id,
    title,
    lead,
    icon,
    name,
    pills,
    actions,
    example,
    caption,
  }: {
    id: string;
    title: string;
    lead: string;
    /** The picture of a narrow screen, and its name for tests. */
    icon: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    name: string;
    pills: Snippet;
    actions: Snippet;
    /** A drawing of a result; decoration, since the words say what the app does. */
    example?: Snippet;
    caption?: string;
  } = $props();
  const PICTURE = 88;
</script>

<FitHeadings>
  <section class="hero" aria-labelledby={id}>
    <div>
      <div class="pills">{@render pills()}</div>
      <h1 {id}>{title}</h1>
      <p class="lead">{lead}</p>
      <div class="actions">{@render actions()}</div>
    </div>
    <div class="art">
      {#if example}
        <div class="preview" aria-hidden="true">
          <div class="cap">{caption}</div>
          {@render example()}
        </div>
      {/if}
      <div class="picture">
        <IconBadge {icon} {name} size={PICTURE} />
      </div>
    </div>
  </section>
</FitHeadings>

<style>
  .hero {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
    gap: var(--sp-8);
    align-items: center;
    padding: var(--sp-12) var(--sp-10);
    border: 1px solid var(--border);
    border-radius: var(--r-xl);
    background: linear-gradient(160deg, var(--accent-soft), var(--surface) 60%);
    box-shadow: var(--elev-1);
    container-type: inline-size;
  }
  .pills {
    display: flex;
    gap: var(--sp-2);
    flex-wrap: wrap;
    margin-bottom: var(--sp-5);
  }
  .pills :global(.badge) {
    max-width: 100%;
    white-space: normal;
  }
  h1 {
    margin: 0 0 var(--sp-4);
    font-size: var(--fs-4xl);
    line-height: var(--lh-front);
  }
  .lead {
    max-width: 30rem;
    margin: 0 0 var(--sp-6);
    font-size: var(--fs-lg);
    color: var(--text-muted);
  }
  .actions {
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
    padding: var(--sp-3);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    background: var(--surface);
    box-shadow: var(--elev-2);
  }
  .cap {
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    color: var(--text-muted);
    margin-bottom: var(--sp-1);
  }
  .picture {
    display: none;
  }
  @media (max-width: 899px) {
    .hero {
      grid-template-columns: minmax(0, 1fr);
      padding: var(--sp-6);
      text-align: center;
    }
    .lead {
      margin-inline: auto;
    }
    .actions,
    .pills {
      justify-content: center;
    }
    .art {
      order: -1;
    }
    .preview {
      display: none;
    }
    .picture {
      display: block;
    }
  }
  @media (max-width: 639px) {
    .hero {
      padding: var(--sp-6) var(--sp-4);
    }
    h1 {
      font-size: var(--fs-2xl);
    }
    .lead {
      font-size: var(--fs-md);
    }
  }
  /* large text on a wide screen: one column, so the title's words stay whole */
  @container (max-width: 34rem) {
    .hero > * {
      grid-column: 1 / -1;
    }
  }
</style>
