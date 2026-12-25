<script lang="ts">
  // A number with its unit, in a line of words: 44 px high. Its name is for a screen reader, because the words around it say
  // it. `onchange` gives what was typed once it is a number.
  let {
    value,
    label,
    unit,
    min,
    max,
    step = 1,
    onchange,
    ...rest
  }: {
    /** A string keeps its decimals ("3.0"). */
    value: number | string;
    label: string;
    unit?: string;
    min?: number;
    max?: number;
    step?: number;
    onchange: (value: number) => void;
    [k: string]: unknown;
  } = $props();
  function typed(e: Event & { currentTarget: HTMLInputElement }) {
    const n = e.currentTarget.valueAsNumber;
    if (Number.isFinite(n)) onchange(n);
    e.currentTarget.value = String(value);
  }
</script>

<label>
  <span class="sr-only">{label}</span>
  <input
    {...rest}
    class="num"
    type="number"
    inputmode={step % 1 ? 'decimal' : 'numeric'}
    {min}
    {max}
    {step}
    {value}
    onchange={typed}
  />
  {#if unit}
    <span class="unit">{unit}</span>
  {/if}
</label>

<style>
  label {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    min-height: var(--touch);
    padding: 0 var(--sp-3);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-md);
    background: var(--surface);
  }
  label:focus-within {
    outline: 2px solid var(--focus-ring);
    outline-offset: 2px;
  }
  /* the input itself is a whole target, as high as the field */
  input {
    width: 4ch;
    min-width: var(--touch);
    height: var(--touch);
    margin-block: calc(-1 * var(--sp-1));
    padding: 0;
    border: 0;
    outline: 0;
    background: none;
    color: var(--text);
    font: inherit;
    font-weight: var(--fw-semibold);
    text-align: right;
    appearance: textfield;
  }
  input::-webkit-inner-spin-button {
    appearance: none;
  }
  .unit {
    color: var(--text-muted);
    font-size: var(--fs-sm);
  }
</style>
