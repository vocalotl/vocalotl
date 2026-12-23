// The map's voices are plotted with the same pitch as the user's: the speech-gated, hum-cleaned median (f0g_median_hz).
// Reads public/data/reference.json, so run `npm run prepare-data` first (as for the other reference-table tests).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (p: string) =>
  readFileSync(resolve(process.cwd(), '..', p), 'utf8');

interface Row {
  corpus: string;
  speaker: string;
  status: string;
  cues: { f0_median_hz: number; f0g_median_hz: number };
}

describe('reference table pitch', () => {
  const split = JSON.parse(read('data/splits/m3_speakers.json')) as {
    speakers: { corpus: string; speaker: string; fold: string | number }[];
  };
  const excluded = JSON.parse(read('data/validation/exclusions.json')) as {
    speakers: Record<string, unknown>;
  };
  const dev = new Set(
    split.speakers
      .filter((s) => s.fold !== 'test' && s.fold !== 'excluded')
      .map((s) => `${s.corpus}/${s.speaker}`)
      .filter((k) => !(k in excluded.speakers)),
  );
  // the table's row order: LibriSpeech then VCTK, in the order of the speaker tables
  const rows = ['librispeech', 'vctk']
    .flatMap((f) =>
      read(`data/cues/${f}.speakers.v3.jsonl`)
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l) as Row),
    )
    .filter((r) => r.status === 'ok' && dev.has(`${r.corpus}/${r.speaker}`));
  const ref = JSON.parse(read('app/public/data/reference.json')) as {
    f0: number[];
  };

  it('is the gated median of every dev voice, never the ungated one', () => {
    // the two columns differ by over a semitone for some voices, so the comparison below tells them apart
    expect(
      rows.some(
        (r) =>
          Math.abs(12 * Math.log2(r.cues.f0g_median_hz / r.cues.f0_median_hz)) >
          1,
      ),
    ).toBe(true);
    // no voice is left out for want of a gated value, and there is no fallback
    expect(ref.f0).toEqual(rows.map((r) => +r.cues.f0g_median_hz.toFixed(2)));
  });
});
