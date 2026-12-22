// usage: node bench/livevq/web/bench.mjs WASM AUDIO.f32 [throttle=4] [runs=3] [ceiling=6500]
//   Cost of the live weight and breathiness candidates in headless Chromium with CPU throttling (criterion 9 of
//   docs/research/prereg-live-vq.md). AUDIO: raw little-endian f32 at 16 kHz. Prints one JSON object: per candidate and run, the
//   mean, median, 95th percentile and worst ms per 100 ms update. Playwright comes from app/node_modules.
import { createRequire } from 'node:module';
import path from 'node:path';
import { serve } from '../../../crates/align/web/serve.mjs';
const require = createRequire(
  new URL('../../../app/package.json', import.meta.url),
);
const { chromium } = require('@playwright/test');
const [wasm, audio, throttle = '4', runs = '3', ceiling = '6500'] =
  process.argv.slice(2);
const here = path.dirname(new URL(import.meta.url).pathname);
const srv = await serve(8127, [
  here,
  path.dirname(path.resolve(wasm)),
  path.dirname(path.resolve(audio)),
]);
const browser = await chromium.launch();
const page = await browser.newPage();
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(throttle) });
page.on('console', (m) => {
  if (m.type() === 'error') console.error('page:', m.text());
});
await page.goto('http://localhost:8127/bench.html');
await page.waitForFunction('window.ready');
const pct = (a, p) => {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))];
};
const NAMES = ['W1', 'W1n', 'W1f', 'W2', 'B1', 'B1n', 'B1h'];
const out = {
  throttle: Number(throttle),
  ceiling: Number(ceiling),
  candidates: {},
};
for (let c = 0; c < NAMES.length; c++) {
  out.candidates[NAMES[c]] = [];
  for (let i = 0; i < Number(runs); i++) {
    const r = await page.evaluate((a) => window.runVq(a), {
      wasmUrl: '/' + path.basename(wasm),
      audioUrl: '/' + path.basename(audio),
      cand: c,
      ceiling: Number(ceiling),
    });
    const t = r.ticks;
    out.candidates[NAMES[c]].push({
      audioSec: r.audioSec,
      ticks: t.length,
      mean_ms: t.reduce((a, b) => a + b, 0) / t.length,
      p50_ms: pct(t, 0.5),
      p95_ms: pct(t, 0.95),
      max_ms: Math.max(...t),
      startMs: r.startMs,
      memMB: r.memMB,
    });
  }
}
console.log(JSON.stringify(out, null, 1));
await browser.close();
srv.close();
