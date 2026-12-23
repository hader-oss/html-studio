// Very long or broken code in a page never holds the editor up.
import fs from 'fs';
import path from 'path';
import { launch, openEditor, openDeck, ROOT, TMPBASE } from './lib.mjs';
const EDITOR = path.resolve(process.argv[2] || path.join(ROOT, 'lastpixel.html')),
  TMP = path.join(TMPBASE, 'tmp-slow-' + process.pid);
fs.mkdirSync(TMP, { recursive: true });
let pass = 0, fail = 0;
const rec = (n, ok, i) => {
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + (i == null ? '' : i));
};
const doc = '<!doctype html><html><head><meta charset="utf-8"><title>s</title><style>body{margin:0}' +
    '.slide{width:1600px;height:900px}</style></head><body>' + [1, 2, 3].map(n => '<section class="slide"><h1>Part ' + n + '</h1></section>').join(''),
  hrefs = '<script>//' + 'location.href'.repeat(30000) + '\n</script></body></html>',
  tags = '<!-- <script>' + '</script\t'.repeat(30000);
const b = await launch(), open = async (name, html) => {
  const f = path.join(TMP, name.replace(/ /g, '-') + '.html'), st = await openEditor(b, EDITOR);
  fs.writeFileSync(f, html);
  await openDeck(st, f);
  return st;
};
// The longest time the page could not answer while `act` ran.
const held = async (page, act) => {
  await page.evaluate(() => {
    let last = performance.now();
    window.__held = 0;
    window.__beat = setInterval(() => {
      const t = performance.now();
      window.__held = Math.max(window.__held, t - last);
      last = t;
    }, 10);
  });
  await act();
  await page.waitForTimeout(1500);
  return page.evaluate(() => { clearInterval(window.__beat); return Math.round(window.__held); });
};
try {
  for (const [name, extra] of [['long script', hrefs], ['a page that breaks off', tags]]) {
    const { page } = await open(name, doc + extra);
    const ms = await held(page, async () => {
      await page.locator('#slides li').nth(1).click();
      await page.keyboard.press('Delete');
      await page.waitForFunction(() => window.LastPixel.A.linksFor, null, { timeout: 60000 });
    });
    const n = await page.evaluate(() => window.LastPixel.A.hist.length);
    rec(name + ': a slide is deleted', n === 1, n);
    rec(name + ': without a pause', ms < 1000, ms + ' ms');
    await page.close();
  }
} finally {
  await b.close();
  fs.rmSync(TMP, { recursive: true, force: true });
}
console.log(pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
