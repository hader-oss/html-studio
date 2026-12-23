// Text that grows and shrinks with its box.
import fs from 'fs';
import path from 'path';
import { launch, openEditor, openDeck, ROOT, TMPBASE } from './lib.mjs';
const EDITOR = path.resolve(process.argv[2] || path.join(ROOT, 'lastpixel.html')),
  TMP = path.join(TMPBASE, 'tmp-tscale-' + process.pid);
fs.mkdirSync(TMP, { recursive: true });
let pass = 0, fail = 0;
const rec = (n, ok, i) => {
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + (i || ''));
};
const near = (a, b, t = 0.02) => Math.abs(a / b - 1) <= t;
const own = path.join(TMP, 'units.html'), sl = b => '<section class="slide">' + b + '</section>';
fs.writeFileSync(own, '<!doctype html><html><head><meta charset="utf-8"><title>t</title><style>body{margin:0;font-size:16px}.slide{width:1600px;height:900px;position:relative;background:#fff}.slide>*{position:absolute;margin:0}#a{left:100px;top:60px;width:600px;font-size:60px;line-height:70px}#b{left:100px;top:260px;width:500px;font-size:3vw}#c{left:100px;top:420px;width:500px;font-size:clamp(20px,2.5vw,80px)}#d{left:100px;top:560px;width:520px;font-size:30px;padding:12px 20px;background:#eee}#d b{font-size:44px}#d i{font-size:1.5em}#e{left:900px;top:100px;width:400px;font-size:28px}</style></head><body>'
    + sl('<h1 id="a">Pull the corner</h1><p id="b">Sized with the window</p><p id="c">Clamped size here</p><p id="d">Plain <b>bold px</b> and <i>em text</i> inside</p><p id="e">A paragraph that wraps over a few lines so that a side handle has something to do here.</p>') +
    sl('<h1>Two</h1>') + sl('<h1>Three</h1>') + '</body></html>');
const b = await launch();
const kit = page => ({
  info: s => page.evaluate(s => {
    const A = window.LastPixel.A, e = A.doc.querySelector(s), c = A.win.getComputedStyle(e),
      r = e.getBoundingClientRect(), f = A.frame.getBoundingClientRect(), k = f.width / A.frame.offsetWidth;
    return {
      fs: parseFloat(c.fontSize),
      lh: parseFloat(c.lineHeight),
      pad: parseFloat(c.paddingLeft),
      lines: (() => {
        const g = A.doc.createRange();
        g.selectNodeContents(e);
        const ys = [];
        for (const q of g.getClientRects())
          if (q.width > .5 && !ys.some(y => Math.abs(y - (q.top + q.bottom) / 2) < q.height * .45))
            ys.push((q.top + q.bottom) / 2);
        return ys.length;
      })(),
      cut: e.scrollWidth > e.clientWidth + 1,
      w: e.offsetWidth,
      h: e.offsetHeight,
      x: r.left,
      y: r.top,
      sx: f.left + r.left * k,
      sy: f.top + r.top * k,
      k,
      st: e.getAttribute('style')
    };
  }, s),
  async pick(s) {
    const i = await this.info(s);
    await page.keyboard.press('Escape');
    await page.mouse.click(i.sx + 14, i.sy + Math.min(i.h * i.k / 2, 20));
    await page.waitForTimeout(350);
  },
  async pull(h, dx, dy, o = {}) {
    const q = await page.evaluate(h => {
      const r = document.querySelector('#selbox .h.' + h).getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    }, h);
    if (o.shift) await page.keyboard.down('Shift');
    await page.mouse.move(...q);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) {
      await page.mouse.move(q[0] + dx * i / 8, q[1] + dy * i / 8);
      await page.waitForTimeout(20);
    }
    let mid = null;
    if (o.mid) mid = await this.info(o.mid);
    if (o.esc) await page.keyboard.press('Escape');
    await page.mouse.up();
    if (o.shift) await page.keyboard.up('Shift');
    await page.waitForTimeout(400);
    return mid;
  },
  undo: () => page.evaluate(() => window.LastPixel.undo()).then(() => page.waitForTimeout(250)),
  redo: () => page.evaluate(() => window.LastPixel.redo()).then(() => page.waitForTimeout(250)),
  bytes: () => page.evaluate(() => new TextDecoder().decode(window.LastPixel.A.S.bake('splice').bytes)),
  status: () => page.evaluate(() => document.getElementById('status').textContent)
});
try {
  const st = await openEditor(b, EDITOR, { width: 1500, height: 900 }), { page } = st, K = kit(page),
    src = fs.readFileSync(own, 'utf8');
  await openDeck(st, own);
  await page.waitForTimeout(3000);
  const note = await page.evaluate(() => {
    const n = document.getElementById('trust').getBoundingClientRect(),
      s = document.getElementById('stage').getBoundingClientRect(),
      f = document.querySelector('#host iframe').getBoundingClientRect();
    return {
      top: n.top - s.top,
      bottom: n.bottom,
      slide: f.top,
      bg: getComputedStyle(document.getElementById('trust')).backgroundColor,
      bar: document.getElementById('sbar').getBoundingClientRect().height
    };
  });
  await page.click('#bTrust');
  rec('note', note.top < 20 && note.bottom <= note.slide && note.bg === 'rgb(255, 243, 166)' && note.bar <= 36 &&
      await page.evaluate(() => document.getElementById('trust').hidden), JSON.stringify(note));
  for (const [id, dx, dy, nm] of [['#a', 120, 14, 'grow'], ['#a', -110, -13, 'shrink'], ['#b', 90, 10, 'vw'],
    ['#c', 90, 10, 'clamp'], ['#d', 80, 12, 'mixed'], ['#e', -60, -30, 'paragraph']]) {
      await K.pick(id);
      const a = await K.info(id), kid = id === '#d' ? [await K.info('#d b'), await K.info('#d i')] : null,
        mid = await K.pull('se', dx, dy, { mid: id }), z = await K.info(id), f = z.fs / a.fs, src1 = await K.bytes();
      const kids = kid ? [(await K.info('#d b')).fs / kid[0].fs, (await K.info('#d i')).fs / kid[1].fs] : [f];
      rec(nm, (dx > 0 ? f > 1.05 : f < 0.95) && near(z.w / a.w, f, 0.03) && z.lines === a.lines &&
          near(z.h / a.h, f, 0.05) && Math.abs(z.x - a.x) < 1 && Math.abs(z.y - a.y) < 1 &&
          near(mid.fs, z.fs, 0.03) && kids.every(x => near(x, f)) && (!a.pad || near(z.pad / a.pad, f)),
        JSON.stringify({
          from: a.fs,
          to: z.fs,
          w: [a.w, z.w],
          h: [a.h, z.h],
          kids,
          lines: [a.lines, z.lines],
          live: mid.fs,
          st: z.st
        }) + ' ' + await K.status());
      if (nm === 'vw') rec('keeps-vw', /font-size:\s*[\d.]+vw/.test(z.st), z.st);
      if (nm === 'clamp') rec('keeps-clamp', /font-size:\s*calc\([\d.]+ \* clamp\(/.test(z.st), z.st);
      await K.undo();
      const u = await K.info(id);
      rec(nm + '-undo', (await K.bytes()) === src && u.fs === a.fs && u.w === a.w && u.st === a.st, u.fs + ' ' +
          u.w + ' style ' + JSON.stringify(u.st));
      await K.redo();
      rec(nm + '-redo', (await K.bytes()) === src1 && near((await K.info(id)).fs, z.fs, 0.001));
      await K.undo();
    }
  await K.pick('#e');
  let a = await K.info('#e');
  await K.pull('e', -70, 0);
  let z = await K.info('#e');
  rec('side-wraps', z.fs === a.fs && z.w < a.w - 50 && z.h > a.h && z.lines > a.lines && !z.cut,
    JSON.stringify([a.w, z.w, a.h, z.h, z.fs, a.lines, z.lines]));
  await K.undo();
  await K.pick('#e');
  await K.pull('e', 60, 0);
  z = await K.info('#e');
  rec('side-wider', z.fs === a.fs && z.w > a.w + 50 && z.lines <= a.lines, JSON.stringify([z.w, z.lines]));
  await K.undo();
  await K.pick('#e');
  await K.pull('e', -185, 0);
  z = await K.info('#e');
  rec('side-tight', z.fs < a.fs && !z.cut && z.w < 80, JSON.stringify([z.w, z.fs, z.lines]));
  await K.undo();
  rec('side-tight-undo', (await K.bytes()) === src);
  await K.pick('#e');
  await K.pull('s', 0, 70);
  z = await K.info('#e');
  rec('bottom-fills', z.fs > a.fs * 1.15 && z.w === a.w && z.h > a.h + 60 && z.h <= a.h + 70 / a.k + 2 && !z.cut,
    JSON.stringify([a.fs, z.fs, a.h, z.h, 'room', a.h + 70 / a.k, z.lines]));
  await K.undo();
  await K.pick('#e');
  await K.pull('s', 0, -25);
  z = await K.info('#e');
  rec('bottom-shrinks', z.fs < a.fs && z.w === a.w && z.h < a.h, JSON.stringify([z.fs, z.h]));
  await K.undo();
  await K.pick('#e');
  await K.pull('se', 60, 40, { shift: true });
  z = await K.info('#e');
  rec('shift-box-only', z.fs === a.fs && z.w > a.w + 50, JSON.stringify([z.w, z.fs]));
  await K.undo();
  await K.pick('#a');
  a = await K.info('#a');
  await K.pull('se', 90, 10, { esc: true });
  z = await K.info('#a');
  rec('esc-cancels', z.fs === a.fs && z.st === a.st && (await K.bytes()) === src, await K.status());
  await K.pick('#a');
  await K.pull('se', 60, 7);
  await K.pull('se', 40, 5);
  a = await K.info('#a');
  await page.evaluate(() => { document.activeElement && document.activeElement.blur(); });
  const n0 = await page.evaluate(() => window.LastPixel.A.hist.length);
  if (await page.locator('#bBake').isDisabled())
    throw new Error('nothing to bake: ' + n0 + ' ' + await K.status());
  await page.click('#bBake');
  await page.waitForSelector('#modal:not([hidden])', { timeout: 20000 }).catch(() => {});
  console.log('bake asks:', await page.evaluate(() => document.getElementById('modal').hidden ? '-'
      : document.getElementById('mTitle').textContent + ' ' +
      [...document.querySelectorAll('#mBtns button')].map(x => x.textContent).join('/')));
  const m = page.locator('#mBtns button', { hasText: /No backup/ });
  if (await m.count()) await m.first().click();
  await page.waitForFunction(() => window.LastPixel.A.bakes >= 1 && window.LastPixel.A.ready, null,
    { timeout: 40000 });
  const disk = fs.readFileSync(own, 'utf8'), p2 = await b.newPage({ viewport: { width: 1600, height: 900 } });
  await p2.goto('file:///' + own.replace(/\\/g, '/'));
  const saved = await p2.evaluate(() => {
    const e = document.querySelector('#a');
    return [parseFloat(getComputedStyle(e).fontSize), e.offsetWidth];
  });
  rec('bake', n0 === 2 && near(saved[0], a.fs, 0.001) && saved[1] === a.w && !/data-ds/.test(disk),
    JSON.stringify({ n0, saved, live: [a.fs, a.w], st: await K.status() }));
  await page.click('#bAddText, [data-tip^="Add text"]').catch(() => {});
  await page.waitForTimeout(400);
  await page.keyboard.type('New box');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  if (await page.locator('#selbox .h.se').isVisible()) {
    const s = '[data-ds-add]';
    a = await K.info(s);
    await K.pull('se', 100, 8);
    z = await K.info(s);
    rec('new-box', z.fs / a.fs > 1.05 && near(z.w / a.w, z.fs / a.fs), JSON.stringify([a.fs, z.fs, a.w, z.w]));
    await K.undo();
    rec('new-box-undo', (await K.info(s)).fs === a.fs);
  } else
    rec('new-box', false, 'no selection');
  rec('errors', st.errors.length === 0, st.errors.join(' | '));
  await st.ctx.close();
  const kd = path.join(TMP, 'knock.html');
  fs.writeFileSync(kd, '<!doctype html><html><head><meta charset="utf-8"><title>k</title><style>*{transition:all .6s}body{margin:0;font-size:16px}.slide{width:1600px;height:900px;position:relative;background:#fff}#f{position:absolute;left:0;top:0;width:800px;height:200px;display:flex;align-items:center;justify-content:center}#f h1{font-size:50px;margin:0}ul{position:absolute;left:60px;top:220px;font-size:30px;width:500px}#bt{position:absolute;left:60px;top:420px;font-size:26px;padding:14px 30px;border:0;background:#246;color:#fff}#ro{position:absolute;left:700px;top:320px;width:300px;font-size:30px;rotate:20deg;margin:0}#ed{position:absolute;left:1250px;top:500px;width:300px;font-size:44px;margin:0}#im{position:absolute;left:60px;top:560px;width:300px;height:150px}#pc{position:absolute;left:50%;top:60px;width:300px;translate:-50% 0;font-size:30px;margin:0}#pt{position:absolute;left:1250px;top:300px;width:260px;transform:translate(-50%,-50%);font-size:30px;margin:0}#fx{position:absolute;left:500px;top:560px;width:300px;height:220px;font-size:26px;margin:0;background:#ffe}</style></head><body>'
      + sl('<div id="f"><h1>Centred</h1></div><ul><li id="l1">First point here</li><li id="l2">Second point</li></ul><button id="bt">Press</button><p id="ro">Turned text here</p><p id="ed">Near the edge</p><img id="im" alt="" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22300%22 height=%22150%22%3E%3Crect width=%22300%22 height=%22150%22 fill=%22teal%22/%3E%3C/svg%3E"><p id="pc">Centred by percent</p><p id="pt">Centred by transform</p><p id="fx">Fixed height box with a few words in it</p>') +
      sl('<h1>Two</h1>') + sl('<h1>Three</h1>') + '</body></html>');
  const s3 = await openEditor(b, EDITOR, { width: 1500, height: 900 }), R = kit(s3.page), ks = fs.readFileSync(kd, 'utf8');
  await openDeck(s3, kd);
  await s3.page.waitForTimeout(3500);
  await s3.page.click('#bTrust').catch(() => {});
  for (const [id, dx, dy] of [['#f h1', 60, 20], ['#l1', 60, 6], ['#bt', 40, 18], ['#ro', 50, 30], ['#pc', 60, 10],
    ['#pt', -40, -8], ['#fx', -50, -40]]) {
      await R.pick(id);
      a = await R.info(id);
      const live = await R.pull('se', dx, dy, { mid: id });
      await s3.page.waitForTimeout(900);
      z = await R.info(id);
      const g = z.fs / a.fs;
      rec('knock ' + id, Math.abs(live.x - a.x) < 2 && Math.abs(live.y - a.y) < 2 &&
          (dx > 0 ? g > 1.05 : g < 0.95) && Math.abs(z.x - a.x) < 1.6 && Math.abs(z.y - a.y) < 1.6 &&
          z.lines === a.lines && near(z.w / a.w, g, 0.05),
        JSON.stringify([a.fs, z.fs, a.w, z.w, a.h, z.h, a.lines, z.lines, z.x - a.x, z.y - a.y]) + ' ' +
          await R.status());
      await R.undo();
      await s3.page.waitForTimeout(700);
      rec('knock ' + id + ' undo', (await R.bytes()) === ks && (await R.info(id)).fs === a.fs);
    }
  await R.pick('#fx');
  a = await R.info('#fx');
  await R.pull('e', -70, 0);
  await s3.page.waitForTimeout(800);
  z = await R.info('#fx');
  rec('fixed-keeps-height', z.fs === a.fs && z.lines > a.lines && !z.cut && z.h === a.h,
    JSON.stringify([a.h, z.h, a.lines, z.lines]));
  await R.undo();
  await R.pick('#ed');
  await R.pull('se', 150, 40);
  rec('edge-note', /past the edge/.test(await R.status()), await R.status());
  await R.undo();
  await s3.page.waitForTimeout(700);
  a = await R.info('#im');
  await s3.page.mouse.click(a.sx + 40, a.sy + 30);
  await s3.page.waitForTimeout(400);
  await R.pull('se', 80, 5);
  await s3.page.waitForTimeout(900);
  z = await R.info('#im');
  rec('picture-shape', z.w > a.w * 1.1 && near(z.w / z.h, a.w / a.h, 0.02), JSON.stringify([a.w, a.h, z.w, z.h]) +
      ' ' + await R.status());
  rec('knock-errors', s3.errors.length === 0, s3.errors.join(' | '));
} catch (e) { rec('exception', false, e.message.split('\n').slice(0, 2).join(' ')); }
await b.close();
console.log(pass + ' pass, ' + fail + ' fail');
process.exitCode = fail ? 1 : 0;
