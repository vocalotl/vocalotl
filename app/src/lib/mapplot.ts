// What the map plot draws, worked out from the data, the size and the zoom. Pure; geometry shared with other map parts is
// in mapgeom.ts.
import { sessionDay } from './dates';
import { resPct } from './resonance';
import {
  boxFor,
  markerD,
  toScreen,
  type Box,
  type Hit,
  type View,
} from './mapgeom';

export interface MapGroup {
  /** The label in the table; `*` matches every voice. */
  label: string;
  name: string;
  shape: 'circle' | 'triangle';
  color: string;
}
const LABELLED: MapGroup[] = [
  { label: 'F', name: 'Female', shape: 'circle', color: 'var(--female)' },
  { label: 'M', name: 'Male', shape: 'triangle', color: 'var(--male)' },
];
const NEUTRAL: MapGroup[] = [
  {
    label: '*',
    name: 'Comparison voice',
    shape: 'circle',
    color: 'var(--text-muted)',
  },
];
/// The groups the voices are drawn in: by the dataset's labels, or all as one grey group.
export const groupsFor = (labels: boolean) => (labels ? LABELLED : NEUTRAL);
export const inGroup = (g: MapGroup, label: string) =>
  g.label === '*' || g.label === label;

/// Plot size: 1.1 times as tall as wide on a phone, 0.66 on a wide screen; the preview has less room for its axes.
export function plotBox(w: number, preview: boolean): Box {
  const between = (v: number, lo: number, hi: number) =>
    Math.min(Math.max(v, lo), hi);
  if (preview) {
    const h = Math.round(between(w * 0.7, 250, 520));
    return { ...boxFor(w, h), l: 46, b: 40, r: 10, t: 8 };
  }
  return boxFor(
    w,
    Math.round(
      w < 480 ? between(w * 1.1, 300, 460) : between(w * 0.66, 300, 600),
    ),
  );
}

/// How many of the voices `ids` (base positions `bx`, `by`) lie inside the plot. Runs on every frame of a zoom, for every
/// voice: it works on plain values, never on reactive ones.
export function countInView(
  ids: number[],
  bx: ArrayLike<number>,
  by: ArrayLike<number>,
  { k, x: vx, y: vy }: View,
  box: Box,
): number {
  const { l, t } = box;
  const r = box.w - box.r;
  const b = box.h - box.b;
  let n = 0;
  for (const i of ids) {
    const x = k * bx[i] + vx;
    const y = k * by[i] + vy;
    if (x >= l && x <= r && y >= t && y <= b) n++;
  }
  return n;
}

export interface Viewport {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
/// The visible part of the whole map, as fractions of the plot.
export function viewportOf(v: View, box: Box): Viewport {
  const { l, t } = box;
  const r = box.w - box.r;
  const b = box.h - box.b;
  const pw = r - l;
  const ph = b - t;
  return {
    x0: (l - v.x) / v.k / pw - l / pw,
    x1: (r - v.x) / v.k / pw - l / pw,
    y0: (t - v.y) / v.k / ph - t / ph,
    y1: (b - v.y) / v.k / ph - t / ph,
  };
}

/// Density regions with faint dots up to 2x, full dots above, with a short cross-fade: `full` goes 0 to 1.
export function dotLook(k: number): { full: number; r: number } {
  const t = Math.min(1, Math.max(0, (k - 1.8) / (2.3 - 1.8)));
  const full = t * t * (3 - 2 * t);
  return { full, r: 2 + 2.4 * full };
}

/// Panning moves the dots by a transform; their path is rebuilt only when the pan enters another cell of this size (px).
const WIN = 256;
export const panCell = (px: number) => Math.floor(px / WIN);

/// One path of all dots of a group, in zoomed units (k times base), holding the voices that can be visible anywhere in the
/// pan cell (`cx`, `cy`).
export function dotPath(
  ids: number[],
  bx: ArrayLike<number>,
  by: ArrayLike<number>,
  shape: MapGroup['shape'],
  {
    k,
    cx,
    cy,
    r,
    box,
  }: { k: number; cx: number; cy: number; r: number; box: Box },
): string {
  const x0 = box.l - 6 - (cx + 1) * WIN;
  const x1 = box.w - box.r + 6 - cx * WIN;
  const y0 = box.t - 6 - (cy + 1) * WIN;
  const y1 = box.h - box.b + 6 - cy * WIN;
  let d = '';
  for (const i of ids) {
    const x = k * bx[i];
    const y = k * by[i];
    if (x > x0 && x < x1 && y > y0 && y < y1)
      d += markerD(shape === 'circle' ? 'dot' : shape, x, y, r);
  }
  return d;
}

interface Axis {
  (v: number): number;
  domain(): number[];
  ticks(n: number): number[];
}
const within = (s: Axis, values: number[]) => {
  const [a, b] = [...s.domain()].sort((p, q) => p - q);
  return values.filter((t) => t >= a && t <= b);
};
/// Pitch ticks. Log ticks come as 1 to 9 times a power of ten: each is kept at least 44 px from the last one kept, so labels
/// never touch. The preview names a few round values.
export function pitchTicks(s: Axis, w: number, preview: boolean): number[] {
  if (preview) return within(s, [100, 200, 300]);
  const out: number[] = [];
  let last = -Infinity;
  for (const t of s.ticks(w < 480 ? 4 : 7)) {
    if (s(t) - last < 44) continue;
    out.push(t);
    last = s(t);
  }
  return out;
}
export const resonanceTicks = (s: Axis, w: number, preview: boolean) =>
  preview ? within(s, [0.8, 1, 1.2]) : s.ticks(w < 480 ? 5 : 7);

export const tickText = (v: number) =>
  Math.abs(v) >= 100
    ? v.toFixed(0)
    : String(v < 10 ? +v.toFixed(2) : +v.toFixed(1));
/// The visible ranges in words.
export const domainText = (x: number[], y: number[]) =>
  `${tickText(x[0])} to ${tickText(x[1])} Hz, resonance ${resPct(y[1])} to ${resPct(y[0])} %`;

/// The day of an earlier session.
export const trailDay = (iso?: string) =>
  iso ? sessionDay(iso) : 'an earlier day';

/// Points joined by straight lines, as path data.
export const linePath = (pts: [number, number][]) =>
  pts.length
    ? 'M' + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')
    : '';

/// How far to pan so that a base position is inside the plot, 36 px from its edges.
export function revealShift(
  v: View,
  box: Box,
  bx: number,
  by: number,
): [number, number] {
  const m = 36;
  const [x, y] = toScreen(v, bx, by);
  const shift = (p: number, lo: number, hi: number) =>
    p < lo ? lo - p : p > hi ? hi - p : 0;
  return [
    shift(x, box.l + m, box.w - box.r - m),
    shift(y, box.t + m, box.h - box.b - m),
  ];
}

/// The voice a Shift+arrow goes to: the next one in `order`, or the middle one when none is selected.
export function stepVoice(
  order: number[],
  selected: Hit | null,
  by: 1 | -1,
): number {
  const at = selected?.kind === 'ref' ? order.indexOf(selected.index) : -1;
  return at < 0
    ? order[Math.floor(order.length / 2)]
    : order[Math.min(order.length - 1, Math.max(0, at + by))];
}

export type MapAction =
  | { do: 'close' | 'play' | 'you' | 'reset' }
  | { do: 'step'; by: 1 | -1 }
  | { do: 'pan'; dx: number; dy: number }
  | { do: 'zoom'; by: number };

export const ZOOM_STEP = 1.6;
const PAN_PX = 80;
const PAN: Record<string, [number, number]> = {
  ArrowLeft: [PAN_PX, 0],
  ArrowRight: [-PAN_PX, 0],
  ArrowUp: [0, PAN_PX],
  ArrowDown: [0, -PAN_PX],
};
/// What a key does on the map, or null.
export function mapKey(
  { key, shiftKey }: { key: string; shiftKey: boolean },
  on: { interactive: boolean; hasUser: boolean; voiceSelected: boolean },
): MapAction | null {
  if (key === 'Escape') return { do: 'close' };
  if ((key === 'Enter' || key === ' ') && on.voiceSelected)
    return { do: 'play' };
  if (key === 'Home' && on.hasUser) return { do: 'you' };
  if (shiftKey && key === 'ArrowRight') return { do: 'step', by: 1 };
  if (shiftKey && key === 'ArrowLeft') return { do: 'step', by: -1 };
  if (!on.interactive) return null;
  if (PAN[key]) return { do: 'pan', dx: PAN[key][0], dy: PAN[key][1] };
  if (key === '+' || key === '=') return { do: 'zoom', by: ZOOM_STEP };
  if (key === '-' || key === '_') return { do: 'zoom', by: 1 / ZOOM_STEP };
  if (key === '0') return { do: 'reset' };
  return null;
}

/// Where a card beside a mark goes: to the other side near the right edge, above it near the bottom.
export interface TipPlace {
  x: number;
  y: number;
  tx: string;
  ty: string;
}
export function tipPlace(
  x: number,
  y: number,
  box: Box,
  o: { width: number; gap: number; low: number; up: number; down: number },
): TipPlace {
  return {
    x,
    y,
    tx: x > box.w - o.width ? `calc(-100% - ${o.gap}px)` : `${o.gap}px`,
    ty: y > box.h * o.low ? `calc(-100% + ${o.up}px)` : `-${o.down}px`,
  };
}
