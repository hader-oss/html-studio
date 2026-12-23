// Whole or piece, groups, align, and boxes that scale.
import fs from 'fs';
import path from 'path';
import { launch, openEditor, openDeck, ROOT, TMPBASE } from './lib.mjs';
const EDITOR = path.resolve(process.argv[2] || path.join(ROOT, 'lastpixel.html')),
  TMP = path.join(TMPBASE, 'tmp-groups-' + process.pid);
fs.mkdirSync(TMP, { recursive: true });
let pass = 0, fail = 0;
const rec = (n, ok, i) => {
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + (i || ''));
}, near = (a, b, t = 2) => Math.abs(a - b) <= t;
const sl = b => '<section class="slide">' + b + '</section>', deck = path.join(TMP, 'g.html');
fs.writeFileSync(deck, '<!doctype html><html><head><meta charset="utf-8"><title>g</title><style>body{margin:0;font-family:Arial}.slide{width:1600px;height:900px;position:relative;background:#fff}.slide>*{position:absolute;margin:0}#big{left:80px;top:80px;font-size:120px}#p{left:80px;top:280px;width:460px;font-size:26px}#r1{left:700px;top:80px;width:160px;height:100px;background:#36c}#t1{left:700px;top:200px;font-size:30px}#r2{left:1100px;top:130px;width:120px;height:120px;background:#c63}#bar{left:200px;top:560px;width:600px;height:80px;background:#123;color:#fff;border-radius:40px;display:flex;gap:30px;align-items:center;justify-content:center;font-size:22px}#bar b{font-size:26px}#bar span{padding:8px 14px;background:#345}#far{left:1000px;top:600px;font-size:30px}</style></head><body>'
    + sl('<div id="big"><span id="n">41</span>%</div><p id="p">A line with a <b id="w">bold word</b> in the middle of it.</p><div id="r1"></div><div id="t1">Label</div><div id="r2"></div><div id="bar"><span id="b1">Intro</span><b id="b2">Problem</b><span id="b3">Close</span></div><div id="far">Far text</div>') +
    sl('<h1>Two</h1>') + sl('<h1>Three</h1>') + '</body></html>');
const src = fs.readFileSync(deck, 'utf8'), b = await launch(),
  st = await openEditor(b, EDITOR, { width: 1500, height: 900 }), { page } = st;
const D = f => page.evaluate(f), box = s => page.evaluate(s => {
  const A = window.LastPixel.A, e = A.doc.querySelector(s), r = e.getBoundingClientRect(),
    f = A.frame.getBoundingClientRect(), k = f.width / A.frame.offsetWidth;
  return {
    x: r.left,
    y: r.top,
    w: r.width,
    h: r.height,
    k,
    cx: f.left + (r.left + r.width / 2) * k,
    cy: f.top + (r.top + r.height / 2) * k,
    fs: parseFloat(A.win.getComputedStyle(e).fontSize),
    g: e.getAttribute('data-group')
  };
}, s);
const sel = () => D(() => {
  const A = window.LastPixel.A;
  return A.fx.multi.length > 1 ? A.fx.multi.map(e => e.id).sort().join('+') : A.sel ? A.sel.id || A.sel.tagName : '-';
}), wait = ms => page.waitForTimeout(ms), status = () => D(() => document.getElementById('status').textContent),
  bytes = () => D(() => new TextDecoder().decode(window.LastPixel.A.S.bake('splice').bytes)),
  hist = () => D(() => window.LastPixel.A.hist.length);
const click = async (s, o = {}) => {
  const q = await box(s);
  await page.mouse.move(q.cx, q.cy);
  if (o.key) await page.keyboard.down(o.key);
  await page.mouse.click(q.cx, q.cy, { button: o.button || 'left' });
  if (o.key) await page.keyboard.up(o.key);
  await wait(450);
}, clear = async () => {
  const q = await box('#far');
  await page.keyboard.press('Escape');
  await page.mouse.click(q.cx + 300 * q.k, q.cy + 150 * q.k);
  await wait(450);
};
const drag = async (x, y, dx, dy) => {
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) { await page.mouse.move(x + dx * i / 8, y + dy * i / 8); await wait(20); }
  await page.mouse.up();
  await wait(500);
}, corner = async (q, dx, dy) => {
  const r = await page.evaluate(q => {
    const r = document.querySelector(q).getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  }, q);
  await drag(r[0], r[1], dx, dy);
}, undoAll = async () => {
  while (await hist()) { await D(() => window.LastPixel.undo()); await wait(200); }
};
try {
  await openDeck(st, deck);
  await wait(3000);
  await page.click('#bTrust');
  await click('#n');
  rec('click-whole', (await sel()) === 'big', await sel());
  await clear();
  await click('#n', { key: 'Control' });
  rec('ctrl-piece', (await sel()) === 'n', await sel());
  await clear();
  await click('#w');
  rec('bold-word-whole', (await sel()) === 'p', await sel());
  await clear();
  {
    const q = await box('#n');
    await page.mouse.move(q.cx - 5, q.cy);
    await page.mouse.move(q.cx, q.cy);
    await wait(200);
    const h = await D(() => {
      const h = document.getElementById('hov');
      return h.hidden ? 0 : h.offsetWidth;
    }), w = (await box('#big')).w * q.k;
    rec('hover-whole', near(h, w, 6), h + ' ' + w);
  }
  await click('#n');
  await click('#n', { button: 'right' });
  const menu = await D(() => [...document.querySelectorAll('#partMenu button span')].map(x => x.textContent));
  rec('menu-piece', menu.some(x => /^Select only: 41/.test(x)) && menu.some(x => /^Select more parts/.test(x)),
    menu.join(' | '));
  await page.locator('#partMenu button', { hasText: 'Select only: 41' }).click();
  await wait(300);
  rec('menu-picks', (await sel()) === 'n', await sel());
  {
    const a = await box('#n'), c = await box('#big');
    await corner('#selbox .h.se', -25, -25);
    const z = await box('#n'), y = await box('#big');
    rec('piece-alone', z.fs < a.fs * 0.95 && y.fs === c.fs, z.fs + ' in ' + y.fs + ' ' + await status());
    await undoAll();
    rec('piece-undo', (await bytes()) === src);
  }
  await clear();
  {
    const q = await box('#big');
    await page.mouse.dblclick(q.cx, q.cy);
    await wait(400);
    await page.keyboard.press('End');
    await page.keyboard.press('Shift+ArrowLeft');
    await wait(400);
    await page.locator('button[aria-label="Larger text"]:visible').first().click();
    await wait(500);
    await page.locator('button[aria-label="Larger text"]:visible').first().click();
    await wait(500);
    await page.keyboard.press('Escape');
    await wait(300);
    const o = await bytes();
    rec('word-size', /<span id="n">41<\/span><span style="font-size:1\.\d+em">%<\/span>/.test(o),
      (o.match(/<div id="big">.*?<\/div>/) || [''])[0] + ' ' + await status());
    await undoAll();
    rec('word-size-undo', (await bytes()) === src);
  }
  await clear();
  await click('#r1');
  await click('#t1', { key: 'Shift' });
  await click('#r2', { key: 'Shift' });
  rec('multi', (await sel()) === 'r1+r2+t1' && await page.locator('#grpbar').isVisible(), await sel());
  const bars = await D(() => document.getElementById('grpbar').innerText.replace(/\s+/g, ' '));
  await page.keyboard.press('Control+g');
  await wait(400);
  const g1 = await box('#r1');
  rec('group', !!g1.g && (await box('#t1')).g === g1.g &&
      /Ungroup/.test(await D(() => document.getElementById('grpbar').innerText)), bars + ' -> ' + g1.g + ' ' +
      await status());
  await clear();
  rec('cleared', (await sel()) === '-' || !/\+/.test(await sel()), await sel());
  await click('#t1');
  rec('click-picks-group', (await sel()) === 'r1+r2+t1', await sel());
  await click('#t1');
  rec('second-click-goes-in', (await sel()) === 't1', await sel());
  await click('#r2');
  rec('inside-stays-in', (await sel()) === 'r2', await sel());
  await clear();
  {
    const a = [await box('#r1'), await box('#t1'), await box('#r2')];
    await drag(a[0].cx, a[0].cy, 60, 40);
    const z = [await box('#r1'), await box('#t1'), await box('#r2')];
    rec('group-drag', z.every((q, i) => near(q.x - a[i].x, 60 / q.k) && near(q.y - a[i].y, 40 / q.k)),
      z.map((q, i) => Math.round(q.x - a[i].x) + ',' + Math.round(q.y - a[i].y)).join(' '));
    await D(() => window.LastPixel.undo());
    await wait(300);
    rec('group-drag-undo', near((await box('#t1')).x, a[1].x, 0.5));
  }
  await clear();
  await click('#r1');
  {
    const a = [await box('#r1'), await box('#t1'), await box('#r2')];
    await corner('#grpbox .h', -120, -45);
    const z = [await box('#r1'), await box('#t1'), await box('#r2')], f = z[0].w / a[0].w;
    rec('group-scale', f < 0.9 && near(z[2].w / a[2].w, f, 0.02) && near(z[1].fs / a[1].fs, f, 0.03) &&
        near(z[0].x, a[0].x) && near(z[2].x - z[0].x, (a[2].x - a[0].x) * f, 3) &&
        near(z[1].y - z[0].y, (a[1].y - a[0].y) * f, 3), 'f ' + f.toFixed(3) + ' ' + await status());
    await D(() => window.LastPixel.undo());
    await wait(300);
    rec('group-scale-undo', near((await box('#r2')).w, a[2].w, 0.5) && near((await box('#t1')).fs, a[1].fs, 0.01));
    await D(() => window.LastPixel.redo());
    await wait(300);
    rec('group-scale-redo', near((await box('#r2')).w, z[2].w, 0.5));
    await D(() => window.LastPixel.undo());
    await wait(300);
  }
  await clear();
  await click('#r1');
  await click('#far', { key: 'Shift' });
  rec('add-to-group', (await sel()) === 'far+r1+r2+t1', await sel());
  await page.keyboard.press('Control+g');
  await wait(300);
  rec('nested', (await box('#r1')).g.split(' ').length === 2 && (await box('#far')).g.split(' ').length === 1,
    (await box('#r1')).g);
  await page.keyboard.press('Control+Shift+g');
  await wait(300);
  rec('ungroup-outer', (await box('#r1')).g === g1.g && (await box('#far')).g === null, String((await box('#far')).g));
  await clear();
  await click('#r1');
  await page.click('#grpbar [data-do=align]');
  await wait(200);
  await page.locator('#alnMenu button', { hasText: 'Left edges' }).click();
  await wait(500);
  {
    const z = [await box('#r1'), await box('#t1'), await box('#r2')];
    rec('align-left', near(z[0].x, z[1].x, 1) && near(z[0].x, z[2].x, 1), z.map(q => q.x).join(' ') + ' ' +
        await status());
    await D(() => window.LastPixel.undo());
    await wait(300);
  }
  await clear();
  {
    const q = await box('#bar');
    await page.mouse.click(q.cx - q.w * q.k * 0.45, q.cy);
    await wait(400);
    const a = [q, await box('#b1'), await box('#b2')];
    rec('bar-picked', (await sel()) === 'bar', await sel());
    await corner('#selbox .h.se', 130, 18);
    const z = [await box('#bar'), await box('#b1'), await box('#b2')], f = z[0].w / a[0].w;
    rec('bar-scales', f > 1.2 && near(z[1].w / a[1].w, f, 0.02) && near(z[2].h / a[2].h, f, 0.03) &&
        near(z[0].x, a[0].x) && near(z[0].y, a[0].y), 'f ' + f.toFixed(3) + ' ' + await status());
    rec('bar-edge-quiet', !/past the edge/.test(await status()), await status());
    await corner('#selbox .h.se', 330, 44);
    rec('bar-edge-note', /runs past the edge/.test(await status()), await status());
    await D(() => window.LastPixel.undo());
    await wait(300);
    await page.locator('#xArr button', { hasText: 'Centre across' }).click();
    await wait(500);
    const c = await box('#bar');
    rec('bar-centred', near(c.x + c.w / 2, 800, 1.5), c.x + c.w / 2 + ' ' + await status());
    await click('#b2');
    rec('inside-bar', (await sel()) === 'b2', await sel());
    const i0 = await box('#b2');
    await drag(i0.cx, i0.cy, 30, -20);
    const i1 = await box('#b2');
    rec('inside-moves-true', near(i1.x - i0.x, 30 / i0.k, 12) && near(i1.y - i0.y, -20 / i0.k, 12) ,
      (i1.x - i0.x) + ',' + (i1.y - i0.y) + ' for ' + 30 / i0.k + ',' + -20 / i0.k);
    await page.mouse.dblclick(i1.cx, i1.cy);
    await wait(300);
    await page.keyboard.press('Control+a');
    await page.keyboard.type('Pain');
    await page.keyboard.press('Escape');
    await wait(300);
    rec('inside-types', /<b id="b2"[^>]*>Pain<\/b>/.test(await bytes()));
  }
  await clear();
  await page.click('#bAddText').catch(() => page.locator('[aria-label="Add text"]').first().click());
  await wait(400);
  await page.keyboard.type('Fresh');
  await page.keyboard.press('Escape');
  await wait(300);
  await click('#far', { key: 'Shift' });
  await page.keyboard.press('Control+g');
  await wait(400);
  rec('new-box-group', /data-group="[^"]+" style="position:absolute/.test(await bytes()), await status());
  {
    const a = await box('#far'), n = await box('[data-ds-add]');
    await corner('#grpbox .h', -60, -40);
    const z = await box('#far'), m = await box('[data-ds-add]');
    rec('new-box-scales', z.fs < a.fs * 0.97 && near(m.fs / n.fs, z.fs / a.fs, 0.03), n.fs + '->' + m.fs + ' ' +
        a.fs + '->' + z.fs + ' ' + await status());
  }
  const want = await bytes();
  await D(() => document.activeElement && document.activeElement.blur());
  await page.click('#bBake');
  await page.waitForSelector('#modal:not([hidden])', { timeout: 20000 }).catch(() => {});
  const nb = page.locator('#mBtns button', { hasText: /No backup/ });
  if (await nb.count()) await nb.first().click();
  await page.waitForFunction(() => window.LastPixel.A.bakes >= 1 && window.LastPixel.A.ready, null,
    { timeout: 60000 });
  await wait(1500);
  const disk = fs.readFileSync(deck, 'utf8');
  rec('bake', disk === want && !/data-ds/.test(disk) && (disk.match(/data-group=/g) || []).length === 5,
    (disk.match(/data-group="[^"]*"/g) || []).join(' ') + ' ' + await status());
  await clear();
  await click('#t1');
  rec('group-after-bake', (await sel()) === 'r1+r2+t1', await sel());
  await page.keyboard.press('Control+Shift+g');
  await wait(300);
  rec('ungroup-after-bake', !(await box('#r1')).g &&
      !/data-group="[^"]*"[^>]*id="r1"|id="r1"[^>]*data-group/.test(await bytes()), await status());
  rec('errors', st.errors.length === 0, st.errors.join(' | '));
} catch (e) {
  rec('exception', false, e.message.split('\n').slice(0, 3).join(' ') + ' | ' + (await status().catch(() => '')));
}
await b.close();
console.log(pass + ' pass, ' + fail + ' fail');
process.exitCode = fail ? 1 : 0;
