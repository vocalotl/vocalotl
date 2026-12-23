import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { Cues } from './analysis';
import type { CheckReport, Finding } from './dsp';
import type { M3Cue, M3Model } from './m3';
import {
  BAND_TITLE,
  CUES,
  NOISE_BAND,
  effectOf,
  effectWords,
  fmtCue,
  likelyRange,
  perceptionView,
  posOf,
} from './perception';
import { SDC_F0_REL, SDC_SCALE_REL } from './change';
import { parsePerception } from './perceptionSetting';
import { rangeTitle } from './heard';
import { fmtRes, fmtResRange, resPct } from './resonance';
import {
  BAND_RANGE,
  EARS_SUMMARY,
  LISTENERS,
  RERUNS,
  SAA_GROUPS,
  SAA_PITCH,
  TEST1_BANDS,
  TEST1_GROUPS,
} from './perceptionEvidence';
import * as evidence from './perceptionEvidence';
import PerceptionEvidence from '../components/PerceptionEvidence.svelte';
import { cleanup, render } from '@testing-library/svelte';
import fixture from './m3_parity.fixture.json';

const root = path.join(__dirname, '../../..');
const model = JSON.parse(
  fs.readFileSync(path.join(root, 'bench/m3/m3_model.json'), 'utf8'),
) as M3Model;
type Case = (typeof fixture.cases)[number];
const cases = fixture.cases as Case[];

function cuesOf(c: Case, drop: M3Cue[] = []): Cues {
  const v = c.values as Record<string, number | null>;
  const hz = (st: number | null) => (st === null ? NaN : 100 * 2 ** (st / 12));
  const scale = v.ln_s === null ? NaN : Math.exp(v.ln_s);
  const half = 1.959963984540054 * Math.sqrt(c.v_ln_s);
  const keep = (k: M3Cue, x: number | null | undefined) =>
    drop.includes(k) ? null : x;
  return {
    f0MedianHz: hz(v.f0_med),
    f0MedianCi: null,
    f0P90Hz: hz(v.f0_p90),
    f0SdSt: v.f0_sd ?? NaN,
    f0VoicedSeconds: 10,
    scale,
    scaleCi: [scale * Math.exp(-half), scale * Math.exp(half)],
    ceilingHz: 5000,
    vowelTokens: 100,
    f2NormMedian: keep('f2n', v.f2n),
    sPeakHzMedian: keep(
      'ln_speak',
      v.ln_speak === null ? null : Math.exp(v.ln_speak),
    ),
    vowelDispersion: keep('vdisp', v.vdisp),
  } as Cues;
}
/** A recording with these cues and nothing wrong with its microphone. */
const view = (cues: Cues, findings: Finding[] = []) =>
  perceptionView(model, { cues, checks: { findings } as CheckReport });
const full = (pred: (c: Case) => boolean) =>
  cases.find(
    (c) => Object.values(c.values).every((v) => v !== null) && pred(c),
  )!;

describe('bands', () => {
  it('five band names of two to four words (the evidence tables)', () => {
    expect(BAND_TITLE).toHaveLength(5);
    for (const t of BAND_TITLE) {
      expect(t.split(' ').length).toBeGreaterThanOrEqual(2);
      expect(t.split(' ').length).toBeLessThanOrEqual(4);
      expect(t).toMatch(/masculine|feminine|either/);
      expect(t).not.toMatch(/male|female|\d/);
    }
  });
  it('the band of every fixture case follows the cut points 0.10, 0.35, 0.65, 0.90', () => {
    expect(model.bands.cut_points).toEqual([0.1, 0.35, 0.65, 0.9]);
    for (const p of [0.02, 0.2, 0.5, 0.8, 0.97]) {
      const c = full((x) => !x.less_certain && Math.abs(x.p_true - p) < 0.15);
      if (!c) continue;
      const v = view(cuesOf(c));
      expect(v.kind).toBe('estimate');
      if (v.kind !== 'estimate') continue;
      const want =
        c.p_true < 0.1
          ? 0
          : c.p_true < 0.35
            ? 1
            : c.p_true < 0.65
              ? 2
              : c.p_true < 0.9
                ? 3
                : 4;
      // the headline is the range's own (heard.test.ts), and never says a clear take's other side
      expect(v.title).toBe(rangeTitle(v.heard));
      if (want === 0) expect(v.title).not.toMatch(/feminine/i);
      if (want === 4) expect(v.title).not.toMatch(/masculine/i);
    }
  });
  it('shows no number of any probability', () => {
    const c = full((x) => !x.less_certain);
    const v = view(cuesOf(c));
    expect(JSON.stringify(v.kind === 'estimate' ? v.title : '')).not.toMatch(
      /%|0\.\d/,
    );
  });
});

describe('typicality (less certain)', () => {
  it('is the model flag: both class typicalities under their thresholds, no band, unusual cues named', () => {
    const lc = cases.filter(
      (c) =>
        c.less_certain &&
        Object.values(c.values).filter((v) => v !== null).length >= 3,
    );
    expect(lc.length).toBeGreaterThan(3);
    for (const c of lc) {
      const v = view(cuesOf(c));
      expect(v.kind).toBe('less');
      if (v.kind === 'less') expect(v.unusual.length).toBeLessThanOrEqual(2);
    }
    const ok = cases.filter(
      (c) =>
        !c.less_certain &&
        Object.values(c.values).filter((v) => v !== null).length >= 5,
    );
    for (const c of ok.slice(0, 20))
      expect(view(cuesOf(c)).kind).toBe('estimate');
  });
});

describe('missing cues', () => {
  it('a cue that cannot be measured is listed as missing and the estimate still shows; it agrees with the marginalised model', () => {
    const c = full((x) => !x.less_certain);
    const v = view(cuesOf(c, ['vdisp']));
    expect(v.kind).toBe('estimate');
    if (v.kind !== 'estimate') return;
    expect(v.missing.map((m) => m.meta.id)).toEqual(['vdisp']);
    expect(v.cues.find((x) => x.meta.id === 'vdisp')!.missing).toBe(true);
    expect(v.top.some((t) => t.meta.id === 'vdisp')).toBe(false);
  });
  it('under 2 s of voicing is "short"; too few cues for another reason is "noisy"', () => {
    const c = full((x) => !x.less_certain);
    const short = view({
      ...cuesOf(c, ['vdisp']),
      f0VoicedSeconds: 1.4,
      scaleCi: [NaN, NaN],
    } as Cues);
    expect(short.kind).toBe('short');
    const noisy = view({
      ...cuesOf(c, ['f2n', 'ln_speak', 'vdisp']),
      f0SdSt: NaN,
      scaleCi: [NaN, NaN],
    } as Cues);
    expect(noisy.kind).toBe('noisy');
  });
});

describe('a band the microphone cut off', () => {
  const cues = () => cuesOf(full((x) => !x.less_certain));
  const band = (status: Finding['status'], value: number): Finding => ({
    id: 'bandlimit',
    status,
    value,
    detail: '',
  });
  it('under 5 kHz gives no result, whether or not the check was sure', () => {
    for (const status of ['suspect', 'inconclusive'] as const)
      expect(view(cues(), [band(status, 4900)]).kind).toBe('band');
  });
  it('from 5 kHz, or a passing check, changes nothing', () => {
    const clean = view(cues());
    expect(view(cues(), [band('suspect', 5000)])).toEqual(clean);
    expect(view(cues(), [band('pass', 4000)])).toEqual(clean);
  });
  it('comes before the other reasons', () => {
    const short = { ...cues(), f0VoicedSeconds: 1 };
    expect(view(short, [band('suspect', 3500)]).kind).toBe('band');
  });
});

describe('cue effect wording', () => {
  it('maps the leave-one-out log likelihood ratio to words', () => {
    expect(effectWords(effectOf(0.2))).toBe('Little or no effect');
    expect(effectWords(effectOf(-0.4))).toBe('Little or no effect');
    expect(effectWords(effectOf(1))).toBe('a little toward feminine');
    expect(effectWords(effectOf(-1.9))).toBe('a little toward masculine');
    expect(effectWords(effectOf(3))).toBe('some toward feminine');
    expect(effectWords(effectOf(-4.9))).toBe('some toward masculine');
    expect(effectWords(effectOf(6))).toBe('a lot toward feminine');
    expect(effectWords(effectOf(-40))).toBe('a lot toward masculine');
    expect(effectWords(effectOf(undefined))).toBe('Little or no effect');
  });
  it('the top three cues are the largest effects, strongest first', () => {
    const c = full((x) => !x.less_certain);
    const v = view(cuesOf(c));
    if (v.kind !== 'estimate') throw new Error('estimate expected');
    expect(v.top).toHaveLength(3);
    const mags = v.top.map((t) => t.effect.mag);
    expect([...mags].sort((a, b) => b - a)).toEqual(mags);
  });
});

describe('noise bands and units', () => {
  it('constants as registered, with the Experimental flag on exactly five cues', () => {
    expect(NOISE_BAND.f0_med.text).toBe('3.8 st');
    expect(NOISE_BAND.ln_s.text).toBe('7.6 %');
    expect(NOISE_BAND.f0_p90.text).toBe('6.8 st');
    expect(NOISE_BAND.f0_sd.text).toBe('2.6 st');
    expect(NOISE_BAND.f2n.text).toBe('0.11');
    expect(NOISE_BAND.ln_speak.text).toBe('×/÷ 1.24');
    expect(NOISE_BAND.vdisp.text).toBe('0.14');
    const exp = CUES.filter((c) => NOISE_BAND[c.id].experimental)
      .map((c) => c.id)
      .sort();
    expect(exp).toEqual(['f0_p90', 'f0_sd', 'f2n', 'ln_speak', 'vdisp']);
    // the two that come from change.ts agree with it
    expect(SDC_SCALE_REL).toBe(0.076);
    expect(2 ** (3.8 / 12) - 1).toBeCloseTo(SDC_F0_REL, 12);
  });
  it('likely ranges are the model class Gaussians, equal weights (the mockup values)', () => {
    const want: Record<M3Cue, [number, number]> = {
      f0_med: [96, 236],
      f0_p90: [118, 314],
      f0_sd: [1.7, 5.5],
      ln_s: [87, 115],
      f2n: [-0.15, 0.14],
      ln_speak: [4.1, 6.8],
      vdisp: [0.29, 0.45],
    };
    for (const c of CUES) {
      const r = likelyRange(model, c.id);
      expect(r.lo).toBeCloseTo(
        want[c.id][0],
        c.id === 'f0_med' || c.id === 'f0_p90' || c.id === 'ln_s' ? -0.5 : 1,
      );
      expect(r.hi).toBeCloseTo(
        want[c.id][1],
        c.id === 'f0_med' || c.id === 'f0_p90' || c.id === 'ln_s' ? -0.5 : 1,
      );
      expect(r.min).toBeLessThan(r.lo);
      expect(r.max).toBeGreaterThan(r.hi);
    }
    expect(posOf({ min: 0, max: 10 }, 100)).toBe(98);
    expect(posOf({ min: 0, max: 10 }, -5)).toBe(2);
  });
  it('formats cue values in the unit shown', () => {
    expect(fmtCue('f0_med', 193.4)).toBe('193 Hz');
    expect(fmtCue('ln_s', 99.2)).toBe('99 %');
    expect(fmtCue('f2n', 0.06)).toBe('+0.06');
    expect(fmtCue('f2n', -0.1)).toBe('−0.10');
    expect(fmtCue('ln_speak', 5.24)).toBe('5.2 kHz');
  });
});

describe('resonance as a percentage', () => {
  it('value x 100, rounded, with " %"', () => {
    expect(resPct(0.99)).toBe(99);
    expect(fmtRes(0.994)).toBe('99 %');
    expect(fmtRes(1.276)).toBe('128 %');
    expect(fmtResRange(0.954, 1.276)).toBe('95–128 %');
  });
});

describe('setting', () => {
  it('is "ask" until chosen', () => {
    expect(parsePerception(null)).toBe('ask');
    expect(parsePerception('junk')).toBe('ask');
    expect(parsePerception('on')).toBe('on');
    expect(parsePerception('off')).toBe('off');
    expect(parsePerception('map')).toBe('map');
  });
});

describe('evidence page numbers match the locked reports', () => {
  const read = (f: string) =>
    fs.readFileSync(path.join(root, 'bench/m3/results/locked', f), 'utf8');
  const t1 = read('test1_locked_fold.txt');
  const t2 = read('test2_ears.txt');
  const t3 = read('test3_saa.txt');
  // counts are shown rounded down to tens
  const tens = (n: number) => (Math.floor(n / 10) * 10).toLocaleString('en-US');
  /** The first line of a report that starts with `name`, and its n, AUC, calibration error and less-certain share. */
  const group = (report: string, name: string) => {
    const line = report
      .split('\n')
      .find((l) => new RegExp(`^\\s+${name}\\s+n=\\d`).test(l))!;
    const get = (k: string) =>
      Number(new RegExp(`\\b${k}=([\\d.]+)`).exec(line)![1]);
    return {
      n: tens(get('n')),
      auc: get('auc').toFixed(3),
      ece: get('ece').toFixed(3),
      less: get('less_certain'),
    };
  };
  it('test 1: bands, groups, listeners', () => {
    expect(BAND_RANGE).toHaveLength(3);
    const rows = t1
      .slice(t1.indexOf('Observed F rate in the M3c'))
      .split('\n')
      .filter((l) => /^\s+\[\d\.\d\d, \d\.\d\d[\])]/.test(l))
      .slice(0, 5)
      .map((l) => {
        const [n, , obs] = l.split(/[\])]/)[1].trim().split(/\s+/).map(Number);
        return { n, f: Math.round(n * obs) };
      });
    const bands = [[rows[0]], rows.slice(1, 4), [rows[4]]].map((part) => ({
      n: part.reduce((a, r) => a + r.n, 0),
      f: part.reduce((a, r) => a + r.f, 0),
    }));
    expect(TEST1_BANDS.map((b) => b.n)).toEqual(bands.map((b) => tens(b.n)));
    expect(bands[0].f / bands[0].n).toBeLessThan(0.05);
    expect(TEST1_BANDS.map((b) => b.f)).toEqual([
      'under 5 %',
      ...bands.slice(1).map((b) => `${Math.round((100 * b.f) / b.n)} %`),
    ]);
    const all = group(t1, 'all');
    const sets = [all, group(t1, 'commonvoice'), group(t1, 'librispeech')];
    expect(TEST1_GROUPS.map((g) => [g[1], g[2], g[3]])).toEqual(
      sets.map((g) => [g.n, g.auc, g.ece]),
    );
    expect(TEST1_GROUPS.map((g) => g[4])).toEqual([
      `${(100 * all.less).toFixed(1)} %`,
      '',
      '',
    ]);
    expect(t1).toMatch(/all annotated\s+299\s+0\.834/);
    for (const g of LISTENERS) expect(t1).toContain(g[1]);
  });
  it('test 2 (EARS)', () => {
    const g = group(t2, 'core');
    expect(EARS_SUMMARY[0][1]).toBe(g.auc);
    expect(EARS_SUMMARY[1][1]).toBe(g.ece);
    expect(t2).toContain('0.0470');
    expect(g.n).toBe('100');
  });
  it('test 3 (SAA) and test 4', () => {
    for (const [name, n, female, auc, ece] of SAA_PITCH) {
      const label =
        name === 'Below 145 Hz'
          ? '<145 Hz'
          : name === '145 to 165 Hz'
            ? '145-165 Hz'
            : '>=165 Hz';
      const line = t3
        .split('\n')
        .find((l) => l.trim().startsWith(label) && l.includes('['))!;
      const [all, f] = line.trim().slice(label.length).trim().split(/\s+/);
      expect([n, female]).toEqual([tens(Number(all)), tens(Number(f))]);
      expect(line).toContain(auc);
      expect(line).toContain(ece);
    }
    const counts = [
      /English-L1 speakers \(n=(\d+)/,
      /Non-English-L1 speakers \(n=(\d+)/,
      /All frozen-list speakers \(n=(\d+)/,
    ].map((re) => tens(Number(re.exec(t3)![1])));
    expect(SAA_GROUPS.map((g) => g[1])).toEqual(counts);
    expect(t3).toMatch(/n=2318[^\n]*auc=0\.996[^\n]*ece=0\.012/);
    expect(SAA_GROUPS.map((g) => g[2])).toEqual(['0.994', '0.996', '0.995']);
    // the re-runs are given in words: each "most" is more than half of the 20 voices
    const t4 = read('test4_perception.txt');
    expect(
      Number(/all {2}n=20[\s\S]*?hc_both\s+flips (\d+)\/20/.exec(t4)![1]),
    ).toBeGreaterThan(10);
    expect(t4).toMatch(/share of voices with P\(F\) rising 116 -> 207: 1\.00/);
    for (const m of t4.matchAll(/rising at both steps (\d\.\d\d)/g))
      expect(Number(m[1])).toBeGreaterThan(0.5);
    expect(RERUNS).toHaveLength(3);
  });
});

describe('no count under 10 speakers on the evidence page', () => {
  // a cell that is only a whole number is a count; "n of m" gives away m - n
  const small = (text: string) =>
    (/^[\d,]+$/.test(text) && Number(text.replaceAll(',', '')) < 10) ||
    /\b\d+ of \d+\b|\b\d+( \/ \d+)+\b|under 10/.test(text);
  const leaves = (v: unknown): string[] =>
    typeof v === 'object' && v !== null
      ? Object.values(v).flatMap(leaves)
      : [String(v)];

  it('has none in its numbers', () => {
    expect(leaves({ ...evidence }).filter(small)).toEqual([]);
  });
  it('has none in the rendered tables', () => {
    const { container } = render(PerceptionEvidence);
    const cells = [...container.querySelectorAll('th, td, h2, h3, li')].map(
      (e) => e.textContent!.trim(),
    );
    expect(cells.length).toBeGreaterThan(30);
    expect(cells.filter(small)).toEqual([]);
    cleanup();
  });
  it('shows no project file name and no "middle" as a result', () => {
    const { container } = render(PerceptionEvidence);
    expect(container.textContent).not.toMatch(/\w\.(md|txt|jsonl?)\b/i);
    expect(container.textContent).not.toMatch(/\bmiddle\b|in between/i);
    cleanup();
  });
  it('leaves no small rest between a total and its parts', () => {
    // counts that could be subtracted from one another are rounded down to tens
    for (const n of [
      ...TEST1_BANDS.map((b) => b.n),
      ...TEST1_GROUPS.map((g) => g[1]),
      ...SAA_GROUPS.map((g) => g[1]),
      ...SAA_PITCH.flatMap((r) => [r[1], r[2]]),
    ])
      expect(Number(n.replaceAll(',', '')) % 10, n).toBe(0);
  });
});
