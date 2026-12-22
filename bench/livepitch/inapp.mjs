// node bench/livepitch/inapp.mjs BASE_URL SPEECH.wav [seconds] (run from the repo root)
// In-app reproduction: headless Chromium, the fake microphone playing a dev speech file, the live pitch screen for 30 s.
import { chromium } from '../../app/node_modules/playwright/index.mjs';
const [base, wav, secs = '30'] = process.argv.slice(2);
const b = await chromium.launch({
  args: [
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    `--use-file-for-fake-audio-capture=${wav}`,
    '--autoplay-policy=no-user-gesture-required',
  ],
});
const ctx = await b.newContext({
  permissions: ['microphone'],
  storageState: {
    cookies: [],
    origins: [
      {
        origin: new URL(base).origin,
        localStorage: [
          {
            name: 'vocalotl-storage',
            value: JSON.stringify({
              keepRecordings: true,
              keepProgress: true,
              destinationId: 'browser',
              introduced: true,
            }),
          },
        ],
      },
    ],
  },
});
const page = await ctx.newPage();
await page.addInitScript(() => {
  const live = { byI: new Map(), changed: 0, msgs: 0 };
  window.__live = live;
  const W = window.Worker;
  window.Worker = class extends W {
    constructor(u, o) {
      super(u, o);
      this.addEventListener('message', (e) => {
        const d = e.data;
        if (d?.type !== 'frames') return;
        live.msgs++;
        if (d.revisedFrom != null)
          for (const [i, f] of live.byI)
            if (i >= d.revisedFrom && f.st !== 'gap' && f.st !== 'ok')
              live.changed++;
        for (const r of d.revised ?? []) {
          const o = live.byI.get(r.i);
          if (o && o.st !== 'gap' && (o.st !== r.st || o.f !== r.f))
            live.changed++;
          live.byI.set(r.i, r);
        }
        for (const f of d.frames ?? []) live.byI.set(f.i, { ...f });
      });
    }
  };
});
await page.goto(base + '#/practice/live');
await page.getByTestId('live-start').click();
await page.waitForTimeout(Number(secs) * 1000);
const r = await page.evaluate(() => {
  const l = window.__live;
  const fr = [...l.byI.values()];
  return {
    n: fr.length,
    ok: fr.filter((f) => f.st === 'ok').length,
    flagged: fr.filter((f) => f.st === 'unsure' || f.st === 'oct').length,
    changed: l.changed,
  };
});
const min = r.n / 6000;
console.log(
  JSON.stringify({
    ...r,
    changedPerMin: +(r.changed / min).toFixed(1),
    flaggedPct: +((100 * r.flagged) / Math.max(1, r.ok + r.flagged)).toFixed(1),
  }),
);
await b.close();
