// Where the Live chart's "speak" hint goes: a place in the plot that no label and no target line crosses, on as few lines
// as that takes.

export type Box = { l: number; t: number; r: number; b: number };
export type Placed = { lines: string[]; y: number; lineHeight: number };

const meets = (a: Box, b: Box) =>
  a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

/** The words as ranges `[from, to]`, a line each, none wider than `room`; null when a word alone is wider. */
function wrap(
  count: number,
  widthOf: (from: number, to: number) => number,
  room: number,
): [number, number][] | null {
  const lines: [number, number][] = [];
  for (let from = 0, to = 0; from < count; from = to) {
    while (to < count && widthOf(from, to + 1) <= room) to++;
    if (to === from) return null;
    lines.push([from, to]);
  }
  return lines;
}

/**
 * `widthOf(from, to)`: the width of those words on one line. `y` is the first line's baseline; the block starts at the
 * left of `area` and lies as near its middle as the boxes in `taken` allow.
 */
export function placeHint(
  words: string[],
  widthOf: (from: number, to: number) => number,
  fontSize: number,
  area: Box,
  taken: Box[],
): Placed | null {
  // more than any face's own line, so two lines' boxes stay apart
  const lineHeight = fontSize * 1.4;
  const rights = [area.r, ...taken.map((b) => b.l)]
    .filter((r) => r > area.l)
    .sort((a, b) => b - a);
  const tries = rights
    .map((r) => wrap(words.length, widthOf, r - area.l))
    .filter((lines) => lines !== null)
    .sort((a, b) => a.length - b.length);
  for (const lines of tries) {
    const width = Math.max(...lines.map(([from, to]) => widthOf(from, to)));
    // the letters reach one font size above the first baseline and 0.3 below the last
    const height = fontSize * 1.3 + (lines.length - 1) * lineHeight;
    const middle = (area.t + area.b - height) / 2;
    for (let step = 0; step <= area.b - area.t; step++) {
      const top = middle + (step % 2 ? -(step + 1) / 2 : step / 2) * 2;
      const box = { l: area.l, t: top, r: area.l + width, b: top + height };
      if (box.t < area.t || box.b > area.b) continue;
      if (!taken.some((other) => meets(box, other)))
        return {
          lines: lines.map(([from, to]) => words.slice(from, to).join(' ')),
          y: top + fontSize,
          lineHeight,
        };
    }
  }
  return null;
}
