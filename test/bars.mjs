// The top bar and the text toolbar at every window size.
import fs from 'fs';
import path from 'path';
import { launch, openEditor, openDeck, ROOT, TMPBASE } from './lib.mjs';
const EDITOR = path.resolve(process.argv[2] || path.join(ROOT, 'lastpixel.html')), b = await launch();
let pass = 0, fail = 0;
const TMP = path.join(TMPBASE, 'tmp-bar-' + process.pid), DECK = path.join(TMP, 'a-deck-with-a-longer-name.html');
fs.mkdirSync(TMP, { recursive: true });
fs.writeFileSync(DECK, '<!doctype html><html><head><meta charset="utf-8"><title>b</title><style>body{margin:0;font-family:Arial}.slide{width:1600px;height:900px;position:relative;background:#fff}.slide>*{position:absolute;margin:0}h1{left:120px;top:320px;font-size:120px;width:1300px}p{left:120px;top:640px;font-size:36px}</style></head><body>' +
    ['One', 'Two', 'Three', 'Four'].map(x => '<section class="slide"><h1>' + x +
        ' plain heading</h1><p>Some words under it.</p></section>').join('') + '</body></html>');
const rec = (n, ok, i) => {
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + (i == null ? '' : i));
};
const look = page => page.evaluate(() => {
  const bar = document.getElementById('bar'), R = e => {
    const r = e.getBoundingClientRect();
    return [Math.round(r.left * 10) / 10, Math.round(r.right * 10) / 10];
  }, seen = e => e && e.offsetWidth > 0, pin = bar.querySelector('.pin'), p = R(pin),
    k = R(document.getElementById('bBake'));
  const hit = (x, y) => {
    const e = document.elementFromPoint(x, y);
    return !!e && !!e.closest('.pin');
  }, mid = bar.getBoundingClientRect().top + 28;
  return {
    max: bar.scrollWidth - bar.clientWidth,
    at: Math.round(bar.scrollLeft),
    pin: p,
    mark: R(pin.querySelector('.brand')),
    rail: R(document.getElementById('bRail')),
    name: R(document.getElementById('count')),
    pinned: ['bOpen', 'fname', 'count'].map(i => pin.contains(document.getElementById(i))).join(),
    undo: R(document.getElementById('bUndo')),
    first: Math.min(...[...bar.querySelectorAll('button')].filter(e => seen(e) &&
        !pin.contains(e)).map(e => e.getBoundingClientRect().left)),
    room: k[0] - p[1],
    bake: k,
    w: innerWidth,
    bakeSize: [document.getElementById('bBake').offsetWidth, document.getElementById('bBake').offsetHeight],
    solid: Array.from({ length: Math.floor(p[1] / 3) }, (_, i) => i * 3 + 1).every(x => hit(x, mid) ||
        x < pin.getBoundingClientRect().left),
    under: [...bar.querySelectorAll('button')].filter(e => seen(e) &&
        !pin.contains(e)).map(e => [e.id, ...R(e)]).filter(e => e[1] < p[1] - 1).length,
    mode: R(document.getElementById('bEdit')),
    tap: (() => {
      const r = document.getElementById('bBake').getBoundingClientRect(), y = (r.top + r.bottom) / 2, on = d => {
        const e = document.elementFromPoint(r.left + r.width / 2, y + d);
        return !!e && !!e.closest('#bBake');
      };
      return on(-21) && on(21);
    })()
  };
});

async function one(name, w, h, touch, mobile, sel) {
  const short = mobile || w < 640 || h < 500;
  const st = await openEditor(b, EDITOR, { width: w, height: h, touch, mobile }), { page } = st,
    wait = ms => page.waitForTimeout(ms), pic = async n => {
      if (process.env.SHOTS)
        await page.screenshot({ path: path.join(process.env.SHOTS, 'bar-' + name + '-' + n + '.png'),
          clip: { x: 0, y: 0, width: w, height: 64 } });
    };
  try {
    await openDeck(st, DECK);
    await wait(1500);
    if (sel) {
      await page.evaluate(() => { const D = window.LastPixel; D.select(D.A.doc.querySelector('h1')); });
      await wait(500);
    }
    const a = await look(page);
    rec(name + ' nothing-under-the-left-end', a.pin[1] - a.pin[0] > 60 && a.first >= a.pin[1] - 1, a.pin +
        ' then ' + a.first);
    await pic('start');
    if (mobile)
      rec(name + ' bake-small', a.bakeSize[1] <= 36 && a.bakeSize[0] <= 76 && a.tap && a.bake[1] <= w,
        JSON.stringify(a.bakeSize));
    if (a.max <= 1) {
      rec(name + ' fits', a.bake[1] <= w && a.mode[0] >= a.rail[1], 'nothing to slide');
      return;
    }
    if (touch) {
      const cdp = await page.context().newCDPSession(page),
        T = (type, x) => cdp.send('Input.dispatchTouchEvent',
          { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 28 }] });
      await T('touchStart', a.bake[0] - 40);
      for (let i = 1; i <= 10; i++) { await T('touchMove', a.bake[0] - 40 - i * 12); await wait(20); }
      await T('touchEnd');
    } else { await page.mouse.move(a.pin[1] + 60, 28); await page.mouse.wheel(0, 120); }
    await wait(500);
    const m = await look(page);
    await pic('moved');
    const same = (x, y) => Math.abs(x[0] - y[0]) < 0.6 && Math.abs(x[1] - y[1]) < 0.6;
    rec(name + ' slides', m.at > 20 && m.mode[0] < a.mode[0] - 20, a.at + ' -> ' + m.at + ' of ' + m.max);
    rec(name + ' left-stays', same(a.mark, m.mark) && same(a.rail, m.rail) &&
        a.pinned === String([!short, !short, !short]) &&
        (short || (same(a.name, m.name) && a.undo[0] >= a.pin[1])), JSON.stringify([a.mark, a.rail, a.name, a.pinned]));
    rec(name + ' room', a.room >= 140, Math.round(a.room) + ' px to slide in');
    rec(name + ' nothing-shows-through', m.solid && m.under > 0, m.under + ' buttons behind');
    rec(name + ' bake-stays', same(a.bake, m.bake), JSON.stringify([a.bake, m.bake]));
    await page.evaluate(() => { document.getElementById('bar').scrollLeft = 1e5; });
    await wait(200);
    const z = await look(page);
    await pic('end');
    rec(name + ' stops-at-end', z.at <= z.max + 1 && same(a.rail, z.rail) && z.bake[1] <= w, z.at + ' of ' + z.max);
    const off = await page.evaluate(() => window.LastPixel.rail.state.off);
    await page.mouse.click((z.rail[0] + z.rail[1]) / 2, 28);
    await wait(300);
    rec(name + ' left-works', (await page.evaluate(() => window.LastPixel.rail.state.off)) !== off &&
        Math.abs((await look(page)).at - z.at) <= 2);
    await page.evaluate(() => {
      document.getElementById('bar').scrollLeft = 1e5;
      window.LastPixel.select(null);
      const l = [...document.querySelectorAll('.pin button')].filter(e => e.offsetWidth && !e.disabled);
      l[l.length - 1].focus();
    });
    await page.keyboard.press('Tab');
    await wait(400);
    const f = await page.evaluate(() => {
      const e = document.activeElement, r = e.getBoundingClientRect();
      return [e.id, r.left, document.querySelector('#bar .pin').getBoundingClientRect().right];
    });
    rec(name + ' tab-in-view', f[1] >= f[2] - 1, f.join(' '));
    await page.evaluate(() => { document.getElementById('bar').scrollLeft = -500; });
    await wait(200);
    const s = await look(page);
    rec(name + ' stops-at-start', s.at === 0 && same(a.mode, s.mode) && same(a.rail, s.rail));
    rec(name + ' errors', st.errors.length === 0, st.errors.join(' | '));
  } catch (e) {
    rec(name + ' exception', false,
      e.message.split('\n')[0]);
  } finally { await st.ctx.close().catch(() => {}); }
}

const all = [['iphone', 402, 874, true, true], ['iphone-side', 874, 402, true, true],
  ['small-phone', 360, 740, true, true], ['side-picked', 844, 390, true, true, true],
  ['small-side-picked', 667, 375, true, true, true], ['big-side-picked', 932, 430, true, true, true],
  ['short-window', 844, 390, false, false, true], ['ipad', 820, 1180, true, false],
  ['ipad-side', 1180, 820, true, false], ['narrow', 600, 800, false, false], ['laptop', 1024, 768, false, false],
  ['tablet-window', 900, 800, false, false], ['small-window', 700, 800, false, false],
  ['desktop', 1600, 900, false, false]];
await Promise.all([0, 1, 2].map(async k => { for (let i = k; i < all.length; i += 3) await one(...all[i]); }));
{
  const st = await openEditor(b, EDITOR, { width: 900, height: 800 }), { page } = st;
  try {
    await openDeck(st, DECK);
    await page.waitForTimeout(1500);
    const order = () => page.evaluate(() =>
        [...document.querySelectorAll('#bar button,#bar .docinfo')].filter(e => e.offsetWidth).map(e => e.id ||
            'name').join(' ')), o0 = await order(),
            left = () => page.evaluate(() => Math.round(document.getElementById('bar').scrollLeft));
    await page.evaluate(() => { document.getElementById('bar').scrollLeft = 1e5; });
    await page.setViewportSize({ width: 420, height: 800 });
    await page.waitForTimeout(500);
    const o1 = await order(), s1 = await left();
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.waitForTimeout(500);
    const wide = await order();
    await page.setViewportSize({ width: 900, height: 800 });
    await page.waitForTimeout(500);
    const o2 = await order();
    rec('resize', o0 === o2 && s1 === 0 && /^bRail/.test(o1) && /bBake$/.test(o1) && /bBake$/.test(o0) &&
        /bBake bPanel bChat bTheme$/.test(wide), s1 + ' | ' + o1 + ' | ' + wide);
  } catch (e) { rec('resize', false, e.message.split('\n')[0]); } finally { await st.ctx.close().catch(() => {}); }
}
await Promise.all([[1600, 900], [1185, 927], [900, 800], [700, 800]].map(async ([w, h]) => {
  const st = await openEditor(b, EDITOR, { width: w, height: h }), { page } = st;
  try {
    await openDeck(st, DECK);
    await page.waitForTimeout(1500);
    await page.evaluate(() => {
      const D = window.LastPixel;
      D.select(D.A.win.DSFind.slideEl(D.A.cur).querySelector('h1'));
    });
    await page.waitForTimeout(700);
    const g = await page.evaluate(() => {
      const bar = document.getElementById('tkBar'), s = document.getElementById('stage').getBoundingClientRect(),
        r = bar.getBoundingClientRect();
      return {
        rows: [...bar.querySelectorAll('.tkRow')].map(x =>
            [...x.querySelectorAll('.tkf')].map(e => e.id.slice(3)).join(' ')),
        h: Math.round(r.height),
        w: Math.round(r.width),
        widths: [...bar.querySelectorAll('.tkRow')].map(x => {
          const l = x.lastElementChild.getBoundingClientRect();
          return Math.round(l.right - x.getBoundingClientRect().left);
        }),
        edges: [...bar.querySelectorAll('.tkRow')].map(x =>
            [Math.round(x.firstElementChild.getBoundingClientRect().left - r.left),
              Math.round(r.right - x.lastElementChild.getBoundingClientRect().right)].join()),
        pill: document.getElementById('tb-lh').offsetWidth,
        icons: (getComputedStyle(document.getElementById('tb-lh')).backgroundImage.match(/url\(/g) || []).length,
        inside: r.left >= s.left && r.right <= s.right && r.top >= s.top && r.bottom <= s.bottom,
        shown: bar.classList.contains('show')
      };
    });
    rec('text-bar ' + w, g.shown && g.inside && g.rows.length === 2 && /sp sb$/.test(g.rows[0]) &&
        /^col hil/.test(g.rows[1]) && g.h <= 80 && g.edges[0] === g.edges[1] && g.pill <= 76 && g.icons === 2,
      JSON.stringify(g));
    if (process.env.SHOTS)
      await page.screenshot({ path: path.join(process.env.SHOTS, 'text-bar-' + w + '.png') });
    for (const f of ['Ubu', 'Arial', 'Georgia', 'Times New Roman', 'Bahnschrift SemiBold Condensed',
      'Wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww']) {
        await page.evaluate(f => window.LastPixel.tk.family(f), f);
        await page.waitForTimeout(400);
        const e = await page.evaluate(() => {
          const bar = document.getElementById('tkBar'), r = bar.getBoundingClientRect();
          return [...bar.querySelectorAll('.tkRow')].map(x =>
              [Math.round(x.firstElementChild.getBoundingClientRect().left - r.left),
                Math.round(r.right - x.lastElementChild.getBoundingClientRect().right),
                Math.round(x.getBoundingClientRect().height)].join()).concat(
                  [Math.round(r.width) + ' wide',
                    (b => b.textContent + (b.scrollWidth > b.clientWidth ? ' (cut)' : '') + ' ' +
                        getComputedStyle(b).textOverflow + ' ' +
                        getComputedStyle(b).display )(document.getElementById('tb-fam'))]);
        });
        rec('text-bar-flush ' + w + ' ' + f.slice(0, 16), e[0] === e[1] && /,30$/.test(e[0]) &&
            parseInt(e[2]) <= 450 && (f !== 'Times New Roman' || !/cut/.test(e[3])) && e[3].startsWith(f) &&
            (f.length < 20 || /\(cut\) ellipsis block/.test(e[3])), e.join(' | '));
        if (process.env.SHOTS && w === 1185)
          await page.locator('#tkBar').screenshot(
            { path: path.join(process.env.SHOTS, 'font-' + f.slice(0, 6) + '.png') });
      }
    if (process.env.SHOTS && w === 1185)
      for (const m of ['light', 'dark']) {
        if (m === 'dark') await page.click('#bTheme');
        await page.selectOption('#tb-lh', '1.15');
        await page.waitForTimeout(500);
        await page.locator('#tkBar').screenshot({ path: path.join(process.env.SHOTS, 'text-bar-' + m + '.png') });
      }
    await page.focus('#tb-sb');
    await page.keyboard.press('ArrowRight');
    rec('text-bar-keys ' + w, (await page.evaluate(() => document.activeElement.id)) === 'tb-col');
  } catch (e) {
    rec('text-bar ' + w, false,
      e.message.split('\n')[0]);
  } finally { await st.ctx.close().catch(() => {}); }
}));
await Promise.all([[1500, 900, false], [900, 800, false], [402, 874, true]].map(async ([w, h, m]) => {
  const st = await openEditor(b, EDITOR, { width: w, height: h, touch: m, mobile: m }), { page } = st,
    d = path.join(TMP, 'colours-' + w + '.html');
  try {
    const slide = n => '<section class="slide"><h1>Colours ' + n + '</h1>' +
      Array.from({ length: n }, (_, i) => '<i style="position:absolute;left:' + (100 + 60 * i) +
          'px;top:400px;width:50px;height:50px;background:hsl(' + i * 17 + ' 70% 45%)"></i>').join('') + '</section>';
    fs.writeFileSync(d, '<!doctype html><html><head><title>c</title><style>body{margin:0}.slide{width:1600px;height:900px;position:relative;background:#fff;color:#111}</style></head><body>' +
        slide(1) + slide(4) + slide(20) + '</body></html>');
    await openDeck(st, d);
    await page.waitForTimeout(1500);
    await page.evaluate(() => document.getElementById('bTrust').click());
    const out = [];
    for (const i of [0, 1, 2, 0]) {
      await page.evaluate(i => window.LastPixel.goSlide(i), i);
      await page.waitForTimeout(1200);
      out.push(await page.evaluate(() => {
        const s = document.getElementById('colours').getBoundingClientRect(),
          g = document.getElementById('stage').getBoundingClientRect(), r = document.getElementById('colRow'),
          l = r.lastElementChild.getBoundingClientRect(), n = r.querySelectorAll('.cdot').length;
        return {
          n,
          w: Math.round(s.width),
          row: r.clientWidth,
          over: r.scrollWidth > r.clientWidth + 1,
          off: Math.round(Math.abs((s.left + s.right) / 2 - (g.left + g.right) / 2) * 10) / 10,
          tail: Math.round(s.right - l.right),
          inside: s.left >= g.left && s.right <= g.right
        };
      }));
      if (process.env.SHOTS)
        await page.screenshot({ path: path.join(process.env.SHOTS, 'colours-' + w + '-' + out.length + '.png') });
    }
    rec('colour-bar ' + w, out.every(o => o.off <= 1 && o.inside && o.row <= 384 &&
        (o.over || (o.tail >= 6 && o.tail <= 16))) && out[0].w < out[1].w && out[1].w < out[2].w && out[2].over &&
        !out[0].over && !out[1].over && out[3].w === out[0].w, JSON.stringify(out));
  } catch (e) {
    rec('colour-bar ' + w, false,
      e.message.split('\n')[0]);
  } finally { await st.ctx.close().catch(() => {}); }
}));
{
  const st = await openEditor(b, EDITOR, { width: 1500, height: 900 }), { page } = st, d = path.join(TMP, 'shapes.html');
  try {
    fs.writeFileSync(d, '<!doctype html><html><head><title>s</title><style>body{margin:0;font-family:Arial}.slide{width:1600px;height:900px;position:relative}.slide>*{position:absolute;margin:0}</style></head><body><section class="slide"><svg style="left:0;top:0" width="1600" height="900"><rect width="1600" height="900" fill="#eef"/><circle id="dot" cx="760" cy="250" r="70" fill="#c33"/></svg><h2 id="t" style="left:640px;top:400px;font-size:50px">Between</h2></section><section class="slide"><h1>b</h1></section></body></html>');
    await openDeck(st, d);
    await page.waitForTimeout(1500);
    await page.evaluate(() => { const D = window.LastPixel; D.select(D.A.doc.querySelector('#t')); });
    await page.waitForTimeout(700);
    const g = await page.evaluate(() => {
      const A = window.LastPixel.A, f = A.frame.getBoundingClientRect(), k = f.width / A.frame.offsetWidth, on = s => {
        const r = A.doc.querySelector(s).getBoundingClientRect();
        return { l: f.left + r.left * k, t: f.top + r.top * k, r: f.left + r.right * k, b: f.top + r.bottom * k };
      }, b = document.getElementById('tkBar').getBoundingClientRect(), d = on('#dot'), t = on('#t');
      return { hits: b.left < d.r && b.right > d.l && b.top < d.b && b.bottom > d.t,
        gap: Math.round(b.top > t.b ? b.top - t.b : t.t - b.bottom),
        shown: document.getElementById('tkBar').classList.contains('show') };
    });
    rec('text-bar-off-shapes', g.shown && !g.hits && g.gap < 80, JSON.stringify(g));
  } catch (e) {
    rec('text-bar-off-shapes', false,
      e.message.split('\n')[0]);
  } finally { await st.ctx.close().catch(() => {}); }
}
await b.close();
fs.rmSync(TMP, { recursive: true, force: true });
console.log(pass + ' pass, ' + fail + ' fail');
process.exitCode = fail ? 1 : 0;
