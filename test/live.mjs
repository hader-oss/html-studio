// Numbers the deck fills in from its own data.
import fs from 'fs';
import path from 'path';
import { launch, openEditor, openDeck, ROOT, TMPBASE } from './lib.mjs';
const EDITOR = path.resolve(process.argv[2] || path.join(ROOT, 'lastpixel.html')),
  TMP = path.join(TMPBASE, 'tmp-live-' + process.pid);
fs.mkdirSync(TMP, { recursive: true });
let pass = 0, fail = 0;
const rec = (n, ok, i) => {
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + (i || ''));
};
const f = path.join(TMP, 'l.html'),
  src = '<!doctype html><html><head><meta charset="utf-8"><title>l</title><style>body{margin:0;font-family:Arial}.slide{width:1600px;height:900px;position:relative;background:#fff}.slide>*{position:absolute;margin:0;left:100px}#big{top:80px;font-size:120px}#p{top:300px;font-size:30px}#q{top:560px;font-size:30px}#s{top:420px;font-size:30px}</style></head><body><section class="slide"><div id="big"><span class="count" data-key="share">0</span>%</div><p id="p">A line with a <b id="w">bold word</b> in it.</p><p id="q">Move <span id="ib" style="display:inline-block">this piece</span> around.</p><p id="s">We reached <span class="count" data-key="users">0</span> people this year.</p></section><section class="slide"><h1>Two</h1></section><script>var data = { share: 41, users: 730 }; document.querySelectorAll(".count").forEach(function (e) { e.textContent = data[e.dataset.key]; });</script></body></html>';
fs.writeFileSync(f, src);
const b = await launch();
try {
  const st = await openEditor(b, EDITOR, { width: 1500, height: 900 }), { page } = st,
    D = (g, x) => page.evaluate(g, x), wait = ms => page.waitForTimeout(ms);
  await openDeck(st, f);
  await wait(3000);
  await page.click('#bTrust');
  const at = s => D(s => {
    const A = window.LastPixel.A, e = A.doc.querySelector(s), r = e.getBoundingClientRect(),
      f = A.frame.getBoundingClientRect(), k = f.width / A.frame.offsetWidth;
    return [f.left + (r.left + r.width / 2) * k, f.top + (r.top + r.height / 2) * k];
  }, s);
  const editing = () => D(() => {
    const e = window.LastPixel.A.editing;
    return e ? e.el.id || e.el.className : '-';
  }), sel = () => D(() => { const s = window.LastPixel.A.sel; return s ? s.id || s.className : '-'; }),
    bytes = () => D(() => new TextDecoder().decode(window.LastPixel.A.S.bake('splice').bytes)),
    status = () => D(() => document.getElementById('status').textContent),
    undo = async () => { await page.keyboard.press('Control+z'); await wait(900); };
  await page.mouse.click(...await at('.count'));
  await wait(400);
  rec('a click picks the whole', (await sel()) === 'big', await sel());
  await page.keyboard.press('Enter');
  await wait(300);
  rec('Enter opens the number', (await editing()) === 'count', await editing());
  await page.keyboard.press('Escape');
  await wait(300);
  await page.mouse.dblclick(...await at('.count'));
  await wait(300);
  rec('double-click opens the number', (await editing()) === 'count', await editing());
  await page.keyboard.press('Control+a');
  await page.keyboard.type('52');
  await page.keyboard.press('Escape');
  await wait(3500);
  rec('the whole is picked again', (await sel()) === 'big', await sel());
  rec('the data changed, nothing else', (await bytes()) === src.replace('share: 41', 'share: 52'), await status());
  await undo();
  rec('undone', (await bytes()) === src);
  await page.mouse.dblclick(...await at('#w'));
  await wait(300);
  rec('a bold word opens the sentence', (await editing()) === 'p', await editing());
  await page.keyboard.press('Escape');
  await wait(300);
  await page.mouse.dblclick(...await at('[data-key=users]'));
  await wait(300);
  rec('a number in a sentence opens alone', (await editing()) === 'count', await editing());
  await page.keyboard.press('Escape');
  await wait(300);
  await D(() => {
    const A = window.LastPixel.A;
    window.LastPixel.select(A.doc.querySelector('#s'));
  });
  await page.keyboard.press('Enter');
  await wait(300);
  const e = await editing();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Gone');
  await page.keyboard.press('Escape');
  await wait(700);
  rec('typing over the number in a sentence is refused', e === 's' && /^Not changed/.test(await status()) &&
      (await bytes()) === src && await D(() => !!window.LastPixel.A.doc.querySelector('#s .count')), e + ' ' +
      await status());
  {
    const look = () => D(() => {
      const q = window.LastPixel.A.doc.querySelector('#q');
      return q.textContent + '|' + (q.querySelector('#ib').getAttribute('style') || '');
    }), l = [await look()];
    await D(() => { window.__ib = window.LastPixel.A.doc.querySelector('#ib'); });
    const type = async w => {
      await D(() => {
        const d = window.LastPixel, q = d.A.doc.querySelector('#q');
        d.select(q);
        d.startText(q);
      });
      await page.keyboard.press('End');
      await page.keyboard.type(w);
      await page.keyboard.press('Escape');
      await wait(400);
      l.push(await look());
    }, move = async (x, y) => {
      await D(([x, y]) => { const d = window.LastPixel; d.doMove(d.A.doc.querySelector('#ib'), x, y); }, [x, y]);
      await wait(400);
      l.push(await look());
    };
    await move(12, 6);
    await type(' One.');
    await move(20, 9);
    await type(' Two.');
    await move(-7, 15);
    let ok = true;
    const n = l.length - 1;
    for (const way of [-1, 1, -1, 1])
      for (let i = 1; i <= n; i++) {
        await D(w => w < 0 ? window.LastPixel.undo() : window.LastPixel.redo(), way);
        await wait(150);
        if (await look() !== l[way < 0 ? n - i : i]) ok = false;
      }
    rec('typing and moves in one line, undone and redone twice, show the same each time', ok &&
        new Set(l).size === n + 1, l.join(' > '));
    rec('the piece is still the same element',
      await D(() => window.__ib === window.LastPixel.A.doc.querySelector('#ib')));
  }
  rec('errors', st.errors.length === 0, st.errors.join(' | '));
} catch (e) {
  rec('exception', false,
    String(e.stack || e).slice(0, 400));
} finally { await b.close(); fs.rmSync(TMP, { recursive: true, force: true }); }
console.log(pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
