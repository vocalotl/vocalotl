// Layout, accessibility and synthetic-voice checks of live-reso.html (docs/design/live-resonance.md), and its PNGs.
// Usage: NODE_PATH=/path/to/node_modules node docs/design/mockups/live-reso.test.cjs [--axe /path/to/axe.min.js] [--png]
const { chromium } = require('playwright');
const path = require('path');
const base = 'file://' + path.join(__dirname, 'live-reso.html') + '?';
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
const axeAt = process.argv.indexOf('--axe');
const STATES = ['ready', 'live', 'change', 'few', 'silent', 'held', 'heldnow', 'noise', 'nostart'];
const SIZES = [[320, 640], [390, 844], [1280, 800]];
const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
(async () => {
  const br = await chromium.launch();
  const open = async (q, w, h, extra = {}) => { const p = await br.newPage({ viewport: { width: w, height: h }, ...extra }); p.on('pageerror', (e) => ok(false, `${q}: ${e.message}`)); await p.goto(base + q); await p.waitForTimeout(120); return p; };
  for (const [w, h] of SIZES) {
    const heights = new Set();
    for (const theme of ['light', 'dark']) for (const q of [...STATES.map((s) => 's=' + s), 's=live&aim=fem', 's=live&aim=andro', 's=live&aim=none', 's=live&c=strip', 's=live&r=now']) {
      const name = `${q} ${w} ${theme}`;
      const p = await open(`${q}&theme=${theme}`, w, h);
      const r = await p.evaluate(() => {
        const box = (e) => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
        const words = [...document.querySelectorAll('.lane .hd b, .lane .hd .key, .lane .hd .pillx:not(.ph), .lane .hd .own, .dots text, .phead b, .phead .pillx:not(.ph)')];
        const over = []; for (let i = 0; i < words.length; i++) for (let j = i + 1; j < words.length; j++) if (hit(box(words[i]), box(words[j]))) over.push(words[i].textContent + '/' + words[j].textContent);
        const dots = [...document.querySelectorAll('[data-dot]')], txt = [...document.querySelectorAll('.dots text')];
        const tr = document.querySelector('#tc svg').getBoundingClientRect(), ln = document.querySelector('.dots svg').getBoundingClientRect();
        return { over, wide: document.documentElement.scrollWidth - innerWidth, wrap: [...document.querySelectorAll('.hd, .phead')].filter((e) => e.getBoundingClientRect().height > 40).length,
          onText: dots.filter((d) => txt.some((t) => hit(box(d), box(t)))).length, dots: dots.length, card: Math.round(document.querySelector('.card').getBoundingClientRect().height),
          bottom: document.querySelector('.card').getBoundingClientRect().bottom, dock: document.querySelector('.dock').getBoundingClientRect().top, aligned: Math.abs(tr.left - ln.left) + Math.abs(tr.width - ln.width),
          status: document.querySelectorAll('[role=status]').length, live: document.querySelectorAll('[aria-live]').length, label: document.querySelector('.dots svg').getAttribute('aria-label'),
          small: [...document.querySelectorAll('button, a[href]')].filter((e) => { const b = box(e); return b.width < 44 || b.height < 44; }).length };
      });
      ok(!r.over.length, `${name}: labels overlap: ${r.over}`);
      ok(r.wide <= 0, `${name}: page wider than the screen by ${r.wide}`);
      ok(!r.wrap, `${name}: a row header wraps`);
      ok(!r.onText || q.includes('strip'), `${name}: ${r.onText} dots on a label`);
      ok(r.aligned < 0.5, `${name}: the dots do not share the pitch line's time axis`);
      ok(r.status === 1 && r.live === 0, `${name}: one status region`);
      ok(!r.small, `${name}: ${r.small} controls under 44 px`);
      ok(r.label.length < 90, `${name}: long label`);
      if (h > 700) ok(r.bottom <= r.dock, `${name}: card ends under the dock (${Math.round(r.bottom)} > ${Math.round(r.dock)})`);
      if (!q.includes('strip')) heights.add(r.card);
      if (/ready|noise/.test(q)) ok(r.dots === 0, `${name}: dots drawn`);
      if (axeAt > 0) { await p.addScriptTag({ path: process.argv[axeAt + 1] }); const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })).violations.map((x) => x.id + ': ' + x.nodes.map((n) => n.target).join(' '))); ok(!v.length, `${name}: axe ${v}`); }
      await p.close();
    }
    ok(heights.size === 1, `${w}: the card keeps its height in every state (${[...heights]})`);
  }
  // non-text contrast of the palest dot and of the start line on both halves of the lane, from the rendered pixels
  for (const theme of ['light', 'dark']) {
    const p = await open(`s=live&theme=${theme}`, 390, 844);
    const c = await p.evaluate(() => {
      const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), css = getComputedStyle(document.documentElement);
      const px = (list) => { cv.clearRect(0, 0, 1, 1); for (const [col, a] of list) { cv.globalAlpha = a; cv.fillStyle = col; cv.fillRect(0, 0, 1, 1); } return [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3); };
      const v = (n) => css.getPropertyValue(n).trim(), low = Math.min(...[...document.querySelectorAll('circle[data-dot]')].map((d) => +d.getAttribute('fill-opacity')));
      const s = v('--surface');
      return [['brighter half', '--accent-soft'], ['darker half', '--surface-2'], ['female band', '--female-band'], ['male band', '--male-band']].map(([n, b]) => ({ n, dot: px([[s, 1], [v(b), 1], [v('--you'), Math.min(low, 0.5)]]), line: px([[s, 1], [v(b), 1], [v('--accent-data'), 1]]), bg: px([[s, 1], [v(b), 1]]) }));
    });
    for (const k of c) { const a = ratio(k.dot, k.bg), b = ratio(k.line, k.bg); console.log(theme, k.n, 'palest dot', a.toFixed(1), 'start line', b.toFixed(1)); ok(a >= 3, `${theme} ${k.n}: palest dot ${a.toFixed(2)}`); if (!/band/.test(k.n)) /* no start line on a preset */ ok(b >= 3, `${theme} ${k.n}: start line ${b.toFixed(2)}`); }
    await p.close();
  }
  { // nothing reacts to hover but controls; nothing animates; the status text never speaks of the dots
    const p = await open('s=live', 390, 844, { reducedMotion: 'reduce' });
    const shot = () => p.locator('#reso').screenshot(); const a = await shot(); await p.hover('#rd'); ok(a.equals(await shot()), 'the lane reacts to hover');
    ok(await p.evaluate(() => document.getAnimations().length) === 0, 'something animates');
    const said = await p.evaluate(() => { const o = new Set(); for (let t = 20; t < 35; t += 0.1) { show(t); o.add(document.getElementById('lr').textContent); } return [...o]; });
    ok(said.every((x) => !/resonance|vowel|bright/i.test(x)), `dots are announced: ${said}`);
    // the synthetic voice keeps to the measured figures
    const f = await p.evaluate(() => { const s = RESO.session('live'), o = RESO.session('live', 'now'), v = s.vowels.map((d) => d.v); return { plan: s.vowels.length / 40, now: o.vowels.length / 40, sd: Math.sqrt(v.reduce((a, b) => a + b * b, 0) / v.length) }; });
    console.log(f); ok(Math.abs(f.plan - 1.2) < 0.2 && Math.abs(f.now - 0.6) < 0.15 && Math.abs(f.sd - Math.log(1.08)) < 0.015, 'rate or scatter off the figures');
    await p.close(); }
  if (process.argv.includes('--png')) for (const [q, file, sizes, themes] of [
    ['s=live', 'steady', SIZES, ['light']], ['s=live', 'steady', [[320, 640], [390, 844]], ['dark']], ['s=change', 'change', [[390, 844]], ['light']], ['s=ready', 'ready', [[390, 844]], ['light']],
    ['s=held', 'held', [[390, 844]], ['light']], ['s=heldnow', 'held-today', [[390, 844]], ['light']], ['s=noise', 'noise', [[390, 844], [320, 640]], ['light']], ['s=nostart', 'nostart', [[390, 844]], ['light']], ['s=live&c=strip', 'strip', [[390, 844]], ['light']]])
    for (const [w, h] of sizes) for (const theme of themes) { const p = await open(`${q}&theme=${theme}`, w, h, { deviceScaleFactor: 2 }); await p.screenshot({ path: path.join(__dirname, '../png', `live-reso-${file}${theme === 'dark' ? '-dark' : ''}-${w}.png`) }); await p.close(); }
  await br.close();
  console.log(fails ? `${fails} failed` : 'all passed');
  process.exit(fails ? 1 : 0);
})();
