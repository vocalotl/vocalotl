// The measures Live can show, each behind an availability flag. A measure is switched on only when its live check has
// passed (docs/design/live.md, "Owner approval"); an off measure is not rendered and has no row in the target sheet.
export type MeasureId = 'pitch' | 'resonance' | 'weight' | 'breathiness';

export const MEASURES: Record<
  MeasureId,
  {
    name: string;
    icon: 'audio-lines' | 'waves' | 'scale' | 'wind';
    available: boolean;
    own: boolean;
  }
> = {
  pitch: { name: 'Pitch', icon: 'audio-lines', available: true, own: false },
  resonance: { name: 'Resonance', icon: 'waves', available: false, own: false },
  weight: { name: 'Weight', icon: 'scale', available: false, own: true },
  breathiness: {
    name: 'Breathiness',
    icon: 'wind',
    available: true,
    own: true,
  },
};

export const availableMeasures = (m = MEASURES): MeasureId[] =>
  (Object.keys(m) as MeasureId[]).filter((k) => m[k].available);
