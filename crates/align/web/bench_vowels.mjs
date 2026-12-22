// usage: node bench_vowels.mjs CONFIG.json   {wasm, dsp, model, audio (.f32 16 kHz), f0 (.f32, 10 ms), throttle (4), runs (3)}
//   Cost of one resonance value per vowel in headless Chromium: ms per 100 ms block (labeller with phone search; measurement).
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { serve } from './serve.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const {
  throttle = 4,
  runs = 3,
  ...files
} = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const here = path.dirname(new URL(import.meta.url).pathname);
const dirs = Object.values(files).map((f) => path.dirname(path.resolve(f)));
const srv = await serve(8129, [here, ...new Set(dirs)]);
const browser = await chromium.launch();
const page = await browser.newPage();
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
await page.goto('http://localhost:8129/bench_vowels.html');
await page.waitForFunction('window.ready');
const urls = Object.fromEntries(
  Object.entries(files).map(([k, f]) => [k, '/' + path.basename(f)]),
);
const stats = (t) => {
  const s = [...t].sort((x, y) => x - y);
  const q = (p) =>
    +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2);
  return { p50: q(0.5), p95: q(0.95), max: q(1) };
};
const out = [];
for (let i = 0; i < runs; i++) {
  const r = await page.evaluate((a) => window.runVowels(a), urls);
  out.push({
    look: r.look,
    pieces: r.pieces,
    alignMB: r.alignMB,
    dspMB: r.dspMB,
    both: stats(r.label.map((v, k) => v + r.value[k])),
    label: stats(r.label),
    value: stats(r.value),
  });
}
console.log(JSON.stringify({ throttle, runs: out }, null, 1));
await browser.close();
srv.close();
