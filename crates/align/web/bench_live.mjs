// usage: node bench_live.mjs CONFIG.json   {wasm, model, audio (.f32 16 kHz), graph (lib.rs graph text file), starts: [..], throttle, runs, live: {..}}
//   Live tracking cost in headless Chromium (criterion 6 of docs/research/prereg-live-passage-tracking.md). Prints per-run tick statistics
//   (ms per 100 ms block) and the C1 re-run cost. (One argument: serve.mjs reads argv[4].)
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs';
import { serve } from './serve.mjs';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const C = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const { wasm, model, audio, graph: graphPath, starts, throttle = 4, runs = 3, live = {} } = C;
const here = path.dirname(new URL(import.meta.url).pathname);
const dirs = [here, path.dirname(path.resolve(wasm)), path.dirname(path.resolve(model)), path.dirname(path.resolve(audio))];
const srv = await serve(8126, dirs);
const words = fs.readFileSync(graphPath, 'utf8').trim().split(';').filter((w) => w.trim()).map((w) => w.split('|').map((v) => v.split(',').map(Number)));
const browser = await chromium.launch(); const page = await browser.newPage();
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(throttle) });
page.on('console', (m) => { if (m.type() === 'error') console.error('page:', m.text()); });
await page.goto('http://localhost:8126/bench_live.html'); await page.waitForFunction('window.ready');
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const out = [];
for (let i = 0; i < Number(runs); i++) {
  const r = await page.evaluate((a) => window.runLive(a), { wasmUrl: '/' + path.basename(wasm), modelUrl: '/' + path.basename(model), audioUrl: '/' + path.basename(audio), words, starts, live, rerunSec: [30, 60] });
  const t = r.ticks.slice(5); // the first 0.5 s decides nothing
  out.push({ audioSec: r.audioSec, ticks: t.length, mean_ms: t.reduce((a, b) => a + b, 0) / t.length, p50_ms: pct(t, 0.5), p95_ms: pct(t, 0.95), max_ms: Math.max(...t),
    last10s_p95_ms: pct(t.slice(-100), 0.95), wasmMemBeforeMB: r.wasmMemBeforeMB, wasmMemAfterMB: r.wasmMemAfterMB, sentencesShown: [...new Set(r.shown)], reruns: r.reruns });
}
console.log(JSON.stringify({ throttle: Number(throttle), live, runs: out }, null, 1));
await browser.close(); srv.close();
