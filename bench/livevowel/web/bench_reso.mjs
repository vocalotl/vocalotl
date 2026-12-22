// usage: node bench/livevowel/web/bench_reso.mjs DSP.wasm [throttle=4] [runs=3] [seconds=60] [window_s=the app's]
//   Cost of the live resonance update (vl_reso_push) in headless Chromium with CPU throttling, on the worst-case stream of
//   bench_reso.html (M2 of the phone and free-speech check, docs/research/prereg-live-vowels-phone-free.md). Prints JSON: per run the mean,
//   median, 95th percentile and worst ms per 100 ms push. Playwright comes from app/node_modules.
import { createRequire } from 'node:module';
import path from 'node:path';
import { serve } from '../../../crates/align/web/serve.mjs';
const require = createRequire(
  new URL('../../../app/package.json', import.meta.url),
);
const { chromium } = require('@playwright/test');
const [wasm, throttle = '4', runs = '3', sec = '60', windowS = '0'] =
  process.argv.slice(2);
const here = path.dirname(new URL(import.meta.url).pathname);
const port = 20000 + Math.floor(Math.random() * 20000);
const srv = await serve(port, [here, path.dirname(path.resolve(wasm))]);
const browser = await chromium.launch();
const page = await browser.newPage();
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(throttle) });
page.on('console', (m) => {
  if (m.type() === 'error') console.error('page:', m.text());
});
await page.goto(`http://localhost:${port}/bench_reso.html`);
await page.waitForFunction('window.ready');
const pct = (a, p) => {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))];
};
const out = {
  throttle: Number(throttle),
  wasm: path.basename(wasm),
  window_s: Number(windowS) || 10,
  runs: [],
};
for (let i = 0; i < Number(runs); i++) {
  const r = await page.evaluate((a) => window.runReso(a), {
    wasmUrl: '/' + path.basename(wasm),
    sec: Number(sec),
    windowS: Number(windowS),
  });
  const t = r.ticks;
  out.runs.push({
    audioSec: r.audioSec,
    pushes: t.length,
    readings: r.readings,
    chunks: r.chunks,
    mean_ms: t.reduce((a, b) => a + b, 0) / t.length,
    p50_ms: pct(t, 0.5),
    p95_ms: pct(t, 0.95),
    max_ms: Math.max(...t),
    memMB: r.memMB,
  });
}
console.log(JSON.stringify(out, null, 1));
await browser.close();
srv.close();
