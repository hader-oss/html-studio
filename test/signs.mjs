// The sign beside a number, picked and sized on its own.
import fs from 'fs';
import path from 'path';
import { launch, openEditor, openDeck, ROOT, TMPBASE } from './lib.mjs';
const EDITOR = path.resolve(process.argv[2] || path.join(ROOT, 'lastpixel.html')),
  TMP = path.join(TMPBASE, 'tmp-loose-' + process.pid);
fs.mkdirSync(TMP, { recursive: true });
let pass = 0, fail = 0;
const rec = (n, ok, i) => {
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + (i == null ? '' : i));
}, near = (a, b, t = 1) => Math.abs(a - b) <= t;
const deck = path.join(TMP, 'l.html');
fs.writeFileSync(deck, `<!doctype html><html><head><meta charset="utf-8"><title>l</title><style>body{margin:0;font-family:Arial}.slide{width:1600px;height:900px;position:relative;background:#fff}.slide>*{position:absolute;margin:0;white-space:nowrap}#big{left:80px;top:60px;font-size:160px}#one{left:700px;top:60px;font-size:120px}#usd{left:80px;top:330px;font-size:100px}#made{left:700px;top:330px;font-size:100px}#p{left:80px;top:560px;font-size:26px}#x{left:700px;top:560px;font-size:90px}#lab{left:1000px;top:580px;font-size:40px}#year{left:1250px;top:330px;font-size:80px}#bold{left:650px;top:700px;font-size:60px}#bb{display:block}#tags{left:80px;top:700px;font-size:20px}#tags span{padding:4px 10px;background:#dde}#words{left:400px;top:700px;font-size:20px}#far{left:1200px;top:780px;font-size:30px}</style></head><body>
<section class="slide"><div id="big"><span id="n" class="count">0</span>%</div><div id="one">+148%</div><div id="usd">-$48.6M</div><div id="made"></div><p id="p">A line with a <b id="w">bold word</b> in the middle of it.</p><div id="x">5x</div><div id="lab">Label</div><div id="year">2027</div><div id="bold"><b id="bb">+9%</b></div><div id="tags"><span>One</span> <span>Two</span></div><div id="words"><span>Up</span> <span>12</span></div><div id="far">Far text</div></section>
<section class="slide"><h1>Two</h1></section><section class="slide"><h1>Three</h1></section>
<script>document.querySelector('.count').textContent = 41; document.getElementById('made').textContent = 7 * 11 + '%';</script></body></html>`);
const src = fs.readFileSync(deck, 'utf8'), b = await launch(),
  st = await openEditor(b, EDITOR, { width: 1500, height: 900 }), { page } = st;
const D = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms),
  status = () => D(() => document.getElementById('status').textContent),
  hist = () => D(() => window.LastPixel.A.hist.length);
const bytes = () => D(() => new TextDecoder().decode(window.LastPixel.A.S.bake('splice').bytes)),
  html = async id => ((await bytes()).match(new RegExp('<(div|p) id="' + id + '"[^>]*>.*?</\\1>')) || [''])[0];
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
const picked = () => D(() => {
  const A = window.LastPixel.A, r = window.LastPixel.lo.cur();
  return (A.fx.multi.length > 1 ? A.fx.multi.map(e => e.id).join('+') : A.sel ? A.sel.id || A.sel.tagName : '-') +
    (r ? ':' + r.text : '');
});
const press = async (s, text, o = {}) => {
  const q = await at(s, text);
  await page.mouse.move(q.cx, q.cy);
  if (o.key) await page.keyboard.down(o.key);
  await page.mouse.click(q.cx, q.cy, { button: o.button || 'left' });
  if (o.key) await page.keyboard.up(o.key);
  await wait(450);
}, ctrl = (s, t) => press(s, t, { key: 'Control' });
const clear = async () => {
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await wait(500);
}, undo = async () => { await D(() => window.LastPixel.undo()); await wait(200); },
  redo = async () => { await D(() => window.LastPixel.redo()); await wait(200); },
  undoAll = async () => { while (await hist()) await undo(); };
const frame = () => D(() => {
  const b = document.getElementById('selbox').getBoundingClientRect(), v = h => {
    const e = document.querySelector('#selbox .h.' + h);
    return getComputedStyle(e).display !== 'none';
  };
  return { w: b.width, handles: ['e', 's', 'se', 'rot'].filter(v).join() };
});
const grab = async () => {
  const r = await D(() => {
    const r = document.querySelector('#selbox .h.se').getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  });
  await page.mouse.move(r[0], r[1]);
  await page.mouse.down();
  return r;
}, corner = async (dx, dy) => {
  const r = await grab();
  for (let i = 1; i <= 8; i++) { await page.mouse.move(r[0] + dx * i / 8, r[1] + dy * i / 8); await wait(20); }
  await page.mouse.up();
  await wait(500);
};
const sizeBox = () => D(() => document.querySelector('#tb-sz').value), tool = async n => {
  await page.locator('#tkBar button[aria-label="' + n + '"]').click();
  await wait(450);
};
try {
  await openDeck(st, deck);
  await wait(3000);
  await page.click('#bTrust');
  await press('#big', '%');
  rec('click-whole', (await picked()) === 'big', await picked());
  await clear();
  await ctrl('#big', '%');
  {
    const q = await at('#big', '%'), f = await frame();
    rec('ctrl-percent', (await picked()) === 'big:%' && near(f.w, q.w * q.k + 4, 2) && f.handles === 'se',
      await picked() + ' ' + JSON.stringify(f));
    rec('size-box', (await sizeBox()) === '160', await sizeBox());
    rec('inspector', /text "%" on slide 1/.test(await D(() => document.getElementById('xSelT').textContent)),
      await D(() => document.getElementById('xSelT').textContent));
  }
  await press('#big', '41');
  rec('then-number', (await picked()) === 'n', await picked());
  await press('#big', '%');
  rec('then-percent', (await picked()) === 'big:%', await picked());
  await page.keyboard.press('Alt+ArrowUp');
  await wait(200);
  rec('alt-up-line', (await picked()) === 'big', await picked());
  await clear();
  await press('#big', '41');
  rec('whole-again', (await picked()) === 'big', await picked());
  await clear();
  {
    const q = await at('#big', '%');
    await page.keyboard.down('Control');
    await page.mouse.move(q.cx - 4, q.cy);
    await page.mouse.move(q.cx, q.cy);
    await wait(250);
    const w = await D(() => {
      const h = document.getElementById('hov');
      return h.hidden ? 0 : h.offsetWidth;
    });
    await page.keyboard.up('Control');
    rec('hover', near(w, q.w * q.k + 2, 4), w + ' for ' + q.w * q.k);
  }
  for (const [s, t] of [['#one', '%'], ['#one', '+148'], ['#usd', '-$'], ['#usd', '48.6'], ['#usd', 'M'],
    ['#x', 'x'], ['#x', '5']]) {
      await clear();
      await ctrl(s, t);
      rec('pick ' + t, (await picked()) === s.slice(1) + ':' + t, await picked());
    }
  for (const [s, t, want] of [['#made', '%', 'made'], ['#lab', 'Label', 'lab'], ['#year', '2027', 'year'],
    ['#p', 'A line with', 'p'], ['#p', 'bold word', 'w']]) {
      await clear();
      await ctrl(s, t);
      rec('not-loose ' + t, (await picked()) === want, await picked());
    }
  rec('nothing-written', (await hist()) === 0 && (await bytes()) === src);
  await clear();
  await ctrl('#big', '%');
  {
    const a = await at('#big', '%'), n = await at('#big', '41');
    await corner(-45, -45);
    const z = await at('#big', '%'), m = await at('#big', '41');
    rec('corner', z.fs < a.fs * 0.85 && m.fs === n.fs && m.x === n.x && (await hist()) === 1 &&
        (await picked()) === 'big:%', a.fs + ' -> ' + z.fs + ' ' + await status());
    rec('corner-file', /<span id="n" class="count">0<\/span><span style="font-size:0\.\d+em">%<\/span><\/div>/.test(
      await html('big')), await html('big'));
    rec('size-follows', near(+await sizeBox(), z.fs, 0.2), await sizeBox());
    await undo();
    rec('undo', (await bytes()) === src && (await picked()) === 'big:%' && (await at('#big', '%')).fs === a.fs,
      await picked());
    await redo();
    rec('redo', (await at('#big', '%')).fs === z.fs && (await picked()) === 'big:%', await picked());
    await corner(30, 30);
    const y = await at('#big', '%');
    rec('corner-again', y.fs > z.fs && ((await html('big')).match(/font-size/g) || []).length === 1, await html('big'));
    await clear();
    await press('#big', '41');
    rec('still-one-line', (await picked()) === 'big' &&
        /^text/.test(await D(() => document.getElementById('seltag').textContent)), await picked() + ' ' +
        await D(() => document.getElementById('seltag').textContent));
    const r = y.fs / m.fs;
    await corner(60, 60);
    const p = await at('#big', '%'), q = await at('#big', '41');
    rec('line-scales', q.fs > m.fs * 1.05 && near(p.fs / q.fs, r, 0.01), m.fs + ' -> ' + q.fs + ', ' +
        r.toFixed(3) + ' -> ' + (p.fs / q.fs).toFixed(3) + ' ' + await status());
    await undoAll();
    rec('all-undone', (await bytes()) === src);
  }
  await clear();
  await ctrl('#big', '%');
  {
    const t0 = await html('big'), r = await grab();
    await page.mouse.move(r[0] - 30, r[1] - 30);
    await wait(120);
    const live = await at('#big', '%');
    await page.keyboard.press('Escape');
    await wait(200);
    await page.mouse.up();
    await wait(300);
    rec('esc-cancels', live.fs < 155 && (await at('#big', '%')).fs === 160 && (await hist()) === 0 &&
        (await html('big')) === t0 &&
        (await D(() => window.LastPixel.A.doc.querySelectorAll('[data-ds-f]').length)) === 0, live.fs + ' ' +
        await status());
  }
  await clear();
  await ctrl('#big', '%');
  await page.fill('#tb-sz', '100');
  await page.press('#tb-sz', 'Enter');
  await wait(450);
  rec('type-size', near((await at('#big', '%')).fs, 100, 0.1) && (await at('#big', '41')).fs === 160, await status());
  await page.fill('#tb-sz', '160');
  await page.press('#tb-sz', 'Enter');
  await wait(450);
  rec('no-empty-span', (await html('big')) === src.match(/<div id="big">.*?<\/div>/)[0], await html('big'));
  await undoAll();
  await clear();
  await ctrl('#one', '%');
  await tool('Smaller text');
  const f1 = (await at('#one', '%')).fs;
  await tool('Text colour');
  await page.locator('#tkPop .cdot').first().click();
  await wait(500);
  rec('colour', /color:/.test(await html('one')) && (await picked()) === 'one:%', await html('one'));
  await tool('Larger text');
  {
    const f = (await at('#one', '%')).fs;
    rec('size-after-colour', f > f1 && f < f1 * 1.2 && (await at('#one', '+148')).fs === 120, f1 + ' -> ' + f +
        ' ' + await html('one'));
  }
  await page.keyboard.press('Control+b');
  await wait(400);
  rec('bold-key', /<b>%<\/b>/.test(await html('one')) && (await picked()) === 'one:%', await html('one'));
  {
    const f = (await at('#one', '%')).fs;
    await page.keyboard.press('Control+[');
    await wait(400);
    const z = await at('#one', '%');
    rec('size-key', z.fs < f && (await at('#one', '+148')).fs === 120, f + ' -> ' + z.fs);
  }
  await undoAll();
  rec('styles-undone', (await bytes()) === src);
  await clear();
  await ctrl('#bold', '%');
  await page.keyboard.press('Control+b');
  await wait(400);
  rec('unbold-one', /<b id="bb">\+9<span style="font-weight:normal">%<\/span><\/b>/.test(await bytes()) &&
      (await D(() => document.querySelector('#tb-b').getAttribute('aria-pressed'))) === 'false', await status());
  await page.keyboard.press('Control+b');
  await wait(400);
  rec('bold-again', (await bytes()) === src &&
      (await D(() => document.querySelector('#tb-b').getAttribute('aria-pressed'))) === 'true', await status());
  await undoAll();
  rec('bold-undone', (await bytes()) === src);
  await clear();
  await ctrl('#usd', 'M');
  await corner(-20, -20);
  await press('#usd', '-$');
  rec('next-piece', (await picked()) === 'usd:-$', await picked());
  await corner(-20, -20);
  {
    const u = await html('usd');
    rec('two-sizes', /^<div id="usd"><span style="font-size:0\.\d+em">-\$<\/span>48\.6<span style="font-size:0\.\d+em">M<\/span><\/div>$/.test(
      u), u);
  }
  await undoAll();
  rec('two-undone', (await bytes()) === src);
  await clear();
  await ctrl('#big', '%');
  await page.keyboard.press('Delete');
  await wait(400);
  rec('delete', /<\/span><\/div>$/.test(await html('big')) && !!(await at('#big', '41')), await html('big') + ' ' +
      await status());
  await undo();
  rec('delete-undo', (await bytes()) === src);
  await clear();
  await ctrl('#big', '%');
  await tool('Smaller text');
  await page.keyboard.press('Delete');
  await wait(400);
  rec('delete-sized', /<\/span><\/div>$/.test(await html('big')) && !/font-size/.test(await html('big')),
    await html('big'));
  await undoAll();
  await clear();
  await ctrl('#big', '%');
  await page.keyboard.press('ArrowRight');
  await wait(300);
  rec('arrow-moves-line', (await picked()) === 'big' && /translate/.test(await html('big')), await picked() + ' ' +
      await status());
  await undoAll();
  await clear();
  await ctrl('#big', '%');
  {
    const q = await at('#big', '%'), n = await at('#big', '41');
    await page.mouse.move(q.cx, q.cy);
    await page.mouse.down();
    for (let i = 1; i < 6; i++) { await page.mouse.move(q.cx + 12 * i, q.cy + 9 * i); await wait(20); }
    await page.mouse.up();
    await wait(400);
    rec('drag-moves-line', (await picked()) === 'big' && (await at('#big', '41')).x > n.x + 20, await status());
  }
  await undoAll();
  await clear();
  await ctrl('#big', '%');
  await page.keyboard.press('Enter');
  await wait(300);
  await page.keyboard.type(' pts');
  await page.keyboard.press('Escape');
  await wait(400);
  rec('enter-types', /<\/span>(&nbsp;| )pts<\/div>/.test(await html('big')) && !!(await at('#big', '41')),
    await html('big'));
  await undoAll();
  rec('typing-undone', (await bytes()) === src);
  await clear();
  await page.mouse.dblclick((await at('#big', '%')).cx, (await at('#big', '%')).cy);
  await wait(400);
  rec('double-click-sign', (await D(() => window.LastPixel.A.win.getSelection().toString())) === '%');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Backspace');
  await page.keyboard.type('x!');
  await page.keyboard.press('Escape');
  await wait(400);
  rec('backspace-types', /<span id="n" class="count">0<\/span>x!<\/div>/.test(await html('big')), await html('big'));
  await undoAll();
  await clear();
  await ctrl('#big', '%');
  await tool('Smaller text');
  await page.keyboard.press('Enter');
  await wait(300);
  await page.keyboard.type('pt');
  await page.keyboard.press('Escape');
  await wait(400);
  rec('types-in-sized', /0<\/span><span style="font-size:0\.\d+em">pt<\/span><\/div>/.test(await html('big')),
    await html('big'));
  await undoAll();
  {
    const w = await D(() => {
      const d = window.LastPixel.A.doc;
      return ['#tags', '#words'].map(s => {
        const e = d.querySelector(s);
        return window.LastPixel.gr.whole(e.firstElementChild).id;
      });
    });
    rec('tags-stay-parts', w[0] === '' && w[1] === 'words', w.join());
  }
  await clear();
  await press('#one', '%');
  await press('#one', '%', { button: 'right' });
  {
    const m = await D(() => [...document.querySelectorAll('#partMenu button span')].map(x => x.textContent));
    rec('menu', m.includes('Select only: +148') && m.includes('Select only: %'), m.slice(0, 5).join(' | '));
    await page.locator('#partMenu button', { hasText: 'Select only: %' }).click();
    await wait(300);
    rec('menu-picks', (await picked()) === 'one:%', await picked());
  }
  await press('#one', '%', { button: 'right' });
  await page.locator('#partMenu button', { hasText: 'Select the whole: +148%' }).click();
  await wait(300);
  rec('menu-whole', (await picked()) === 'one', await picked());
  await clear();
  await press('#one', '%');
  await press('#x', '5', { key: 'Shift' });
  await page.keyboard.press('Control+g');
  await wait(400);
  await clear();
  await ctrl('#one', '%');
  rec('in-group', (await picked()) === 'one:%', await picked());
  await corner(-15, -15);
  rec('in-group-size', /font-size:0\.\d+em">%/.test(await html('one')), await html('one'));
  await clear();
  await press('#one', '+148');
  rec('group-kept', (await picked()) === 'one+x', await picked());
  await undoAll();
  await clear();
  await page.locator('[aria-label="Add text"], #bAddText').first().click();
  await wait(400);
  await page.keyboard.press('Control+a');
  await page.keyboard.type('90%');
  await page.keyboard.press('Escape');
  await wait(400);
  await clear();
  await ctrl('[data-ds-add]', '%');
  rec('new-box', /:%$/.test(await picked()), await picked());
  await tool('Smaller text');
  await tool('Smaller text');
  rec('new-box-size', /90<span style="font-size:0\.\d+em">%<\/span>/.test(await bytes()) &&
      /:%$/.test(await picked()), await status());
  await undo();
  await redo();
  rec('new-box-redo', /90<span style="font-size:0\.\d+em">%<\/span>/.test(await bytes()), await picked());
  await undoAll();
  rec('new-box-undone', (await bytes()) === src);
  await clear();
  await ctrl('#big', '%');
  await corner(-40, -40);
  await ctrl('#one', '%');
  await corner(-25, -25);
  const want = await bytes(), size = (await at('#big', '%')).fs;
  await D(() => document.activeElement && document.activeElement.blur());
  await page.click('#bBake');
  await page.waitForSelector('#modal:not([hidden])', { timeout: 20000 }).catch(() => {});
  const nb = page.locator('#mBtns button', { hasText: /No backup/ });
  if (await nb.count()) await nb.first().click();
  await page.waitForFunction(() => window.LastPixel.A.bakes >= 1 && window.LastPixel.A.ready, null,
    { timeout: 60000 });
  await wait(1500);
  const disk = fs.readFileSync(deck, 'utf8');
  rec('bake', disk === want && !/data-ds/.test(disk) && near((await at('#big', '%')).fs, size, 0.1),
    (disk.match(/<div id="(big|one)">.*?<\/div>/g) || []).join(' '));
  await clear();
  await press('#big', '41');
  rec('baked-whole', (await picked()) === 'big', await picked());
  await clear();
  await ctrl('#big', '%');
  await corner(20, 20);
  rec('baked-size', (await at('#big', '%')).fs > size && ((await html('big')).match(/<span/g) || []).length === 2,
    await html('big'));
  await undoAll();
  rec('baked-undone', (await bytes()) === disk);
  rec('errors', st.errors.length === 0, st.errors.join(' | '));
} catch (e) {
  rec('exception', false, e.message.split('\n').slice(0, 3).join(' ') + ' | ' + (await status().catch(() => '')));
}
await b.close();
fs.rmSync(TMP, { recursive: true, force: true });
console.log(pass + ' pass, ' + fail + ' fail');
process.exitCode = fail ? 1 : 0;
