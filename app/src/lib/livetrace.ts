// The Live trace: frames from the pitch engine become one point per 100 ms (the median of the counted readings of that
// slice, or of the flagged ones when none were counted, which makes the point uncertain), then runs of points to draw.
import { HOP_S, type Frame } from './livepitch';

export const BIN_S = 0.1;
export interface TracePoint {
  /** Seconds from the left edge of the window. */
  t: number;
  f: number;
  /** Uncertain: only flagged readings (unsure or an octave jump) in this slice. */
  u: boolean;
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Points for the window that starts at frame `from` and lasts `spanS` seconds. Slices with no voice give no point. */
export function tracePoints(frames: Frame[], from: number, spanS = 10): TracePoint[] {
  const per = Math.round(BIN_S / HOP_S);
  const ok = new Map<number, number[]>();
  const flagged = new Map<number, number[]>();
  // Slices are fixed to absolute frame numbers (frame i is in slice floor(i / per)), so a point does not change as the window scrolls:
  // slices counted from the left edge moved with every update (40 ms) and every point of the line jumped (round 2 of
  // docs/research/prereg-live-pitch-smoothing-2.md). A slice whose middle has scrolled past the left edge is dropped.
  const b0 = Math.floor(from / per);
  for (const fr of frames) {
    if (fr.f <= 0 || fr.st === 'gap') continue;
    const b = Math.floor(fr.i / per);
    if (b < b0 || (b + 0.5) * per < from || ((b + 0.5) * per - from) * HOP_S > spanS) continue;
    const m = fr.st === 'ok' ? ok : flagged;
    const l = m.get(b);
    if (l) l.push(fr.f);
    else m.set(b, [fr.f]);
  }
  const bins = [...new Set([...ok.keys(), ...flagged.keys()])].sort((a, b) => a - b);
  return bins.map((b) => {
    const o = ok.get(b);
    const t = ((b + 0.5) * per - from) * HOP_S;
    return o ? { t, f: median(o), u: false } : { t, f: median(flagged.get(b)!), u: true };
  });
}

export interface Run {
  u: boolean;
  pts: TracePoint[];
}
/** Runs of points of one kind; a gap of more than MAX_GAP_S, or a change between certain and uncertain, starts a new run. */
export const MAX_GAP_S = 0.3;
export function runs(points: TracePoint[]): Run[] {
  const out: Run[] = [];
  let cur: Run | null = null;
  let prev = -Infinity;
  for (const p of points) {
    if (!cur || p.t - prev > MAX_GAP_S + 1e-9 || cur.u !== p.u) {
      cur = { u: p.u, pts: [] };
      out.push(cur);
    }
    cur.pts.push(p);
    prev = p.t;
  }
  return out;
}

/** The smooth path through points given as [x, y] pairs (quadratic curves through the midpoints). */
export function smoothPath(q: [number, number][]): string {
  if (q.length < 2) return '';
  const f = (n: number) => n.toFixed(1);
  let d = `M${f(q[0][0])} ${f(q[0][1])}`;
  for (let i = 1; i < q.length - 1; i++) d += `Q${f(q[i][0])} ${f(q[i][1])} ${f((q[i][0] + q[i + 1][0]) / 2)} ${f((q[i][1] + q[i + 1][1]) / 2)}`;
  return d + `L${f(q[q.length - 1][0])} ${f(q[q.length - 1][1])}`;
}
