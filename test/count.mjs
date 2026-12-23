// Numbers a deck counts up keep what is typed over them.
import fs from 'fs';
import path from 'path';
import { launch, openEditor, openDeck, ROOT, TMPBASE } from './lib.mjs';
const EDITOR = path.resolve(process.argv[2] || path.join(ROOT, 'lastpixel.html')),
  TMP = path.join(TMPBASE, 'tmp-count-' + process.pid), f = path.join(TMP, 'c.html');
fs.mkdirSync(TMP, { recursive: true });
let pass = 0, fail = 0;
const rec = (n, ok, i) => {
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + (i == null ? '' : i));
};
const src = '<!doctype html><html><head><meta charset="utf-8"><title>c</title><style>body{margin:0;font-family:Arial}.slide{width:1600px;height:900px;position:absolute;inset:0;background:#fff;visibility:hidden}.slide.on{visibility:visible}.slide>*{position:absolute;margin:0;font-size:90px}#a{left:80px;top:60px}#b{left:80px;top:240px}#c{left:80px;top:420px}#d{left:80px;top:600px}#e{left:800px;top:60px}</style></head><body><section class="slide on"><b class="count" id="a" data-to="148" data-pre="+" data-suf="%">+148%</b><p id="b"><span class="count" id="n" data-to="36.4" data-dec="1">0</span>%</p><p id="c"><b class="count" id="m" data-to="1200" data-suf=" crews">1200 crews</b></p><p id="d" data-to="7">7x</p><p id="e">5x</p></section><section class="slide"><h1>Two</h1></section><section class="slide"><h1>Three</h1></section><script>const s = [...document.querySelectorAll(".slide")]; let i = 0; function count(el) { const to = +el.dataset.to, d = +(el.dataset.dec || 0), t0 = performance.now(); (function step() { const k = Math.min(1, (performance.now() - t0) / 300); el.textContent = (el.dataset.pre || "") + (to * k).toFixed(d) + (el.dataset.suf || ""); if (k < 1) requestAnimationFrame(step); })(); } function show(k) { s[i].classList.remove("on"); i = Math.max(0, Math.min(s.length - 1, k)); s[i].classList.add("on"); s[i].querySelectorAll(".count").forEach(count); } addEventListener("keydown", e => { if (e.key === "ArrowRight") show(i + 1); if (e.key === "ArrowLeft") show(i - 1); }); show(0);</script></body></html>';
fs.writeFileSync(f, src);
const b = await launch(), st = await openEditor(b, EDITOR, { width: 1500, height: 900 }), { page } = st,
  D = (g, a) => page.evaluate(g, a), wait = ms => page.waitForTimeout(ms),
  status = () => D(() => document.getElementById('status').textContent),
  text = s => D(s => window.LastPixel.A.doc.querySelector(s).textContent, s),
  bytes = () => D(() => new TextDecoder().decode(window.LastPixel.A.S.bake('splice').bytes)),
  hist = () => D(() => window.LastPixel.A.hist.length);
const at = s => D(s => {
  const A = window.LastPixel.A, r = A.doc.querySelector(s).getBoundingClientRect(),
    f = A.frame.getBoundingClientRect(), k = f.width / A.frame.offsetWidth;
  return [f.left + (r.left + Math.min(r.width / 2, 60)) * k, f.top + (r.top + r.height / 2) * k];
}, s), again = async () => {
  await D(() => window.LastPixel.goSlide(1));
  await wait(500);
  await D(() => window.LastPixel.goSlide(0));
  await wait(1100);
};
const type = async (s, t) => {
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.mouse.dblclick(...await at(s));
  await wait(350);
  await page.keyboard.press('Control+a');
  await page.keyboard.type(t);
  await page.keyboard.press('Escape');
  await wait(500);
}, undoAll = async () => {
  while (await hist()) { await D(() => window.LastPixel.undo()); await wait(150); }
};
try {
  await openDeck(st, f);
  await wait(2500);
  await page.click('#bTrust');
  await type('#a', '+155%');
  rec('typed', (await text('#a')) === '+155%' && /data-to="155"/.test(await bytes()) && (await hist()) === 1 &&
      /counts up/.test(await status()), await status());
  await again();
  rec('stays', (await text('#a')) === '+155%', await text('#a'));
  await D(() => window.LastPixel.undo());
  await wait(300);
  rec('undo', (await bytes()) === src && (await text('#a')) === '+148%');
  await again();
  rec('undo-stays', (await text('#a')) === '+148%', await text('#a'));
  await D(() => window.LastPixel.redo());
  await wait(300);
  await again();
  rec('redo-stays', (await text('#a')) === '+155%' && /data-to="155"/.test(await bytes()), await text('#a'));
  await undoAll();
  await type('#a', '-20 pts');
  await again();
  rec('sign-and-unit', (await text('#a')).replace(/\s/g, '') === '-20pts' && /data-pre="-"/.test(await bytes()) &&
      /data-suf="pts"|data-suf=" pts"/.test(await bytes()), await text('#a') + ' ' + await status());
  await undoAll();
  await type('#a', 'Lots');
  rec('no-number-says-so', /writes its own text again/.test(await status()), await status());
  await undoAll();
  await type('#n', '41.2');
  await wait(6500);
  await again();
  rec('empty-in-the-file', (await text('#n')) === '41.2' && /data-to="41.2"/.test(await bytes()),
    await text('#n') + ' ' + await status());
  await undoAll();
  rec('all-undone', (await bytes()) === src);
  await page.keyboard.press('Escape');
  const q = await D(() => {
    const A = window.LastPixel.A, n = A.doc.querySelector('#a').firstChild, g = A.doc.createRange();
    g.setStart(n, n.data.length - 1);
    g.setEnd(n, n.data.length);
    const r = g.getBoundingClientRect(), f = A.frame.getBoundingClientRect(), k = f.width / A.frame.offsetWidth;
    return [f.left + (r.left + r.width / 2) * k, f.top + (r.top + r.height / 2) * k];
  });
  await page.keyboard.down('Control');
  await page.mouse.click(...q);
  await page.keyboard.up('Control');
  await wait(400);
  const h = await D(() => {
    const r = document.querySelector('#selbox .h.se').getBoundingClientRect();
    return [r.left + 6, r.top + 6];
  });
  await page.mouse.move(...h);
  await page.mouse.down();
  await page.mouse.move(h[0] - 15, h[1] - 15, { steps: 5 });
  await page.mouse.up();
  await wait(500);
  rec('part-refused', (await hist()) === 0 && (await bytes()) === src &&
      /counts this number up/.test(await status()) && (await text('#a')) === '+148%', await status());
  await page.keyboard.press('Escape');
  await page.mouse.click(...await at('#a'));
  await wait(300);
  await page.keyboard.press('Control+[');
  await wait(500);
  await again();
  rec('whole-size-stays', (await hist()) === 1 && (await text('#a')) === '+148%' &&
      /font-size/.test(await bytes()), await status());
  await undoAll();
  await type('#e', '6x');
  rec('plain-number', /<p id="e">6x<\/p>/.test(await bytes()) && (await status()).startsWith('Text changed.'),
    await status());
  await undoAll();
  await type('#a', '+155%');
  const want = await bytes();
  await D(() => document.activeElement && document.activeElement.blur());
  await page.click('#bBake');
  await page.waitForSelector('#modal:not([hidden])', { timeout: 20000 }).catch(() => {});
  const nb = page.locator('#mBtns button', { hasText: /No backup/ });
  if (await nb.count()) await nb.first().click();
  await page.waitForFunction(() => window.LastPixel.A.bakes >= 1 && window.LastPixel.A.ready, null,
    { timeout: 60000 });
  await wait(500);
  const p = await b.newPage();
  await p.goto('file:///' + f.replace(/\\/g, '/'));
  await p.waitForTimeout(700);
  await p.keyboard.press('ArrowRight');
  await p.waitForTimeout(200);
  await p.keyboard.press('ArrowLeft');
  await p.waitForTimeout(800);
  const seen = await p.evaluate(() => document.querySelector('#a').textContent);
  rec('baked-stays', fs.readFileSync(f, 'utf8') === want && seen === '+155%', seen);
  rec('errors', st.errors.length === 0, st.errors.join(' | '));
} catch (e) {
  rec('exception', false, e.message.split('\n')[0] + ' | ' + (await status().catch(() => '')));
}
await b.close();
fs.rmSync(TMP, { recursive: true, force: true });
console.log(pass + ' pass, ' + fail + ' fail');
process.exitCode = fail ? 1 : 0;
