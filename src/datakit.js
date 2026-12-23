// Helpers for data inside a deck.
import { jsStrings } from './jslex.js';

const NUM_Y = /-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
export function numAt(text, start) {
  NUM_Y.lastIndex = start;
  const m = NUM_Y.exec(text);
  return m ? m[0] : '';
}
const JSON_NUM = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/;
const MAX_SCRIPT = 400000;

function jsonLeaves(src, base) {
  const out = [];
  let i = 0;
  const n = src.length;
  const ws = () => { while (i < n && /\s/.test(src[i])) i++; };
  const str = () => {
    const s = i;
    i++;
    while (i < n && src[i] !== '"') {
      if (src[i] === '\\') i++; else if (src[i] === '\n') throw new Error('json');
      i++;
    }
    if (i >= n) throw new Error('json');
    i++;
    return { s, e: i, v: JSON.parse(src.slice(s, i)) };
  };
  const val = (path, depth) => {
    if (depth > 40) throw new Error('json');
    ws();
    const c = src[i];
    if (c === '{') {
      i++;
      ws();
      if (src[i] === '}') { i++; return; }
      for (;;) {
        ws();
        if (src[i] !== '"') throw new Error('json');
        const k = str();
        ws();
        if (src[i++] !== ':') throw new Error('json');
        val(path.concat(k.v), depth + 1);
        ws();
        if (src[i] === ',') { i++; continue; }
        if (src[i] === '}') { i++; return; }
        throw new Error('json');
      }
    }
    if (c === '[') {
      i++;
      ws();
      if (src[i] === ']') { i++; return; }
      for (let k = 0; ; k++) {
        val(path.concat(k), depth + 1);
        ws();
        if (src[i] === ',') { i++; continue; }
        if (src[i] === ']') { i++; return; }
        throw new Error('json');
      }
    }
    if (c === '"') {
      const x = str();
      out.push({ path, type: 'string', start: base + x.s + 1, end: base + x.e - 1, value: x.v });
      return;
    }
    const raw = numAt(src, i);
    if (raw && JSON_NUM.test(raw.replace(/[eE][+-]?\d+$/, ''))) {
      out.push({ path, type: 'number', start: base + i, end: base + i + raw.length, raw, value: +raw });
      i += raw.length;
      return;
    }
    for (const w of ['true', 'false', 'null']) if (src.startsWith(w, i)) { i += w.length; return; }
    throw new Error('json');
  };
  val([], 0);
  ws();
  if (i < n) throw new Error('json');
  return out;
}

const PAIR = /\s*([A-Za-z_$][\w$]*|"x*"|'x*')\s*:\s*(-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|"x*"|'x*')\s*(?=[,}])/dy;

function objLeaves(src, base) {
  const out = [];
  if (src.length > MAX_SCRIPT || !/[{[]/.test(src)) return out;
  const m = src.split('');
  for (const s of jsStrings(src)) for (let i = s.start; i < s.end && i < m.length; i++) m[i] = 'x';
  const ms = m.join('').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, x => ' '.repeat(x.length));
  const stack = [];
  const nameBefore = i => {
    const top = stack[stack.length - 1];
    if (top && top.ch === '[') return top.idx;
    const from = Math.max(0, i - 160), w = ms.slice(from, i),
      r = /(?:([A-Za-z_$][\w$.]*)|(["'])(x*)\2)\s*(:|=(?!=))\s*$/.exec(w);
    if (!r) return null;
    const nm = r[1] != null ? r[1].split('.').pop() : src.slice(from + r.index + 1, from + r.index + 1 + r[3].length);
    return { nm, assign: r[4] === '=' };
  };
  const objCtx = i => {
    let j = i - 1;
    while (j >= 0 && /\s/.test(ms[j])) j--;
    const c = ms[j];
    return c === undefined || '=(,:[?&|'.includes(c) || /\breturn$/.test(ms.slice(Math.max(0, j - 6), j + 1));
  };
  const dataChain = () => {
    if (!stack.length) return false;
    const root = stack[0];
    if (!root.name || typeof root.name !== 'object' || !root.name.assign) return false;
    return stack.every(f => f.ch === '[' || (f.ch === '{' && f.obj));
  };
  const pathOf = () => stack.map((f, k) => k === 0 ? f.name.nm : typeof f.name === 'number' ? f.name : f.name
      ? f.name.nm : '?');
  const tryPair = j => {
    if (!dataChain()) return;
    PAIR.lastIndex = j;
    const r = PAIR.exec(ms);
    if (!r) return;
    const [ks, ke] = r.indices[1], [vs, ve] = r.indices[2];
    const key = /^["']/.test(r[1]) ? src.slice(ks + 1, ke - 1) : r[1], path = pathOf().concat(key);
    if (/^["']/.test(r[2]))
      out.push({ path, type: 'string', start: base + vs + 1, end: base + ve - 1 });
    else
      out.push({ path, type: 'number', start: base + vs, end: base + ve, raw: r[2], value: +r[2] });
  };
  for (let i = 0; i < ms.length; i++) {
    const c = ms[i];
    if (c === '{' || c === '[') {
      const name = nameBefore(i), obj = c === '{' && objCtx(i);
      if (stack.length && stack[stack.length - 1].ch === '[') { }
      stack.push({ ch: c, name, idx: 0, obj });
      if (obj) tryPair(i + 1);
      continue;
    }
    if (c === '(') { stack.push({ ch: c }); continue; }
    if (c === '}' || c === ']' || c === ')') { stack.pop(); continue; }
    if (c === ',') {
      const top = stack[stack.length - 1];
      if (!top) continue;
      if (top.ch === '[') top.idx++; else if (top.ch === '{' && top.obj) tryPair(i + 1);
    }
  }
  return out;
}

const words = k => String(k).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_\-.]+/g, ' ').trim().toLowerCase();

function labelOf(path) {
  if (!path.some(x => typeof x === 'number')) return words(path[path.length - 1]);
  const seg = [];
  for (const x of path) {
    if (typeof x !== 'number')
      seg.push(words(x));
    else if (seg.length && !/ \d+$/.test(seg[seg.length - 1]))
      seg[seg.length - 1] += ' ' + (x + 1);
    else
      seg.push('item ' + (x + 1));
  }
  return seg.join(', ');
}

export function dataIndex(S) {
  if (S._dk) return S._dk;
  const t = S.text, vals = [], code = [], litBy = new Map();
  for (const l of S.literals.lits) litBy.set(l.start, l);
  for (const n of S.sm.nodes) {
    if (n.implied || n.tag !== 'script') continue;
    const body = n.children.find(c => c.t === 't');
    if (!body) continue;
    const type = (n.attrVals.type || '').toLowerCase(), src = t.slice(body.start, body.end);
    let got = [], kind;
    if (/json/.test(type) && !/importmap/.test(type)) {
      kind = 'json';
      if (src.length > MAX_SCRIPT) continue;
      try { got = jsonLeaves(src, body.start); } catch (e) { continue; }
    }
    else if (type === '' || /javascript|ecmascript|module/.test(type)) {
      kind = 'js';
      code.push(src);
      try { got = objLeaves(src, body.start); } catch (e) { got = []; }
    }
    else
      continue;
    for (const v of got) {
      v.src = kind;
      v.script = n.id;
      v.key = v.path.filter(x => typeof x !== 'number').pop();
      if (v.key == null) v.key = String(v.path[v.path.length - 1]);
      v.label = labelOf(kind === 'js' ? v.path.slice(1) : v.path);
      if (v.type === 'string') {
        const l = litBy.get(v.start);
        if (!l) continue;
        v.lit = (kind === 'json' ? 'json' : 'js') + '@' + v.start;
        v.orig = l.cooked;
      }
      else {
        if (!isFinite(v.value)) continue;
        v.lit = 'num@' + v.start;
        v.orig = v.raw;
      }
      vals.push(v);
    }
  }
  const all = code.join('\n;\n'), keys = new Set(vals.map(v => v.key));
  for (const v of vals) {
    const e = String(v.key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    v.read = new RegExp('\\.' + e + '\\b|\\[\\s*[\'"]' + e + '[\'"]\\s*\\]').test(all) ||
      new RegExp('=\\s*["\']' + e + '["\']').test(t);
  }
  return (S._dk = { vals, code: all, keys });
}

export function curRaw(S, v) { const k = 'lit:' + v.lit; return S.state.has(k) ? S.state.get(k) : v.orig; }
export function curVal(S, v) { const r = curRaw(S, v); return v.type === 'number' ? +r : r; }

export function parseShown(text) {
  const s = String(text).replace(/\u2212/g, '-'),
    m = /^(\s*[^\d\-.]*?)(-?(?:\d[\d,\u00A0\u202F]*\d|\d)?(?:\.\d+)?)([^\d]*)$/.exec(s);
  if (!m || !/\d/.test(m[2]) || m[2] === '-') return null;
  const core = m[2];
  if (/[,\u00A0\u202F]/.test(core) && !/^-?\d{1,3}(?:[,\u00A0\u202F]\d{3})+(?:\.\d+)?$/.test(core))
    return null;
  if (/-/.test(m[1]) || /\d/.test(m[3])) return null;
  const clean = core.replace(/[,\u00A0\u202F]/g, ''), num = +clean;
  if (!isFinite(num)) return null;
  return {
    pre: m[1],
    core,
    suf: m[3],
    clean,
    num,
    group: /[,\u00A0\u202F]/.test(core) ? core.match(/[,\u00A0\u202F]/)[0] : (Math.abs(num) >= 1000 ? '' : null),
    dec: (clean.split('.')[1] || '').length
  };
}

export function typedNumber(oldShown, typed) {
  let s = String(typed).replace(/\u2212/g, '-').trim();
  const pre = oldShown.pre.trim(), suf = oldShown.suf.trim();
  if (pre && s.startsWith(pre)) s = s.slice(pre.length).trim();
  if (suf && s.endsWith(suf)) s = s.slice(0, -suf.length).trim();
  if (!/^-?(?:\d{1,3}(?:[,\u00A0\u202F]\d{3})+|\d+)?(?:\.\d+)?$/.test(s) || !/\d/.test(s))
    return null;
  let c = s.replace(/[,\u00A0\u202F]/g, '');
  if (c.startsWith('.')) c = '0' + c;
  if (c.startsWith('-.')) c = '-0' + c.slice(1);
  c = c.replace(/^(-?)0+(?=\d)/, '$1');
  return JSON_NUM.test(c) ? c : null;
}

export function formatLike(shown, raw) {
  const n = +raw;
  let s = shown.dec && !/\./.test(raw) ? n.toFixed(shown.dec) : String(raw);
  if (shown.group) {
    const [a, b] = s.split('.');
    const neg = a.startsWith('-'), d = neg ? a.slice(1) : a;
    s = (neg ? '-' : '') + d.replace(/\B(?=(\d{3})+(?!\d))/g, shown.group) + (b != null ? '.' + b : '');
  }
  return s;
}

export function linkedKeys(S, el) {
  const I = dataIndex(S), out = new Set();
  for (let e = el, d = 0; e && e.nodeType === 1 && d < 3; e = e.parentElement, d++) {
    for (const a of e.attributes) if (I.keys.has(a.value)) out.add(a.value);
    if (e.id) for (const k of keysNear(I, e.id)) out.add(k);
  }
  return out;
}

function keysNear(I, id) {
  if (!I.near) I.near = new Map();
  if (I.near.has(id)) return I.near.get(id);
  const out = new Set(), c = I.code;
  I.near.set(id, out);
  if (!c || id.length < 2) return out;
  for (const q of ["'" + id + "'", '"' + id + '"', '#' + id + "'", '#' + id + '"']) {
    for (let i = c.indexOf(q); i >= 0; i = c.indexOf(q, i + 1)) {
      let a = i;
      while (a > 0 && !/[;\n{}]/.test(c[a - 1]) && i - a < 400) a--;
      let b = i + q.length;
      while (b < c.length && !/[;\n]/.test(c[b]) && b - i < 400) b++;
      const w = c.slice(a, b), re = /\.([A-Za-z_$][\w$]*)|\[\s*['"]([^'"]+)['"]\s*\]/g;
      let m;
      while ((m = re.exec(w))) { const k = m[1] || m[2]; if (I.keys.has(k)) out.add(k); }
    }
  }
  return out;
}

export function resolve(S, el, text, type) {
  const I = dataIndex(S);
  if (!I.vals.length) return { why: 'nodata', list: [] };
  let cands;
  if (type === 'string') {
    const t = String(text).trim();
    cands = I.vals.filter(v => v.type === 'string' && String(curVal(S, v)).trim() === t && t);
  }
  else {
    const sh = parseShown(text);
    if (!sh) return { why: 'none', list: [] };
    cands = I.vals.filter(v => v.type === 'number' && curVal(S, v) === sh.num);
  }
  if (cands.length === 1) return { v: cands[0] };
  if (!cands.length) return { why: 'none', list: [] };
  const lk = el ? linkedKeys(S, el) : new Set(), tied = cands.filter(v => lk.has(v.key));
  if (tied.length === 1) return { v: tied[0] };
  const read = cands.filter(v => v.read);
  if (!tied.length && read.length === 1) return { v: read[0] };
  return { why: 'many', list: tied.length > 1 ? tied : cands };
}

export function dataTyped(S, el, oldText, newText, prev) {
  const sh = parseShown(oldText);
  if (!sh) return prev;
  if (prev && prev.ok && (/^attribute/.test(prev.how) || (/^whole /.test(prev.how) && !prev.guess)))
    return prev;
  let I;
  try { I = dataIndex(S); } catch (e) { return prev; }
  const r = resolve(S, el, oldText, 'number');
  if (r.v) {
    const raw = typedNumber(sh, newText);
    if (raw == null)
      return { ok: false, data: 'nan', reason: 'this number comes from the deck\'s data (' + r.v.label +
          '), so only a number can go here, for example ' + formatLike(sh, String(sh.num + 1)) };
    return {
      ok: true,
      how: 'number in the deck\'s data (' + r.v.label + ')',
      key: r.v.lit,
      value: raw,
      data: { label: r.v.label, lit: r.v.lit, oldShown: oldText.trim(), newShown: newText.trim() }
    };
  }
  if (prev && prev.ok && r.why !== 'many') return prev;
  if (r.why === 'many')
    return { ok: false, data: 'ambiguous', reason: 'the deck\'s data holds ' + sh.core + ' in ' + r.list.length +
        ' places (' + r.list.slice(0, 3).map(v => v.label).join(', ') +
        '), so LastPixel cannot tell which one this part shows' };
  if (I.vals.length)
    return { ok: false, data: 'computed',
      reason: 'the deck\'s script works out this number from other values (the deck\'s data does not hold ' +
        sh.core + '), so it cannot be typed over here' };
  return prev;
}

export function datakit(K) {
  const { A, P } = K;
  const track = new Map();
  const say = (m, k, acts) => K.status(m, k, acts || []);
  const ok = () => A.S && A.doc && A.mode === 'edit';
  function valuesOf(el) {
    if (!el || !A.S) return [];
    let I;
    try { I = dataIndex(A.S); } catch (e) { return []; }
    if (!I.vals.length) return [];
    const out = [], seen = new Set(), add = (v, node, shown) => {
      if (seen.has(v.lit) || out.length >= 8) return;
      seen.add(v.lit);
      out.push({ v, node, shown });
    };
    const w = A.doc.createTreeWalker(el, 4);
    let n, k = 0;
    while ((n = w.nextNode()) && k++ < 60) {
      if (n.parentElement && n.parentElement.closest('script,style,template')) continue;
      const t = n.data.trim();
      if (!t || t.length > 80) continue;
      const own = n.parentElement || el;
      const sh = parseShown(t);
      if (sh) { const r = resolve(A.S, own, t, 'number'); if (r.v) add(r.v, n, t); }
      const rs = resolve(A.S, own, t, 'string');
      if (rs.v) add(rs.v, n, t);
    }
    const lk = new Set();
    for (const e of [el, ...el.querySelectorAll('*')].slice(0, 60))
      for (const a of e.attributes) if (I.keys.has(a.value)) lk.add(a.value);
    for (const key of lk) {
      const vs = I.vals.filter(v => v.key === key);
      if (vs.length === 1) add(vs[0], null, null);
    }
    return out;
  }
  function write(el, item, text) {
    const v = item.v, S = A.S;
    let raw, shownNew = null;
    if (v.type === 'number') {
      const sh = item.shown != null ? parseShown(item.shown) : parseShown(curRaw(S, v));
      raw = typedNumber(sh || parseShown('0'), text);
      if (raw == null) {
        say('Not changed: "' + v.label + '" is a number in the deck\'s data, so type a number (for example ' +
            formatLike(sh || parseShown('0'), String(curVal(S, v))) + ').', 'warn');
        return { refused: true };
      }
      if (sh && item.shown != null) shownNew = sh.pre + formatLike(sh, raw) + sh.suf;
    } else {
      raw = String(text);
      if (item.shown != null && String(curVal(S, v)).trim() === item.shown) shownNew = raw.trim();
    }
    if (raw === String(curRaw(S, v))) return { same: true };
    K.commitText();
    const node = item.node && item.node.isConnected ? item.node : null, before = node ? node.data : null;
    const after = node && shownNew != null ? before.replace(item.shown, shownNew) : before;
    const res = K.act('data value', () => S.setLiteral(v.lit, raw),
      { undo: () => { if (node) node.data = before; }, redo: () => { if (node) node.data = after; } });
    if (!res.n) return { same: true };
    if (node) node.data = after;
    track.set(v.lit, { slide: A.cur, shown: shownNew, label: v.label, v });
    if (shownNew != null) {
      say('The deck\'s data changes ("' + v.label + '"); checking that the edited deck shows it...');
      A.verifying = K.verify(A.hist[A.hist.length - 1], [{ old: item.shown, new: shownNew, data: true }]);
    }
    else
      say('Changed "' + v.label + '" in the deck\'s data. Bake to save it.', 'ok');
    K.drawSel();
    K.refresh();
    return { ok: true, raw };
  }
  function noteTyped(report) {
    for (const x of report || [])
      if (x.ok && x.data && x.data.lit)
        track.set(x.data.lit, { slide: A.cur, shown: x.data.newShown, label: x.data.label });
  }
  let box = null, sec = null, lastKey = '', lastCk = '', lastOn = false, sid = 0;
  function panel(section) { sec = section; box = section.querySelector('.xbox'); }
  function render(el) {
    if (!sec) return false;
    const ck = el && A.S ? (A.S._dkId || (A.S._dkId = ++sid)) + '|' + A.cur + '|' + A.mode + '|' +
      (el.getAttribute('data-ds') || el.tagName) + '|' + A.S.history.length + '|' + A.S.state.size + '|' +
      (el.textContent || '').slice(0, 200) : '-';
    if (ck === lastCk) return lastOn;
    lastCk = ck;
    const items = ok() && el ? valuesOf(el) : [];
    const key = (el ? A.S._dkId + ':' + el.getAttribute('data-ds') + '|' + (el.textContent || '').slice(0, 60)
        : '-') + '|' + items.map(x => x.v.lit + '=' + curRaw(A.S, x.v)).join(',');
    lastOn = items.length > 0;
    if (box.contains(document.activeElement) && key.split('|')[0] === lastKey.split('|')[0])
      return lastOn;
    if (key === lastKey) return lastOn;
    lastKey = key;
    box.innerHTML = '';
    items.forEach((it, i) => {
      const row = document.createElement('label');
      row.className = 'xdata';
      const sp = document.createElement('span');
      sp.textContent = it.v.label;
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.id = 'xData' + i;
      inp.dataset.lit = it.v.lit;
      inp.value = String(curVal(A.S, it.v));
      inp.setAttribute('aria-label', it.v.label + ' (in the deck\'s data)');
      inp.spellcheck = false;
      if (it.v.type === 'number') inp.inputMode = 'decimal';
      const go = () => {
        const r = write(el, it, inp.value);
        if (r && r.refused) { inp.value = String(curVal(A.S, it.v)); }
        lastKey = lastCk = '';
      };
      inp.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); go(); } else if (e.key === 'Escape') {
          e.preventDefault();
          inp.value = String(curVal(A.S, it.v));
          inp.blur();
        }
      });
      inp.addEventListener('change', go);
      row.append(sp, inp);
      box.appendChild(row);
    });
    return items.length > 0;
  }
  async function bakeCheck(txt) {
    const items = [];
    for (const [lit, x] of track) {
      if (x.shown == null) continue;
      const S = A.S;
      const k = 'lit:' + lit;
      const v = dataIndex(S).vals.find(y => y.lit === lit);
      if (!v || !S.state.has(k) || S.state.get(k) === v.orig) continue;
      items.push(Object.assign({ lit }, x));
    }
    if (!items.length) return null;
    const bySlide = new Map();
    for (const it of items) {
      if (!bySlide.has(it.slide)) bySlide.set(it.slide, []);
      bySlide.get(it.slide).push(it);
    }
    const bad = [];
    let err = null;
    try {
      K.busy('Checking that the changed numbers show in the saved deck...');
      for (const [sl, list] of bySlide) {
        if (sl !== A.cur && A.det && A.det.count > sl) await K.goSlide(sl);
        const seen = await renderTexts(txt);
        for (const it of list) if (!seen.some(t => sameShown(t, it.shown))) bad.push(it);
      }
    } catch (e) { err = e.message || String(e); }
    try { K.busy(''); } catch (e) { }
    A.lastDataCheck = { checked: items.length, bad: bad.map(b => b.label), error: err };
    if (err) bad.push({ label: items[0].label, why: 'the check could not run (' + err + ')' });
    if (!bad.length) return null;
    const list = bad.slice(0, 6).map(b => '<li>' +
        K.escHtml('"' + b.label + '": ' + (b.why || 'the saved deck does not show ' + b.shown)) + '</li>').join('');
    const c = await K.modal('A changed number would not show in the saved deck',
      '<p>LastPixel opened the saved deck in a hidden frame. There:</p><ul>' + list +
        '</ul><p class="small">Nothing has been written yet. AI can change the deck\'s data or script. "Bake anyway" saves every edit as it is.</p>',
      [['Cancel', 'cancel'], ['Bake anyway', 'anyway'], ['Ask AI', 'claude', true]]);
    if (c === 'anyway') return null;
    if (c === 'claude') {
      say('Not baked. Ask AI to change the value in the deck\'s data.', 'warn');
      K.handOff(null, 'changing "' + bad[0].label + '" in the deck\'s data to ' + bad[0].shown);
      return { data: A.lastDataCheck, choice: c };
    }
    say('Bake cancelled: a changed number would not show in the saved deck.', 'warn');
    return { data: A.lastDataCheck, choice: c };
  }
  function renderTexts(txt) {
    const visible = doc => {
      const w = doc.createTreeWalker(doc.body, 4), out = [];
      let n;
      while ((n = w.nextNode())) {
        if (n.parentElement.closest('script,style,template')) continue;
        if (n.data.trim()) out.push(n.data);
      }
      return out;
    };
    return new Promise((res, rej) => {
      const f = document.createElement('iframe');
      f.setAttribute('sandbox', P.DECK_SANDBOX);
      f.style.cssText = K.HIDDEN_FRAME_CSS;
      f.width = K.FRAME_W;
      f.height = K.FRAME_H;
      f.tabIndex = -1;
      f.setAttribute('aria-hidden', 'true');
      document.body.appendChild(f);
      const tm = setTimeout(() => { f.remove(); rej(new Error('the saved deck did not open within 15 s')); }, 15000);
      f.onload = () => {
        try {
          const h = A.win.location.hash;
          if (h) f.contentWindow.location.hash = h;
          const nv = A.det && A.det.nav;
          if (nv && nv.method === 'call' && nv.detail) K.navCall(f.contentWindow);
        } catch (e) { }
        let last = null, same = 0;
        const t0 = performance.now();
        const poll = () => {
          let t = [];
          try { t = visible(f.contentDocument); } catch (e) { }
          const k = JSON.stringify(t);
          same = k === last ? same + 1 : 0;
          last = k;
          const el = performance.now() - t0;
          if ((el >= 900 && same >= 4) || el >= 6000) {
            clearTimeout(tm);
            f.remove();
            res(t);
          } else
            setTimeout(poll, 150);
        };
        setTimeout(poll, 300);
      };
      f.srcdoc = P.stampedCopy({ text: txt, nodes: P.buildSourceMap(txt).nodes },
        { shim: true }).replace(/ data-ds="\d+"/g, '');
    });
  }
  const sameShown = (x, n) => {
    x = String(x).trim();
    n = String(n).trim();
    if (x === n) return true;
    const a = parseShown(x), b = parseShown(n);
    return !!(a && b && a.num === b.num && a.pre.trim() === b.pre.trim() && a.suf.trim() === b.suf.trim());
  };
  return { panel, render, write, noteTyped, bakeCheck, valuesOf, track, sameShown };
}
