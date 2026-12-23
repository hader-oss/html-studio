// Duplicates and groups.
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
const src = fs.readFileSync(deck, 'utf8'), b = await launch(), wait = ms => new Promise(r => setTimeout(r, ms));
try {
  {
    const again = path.join(TMP, 'again.html');
    fs.writeFileSync(again, src);
    const s2 = await openEditor(b, EDITOR, { width: 1500, height: 900 }), page = s2.page, D = f => page.evaluate(f),
      bytes = () => D(() => new TextDecoder().decode(window.LastPixel.A.S.bake('splice').bytes));
    await openDeck(s2, again);
    await wait(3000);
    await page.click('#bTrust');
    const marks = () => D(() => {
      const A = window.LastPixel.A,
        f = [...new DOMParser().parseFromString(new TextDecoder().decode(A.S.bake('splice').bytes),
          'text/html').querySelectorAll('.slide:first-of-type>*')].map(e => e.id + ':' +
              (e.getAttribute('data-group') || '-')).join(' '),
              l = [...A.doc.querySelector('.slide').children].map(e => e.id + ':' +
                  (e.getAttribute('data-group') || '-')).join(' ');
      return f === l ? f : 'DIFFERENT file ' + f + ' live ' + l;
    });
    await D(async () => {
      const d = window.LastPixel, q = s => d.A.doc.querySelector(s);
      d.fx.setMulti([q('#r1'), q('#r2')]);
      d.gr.group();
      d.fx.setMulti([]);
      d.select(q('#r1'));
      await d.doDuplicate(true);
    });
    await wait(500);
    await D(() => {
      const d = window.LastPixel;
      d.fx.setMulti(d.gr.members(d.A.doc.querySelector('#r2')));
      d.gr.ungroup();
    });
    const u = await marks();
    rec('copy-ungrouped', !/DIFFERENT|:g/.test(u) && (u.match(/r1:/g) || []).length === 2, u);
    while (await D(() => window.LastPixel.A.hist.length)) await D(() => window.LastPixel.undo());
    await wait(400);
    await D(() => {
      const d = window.LastPixel, q = s => d.A.doc.querySelector(s);
      d.fx.setMulti([q('#r1'), q('#r2')]);
      d.gr.group();
      d.fx.setMulti([q('#r1'), q('#r2'), q('#t1')]);
      d.gr.group();
    });
    const h = await D(() => window.LastPixel.A.hist.length);
    await page.keyboard.press('Control+d');
    await wait(600);
    const m = await marks(), gs = [...new Set((m.match(/:g\w+/g) || []))],
      n1 = await D(() => [window.LastPixel.A.hist.length, window.LastPixel.A.fx.multi.length,
        window.LastPixel.gr.isGroup(window.LastPixel.A.fx.multi)]);
    rec('copy-of-group', !/DIFFERENT/.test(m) && gs.length >= 2 && new Set(m.match(/\bg\w+/g)).size === 4 &&
        (m.match(/:g/g) || []).length === 6 && n1[0] === h + 1 && n1[1] === 3 && n1[2], m + ' ' + n1);
    await D(() => window.LastPixel.undo());
    await wait(300);
    const back = await marks();
    await D(() => window.LastPixel.redo());
    await wait(300);
    rec('copy-of-group-redo', (back.match(/:g/g) || []).length === 3 && await marks() === m, back);
    await D(() => window.LastPixel.undo());
    await D(() => window.LastPixel.undo());
    await D(() => window.LastPixel.undo());
    rec('copy-of-group-undone', (await bytes()) === src);
    await s2.ctx.close();
  }
} catch (e) {
  rec('exception', false,
    String(e.stack || e).slice(0, 400));
} finally { await b.close(); fs.rmSync(TMP, { recursive: true, force: true }); }
console.log(pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
