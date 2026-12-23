// Phones and tablets.
import fs from 'fs';
import path from 'path';
import { launch, openEditor, openDeck, ROOT, TMPBASE } from './lib.mjs';
const EDITOR = path.resolve(process.argv[2] || path.join(ROOT, 'lastpixel.html')),
  TMP = path.join(TMPBASE, 'tmp-touch-' + process.pid);
fs.mkdirSync(TMP, { recursive: true });
let pass = 0, fail = 0;
const rec = (n, ok, i) => {
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + (i || ''));
}, near = (a, b, t) => Math.abs(a - b) <= t;
const html = '<!doctype html><html><head><meta charset="utf-8"><title>t</title><style>body{margin:0;font-family:Arial}.slide{width:1600px;height:900px;position:relative;background:#fff}.slide>*{position:absolute;margin:0}#a{left:120px;top:120px;font-size:70px}#b{left:120px;top:330px;font-size:70px}#c{left:900px;top:200px;width:320px;height:220px;background:#36c}</style></head><body><section class="slide"><p id="a">First text</p><p id="b">Second text</p><div id="c"></div></section><section class="slide"><h1>Two</h1></section><section class="slide"><h1>Three</h1></section></body></html>';
const b = await launch(), box = (page, s) => page.evaluate(s => {
  const A = window.LastPixel.A, e = A.doc.querySelector(s), r = e.getBoundingClientRect(),
    f = A.frame.getBoundingClientRect(), k = f.width / A.frame.offsetWidth;
  return {
    x: r.left,
    y: r.top,
    w: r.width,
    k,
    cx: f.left + (r.left + r.width / 2) * k,
    cy: f.top + (r.top + r.height / 2) * k,
    fs: parseFloat(A.win.getComputedStyle(e).fontSize),
    g: e.getAttribute('data-group'),
    ta: A.win.getComputedStyle(e).textAlign
  };
}, s), sel = page => page.evaluate(() => {
  const A = window.LastPixel.A;
  return A.fx.multi.length > 1 ? A.fx.multi.map(e => e.id).sort().join('+') : A.sel ? A.sel.id : '-';
});
for (const [name, w, h, m] of [['iphone', 402, 874, true], ['iphone-side', 874, 402, true],
  ['ipad', 820, 1180, false]]) {
    let st;
    try {
      const d = path.join(TMP, name + '.html');
      fs.writeFileSync(d, html);
      st = await openEditor(b, EDITOR, { width: w, height: h, touch: true, mobile: m });
      const { page } = st, cdp = await page.context().newCDPSession(page), wait = ms => page.waitForTimeout(ms),
        T = (type, x, y) => cdp.send('Input.dispatchTouchEvent',
          { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
      const tap = async q => {
        await T('touchStart', q.cx, q.cy);
        await wait(60);
        await T('touchEnd');
        await wait(500);
      }, pull = async (x, y, dx, dy) => {
        await T('touchStart', x, y);
        await wait(60);
        for (let i = 1; i <= 8; i++) { await T('touchMove', x + dx * i / 8, y + dy * i / 8); await wait(25); }
        await T('touchEnd');
        await wait(600);
      }, slow = async (x, y, dx, dy) => {
        await T('touchStart', x, y);
        await wait(60);
        for (let i = 1; i <= 8; i++) { await T('touchMove', x + dx * i / 8, y + dy * i / 8); await wait(110); }
        await T('touchEnd');
        await wait(600);
      };
      await openDeck(st, d);
      await wait(3000);
      await page.evaluate(() => document.getElementById('bTrust').click());
      const a0 = await box(page, '#a');
      await T('touchStart', a0.cx, a0.cy);
      await wait(800);
      await T('touchEnd');
      await wait(400);
      const row = page.locator('#partMenu button', { hasText: 'Select more parts' }), shown = await row.isVisible();
      rec(name + ' hold-menu', shown,
        await page.evaluate(() =>
            [...document.querySelectorAll('#partMenu button span')].map(x => x.textContent).join(' | ')));
      if (!shown) continue;
      {
        const r = await row.boundingBox();
        await tap({ cx: r.x + r.width / 2, cy: r.y + r.height / 2 });
      }
      await tap(await box(page, '#b'));
      const s1 = await sel(page), hit = await page.evaluate(([x, y]) => {
        const e = document.elementFromPoint(x, y);
        return e && (e.id || e.className || e.tagName);
      }, await box(page, '#b').then(q => [q.cx, q.cy]));
      await tap(await box(page, '#c'));
      rec(name + ' tap-adds', (await sel(page)) === 'a+b+c', s1 + ' then ' + await sel(page) + ', over b: ' + hit);
      const g = await page.locator('#grpbar [data-do=group]').boundingBox();
      rec(name + ' bar', !!g && g.height >= 44 && g.x >= 0 && g.x + g.width <= w, JSON.stringify(g));
      if (!g) continue;
      await tap({ cx: g.x + g.width / 2, cy: g.y + g.height / 2 });
      rec(name + ' grouped', !!(await box(page, '#c')).g && (await box(page, '#a')).g === (await box(page, '#c')).g);
      const b0 = [await box(page, '#a'), await box(page, '#c')];
      await pull(b0[1].cx, b0[1].cy, -18, 14);
      const b1 = [await box(page, '#a'), await box(page, '#c')];
      rec(name + ' finger-drag', near(b1[1].x - b0[1].x, -18 / b0[1].k, 25) &&
          near(b1[0].x - b0[0].x, b1[1].x - b0[1].x, 1.5), (b1[1].x - b0[1].x) + ' ' + (b1[0].x - b0[0].x));
      {
        const s0 = await box(page, '#c');
        await slow(s0.cx, s0.cy, 18, -14);
        const s1 = await box(page, '#c');
        rec(name + ' slow-drag', near((s1.x - s0.x) * s0.k, 18, 4) &&
            await page.evaluate(() => document.getElementById('partMenu').hidden), (s1.x - s0.x) * s0.k + ' px');
        await slow(s1.cx, s1.cy, -18, 14);
        {
          const p0 = await box(page, '#c'),
            two = (type, l) =>
            cdp.send('Input.dispatchTouchEvent', { type, touchPoints: l.map(([x, y], id) => ({ x, y, id })) });
          await two('touchStart', [[p0.cx, p0.cy]]);
          for (let i = 1; i <= 4; i++) { await two('touchMove', [[p0.cx + 5 * i, p0.cy]]); await wait(20); }
          await two('touchStart', [[p0.cx + 20, p0.cy], [p0.cx - 40, p0.cy + 30]]);
          await wait(60);
          await two('touchEnd', []);
          await wait(600);
          const p1 = await box(page, '#c');
          rec(name + ' second-finger-cancels', near(p1.x, p0.x, 0.5) && await sel(page) === 'a+b+c', p0.x + ' ' + p1.x);
        }
        b1.splice(0, 2, await box(page, '#a'), await box(page, '#c'));
      }
      const c = await page.evaluate(() => {
        const r = document.querySelector('#grpbox .h').getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2];
      });
      await pull(c[0], c[1], -30, -12);
      const b2 = [await box(page, '#a'), await box(page, '#c')];
      rec(name + ' finger-corner', b2[1].w < b1[1].w * 0.97 && near(b2[0].fs / b1[0].fs, b2[1].w / b1[1].w, 0.03),
        b1[1].w + '->' + b2[1].w + ' ' + b1[0].fs + '->' + b2[0].fs + ' ' +
          await page.evaluate(() => document.getElementById('status').textContent));
      rec(name + ' errors', st.errors.length === 0, st.errors.join(' | '));
    } catch (e) {
      rec(name + ' exception', false,
        e.message.split('\n')[0]);
    } finally { if (st) await st.ctx.close().catch(() => {}); }
  }
try {
  const d = path.join(TMP, 'm.html');
  fs.writeFileSync(d, html);
  const st = await openEditor(b, EDITOR, { width: 1500, height: 900 }), { page } = st, q = async (s, o = {}) => {
    const k = await box(page, s);
    if (o.shift) await page.keyboard.down('Shift');
    await page.mouse.click(k.cx, k.cy);
    if (o.shift) await page.keyboard.up('Shift');
    await page.waitForTimeout(400);
  };
  await openDeck(st, d);
  await page.waitForTimeout(3000);
  await page.click('#bTrust');
  await q('#a');
  await q('#b', { shift: true });
  await page.keyboard.press('Control+g');
  await page.waitForTimeout(300);
  const a = [await box(page, '#a'), await box(page, '#b')], act = async l => {
    const x = page.locator('#xText button[aria-label="' + l + '"]');
    await x.click();
    await page.waitForTimeout(500);
  };
  await act('Larger text');
  const z = [await box(page, '#a'), await box(page, '#b')];
  rec('inspector-size-both', z[0].fs > a[0].fs && z[0].fs === z[1].fs, z.map(x => x.fs).join(' '));
  await act('Centre');
  const y = [await box(page, '#a'), await box(page, '#b')];
  rec('inspector-align-both', y.every(x => x.ta === 'center'), y.map(x => x.ta).join(' '));
  rec('still-grouped', (await sel(page)) === 'a+b', await sel(page));
  await page.evaluate(() => window.LastPixel.undo());
  await page.evaluate(() => window.LastPixel.undo());
  await page.waitForTimeout(300);
  const u = [await box(page, '#a'), await box(page, '#b')];
  rec('one-undo-each', u.every((x, i) => x.fs === a[i].fs && x.ta === a[i].ta), u.map(x => x.fs + x.ta).join(' '));
} catch (e) { rec('inspector exception', false, e.message.split('\n')[0]); }
await b.close();
console.log(pass + ' pass, ' + fail + ' fail');
process.exitCode = fail ? 1 : 0;
