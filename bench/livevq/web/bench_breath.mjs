// usage: node bench/livevq/web/bench_breath.mjs [throttle=4] [runs=3] [seconds=60]
//   Cost of the live worker's work (pitch stream and live breathiness, app/src/lib/livefeed.ts over dsp.wasm) in headless Chromium
//   with CPU throttling, run on the page's main thread as bench/livevowel/web/bench_reso.* does (CDP throttling does not reach a
//   worker). Stream: synthetic 48 kHz voice (10 harmonics, gliding 130 to 200 Hz) in 1.4 s phrases with 0.7 s pauses over faint
//   noise, fed in the AudioWorklet's 128-sample blocks. Prints JSON: per run the p50, p95 and worst ms of the two kinds of update
//   and the share of one core (all handle() time over the audio's duration). Needs app/public/data/dsp.wasm (prepare-data).
//   Not counted: drawing the screen (main thread) and the AudioWorklet.
import { createRequire } from 'node:module';
import path from 'node:path';
const app = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../../app');
const require = createRequire(path.join(app, 'package.json'));
const { chromium } = require('@playwright/test');
const { createServer } = await import(require.resolve('vite'));
const [throttle = '4', runs = '3', sec = '60'] = process.argv.slice(2);

const server = await createServer({ root: app, configFile: path.join(app, 'vite.config.ts'), logLevel: 'error', server: { port: 0 } });
await server.listen();
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(new URL('data/thresholds.json', server.resolvedUrls.local[0]).href);
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(throttle) });

const run = () =>
  page.evaluate(async (seconds) => {
    const { loadDsp } = await import('/src/lib/dsp.ts');
    const { LiveFeed } = await import('/src/lib/livefeed.ts');
    const d = await loadDsp(await (await fetch('/data/dsp.wasm')).arrayBuffer());
    const rate = 48000;
    const x = new Float32Array(seconds * rate);
    let ph = 0;
    let seed = 7;
    for (let i = 0; i < x.length; i++) {
      const t = i / rate;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      ph += (2 * Math.PI * (165 + 35 * Math.sin(t))) / rate;
      let v = (seed / 2 ** 32 - 0.5) * 0.002;
      if (t % 2.1 > 0.7) for (let k = 1; k <= 10; k++) v += (Math.sin(k * ph) / k) * 0.08;
      x[i] = v;
    }
    let now = 0;
    let did = null;
    const timed = {
      ...d,
      f0TrackVp: (...a) => ((did ??= 'pitch'), d.f0TrackVp(...a)),
      breathPush: (p) => ((did = 'breath'), d.breathPush(p)),
    };
    let readings = 0;
    const feed = new LiveFeed(timed, (m) => m.type === 'breath' && m.reading?.value != null && readings++, () => now);
    feed.handle({ type: 'init', rate });
    const ms = { pitch: [], breath: [] };
    const all = performance.now();
    for (let i = 0; i + 128 <= x.length; i += 128) {
      now = ((i + 128) / rate) * 1000;
      did = null;
      const t0 = performance.now();
      feed.handle({ type: 'block', audio: x.slice(i, i + 128), sent: 0 });
      if (did) ms[did].push(performance.now() - t0);
    }
    const total = performance.now() - all;
    feed.handle({ type: 'reset' });
    return { ms, total, readings, seconds };
  }, Number(sec));

const pct = (a, p) => [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))];
const stats = (a) => ({ updates: a.length, p50_ms: +pct(a, 0.5).toFixed(1), p95_ms: +pct(a, 0.95).toFixed(1), max_ms: +Math.max(...a).toFixed(1) });
const out = { throttle: Number(throttle), seconds: Number(sec), runs: [] };
for (let i = 0; i < Number(runs); i++) {
  const r = await run();
  const sum = (a) => a.reduce((s, v) => s + v, 0);
  out.runs.push({
    readings: r.readings,
    breath_update: stats(r.ms.breath),
    pitch_update: stats(r.ms.pitch),
    breath_share_of_a_core: +(sum(r.ms.breath) / (r.seconds * 1000)).toFixed(3),
    pitch_share_of_a_core: +(sum(r.ms.pitch) / (r.seconds * 1000)).toFixed(3),
    total_share_of_a_core: +(r.total / (r.seconds * 1000)).toFixed(3),
  });
}
console.log(JSON.stringify(out, null, 1));
await browser.close();
await server.close();
