// The colour strip and colour panel.
import * as C from './colours.js';

export function colourPanel(S) {
  const { A, P, $ } = S;
  const st = {
    scope: 'slide',
    key: '',
    open: null,
    snaps: [],
    checks: [],
    scanFor: null,
    scan: null,
    normDoc: null,
    norm: null,
    prev: null,
    timer: 0,
    entries: [],
    left: null,
    busy: false
  };
  const strip = $('colours'), row = $('colRow'), pop = $('colPop'), hi = $('colHi'), allBar = $('colAll');
  const hexOfC = c => C.hexOf(C.baseOf(c).k);
  const kOfHex = h => {
    const m = /^#?([0-9a-f]{6})$/i.exec(h.trim()) || /^#?([0-9a-f]{3})$/i.exec(h.trim());
    if (!m) return null;
    let x = m[1];
    if (x.length === 3) x = x.replace(/./g, c => c + c);
    return [0, 2, 4].map(i => parseInt(x.slice(i, i + 2), 16)).join(',');
  };
  const esc = S.escHtml;
  function scan() {
    if (st.scanFor !== A.S) {
      st.scanFor = A.S;
      st.scan = C.scanSource(A.S);
      st.snaps = [];
      st.checks = [];
    }
    if (st.normDoc !== A.doc) { st.normDoc = A.doc; st.norm = C.makeNorm(A.doc); }
    return st.scan;
  }
  const idOf = el => {
    if (!el || !el.getAttribute) return null;
    if (el.getAttribute('data-ds-s')) return null;
    const v = el.getAttribute('data-ds');
    return v == null ? null : +v;
  };
  const srcText = n => A.S.node(n).children.filter(c => c.t === 't').map(c => c.value).join('');
  function edits() {
    const h = A.S.history;
    for (let i = st.snaps.length - 1; i >= 0; i--) {
      const x =
        st.snaps[i];
      if (h[x.len - 1] === x.entry) return x.edits;
    }
    return new Map();
  }
  function sync() {
    const sc = scan();
    C.syncEdits(sc, edits(), st.norm);
    return sc;
  }
  function compute() {
    const hd = A.det && A.det.mode === 'headings';
    let slide = S.curSlideEl();
    if (slide && hd) slide = slide.parentElement || slide;
    if (!slide) return null;
    const sc = sync(), sw = C.slideColors(A.doc, slide, sc, idOf, st.norm), G = C.groupSwatches(sw);
    const h = A.S.history, made = new Set(st.snaps.filter(x => h[x.len - 1] === x.entry).map(x => x.to));
    const scriptOnly = g => !g.sites.length && !made.has(g.k) &&
      g.members.every(m => m.uses.every(u => u.outer || idOf(u.el) == null));
    const solids = [], script = [];
    for (const g of G.solids) (scriptOnly(g) ? script : solids).push(g);
    const quiet = g => g.effectOnly || g.alphas.every(a => a !== 'fade' && a < 0.1);
    solids.sort((a, b) => (quiet(a) - quiet(b)) || b.uses - a.uses);
    const grads = G.grads.filter(s => s.sites.length ||
        s.uses.some(u => !u.outer && idOf(u.el) != null)).sort((a, b) => b.uses.length - a.uses.length);
    const sgrads = G.grads.filter(s => !grads.includes(s));
    return {
      slide,
      hd,
      sc,
      solids,
      grads,
      script,
      sgrads,
      n: script.reduce((s, g) => s + g.uses, 0) +
        sgrads.reduce((s, g) => s + g.uses.length, 0)
    };
  }
  function show(on) {
    const was = !strip.hidden;
    strip.hidden = !on;
    if (!on) {
      close();
      clearHi();
      hideOffer();
    }
    if (on) A.colRoom = strip.offsetHeight + 12;
    if (was !== on) { A.colH = on ? strip.offsetHeight + 12 : 0; S.layout(); }
  }
  function update(force) {
    clearTimeout(st.timer);
    if (st.offer && offerStale()) hideOffer();
    if (!okNow()) {
      st.pending = false;
      if (!A.baking) { show(false); st.key = ''; }
      return;
    }
    const k = keyNow();
    ring();
    if (!force && k === st.key) { if (!st.inDraw) st.pending = false; return; }
    st.pending = true;
    st.timer = setTimeout(() => draw(k), 120);
  }
  const okNow = () => !!(A.S && A.ready && A.mode === 'edit' && A.doc && !A.drawLoop && !A.covered &&
      !A.detecting && !A.baking && A.det && A.det.count);
  const theme = () => document.documentElement.getAttribute('data-theme') || 'light';
  const keyNow = () => [A.gen, A.cur, A.hist.length, A.redo.length, A.loads, theme()].join('|');
  const redraw = () => {
    clearTimeout(st.timer);
    st.pending = true;
    return draw(keyNow());
  };
  async function draw(k) {
    st.inDraw = (st.inDraw || 0) + 1;
    try { return await drawNow(k); } finally { st.inDraw--; }
  }
  async function drawNow(k) {
    const seq = st.seq = (st.seq || 0) + 1;
    try { await A.win.DSFind.settle({ maxMs: 1200 }); } catch (e) { }
    if (seq !== st.seq) return;
    if (!okNow()) {
      st.pending = false;
      if (!A.baking) { show(false); st.key = ''; }
      return;
    }
    let d = null;
    try { d = compute(); } catch (e) { d = null; st.err = String(e && e.message || e); }
    st.key = k;
    st.data = d;
    st.drawn = (st.drawn || 0) + 1;
    st.pending = false;
    if (!d || (!d.solids.length && !d.grads.length && !d.script.length && !d.sgrads.length)) {
      row.innerHTML = '';
      st.entries = [];
      show(false);
      return;
    }
    const fk = strip.contains(document.activeElement) && document.activeElement.dataset
      ? document.activeElement.dataset.k : null;
    clearHi();
    const sx = row.scrollLeft;
    row.innerHTML = '';
    st.entries = [];
    const add = (cls, label, tip, fn, paint) => {
      const b = document.createElement('button');
      b.className = 'cdot ' + cls;
      b.type = 'button';
      b.setAttribute('role', 'listitem');
      b.setAttribute('aria-label', label);
      b.dataset.tip = tip;
      if (paint) b.style.setProperty('--c', paint);
      b.addEventListener('click', () => fn(b));
      b.addEventListener('mouseenter', () => hilite(b._g));
      b.addEventListener('mouseleave', clearHi);
      b.addEventListener('focus', () => { hilite(b._g); b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
      b.addEventListener('blur', clearHi);
      row.appendChild(b);
      st.entries.push(b);
      return b;
    };
    for (const g of d.solids) {
      const hx = C.hexOf(g.k), see = g.alphas.every(a => a !== 'fade' && a < 1);
      const b = add('solid' + (see ? ' see' : ''), 'Colour ' + hx + ', ' + S.plural(g.uses, 'place'), hx + ', ' +
          S.plural(g.uses, 'place') + ' on this slide', b => openFor(b, 'solid', g.k), see ? 'rgba(' +
          C.rgbOf(g.k) + ',' + Math.max(...g.alphas) + ')' : 'rgb(' + C.rgbOf(g.k) + ')');
      b._g = g;
      b.dataset.k = g.k;
      b.dataset.rgb = C.rgbOf(g.k);
    }
    if (d.grads.length && d.solids.length) {
      const s = document.createElement('span');
      s.className = 'chair';
      s.setAttribute('aria-hidden', 'true');
      row.appendChild(s);
    }
    d.grads.forEach((g, i) => {
      const b = add('grad', 'Gradient ' + (i + 1) + ', ' + S.plural(g.uses.length, 'place'), 'Gradient, ' +
          S.plural(g.uses.length, 'place') + ' on this slide', b => openFor(b, 'grad', g.c), g.c);
      b._g = g;
      b.dataset.k = g.c;
    });
    if (d.n) {
      const b = add('script', "Colours drawn by the deck's script (" + d.n + '), ask AI',
        "Drawn by the deck's script (" + d.n + '). Ask AI', () => askScript(), null);
      b.innerHTML = '<span class="dia" aria-hidden="true"></span><span>Script (' + d.n + ')</span>';
      b._g = { script: true, members: d.script, grads: d.sgrads };
    }
    row.scrollLeft = sx;
    show(true);
    ring();
    if (fk) {
      const f = st.entries.find(x => x.dataset.k === fk);
      if (f) f.focus({ preventScroll: true });
    }
    if (st.open && st.open.cur !== A.cur) close();
    if (st.open) {
      let b = st.entries.find(x => x.dataset.k === st.open.k);
      if (!b && st.open.kind === 'grad')
        b = st.entries.filter(x => x.classList.contains('grad'))[st.open.idx];
      if (b) { st.open.k = b.dataset.k; render(b); } else close();
    }
  }
  function usesOf(g) {
    if (!g) return [];
    if (g.script)
      return [...g.members.flatMap(m => m.members.flatMap(x => x.uses)), ...g.grads.flatMap(x => x.uses)];
    return g.members ? g.members.flatMap(m => m.uses) : g.uses;
  }
  function hilite(g) {
    clearHi();
    if (!g || !A.doc) return;
    const seen = new Set();
    if (usesOf(g).some(u => u.outer)) {
      const sl = S.curSlideEl && S.curSlideEl(), r = sl && sl.isConnected ? sl.getBoundingClientRect()
        : { left: 0, top: 0, width: S.FRAME_W, height: S.FRAME_H, x: 0, y: 0 };
      const p = S.frameToStage(r), b = document.createElement('i');
      b.className = 'back';
      Object.assign(b.style, {
        left: p.x - 1.5 + 'px',
        top: p.y - 1.5 + 'px',
        width: p.w + 3 + 'px',
        height: p.h +
          3 + 'px'
      });
      hi.appendChild(b);
    }
    for (const u of usesOf(g)) {
      if (u.outer || seen.has(u.el) || seen.size > 200) continue;
      seen.add(u.el);
      const r = u.el.getBoundingClientRect();
      if (!r.width && !r.height) continue;
      const p = S.frameToStage(r), b = document.createElement('i');
      Object.assign(b.style, {
        left: p.x - 1.5 + 'px',
        top: p.y - 1.5 + 'px',
        width: p.w + 3 + 'px',
        height: p.h +
          3 + 'px'
      });
      hi.appendChild(b);
    }
  }
  function backdropHidden(g) {
    if (!A.doc || !usesOf(g).some(u => u.outer)) return false;
    let seen = 0, n = 0;
    try {
      const W = A.win.innerWidth, H = A.win.innerHeight;
      for (let i = 1; i < 6; i++)
        for (let j = 1; j < 4; j++) {
          n++;
          for (const e of A.doc.elementsFromPoint(W * i / 6, H * j / 4)) {
            const cs = A.win.getComputedStyle(e);
            if (cs.backgroundImage !== 'none' ||
                !/^(transparent|rgba\(.*, 0\))$/.test(cs.backgroundColor)) {
                  if (e === A.doc.body ||
                      e === A.doc.documentElement)
                    seen++;
                  break;
                }
          }
        }
    }
      catch (e) { return false; }
    return n > 0 && seen <= 1;
  }
  function clearHi() { hi.textContent = ''; }
  function ring() {
    for (const b of st.entries) {
      const on = !!A.sel && usesOf(b._g).some(u => !u.outer && A.sel.contains(u.el));
      b.classList.toggle('used', on);
    }
  }
  function openFor(btn, kind, k) {
    if (st.open && st.open.k === k && !pop.hidden) { close(true); return; }
    if (st.open) close();
    if (st.scope === 'deck' && !(st.scopeFor && st.scopeFor.k === k && st.scopeFor.cur === A.cur))
      st.scope = 'slide';
    st.open = {
      kind,
      k,
      stop: 0,
      cur: A.cur,
      idx: st.entries.filter(x => x.classList.contains(kind)).indexOf(btn),
      left: null
    };
    render(btn);
    const f = pop.querySelector(kind === 'grad' ? '.gstop' : '#colHex');
    if (f) f.focus();
  }
  function close(back) {
    if (st.prev) {
      st.prev.undo();
      st.prev = null;
      sync();
    }
    const was = st.open;
    st.open = null;
    pop.hidden = true;
    for (const b of st.entries) b.setAttribute('aria-expanded', 'false');
    if (back && was) { const b = st.entries.find(x => x.dataset.k === was.k); if (b) b.focus(); }
  }
  function placeCount(sc, k) {
    let n = 0;
    for (const s of sc.sites) if (s.c && C.baseOf(s.c).k === k && C.baseOf(s.c).a > 0) n++;
    return n;
  }
  function render(btn) {
    const o = st.open, d = st.data, g = btn._g;
    if (!o || !d || !g) return;
    for (const b of st.entries) b.setAttribute('aria-expanded', b === btn ? 'true' : 'false');
    const copy = d.hd || idOf(d.slide) == null, scripted = !d.hd && copy &&
      !(d.slide.getAttribute && d.slide.getAttribute('data-ds-s')), sc = d.sc, h = [];
    let cur, nSlide, nDeck, notes = [];
    if (o.kind === 'solid') {
      cur = C.hexOf(g.k);
      nSlide = g.uses;
      nDeck = placeCount(sc, g.k);
      const vars = [...new Set(g.sites.map(i => sc.sites[i]).filter(s => s.prop.startsWith('--')).map(s => s.prop))];
      const roles = Object.entries(g.roles).map(([r, n]) => r === 'fill' ? 'fills' : r === 'line' ? 'lines'
          : r === 'shadow' ? 'shadows' : r === 'text' ? 'text' : r === 'gradient' ? 'gradient stops' : r);
      const fades = g.alphas.filter(a => a === 'fade').length ? g.members.filter(m => m.grad).length : 0;
      h.push('<div class="chead2"><b class="hex">' + cur + '</b>' +
          (vars.length ? '<span class="muted small"> named ' + esc(vars.slice(0, 2).join(', ')) +
              ' in the deck</span>' : '') + '</div>');
      h.push('<p class="small muted cuse">' + S.plural(nSlide, 'place') + ' on this slide: ' +
          esc(roles.join(', ')) + (fades ? ', ' + S.plural(fades, 'fade') : '') + '</p>');
      if (g.alphas.length > 1 || fades)
        notes.push('Lighter, see-through versions of this colour change with it.');
      if (g.members.some(m => m.uses.some(u => u.outer)))
        notes.push('This is the backdrop behind every slide. For this slide only, the slide gets its own background.');
    } else {
      const stops = g.grad;
      o.stop = Math.min(o.stop, stops.length - 1);
      cur = hexOfC(stops[o.stop]);
      nSlide = g.uses.length;
      nDeck = g.sites.length;
      h.push('<div class="chead2"><b>Gradient</b><span class="muted small"> ' + S.plural(stops.length, 'stop') +
          '</span></div>');
      h.push('<div class="gbar" style="background-image:' +
          esc(g.c.replace(/^(repeating-)?(radial|conic)-gradient\([^,]*,?/,
            'linear-gradient(90deg,').replace(
              /^(repeating-)?linear-gradient\((to [a-z ]+|[-\d.]+(deg|turn|rad|grad)),/,
              'linear-gradient(90deg,')) + '"></div>');
      h.push('<div class="gstops" role="group" aria-label="Stops">' +
          stops.map((c, i) => '<button type="button" class="gstop' + (i === o.stop ? ' on' : '') + '" data-i="' +
              i + '" aria-pressed="' + (i === o.stop) + '" aria-label="Stop ' + (i + 1) + ', ' + hexOfC(c) +
              '" style="--c:' + esc(c) + '"></button>').join('') + '</div>');
      const same = d.solids.findIndex(x => x.k === C.baseOf(stops[o.stop]).k);
      if (same >= 0)
        notes.push('Stop ' + (o.stop + 1) + ' is the same colour as circle ' + (same + 1) +
            '. Change that circle to change both.');
    }
    h.push('<div class="cpick"><label class="cbig" data-tip="Open the colour picker"><input type="color" id="colPick" value="' +
        cur + '" aria-label="Pick a colour"></label><input type="text" id="colHex" value="' + cur +
        '" maxlength="7" spellcheck="false" aria-label="Hex colour" autocomplete="off"></div>');
    const noDeck = !nDeck;
    if (noDeck && st.scope === 'deck' && !copy) st.scope = 'slide';
    h.push('<div class="seg cscope" role="radiogroup" aria-label="Where to change it"><button type="button" role="radio" id="colSlide" aria-checked="' +
        (!copy && st.scope === 'slide') + '"' + (copy ? ' disabled' : '') + '>This slide, ' +
        S.plural(nSlide, 'place') + '</button><button type="button" role="radio" id="colDeck" aria-checked="' +
        (!noDeck && (copy || st.scope === 'deck')) + '"' + (noDeck ? ' disabled' : '') + '>Whole deck, ' +
        S.plural(nDeck, 'place') + ' in the file</button></div>');
    if (copy)
      notes.push(d.hd ? 'LastPixel splits this document at its headings, so a slide has no box of its own. Whole deck changes the colour where the file sets it.'
          : scripted ? 'This slide is made by the deck\'s script, so the file has no tag for it. Whole deck changes the colour where the file sets it.'
          : 'This slide is a copy that is not baked yet. Bake first to change it on its own; Whole deck works now.');
    const mine = o.kind === 'solid' && st.snaps.some(x => A.S.history[x.len - 1] === x.entry && x.to === g.k);
    if (noDeck)
      notes.push(mine ? 'Whole deck is off: you set this colour on this slide only, so the rest of the file does not have it. To use it everywhere, press Apply to all slides right after a change, or undo and choose Whole deck first.'
          : 'Whole deck is off: the file does not set this colour anywhere (the deck\'s script or the browser draws it), so there is nothing in the file to change for every slide.' +
          (copy ? ' Ask AI to change it.' : ' This slide can still change it here.'));
    if (o.left) notes.push(o.left.text);
    if (notes.length)
      h.push('<ul class="cnotes small">' +
          notes.map(n => '<li><span class="dia" aria-hidden="true"></span>' + esc(n) + '</li>').join('') + '</ul>');
    if (o.left && o.left.ask)
      h.push('<div class="row"><button type="button" id="colAsk">Ask AI</button></div>');
    h.push('<button type="button" class="tb cx" id="colClose" aria-label="Close" data-tip="Close (Esc). The change stays.">' +
        '<svg><use href="#i-close"/></svg></button>');
    const fid = pop.contains(document.activeElement) && document.activeElement.id, fst = document.activeElement &&
      document.activeElement.classList && document.activeElement.classList.contains('gstop')
      ? document.activeElement.dataset.i : null;
    pop.innerHTML = h.join('');
    pop.hidden = false;
    if (fid && pop.querySelector('#' + fid))
      pop.querySelector('#' + fid).focus();
    else if (fst != null && pop.querySelector('.gstop[data-i="' + fst + '"]'))
      pop.querySelector('.gstop[data-i="' + fst + '"]').focus();
    place(btn);
    wire(btn);
  }
  function place(btn) {
    const sr = $('stage').getBoundingClientRect(), br = btn.getBoundingClientRect(),
      pr = pop.getBoundingClientRect(), W = sr.width, sx = strip.getBoundingClientRect();
    let x = br.left + br.width / 2 - sr.left - pr.width / 2;
    x = Math.max(8, Math.min(W - pr.width - 8, x));
    pop.style.left = Math.round(x) + 'px';
    pop.style.top = Math.max(8,
      Math.round(sx.top - sr.top - pr.height - 8 - (allBar && !allBar.hidden ? allBar.offsetHeight + 8 : 0))) + 'px';
  }
  function wire(btn) {
    const pick = pop.querySelector('#colPick'), hex = pop.querySelector('#colHex');
    let raf = 0, want = null;
    pick.addEventListener('input', () => {
      want = pick.value;
      hex.value = pick.value;
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; preview(want); });
    });
    pick.addEventListener('change', () => {
      cancelAnimationFrame(raf);
      raf = 0;
      commit(pick.value);
    });
    hex.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const k = kOfHex(hex.value);
        if (k) commit(C.hexOf(k)); else status('Type a colour as #rrggbb, for example #12ab34.', 'warn');
      }
    });
    hex.addEventListener('change', () => { const k = kOfHex(hex.value); if (k) commit(C.hexOf(k)); });
    for (const b of pop.querySelectorAll('.gstop'))
      b.addEventListener('click', () => {
        st.open.stop = +b.dataset.i;
        render(btn);
        const f = pop.querySelector('.gstop.on');
        if (f) f.focus();
      });
    pop.querySelector('#colSlide').addEventListener('click', () => {
      st.scope = 'slide';
      render(btn);
      pop.querySelector('#colSlide').focus();
    });
    pop.querySelector('#colDeck').addEventListener('click', () => {
      st.scope = 'deck';
      st.scopeFor = { k: st.open && st.open.k, cur: A.cur };
      render(btn);
      pop.querySelector('#colDeck').focus();
    });
    pop.querySelector('#colClose').addEventListener('click', () => close(true));
    const ask = pop.querySelector('#colAsk');
    if (ask) ask.addEventListener('click', () => askLeft());
  }
  const status = (m, k, a) => S.status(m, k, a);
  function target() {
    if (st.force) return st.force.g;
    const o = st.open, b = st.entries.find(x => x.dataset.k === o.k);
    return b && b._g;
  }
  function run(hexTo, live) {
    const o = st.open, g = target(), d = st.data;
    if (!o || !g || !d) return null;
    const to = kOfHex(hexTo);
    if (!to) return null;
    const scope = d.hd || idOf(d.slide) == null ? 'deck' : st.force ? st.force.scope : st.scope;
    const env = { doc: A.doc, slide: d.slide, scan: sync(), idOf, norm: st.norm, srcText, edits: new Map(edits()) };
    const r = o.kind === 'solid' ? C.guarded('color', env, g, scope, to) : C.guarded('stop', env, g, o.stop, scope, to);
    r.env = env;
    r.scope = scope;
    r.to = to;
    r.g = g;
    return r;
  }
  function preview(hexTo) {
    if (st.busy || !st.open) return;
    if (st.prev) { st.prev.undo(); st.prev = null; }
    const r = run(hexTo, true);
    if (r) st.prev = r.ops.length ? r.live : null;
    sync();
  }
  function commit(hexTo) {
    if (st.busy || !st.open) return;
    st.busy = true;
    try {
      if (st.prev) {
        st.prev.undo();
        st.prev = null;
        sync();
      }
      const o = st.open, g0 = target();
      if (!g0) return;
      if (o.kind === 'solid' && C.hexOf(g0.k) === hexTo.toLowerCase()) return;
      if (o.kind === 'grad' && hexOfC(g0.grad[o.stop]) === hexTo.toLowerCase()) return;
      const r = run(hexTo);
      if (!r) return;
      const words = o.kind === 'solid' ? C.hexOf(g0.k) : 'gradient stop ' + (o.stop + 1);
      if (!r.ops.length) {
        sync();
        const why = r.rolledBack
          ? 'Nothing was changed: the slide would look the same (the colour is painted where LastPixel cannot reach, such as a ::before with its own colour or a part made by a script).'
          : r.left && r.left.length
          ? 'Nothing was changed: on this slide the colour is painted by the deck\'s script or by its stylesheet on top of a part.'
          : 'Nothing was changed.';
        o.left = {
          text: why + (r.scope === 'slide' ? ' Whole deck may reach it, or ask AI.' : ' Ask AI.'),
          ask: true,
          r,
          words
        };
        st.lastLeft = o.left;
        status(why, 'warn', [['Ask AI', () => askLeft()]]);
        A.lastColour = { refused: true, rolledBack: r.rolledBack || 0, left: r.left.length, scope: r.scope };
        redraw();
        return;
      }
      const ops = r.ops, live = r.live;
      const res = S.act(o.kind === 'solid' ? 'Colour ' + words + ' to ' + hexTo : 'Gradient stop to ' + hexTo, () => {
        for (const op of ops) {
          if (op.op === 'css')
            A.S.setText(op.node, 0, C.cssText(srcText(op.node), op.reps));
          else if (op.op === 'style')
            A.S.setStyle(op.id, op.prop, op.value);
          else
            A.S.setAttr(op.id, op.name, op.value);
        }
      }, { undo: () => { live.undo(); }, redo: () => { live.redo(); }, x: { allTiles: r.scope === 'deck' } });
      if (!res.n) {
        live.undo();
        sync();
        status('Nothing to change: the file already has this colour there.');
        return;
      }
      const h = A.S.history;
      st.snaps.push({ len: h.length, entry: h[h.length - 1], edits: r.env.edits, to: r.to });
      const oldK = o.kind === 'solid' ? g0.k : C.baseOf(g0.grad[o.stop]).k;
      const items = [];
      for (const u of usesOf(r.g)) {
        const id = idOf(u.el);
        if (u.outer || id == null) continue;
        items.push({ id, el: u.el, prop: u.prop, pseudo: u.pseudo || null });
        if (items.length > 60) break;
      }
      st.checks.push({ len: h.length, entry: h[h.length - 1], oldK, items, slide: A.cur });
      const left = r.left.filter(u => !u.outer || r.scope === 'deck');
      if (left.length) {
        const why = (left.some(u => u.id == null) ? S.plural(left.filter(u => u.id == null).length, 'place') +
            ' on this slide ' + (left.filter(u => u.id == null).length === 1 ? 'is' : 'are') +
            ' drawn by the deck\'s script. ' : '') +
            (left.some(u => u.id != null && u.pseudo)
                ? S.plural(left.filter(u => u.id != null && u.pseudo).length, 'place') + ' ' +
                (left.filter(u => u.id != null && u.pseudo).length === 1 ? 'is' : 'are') +
                ' drawn by the deck\'s stylesheet on top of a part (not the part itself). ' : '') +
                (left.some(u => u.id != null && !u.pseudo)
                    ? S.plural(left.filter(u => u.id != null && !u.pseudo).length, 'place') +
                    ' kept the old colour. ' : '') +
                    (r.scope === 'slide' ? 'Whole deck may change them; AI can too.' : 'AI can change them.');
        o.left = { text: why, ask: true, r, words, hexTo };
      }
      else
        o.left = null;
      if (o.kind === 'solid') o.k = r.to;
      const hidBack = backdropHidden(r.g);
      let others = 0;
      if (r.scope === 'deck' && o.kind === 'solid' && !(st.data && st.data.hd) && A.det && A.det.count <= 60) {
        try {
          const sc2 = sync();
          for (let j = 0; j < A.det.count; j++) {
            if (j === A.cur) continue;
            const el = A.win.DSFind.slideEl(j);
            if (!el || !el.isConnected || el === r.env.slide) continue;
            if (C.slideColors(A.doc, el, sc2, idOf, st.norm).some(s => !s.grad && C.baseOf(s.c).k === oldK &&
                C.baseOf(s.c).a > 0 && s.uses.some(u => !u.outer)))
              others++;
          }
        } catch (e) { others = 0; }
      }
      st.lastLeft = o.left;
      A.lastColour = {
        ok: true,
        ops: ops.length,
        scope: r.scope,
        left: left.length,
        cover: !!r.cover,
        backdropHidden: hidBack,
        others
      };
      status((r.scope === 'deck' ? 'Changed in the whole deck: ' : 'Changed on this slide: ') + words +
          ' is now ' + hexTo + '.' +
          (left.length ? ' ' + S.plural(left.length, 'place') + ' kept the old colour.' : '') +
          (others ? ' ' + S.plural(others, 'other slide') + ' still ' + (others === 1 ? 'shows' : 'show') + ' ' +
              words + ' in places the file does not set (drawn by the browser or the deck\'s script); AI can change those.'
              : '') + (hidBack
                  ? ' The slide covers this backdrop, so it shows only at the slide\'s edges; the slide\'s own colour is another circle.'
                  : '') + ' Ctrl+Z undoes it.', left.length ? 'warn' : 'ok', left.length
                  ? [['Ask AI', () => askLeft()]] : []);
      if (r.scope === 'deck')
        for (let i = 0; i < (A.det ? A.det.count : 0); i++)
          if (i !== A.cur) S.thumbRefresh(i, 'after a colour change', 600);
      hideOffer();
      if (r.scope === 'slide' && !st.force) offerAll(o, g0, hexTo, words);
      redraw();
    } finally { st.busy = false; }
  }
  function offerAll(o, g0, hexTo, words) {
    if (!allBar || !A.det || A.det.count < 2 || !st.data || st.data.hd) return;
    const sc = sync(), solid = o.kind === 'solid', oldC = solid ? null : g0.grad[o.stop];
    const rest = solid ? placeCount(sc, g0.k) : g0.sites.filter(i => sc.sites[i] && sc.sites[i].c === oldC).length;
    if (!rest) return;
    st.offer = {
      kind: o.kind,
      k: solid ? g0.k : null,
      c: solid ? null : g0.c,
      stop: o.stop,
      idx: o.idx,
      hexTo,
      words,
      cur: A.cur,
      gen: A.gen,
      h: A.hist[A.hist.length - 1],
      rest
    };
    allBar.querySelector('.cdot').style.setProperty('--c', hexTo);
    $('colAllQ').textContent = 'Changed on slide ' + (A.cur + 1) + '. Use ' + hexTo + ' on all ' + A.det.count +
      ' slides?';
    allBar.hidden = false;
    requestAnimationFrame(() => { if (st.offer) allBar.classList.add('on'); rerender(); });
    armOffer();
  }
  function armOffer() {
    clearTimeout(st.offerT);
    st.offerT = setTimeout(() => {
      if (st.offer && (allBar.matches(':hover') || allBar.contains(document.activeElement)))
        armOffer();
      else
        hideOffer();
    }, 15000);
  }
  function hideOffer() {
    clearTimeout(st.offerT);
    if (!allBar || (!st.offer && allBar.hidden)) return;
    st.offer = null;
    allBar.classList.remove('on');
    allBar.hidden = true;
    if (st.open) { const b = st.entries.find(x => x.dataset.k === st.open.k); if (b) place(b); }
  }
  const offerStale = () => {
    const of = st.offer;
    return !!of && (of.cur !== A.cur || of.gen !== A.gen || A.hist[A.hist.length - 1] !== of.h || A.mode !== 'edit');
  };
  function applyAll() {
    const of = st.offer;
    if (!of || st.busy) return;
    const stale = offerStale();
    hideOffer();
    if (stale || !okNow()) {
      status('Not applied to all slides: that colour change is no longer the last edit.', 'warn');
      return { refused: 'stale' };
    }
    const wasOpen = !!st.open && !pop.hidden;
    if (st.prev) { st.prev.undo(); st.prev = null; }
    const keep = () => {
      S.redo();
      sync();
      redraw();
    };
    S.undo();
    if (A.hist[A.hist.length - 1] === of.h) return { refused: 'busy' };
    C.finishTransitions(A.doc);
    sync();
    let d = null;
    try { d = compute(); } catch (e) { d = null; }
    const g = d && (of.kind === 'solid' ? d.solids.find(x => x.k === of.k) : d.grads.find(x => x.c === of.c));
    if (!g) {
      keep();
      status('Not applied to all slides: LastPixel could not find the old colour again. Slide ' + (A.cur + 1) +
          ' keeps the change.', 'warn');
      return { refused: 'gone' };
    }
    const open0 = st.open, n0 = A.hist.length;
    st.data = d;
    st.force = { g, scope: 'deck' };
    st.open = {
      kind: of.kind,
      k: of.kind === 'solid' ? of.k : of.c,
      stop: of.stop,
      cur: A.cur,
      idx: of.idx,
      left: null
    };
    try { commit(of.hexTo); } finally { st.force = null; }
    if (A.hist.length === n0) {
      st.open = open0;
      keep();
      status('Not applied to all slides: the file does not set this colour in a place LastPixel can change for every slide. Slide ' +
          (A.cur + 1) + ' keeps the change; AI can do the rest.', 'warn',
        [['Ask AI', () => S.ask('Change the colour ' + of.words + ' to ' + of.hexTo +
            ' on every slide of the deck (LastPixel changed it on slide ' + (A.cur + 1) + ' only).')]]);
      return { refused: 'nothing' };
    }
    if (!wasOpen) st.open = null;
    A.lastColour = Object.assign(A.lastColour || {}, { appliedAll: true });
    return { ok: true };
  }
  if (allBar) {
    $('colAllYes').addEventListener('click', () => applyAll());
    $('colAllNo').addEventListener('click', () => { hideOffer(); status('Kept on this slide only.'); });
    allBar.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        hideOffer();
      } else if (/^(Arrow\w+|Delete|Backspace|PageUp|PageDown)$/.test(e.key)) e.stopPropagation();
    });
    allBar.addEventListener('pointerenter', armOffer);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && st.offer && !st.open && $('modal').hidden && !document.getElementById('pz')) {
        e.preventDefault();
        e.stopPropagation();
        hideOffer();
      }
    }, true);
  }
  function sels(us) {
    const out = [];
    for (const u of us) {
      const el = u.el || (u.id != null && C.liveEl(A.doc, u.id));
      let s = el ? el.localName + (el.id ? '#' + el.id : '') +
        (el.classList && el.classList.length ? '.' + [...el.classList].slice(0, 3).join('.') : '') : (u.tag || 'part');
      if (u.pseudo) s += u.pseudo;
      if (!out.includes(s)) out.push(s);
      if (out.length > 8) break;
    }
    return out.join(', ');
  }
  function askLeft() {
    const L = st.open && st.open.left || st.lastLeft;
    if (!L) return;
    st.lastLeft = L;
    const us = (L.r && L.r.left) || [];
    S.ask('On slide ' + (A.cur + 1) + ', change the colour ' + L.words + (L.hexTo ? ' to ' + L.hexTo : '') +
        ' where LastPixel could not: ' + (sels(us) || 'parts drawn by the deck\'s script') +
        (us.some(u => u.id == null) ? ' (made by the deck\'s script, so the colour is set in its <script>)' : '') +
        '.');
  }
  function askScript() {
    const d = st.data;
    if (!d) return;
    const cols = [...d.script.map(g => C.hexOf(g.k)), ...d.sgrads.map(g => 'a gradient')].slice(0, 12);
    S.ask('On slide ' + (A.cur + 1) +
        ', these colours are drawn by the deck\'s script (no tag or rule in the file LastPixel can change): ' +
        cols.join(', ') + '. Please change them in the script to: (say which colours).');
  }
  async function bakeCheck(txt, sm, patches) {
    const h = A.S.history, alive = st.checks.filter(c => h[c.len - 1] === c.entry);
    if (!alive.length) return null;
    const val = (el, p, ps) => el.ownerDocument.defaultView.getComputedStyle(el, ps).getPropertyValue(p);
    const bases = v => new Set(
      (v.match(/(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\((?:[^()]|\([^()]*\))*\)/g) ||
          []).map(c => C.baseOf(c)).filter(b => b.a > 0).map(b => b.k));
    const items = [];
    for (const c of alive)
      for (const it of c.items) {
        const el = it.el && it.el.isConnected && it.el.ownerDocument === A.doc ? it.el : C.liveEl(A.doc, it.id);
        if (!el || !el.ownerDocument.defaultView) continue;
        const lv = bases(val(el, it.prop, it.pseudo));
        items.push({ ...it, oldK: c.oldK, liveHas: lv.has(c.oldK), slide: c.slide });
      }
    const want = items.filter(x => !x.liveHas);
    if (!want.length) return { ok: 0, bad: [] };
    const byStart = new Map();
    for (const n of sm.nodes) if (!n.implied && !byStart.has(n.start)) byStart.set(n.start, n);
    const pt = patches || A.S.patches(), ids = new Map();
    for (const x of want) {
      if (ids.has(x.id)) continue;
      const o = A.S.node(x.id);
      let sh = 0;
      for (const p of pt) if (p.end <= o.start) sh += p.text.length - (p.end - p.start);
      const n = byStart.get(o.start + sh);
      if (n && n.tag === o.tag) ids.set(x.id, n.id);
    }
    const one = list => new Promise(res => {
      const f = document.createElement('iframe');
      f.setAttribute('sandbox', P.DECK_SANDBOX);
      f.style.cssText = S.HIDDEN_FRAME_CSS;
      f.width = S.FRAME_W;
      f.height = S.FRAME_H;
      f.tabIndex = -1;
      f.setAttribute('aria-hidden', 'true');
      document.body.appendChild(f);
      const to = setTimeout(() => { f.remove(); res(null); }, 12000);
      f.onload = async () => {
        try { await S.hiddenGo(f.contentWindow, list[0].slide); } catch (e) { }
        setTimeout(() => {
          const out = [];
          try {
            for (const x of list) {
              const nid = ids.get(x.id), e = nid != null &&
                f.contentDocument.querySelector('[' + P.STAMP + '="' + nid + '"]');
              out.push(e ? bases(val(e, x.prop, x.pseudo)).has(x.oldK) : null);
            }
          } catch (e) { }
          clearTimeout(to);
          f.remove();
          res(out);
        }, 700);
      };
      f.srcdoc = P.stampedCopy(sm, { shim: true });
    });
    const bySlide = new Map();
    for (const x of want) (bySlide.get(x.slide) || bySlide.set(x.slide, []).get(x.slide)).push(x);
    const order = [], got = [];
    for (const [, list] of [...bySlide].slice(0, 4)) {
      const r = await one(list);
      if (!r) return { ok: 0, bad: [], error: 'the saved deck did not open in time' };
      order.push(...list);
      got.push(...r);
    }
    want.length = 0;
    want.push(...order);
    const bad = want.filter((x, i) => got[i] === true);
    return { ok: want.length - bad.length, bad, unchecked: got.filter(v => v == null).length };
  }
  strip.addEventListener('keydown', e => {
    if (/^(ArrowLeft|ArrowRight|Home|End)$/.test(e.key)) {
      const i = st.entries.indexOf(document.activeElement);
      if (i >= 0) {
        const j = e.key === 'Home' ? 0 : e.key === 'End' ? st.entries.length - 1
          : Math.max(0, Math.min(st.entries.length - 1, i + (e.key === 'ArrowLeft' ? -1 : 1)));
        st.entries[j].focus();
      }
      e.preventDefault();
      e.stopPropagation();
    }
    else if (/^(ArrowUp|ArrowDown|Delete|Backspace|PageUp|PageDown)$/.test(e.key))
      e.stopPropagation();
    else if (e.key === 'Escape' && st.open) {
      close(true);
      e.stopPropagation();
      e.preventDefault();
    }
  });
  pop.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(true);
      return;
    }
    if (/^(Arrow\w+|Delete|Backspace|PageUp|PageDown|Home|End)$/.test(e.key) ||
        (e.key === 'Enter' && e.target.tagName === 'INPUT'))
      e.stopPropagation();
  });
  row.addEventListener('mouseleave', clearHi);
  row.addEventListener('wheel', e => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) &&
        row.scrollWidth > row.clientWidth) { row.scrollLeft += e.deltaY; e.preventDefault(); }
  }, { passive: false });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && st.open && $('modal').hidden && !pop.contains(e.target)) {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    }
  }, true);
  document.addEventListener('pointerdown', e => {
    if (st.open && !pop.contains(e.target) && !strip.contains(e.target)) close();
  }, true);
  window.addEventListener('resize', () => {
    if (st.open) { const b = st.entries.find(x => x.dataset.k === st.open.k); if (b) place(b); }
  });
  const rerender = () => {
    if (!st.open) return;
    const b = st.entries.find(x => x.dataset.k === st.open.k);
    if (b) render(b);
  };
  return {
    rerender,
    update,
    close: () => close(),
    applyAll,
    hideOffer,
    bakeCheck,
    state: st,
    compute,
    isOpen: () => !!st.open,
    edits,
    sync,
    lib: C,
    idOf
  };
}
