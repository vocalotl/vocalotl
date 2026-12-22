// How the three preset bands are painted, shared by the trace, the target strip and the swatches.
import type { PresetId } from './livetarget';

/** Fill of a band; Androgynous is a hatch (a pattern from LiveBandDefs with the same `prefix`), the others a tint. */
export const bandFill = (k: PresetId, selected: boolean, prefix: string) =>
  k === 'andro'
    ? `url(#${prefix}-${selected ? 'k' : 'h'})`
    : `var(--${k === 'masc' ? 'male' : 'female'}-band${selected ? '-core' : ''})`;

export const bandStroke = (k: PresetId) =>
  k === 'masc'
    ? 'var(--male)'
    : k === 'fem'
      ? 'var(--female)'
      : 'var(--text-muted)';
