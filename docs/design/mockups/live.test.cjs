// Layout and accessibility tests for the Live mockups (round 2, 2026-12-21). Each check covers one review fix.
// Usage: NODE_PATH=/path/to/node_modules node docs/design/mockups/live.test.cjs [--axe /path/to/axe.min.js]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const base = 'file://' + __dirname + '/';
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const axeAt = process.argv.indexOf('--axe');
const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
(async () => {
  const br = await chromium.launch();
  const open = async (url, w = 390, h = 844, extra = {}) => { const p = await br.newPage({ viewport: { width: w, height: h }, ...extra }); await p.goto(base + url); await p.waitForTimeout(150); return p; };
  // 1. Meter first: with every measure, nothing needed while speaking is under the dock (390 x 844).
  for (const m of ['all', 'later']) {
    const p = await open(`live.html?m=${m}`);
    const r = await p.evaluate(() => ({ dock: document.querySelector('.dock').getBoundingClientRect().top, last: Math.max(...[...document.querySelectorAll('.lane')].map((e) => e.getBoundingClientRect().bottom)), first: document.querySelector('.card').getBoundingClientRect().top }));
    ok(r.last <= r.dock, `m=${m}: last measure row (${Math.round(r.last)}) is above the dock (${Math.round(r.dock)})`);
    ok(r.first < 160, `m=${m}: meter starts in the top 160 px (${Math.round(r.first)})`);
    ok(await p.locator('[role=radiogroup][aria-label="Target range"], .pick').count() === 0, `m=${m}: no inline target picker`);
    await p.close();
  }
  // 2. No layout shift between live, silent and noise; no banner; one status pill; no Voice pill.
  const sig = [];
  for (const s of ['live', 'silent', 'noise']) {
    const p = await open(`live.html?m=all&s=${s}`);
    sig.push(await p.evaluate(() => [...document.querySelectorAll('.card, .lane, .trace, .phead, .num1, .lvctl')].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)].join(':'); }).join(' ')));
    ok(await p.locator('.banner').count() === 0, `s=${s}: no banner`);
    ok(await p.locator('.phead .pillx').count() === 1, `s=${s}: one status pill in the pitch header`);
    ok(!(await p.locator('body').innerText()).match(/\bVoice\b/), `s=${s}: no "Voice" pill`);
    await p.close();
  }
  ok(sig[0] === sig[1] && sig[1] === sig[2], 'layout identical in live, silent and noise' + (sig[0] === sig[1] && sig[1] === sig[2] ? '' : '\n' + sig.join('\n')));
  // 3. Status announced from a quiet live region only; nothing else is aria-live.
  { const p = await open('live.html?m=all');
    ok(await p.locator('[aria-live]').count() === 0 && await p.locator('[role=status]').count() === 1, 'one status region; the pill and the value are not live');
    ok(await p.locator('[role=status]').evaluate((e) => !e.closest('.pillx') && e.className.includes('vh')), 'status region is visually hidden text');
    await p.close(); }
  // 4. Contrast of band labels (trace and strips) >= 4.5:1, light and dark.
  for (const theme of ['light', 'dark']) {
    for (const url of ['live.html?aim=fem', 'live.html?m=later&aim=fem', 'live.html?aim=masc', 'live.html?aim=andro']) {
      const p = await open(url + '&theme=' + theme);
      const res = await p.evaluate(() => {
        const rgba = (s) => { const m = s.match(/[\d.]+/g).map(Number); return [m[0], m[1], m[2], m[3] ?? 1]; };
        const bg = rgba(getComputedStyle(document.querySelector('.card')).backgroundColor);
        const bad = [];
        for (const t of document.querySelectorAll('svg text.bl')) {
          const tb = t.getBBox(); const svg = t.ownerSVGElement; const cx = tb.x + tb.width / 2, cy = tb.y + tb.height / 2;
          let under = bg.slice(0, 3);
          const rects = [...svg.querySelectorAll('rect[data-band]')].filter((r) => { const b = r.getBBox(); return cx >= b.x && cx <= b.x + b.width && cy >= b.y && cy <= b.y + b.height; });
          for (const r of rects) { const f = getComputedStyle(r).fill; if (f.startsWith('url')) { /* hatch: worst case is the line itself, text-muted over surface-3 */ const col = (v) => { const i = document.createElement('i'); i.style.color = v; document.body.append(i); const c = rgba(getComputedStyle(i).color); i.remove(); return c; }; const s3 = col('var(--surface-3)'), tm = col('var(--text-muted)'), al = r.dataset.sel === '1' ? 0.55 : 0.3; under = s3.slice(0, 3).map((u, i) => u * (1 - al) + tm[i] * al); } else { const c = rgba(f), a = c[3] * (parseFloat(getComputedStyle(r).fillOpacity) || 1); under = under.map((u, i) => u * (1 - a) + c[i] * a); } }
          if (t.classList.contains('h')) under = bg.slice(0, 3); /* halo in the surface colour */
          const tc = rgba(getComputedStyle(t).fill);
          bad.push({ t: t.textContent, tc, under });
        }
        return bad;
      });
      let worst = 99; for (const x of res) worst = Math.min(worst, ratio(x.tc, x.under));
      ok(res.length > 0 && worst >= 4.5, `${theme} ${url}: ${res.length} band labels, worst contrast ${worst.toFixed(2)} (>= 4.5)`);
      await p.close();
    }
  }
  // 5. Touch targets >= 44 px for everything clickable (390 and 1440).
  for (const [w, h] of [[390, 844], [1440, 900]]) for (const url of ['live.html?m=all', 'live.html?s=hear', 'live.html?s=done', 'live-target.html?aim=custom']) {
    const p = await open(url, w, h);
    const small = await p.evaluate(() => [...document.querySelectorAll('button, a')].filter((e) => !e.closest('.vh') && e.getBoundingClientRect().width > 0).map((e) => { const r = e.getBoundingClientRect(); return [e.getAttribute('aria-label') || e.textContent.trim(), Math.round(r.width), Math.round(r.height)]; }).filter((x) => x[1] < 44 || x[2] < 44));
    ok(small.length === 0, `${url} @${w}: all controls >= 44 px${small.length ? ' ' + JSON.stringify(small) : ''}`);
    await p.close();
  }
  // 6. No hover response on things that are not clickable.
  { const p = await open('live.html?m=all&s=done');
    for (const sel of ['.card', '.lane', '.phead', '.pillx', '.rep .bar', '.mocknote', '.trace']) {
      const el = p.locator(sel).first(); const get = () => el.evaluate((e) => { const c = getComputedStyle(e); return [c.backgroundColor, c.boxShadow, c.transform, c.cursor, c.color, c.borderColor].join('|'); });
      const a = await get(); await el.hover(); const b = await get();
      ok(a === b, `no hover response on ${sel}`);
    }
    await p.close(); }
  // 7. Wide screens use the width: controls left, meter right and large.
  { const p = await open('live.html?m=all', 1440, 900);
    const r = await p.evaluate(() => ({ ctl: document.querySelector('.lvctl').getBoundingClientRect(), met: document.querySelector('.lvmeter').getBoundingClientRect(), lane: Math.max(...[...document.querySelectorAll('.lane')].map((e) => e.getBoundingClientRect().bottom)), dock: document.querySelector('.dock').getBoundingClientRect().top, lbl: getComputedStyle(document.querySelector('.ibtn .lbl')).display }));
    ok(r.ctl.right <= r.met.left && r.met.width > 600, `1440: controls left (${Math.round(r.ctl.width)} px), meter right (${Math.round(r.met.width)} px)`);
    ok(r.lane <= r.dock, '1440: every measure above the dock');
    ok(r.lbl !== 'none', '1440: icon buttons show their words');
    await p.close(); }
  // 8. Reduced motion: no transitions or animations on the Live screen.
  { const p = await open('live.html?m=all', 390, 844, { reducedMotion: 'reduce' });
    const n = await p.evaluate(() => [...document.querySelectorAll('.lv *')].filter((e) => { const c = getComputedStyle(e); return (parseFloat(c.transitionDuration) > 0) || (parseFloat(c.animationDuration) > 0); }).length);
    ok(n === 0, 'reduced motion: nothing animates'); await p.close(); }
  // 9. Resonance: no bands or status until the check passes; later state has an error whisker and a status.
  { const p = await open('live.html?m=all'); const r = await p.locator('#r1');
    ok(await r.locator('rect[data-band]').count() === 0 && await r.locator('.pillx:not(.ph)').count() === 0, 'm=all: resonance has no bands and no status');
    await p.close();
    const q = await open('live.html?m=later&aim=fem'); const r2 = q.locator('#r1');
    ok(await r2.locator('rect[data-band]').count() === 3 && await r2.locator('.pillx:not(.ph)').count() === 1, 'm=later: resonance has three zones and one status'); await q.close(); }
  // 10. Dotted trace for uncertain readings; guide shapes; weight and breathiness neutral.
  { const p = await open('live.html?m=all&g=glide');
    ok(await p.locator('path[data-run=unsure][stroke-dasharray]').count() >= 1, 'uncertain readings are dotted');
    ok((await p.locator('#tc svg').innerHTML()).includes('Glide up'), 'glide guide drawn on the trace');
    ok(await p.locator('#r2 .pillx.neu, #r3 .pillx.neu').count() === 2 && await p.locator('#r2 .pillx.out').count() === 0, 'weight and breathiness pills are neutral');
    await p.close(); }
  // 11. Goal default: live opens on the goal; a direction is not a fixed band; no goal opens on a preset.
  { const p = await open('live.html'); ok((await p.locator('.tchip .t').innerText()) === 'Higher and brighter', 'target chip shows the goal');
    ok((await p.locator('#tc svg').innerHTML()).includes('Start 168'), 'direction goal drawn from the start, not as a fixed band'); await p.close();
    const q = await open('live.html?goal=none'); ok((await q.locator('.tchip .t').innerText()) === 'Feminine', 'no goal: opens on a preset'); await q.close();
    const t = await open('live-target.html'); ok((await t.locator('[role=radio][aria-checked=true]').innerText()).includes('Your goal') && await t.getByText('No target').count() >= 1, 'sheet: goal selected, No target offered'); await t.close(); }
  // 12. Replay is capped and the in-range bar is labelled.
  { const p = await open('live.html?s=done'); const t = await p.locator('.rep').innerText();
    ok(t.includes('Last 60 s') && t.includes('In range'), 'replay says its cap; bar labelled'); await p.close(); }
  // 13. No horizontal overflow anywhere at 390.
  for (const url of ['live.html?m=all', 'live.html?s=hear', 'live.html?s=done', 'live-target.html', 'live-target.html?aim=custom']) {
    const p = await open(url); const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok(o <= 0, `${url}: no horizontal overflow`); await p.close(); }
  if (axeAt > 0) {
    const src = fs.readFileSync(process.argv[axeAt + 1], 'utf8');
    for (const theme of ['light', 'dark']) for (const url of ['live.html?m=all', 'live.html?m=later&aim=fem', 'live.html?s=noise&m=all', 'live.html?s=hear', 'live.html?s=done', 'live-target.html', 'live-target.html?aim=custom']) {
      const p = await open(url + (url.includes('?') ? '&' : '?') + 'theme=' + theme); await p.addScriptTag({ content: src });
      const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'] })).violations.map((x) => x.id + ' x' + x.nodes.length));
      ok(v.length === 0, `axe ${theme} ${url}${v.length ? ': ' + v.join(', ') : ''}`); await p.close(); }
  }
  await br.close();
  console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
})();
