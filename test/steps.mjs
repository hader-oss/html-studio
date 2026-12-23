// Parts a deck shows one click at a time.
import fs from 'fs';
import path from 'path';
import { launch, openEditor, openDeck, ROOT, TMPBASE } from './lib.mjs';
const EDITOR = path.resolve(process.argv[2] || path.join(ROOT, 'lastpixel.html')),
  TMP = path.join(TMPBASE, 'tmp-steps-' + process.pid);
fs.mkdirSync(TMP, { recursive: true });
let pass = 0, fail = 0;
const rec = (n, ok, i) => {
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + (i || ''));
};
const make = (name, cls, on, slideCls = 'slide') => {
  const f = path.join(TMP, name + '.html');
  fs.writeFileSync(f, '<!doctype html><html><head><meta charset="utf-8"><title>s</title><style>body{margin:0;font-family:Arial}.slide{display:none;width:1600px;height:900px;position:relative;background:#fff}.slide.present{display:block}.slide>*{position:absolute;margin:0;left:100px}#h{top:80px}#s1{top:300px;width:400px;font-size:30px}#s2{top:500px;width:400px;font-size:30px}.' +
      cls + '{opacity:0;transform:translateY(16px);transition:opacity .2s}.' + cls + '.' + on +
      '{opacity:1;transform:none}</style></head><body><section class="' + slideCls +
      ' present"><h1 id="h">One</h1><p id="s1" class="' + cls + '">First point</p><p id="s2" class="' + cls +
      '">Second point</p></section><section class="' + slideCls +
      '"><h1>Two</h1></section><script>var S=[].slice.call(document.querySelectorAll(".slide")),c=0;function go(n){c=Math.max(0,Math.min(S.length-1,n));S.forEach(function(s,i){s.classList.toggle("present",i===c)})}addEventListener("keydown",function(e){if(e.key==="ArrowRight"){var f=S[c].querySelector(".' +
      cls + ':not(.' + on + ')");f?f.classList.add("' + on +
      '"):go(c+1)}if(e.key==="ArrowLeft")go(c-1)});</script></body></html>');
  return f;
};
const b = await launch();
try {
  await Promise.all([['fragment', 'visible'], ['step', 'shown']].map(async ([cls, on]) => {
    const f = make(cls, cls, on), src = fs.readFileSync(f, 'utf8'),
      st = await openEditor(b, EDITOR, { width: 1500, height: 900 }), { page } = st, D = (g, x) => page.evaluate(g, x),
      wait = ms => page.waitForTimeout(ms);
    const at = s => D(s => {
      const A = window.LastPixel.A, e = A.doc.querySelector(s), r = e.getBoundingClientRect(),
        f = A.frame.getBoundingClientRect(), k = f.width / A.frame.offsetWidth;
      return {
        o: +A.win.getComputedStyle(e).opacity,
        y: r.top,
        x: r.left,
        k,
        cx: f.left + (r.left + r.width / 2) * k,
        cy: f.top + (r.top + r.height / 2) * k,
        cls: e.className
      };
    }, s), bytes = () => D(() => new TextDecoder().decode(window.LastPixel.A.S.bake('splice').bytes));
    await openDeck(st, f);
    await wait(3000);
    await page.click('#bTrust');
    await wait(400);
    let q = await at('#s1');
    rec(cls + ' seen in Edit', q.o === 1 && Math.abs(q.y - 300) < 1, JSON.stringify(q));
    rec(cls + ' file untouched', (await bytes()) === src && q.cls === cls);
    await page.mouse.click(q.cx, q.cy);
    await wait(400);
    rec(cls + ' picked', (await D(() => window.LastPixel.A.sel && window.LastPixel.A.sel.id)) === 's1');
    await page.mouse.move(q.cx, q.cy);
    await page.mouse.down();
    for (let i = 1; i <= 6; i++) { await page.mouse.move(q.cx + 10 * i, q.cy + 8 * i); await wait(20); }
    await page.mouse.up();
    await wait(700);
    const z = await at('#s1');
    rec(cls + ' moved', Math.abs((z.x - q.x) * q.k - 60) < 3 && Math.abs((z.y - q.y) * q.k - 48) < 3,
      (z.x - q.x) * q.k + ' ' + (z.y - q.y) * q.k);
    const out = await bytes();
    rec(cls + ' saved without the helper', out !== src && !/opacity:1!important|adopted/.test(out) &&
        out.includes('class="' + cls + '"'));
    await page.keyboard.press('Control+z');
    await wait(500);
    rec(cls + ' undone', (await bytes()) === src);
    await page.click('#bPreview');
    await wait(900);
    const u = await at('#s2');
    rec(cls + ' waits for its click in Preview', u.o === 0, String(u.o));
    await page.click('#bEdit');
    await wait(900);
    rec(cls + ' seen again in Edit', (await at('#s2')).o === 1);
    await page.close();
  }));
  {
    const f = make('slides-step', 'dummy', 'on', 'slide step').replace(/\\/g, '/');
    let t = fs.readFileSync(f, 'utf8').replace('.dummy{', '.step{opacity:0}.step.present{opacity:1}.dummy{');
    fs.writeFileSync(f, t);
    const st = await openEditor(b, EDITOR, { width: 1500, height: 900 });
    await openDeck(st, f);
    await st.page.waitForTimeout(3000);
    rec('slides called step left alone', await st.page.evaluate(() => !window.LastPixel.A.stepSheet));
  }
} catch (e) {
  rec('exception', false,
    String(e.stack || e).slice(0, 400));
} finally { await b.close(); fs.rmSync(TMP, { recursive: true, force: true }); }
console.log(pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
