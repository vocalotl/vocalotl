<script lang="ts">
  // One line of text to type, under its name. `code`: a word to copy exactly, not words of one's own.
  let {
    id,
    label,
    value = $bindable(''),
    code = false,
    ...rest
  }: {
    id: string;
    label: string;
    value?: string;
    code?: boolean;
    [k: string]: unknown;
  } = $props();
</script>

<div class="field">
  <label for={id} id="{id}-label">{label}</label>
  <input
    {id}
    type="text"
    class:code
    bind:value
    autocapitalize={code ? 'off' : undefined}
    spellcheck={code ? 'false' : undefined}
    {...rest}
  />
</div>

<style>
  .field {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
  }
  label {
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
  }
  input {
    width: 100%;
    min-width: 0;
    height: var(--touch);
    padding: 0 var(--sp-3);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-sm);
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-weight: var(--fw-medium);
  }
  .code {
    border-width: 1.5px;
    font-family: var(--font-mono);
    font-weight: var(--fw-regular);
  }
</style>
