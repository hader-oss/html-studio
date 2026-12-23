// Whole or piece, groups, align, and boxes that scale with what is in them.
const ATTR = 'data-group', INL = /^(span|b|i|em|strong|a|small|sup|sub|u|s|mark|code|font|q|abbr|time|var|kbd|label)$/i;
const CSS = '#grpbox{position:absolute;border:1.5px solid var(--interactive);box-shadow:0 0 0 1.5px var(--ground),inset 0 0 0 1px var(--ground);border-radius:2px;pointer-events:none;z-index:4}' +
  '#grpbox[hidden],#grpbar[hidden],#hov[hidden]{display:none}'
  + '#grpbox .h{position:absolute;right:-7px;bottom:-7px;width:12px;height:12px;background:var(--ground);border:1.5px solid var(--interactive);border-radius:3px;pointer-events:auto;cursor:nwse-resize;touch-action:none}' +
  '#grpbox .h::after{content:"";position:absolute;inset:-9px}'
  + '#grpbox .gt{position:absolute;left:-1.5px;top:-25px;background:var(--interactive);color:var(--on-ink);font-size:12px;font-weight:500;line-height:1;padding:5px 8px;border-radius:var(--r-ctl) var(--r-ctl) var(--r-ctl) 0;white-space:nowrap}'
  + '#selbox.inmulti .h,#selbox.inmulti #seltag,#selbox.adding .h{display:none}'
  + '#grpbar{position:absolute;display:flex;align-items:center;gap:2px;padding:4px;background:var(--ground);border-radius:var(--r-ctl);box-shadow:var(--sheet),0 0 0 1px var(--hair);z-index:8;white-space:nowrap}' +
  '#grpbar button{height:32px;padding:0 10px;font-size:var(--step--1);display:inline-flex;align-items:center;gap:6px;border-color:transparent;background:transparent}' +
  '#grpbar button:hover,#grpbar button[aria-expanded=true]{background:var(--press)}' +
  '#grpbar svg{width:16px;height:16px;flex:none}#grpbar kbd{font:inherit;color:var(--ink-muted)}' +
  '#grpbar .sep{width:1px;height:20px;background:var(--hair);margin:0 2px}'
  + '#hov{position:absolute;pointer-events:none;border:1px solid color-mix(in srgb,var(--interactive) 70%,transparent);box-shadow:0 0 0 1px color-mix(in srgb,var(--ground) 80%,transparent);border-radius:2px;z-index:3}'
  + '#alnMenu{min-width:210px}' +
  '#alnMenu button{flex-direction:row;align-items:center;justify-content:flex-start;gap:10px}' +
  '#alnMenu svg{width:16px;height:16px;flex:none}' +
  '#alnMenu hr{border:0;border-top:1px solid var(--hair);margin:var(--s1) 0}'
  + '@media (pointer:coarse){#grpbar button{height:44px}#grpbox .h{width:16px;height:16px;right:-9px;bottom:-9px}#grpbox .h::after{inset:-14px}}';
const ic = p => '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">' +
  p + '</svg>';
const IC = {
  group: ic('<rect x="1.5" y="1.5" width="13" height="13" rx="2" stroke-dasharray="2.4 2"/>' +
      '<rect x="4" y="4" width="5" height="5"/><rect x="7" y="7" width="5" height="5"/>'),
  split: ic('<rect x="1.5" y="1.5" width="6" height="6"/><rect x="8.5" y="8.5" width="6" height="6"/>'),
  l: ic('<path d="M2 1.5v13"/><rect x="4.5" y="3.5" width="9" height="3"/><rect x="4.5" y="9.5" width="5.5" height="3"/>'),
  cx: ic('<path d="M8 1.5v13"/><rect x="3" y="3.5" width="10" height="3"/><rect x="5" y="9.5" width="6" height="3"/>'),
  r: ic('<path d="M14 1.5v13"/><rect x="2.5" y="3.5" width="9" height="3"/><rect x="6" y="9.5" width="5.5" height="3"/>'),
  t: ic('<path d="M1.5 2h13"/><rect x="3.5" y="4.5" width="3" height="9"/><rect x="9.5" y="4.5" width="3" height="5.5"/>'),
  cy: ic('<path d="M1.5 8h13"/><rect x="3.5" y="3" width="3" height="10"/><rect x="9.5" y="5" width="3" height="6"/>'),
  b: ic('<path d="M1.5 14h13"/><rect x="3.5" y="2.5" width="3" height="9"/><rect x="9.5" y="6" width="3" height="5.5"/>'),
  dx: ic('<path d="M1.5 1.5v13M14.5 1.5v13"/><rect x="6" y="4" width="4" height="8"/>'),
  dy: ic('<path d="M1.5 1.5h13M1.5 14.5h13"/><rect x="4" y="6" width="8" height="4"/>'),
  del: ic('<path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4"/>')
};
IC.align = IC.l;

export function groups(S) {
  const { A, P, $, act } = S, FX = () => S.fx(), X2 = () => S.x2(), multi = () => (A.fx && A.fx.multi) || [],
    say = (m, k) => S.status(m, k || ''), css = el => A.win.getComputedStyle(el),
    html = el => el.namespaceURI === 'http://www.w3.org/1999/xhtml';
  const touch = () => matchMedia('(pointer:coarse)').matches, st = { adding: false, inside: null, pieceOf: null };
  let box = null, bar = null, hov = null, menu = null;
  const mk = (tag, id, cls) => {
    const e = document.createElement(tag);
    if (id) e.id = id;
    if (cls) e.className = cls;
    return e;
  };
  function make() {
    const s = mk('style');
    s.textContent = CSS;
    document.head.appendChild(s);
    const ov = $('overlay'), sg = $('stage');
    hov = mk('div', 'hov');
    hov.hidden = true;
    ov.appendChild(hov);
    box = mk('div', 'grpbox');
    box.hidden = true;
    box.innerHTML = '<span class="gt"></span><i class="h" title="Drag: everything in it grows and shrinks together"></i>';
    ov.appendChild(box);
    box.querySelector('.h').addEventListener('pointerdown', pull);
    bar = mk('div', 'grpbar');
    bar.hidden = true;
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Selected parts');
    sg.appendChild(bar);
    bar.addEventListener('pointerdown', ev => ev.stopPropagation());
    menu = mk('div', 'alnMenu', 'menu');
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', 'Align');
    menu.hidden = true;
    document.body.appendChild(menu);
    document.addEventListener('pointerdown', e => {
      if (!menu.hidden && !e.target.closest('#alnMenu,#grpbar')) menu.hidden = true;
    }, true);
    menu.addEventListener('keydown', e => {
      const l = [...menu.querySelectorAll('button')], i = l.indexOf(document.activeElement);
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        menu.hidden = true;
        const b = bar.querySelector('[data-do=align]');
        b && b.focus();
      } else if (/^Arrow(Down|Up)$/.test(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        l[(i + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length].focus();
      }
    });
  }
  const ownText = el => [...el.childNodes].some(c => (c.nodeType === 3 || FX().isFmt(c)) && c.textContent.trim());
  function inText(e) {
    const p = e.parentElement;
    if (!p || !html(e) || !INL.test(e.tagName) || S.slidesIn(p)[1] || p === A.doc.body || S.partWord(p) !== 'text')
      return false;
    const d = css(e).display;
    if (d !== 'inline' && !(d === 'inline-block' && ownText(p))) return false;
    return p.textContent.trim() !== e.textContent.trim();
  }
  function whole(t) {
    let e = t;
    try { while (e && inText(e)) e = e.parentElement; } catch (x) { return t; }
    return e || t;
  }
  const pieces = el => {
    try {
      return [...el.children].filter(c => c.textContent.trim() && inText(c) && c.hasAttribute('data-ds'));
    } catch (e) { return []; }
  };
  function pick(t, e) {
    if (!t || !html(t)) return t;
    const w = whole(t);
    if (w === t) return t;
    if (e.ctrlKey || e.metaKey || e.altKey) { st.pieceOf = w; return t; }
    if (A.sel && (A.sel !== w || S.lo().cur()) && w.contains(A.sel) && st.pieceOf === w) return t;
    st.pieceOf = null;
    return w;
  }
  function live(e, w) {
    if (!e.hasAttribute('data-ds')) return false;
    if (S.scriptUses(e).length) return true;
    const s = P.sourceOf(A.S, e), ok = s.kind === 'source' && !s.clone;
    if (!ok) return false;
    for (let q = e; q && q !== A.doc.body; q = q === w ? null : q.parentElement) {
      const i = P.sourceOf(A.S, q).id;
      for (const k of A.S.state.keys())
        if (new RegExp('(^|/)(text|html):' + i + '(:|$)').test(k)) return false;
    }
    const own = x => x.replace(/\s+/g, ' ').trim();
    return own(A.S.gaps(s.id).gaps.map(g => g.texts.map(x => x.value).join('')).join('')) !== own(
      [...e.childNodes].filter(c => c.nodeType === 3).map(c => c.data).join(''));
  }
  const lives = el => {
    try {
      return [...el.querySelectorAll('*')].filter(c => c.textContent.trim() && inText(c) && live(c, el));
    } catch (e) { return []; }
  };
  function typing(el, x, y) {
    const l = html(el) ? lives(el) : [];
    if (!l.length) return el;
    const hit = x == null ? null : A.doc.elementFromPoint(x, y), at = hit && l.find(c => c.contains(hit));
    let t = at;
    if (!t && x == null && l.length === 1) {
      const rest = [...el.childNodes].filter(c => !c.contains(l[0])).map(c => c.textContent).join('');
      if (!/\p{L}{2}/u.test(rest)) t = l[0];
    }
    if (!t) return el;
    st.pieceOf = whole(t);
    return t;
  }
  const ids = el => (el.getAttribute && el.getAttribute(ATTR) || '').split(/\s+/).filter(Boolean), root = t => {
    const s = S.curSlideEl();
    return s && (!t || s.contains(t)) ? s : A.doc.body;
  };
  const holder = t => {
    for (let e = t; e && e.nodeType === 1 && e !== A.doc.body; e = e.parentElement)
      if (ids(e).length) return e;
    return null;
  };
  function members(t) {
    const h = t && holder(t);
    if (!h) return null;
    const g = ids(h).pop(), l =
      FX().top([...root(t).querySelectorAll('[' + ATTR + ']')].filter(e => ids(e).includes(g)));
    return l.length > 1 ? l : null;
  }
  const gid = t => { const h = t && holder(t); return h ? ids(h).pop() : null; };
  const isGroup = l => {
    const g = l.length > 1 && gid(l[0]);
    if (!g || l.some(e => gid(e) !== g)) return false;
    const m = members(l[0]);
    return !!m && m.length === l.length;
  };
  const expand = l => {
    const out = [];
    for (const e of l) for (const x of members(e) || [e]) if (!out.includes(x)) out.push(x);
    return FX().top(out);
  };
  function press(e, t) {
    const m = t && members(t);
    if (!m) { if (t) st.inside = null; return null; }
    if (e.ctrlKey || e.metaKey || e.altKey || st.inside === gid(t)) { st.inside = gid(t); return null; }
    return m;
  }
  const enter = t => { st.inside = gid(t); };
  const newId = () => {
    let g;
    do
      g = 'g' + Math.random().toString(36).slice(2, 7); while (A.doc.querySelector('[' + ATTR + '~="' + g + '"]'));
    return g;
  };
  const bad = l => {
    for (const e of l) {
      if (X2().owns(e)) return 'one of these is a new picture; that works after Bake';
      if (FX().owns(e)) continue;
      const s = P.sourceOf(A.S, e);
      if (s.kind !== 'source' || s.clone || A.S.node(s.id).implied)
        return 'one of these parts is made by the deck\'s script';
      if (S.slidesIn(e)[0]) return 'one of these is a slide, or holds slides';
    }
    return null;
  };
  function mark(l, next, label) {
    const was = l.map(e => e.getAttribute(ATTR)),
      put = v => l.forEach((e,
        i) => { if (v[i] == null) e.removeAttribute(ATTR); else e.setAttribute(ATTR, v[i]); }),
        now = l.map(e => next(ids(e)).join(' ') || null);
    act(label, () => l.forEach((e, i) => {
      if (FX().owns(e)) return FX().setGroup(e, now[i]);
      const s = P.sourceOf(A.S, e);
      A.S.setAttr(s.id, ATTR, now[i], s.scope);
    }), { undo: () => {
      FX().sync();
      put(was);
      draw();
    }, redo: () => {
      FX().sync();
      put(now);
      draw();
    } });
    put(now);
  }
  function group() {
    const l = FX().top(multi());
    if (l.length < 2) {
      say('Select two or more parts first: Shift+click them, or drag a box around them. Then Group (Ctrl+G).');
      return { refused: true };
    }
    if (isGroup(l)) {
      say('These parts are a group already. Ungroup is Ctrl+Shift+G.');
      return { refused: true };
    }
    const b = bad(l);
    if (b) { say('Not grouped: ' + b + '.', 'warn'); return { refused: true }; }
    const g = newId();
    mark(l, x => [...x, g], 'group ' + l.length + ' parts');
    st.inside = null;
    st.adding = false;
    FX().setMulti(l);
    say('Grouped ' + l.length + ' parts: they move and grow as one. ' +
        (touch() ? 'Tap again to pick one part.' : 'Click again to pick one part; Ctrl+Shift+G ungroups.'));
    return { ok: true, id: g };
  }
  function ungroup() {
    const l = multi().length > 1 ? multi() : A.sel ? members(A.sel) || [] : [], g = l.length && gid(l[0]);
    if (!g) { say('This is not a group.'); return { refused: true }; }
    const m = [...root(l[0]).querySelectorAll('[' + ATTR + '~="' + g + '"]')];
    mark(m, x => x.filter(y => y !== g), 'ungroup');
    st.inside = null;
    FX().setMulti(FX().top(m));
    say('Ungrouped: each part is on its own again.');
    return { ok: true };
  }
  function duplicate() {
    const l = FX().top(multi()), b = bad(l) ||
      (l.some(e => FX().owns(e)) && 'one of these is a new text box; that works after Bake') ||
      (l.some(e => S.scriptUses(e).length) && 'the deck\'s script uses one of these, so its copy would not work');
    if (b) { say('Not duplicated: ' + b + '.', 'warn'); return { refused: true }; }
    const src = l.map(e => P.sourceOf(A.S, e)), copies = l.map(e => e.cloneNode(true)), fresh = new Map();
    let cs;
    for (const x of new Set(l.flatMap(ids)))
      fresh.set(x, l.filter(e => ids(e).includes(x)).length > 1 ? newId() : null);
    act('duplicate ' + l.length + ' parts', () => {
      cs = src.map(s => A.S.duplicateElement(s.id, s.scope));
      l.forEach((e, i) => {
        if (!ids(e).length) return;
        const v = ids(e).map(x => fresh.get(x)).filter(Boolean).join(' ') || null;
        A.S.setAttr(src[i].id, ATTR, v, cs[i]);
        if (v) copies[i].setAttribute(ATTR, v); else copies[i].removeAttribute(ATTR);
      });
    }, { undo: () => { copies.forEach(c => c.remove()); draw(); },
      redo: () => { l.forEach((e, i) => e.after(copies[i])); draw(); } });
    copies.forEach((c, i) => {
      for (const x of [c, ...c.querySelectorAll('[' + P.STAMP + ']')])
        x.setAttribute(P.SCOPE_ATTR, cs[i]);
      l[i].after(c);
    });
    st.inside = null;
    FX().setMulti(copies);
    say('Duplicated ' + l.length + ' parts. The copies are selected: drag them where you want them.');
    return { ok: true, copies };
  }
  const R = el => {
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom };
  };
  const union = l => {
    const a = l.map(R), x = Math.min(...a.map(r => r.x)), y = Math.min(...a.map(r => r.y)),
      r = Math.max(...a.map(r => r.r)), b = Math.max(...a.map(r => r.b));
    return { x, y, w: r - x, h: b - y, r, b };
  };
  const styles = l => l.flatMap(e => [e, ...e.querySelectorAll('*')]).map(e => [e, e.getAttribute('style')]),
    back = s => s.forEach(([e, v]) => { if (e.isConnected && !(FX().owns(e))) S.restoreStyle(e, v); });
  function all(l, label, fn, done) {
    const b = bad(l);
    if (b) { say('Not changed: ' + b + '.', 'warn'); return { refused: true }; }
    const s0 = styles(l);
    let s1 = null;
    try {
      act(label, () => l.forEach((e, i) => { if (!FX().owns(e)) S.track(e); fn(e, i); }), { undo: () => {
        back(s0);
        FX().sync();
        draw();
      }, redo: () => {
        back(s1);
        FX().sync();
        draw();
      } });
    } catch (x) {
      back(s0);
      FX().sync();
      draw();
      say((x.message || String(x)).replace(/ Ask AI.*$/, '') + ' Nothing was changed.', 'warn');
      return { refused: true, reason: x.message };
    }
    s1 = styles(l);
    FX().sync();
    S.drawSel();
    FX().drawMulti();
    if (done) say(typeof done === 'function' ? done() : done);
    return { ok: true };
  }
  const shift = (e, dx, dy) => {
    if (Math.abs(dx) < 0.3 && Math.abs(dy) < 0.3) return;
    if (FX().owns(e)) return FX().shiftModel(e, dx, dy);
    const r = S.Mover.move(A.S, e, dx, dy, 'translate');
    S.unZero(e);
    S.addProps(e, r.decls);
  };
  function align(how) {
    const l = FX().top(multi().length > 1 ? multi() : A.sel ? [A.sel] : []);
    if (!l.length) return { refused: true };
    const u = l.length > 1 ? union(l) : R(root(l[0])), a = l.map(R), d = a.map(() => [0, 0]),
      NAME = {
        l: 'left',
        cx: 'centre',
        r: 'right',
        t: 'top',
        cy: 'middle',
        b: 'bottom',
        dx: 'space evenly across',
        dy: 'space evenly down'
      };
    a.forEach((r, i) => {
      if (how === 'l') d[i][0] = u.x - r.x;
      if (how === 'r') d[i][0] = u.r - r.r;
      if (how === 'cx') d[i][0] = u.x + u.w / 2 - r.x - r.w / 2;
      if (how === 't') d[i][1] = u.y - r.y;
      if (how === 'b') d[i][1] = u.b - r.b;
      if (how === 'cy') d[i][1] = u.y + u.h / 2 - r.y - r.h / 2;
    });
    if (how === 'dx' || how === 'dy') {
      const x = how === 'dx', p = x ? 'x' : 'y', q = x ? 'w' : 'h',
        o = a.map((r, i) => i).sort((m, n) => a[m][p] - a[n][p]),
        gap = ((x ? u.w : u.h) - a.reduce((s, r) => s + r[q], 0)) / (l.length - 1);
      let at = u[p];
      for (const i of o) { d[i][x ? 0 : 1] = at - a[i][p]; at += a[i][q] + gap; }
    }
    if (d.every(v => Math.abs(v[0]) < 0.5 && Math.abs(v[1]) < 0.5)) {
      say('Already in line.');
      return { ok: true,
        same: true };
    }
    return all(l, l.length > 1 ? 'align ' + NAME[how] : 'centre on the slide',
      (e, i) => shift(e, d[i][0], d[i][1]), l.length > 1 ? 'Aligned ' + l.length + ' parts: ' + NAME[how] + '.'
        : how === 'cx' ? 'Centred across the slide.' : 'Centred down the slide.');
  }
  function scaleAll(l, f) {
    const u = union(l), a = l.map(R);
    return all(l, 'resize ' + l.length + ' parts', (e, i) => {
      const x = u.x + (a[i].x - u.x) * f, y = u.y + (a[i].y - u.y) * f;
      if (FX().owns(e)) { FX().scaleModel(e, { f, w: Math.ceil(e.offsetWidth * f) }); FX().sync(); } else if (
        S.scalesText(e)) {
          const T = S.Mover.textPull(e);
          let p;
          try { p = T.plan('corner', f, f); } finally { T.end(); }
          S.addProps(e, S.Mover.scaleText(A.S, e, p).decls);
        } else
        S.addProps(e, S.Mover.scaleBox(A.S, e, f).decls);
      const n = R(e);
      shift(e, x - n.x, y - n.y);
    }, () => 'Resized ' + l.length + ' parts together to ' + Math.round(f * 100) + '%.' +
        (l.some(e => S.pastEdge(e)) ? ' Some of it runs past the edge of the slide.' : ''));
  }
  function drag(e, l, w0, h0, done) {
    e.preventDefault();
    e.stopPropagation();
    const t = e.target, x0 = e.clientX, y0 = e.clientY, u = union(l), a = l.map(R),
      pv = l.map(x => S.Mover.scalePreview(x)), lab = $('rotlab'), sg = $('stage').getBoundingClientRect();
    let f = 1, raf = 0, last = e;
    t.setPointerCapture(e.pointerId);
    bar.hidden = true;
    const paint = () => {
      raf = 0;
      pv.forEach((p, i) => p.set(f, u.x + (a[i].x - u.x) * f, u.y + (a[i].y - u.y) * f));
      S.drawSel();
      FX().drawMulti();
      bar.hidden = true;
      lab.hidden = false;
      lab.textContent = Math.round(f * 100) + '%';
      lab.style.left = Math.max(4, Math.min(last.clientX - sg.left + 16, sg.width - lab.offsetWidth - 4)) + 'px';
      lab.style.top = Math.max(4, Math.min(last.clientY - sg.top + 18, sg.height - 28)) + 'px';
    };
    const calc = ev => {
      last = ev;
      f = Math.max(0.05, Math.min(20, 1 + ((ev.clientX - x0) * w0 + (ev.clientY - y0) * h0) / (w0 * w0 + h0 * h0)));
    }, go = ev => { calc(ev); if (!raf) raf = requestAnimationFrame(paint); };
    const stop = () => {
      A.cancelDrag = null;
      cancelAnimationFrame(raf);
      lab.hidden = true;
      t.removeEventListener('pointermove', go);
      t.removeEventListener('pointerup', end);
      t.removeEventListener('pointercancel', quit);
      pv.forEach(p => p.end());
    };
    const end = ev => {
      calc(ev);
      stop();
      if (Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) < 2 || Math.abs(f - 1) < 0.004) {
        S.drawSel();
        FX().drawMulti();
        return;
      }
      done(f);
    }, quit = () => {
      stop();
      S.drawSel();
      FX().drawMulti();
      say('Resize cancelled: nothing changed.');
    };
    t.addEventListener('pointermove', go);
    t.addEventListener('pointerup', end);
    t.addEventListener('pointercancel', quit);
    A.cancelDrag = quit;
  }
  function pull(e) {
    const l = FX().top(multi());
    if (l.length > 1 && e.button === 0)
      drag(e, l, box.offsetWidth, box.offsetHeight, f => scaleAll(l, f));
  }
  const scalesBox = el => {
    try {
      return /^(box|section)$/.test(S.partWord(el)) && html(el) && !S.slidesIn(el)[0] && !FX().owns(el) &&
        !X2().owns(el) && !S.Mover.has3D(el) && css(el).display !== 'inline' && css(el).display !== 'contents' &&
        (!!el.textContent.trim() || !!el.querySelector('img,svg,video,canvas,iframe'));
    } catch (e) { return false; }
  };
  const boxBy = (el, f) => all([el], 'resize', x => S.addProps(x, S.Mover.scaleBox(A.S, x, f).decls),
    () => 'Resized with everything in it, to ' + Math.round(f * 100) + '%. ' +
      (touch() ? '' : 'Hold Shift to change only the box.') + S.pastEdge(el)),
      pullBox = (e, el, w0, h0) => drag(e, [el], w0, h0, f => boxBy(el, f));
  const short = (s, n = 16) => {
    s = s.replace(/\s+/g, ' ').trim();
    return s.length > n ? s.slice(0, n - 1) + '\u2026' : s;
  };
  function btn(host, label, tip, fn, icon, key) {
    const b = mk('button');
    b.type = 'button';
    b.innerHTML = (icon || '') + (label ? '<span></span>' : '');
    if (label) b.querySelector('span').textContent = label;
    if (tip) {
      b.setAttribute('data-tip', tip);
      if (!label) b.setAttribute('aria-label', tip.replace(/ \(.*$/, ''));
    }
    if (key) b.dataset.do = key;
    b.addEventListener('click', ev => { ev.stopPropagation(); fn(b); });
    host.appendChild(b);
    return b;
  }
  function openAlign(b) {
    if (!menu.hidden) { menu.hidden = true; return; }
    menu.innerHTML = '';
    const n = multi().length;
    for (const r of [['l', 'Left edges'], ['cx', 'Centres'], ['r', 'Right edges'], null, ['t', 'Top edges'],
      ['cy', 'Middles'], ['b', 'Bottom edges'],
      ...(n > 2 ? [null, ['dx', 'Space evenly across'], ['dy', 'Space evenly down']] : [])]) {
        if (!r) { menu.appendChild(mk('hr')); continue; }
        const x = btn(menu, r[1], '', () => { menu.hidden = true; align(r[0]); }, IC[r[0]]);
        x.setAttribute('role', 'menuitem');
      }
    menu.hidden = false;
    const q = b.getBoundingClientRect();
    menu.style.left = Math.max(6, Math.min(innerWidth - menu.offsetWidth - 6, q.left)) + 'px';
    menu.style.top = (q.bottom + 6 + menu.offsetHeight > innerHeight - 6
        ? Math.max(6, q.top - 6 - menu.offsetHeight) : q.bottom + 6) + 'px';
    menu.querySelector('button').focus();
  }
  function fillBar(l, g) {
    const key = [g, l.length, st.adding].join();
    if (bar.dataset.key === key) return;
    bar.dataset.key = key;
    bar.innerHTML = '';
    if (g)
      btn(bar, 'Ungroup', 'Take the group apart (Ctrl+Shift+G)', ungroup, IC.split, 'ungroup');
    else
      btn(bar, 'Group', 'Keep these together: they move and grow as one (Ctrl+G)', group, IC.group, 'group');
    bar.appendChild(mk('span', '', 'sep'));
    const al = btn(bar, 'Align', 'Line the parts up', openAlign, IC.align, 'align');
    al.setAttribute('aria-haspopup', 'menu');
    btn(bar, '', 'Delete these parts (Del)', () => FX().deleteMulti(), IC.del, 'del');
    if (st.adding) {
      bar.appendChild(mk('span', '', 'sep'));
      btn(bar, 'Done', 'Stop adding parts', () => {
        st.adding = false;
        bar.dataset.key = '';
        draw();
      }, '', 'done');
    }
  }
  function draw() {
    if (!box || !A.doc) return;
    const l = A.mode === 'edit' && A.S ? multi().filter(e => e.isConnected) : [], sg = $('stage'), many = l.length > 1;
    $('selbox').classList.toggle('inmulti', many);
    box.hidden = !many;
    if (hov && many) hov.hidden = true;
    if (!many) {
      bar.hidden = true;
      menu.hidden = true;
      return;
    }
    const g = isGroup(l), r = S.frameToStage((u => ({ left: u.x, top: u.y, width: u.w, height: u.h }))(union(l)));
    Object.assign(box.style, {
      left: r.x - 6 + 'px',
      top: r.y - 6 + 'px',
      width: r.w + 12 + 'px',
      height: r.h +
        12 + 'px'
    });
    box.querySelector('.gt').textContent = g ? 'Group of ' + l.length : l.length + ' parts';
    box.querySelector('.gt').style.top = r.y - 6 < 26 ? '3px' : '';
    if (A.cancelDrag || (A.drag && A.drag.moved)) { bar.hidden = true; return; }
    fillBar(l, g);
    bar.hidden = false;
    spot(r, sg, l);
  }
  function spot(r, sg, l) {
    const w = bar.offsetWidth, h = bar.offsetHeight, W = sg.clientWidth, H = sg.clientHeight,
      o = sg.getBoundingClientRect(), cx = x => Math.max(8, Math.min(W - w - 8, x)),
      f = S.frameToStage({ left: 0, top: 0, width: A.win.innerWidth, height: A.win.innerHeight }),
      x = cx(r.x + r.w / 2 - w / 2),
      no = [$('colours'), $('trust')].filter(e => e &&
          e.getClientRects().length).map(e =>
              e.getBoundingClientRect()).map(
                q => ({ x: q.left - o.left, y: q.top - o.top, r: q.right - o.left, b: q.bottom - o.top }));
    const cost = c => {
      if (c.y < 4 || c.y + h > H - 4) return 1e6;
      let n = 0;
      for (const q of no) if (c.x < q.r && c.x + w > q.x && c.y < q.b && c.y + h > q.y) n += 500;
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 3; j++) {
          const px = (c.x + w * (i + 0.5) / 6 - f.x) / A.scale, py = (c.y + h * (j + 0.5) / 3 - f.y) / A.scale,
            e = A.doc.elementFromPoint(px, py);
          if (e && e !== A.doc.body && [...e.childNodes].some(z => z.nodeType === 3 && z.data.trim()))
            n += l.some(m => m.contains(e)) ? 2 : 1;
        }
      return n;
    };
    let best = null, bn = Infinity;
    for (const y of [r.y - 38 - h, r.y + r.h + 18, f.y - h - 10, f.y + f.h + 10, r.y + r.h - h - 10, 8]) {
      const c = { x, y }, n = cost(c);
      if (n < bn) { bn = n; best = c; }
      if (!n) break;
    }
    bar.style.left = best.x + 'px';
    bar.style.top = Math.max(4, best.y) + 'px';
  }
  function over(e) {
    if (!hov) return;
    const off = () => { hov.hidden = true; };
    if (!e || e.pointerType !== 'mouse' || e.buttons || A.mode !== 'edit' || !A.ready || A.editing || A.drag ||
        A.cancelDrag || !A.S)
      return off();
    if (st.raf) return;
    const x = e.clientX, y = e.clientY, ev = { ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey },
      tg = e.target;
    st.raf = requestAnimationFrame(() => {
      st.raf = 0;
      try {
        let t = tg && tg.nodeType === 1 && tg.isConnected ? S.pickQuiet(tg, x, y) : null;
        const po = st.pieceOf;
        if (t) t = pick(t, ev);
        const run = t ? S.lo().at(Object.assign({ clientX: x, clientY: y }, ev), t) : null;
        st.pieceOf = po;
        const deep = ev.ctrlKey || ev.metaKey || ev.altKey, m = t && !deep && !run && st.inside !== gid(t)
          ? members(t) : null, l = m || (t ? [t] : []);
        if (!l.length || S.slidesIn(l[0])[1] || S.slideBox(l[0]) ||
            (run ? S.lo().is(run) : l.length === 1 && l[0] === A.sel && S.lo().is(null)) || multi().includes(l[0]))
          return off();
        const u = run ? R(S.lo().rangeOf(run)) : union(l),
          r = S.frameToStage({ left: u.x, top: u.y, width: u.w, height: u.h });
        Object.assign(hov.style,
          { left: r.x - 1 + 'px', top: r.y - 1 + 'px', width: r.w + 2 + 'px', height: r.h + 2 + 'px' });
        hov.hidden = false;
      } catch (z) { off(); }
    });
  }
  function rows(el) {
    const L = [], w = whole(el), m = members(el), LO = S.lo(), run = LO.cur(), all = () => {
      st.pieceOf = null;
      LO.clear();
      S.select(w);
    };
    if (m) L.push(['Select the group', '', () => { st.inside = null; FX().setMulti(m); }, false, '']);
    if (w !== el || run)
      L.push(['Select the whole: ' + short(w.textContent), '', all, false, '']);
    else {
      const p = [...pieces(el).map(x => [x, x.textContent, () => { st.pieceOf = el; S.select(x); }]),
        ...LO.list(el).map(r => [r.node, r.text, () => LO.set(r), r.so])].sort((a, b) => a[0] === b[0]
            ? a[3] - b[3] : a[0].compareDocumentPosition(b[0]) & 4 ? -1 : 1);
      if (p.length <= 4)
        for (const x of p) L.push(['Select only: ' + short(x[1]), 'Ctrl+click', x[2], false, '']);
    }
    const up = w.parentElement;
    if (up && up !== A.doc.body && !S.slidesIn(up)[0] && !S.slidesIn(el)[1])
      L.push(['Select the box around it', 'Alt+Up', () => S.select(up), false, '']);
    if (!S.slidesIn(el)[1])
      L.push(['Select more parts...', 'Shift+click', () => {
        S.select(el);
        st.adding = true;
        S.drawSel();
        say('Click or tap the other parts to add them. Click the empty slide to stop.');
      }, false, '']);
    return L;
  }
  function key(e) {
    const m = e.ctrlKey || e.metaKey;
    if (m && !e.altKey && (e.key === 'g' || e.key === 'G')) {
      if (!e.repeat && e.type !== 'keyup') e.shiftKey ? ungroup() : group();
      return true;
    }
    if (e.key === 'Escape') {
      if (st.adding) { st.adding = false; bar.dataset.key = ''; }
      st.inside = null;
      st.pieceOf = null;
    }
    return false;
  }
  make();
  return {
    rows,
    pick,
    whole,
    lives,
    typing,
    pieces,
    members,
    press,
    enter,
    expand,
    group,
    ungroup,
    duplicate,
    align,
    scaleAll,
    scalesBox,
    boxBy,
    pullBox,
    draw,
    over,
    key,
    st,
    isGroup,
    reset() {
      st.adding = false;
      st.inside = null;
      st.pieceOf = null;
      if (hov) hov.hidden = true;
    }
  };
}
