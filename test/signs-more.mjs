// The sign beside a number on touch screens, in tilted text and in long runs of undo.
import fs from 'fs';
import path from 'path';
import { launch, openEditor, openDeck, ROOT, TMPBASE } from './lib.mjs';
const EDITOR = path.resolve(process.argv[2] || path.join(ROOT, 'lastpixel.html')),
  TMP = path.join(TMPBASE, 'tmp-loose-more-' + process.pid);
fs.mkdirSync(TMP, { recursive: true });
let pass = 0, fail = 0;
const rec = (n, ok, i) => {
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + (i == null ? '' : i));
};
const deck = path.join(TMP, 'm.html');
fs.writeFileSync(deck, `<!doctype html><html><head><meta charset="utf-8"><title>m</title><style>body{margin:0;font-family:Arial;overflow:hidden}.slide{width:1600px;height:900px;position:absolute;inset:0;background:#fff;visibility:hidden}.slide.on{visibility:visible}.slide>*{position:absolute;margin:0;white-space:nowrap}#big{left:80px;top:60px;font-size:200px}#rot{left:900px;top:160px;font-size:110px;rotate:-20deg}#sc{left:120px;top:420px;font-size:60px;transform:scale(1.5);transform-origin:0 0}#fx{left:700px;top:480px;width:360px;height:160px;display:flex;justify-content:space-between;align-items:center;background:#eef;font-size:90px}#fs{left:1150px;top:480px;display:flex;font-size:90px}</style></head><body>
<section class="slide on"><div id="big"><span class="count" id="n">0</span>%</div><div id="rot">+64%</div><div id="sc">$12M</div><div id="fx">5x</div><div id="fs"><span>7</span>%</div></section><section class="slide"><h1>Two</h1></section><section class="slide"><h1>Three</h1></section>
<script>const s = [...document.querySelectorAll('.slide')]; let i = 0; function count() { let v = 0; const n = document.getElementById('n'), t = setInterval(() => { v += 7; n.textContent = Math.min(41, v); if (v >= 41) clearInterval(t); }, 30); } function show(k) { s[i].classList.remove('on'); i = Math.max(0, Math.min(s.length - 1, k)); s[i].classList.add('on'); if (!i) count(); } addEventListener('keydown', e => { if (e.key === 'ArrowRight') show(i + 1); if (e.key === 'ArrowLeft') show(i - 1); }); show(0);</script></body></html>`);
const src = fs.readFileSync(deck, 'utf8'), b = await launch();
const tools = page => {
  const D = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
  const at = (s, text) => D(([s, text]) => {
    const A = window.LastPixel.A, el = A.doc.querySelector(s), w = A.doc.createTreeWalker(el, 4);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const i = n.data.indexOf(text);
      if (i < 0) continue;
      const g = A.doc.createRange();
      g.setStart(n, i);
      g.setEnd(n, i + text.length);
      const r = g.getBoundingClientRect(), f = A.frame.getBoundingClientRect(), k = f.width / A.frame.offsetWidth;
      return {
        x: r.left,
        w: r.width,
        cx: f.left + (r.left + r.width / 2) * k,
        cy: f.top + (r.top + r.height / 2) * k,
        k,
        fs: parseFloat(A.win.getComputedStyle(n.parentElement).fontSize)
      };
    }
    return null;
  }, [s, text]);
  return {
    D,
    wait,
    at,
    picked: () => D(() => {
      const A = window.LastPixel.A, r = window.LastPixel.lo.cur();
      return (A.sel ? A.sel.id || A.sel.tagName : '-') + (r ? ':' + r.text : '');
    }),
    status: () => D(() => document.getElementById('status').textContent),
    hist: () => D(() => window.LastPixel.A.hist.length),
    bytes: () => D(() => new TextDecoder().decode(window.LastPixel.A.S.bake('splice').bytes)),
    knob: () => D(() => {
      const r = document.querySelector('#selbox .h.se').getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    }),
    go: async i => { await D(i => window.LastPixel.goSlide(i), i); await wait(700); }
  };
};

async function touch(name, w, h, mobile) {
  const st = await openEditor(b, EDITOR, { width: w, height: h, touch: true, mobile }), { page } = st,
    { D, wait, at, picked, status, bytes, knob } = tools(page), cdp = await page.context().newCDPSession(page);
  const T = (type, x, y) => cdp.send('Input.dispatchTouchEvent',
    { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  try {
    const d = path.join(TMP, name + '.html');
    fs.writeFileSync(d, src);
    await openDeck(st, d);
    await wait(2500);
    await D(() => document.getElementById('bTrust').click());
    const q = await at('#big', '%');
    await T('touchStart', q.cx, q.cy);
    await wait(800);
    await T('touchEnd');
    await wait(400);
    const row = page.locator('#partMenu button', { hasText: 'Select only: %' });
    rec(name + ' hold-menu', await row.isVisible(),
      await D(() => [...document.querySelectorAll('#partMenu button span')].map(x => x.textContent).join(' | ')));
    const r = await row.boundingBox();
    await T('touchStart', r.x + r.width / 2, r.y + r.height / 2);
    await T('touchEnd');
    await wait(500);
    rec(name + ' picked', (await picked()) === 'big:%', await picked());
    if (process.env.SHOTS)
      await page.screenshot({ path: path.join(process.env.SHOTS, name + '-1.png') });
    const k = await knob(), over = await D(([x, y]) => {
      const e = document.elementFromPoint(x, y);
      return !!e && e.classList.contains('se');
    }, k);
    await T('touchStart', ...k);
    for (let i = 1; i <= 8; i++) { await T('touchMove', k[0] - 2 * i, k[1] - 2 * i); await wait(25); }
    await T('touchEnd');
    await wait(600);
    const z = await at('#big', '%');
    rec(name + ' finger-corner', over && z.fs < 185 && (await at('#big', '41')).fs === 200 &&
        (await picked()) === 'big:%', z.fs + ' ' + await status());
    if (process.env.SHOTS)
      await page.screenshot({ path: path.join(process.env.SHOTS, name + '-2.png') });
    await D(() => window.LastPixel.undo());
    rec(name + ' undo', (await bytes()) === src);
    rec(name + ' errors', st.errors.length === 0, st.errors.join(' | '));
  } catch (e) {
    rec(name + ' exception', false,
      e.message.split('\n')[0]);
  } finally { await st.ctx.close().catch(() => {}); }
}

async function places() {
  const st = await openEditor(b, EDITOR, { width: 1500, height: 900 }), { page } = st,
    { D, wait, at, picked, status, hist, bytes, knob, go } = tools(page);
  const ctrl = async (s, t) => {
    const q = await at(s, t);
    await page.keyboard.press('Escape');
    await page.keyboard.down('Control');
    await page.mouse.click(q.cx, q.cy);
    await page.keyboard.up('Control');
    await wait(400);
  }, corner = async (dx, dy) => {
    const k = await knob();
    await page.mouse.move(...k);
    await page.mouse.down();
    for (let i = 1; i <= 6; i++) { await page.mouse.move(k[0] + dx * i / 6, k[1] + dy * i / 6); await wait(20); }
    await page.mouse.up();
    await wait(400);
  }, undoAll = async () => {
    while (await hist()) { await D(() => window.LastPixel.undo()); await wait(60); }
  };
  try {
    const d = path.join(TMP, 'places.html');
    fs.writeFileSync(d, src);
    await openDeck(st, d);
    await wait(2500);
    await page.click('#bTrust');
    for (const t of ['+64', '%']) {
      await ctrl('#rot', t);
      rec('tilted ' + t, (await picked()) === 'rot:' + t, await picked());
    }
    await corner(-20, -20);
    {
      const z = await at('#rot', '%');
      rec('tilted-size', z.fs < 100 && z.fs > 20 && (await at('#rot', '+64')).fs === 110, z.fs + ' ' + await status());
    }
    await ctrl('#sc', 'M');
    await corner(20, 20);
    {
      const z = await at('#sc', 'M');
      rec('scaled-size', z.fs > 65 && z.fs < 160 && (await at('#sc', '12')).fs === 60, z.fs + ' ' + await status());
    }
    await ctrl('#fx', 'x');
    rec('flex-whole', (await picked()) === 'fx', await picked());
    await ctrl('#fs', '%');
    rec('flex-own-text', (await picked()) === 'fs:%', await picked());
    {
      const a = await at('#fs', '7');
      await corner(-15, -15);
      const z = await at('#fs', '7');
      rec('flex-size', (await at('#fs', '%')).fs < 85 && z.fs === 90 && z.x === a.x, await status());
    }
    await undoAll();
    rec('places-undone', (await bytes()) === src);
    await ctrl('#big', '%');
    await corner(-40, -40);
    const f = (await at('#big', '%')).fs;
    await go(1);
    await go(0);
    await wait(600);
    rec('counts-again', !!(await at('#big', '41')) && (await at('#big', '%')).fs === f &&
        !(await picked()).includes(':'), await picked() + ' ' + f);
    await D(() => window.LastPixel.undo());
    await wait(300);
    rec('undo-after-slides', (await at('#big', '%')).fs === 200 && !!(await at('#big', '41')));
    await go(1);
    await D(() => window.LastPixel.redo());
    await wait(900);
    rec('redo-from-elsewhere', (await at('#big', '%')).fs === f && (await D(() => window.LastPixel.A.cur)) === 0,
      await status());
    await undoAll();
    await ctrl('#big', '%');
    await D(() => window.LastPixel.setMode && window.LastPixel.setMode('preview'));
    await wait(500);
    const pv = await D(() => getComputedStyle(document.getElementById('selbox')).display);
    await D(() => window.LastPixel.setMode && window.LastPixel.setMode('edit'));
    await wait(500);
    rec('preview-hides', pv === 'none', pv);
    let seed = 7;
    const rnd = n => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff, (seed >> 12) % n),
      shot = () => D(() => window.LastPixel.A.doc.querySelector('.slide').innerHTML.replace(
        /(<span[^>]*id="n"[^>]*>)\d+/, '$1')), states = [await shot()], did = [];
    for (let i = 0; i < 26; i++) {
      const [s, t] = [['#big', '%'], ['#rot', '%'], ['#rot', '+64'], ['#sc', 'M'], ['#sc', '$'],
        ['#fs', '%']][rnd(6)], h = await hist(),
        what = ['corner', 'larger', 'smaller', 'bold', 'italic', 'delete', 'nudge', 'line'][rnd(8)];
      if (!(await at(s, t))) continue;
      await ctrl(s, t);
      if (!(await picked()).endsWith(':' + t)) {
        rec('pick-again ' + s + ' ' + t, false, await picked() + ' after ' + did.join(','));
        break;
      }
      if (what === 'corner')
        await corner(rnd(2) ? 14 : -10, rnd(2) ? 12 : -8);
      else if (what === 'larger')
        await page.keyboard.press('Control+]');
      else if (what === 'smaller')
        await page.keyboard.press('Control+[');
      else if (what === 'bold')
        await page.keyboard.press('Control+b');
      else if (what === 'italic')
        await page.keyboard.press('Control+i');
      else if (what === 'delete') { if (i % 3) continue; await page.keyboard.press('Delete'); } else if (
        what === 'nudge')
        await page.keyboard.press('ArrowDown');
      else {
        await page.keyboard.press('Alt+ArrowUp');
        await page.keyboard.press('Control+]');
      }
      await wait(200);
      did.push(what);
      const n = (await hist()) - h;
      if (n < 0 || n > 1) rec('one-step ' + what, false, n);
      if (n === 1) states.push(await shot());
    }
    const end = await bytes(), top = await hist();
    let bad = 0;
    const walk = async (dir, k) => {
      for (let i = 0; i < k; i++) {
        await D(d => window.LastPixel[d](), dir);
        await wait(40);
        const n = await hist();
        if (states.length === top + 1 && (await shot()) !== states[n]) bad++;
      }
    };
    await walk('undo', top);
    const b0 = await bytes();
    await walk('redo', top);
    const b1 = await bytes();
    await walk('undo', top);
    rec('random-undo', bad === 0 && b0 === src && b1 === end && (await bytes()) === src && states.length === top +
        1, top + ' steps, ' + bad + ' differences: ' + did.join(' '));
    rec('errors', st.errors.length === 0, st.errors.join(' | '));
  } catch (e) {
    rec('places exception', false, e.message.split('\n')[0] + ' | ' + (await status().catch(() => '')));
  } finally { await st.ctx.close().catch(() => {}); }
}

await Promise.all([places(), touch('iphone', 402, 874, true).then(() => touch('ipad', 820, 1180, false)),
  touch('iphone-side', 874, 402, true)]);
await b.close();
fs.rmSync(TMP, { recursive: true, force: true });
console.log(pass + ' pass, ' + fail + ' fail');
process.exitCode = fail ? 1 : 0;
