<script lang="ts">
  // The `Mark` of a comparison group or of you, with a name when no word stands beside it. Goes when the screens use `Mark`.
  import Mark from './Mark.svelte';
  let { group, label }: { group: 'female' | 'male' | 'you'; label?: string } =
    $props();
</script>

<Mark kind={group} />
{#if label}
  <span class="sr-only">{label}</span>
{/if}
