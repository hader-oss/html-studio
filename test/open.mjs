// Opening a deck: one button on the start card; another way in shows only when the browser's file window fails.
import fs from 'fs';
import path from 'path';
import { launch, ROOT, TMPBASE } from './lib.mjs';
const EDITOR = path.resolve(process.argv[2] || path.join(ROOT, 'lastpixel.html')),
  TMP = path.join(TMPBASE, 'tmp-open-' + process.pid), deck = path.join(TMP, 'deck.html');
fs.mkdirSync(TMP, { recursive: true });
fs.writeFileSync(deck, '<!doctype html><html><head><meta charset="utf-8"><title>d</title></head><body>' +
    '<section class="slide"><h1>One</h1></section><section class="slide"><h1>Two</h1></section></body></html>');
let pass = 0, fail = 0;
const rec = (n, ok, i) => {
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + (i == null ? '' : i));
};
const b = await launch(), start = async picker => {
  const page = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  await page.addInitScript(picker);
  await page.goto('file:///' + EDITOR.replace(/\\/g, '/'));
  return page;
}, seen = page => page.evaluate(() => [...document.querySelectorAll('.ecard button,.ecard input')]
    .filter(e => e.offsetWidth > 0).map(e => e.textContent.trim() || e.type));
try {
  let page = await start(() => { window.showOpenFilePicker = () => new Promise((r, no) => setTimeout(() => no(new DOMException('x', 'AbortError')), 700)); });
  let s = await seen(page);
  rec('one-button', s.length === 1 && s[0] === 'Open a deck', s.join(', '));
  await page.locator('#bOpen2').click();
  await page.waitForTimeout(1000);
  s = await seen(page);
  rec('cancelled-by-hand', s.length === 1, s.join(', '));
  for (const [name, picker] of [['window-refused', () => { window.showOpenFilePicker = () => Promise.reject(new DOMException('no', 'SecurityError')); }],
    ['window-never-came', () => { window.showOpenFilePicker = () => Promise.reject(new DOMException('no', 'AbortError')); }]]) {
    page = await start(picker);
    await page.locator('#bOpen2').click();
    await page.waitForTimeout(300);
    s = await seen(page);
    const box = await page.evaluate(() => ['bOpen2', 'bOpen3'].map(i => { const r = document.getElementById(i).getBoundingClientRect(); return [r.top, r.height]; }).join('|').split('|'));
    rec(name, s.length === 2 && s[1] === 'Choose the file' && box[0] === box[1], s.join(', ') + ' ' + box.join(' / '));
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#bOpen3').click()]);
    await chooser.setFiles(deck);
    await page.waitForTimeout(3500);
    const got = await page.evaluate(() => [document.getElementById('fname').textContent, document.getElementById('empty').hidden, (window.LastPixel.A.slides || []).length].join(' '));
    rec(name + '-opens', /^deck\.html true/.test(got), got);
  }
} catch (e) { rec('exception', false, e.message.split('\n')[0]); }
await b.close();
fs.rmSync(TMP, { recursive: true, force: true });
console.log(pass + ' pass, ' + fail + ' fail');
process.exitCode = fail ? 1 : 0;
