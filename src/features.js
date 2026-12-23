// Find and replace, text styles, new text boxes and multi-select.
const SKIP = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/;
const RAWISH = /^(script|style|textarea|title|xmp|iframe|noembed|noframes|plaintext)$/;
const TAGS = { b: ['B', 'STRONG'], i: ['I', 'EM'], u: ['U'], s: ['S', 'STRIKE', 'DEL'], sup: ['SUP'], sub: ['SUB'] };
const WORD = { b: 'bold', i: 'italic', u: 'underline', s: 'strikethrough', sup: 'superscript', sub: 'subscript' };
const KEYS = { b: 'Ctrl+B', i: 'Ctrl+I', u: 'Ctrl+U', s: 'Ctrl+Shift+X', sup: 'Ctrl+.', sub: 'Ctrl+,' };
const OFF = {
  b: [['font-weight', 'inherit']],
  i: [['font-style', 'inherit']],
  u: [['text-decoration', 'none']],
  s: [['text-decoration', 'none']],
  sup: [['vertical-align', 'baseline'], ['font-size', 'inherit']],
  sub: [['vertical-align', 'baseline'], ['font-size', 'inherit']]
};
const PLAIN = { b: 'font-weight:normal', i: 'font-style:normal' };
const SPANP = { color: 'text colour', 'background-color': 'highlight', 'font-size': 'text size' };
const BOXP = /^(font-size|font-family|color|text-align|line-height|display|list-style-type|list-style-position|counter-set)$/;
const CSS = '#findBar{position:absolute;top:8px;right:8px;z-index:7;width:340px;max-width:calc(100% - 16px);padding:var(--s2) var(--s3) var(--s3);background:var(--ground);color:var(--ink);border-radius:var(--r-ctl);box-shadow:var(--sheet),0 0 0 1px var(--hair);font-size:var(--step--1)}'
  + '#findBar .frow2{display:flex;gap:var(--s1);align-items:center;margin-top:var(--s2)}' +
  '#findBar input[type=text]{flex:1;min-width:0;height:32px;padding:0 var(--s2);border:1px solid var(--line);border-radius:var(--r-ctl);background:var(--well);color:var(--ink);font:inherit}'
  + '#findBar button{height:32px;padding:0 10px;font-size:var(--step--1)}#findBar .tb{min-width:32px;padding:0 8px}' +
  '#findCount{color:var(--ink-muted);white-space:nowrap;min-width:64px;text-align:right}'
  + '#findList{list-style:none;margin:var(--s2) 0 0;padding:0;max-height:160px;overflow:auto}' +
  '#findList li{padding:2px var(--s2);border-radius:var(--r-ctl);cursor:pointer;color:var(--ink-muted)}' +
  '#findList li:hover{background:var(--hover);color:var(--ink)}' +
  '#findList li.cur{background:var(--press);color:var(--ink)}#findList li.no{font-style:italic}'
  + '#findCase.on{background:var(--press);color:var(--ink)}' +
  '.fxb{font-family:Georgia,serif;font-size:15px;line-height:1;width:18px;text-align:center}' +
  '#bBold .fxb{font-weight:700}#bItal .fxb{font-style:italic}#bUnder .fxb{text-decoration:underline}'
  + '#marquee{position:absolute;border:1px dashed var(--ink);background:color-mix(in srgb,var(--ink) 6%,transparent);pointer-events:none;z-index:5;box-shadow:0 0 0 1px var(--ground)}'
  + '.msel{position:absolute;pointer-events:none;border:1.5px solid var(--interactive);box-shadow:0 0 0 1.5px var(--ground),inset 0 0 0 1px var(--ground);border-radius:2px}';

export function features(S) {
  const { A, P, $ } = S;
  const st = A.fx = {
    find: { q: '', r: '', cs: false, count: 0, okCount: 0, cur: -1, list: [] },
    multi: [],
    lastRefusal: null,
    seq: 0,
    open: false
  };
  const esc = S.escHtml;
  const say = (msg, kind, acts) => S.status(msg, kind, acts || []);
  const refuse = (msg, el, ask) => {
    say(msg, 'warn', ask ? [['Ask AI', () => askClaude(el, ask)]] : []);
    st.lastRefusal = msg;
    A.lastReport = { refused: true, reason: msg };
    return { refused: true, reason: msg };
  };
  function askClaude(el, words) {
    S.handOff(el || null, 'editing');
    const ask = $('ask');
    ask.value = words;
    A.askAuto = words;
  }
  const busyNow = () => {
    if (A.covered || A.drawLoop || A.jobBusy || (A.jobs && A.jobs.length) ||
        A.baking) { say('Wait a moment: the slides are being updated.'); return true; }
    return false;
  };
  const isFmt = el => el && el.nodeType === 1 && el.hasAttribute('data-ds-f');
  const newRoot = el => el && el.nodeType === 1 && el.closest ? el.closest('[data-ds-add]') : null;
  const owns = el => !!(el && el.nodeType === 1 && el.hasAttribute && el.hasAttribute('data-ds-add'));
  function srcId(el) {
    try {
      const s = P.sourceOf(A.S, el);
      if (s.kind !== 'source' || s.clone || s.scope || A.S.node(s.id).implied) return null;
      return s.id;
    } catch (e) { return null; }
  }
  function ownerOf(node) {
    let e = node.nodeType === 1 ? node : node.parentNode;
    while (isFmt(e)) e = e.parentNode;
    return e;
  }
  const escAttr = v => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g,
    '&gt;');
  function openTag(el) {
    const t = el.tagName.toLowerCase();
    return t === 'span' ? '<span style="' + escAttr(el.getAttribute('style') || '') + '">' : '<' + t + '>';
  }
  const newBr = c => c.nodeType === 1 && c.tagName === 'BR' && !c.hasAttribute('data-ds') &&
    !c.hasAttribute('data-ds-tmp');
  function fmtPieces(el) {
    const t = el.tagName.toLowerCase(), out = [{ m: openTag(el) }];
    for (const c of el.childNodes) {
      if (c.nodeType === 3)
        out.push({ s: c.data, node: c });
      else if (newBr(c))
        out.push({ s: '\uE000', node: c });
      else if (isFmt(c)) {
        const x = fmtPieces(c);
        if (!x) return null;
        out.push(...x);
      } else
        return null;
    }
    out.push({ m: '</' + t + '>' });
    return out;
  }
  function liveGaps(E, id) {
    const anchors = A.S.gaps(id).anchors, out = [[]];
    let ai = 0, skip = 0;
    const gone = () => {
      while (ai < anchors.length && anchors[ai] !== 'c' && A.S.state.get('del:' + anchors[ai])) { ai++; skip++; }
    };
    const after = () => { for (; skip; skip--) out.push([]); out.push([]); };
    for (const c of E.childNodes) {
      if (c.nodeType === 3)
        out[out.length - 1].push({ s: c.data, node: c });
      else if (c.nodeType === 8) {
        gone();
        if (anchors[ai] !== 'c') return null;
        ai++;
        after();
      }
      else if (c.nodeType === 1) {
        if (isFmt(c)) {
          const x = fmtPieces(c);
          if (!x) return null;
          out[out.length - 1].push(...x);
          continue;
        }
        if (newBr(c)) { out[out.length - 1].push({ s: '\uE000', node: c }); continue; }
        gone();
        const s = c.getAttribute('data-ds');
        if (s == null || c.getAttribute('data-ds-s') || +s !== anchors[ai]) return null;
        ai++;
        after();
      }
    }
    gone();
    for (; skip; skip--) out.push([]);
    return ai === anchors.length ? out : null;
  }
  const cookedOf = ps => ps.map(x => x.s || '').join('');
  const hkey = (id, k) => 'html:' + id + ':' + k;
  const expected = (id, k) => {
    const h = A.S.state.get(hkey(id, k));
    return h ? h.cooked : A.S.gapCurrentText(id, k);
  };
  function slotOf(node) {
    const E = ownerOf(node);
    if (!E || newRoot(E)) return null;
    const id = srcId(E);
    if (id == null || RAWISH.test(A.S.node(id).tag)) return null;
    const G = liveGaps(E, id);
    if (!G) return null;
    const k = G.findIndex(ps => ps.some(x => x.node === node));
    if (k < 0) return null;
    if (A.S.gaps(id).gaps[k] === undefined || cookedOf(G[k]) !== expected(id, k)) return null;
    return { E, id, k, pieces: G[k] };
  }
  function writableSlots(root) {
    const out = new Map();
    if (!root || newRoot(root)) return out;
    for (const E of [root, ...root.querySelectorAll('[data-ds]')]) {
      if (isFmt(E)) continue;
      const id = srcId(E);
      if (id == null || RAWISH.test(A.S.node(id).tag)) continue;
      const G = liveGaps(E, id);
      if (!G) continue;
      const ok = new Set();
      G.forEach((ps, k) => {
        if (A.S.gaps(id).gaps[k] !== undefined && cookedOf(ps) === expected(id, k)) ok.add(k);
      });
      if (ok.size) out.set(E, ok);
    }
    return out;
  }
  function slotAtPos(c, o) {
    const E = ownerOf(c);
    if (!E) return null;
    let ch = null, n = 0;
    if (c === E) {
      for (let i = 0; i < o && i < E.childNodes.length; i++) if (isAnchor(E.childNodes[i])) n++;
      return { E, k: n };
    }
    for (ch = c; ch && ch.parentNode !== E; ch = ch.parentNode);
    if (!ch) return null;
    for (const x of E.childNodes) { if (x === ch) break; if (isAnchor(x)) n++; }
    return { E, k: n };
  }
  const isAnchor = x => x.nodeType === 8 ||
    (x.nodeType === 1 && !isFmt(x) && !newBr(x) && !x.hasAttribute('data-ds-tmp'));
  function buildRaw(id, k, pieces) {
    const g = A.S.gaps(id).gaps[k], t = A.S.text, crlf = A.S.file.eol === '\r\n';
    const units = g.texts.length
      ? P.htmlUnits(t.slice(g.texts[0].start, g.texts[g.texts.length - 1].end), g.texts[0].start, true) : [];
    const live = cookedOf(pieces), raw = u => t.slice(u.s, u.e);
    let pu = 0, pc = 0;
    while (pu < units.length && live.startsWith(units[pu].d, pc)) { pc += units[pu].d.length; pu++; }
    let su = 0, sc = 0;
    while (su < units.length - pu) {
      const d = units[units.length - 1 - su].d;
      if (live.length - sc - d.length < pc || !live.endsWith(d, live.length - sc)) break;
      sc += d.length;
      su++;
    }
    const map = new Map();
    let lead = '', trail = '', pos = 0, last = null;
    for (let i = 0; i < pu; i++) {
      const u = units[i];
      if (!u.d.length) { if (last) last.raw += raw(u); else lead += raw(u); continue; }
      last = { raw: raw(u), len: u.d.length };
      map.set(pos, last);
      pos += u.d.length;
    }
    pos = live.length - sc;
    last = null;
    for (let i = units.length - su; i < units.length; i++) {
      const u = units[i];
      if (!u.d.length) { if (last) last.raw += raw(u); else trail += raw(u); continue; }
      last = { raw: raw(u), len: u.d.length };
      map.set(pos, last);
      pos += u.d.length;
    }
    let out = lead, c = 0;
    for (const x of pieces) {
      if (x.m != null) { out += x.m; continue; }
      const s = x.s;
      let i = 0;
      while (i < s.length) {
        const m = map.get(c);
        if (m && i + m.len <= s.length) {
          out += m.raw;
          i += m.len;
          c += m.len;
          continue;
        }
        let e = P.esc.html(s[i]);
        if (crlf) e = e.replace(/\n/g, '\r\n');
        out += e;
        i++;
        c++;
      }
    }
    return out + trail;
  }
  function writeGap(id, k, pieces) {
    const key = hkey(id, k), had = A.S.state.has(key), cooked = cookedOf(pieces);
    if (!pieces.some(x => x.m != null)) {
      if (had) A.S._set(key, undefined, 'html');
      A.S.setText(id, k, cooked);
      return;
    }
    A.S.setText(id, k, A.S.gapSourceText(id, k));
    A.S._set(key, { raw: buildRaw(id, k, pieces), cooked }, 'html');
  }
  const innerOf = el => {
    let h = '';
    for (const c of el.childNodes) {
      if (c.nodeType === 3)
        h += P.esc.html(c.data);
      else if (newBr(c))
        h += '<br>';
      else if (isFmt(c)) {
        const t = c.tagName.toLowerCase();
        h += openTag(c) + innerOf(c) + '</' + t + '>';
      }
    }
    return h;
  };
  const styleOf = m => 'position:absolute;left:' + m.left + 'px;top:' + m.top + 'px;width:' + m.width + 'px;' +
    (m.height ? 'height:' + m.height + 'px;' : '') + 'margin:0;color:' + m.color + ';font-family:' + m.font +
    ';font-size:' + m.size + 'px;line-height:1.25;z-index:20' + boxCss(m);
  function boxCss(m) {
    let o = '';
    if (m.css)
      for (const k in m.css)
        if (BOXP.test(k) && m.css[k] != null)
          o += ';' + k + ':' + String(m.css[k]).replace(/"/g, '\'').replace(/[;<>{}]/g, '');
    return o;
  }
  function modelHtml(m) {
    return '<div' + (m.group ? ' data-group="' + String(m.group).replace(/[^\w -]/g, '') + '"' : '') + ' style="' +
      styleOf(m).replace(/"/g, '&quot;') + '">' + m.inner + '</div>' + m.tail;
  }
  const withHtml = m => Object.assign(m, { html: modelHtml(m) });
  function addKeys() { return [...A.S.state.keys()].filter(k => /^add:\d+:\d+$/.test(k)); }
  function liveSlide(id) {
    return A.doc && A.doc.querySelector('[data-ds="' + id + '"]:not([data-ds-s])');
  }
  function markFmt(root) {
    for (const e of root.querySelectorAll('b,i,u,s,sup,sub,span')) e.setAttribute('data-ds-f', '');
  }
  function sync() {
    if (!A.doc || !A.S) return;
    const keys = new Set(addKeys());
    for (const el of [...A.doc.querySelectorAll('[data-ds-add]')])
      if (!keys.has(el.getAttribute('data-ds-add'))) el.remove();
    for (const k of keys) {
      const m = A.S.state.get(k), host = liveSlide(+k.split(':')[1]);
      if (!host) continue;
      let el = host.querySelector(':scope > [data-ds-add="' + k + '"]');
      if (!el) {
        el = A.doc.createElement('div');
        el.setAttribute('data-ds-add', k);
        host.appendChild(el);
      }
      if (el.getAttribute('data-ds-v') !== m.html) {
        el.setAttribute('style', styleOf(m));
        if (!(A.editing && A.editing.el === el)) { el.innerHTML = m.inner; markFmt(el); }
        el.setAttribute('data-ds-v', m.html);
      }
    }
    S.drawSel();
  }
  const setModel = (k, m) => A.S._set(k, m ? withHtml(m) : undefined, 'add');
  const liveSync = { undo: () => { sync(); }, redo: () => { sync(); } };
  function freeSpot(sl, W, H, w, h) {
    const sr = sl.getBoundingClientRect(), k = sr.width / W || 1, busy = [];
    const tw = A.doc.createTreeWalker(sl, 4);
    for (let t = tw.nextNode(); t; t = tw.nextNode()) {
      if (!t.data.trim()) continue;
      const p = t.parentElement;
      if (!p || SKIP.test(p.tagName) || !p.getClientRects().length) continue;
      const rg = A.doc.createRange();
      rg.selectNodeContents(t);
      for (const q of rg.getClientRects())
        if (q.width && q.height)
          busy.push([(q.left - sr.left) / k, (q.top - sr.top) / k, (q.right - sr.left) / k, (q.bottom - sr.top) / k]);
    }
    const mine = [...sl.querySelectorAll('[data-ds-add]')];
    for (const e of mine) {
      const q = e.getBoundingClientRect();
      busy.push([(q.left - sr.left) / k, (q.top - sr.top) / k, (q.right - sr.left) / k, (q.bottom - sr.top) / k]);
    }
    const gap = 12, free = (x, y) => x >= 0 && y >= 0 && x + w <= W && y + h <= H &&
      !busy.some(b => x - gap < b[2] && x + w + gap > b[0] && y - gap < b[3] && y + h + gap > b[1]);
    const xs = [Math.round((W - w) / 2), Math.round(W * 0.06), Math.round(W * 0.94 - w)],
      ys = [0.72, 0.6, 0.84, 0.48, 0.36, 0.24, 0.12].map(f => Math.round(H * f));
    for (const y of ys) for (const x of xs) if (free(x, y)) return { left: x, top: y };
    const n = mine.length;
    return { left: Math.min(Math.round((W - w) / 2) + 24 * n, Math.max(0, W - w)),
      top: Math.min(Math.round(H * 0.72) + 24 * n, Math.max(0, H - h)) };
  }
  function addText() {
    if (!A.S || !A.ready) return;
    S.commitText();
    if (A.mode !== 'edit') S.setMode('edit');
    if (busyNow()) return;
    const sl = S.curSlideEl(), what = 'adding a text box to slide ' + (A.cur + 1);
    const words = 'Please add a text box to slide ' + (A.cur + 1) + ' (LastPixel could not place it in the file).';
    if (!sl || !A.det || A.det.mode === 'headings')
      return refuse('Not added: no slide is shown, so there is no place to put a text box.', null, null);
    const id = srcId(sl), n = id != null && A.S.node(id);
    if (!n || n.endTagStart == null || sl.namespaceURI === 'http://www.w3.org/2000/svg' ||
        sl.closest('svg,foreignObject') || /^svg$/i.test(sl.tagName))
      return refuse('Not added: this slide is built by the deck\'s script (or is a drawing), so there is no place in the file to put a text box. Ask AI.',
        sl, words);
    const cs = A.win.getComputedStyle(sl);
    if (cs.position === 'static')
      return refuse('Not added: this slide does not place parts by position, so a new text box could land in the wrong place. Ask AI.',
        sl, words);
    let sample = sl, best = 0;
    const tw = A.doc.createTreeWalker(sl, 4);
    for (let t = tw.nextNode(); t; t = tw.nextNode()) {
      const p = t.parentElement, n = t.data.trim().length;
      if (n > best && p && !SKIP.test(p.tagName) && p.getClientRects().length &&
          (!p.checkVisibility || p.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))) {
            sample =
              p;
            best = n;
          }
    }
    const sc = A.win.getComputedStyle(sample), rgb = (sc.color.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(Number);
    const color = '#' + rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
    const font = sc.fontFamily.replace(/"/g, '\'').replace(/[<>&;]/g, ''),
      size = Math.max(16, Math.min(64, Math.round(parseFloat(sc.fontSize) || 28)));
    const W = sl.clientWidth || 1600, H = sl.clientHeight || 900, width = Math.round(W * 0.4);
    const t = A.S.text;
    let i = n.endTagStart;
    while (i > 0 && /[ \t]/.test(t[i - 1])) i--;
    const indent = t.slice(i, n.endTagStart), eol = A.S.file.eol === '\r\n' ? '\r\n' : '\n';
    const tail = (i > 0 && t[i - 1] === '\n') ? eol + indent : '';
    const spot = freeSpot(sl, W, H, width, Math.round(size * 1.6) + 16);
    const key = 'add:' + id + ':' + (++st.seq),
      m = { left: spot.left, top: spot.top, width, height: 0, color, font, size, inner: 'Text', tail };
    act('add text', () => setModel(key, m), liveSync);
    sync();
    const el = A.doc.querySelector('[data-ds-add="' + key + '"]');
    if (!el) return refuse('Not added: the slide could not be found in the page.', null, null);
    S.select(el);
    S.startText(el);
    try {
      const r = A.doc.createRange();
      r.selectNodeContents(el);
      const s = A.win.getSelection();
      s.removeAllRanges();
      s.addRange(r);
    } catch (e) { }
    say('Text box added. Type its text, then drag to move it or pull a handle to resize. Ctrl+Z removes it.');
    return { ok: true, key, el };
  }
  function act(label, fn, live) { return S.act(label, fn, live); }
  function moveNew(el, Dx, Dy) {
    const k = el.getAttribute('data-ds-add'), m = A.S.state.get(k), { sx, sy } = S.Mover.scaleOf(el);
    act('move', () => setModel(k,
      Object.assign({}, m, { left: Math.round(m.left + Dx / sx), top: Math.round(m.top + Dy / sy) })), liveSync);
    sync();
    say('Moved.');
    return { ok: true };
  }
  function resizeNew(el, Dw, Dh, axes) {
    const k = el.getAttribute('data-ds-add'), m = A.S.state.get(k), { sx, sy } = S.Mover.scaleOf(el);
    const n = Object.assign({}, m);
    if (axes !== 'y') n.width = Math.max(20, Math.round(m.width + Dw / sx));
    if (axes !== 'x') n.height = Math.max(16, Math.round((m.height || el.offsetHeight) + Dh / sy));
    act('resize', () => setModel(k, n), liveSync);
    sync();
    say('Resized.');
    return { ok: true };
  }
  function scaleNew(el, pl) { act('resize text', () => scaleModel(el, pl), liveSync); sync(); }
  function scaleModel(el, pl) {
    const k = el.getAttribute('data-ds-add'), m = A.S.state.get(k), f = pl.f,
      n = Object.assign({}, m, { size: Math.round(m.size * f * 100) / 100 });
    if (pl.w != null) n.width = pl.w;
    if (pl.h != null) n.height = pl.h;
    if (m.css && m.css['font-size'])
      n.css = Object.assign({}, m.css,
        { 'font-size': String(m.css['font-size']).replace(/^[\d.]+/, x => Math.round(x * f * 10000) / 10000) });
    setModel(k, n);
  }
  const modelOf = el => A.S.state.get(el.getAttribute('data-ds-add'));
  function setGroup(el, v) {
    const n = Object.assign({}, modelOf(el));
    if (v) n.group = v; else delete n.group;
    setModel(el.getAttribute('data-ds-add'), n);
  }
  function shiftModel(el, dx, dy) {
    const m = modelOf(el), { sx, sy } = S.Mover.scaleOf(el);
    setModel(el.getAttribute('data-ds-add'),
      Object.assign({}, m, { left: Math.round(m.left + dx / sx), top: Math.round(m.top + dy / sy) }));
  }
  function deleteNew(el) {
    const k = el.getAttribute('data-ds-add');
    act('delete', () => setModel(k, null), liveSync);
    sync();
    S.select(null);
    say('Deleted. Undo with Ctrl+Z.');
    return { ok: true };
  }
  function commitOwns(ed) {
    const el = ed.el;
    return owns(el) || !!newRoot(el) || !!el.querySelector('[data-ds-f]') || isFmt(el) || addKeysHtml(el);
  }
  function addKeysHtml(el) {
    for (const e of [el, ...el.querySelectorAll('[data-ds]')]) {
      const id = srcId(e);
      if (id != null && [...A.S.state.keys()].some(k => k.startsWith('html:' + id + ':'))) return true;
    }
    return false;
  }
  function commit(ed) {
    const nr = newRoot(ed.el);
    if (nr) {
      const k = nr.getAttribute("data-ds-add"), m = A.S.state.get(k), inner = innerOf(nr);
      if (inner !== m.inner) {
        setModel(k, Object.assign({}, m, { inner }));
        nr.setAttribute("data-ds-v", A.S.state.get(k).html);
      }
      return [{ ok: true, how: "new text box" }];
    }
    const rep = [], root = ed.el, tpl = A.doc.createElement('template');
    tpl.innerHTML = ed.html;
    const sig = ps => ps.map(x => x.m != null ? '\u0001' + x.m : x.s).join('');
    const els = [[root, tpl.content],
      ...[...root.querySelectorAll('[data-ds]')].map(e =>
          [e, tpl.content.querySelector('[data-ds="' + e.getAttribute('data-ds') + '"]' +
              (e.getAttribute('data-ds-s') ? '[data-ds-s="' + e.getAttribute('data-ds-s') + '"]'
                  : ':not([data-ds-s])'))])];
    for (const [E, B] of els) {
      const id = srcId(E);
      if (id == null) {
        if (E === root) rep.push({ ok: false, reason: 'this text is made by the deck\'s script' });
        continue;
      }
      const G = liveGaps(E, id), GB = B && liveGaps(B, id);
      if (!G || !GB) {
        rep.push({ ok: false, reason: 'the markup of this element changed while typing, so the change cannot be placed safely; ask AI' });
        continue;
      }
      G.forEach((ps, k) => {
        if (A.S.gaps(id).gaps[k] === undefined || sig(ps) === sig(GB[k] || [])) return;
        if (cookedOf(GB[k] || []) !== expected(id, k)) {
          rep.push({ ok: false,
            reason: 'this text is set by the deck\'s script, so it is not in the file as written' });
          return;
        }
        writeGap(id, k, ps);
        rep.push({ ok: true, how: 'source text node', id, gap: k });
      });
    }
    return rep;
  }
  function fmt(tag) {
    if (!TAGS[tag]) return refuse('Not changed: unknown text style.', null, null);
    const hint = KEYS[tag], W0 = WORD[tag];
    const ed = A.editing;
    if (!ed)
      return refuse('Double-click a text to type in it, select some words, then press ' + hint + '.', null, null);
    const sel = A.win.getSelection();
    if (!sel.rangeCount) return refuse('Select some text first, then press ' + hint + '.', null, null);
    const r = sel.getRangeAt(0), root = ed.el;
    let w = r.commonAncestorContainer;
    w = w.nodeType === 1 ? w : w.parentNode;
    let wrapEl = null;
    const plain = PLAIN[tag], words = r.toString();
    if (plain)
      for (let e = w; isFmt(e) && e !== root; e = e.parentNode)
        if (e.getAttribute('style') === plain) return unwrap(e, 'span', root, W0 + ' off');
    for (let e = w; e && (e === root || root.contains(e)); e = e.parentNode)
      if (TAGS[tag].includes(e.tagName) && !e.hasAttribute('data-ds-unw')) { wrapEl = e; break; }
    if (wrapEl && plain && words && words !== wrapEl.textContent) {
      const res = wrapSel('span', W0 + ' off', hint, () => {
        const e = A.doc.createElement('span');
        e.setAttribute('style', plain);
        return e;
      });
      if (res && res.ok)
        say(W0[0].toUpperCase() + W0.slice(1) + ' off for the selected words. Ctrl+Z undoes it.');
      return res;
    }
    if (wrapEl) return unwrap(wrapEl, tag, root);
    return wrapSel(tag, W0, hint, () => A.doc.createElement(tag));
  }
  function wrapSel(tag, W0, hint, mk) {
    const ed = A.editing, sel = A.win.getSelection(), r = sel.getRangeAt(0), root = ed.el;
    if (r.collapsed) return refuse('Select some text first, then press ' + hint + '.', null, null);
    let rs = r;
    if (r.startContainer === r.endContainer && r.startContainer.nodeType === 1 &&
        r.startContainer.childNodes.length === 1 && r.startContainer.firstChild.nodeType === 3 &&
        r.startOffset === 0 && r.endOffset === 1) {
          const t = r.startContainer.firstChild;
          rs = { startContainer: t, endContainer: t, startOffset: 0, endOffset: t.data.length };
        }
    if (rs.startContainer !== rs.endContainer || rs.startContainer.nodeType !== 3)
      return refuse('Select text inside one piece of text to make it ' + W0 + '.', null, null);
    const node = rs.startContainer, so = rs.startOffset, eo = rs.endOffset, inNew = newRoot(node.parentNode);
    if (!inNew && !slotOf(node))
      return refuse('Not changed: this text is made by the deck\'s script, so it is not in the file as written. Ask AI.',
        ownerOf(node), 'Please make "' + node.data.slice(so, eo) + '" ' + W0 + ' on slide ' + (A.cur + 1) + '.');
    if (!inNew && S.countUp(ownerOf(node), ownerOf(node).textContent))
      return refuse('Not changed: the deck counts this number up and writes it again each time the slide shows, so a style on a part of it would be lost. Style the whole number, or ask AI.',
        ownerOf(node), 'Please make "' + node.data.slice(so, eo) + '" ' + W0 + ' on slide ' + (A.cur + 1) +
          ' in a way that stays when the deck counts the number up again.');
    S.commitText();
    if (!node.isConnected)
      return refuse('Not changed: the text could not be kept while typing was saved. Try again.', null, null);
    const E = ownerOf(node), before = E.innerHTML;
    let b;
    try {
      act(W0, () => {
        const mid = node.splitText(so);
        mid.splitText(eo - so);
        b = mk();
        b.setAttribute('data-ds-f', '');
        mid.parentNode.insertBefore(b, mid);
        b.appendChild(mid);
        writeFor(E, [mid]);
      }, { undo: () => { S.Mover.putHtml(E, before); sync(); }, redo: () => { } });
    } catch (e) {
      S.Mover.putHtml(E, before);
      return refuse('Not changed: ' + e.message, E, null);
    }
    const afterHtml = E.innerHTML;
    const h = A.hist[A.hist.length - 1];
    if (h) h.redo = () => { S.Mover.putHtml(E, afterHtml); sync(); };
    retype(root, b);
    say(W0[0].toUpperCase() + W0.slice(1) + ' on. ' +
        (tag === 'span' ? 'Choose Default to take it off' : hint + ' again takes it off') + '; Ctrl+Z undoes it.');
    return { ok: true };
  }
  function sizedSpan(e, text) {
    for (; isFmt(e); e = e.parentNode)
      if (e.tagName === 'SPAN' && e.style.fontSize && e.textContent === text) return e;
    return null;
  }
  function fmtSize(dir, want) {
    const sel = A.editing && A.win.getSelection();
    if (!sel || !sel.rangeCount || sel.isCollapsed) return null;
    const r = sel.getRangeAt(0), n = r.commonAncestorContainer, e = n.nodeType === 1 ? n : n.parentNode,
      text = r.toString();
    if (!A.editing.el.contains(e)) return null;
    const px = x => parseFloat(A.win.getComputedStyle(x).fontSize) || 16, own = sizedSpan(e, text), cur = px(e),
      to = want || (dir > 0 ? Math.max(cur + 1, Math.round(cur * 1.15)) : Math.min(cur - 1, Math.round(cur / 1.15)));
    if (!(to >= 4 && to <= 2000))
      return refuse('Not changed: a text size is between 4 and 2000 px.', null, null);
    const em = Math.round((own ? px(own) / px(own.parentElement) : 1) * to / cur * 10000) / 10000,
      same = Math.abs(em - 1) < 0.002;
    if (!own && same) return { ok: true, same: true };
    const res = fmtSpan('font-size', same ? '' : em + 'em');
    if (res && res.ok)
      say('Text size ' + Math.round(to * 10) / 10 + ' px on "' +
          (text.length > 24 ? text.slice(0, 24) + '...' : text) + '". Ctrl+Z undoes it.');
    return res;
  }
  function fmtSpan(prop, value) {
    const W0 = SPANP[prop];
    if (!W0) return refuse('Not changed: unknown text style.', null, null);
    value = String(value == null ? '' : value).trim();
    if (value && (!/^[#a-zA-Z0-9(),.%\s-]+$/.test(value) || !cssOk(prop === 'font-size' ? prop : 'color', value)))
      return refuse('Not changed: "' + value.slice(0, 30) + '" is not a ' +
          (prop === 'font-size' ? 'size' : 'colour') + '.', null, null);
    const ed = A.editing;
    if (!ed)
      return refuse('Double-click a text to type in it, select some words, then pick a ' + W0 + '.', null, null);
    const sel = A.win.getSelection();
    if (!sel.rangeCount) return refuse('Select some text first, then pick a ' + W0 + '.', null, null);
    const r = sel.getRangeAt(0), root = ed.el;
    let w = r.commonAncestorContainer;
    w = w.nodeType === 1 ? w : w.parentNode;
    let sp = null;
    if (prop === 'font-size')
      sp = sizedSpan(w, r.toString());
    else
      for (let e = w; e && (e === root || root.contains(e)); e = e.parentNode)
        if (e.tagName === 'SPAN' && isFmt(e) && e.style.getPropertyValue(prop)) { sp = e; break; }
    if (sp && !value) return unwrap(sp, 'span', root, W0);
    if (!value)
      return refuse('No ' + W0 + ' to take off here: select words that have one.', null, null);
    if (sp) {
      S.commitText();
      if (!sp.isConnected) return refuse('Not changed. Try again.', null, null);
      const E = ownerOf(sp), before = E.innerHTML, nodes = textNodesIn(sp);
      try {
        act(W0, () => { sp.setAttribute('style', prop + ':' + value); writeFor(E, nodes); },
          { undo: () => { S.Mover.putHtml(E, before); sync(); }, redo: () => { } });
      } catch (e) {
        S.Mover.putHtml(E, before);
        return refuse('Not changed: ' + e.message, E, null);
      }
      const afterHtml = E.innerHTML, h = A.hist[A.hist.length - 1];
      if (h) h.redo = () => { S.Mover.putHtml(E, afterHtml); sync(); };
      retype(root, sp);
      say(W0[0].toUpperCase() + W0.slice(1) + ' changed. Ctrl+Z undoes it.');
      return { ok: true };
    }
    return wrapSel('span', W0, 'pick a ' + W0, () => {
      const e = A.doc.createElement('span');
      e.setAttribute('style', prop + ':' + value);
      return e;
    });
  }
  const cssOk = (p, v) => {
    const t = document.createElement('i').style;
    t.setProperty(p, v);
    return t.getPropertyValue(p) !== '';
  };
  const textNodesIn = el => {
    const out = [], tw = A.doc.createTreeWalker(el, 4);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) out.push(n);
    return out;
  };
  function boxStyle(el, prop, value) {
    const box = newRoot(el);
    if (!box) return refuse('Not changed: this is not a new text box.', null, null);
    if (!BOXP.test(prop)) return refuse('Not changed: ' + prop + ' cannot be set here.', null, null);
    if (value != null) {
      value = String(value).trim();
      if (!value || /[;<>{}"]/.test(value) || !cssOk(prop, value))
        return refuse('Not changed: "' + String(value).slice(0, 30) + '" is not a valid ' + prop + '.', null, null);
    }
    S.commitText();
    const k = box.getAttribute('data-ds-add'), m = A.S.state.get(k);
    if (!m) return refuse('Not changed: the text box could not be found.', null, null);
    const css = Object.assign({}, m.css || {});
    if (value == null) delete css[prop]; else css[prop] = value;
    if ((m.css || {})[prop] === css[prop]) return { ok: true, same: true };
    act(prop, () => setModel(k, Object.assign({}, m, { css })), liveSync);
    sync();
    return { ok: true };
  }
  function writeFor(E, nodes) {
    const nr = newRoot(E);
    if (nr) {
      const k = nr.getAttribute('data-ds-add');
      setModel(k, Object.assign({}, A.S.state.get(k), { inner: innerOf(nr) }));
      nr.setAttribute('data-ds-v', A.S.state.get(k).html);
      return;
    }
    const id = srcId(E), G = id != null && liveGaps(E, id);
    if (!G) throw new Error('the markup here is not what the file holds; ask AI');
    let n = 0;
    G.forEach((ps, k) => {
      if (A.S.gaps(id).gaps[k] !== undefined && ps.some(x => nodes.includes(x.node))) { writeGap(id, k, ps); n++; }
    });
    if (!n) throw new Error('the text could not be found in the file');
  }
  function retype(root, keep) {
    if (!root.isConnected) return;
    S.startText(root);
    if (keep && keep.isConnected)
      try {
        const r = A.doc.createRange();
        r.selectNodeContents(keep);
        const s = A.win.getSelection();
        s.removeAllRanges();
        s.addRange(r);
      } catch (e) { }
    fxRefresh();
  }
  function unwrap(W, tag, root, word) {
    const WD = word || WORD[tag], done = / off$/.test(WD) ? WD.replace(/ off$/, ' on') : WD + ' off';
    if (isFmt(W)) {
      S.commitText();
      if (!W.isConnected) return refuse('Not changed. Try again.', null, null);
      const E = ownerOf(W), before = E.innerHTML, kids = [...W.childNodes];
      try {
        act(done, () => {
          for (const c of kids) W.parentNode.insertBefore(c, W);
          W.remove();
          writeFor(E, kids);
        }, { undo: () => { S.Mover.putHtml(E, before); sync(); }, redo: () => { } });
      } catch (e) {
        S.Mover.putHtml(E, before);
        return refuse('Not changed: ' + e.message, E, null);
      }
      const afterHtml = E.innerHTML, h = A.hist[A.hist.length - 1];
      if (h) h.redo = () => { S.Mover.putHtml(E, afterHtml); sync(); };
      retype(root, null);
      say(done[0].toUpperCase() + done.slice(1) + '.');
      return { ok: true };
    }
    const id = srcId(W);
    if (id == null)
      return refuse('Not changed: this ' + WD +
          ' text is made by the deck\'s script, so it is not in the file as written. Ask AI.', W,
        'Please remove the ' + WD + ' from "' + W.textContent.slice(0, 40) + '" on slide ' + (A.cur + 1) + '.');
    if ([...A.S.state.keys()].some(k => new RegExp('^(attr|style|del|dup|unw):' + id + '(:|$)').test(k)))
      return refuse('Not changed: this ' + WD + ' part has other edits. Bake first, then try again.', W, null);
    S.commitText();
    const sb = W.getAttribute('style');
    const on = () => {
      for (const [p, v] of OFF[tag]) W.style.setProperty(p, v);
      W.setAttribute('data-ds-unw', tag);
    }, offf = () => { S.restoreStyle(W, sb); W.removeAttribute('data-ds-unw'); };
    act(WD + ' off', () => A.S._set('unw:' + id, tag, 'unwrap'), { undo: offf, redo: on });
    on();
    retype(root, null);
    say(WD[0].toUpperCase() + WD.slice(1) + ' off (the tag is taken out of the file on Bake).');
    return { ok: true };
  }
  function fmtState(at) {
    const out = { b: false, i: false, u: false, s: false, sup: false, sub: false, color: null, bg: null };
    if (!A.editing && !at) return out;
    try {
      const s = A.win.getSelection();
      if (!at && !s.rangeCount) return out;
      let e = at || s.getRangeAt(0).commonAncestorContainer;
      e = e.nodeType === 1 ? e : e.parentNode;
      const off = {};
      for (; e && e.nodeType === 1 && e !== A.doc.body; e = e.parentNode) {
        for (const t in PLAIN) if (isFmt(e) && e.getAttribute('style') === PLAIN[t]) off[t] = true;
        for (const t in TAGS)
          if (!off[t] && TAGS[t].includes(e.tagName) && !e.hasAttribute('data-ds-unw')) out[t] = true;
        if (e.tagName === 'SPAN' && isFmt(e)) {
          if (out.color == null && e.style.color) out.color = e.style.color;
          if (out.bg == null && e.style.backgroundColor) out.bg = e.style.backgroundColor;
        }
      }
    } catch (e) { }
    return out;
  }
  function slideList() {
    const r = S.finderRes();
    return r && r.slides && A.det && A.det.mode !== 'headings' && r.slides.length ? r.slides : null;
  }
  function textNodes(root) {
    const out = [], tw = A.doc.createTreeWalker(root, 4, { acceptNode: n => {
      for (let p = n.parentNode; p && p !== root; p = p.parentNode) if (SKIP.test(p.tagName)) return 2;
      return 1;
    } });
    for (let n = tw.nextNode(); n; n = tw.nextNode()) out.push(n);
    return out;
  }
  function editedHere(node) {
    const E = ownerOf(node), id = E && srcId(E);
    if (id == null) return false;
    const re = new RegExp('(^|:)' + id + '(:|$)');
    for (const k of A.S.state.keys()) if (re.test(k)) return true;
    return false;
  }
  function search(keepCur) {
    const f = st.find;
    f.list = [];
    f.count = f.okCount = 0;
    const q = f.q;
    const sl = A.doc && slideList();
    if (q && sl)
      sl.forEach((s, i) => {
        if (!s || !s.isConnected) return;
        const nodes = textNodes(s), offs = [];
        let full = '';
        for (const n of nodes) { offs.push(full.length); full += n.data; }
        let hay = full, nd = q;
        if (!f.cs) {
          const a = full.toLowerCase(), b = q.toLowerCase();
          if (a.length === full.length && b.length === q.length) { hay = a; nd = b; }
        }
        for (let p = hay.indexOf(nd); p >= 0; p = hay.indexOf(nd, p + nd.length)) {
          let a = 0;
          while (a + 1 < offs.length && offs[a + 1] <= p) a++;
          let b = a;
          while (b + 1 < offs.length && offs[b + 1] < p + nd.length) b++;
          const node = nodes[a], off = p - offs[a];
          let ok = a === b, why = ok ? '' : 'split across tags';
          if (ok) {
            if (newRoot(node.parentNode))
              ok = true;
            else if (!slotOf(node)) {
              ok = false;
              why = editedHere(node)
                ? 'changed by an edit in this session in a way LastPixel cannot match to the file; Bake first, then replace'
                : 'made by the deck\'s script';
            }
          }
          f.list.push({ slide: i, node, off, len: nd.length, ok, why, text: full.slice(p, p + nd.length) });
        }
      });
    f.count = f.list.length;
    f.okCount = f.list.filter(m => m.ok).length;
    if (!keepCur || f.cur >= f.count)
      f.cur = f.count ? Math.max(0, f.list.findIndex(m => m.slide >= A.cur)) : -1;
    render();
    return { count: f.count, okCount: f.okCount };
  }
  async function jump(i) {
    const f = st.find;
    if (!f.count) return;
    f.cur = ((i % f.count) + f.count) % f.count;
    const m = f.list[f.cur];
    render();
    if (m.slide !== A.cur) await S.goSlide(m.slide);
    if (!m.node.isConnected) return;
    const el = ownerOf(m.node);
    S.select(newRoot(el) || (isFmt(m.node.parentNode) ? ownerOf(m.node) : el));
    say('Match ' + (f.cur + 1) + ' of ' + f.count + ' on slide ' + (m.slide + 1) +
        (m.ok ? '.' : ': this one cannot be changed here (' + m.why + ').'));
  }
  function slidesWords(ms) {
    const s = [...new Set(ms.map(m => m.slide + 1))];
    return (s.length > 1 ? 'slides ' : 'slide ') + s.join(', ');
  }
  function replaceItems(items, label) {
    const f = st.find, R = f.r, changes = [], touched = new Map(), slides = new Set();
    const byNode = new Map();
    for (const m of items) { if (!byNode.has(m.node)) byNode.set(m.node, []); byNode.get(m.node).push(m); }
    const res = act(label, () => {
      for (const [node, ms] of byNode) {
        const before = node.data;
        let d = before;
        for (const m of ms.sort((x, y) => y.off - x.off))
          d = d.slice(0, m.off) + R + d.slice(m.off + m.len);
        node.data = d;
        changes.push({ node, before, after: d });
        const E = ownerOf(node), T = newRoot(E) || E;
        if (!touched.has(T)) touched.set(T, []);
        touched.get(T).push(node);
        ms.forEach(m => slides.add(m.slide));
      }
      for (const [E, ns] of touched) writeFor(E, ns);
    }, { undo: () => {
      for (const c of changes) c.node.data = c.before;
      for (const E of touched.keys()) if (owns(E)) E.setAttribute('data-ds-v', '');
      sync();
      for (const i of slides) S.thumbRefresh(i, 'after undo');
    }, redo: () => {
      for (const c of changes) c.node.data = c.after;
      sync();
      for (const i of slides) S.thumbRefresh(i, 'after redo');
    } });
    for (const i of slides) S.thumbRefresh(i, 'after an edit');
    for (const E of touched.keys())
      if (owns(E)) E.setAttribute('data-ds-v', A.S.state.get(E.getAttribute('data-ds-add')).html);
    return res;
  }
  function replaceOne() {
    if (!A.S || busyNow()) return;
    S.commitText();
    const f = st.find;
    search(true);
    if (!f.count) { say('No matches for "' + f.q + '".'); return { n: 0 }; }
    const m = f.list[f.cur < 0 ? 0 : f.cur];
    if (!m.ok)
      return refuse('Not replaced on slide ' + (m.slide + 1) + ': this text is ' + m.why +
          ', so it is not in the file as written. Ask AI.', ownerOf(m.node), 'Please replace "' + f.q +
          '" with "' + f.r + '" on slide ' + (m.slide + 1) + ' (LastPixel could not: the text is ' + m.why + ').');
    try { replaceItems([m], 'replace'); } catch (
      e) { return refuse('Not replaced: ' + e.message, ownerOf(m.node), null); }
    const was = f.cur;
    search(true);
    f.cur = f.count ? Math.min(was, f.count - 1) : -1;
    render();
    say('Replaced 1 match on slide ' + (m.slide + 1) + '. ' + (f.count ? f.count + ' left.' : 'None left.') +
        ' Ctrl+Z undoes it.');
    return { n: 1 };
  }
  function replaceAll() {
    if (!A.S || busyNow()) return;
    S.commitText();
    const f = st.find;
    search(true);
    if (!f.count) { say('No matches for "' + f.q + '".'); return { n: 0 }; }
    const ok = f.list.filter(m => m.ok), no = f.list.filter(m => !m.ok), total = f.count;
    if (ok.length)
      try { replaceItems(ok, 'replace all'); } catch (e) { return refuse('Not replaced: ' + e.message, null, null); }
    const okSl = new Set(ok.map(m => m.slide)).size;
    search(true);
    if (no.length) {
      const msg = (ok.length ? 'Replaced ' + ok.length + ' of ' + total + ' matches on ' + okSl +
          (okSl === 1 ? ' slide' : ' slides') + '. ' : 'Not replaced: ') + no.length + ' not replaced (' +
          slidesWords(no) + '): ' + no[0].why + '. Ask AI.';
      refuse(msg, ownerOf(no[0].node), 'Please replace "' + f.q + '" with "' + f.r + '" on ' + slidesWords(no) +
          ' (LastPixel could not: the text there is ' + no[0].why + ').');
    }
    else
      say('Replaced ' + ok.length + ' matches on ' + okSl + (okSl === 1 ? ' slide' : ' slides') +
          '. Ctrl+Z undoes all of them.');
    return { n: ok.length, refused: no.length };
  }
  let bar = null;
  function makeBar() {
    bar = document.createElement('div');
    bar.id = 'findBar';
    bar.setAttribute('role', 'search');
    bar.hidden = true;
    bar.innerHTML = '<div class="frow2">' +
      '<input id="findQ" type="text" placeholder="Find on all slides" aria-label="Find" spellcheck="false">' +
      '<span id="findCount" aria-live="polite"></span>' +
      '<button id="findClose" class="tb" data-tip="Close (Esc)" aria-label="Close find"><svg><use href="#i-close"/>' +
      '</svg></button></div>'
      + '<div class="frow2">' +
      '<input id="findR" type="text" placeholder="Replace with" aria-label="Replace with" spellcheck="false">' +
      '<button id="findCase" class="tb" data-tip="Match case" aria-label="Match case" aria-pressed="false">' +
      'Aa</button></div>'
      + '<div class="frow2">' +
      '<button id="findPrev" class="tb" data-tip="Previous (Shift+Enter)" aria-label="Previous match">' +
      '&#8593;</button><button id="findNext" class="tb" data-tip="Next (Enter)" aria-label="Next match">' +
      '&#8595;</button><span style="flex:1"></span><button id="findRepl">Replace</button><button id="findAll">' +
      'Replace all</button></div><ul id="findList" aria-label="Matches by slide"></ul>';
    $('stage').appendChild(bar);
    const q = $('findQ'), r = $('findR');
    q.addEventListener('input', () => { st.find.q = q.value; search(); });
    r.addEventListener('input', () => { st.find.r = r.value; });
    for (const x of [q, r])
      x.addEventListener('keydown', e => {
        if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === 'Enter') {
          e.preventDefault();
          if (x === r && (e.ctrlKey || e.metaKey))
            replaceAll();
          else if (x === r)
            replaceOne();
          else
            jump(st.find.cur +
                (e.shiftKey ? -1 : st.find.lastJump === st.find.cur ? 1 : 0)).then(
                  () => { st.find.lastJump = st.find.cur; });
        } else if ((e.ctrlKey || e.metaKey) &&
            /^[fh]$/i.test(e.key)) { e.preventDefault(); (e.key.toLowerCase() === 'h' ? r : q).focus(); }
      });
    $('findClose').onclick = close;
    $('findPrev').onclick = () => jump(st.find.cur - 1);
    $('findNext').onclick = () => jump(st.find.cur + 1);
    $('findRepl').onclick = replaceOne;
    $('findAll').onclick = replaceAll;
    $('findCase').onclick = () => {
      st.find.cs = !st.find.cs;
      $('findCase').classList.toggle('on', st.find.cs);
      $('findCase').setAttribute('aria-pressed', String(st.find.cs));
      search();
    };
    $('findList').addEventListener('click', e => { const li = e.target.closest('li'); if (li) jump(+li.dataset.i); });
  }
  function render() {
    if (!bar) return;
    const f = st.find, no = f.count - f.okCount;
    $('findCount').textContent = !f.q ? '' : !f.count ? 'No matches' : (f.cur + 1) + ' of ' + f.count;
    $('findCount').title = no ? no + ' cannot be changed here (' +
      [...new Set(f.list.filter(m => !m.ok).map(m => m.why))].join('; ') + ')' : '';
    const ul = $('findList');
    ul.textContent = '';
    const per = new Map();
    f.list.forEach((m, i) => {
      if (!per.has(m.slide)) per.set(m.slide, { i, n: 0, no: 0 });
      const p = per.get(m.slide);
      p.n++;
      if (!m.ok) p.no++;
    });
    for (const [s, p] of per) {
      const li = document.createElement('li');
      li.className = 'frow' + (f.list[f.cur] && f.list[f.cur].slide === s ? ' cur' : '') + (p.no === p.n ? ' no' : '');
      li.dataset.i = p.i;
      li.textContent = 'Slide ' + (s + 1) + ': ' + p.n + (p.n === 1 ? ' match' : ' matches') +
        (p.no ? ' (' + p.no + ' can\'t change here: ' + f.list.slice(p.i).find(m => m.slide === s && !m.ok).why +
            ')' : '') ;
      ul.appendChild(li);
    }
    const dis = !A.S || !f.okCount;
    $('findRepl').disabled = dis;
    $('findAll').disabled = dis;
    $('findPrev').disabled = $('findNext').disabled = !f.count;
  }
  function open(replace) {
    if (!bar) makeBar();
    S.commitText();
    bar.hidden = false;
    st.open = true;
    const x = replace ? $('findR') : $('findQ');
    if (!replace && A.editing === null) {
      try {
        const s = A.win && A.win.getSelection();
        const t = s && String(s);
        if (t && t.length < 80 && !/\n/.test(t)) { $('findQ').value = st.find.q = t; }
      } catch (e) { }
    }
    search();
    x.focus();
    x.select();
  }
  function close() {
    if (!bar) return;
    bar.hidden = true;
    st.open = false;
    try { A.frame && A.frame.focus(); } catch (e) { }
  }
  const multiN = () => st.multi.length;
  function top(list) {
    return list.filter(e => e.isConnected && !list.some(o => o !== e && o.contains(e)));
  }
  function setMulti(list) {
    st.multi = list;
    const main = list[0] || null;
    st.keep = true;
    S.select(main);
    st.keep = false;
    drawMulti();
    if (list.length > 1)
      say(list.length + ' parts selected. ' +
          (matchMedia('(pointer:coarse)').matches ? 'Drag to move them, or group them.'
              : 'Drag or use the arrows to move them. Shift+click adds or removes a part; Ctrl+G groups them.'));
  }
  function onSelect(el) { if (!st.keep && st.multi.length) { st.multi = []; drawMulti(); } }
  function toggle(el) {
    if (!el) return;
    let l = st.multi.length ? st.multi.slice() : (A.sel ? [A.sel] : []);
    l = l.includes(el) ? l.filter(x => x !== el) : l.concat(el);
    if (l.length < 2) {
      st.multi = [];
      S.select(l[0] || null);
      drawMulti();
      return;
    }
    setMulti(l);
  }
  function drawMulti() {
    const ov = $('overlay');
    for (const b of [...ov.querySelectorAll('.msel')]) b.remove();
    if (S.gr()) S.gr().draw();
    if (st.multi.length < 2) return;
    for (const el of st.multi) {
      if (!el.isConnected) continue;
      const r = S.frameToStage(el.getBoundingClientRect()), b = document.createElement('div');
      b.className = 'msel';
      Object.assign(b.style, {
        left: r.x - 2 + 'px',
        top: r.y - 2 + 'px',
        width: r.w + 4 + 'px',
        height: r.h + 4 +
          'px'
      });
      ov.appendChild(b);
    }
  }
  function pickable(el) {
    return el && el.nodeType === 1 && !SKIP.test(el.tagName) && !isFmt(el) &&
      (owns(el) || (el.hasAttribute('data-ds') && !newRoot(el)));
  }
  function marqueeSelect(rc) {
    const sl = S.curSlideEl();
    if (!sl) return [];
    const x0 = Math.min(rc.x0, rc.x1), x1 = Math.max(rc.x0, rc.x1), y0 = Math.min(rc.y0, rc.y1),
      y1 = Math.max(rc.y0, rc.y1);
    const inside = [...sl.querySelectorAll('*')].filter(e => {
      if (!pickable(e)) return false;
      const b = e.getBoundingClientRect();
      return b.width > 0 && b.height > 0 && b.left >= x0 && b.right <= x1 && b.top >= y0 && b.bottom <= y1 &&
        (!e.checkVisibility || e.checkVisibility({ checkVisibilityCSS: true }));
    });
    const list = S.gr() ? S.gr().expand(top(inside)) : top(inside);
    if (list.length > 1)
      setMulti(list);
    else {
      st.multi = [];
      S.select(list[0] || null);
      drawMulti();
    }
    return list;
  }
  let g = null;
  function emptyCanvas(t) {
    const sl = S.curSlideEl();
    return !t || (t === sl && !(A.det && A.det.mode === 'headings')) || S.slideBox(t);
  }
  function down(e, t) {
    if (e.button !== 0) return false;
    const GR = S.gr(), add = e.shiftKey || (GR && GR.st.adding);
    if (add && t && !emptyCanvas(t)) {
      if (A.editing) S.commitText();
      const x = newRoot(t) || t, m = GR && GR.members(x);
      if (m) {
        const l = st.multi.length ? st.multi.slice() : A.sel ? (GR.members(A.sel) || [A.sel]) : [],
          has = m.every(q => l.includes(q)), r = has ? l.filter(q => !m.includes(q))
          : [...l, ...m.filter(q => !l.includes(q))];
        if (r.length > 1)
          setMulti(r);
        else {
          st.multi = [];
          S.select(r[0] || null);
          drawMulti();
        }
      } else {
        if (!st.multi.length && A.sel && GR && GR.members(A.sel)) st.multi = GR.members(A.sel).slice();
        toggle(x);
      }
      return true;
    }
    if (GR && GR.st.adding) GR.st.adding = false;
    if (GR && emptyCanvas(t)) { GR.st.inside = null; GR.st.pieceOf = null; }
    if (GR && t && !emptyCanvas(t)) {
      const x = newRoot(t) || t, m = GR.press(e, x);
      if (m && !(st.multi.length === m.length && m.every(q => st.multi.includes(q)))) {
        setMulti(m);
        g = { kind: 'multi', fresh: true, t: x, x: e.clientX, y: e.clientY, moved: false, els: top(m), before: null };
        return true;
      }
    }
    if (t && st.multi.length > 1 && st.multi.includes(newRoot(t) || t)) {
      g = {
        kind: 'multi',
        t: newRoot(t) || t,
        x: e.clientX,
        y: e.clientY,
        moved: false,
        els: top(st.multi),
        before: null
      };
      return true;
    }
    if (emptyCanvas(t) && A.pickMiss == null && S.curSlideEl()) {
      S.select(t);
      g = { kind: 'marquee', x: e.clientX, y: e.clientY, moved: false };
      return true;
    }
    return false;
  }
  function move(e) {
    if (!g) return false;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.moved && Math.hypot(dx, dy) < 4) return true;
    if (!g.moved) {
      g.moved = true;
      A.cancelDrag = cancel;
      if (g.kind === 'multi') {
        g.before = g.els.map(x => x.getAttribute('style'));
        g.prev = g.els.map(x => S.movePreviewStart(x));
        try { g.hold = S.holdPrep(g.els); } catch (x) { g.hold = null; }
      }
    }
    if (g.kind === 'multi') {
      const k = S.holdMove(e.altKey ? null : g.hold, dx, dy);
      S.drawGuides(k.held ? [S.holdGuide(g.hold)] : null);
      g.prev.forEach(p => p && p(k.dx, k.dy));
      drawMulti();
      S.drawSel();
    }
    else {
      let mq = $('marquee');
      if (!mq) {
        mq = document.createElement('div');
        mq.id = 'marquee';
        $('overlay').appendChild(mq);
      }
      const a = S.frameToStage(
        { left: Math.min(g.x, e.clientX), top: Math.min(g.y, e.clientY), width: Math.abs(dx), height: Math.abs(dy) });
      mq.hidden = false;
      Object.assign(mq.style, { left: a.x + 'px', top: a.y + 'px', width: a.w + 'px', height: a.h + 'px' });
    }
    return true;
  }
  function up(e) {
    if (!g) return false;
    const G = g;
    g = null;
    A.cancelDrag = null;
    const mq = $('marquee');
    if (mq) mq.hidden = true;
    if (G.kind === 'marquee') {
      if (G.moved) {
        const l = marqueeSelect({ x0: G.x, y0: G.y, x1: e.clientX, y1: e.clientY });
        if (!l.length) say('No part lies wholly inside the box.');
      }
      return true;
    }
    if (!G.moved) {
      if (G.fresh) return true;
      const GR = S.gr();
      if (GR && GR.members(G.t)) GR.enter(G.t);
      st.multi = [];
      S.select(G.t);
      drawMulti();
      return true;
    }
    G.els.forEach((x, i) => S.restoreStyle(x, G.before[i]));
    A.dragEndAt = performance.now();
    S.drawGuides(null);
    const to = S.holdMove(e.altKey ? null : G.hold, e.clientX - G.x, e.clientY - G.y);
    if (Math.abs(to.dx) < 1 && Math.abs(to.dy) < 1) {
      drawMulti();
      S.drawSel();
      S.heldNote();
      return true;
    }
    moveMulti(to.dx, to.dy);
    return true;
  }
  function cancel() {
    A.cancelDrag = null;
    if (!g) return false;
    const G = g;
    g = null;
    const mq = $('marquee');
    if (mq) mq.hidden = true;
    if (G.kind === 'multi' && G.moved) { G.els.forEach((x, i) => S.restoreStyle(x, G.before[i])); S.drawGuides(null); }
    drawMulti();
    S.drawSel();
    say('Cancelled: nothing changed.');
    return true;
  }
  function moveMulti(dx, dy) {
    const els = top(st.multi);
    if (busyNow()) return;
    const bad = els.filter(el => !owns(el) && srcId(el) == null &&
        !(P.sourceOf(A.S, el).kind === 'source' && P.sourceOf(A.S, el).scope && !P.sourceOf(A.S, el).clone));
    if (bad.length)
      return refuse('Not moved: ' + bad.length + ' of the ' + els.length + ' selected parts ' +
          (bad.length === 1 ? 'is' : 'are') + ' made by a script. Ask AI.', bad[0], 'Please move these ' +
          els.length + ' parts on slide ' + (A.cur + 1) + ' together by ' + Math.round(dx) + ', ' +
          Math.round(dy) + ' px.');
    const before = els.map(x => x.getAttribute('style'));
    let after = null;
    try {
      act('move ' + els.length + ' parts', () => {
        for (const el of els) {
          if (owns(el)) {
            const k = el.getAttribute('data-ds-add'), m = A.S.state.get(k), { sx, sy } = S.Mover.scaleOf(el);
            setModel(k, Object.assign({}, m, { left: Math.round(m.left + dx / sx), top: Math.round(m.top + dy / sy) }));
            continue;
          }
          S.track(el);
          const r = S.Mover.move(A.S, el, dx, dy, 'translate');
          S.unZero(el);
          S.addProps(el, r.decls);
        }
      },
        { undo: () => {
          els.forEach((x, i) => { if (!owns(x)) S.restoreStyle(x, before[i]); });
          sync();
          drawMulti();
        }, redo: () => {
          els.forEach((x, i) => { if (!owns(x)) S.restoreStyle(x, after[i]); });
          sync();
          drawMulti();
        } });
    } catch (e) {
      els.forEach((x, i) => { if (!owns(x)) S.restoreStyle(x, before[i]); });
      return refuse('Not moved: ' + (e.message || e) + '. Ask AI.', els[0], 'Please move these ' + els.length +
          ' parts on slide ' + (A.cur + 1) + ' together.');
    }
    after = els.map(x => x.getAttribute('style'));
    sync();
    drawMulti();
    S.drawSel();
    say('Moved ' + els.length + ' parts. Ctrl+Z undoes it.');
    return { ok: true, n: els.length };
  }
  function nudgeMulti(dx, dy) {
    const sc = S.Mover.scaleOf(st.multi[0]);
    return moveMulti(dx * sc.sx, dy * sc.sy);
  }
  function deleteMulti() {
    const els = top(st.multi);
    if (busyNow()) return;
    for (const el of els) {
      if (owns(el)) continue;
      const s = P.sourceOf(A.S, el);
      if (s.kind !== 'source' || s.clone || A.S.node(s.id).implied)
        return refuse('Not deleted: ' + 'one of the ' + els.length +
            ' selected parts is made by a script. Ask AI.', el, 'Please delete these ' + els.length +
            ' parts on slide ' + (A.cur + 1) + '.');
      if (S.slidesIn(el)[0])
        return refuse('Not deleted: one of the ' + els.length +
            ' selected parts is a slide or holds slides. Delete slides from the slide list.', el, null);
      const u = S.scriptUses(el);
      if (u.length)
        return refuse('Not deleted: the deck\'s script uses 1 of the ' + els.length + ' selected parts (' +
            u.slice(0, 2).join(', ') + '). Ask AI.', el, 'Please delete these ' + els.length + ' parts on slide ' +
            (A.cur + 1) + ' safely; the deck\'s script uses ' + u.join(', ') + '.');
    }
    const plain = els.filter(x => !owns(x)), spots = plain.map(x => [x, x.parentNode, x.nextSibling]);
    act('delete ' + els.length + ' parts', () => {
      for (const el of els) {
        if (owns(el))
          setModel(el.getAttribute('data-ds-add'), null);
        else { const s = P.sourceOf(A.S, el); A.S.deleteElement(s.id, s.scope); }
      }
    },
      { undo: () => {
        for (const [x, p, n] of spots.slice().reverse())
          p.insertBefore(x, n && n.parentNode === p ? n : null);
        sync();
      }, redo: () => { for (const [x] of spots) x.remove(); sync(); } });
    for (const x of plain) x.remove();
    sync();
    st.multi = [];
    S.select(null);
    drawMulti();
    say('Deleted ' + els.length + ' parts. Ctrl+Z brings them back.');
    return { ok: true, n: els.length };
  }
  function makeButtons() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    const ref = $('bText'), mk = (id, tip, html, cls) => {
      const b = document.createElement('button');
      b.id = id;
      b.className = cls || 'tb';
      b.setAttribute('data-tip', tip);
      b.setAttribute('aria-label', tip.replace(/ \(.*$/, ''));
      b.innerHTML = html;
      return b;
    };
    const add = mk('bAddText', 'Add a text box to this slide',
      '<svg viewBox="0 0 24 24"><path d="M4 6V4h12v2M10 4v14M7 18h6M17 13v6M14 16h6"/></svg><span>Add text</span>',
      'tb lab');
    add.disabled = true;
    const bs = [['bBold', 'Bold (Ctrl+B, while typing)', 'B', 'b'],
      ['bItal', 'Italic (Ctrl+I, while typing)', 'I', 'i'],
      ['bUnder', 'Underline (Ctrl+U, while typing)', 'U', 'u']].map(([id, tip, ch, t]) => {
        const b = mk(id, tip, '<span class="fxb" aria-hidden="true">' + ch + '</span>');
        b.disabled = true;
        b.setAttribute('aria-pressed', 'false');
        b.addEventListener('pointerdown', e => e.preventDefault());
        b.addEventListener('mousedown', e => e.preventDefault());
        b.onclick = () => fmt(t);
        return b;
      });
    ref.parentNode.insertBefore(add, ref);
    for (const b of bs) ref.parentNode.insertBefore(b, ref.nextSibling ? ref.nextSibling : null);
    let at = ref;
    for (const b of bs) { at.after(b); at = b; }
    add.onclick = () => addText();
  }
  function fxRefresh() {
    const a = $('bAddText');
    if (!a) return;
    a.disabled = !A.S || !A.ready;
    const s = fmtState();
    for (const [id, t] of [['bBold', 'b'], ['bItal', 'i'], ['bUnder', 'u']]) {
      const b = $(id);
      b.disabled = !A.editing;
      b.classList.toggle('on', s[t]);
      b.setAttribute('aria-pressed', String(s[t]));
    }
    if (st.open) render();
  }
  function key(e) {
    if (S.gr() && S.gr().key(e)) return true;
    const k = e.key, mod = e.ctrlKey || e.metaKey;
    if (mod && !e.altKey && (k === 'f' || k === 'F' || k === 'h' || k === 'H')) {
      if (A.S)
        open(k === 'h' ||
            k === 'H');
      return true;
    }
    const lo = S.lo();
    if (lo && lo.cur()) {
      const t = mod && !e.altKey && /^[biu]$/i.test(k) ? k.toLowerCase() : mod && inlineKey(e);
      if (t) { if (!e.repeat) lo.use(() => fmt(t)); return true; }
    }
    if (mod && !e.altKey && /^[biu]$/i.test(k)) {
      refuse('Double-click a text to type in it, select some words, then press Ctrl+' + k.toUpperCase() + '.',
        null, null);
      return true;
    }
    const t2 = inlineKey(e);
    if (mod && t2) {
      refuse('Double-click a text to type in it, select some words, then press ' + KEYS[t2] + '.', null, null);
      return true;
    }
    if (k === 'Escape' && g) return cancel();
    if (k === 'Escape' && st.open && !A.sel) { close(); return true; }
    return false;
  }
  function inlineKey(e) {
    if (e.altKey) return null;
    if (e.shiftKey && (e.key === 'x' || e.key === 'X' || e.code === 'KeyX')) return 's';
    if (!e.shiftKey && (e.key === '.' || e.code === 'Period')) return 'sup';
    if (!e.shiftKey && (e.key === ',' || e.code === 'Comma')) return 'sub';
    return null;
  }
  function editKey(e) {
    const k = e.key, mod = e.ctrlKey || e.metaKey;
    if (!mod || e.altKey) return false;
    if (/^[biu]$/i.test(k)) { if (e.type === 'keydown' && !e.repeat) fmt(k.toLowerCase()); return true; }
    const t2 = inlineKey(e);
    if (t2) { if (e.type === 'keydown' && !e.repeat) fmt(t2); return true; }
    if (/^[fh]$/i.test(k)) { if (e.type === 'keydown') open(k === 'h' || k === 'H'); return true; }
    return false;
  }
  function frameReady() {
    st.multi = [];
    g = null;
    sync();
    if (S.gr()) S.gr().reset();
    try {
      A.doc.addEventListener('selectionchange', () => { if (A.editing) fxRefresh(); });
    } catch (e) { }
    if (A.S)
      for (const [k, v] of A.S.state) {
        const m = /^unw:(\d+)$/.exec(k);
        if (!m) continue;
        const el = liveSlideAny(+m[1]);
        if (el && OFF[v]) {
          for (const [p, x] of OFF[v]) el.style.setProperty(p, x);
          el.setAttribute('data-ds-unw', v);
        }
      }
  }
  const liveSlideAny = id => A.doc && A.doc.querySelector('[data-ds="' + id + '"]:not([data-ds-s])');
  function stageDown(e) {
    if (e.button !== 0 || A.mode !== 'edit' || !A.ready || !A.doc || e.target !== $('stage') &&
        e.target !== $('overlay') && e.target !== $('host'))
      return;
    const H = $('host'), sr = $('stage').getBoundingClientRect(),
      fx = (cx, cy) => ({ x: (cx - sr.left - H.offsetLeft) / A.scale, y: (cy - sr.top - H.offsetTop) / A.scale });
    const p0 = fx(e.clientX, e.clientY);
    S.commitText();
    S.select(null);
    g = { kind: 'marquee', x: p0.x, y: p0.y, moved: false };
    const mv = ev => { const p = fx(ev.clientX, ev.clientY); move({ clientX: p.x, clientY: p.y }); }, u = ev => {
      window.removeEventListener('pointermove', mv, true);
      window.removeEventListener('pointerup', u, true);
      const p = fx(ev.clientX, ev.clientY);
      up({ clientX: p.x, clientY: p.y });
    };
    window.addEventListener('pointermove', mv, true);
    window.addEventListener('pointerup', u, true);
  }
  makeButtons();
  $('stage').addEventListener('pointerdown', stageDown);
  return {
    state: st,
    open,
    close,
    search,
    jump,
    next: () => jump(st.find.cur + 1),
    replaceOne,
    replaceAll,
    setQuery: (q, r, cs) => {
      if (!bar) makeBar();
      st.find.q = $('findQ').value = q || '';
      if (r != null) st.find.r = $('findR').value = r;
      if (cs != null) st.find.cs = !!cs;
      return search();
    },
    writableSlots,
    slotAtPos,
    newRoot,
    ownerOf,
    fmt,
    fmtSpan,
    fmtSize,
    sizedSpan,
    fmtState,
    boxStyle,
    addText,
    owns,
    moveNew,
    resizeNew,
    scaleNew,
    scaleModel,
    shiftModel,
    setGroup,
    setMulti,
    top,
    deleteNew,
    commitOwns,
    commit,
    sync,
    toggle,
    marqueeSelect,
    moveMulti,
    nudgeMulti,
    deleteMulti,
    multiN,
    onSelect,
    drawMulti,
    down,
    move,
    up,
    cancel,
    key,
    editKey,
    refresh: fxRefresh,
    render,
    frameReady,
    isFmt,
    slotOf,
    buildRaw
  };
}
