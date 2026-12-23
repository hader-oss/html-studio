// Parts stay in their row, column or card until they are pulled out.
import fs from 'fs';
import path from 'path';
import { launch, openEditor, openDeck, ROOT, TMPBASE } from './lib.mjs';
const EDITOR = path.resolve(process.argv[2] || path.join(ROOT, 'lastpixel.html')),
  TMP = path.join(TMPBASE, 'tmp-hold-' + process.pid);
fs.mkdirSync(TMP, { recursive: true });
let pass = 0, fail = 0;
const rec = (n, ok, i) => {
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + (i == null ? '' : i));
}, near = (a, b, t = 2) => Math.abs(a - b) <= t;
const src = '<!doctype html><html><head><meta charset="utf-8"><title>h</title><style>body{margin:0;font-family:Arial}.slide{width:1600px;height:900px;position:relative;background:#fff}.slide>*{position:absolute;margin:0}footer{left:112px;right:112px;bottom:44px;display:flex;justify-content:space-between;font-size:24px}#card{left:900px;top:120px;width:420px;height:300px;background:#eef;border-radius:20px}#card>*{position:absolute;margin:0}#k{left:40px;top:40px;font-size:60px}#s{left:40px;top:160px;font-size:26px}#free{left:120px;top:120px;font-size:60px}#trio{left:120px;top:560px;width:900px;display:flex;justify-content:space-between;font-size:30px}#col{left:120px;top:300px;width:500px}#col p{margin:0 0 20px;font-size:30px}</style></head><body><section class="slide"><p id="free">Free title</p><div id="col"><p id="c1">First line</p><p id="c2">Second line</p></div><div id="card"><p id="k">Card</p><p id="s">Small</p></div><div id="trio"><span id="x">One</span><span id="y">Two</span><span id="z">Three</span></div><footer id="row"><span id="a">Lumen Labs, a fictional company</span><span id="b">1 / 3</span></footer></section><section class="slide"><h1>Two</h1></section></body></html>';
const b = await launch(), box = (page, s) => page.evaluate(s => {
  const A = window.LastPixel.A, r = A.doc.querySelector(s).getBoundingClientRect(),
    f = A.frame.getBoundingClientRect(), k = f.width / A.frame.offsetWidth;
  return { x: r.left, y: r.top, k, cx: f.left + (r.left + r.width / 2) * k, cy: f.top + (r.top + r.height / 2) * k };
}, s);
const common = page => ({
  status: () => page.evaluate(() => document.getElementById('status').textContent),
  hist: () => page.evaluate(() => window.LastPixel.A.hist.length),
  undo: async () => {
    while (await page.evaluate(() => window.LastPixel.A.hist.length)) {
      await page.evaluate(() => window.LastPixel.undo());
      await page.waitForTimeout(80);
    }
  },
  bytes: () => page.evaluate(() => new TextDecoder().decode(window.LastPixel.A.S.bake('splice').bytes))
});

async function mouse() {
  const f = path.join(TMP, 'm.html');
  fs.writeFileSync(f, src);
  const st = await openEditor(b, EDITOR, { width: 1500, height: 900 }), { page } = st,
    { status, hist, undo, bytes } = common(page), wait = ms => page.waitForTimeout(ms);
  await openDeck(st, f);
  await wait(2000);
  await page.click('#bTrust');
  const drag = async (s, dx, dy, o = {}) => {
    await page.keyboard.press('Escape');
    const p = await box(page, s);
    await page.mouse.move(p.cx, p.cy);
    if (o.key) await page.keyboard.down(o.key);
    await page.mouse.down();
    for (const [x, y] of [...(o.via || []), [dx, dy]]) {
      await page.mouse.move(p.cx + x / 2, p.cy + y / 2);
      await page.mouse.move(p.cx + x, p.cy + y, { steps: 6 });
      await wait(30);
    }
    const mid = await page.evaluate(() => window.LastPixel.A.guidesShown || []);
    if (o.shot && process.env.SHOTS)
      await page.screenshot({ path: path.join(process.env.SHOTS, 'hold.png') });
    if (o.esc) await page.keyboard.press('Escape');
    await page.mouse.up();
    if (o.key) await page.keyboard.up(o.key);
    await wait(500);
    const q = await box(page, s);
    return { dx: (q.x - p.x) * p.k, dy: (q.y - p.y) * p.k, mid };
  };
  let r = await drag('#a', -9, 14, { shot: true });
  rec('accident', r.dx === 0 && r.dy === 0 && (await hist()) === 0 && /Kept in its place/.test(await status()) &&
      r.mid.some(g => /pull further/.test(g)), JSON.stringify(r) + ' ' + await status());
  r = await drag('#a', 150, 16);
  rec('along-the-row', near(r.dx, 150, 8) && near(r.dy, 0, 0.6), JSON.stringify(r));
  await undo();
  r = await drag('#a', 60, -90);
  rec('pulled-out', near(r.dx, 60, 8) && near(r.dy, -90, 8) && !r.mid.some(g => /pull further/.test(g)),
    JSON.stringify(r));
  await undo();
  rec('undo', (await bytes()) === src);
  r = await drag('#a', 80, 10, { via: [[60, -90], [60, 0]] });
  rec('back-in-holds-again', near(r.dy, 0, 0.6) && near(r.dx, 80, 8), JSON.stringify(r));
  await undo();
  r = await drag('#a', 0, -15, { key: 'Alt' });
  rec('alt-lets-go', near(r.dy, -15, 1.5), JSON.stringify(r));
  await undo();
  r = await drag('#a', 40, -80, { esc: true });
  rec('esc', r.dx === 0 && r.dy === 0 && (await hist()) === 0);
  r = await drag('#b', 20, 0);
  rec('right-edge', r.dx === 0 && r.dy === 0, JSON.stringify(r));
  r = await drag('#b', -60, 5);
  rec('right-one-inwards', near(r.dx, -60, 8) && near(r.dy, 0, 0.6), JSON.stringify(r));
  await undo();
  r = await drag('#c2', 0, 20);
  rec('column', r.dy <= 12 && (await hist()) <= 1, JSON.stringify(r));
  await undo();
  r = await drag('#c2', 100, 120);
  rec('column-out', near(r.dx, 100, 8) && near(r.dy, 120, 8), JSON.stringify(r));
  await undo();
  r = await drag('#k', 30, 20);
  rec('in-a-card', near(r.dx, 30, 8) && near(r.dy, 20, 8), JSON.stringify(r));
  await undo();
  r = await drag('#k', -38, 0);
  rec('card-edge', r.dx > -30 && r.dx < 0, JSON.stringify(r));
  await undo();
  r = await drag('#k', -120, 0);
  rec('card-out', near(r.dx, -120, 8), JSON.stringify(r));
  await undo();
  r = await drag('#free', 9, 13);
  rec('free-part', near(r.dx, 9, 7) && near(r.dy, 13, 7) && (r.dx || r.dy), JSON.stringify(r));
  await undo();
  {
    const p = await box(page, '#a');
    await page.keyboard.press('Escape');
    await page.mouse.click(p.cx, p.cy);
    await wait(300);
    await page.keyboard.press('ArrowDown');
    await wait(300);
    const q = await box(page, '#a');
    rec('arrow-keys-free', near(q.y - p.y, 1, 0.3));
    await undo();
  }
  {
    const p = await box(page, '#x'), q = await box(page, '#y');
    await page.keyboard.press('Escape');
    await page.mouse.click(p.cx, p.cy);
    await page.keyboard.down('Shift');
    await page.mouse.click(q.cx, q.cy);
    await page.keyboard.up('Shift');
    await wait(300);
    const two = async (dx, dy) => {
      const p = await box(page, '#x');
      await page.mouse.move(p.cx, p.cy);
      await page.mouse.down();
      await page.mouse.move(p.cx + dx, p.cy + dy, { steps: 8 });
      await wait(60);
      await page.mouse.up();
      await wait(500);
      const z = await box(page, '#x');
      return (z.y - p.y) * p.k;
    };
    const d1 = await two(0, 15), h1 = await hist(), d2 = await two(0, -100);
    rec('several-parts', d1 === 0 && h1 === 0 && near(d2, -100, 2), d1 + ' ' + d2);
    await undo();
  }
  rec('all-undone', (await bytes()) === src);
  rec('errors', st.errors.length === 0, st.errors.join(' | '));
  await st.ctx.close();
}

async function touch() {
  const f = path.join(TMP, 't.html');
  fs.writeFileSync(f, src);
  const st = await openEditor(b, EDITOR, { width: 820, height: 1180, touch: true }), { page } = st,
    { status, hist } = common(page), wait = ms => page.waitForTimeout(ms),
    cdp = await page.context().newCDPSession(page),
    T = (type, x, y) => cdp.send('Input.dispatchTouchEvent',
      { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await openDeck(st, f);
  await wait(2000);
  await page.evaluate(() => document.getElementById('bTrust').click());
  const pull = async (dx, dy) => {
    const p = await box(page, '#a');
    await T('touchStart', p.cx, p.cy);
    await wait(50);
    for (let i = 1; i <= 8; i++) { await T('touchMove', p.cx + dx * i / 8, p.cy + dy * i / 8); await wait(20); }
    await T('touchEnd');
    await wait(500);
    const q = await box(page, '#a');
    if (process.env.DEBUG)
      console.log(dy, await status(), JSON.stringify(p),
        await page.evaluate(() =>
            [document.getElementById('selbox').className, window.LastPixel.A.sel && window.LastPixel.A.sel.id,
              window.LastPixel.A.zoom]));
    return (q.y - p.y) * p.k;
  };
  const a = await pull(0, 15), h = await hist(), s = await status();
  const z = await pull(0, -90);
  rec('finger', a === 0 && h === 0 && /Kept/.test(s) && near(z, -90, 8) && /^Moved/.test(await status()), a + ' ' +
      z + ' ' + await status());
  {
    let n = 0;
    for (const s of ['#a', '#b', '#c1', '#s']) {
      await page.evaluate(s => { const D = window.LastPixel; D.select(D.A.doc.querySelector(s)); }, s);
      await wait(300);
      const r = await page.evaluate(s => {
        const A = window.LastPixel.A, q = A.doc.querySelector(s).getBoundingClientRect(),
          f = A.frame.getBoundingClientRect(), k = f.width / A.frame.offsetWidth;
        return [f.left + q.left * k, f.top + q.top * k, q.width * k, q.height * k];
      }, s);
      for (const [u, v] of [[.5, .5], [.1, .9], [.9, .9], [.5, .95]]) {
        const x = r[0] + r[2] * u, y = r[1] + r[3] * v;
        await page.evaluate(() => {
          window.__d = null;
          if (!window.__on) {
            window.__on = 1;
            document.addEventListener('pointerdown',
              e => { window.__d = e.target.dataset && e.target.dataset.h || null; }, true);
          }
        });
        await T('touchStart', x, y);
        await wait(30);
        await T('touchEnd');
        await wait(250);
        if (await page.evaluate(() => window.__d)) { n++; console.log('handle took', s, u, v); }
        await page.keyboard.press('Escape');
        await page.evaluate(s => {
          const D = window.LastPixel;
          D.commitText && D.commitText();
          D.select(D.A.doc.querySelector(s));
        }, s);
        await wait(120);
      }
    }
    rec('finger-on-part-not-handle', n === 0, n + ' of 16');
  }
  rec('finger-errors', st.errors.length === 0, st.errors.join(' | '));
  await st.ctx.close();
}

for (const f of [mouse, touch])
  try { await f(); } catch (e) { rec(f.name + ' exception', false, e.message.split('\n')[0]); }
await b.close();
fs.rmSync(TMP, { recursive: true, force: true });
console.log(pass + ' pass, ' + fail + ' fail');
process.exitCode = fail ? 1 : 0;
