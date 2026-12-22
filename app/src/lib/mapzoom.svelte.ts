// Zoom and pan of the map plot (d3-zoom): one render per animation frame, animated moves for keys and buttons, and the
// position a move is heading to, so repeated presses add up.
import { flushSync } from 'svelte';
import { select } from 'd3-selection';
import {
  zoom,
  zoomIdentity,
  zoomTransform,
  type ZoomTransform,
} from 'd3-zoom';
import 'd3-transition';
import { IDENTITY, type Box, type View } from './mapgeom';
import { ease, parseMs } from './mapmotion';

const MAX_K = 12;

function duration(): number {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return 0;
  const css = getComputedStyle(document.documentElement);
  return parseMs(css.getPropertyValue('--dur-3')) || 320;
}

export class MapZoom {
  view = $state.raw<View>(IDENTITY);
  #svg: SVGSVGElement | null = null;
  #target: ZoomTransform = zoomIdentity;
  #pending: View | null = null;
  #raf = 0;
  readonly #zoom = zoom<SVGSVGElement, unknown>().scaleExtent([1, MAX_K]);

  /** Where the view is heading. */
  get target(): View {
    return this.#target;
  }

  /** Listen to wheel, drag and pinch on `svg`, with the plot's size as the limit. Returns the cleanup. */
  attach(svg: SVGSVGElement, w: number, h: number): () => void {
    this.#svg = svg;
    const all: [[number, number], [number, number]] = [
      [0, 0],
      [w, h],
    ];
    this.#zoom.extent(all).translateExtent(all);
    this.#zoom.on('zoom', (e) => {
      if (e.sourceEvent) this.#target = e.transform; // a gesture interrupts any animation
      this.#schedule(e.transform);
    });
    // the second call keeps the view legal after a resize
    select(svg).call(this.#zoom).call(this.#zoom.transform, zoomTransform(svg));
    return () => {
      select(svg).on('.zoom', null);
      this.#svg = null;
    };
  }
  dispose() {
    if (this.#raf) cancelAnimationFrame(this.#raf);
  }

  #schedule(t: View) {
    this.#pending = { k: t.k, x: t.x, y: t.y };
    if (this.#raf) return;
    this.#raf = requestAnimationFrame(() => {
      this.#raf = 0;
      if (!this.#pending) return;
      const t0 = performance.now();
      this.view = this.#pending;
      this.#pending = null;
      flushSync();
      (window as unknown as { __mapPerf?: number[] }).__mapPerf?.push(
        performance.now() - t0,
      );
    });
  }
  #goto(t: ZoomTransform) {
    if (!this.#svg) return;
    this.#target = t;
    const ms = duration();
    const s = select(this.#svg);
    if (ms)
      s.transition().duration(ms).ease(ease).call(this.#zoom.transform, t);
    else s.call(this.#zoom.transform, t);
  }

  reset() {
    this.#goto(zoomIdentity);
  }
  pan(dx: number, dy: number) {
    const t = this.#target;
    this.#goto(zoomIdentity.translate(t.x + dx, t.y + dy).scale(t.k));
  }
  /** Zoom by a factor around a point of the screen. */
  by(f: number, [cx, cy]: [number, number]) {
    const t = this.#target;
    const k = Math.min(MAX_K, Math.max(1, t.k * f));
    this.#goto(
      zoomIdentity
        .translate(cx - ((cx - t.x) / t.k) * k, cy - ((cy - t.y) / t.k) * k)
        .scale(k),
    );
  }
  /** Bring a base position to a point of the screen, at 4x or closer. */
  centre(bx: number, by: number, [cx, cy]: [number, number]) {
    const k = Math.max(this.#target.k, 4);
    this.#goto(zoomIdentity.translate(cx - k * bx, cy - k * by).scale(k));
  }
}

/// The middle of the plot.
export const middleOf = (box: Box): [number, number] => [
  (box.l + box.w - box.r) / 2,
  (box.t + box.h - box.b) / 2,
];
