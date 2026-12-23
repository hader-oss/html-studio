// Shared drawings in the slide previews.
import fs from 'fs';
import path from 'path';
import { launch, openEditor, openDeck, ROOT, TMPBASE } from './lib.mjs';
const EDITOR = path.resolve(process.argv[2] || path.join(ROOT, 'lastpixel.html')),
  TMP = path.join(TMPBASE, 'tmp-shapes-' + process.pid);
fs.mkdirSync(TMP, { recursive: true });
let pass = 0, fail = 0;
const rec = (n, ok, i) => {
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + (i || ''));
};
const sl = b => '<section class="slide">' + b + '</section>', f = path.join(TMP, 's.html');
fs.writeFileSync(f, '<!doctype html><html><head><meta charset="utf-8"><title>s</title><style>body{margin:0}.slide{width:1600px;height:900px;position:relative;background:#fff}</style></head><body><svg width="0" height="0" style="position:absolute"><defs><linearGradient id="gr"><stop stop-color="#f00"/></linearGradient><symbol id="bee" viewBox="0 0 10 10"><rect width="10" height="10" fill="url(#gr)"/></symbol></defs></svg>' +
    sl('<svg width="800" height="800"><use href="#bee"/></svg>') + sl('<h1>Two</h1>') + '</body></html>');
const b = await launch();
try {
  const st = await openEditor(b, EDITOR, { width: 1500, height: 900 });
  await openDeck(st, f);
  await st.page.waitForTimeout(6000);
  const got = await st.page.evaluate(() => [...document.querySelectorAll('#slides li')].map(li => {
    const i = li.querySelector('iframe'), d = i && i.contentDocument;
    if (!d) return null;
    const u = d.querySelector('use');
    return { bee: !!d.getElementById('bee'), gr: !!d.getElementById('gr'), w: u
        ? Math.round(u.getBoundingClientRect().width) : 0 };
  }));
  rec('drawing and its gradient', !!got[0] && got[0].bee && got[0].gr && got[0].w > 0, JSON.stringify(got));
  rec('not where it is not used', !!got[1] && !got[1].bee && !got[1].gr);
  rec('file untouched', await st.page.evaluate(() =>
      new TextDecoder().decode(window.LastPixel.A.S.bake('splice').bytes)) === fs.readFileSync(f, 'utf8'));
} catch (e) {
  rec('exception', false,
    String(e.stack || e).slice(0, 400));
} finally { await b.close(); fs.rmSync(TMP, { recursive: true, force: true }); }
console.log(pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
