// What the map plot draws, worked out from the data, the size and the zoom. Pure; geometry shared with other map parts is
// in mapgeom.ts.
import type { Box, View } from './mapgeom';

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
