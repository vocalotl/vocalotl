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

/** Shows a value only after it has held for `holdMs`, so a pill does not flicker at a band edge. */
export class Settle<T> {
  #cand: T;
  #since = 0;
  #shown: T;
  constructor(
    initial: T,
    private readonly holdMs = 300,
  ) {
    this.#cand = initial;
    this.#shown = initial;
  }
  update(v: T, nowMs: number): T {
    if (v !== this.#cand) {
      this.#cand = v;
      this.#since = nowMs;
    }
    if (this.#cand !== this.#shown && nowMs - this.#since >= this.holdMs)
      this.#shown = this.#cand;
    return this.#shown;
  }

  reset(initial: T) {
    this.#cand = initial;
    this.#shown = initial;
    this.#since = 0;
  }
}
