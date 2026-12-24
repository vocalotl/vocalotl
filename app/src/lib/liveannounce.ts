// What a screen reader hears from Live: a status is announced only after it has held for HOLD_MS, and at most one
// announcement every GAP_MS (docs/design/live-review-1.md, finding 8). The value itself is never announced.
export const HOLD_MS = 1500;
export const GAP_MS = 3000;

export class Announcer {
  #cand = '';
  #since = 0;
  #said = '';
  #lastAt = -Infinity;

  /** Feed the current status text ('' for none) with the time in ms; returns the text to announce now, or null. */
  update(status: string, nowMs: number): string | null {
    if (status !== this.#cand) {
      this.#cand = status;
      this.#since = nowMs;
    }
    if (!status || status === this.#said) return null;
    if (nowMs - this.#since < HOLD_MS || nowMs - this.#lastAt < GAP_MS)
      return null;
    this.#said = status;
    this.#lastAt = nowMs;
    return status;
  }

  reset() {
    this.#cand = '';
    this.#said = '';
    this.#lastAt = -Infinity;
  }
}

/** Shows a value only after it has held for `holdMs`, so a pill does not flicker at a band edge. Values that are the
 *  `same` differ only in what rides along (the number beside a status): that follows at once, and waits while another
 *  status has yet to hold, so the two are never of different moments. While a value of another `kind` than the shown one
 *  is coming, only a change of kind starts its hold anew: a reading that hovers at a band edge still appears. */
export class Settle<T> {
  #cand: T;
  #since = 0;
  #shown: T;
  constructor(
    initial: T,
    private readonly holdMs = 300,
    private readonly same: (a: T, b: T) => boolean = Object.is,
    private readonly kind: (a: T, b: T) => boolean = same,
  ) {
    this.#cand = initial;
    this.#shown = initial;
  }
  update(v: T, nowMs: number): T {
    const held = this.kind(v, this.#shown) ? this.same : this.kind;
    if (!held(v, this.#cand)) this.#since = nowMs;
    this.#cand = v;
    if (this.same(v, this.#shown) || nowMs - this.#since >= this.holdMs)
      this.#shown = v;
    return this.#shown;
  }

  reset(initial: T) {
    this.#cand = initial;
    this.#shown = initial;
    this.#since = 0;
  }
}
