// usage: node bench_livevowel.mjs CONFIG.json   {wasm, model, audio (.f32 16 kHz), throttle (4), runs (3)}
//   Cost of the live vowel labeller in headless Chromium (criterion 9 of docs/research/prereg-live-vowels.md): ms per 100 ms block.
//   (One argument: serve.mjs reads argv[4].)
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs';
import { serve } from './serve.mjs';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const { wasm, model, audio, throttle = 4, runs = 3 } = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const here = path.dirname(new URL(import.meta.url).pathname);
const srv = await serve(8127, [here, path.dirname(path.resolve(wasm)), path.dirname(path.resolve(model)), path.dirname(path.resolve(audio))]);
const browser = await chromium.launch(); const page = await browser.newPage();
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(throttle) });
page.on('console', (m) => { if (m.type() === 'error') console.error('page:', m.text()); });
await page.goto('http://localhost:8127/bench_livevowel.html'); await page.waitForFunction('window.ready');
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const out = [];
for (let i = 0; i < Number(runs); i++) {
  const r = await page.evaluate((a) => window.runLV(a), { wasmUrl: '/' + path.basename(wasm), modelUrl: '/' + path.basename(model), audioUrl: '/' + path.basename(audio) });
  const t = r.ticks;
  out.push({ audioSec: r.audioSec, look: r.look, frames: r.frames, ticks: t.length, mean_ms: t.reduce((a, b) => a + b, 0) / t.length, p50_ms: pct(t, 0.5), p95_ms: pct(t, 0.95),
    max_ms: Math.max(...t), wasmMemBeforeMB: r.wasmMemBeforeMB, wasmMemAfterMB: r.wasmMemAfterMB, modelBytes: r.modelBytes, wasmBytes: r.wasmBytes });
}
console.log(JSON.stringify({ throttle: Number(throttle), runs: out }, null, 1));
await browser.close(); srv.close();
