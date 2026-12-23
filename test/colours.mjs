// Colours in newer CSS forms.
import fs from 'fs';
import path from 'path';
import { launch, openEditor, openDeck, ROOT, TMPBASE } from './lib.mjs';
const EDITOR = path.resolve(process.argv[2] || path.join(ROOT, 'lastpixel.html')),
  TMP = path.join(TMPBASE, 'tmp-oklch-' + process.pid);
fs.mkdirSync(TMP, { recursive: true });
let pass = 0, fail = 0;
const rec = (n, ok, i) => {
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + (i || ''));
};
const slide = b => '<section class="slide">' + b + '</section>', deck = path.join(TMP, 'oklch.html');
fs.writeFileSync(deck, '<!doctype html><html><head><meta charset="utf-8"><title>t</title><style>:root{--a:#e0623f}body{margin:0}.slide{width:1600px;height:900px;position:relative;background:#fff;color:rgb(20, 20, 20)}.p{position:absolute;top:300px;width:200px;height:200px}'
    + '.ok{left:100px;background:oklch(0.7 0.15 50)}.lab{left:400px;background:lab(50 40 -60)}.srgb{left:700px;background:color(srgb 0 0.5 0)}.rel{left:1000px;background:oklch(from var(--a) calc(l + 0.1) c h)}.half{left:1300px;background:oklch(0.6 0.2 250 / 0.5)}</style></head><body>'
    + slide('<h1>One</h1><div class="p ok"></div><div class="p lab"></div><div class="p srgb"></div><div class="p rel"></div><div class="p half"></div>') +
    slide('<h1>Two</h1>') + slide('<h1>Three</h1>') + '</body></html>');
const b = await launch();
try {
  const st = await openEditor(b, EDITOR, { width: 1440, height: 900 }), { page } = st;
  await openDeck(st, deck);
  await page.waitForTimeout(4000);
  const dots = () => page.evaluate(() =>
      [...document.querySelectorAll('#colRow .cdot.solid')].map(
        d => ({ k: d.dataset.k, label: d.getAttribute('aria-label'),
          bg: getComputedStyle(d).getPropertyValue('--c') || d.getAttribute('style') })));
  const d = await dots();
  rec('no-nan', d.length >= 6 && d.every(x => !/NaN/.test(x.label + x.bg)), JSON.stringify(d.map(x => x.label)));
  const real = await page.evaluate(() => {
    const c = document.createElement('canvas').getContext('2d');
    return ['oklch(0.7 0.15 50)', 'lab(50 40 -60)', 'color(srgb 0 0.5 0)', 'oklch(0.6 0.2 250)'].map(k => {
      c.fillStyle = k;
      c.fillRect(0, 0, 1, 1);
      return '#' + [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map(n => n.toString(16).padStart(2, '0')).join('');
    });
  });
  rec('true-colour', real.every(h => d.some(x => x.label.includes(h))), real.join(' '));
  const i = d.findIndex(x => x.label.includes(real[0]));
  await page.locator('#colRow .cdot.solid').nth(i).click();
  await page.waitForTimeout(400);
  await page.locator('#colPop input[type=text], #colHex').first().fill('#123456');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(900);
  const bg = await page.evaluate(() => {
    const D = window.LastPixel.A.doc;
    return D.defaultView.getComputedStyle(D.querySelector('.ok')).backgroundColor;
  });
  rec('change', bg === 'rgb(18, 52, 86)', bg);
  await page.evaluate(() => window.LastPixel.undo());
  await page.waitForTimeout(600);
  const same = await page.evaluate(o => {
    const A = window.LastPixel.A, t = new TextDecoder().decode(A.S.bake('splice').bytes);
    return t === o;
  }, fs.readFileSync(deck, 'utf8'));
  rec('undo-bytes', same);
  rec('errors', st.errors.length === 0, st.errors.join(' | '));
} catch (e) { rec('exception', false, e.message.split('\n')[0]); }
await b.close();
console.log(pass + ' pass, ' + fail + ' fail');
process.exitCode = fail ? 1 : 0;
