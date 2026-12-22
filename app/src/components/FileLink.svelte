<script lang="ts">
  // "Use a file": analyse a recording that is already on the device.
  import Upload from '@lucide/svelte/icons/upload';
  let { onfile }: { onfile: (e: Event) => void } = $props();
</script>

<label class="filelink">
  <Upload size={18} aria-hidden="true" />
  Use a file
  <input
    type="file"
    accept="audio/*"
    class="sr-only"
    onchange={onfile}
    data-testid="file-input"
  />
</label>

<style>
  .filelink {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--sp-2);
    min-height: var(--touch);
    padding: 0 var(--sp-3);
    border-radius: var(--r-md);
    color: var(--accent-link, var(--accent));
    font-weight: var(--fw-semibold);
    cursor: pointer;
    transition: background-color var(--dur-instant) var(--ease-standard);
  }
  .filelink:hover {
    background: var(--accent-soft);
  }
  .filelink:focus-within {
    outline: 3px solid var(--focus-ring);
    outline-offset: 2px;
  }
</style>
