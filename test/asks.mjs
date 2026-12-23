// Requests to the AI assistant hold the text as typed.
import fs from 'fs';
import path from 'path';
import { launch, openEditor, openDeck, ROOT, TMPBASE } from './lib.mjs';
const EDITOR = path.resolve(process.argv[2] || path.join(ROOT, 'lastpixel.html')),
  TMP = path.join(TMPBASE, 'tmp-asks-' + process.pid);
fs.mkdirSync(TMP, { recursive: true });
let pass = 0, fail = 0;
const rec = (n, ok, i) => {
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + (i == null ? '' : i));
}, b = await launch();
const open = async (name, body) => {
  const f = path.join(TMP, name + '.html');
  fs.writeFileSync(f, '<!doctype html><html><head><meta charset="utf-8"><title>a</title></head><body><section class="slide"><h1 id="h">One</h1><video id="clip" controls width="320" height="180"></video></section><section class="slide"><h1>Two</h1></section>' +
      body + '</body></html>');
  const st = await openEditor(b, EDITOR, { width: 1400, height: 900 });
  await openDeck(st, f);
  await st.page.waitForTimeout(1200);
  return st;
};
try {
  const st = await open('words', '<script>window.ok = 1;</script>'), ask = h => st.page.evaluate(h => {
    const D = window.LastPixel;
    D.handOff(D.A.doc.querySelector('#h'), 'changing the text of', h);
    return document.getElementById('ask').value;
  }, h);
  for (const [name, h, want] of [['ampersand', 'R&amp;D <b>plan</b>', 'R&D plan'],
    ['line-break', 'Revenue<br>is up', 'Revenue is up'], ['less-than', 'a &lt; b', 'a < b'],
    ['plain', 'Hello', 'Hello'], ['long', 'word '.repeat(300) + 'end', ('word '.repeat(300) + 'end')]]) {
      const v = await ask(h);
      rec(name, v === 'Please change this text to read "' + want + '".', v.slice(0, 90));
    }
  const v = await ask('x<img src=q onerror="window.top.__ran = 1"><script>window.top.__ran = 1</' + 'script>');
  await st.page.waitForTimeout(400);
  rec('nothing-runs', !(await st.page.evaluate(() => window.__ran)) && !/onerror|__ran/.test(v), v);
  rec('errors', st.errors.length === 0, st.errors.join(' | '));
  await st.ctx.close();
  const js = 'const v = document.getElementById("clip"); v.ontimeupdate = () => { if (v.currentTime > 2) document.title = "two"; };';
  for (const [name, end] of [['usual-end', '</' + 'script>'], ['space-in-the-end', '</' + 'script >'],
    ['words-in-the-end', '</' + 'script foo>']]) {
      const s = await open(name, '<script>' + js + end), why = await s.page.evaluate(() => {
        const D = window.LastPixel;
        return D.x2.mediaWhy(D.A.doc.querySelector('#clip'));
      });
      rec(name, /could break that timing/.test(why), why);
      await s.ctx.close();
    }
} catch (e) { rec('exception', false, e.message.split('\n')[0]); }
await b.close();
fs.rmSync(TMP, { recursive: true, force: true });
console.log(pass + ' pass, ' + fail + ' fail');
process.exitCode = fail ? 1 : 0;
