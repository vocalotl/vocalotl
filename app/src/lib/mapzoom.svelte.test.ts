import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MapZoom, middleOf } from './mapzoom.svelte';

const box = { w: 400, h: 300, l: 50, r: 10, t: 10, b: 40 };
const frame = () => new Promise((r) => requestAnimationFrame(r));
let svg: SVGSVGElement;
let zoom: MapZoom;
let detach: () => void;

beforeEach(() => {
  // reduced motion: every move is one step
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  document.body.append(svg);
  zoom = new MapZoom();
  detach = zoom.attach(svg, box.w, box.h);
});
afterEach(() => {
  detach();
  zoom.dispose();
  svg.remove();
  vi.unstubAllGlobals();
});

describe('MapZoom', () => {
  it('zooms around a point, which stays where it is', async () => {
    const [cx, cy] = middleOf(box);
    expect([cx, cy]).toEqual([220, 135]);
    zoom.by(2, [cx, cy]);
    await frame();
    expect(zoom.view).toEqual({ k: 2, x: -cx, y: -cy });
  });
  it('presses add up before the first is drawn, and stop at 1x and 12x', async () => {
    zoom.by(2, [200, 150]);
    zoom.by(2, [200, 150]);
    expect(zoom.target.k).toBe(4);
    zoom.by(100, [200, 150]);
    expect(zoom.target.k).toBe(12);
    zoom.by(0.001, [200, 150]);
    expect(zoom.target.k).toBe(1);
    zoom.reset();
    await frame();
    expect(zoom.view).toEqual({ k: 1, x: 0, y: 0 });
  });
  it('centres a voice at 4x or closer', () => {
    zoom.centre(100, 80, [220, 135]);
    expect(zoom.target).toMatchObject({ k: 4, x: 220 - 400, y: 135 - 320 });
    zoom.by(2, [220, 135]);
    zoom.centre(100, 80, [220, 135]);
    expect(zoom.target.k).toBe(8);
  });
  it('pans by pixels', () => {
    zoom.by(2, [200, 150]);
    const { x, y } = zoom.target;
    zoom.pan(80, -80);
    expect(zoom.target).toMatchObject({ k: 2, x: x + 80, y: y - 80 });
  });
  it('does nothing once detached', () => {
    detach();
    zoom.by(2, [200, 150]);
    expect(zoom.target.k).toBe(1);
  });
});
