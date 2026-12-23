// Finds and changes colours in a deck.
const COLORISH = /colou?r|^background|^border|^outline|^fill$|^stroke$|shadow|^--|^column-rule|^text-decoration|^filter$|^backdrop-filter$|^mask/;
const FN = /^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)$/i, GRAD = /^(repeating-)?(linear|radial|conic)-gradient$/i;
const PRES = ['fill', 'stroke', 'stop-color', 'flood-color', 'lighting-color', 'color', 'bgcolor'];
const idc = c => c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' || c >= '0' && c <= '9' || c === '-' || c === '_' ||
  c > '\x7f';

export function valueTokens(v, prop, toks = [], vars = []) {
  const colorish = COLORISH.test(prop);
  let grad = null;
  const close = i => {
    let d = 0, q = null;
    for (; i < v.length; i++) {
      const c = v[i];
      if (q) { if (c === '\\') i++; else if (c === q) q = null; } else if (c === '"' || c === "'")
        q =
        c;
      else if (c === '(') d++; else if (c === ')' && !--d) return i;
    }
    return v.length - 1;
  };
  for (let i = 0; i < v.length; i++) {
    const c = v[i];
    if (grad && i > grad[1]) grad = null;
    if (c === '"' || c === "'") { for (i++; i < v.length && v[i] !== c; i++) if (v[i] === '\\') i++; continue; }
    if (c === '/' && v[i + 1] === '*') {
      i = v.indexOf('*/', i + 2);
      if (i < 0) break;
      i++;
      continue;
    }
    if (c === '#' && !(i && idc(v[i - 1]))) {
      let j = i + 1;
      while (j < v.length && /[0-9a-fA-F]/.test(v[j])) j++;
      const n = j - i - 1;
      if ((n === 3 || n === 4 || n === 6 || n === 8) &&
          !(j < v.length && idc(v[j]))) { toks.push({ s: i, e: j, raw: v.slice(i, j), t: 'hex', g: grad }); i = j - 1; }
      continue;
    }
    if (idc(c) && !(c >= '0' && c <= '9') && !(i && (idc(v[i - 1]) || v[i - 1] === '.' || v[i - 1] === '#'))) {
      let j = i;
      while (j < v.length && idc(v[j])) j++;
      const w = v.slice(i, j);
      if (v[j] === '(') {
        const e = close(j);
        if (/^url$/i.test(w)) { i = e; continue; }
        if (/^var$/i.test(w)) {
          const m = /^\s*(--[^\s,)]+)/.exec(v.slice(j + 1, e));
          if (m) vars.push(m[1]);
          i = j;
          continue;
        }
        if (GRAD.test(w)) {
          grad = [i, e + 1];
          i = j;
          continue;
        }
        if (FN.test(w)) {
          const raw = v.slice(i, e + 1);
          toks.push({ s: i, e: e + 1, raw, t: 'fn', g: grad, dyn: /var\(|calc\(|from /.test(raw) });
          const m = raw.match(/var\(\s*(--[^\s,)]+)/g);
          if (m) m.forEach(x => vars.push(x.replace(/var\(\s*/, '')));
          i = e;
          continue;
        }
        i = j;
        continue;
      }
      if (colorish && !w.startsWith('--') && /^[a-zA-Z]+$/.test(w) && w.length > 2)
        toks.push({ s: i, e: j, raw: w, t: 'id', g: grad });
      i = j - 1;
    }
  }
  return { toks, vars };
}

export function scanCss(css, out = [], inline = false) {
  let i = 0;
  const n = css.length;
  const stack = [{ sel: inline ? '' : null, ats: [], kf: false, skip: false }];
  const skipTo = () => {
    let d = 0;
    for (; i < n; i++) {
      const c = css[i];
      if (c === '"' || c === "'") { for (i++; i < n && css[i] !== c; i++) if (css[i] === '\\') i++; }
      else if (c === '/' && css[i + 1] === '*') { const k = css.indexOf('*/', i + 2); i = k < 0 ? n : k + 1; }
      else if (c === '(')
        d++;
      else if (c === ')')
        d--;
      else if (!d && (c === ';' || c === '{' || c === '}')) return i;
    }
    return n;
  };
  while (i < n) {
    const st = i, end = skipTo(), ch = css[end], top = stack[stack.length - 1];
    const lead = /^(?:\s|\/\*[^]*?\*\/)*/.exec(css.slice(st, end))[0].length, chunk = css.slice(st + lead, end);
    if (ch === '{') {
      const pre = chunk.trim();
      let f;
      if (pre[0] === '@') {
        const nm = /^@([\w-]+)/.exec(pre)[1].toLowerCase();
        f = {
          sel: top.sel,
          ats: top.ats.concat(pre),
          kf: top.kf || /keyframes$/.test(nm),
          skip: top.skip || /^(font-face|property|page|counter-style|font-feature-values)$/.test(nm)
        };
      }
      else if (top.kf)
        f = { ...top, sel: top.sel, kfSel: pre };
      else
        f = { ...top, sel: top.sel == null || top.sel === '' ? pre
            : (pre.includes('&') ? pre.replace(/&/g, ':is(' + top.sel + ')') : ':is(' + top.sel + ') ' + pre) };
      stack.push(f);
    } else {
      const ci = chunk.indexOf(':');
      if (ci > 0 && top.sel != null && !top.skip) {
        const prop = chunk.slice(0, ci).trim().toLowerCase();
        let val = chunk.slice(ci + 1);
        const imp = /!\s*important\s*$/i.test(val), vs = st + lead + ci + 1;
        if (/^(--)?[\w-]+$/.test(prop))
          out.push({ prop, vs, ve: vs + val.length, val, imp, sel: top.sel, ats: top.ats, kf: top.kf });
      }
      if (ch === '}' && stack.length > 1) stack.pop();
    }
    i = end + 1;
  }
  return out;
}

export function scanSource(session) {
  const sites = [], decls = [], nodes = session.sm.nodes;
  const push = (d, where, node, extra) => {
    const { toks, vars } = valueTokens(d.val, d.prop);
    const di = decls.push({
      where,
      node,
      prop: d.prop,
      sel: d.sel,
      ats: d.ats,
      kf: d.kf,
      imp: d.imp,
      vs: d.vs,
      ve: d.ve,
      val: d.val,
      vars,
      n: toks.length
    }) - 1;
    for (const t of toks)
      sites.push({
        i: sites.length,
        d: di,
        where,
        node,
        prop: d.prop,
        sel: d.sel,
        ats: d.ats,
        kf: d.kf,
        s: d.vs + t.s,
        e: d.vs + t.e,
        raw: t.raw,
        t: t.t,
        dyn: !!t.dyn,
        g: t.g && [d.vs + t.g[0], d.vs + t.g[1]],
        ...extra
      });
  };
  for (const nd of nodes) {
    if (nd.inTemplate) continue;
    if (nd.tag === 'style') {
      const tx = nd.children.filter(c => c.t === 't');
      if (tx.length === 1) for (const d of scanCss(tx[0].value)) push(d, 'css', nd.id);
      continue;
    }
    const a = nd.attrVals;
    if (a.style) for (const d of scanCss(a.style, [], true)) push(d, 'inline', nd.id);
    for (const p of PRES)
      if (a[p] != null && nd.tag !== 'font' | p !== 'bgcolor') {
        const v = a[p];
        if (/^\s*(none|inherit|currentcolor|transparent|url\()/i.test(v) || !v.trim()) continue;
        push({ prop: p, vs: 0, ve: v.length, val: v, sel: '', ats: [], kf: false, imp: false }, 'attr', nd.id);
      }
  }
  return { sites, decls };
}

const PROPS = ['color', 'background-color', 'background-image', 'border-top-color', 'border-right-color',
  'border-bottom-color', 'border-left-color', 'outline-color', 'fill', 'stroke', 'box-shadow', 'text-shadow',
  'text-decoration-color', 'column-rule-color', 'stop-color', 'flood-color', '-webkit-text-stroke-color',
  'border-image-source', 'filter', 'backdrop-filter', 'mask-image', '-webkit-text-fill-color'];
const CRE = /(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\((?:[^()]|\([^()]*\))*\)/g,
  GRE = /(?:repeating-)?(?:linear|radial|conic)-gradient\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g;

export function makeNorm(doc) {
  const cache = new Map(), p = doc.createElement('i');
  p.style.display = 'none';
  return raw => {
    if (cache.has(raw)) return cache.get(raw);
    let r = null;
    const k = raw.trim().toLowerCase();
    if (!/^(inherit|initial|unset|revert|revert-layer|currentcolor|transparent|none|auto)$/.test(k) &&
        CSS.supports('color', raw)) {
          p.style.color = '';
          p.style.color = raw;
          (doc.body || doc.documentElement).appendChild(p);
          r = doc.defaultView.getComputedStyle(p).color;
          p.remove();
        }
    cache.set(raw, r);
    return r;
  };
}

const alpha0 = c => /^rgba\(.*,\s*0\)$/.test(c) || /\/\s*0\)$/.test(c);

export function painted(el, pseudo, win) {
  const cs = win.getComputedStyle(el, pseudo || null), out = [], g = p => cs.getPropertyValue(p);
  if (pseudo && (g('content') === 'none' || g('content') === 'normal')) return out;
  if (g('display') === 'none' && !pseudo) { }
  const add = (c, role, prop, grad) => { if (c && !alpha0(c)) out.push({ c, role, prop, grad }); };
  const svg = el.namespaceURI === 'http://www.w3.org/2000/svg',
    each = (s, f) => { const m = s.match(CRE); if (m) m.forEach(f); };
  if (svg) {
    if (!/^(svg|g|defs|lineargradient|radialgradient|clippath|mask|symbol|filter|pattern|marker|style|title|desc|stop|fe\w+)$/i.test(
      el.localName)) {
        if (!/^(none|url)/.test(g('fill')) && !/^(line|polyline)$/.test(el.localName))
          add(g('fill'), 'fill', 'fill');
        if (!/^(none|url)/.test(g('stroke'))) add(g('stroke'), 'line', 'stroke');
      }
    if (el.localName === 'stop') add(g('stop-color'), 'gradient', 'stop-color');
    if (el.localName === 'svg') add(g('background-color'), 'fill', 'background-color');
    return out;
  }
  let hasText = !!pseudo && /"/.test(g('content'));
  if (!pseudo)
    for (const n of el.childNodes)
      if (n.nodeType === 3 && /\S/.test(n.nodeValue)) { hasText = true; break; }
  if (hasText || /^(input|textarea|select|button|hr|li)$/i.test(el.localName)) {
    const tf = g('-webkit-text-fill-color');
    add(tf && tf !== g('color') ? tf : g('color'), 'text', tf && tf !== g('color') ? '-webkit-text-fill-color'
        : 'color');
    if (parseFloat(g('-webkit-text-stroke-width')) > 0)
      add(g('-webkit-text-stroke-color'), 'line', '-webkit-text-stroke-color');
    if (g('text-decoration-line') !== 'none')
      add(g('text-decoration-color'), 'line', 'text-decoration-color');
    each(g('text-shadow'), c => add(c, 'shadow', 'text-shadow'));
  }
  add(g('background-color'), 'fill', 'background-color');
  for (const p of ['background-image', 'border-image-source']) {
    const v = g(p), gm = v.match(GRE);
    if (gm)
      gm.forEach(gr => { out.push({ c: gr, role: 'gradient', prop: p, grad: (gr.match(CRE) || []) }); });
  }
  for (const s of ['top', 'right', 'bottom', 'left'])
    if (g('border-' + s + '-style') !== 'none' && parseFloat(g('border-' + s + '-width')) > 0)
      add(g('border-' + s + '-color'), 'line', 'border-' + s + '-color');
  if (g('outline-style') !== 'none' && parseFloat(g('outline-width')) > 0 && g('outline-style') !== 'auto')
    add(g('outline-color'), 'line', 'outline-color');
  each(g('box-shadow'), c => add(c, 'shadow', 'box-shadow'));
  each(g('filter'), c => add(c, 'shadow', 'filter'));
  if (g('column-rule-style') !== 'none' && parseFloat(g('column-rule-width')) > 0 && g('column-count') !== 'auto')
    add(g('column-rule-color'), 'line', 'column-rule-color');
  return out;
}

const PSE = /::?(before|after|marker|placeholder|selection|first-line|first-letter|backdrop|file-selector-button)\b/i,
  STATE = /:(hover|focus|active|focus-visible|focus-within|visited|target|checked|disabled)\b/i;

function splitSel(s) {
  const out = [];
  let d = 0, st = 0;
  for (let i = 0; i <= s.length; i++) {
    const c = s[i];
    if (c === '(' || c === '[')
      d++;
    else if (c === ')' || c === ']')
      d--;
    else if (i === s.length || (c === ',' && !d)) { out.push(s.slice(st, i).trim()); st = i + 1; }
  }
  return out.filter(Boolean);
}

export function slideColors(doc, slide, scan, idOf, norm) {
  const win = doc.defaultView, els = [slide, ...slide.querySelectorAll('*')], anc = [];
  for (let e = slide.parentElement; e; e = e.parentElement) anc.push(e);
  const inSlide = new Set(els), uses = [], sw = new Map();
  const use = (el, pseudo, p, outer) => {
    const key = p.c;
    let s = sw.get(key);
    if (!s) sw.set(key, s = { c: key, grad: p.grad || null, uses: [], sites: new Set(), roles: {} });
    s.uses.push({ el, pseudo, prop: p.prop, role: p.role, outer });
    s.roles[p.role] = (s.roles[p.role] || 0) + 1;
  };
  for (const el of els) {
    for (const p of painted(el, null, win)) use(el, null, p);
    for (const ps of ['::before', '::after']) for (const p of painted(el, ps, win)) use(el, ps, p);
  }
  for (const el of anc)
    for (const p of painted(el, null, win))
      if (p.role === 'fill' || p.role === 'gradient') use(el, null, p, true);
  const want = new Map();
  for (const s of sw.values()) {
    (want.get(s.c) || want.set(s.c, []).get(s.c)).push(s);
    if (s.grad) for (const c of s.grad) (want.get(c) || want.set(c, []).get(c)).push(s);
  }
  const raw = (el, ps) => {
    const cs = win.getComputedStyle(el, ps || null), b = new Set();
    for (const p of PROPS) {
      const v = cs.getPropertyValue(p);
      if (v && v !== 'none') { const m = v.match(CRE); if (m) m.forEach(c => b.add(c)); }
    }
    return b;
  };
  const bagC = new Map(), bag = (el, ps) => {
    const k = ps || '';
    let m = bagC.get(el);
    if (!m) bagC.set(el, m = {});
    return m[k] || (m[k] = raw(el, ps));
  };
  const elOf = new Map();
  for (const el of [...els, ...anc]) { const id = idOf(el); if (id != null) elOf.set(id, el); }
  const link = (site, c, how) => { for (const s of want.get(c) || []) { s.sites.add(site.i); } site.how = how; };
  const mm = new Map(), media = ats => ats.every(a => {
    if (!/^@media/i.test(a)) return true;
    let r = mm.get(a);
    if (r == null) mm.set(a, r = win.matchMedia(a.replace(/^@media/i, '')).matches);
    return r;
  });
  const selC = new Map(), match = sel => {
    let r = selC.get(sel);
    if (r) return r;
    r = [];
    for (const part of splitSel(sel)) {
      if (STATE.test(part)) continue;
      const pm = PSE.exec(part), ps = pm ? '::' + pm[1].toLowerCase() : null;
      if (ps && !/before|after/.test(ps)) continue;
      let clean = part.replace(new RegExp(PSE.source, 'gi'), '').trim() || '*';
      if (/[>+~]$/.test(clean)) clean += '*';
      try {
        for (const e of anc) if (e.matches(clean)) r.push([e, ps]);
        if (slide.matches(clean)) r.push([slide, ps]);
        for (const e of slide.querySelectorAll(clean)) r.push([e, ps]);
      } catch (e) { }
    }
    selC.set(sel, r);
    return r;
  };
  const reach = sel => {
    try {
      for (const part of splitSel(sel)) {
        const clean = part.replace(new RegExp(PSE.source, 'gi'), '').replace(new RegExp(STATE.source, 'gi'),
          '').trim() || '*';
        for (const e of doc.querySelectorAll(clean)) if (!inSlide.has(e)) return false;
      }
    } catch (e) { return false; }
    return true;
  };
  const varSites = new Map();
  for (const st of scan.sites)
    if (st.prop.startsWith('--'))
      (varSites.get(st.prop) || varSites.set(st.prop, []).get(st.prop)).push(st);
  for (const st of scan.sites) {
    if (st.kf || st.dyn) continue;
    const c = norm(st.now || st.raw);
    if (!c) continue;
    st.c = c;
    if (st.prop.startsWith('--')) continue;
    if (!want.has(c)) continue;
    if (st.where !== 'css') {
      const el = elOf.get(st.node);
      if (el && bag(el).has(c)) link(st, c, inSlide.has(el) ? 'own' : 'outer');
      continue;
    }
    if (!media(st.ats)) continue;
    for (const [el, ps] of match(st.sel))
      if (bag(el, ps).has(c)) {
        link(st, c, 'rule');
        st.local = reach(st.sel);
        break;
      }
  }
  const probe = [slide, ...anc, ...els.slice(1, 400)];
  for (const [name, list] of varSites) {
    const seen = new Set();
    for (const el of probe) {
      const v = win.getComputedStyle(el).getPropertyValue(name).trim();
      if (v) seen.add(v);
      if (seen.size > 6) break;
    }
    if (!seen.size) continue;
    for (const st of list) {
      if (!st.c || !want.has(st.c) || st.kf) continue;
      let hit = false;
      for (const v of seen) {
        if (v.includes(st.now || st.raw) || norm(v) === st.c) { hit = true; break; }
        const m = v.match(CRE);
        if (m && m.some(x => norm(x) === st.c)) { hit = true; break; }
      }
      if (hit) link(st, st.c, 'var');
    }
  }
  return [...sw.values()].map(s => ({ ...s, sites: [...s.sites] }));
}

export function baseOf(c) {
  let m = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(c);
  if (m) return { k: m[1] + ',' + m[2] + ',' + m[3], a: m[4] == null ? 1 : +m[4] };
  const at = c.lastIndexOf('/');
  m = at < 0 ? null : /^([\d.]+)\)$/.exec(c.slice(at + 1).trimStart());
  return m ? { k: c.slice(0, at).trimEnd() + ')', a: +m[1] } : { k: c, a: 1 };
}

export function groupSwatches(sw) {
  const G = new Map(), grads = [];
  const g = k => G.get(k) || G.set(k,
    { k, members: [], roles: {}, uses: 0, sites: new Set(), alphas: new Set() }).get(k);
  const addTo = (x, s, a) => {
    x.members.push(s);
    x.uses += s.uses.length;
    for (const r in s.roles) x.roles[r] = (x.roles[r] || 0) + s.roles[r];
    s.sites.forEach(i => x.sites.add(i));
    x.alphas.add(a);
  };
  for (const s of sw) {
    if (!s.grad) {
      const b = baseOf(s.c);
      addTo(g(b.k), s, b.a);
      continue;
    }
    const bs = s.grad.map(baseOf).filter(b => b.a > 0), keys = [...new Set(bs.map(b => b.k))];
    if (keys.length === 1) { const x = g(keys[0]); addTo(x, s, 'fade'); } else if (keys.length > 1) grads.push(s);
  }
  const solids = [...G.values()].map(
    x => ({
      ...x,
      sites: [...x.sites],
      alphas: [...x.alphas],
      effectOnly: Object.keys(x.roles).every(r => r === 'shadow')
    }));
  return { solids, grads };
}

export function normSites(scan, norm) {
  for (const st of scan.sites) if (st.c === undefined) st.c = st.dyn ? null : norm(st.raw);
}
let px = null;
const rgbC = new Map();

export function rgbOf(k) {
  if (/^\d+,\d+,\d+$/.test(k)) return k;
  if (rgbC.has(k)) return rgbC.get(k);
  if (!px) {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    px = c.getContext('2d', { willReadFrequently: true });
  }
  px.clearRect(0, 0, 1, 1);
  px.fillStyle = '#000';
  px.fillStyle = k;
  px.fillRect(0, 0, 1, 1);
  const r = [...px.getImageData(0, 0, 1, 1).data].slice(0, 3).join(',');
  rgbC.set(k, r);
  return r;
}

export const hexOf = k => '#' + rgbOf(k).split(',').map(n => (+n).toString(16).padStart(2, '0')).join('');
export function recolor(oldC, to) {
  const a = baseOf(oldC).a;
  return a < 1 ? 'rgba(' + to.split(',').join(', ') + ', ' + a + ')' : hexOf(to);
}

export function siteOps(scan, idxs, to, edits, norm) {
  const decls = new Set(), cssNodes = new Set(), ops = [];
  for (const i of idxs) {
    const st = scan.sites[i], t = recolor(st.c, to);
    edits.set(i, t);
    st.now = t;
    st.c = norm ? norm(t) : st.c;
    const d = scan.decls[st.d];
    if (d.where === 'css') cssNodes.add(d.node); else decls.add(st.d);
  }
  for (const di of decls) {
    const d = scan.decls[di];
    let v = d.val;
    for (const st of scan.sites.filter(x => x.d === di && edits.has(x.i)).sort((a, b) => b.s - a.s))
      v = v.slice(0, st.s - d.vs) + edits.get(st.i) + v.slice(st.e - d.vs);
    ops.push(d.where === 'inline' ? { op: 'style', id: d.node, prop: d.prop, value: v.trim() }
        : { op: 'attr', id: d.node, name: d.prop, value: v });
  }
  for (const node of cssNodes)
    ops.push({ op: 'css', node,
      reps: scan.sites.filter(x => x.where === 'css' && x.node === node &&
          edits.has(x.i)).map(x => ({ s: x.s, e: x.e, v: edits.get(x.i) })) });
  return ops;
}

export function cssText(src, reps) {
  let t = src;
  for (const r of [...reps].sort((a, b) => b.s - a.s)) t = t.slice(0, r.s) + r.v + t.slice(r.e);
  return t;
}
export function liveEl(doc, id, tag) {
  for (const e of doc.querySelectorAll((tag || '') + '[data-ds="' + id + '"]'))
    if (!e.getAttribute('data-ds-s')) return e;
  return null;
}

export function recorder() {
  const m = new Map(), key = (el, what) => {
    let x = m.get(el);
    if (!x) m.set(el, x = {});
    if (!(what in x)) x[what] = what === '#text' ? el.textContent : el.getAttribute(what);
  };
  const put = (el, what, v) => {
    if (what === '#text') { if (el.textContent !== v) el.textContent = v; } else if (v == null)
      el.removeAttribute(what);
    else if (el.getAttribute(what) !== v) el.setAttribute(what, v);
  };
  return {
    touch: key,
    before: () => { for (const [el, x] of m) for (const w in x) put(el, w, x[w]); },
    snap: () => {
      const out = [];
      for (const [el, x] of m)
        for (const w in x) out.push([el, w, x[w], w === '#text' ? el.textContent : el.getAttribute(w)]);
      return { undo: () => { for (const [el, w, b] of out) put(el, w, b); },
        redo: () => { for (const [el, w, b, a] of out) put(el, w, a); } };
    },
    size: () => m.size
  };
}

export function applyLive(doc, op, srcText, rec) {
  if (op.op === 'css') {
    const el = liveEl(doc, op.node, 'style');
    if (el) {
      if (rec) rec.touch(el, '#text');
      el.textContent = cssText(srcText(op.node), op.reps);
    }
    return;
  }
  const el = liveEl(doc, op.id);
  if (!el) return;
  if (op.op === 'attr') { if (rec) rec.touch(el, op.name); el.setAttribute(op.name, op.value); }
  else {
    if (rec) rec.touch(el, 'style');
    const v = String(op.value).trimEnd(), m = /!\s*important$/i.exec(v);
    el.style.setProperty(op.prop, m ? v.slice(0, m.index).trimEnd() : v, m ? 'important' : '');
  }
}

export function paintSig(doc, slide, scan, idOf, norm) {
  const sw = slideColors(doc, slide, scan, idOf, norm);
  return sw.map(s => s.c + '*' + s.uses.length).sort().join('|');
}
export const finishTransitions = doc => {
  for (const a of doc.getAnimations()) if (a.transitionProperty) try { a.finish(); } catch (e) { }
};

export function changeColor(group, scope, to, env) {
  const { doc, slide, scan, idOf, norm } = env, win = doc.defaultView, ops = [], edits = env.edits ||
    (env.edits = new Map());
  normSites(scan, norm);
  const mine = c => c && baseOf(c).k === group.k && baseOf(c).a > 0;
  const run = list => {
    for (const o of list) { applyLive(doc, o, env.srcText, env.rec); ops.push(o); }
  };
  if (scope === 'deck')
    run(siteOps(scan, scan.sites.filter(st => mine(st.c)).map(st => st.i), to, edits, norm));
  else {
    const here = group.sites.map(i => scan.sites[i]).filter(st => mine(st.c));
    run(siteOps(scan, here.filter(st => st.how === 'own' || (st.how === 'rule' && st.local)).map(st => st.i), to,
      edits, norm));
    const sid = idOf(slide);
    if (sid != null)
      for (let i = 0; i < slide.style.length; i++) {
        const p = slide.style[i], v = slide.style.getPropertyValue(p);
        if (!v) continue;
        const tk = valueTokens(v, p).toks.filter(t => mine(norm(t.raw)));
        if (!tk.length) continue;
        let nv = v;
        for (const t of tk.sort((x, y) => y.s - x.s))
          nv = nv.slice(0, t.s) + recolor(norm(t.raw), to) + nv.slice(t.e);
        run([{
          op: 'style',
          id: sid,
          prop: p,
          value: (nv + (slide.style.getPropertyPriority(p) ? ' !important' : '')).trim()
        }]);
      }
    if (sid != null && group.members.some(m => m.uses.some(u => !u.outer)))
      for (const st of here.filter(st => st.how === 'var')) {
        const d = scan.decls[st.d];
        run([{
          op: 'style',
          id: sid,
          prop: st.prop,
          value: (d.val.slice(0, st.s - d.vs) + recolor(st.c, to) + d.val.slice(st.e - d.vs)).trim()
        }]);
      }
  }
  const still = () => {
    finishTransitions(doc);
    const out = [];
    for (const s of slideColors(doc, slide, scan, idOf, norm)) {
      const cs = s.grad ? s.grad : [s.c];
      if (cs.some(mine)) for (const u of s.uses) out.push(u);
    }
    return out;
  };
  let left = still();
  if (scope === 'slide' && left.length && idOf(slide) != null && mine(win.getComputedStyle(slide).color) &&
      left.some(u => u.prop === 'color')) {
        run([{ op: 'style', id: idOf(slide), prop: 'color', value: recolor(win.getComputedStyle(slide).color, to) }]);
        left = still();
      }
  let cover = false;
  if (scope === 'slide' && idOf(slide) != null && left.some(u => u.outer && u.role === 'fill') &&
      alpha0(win.getComputedStyle(slide).backgroundColor) && win.getComputedStyle(slide).backgroundImage === 'none') {
        const u = left.find(u => u.outer && u.role === 'fill');
        run([{
          op: 'style',
          id: idOf(slide),
          prop: 'background-color',
          value: recolor(win.getComputedStyle(u.el).backgroundColor, to)
        }]);
        cover = true;
        left = still().filter(u => !u.outer);
      }
  if (left.length && scope === 'slide') {
    const done = new Set();
    for (const u of left) {
      const id = idOf(u.el);
      if (!u.pseudo || id == null || done.has(id + '|color')) continue;
      const c = win.getComputedStyle(u.el).color;
      if (mine(c)) {
        done.add(id + '|color');
        run([{ op: 'style', id, prop: 'color', value: recolor(c, to) }]);
      }
    }
    if (done.size) left = still();
    for (const u of left) {
      const id = idOf(u.el);
      if (u.pseudo || u.outer || id == null) continue;
      const key = id + '|' + u.prop;
      if (done.has(key)) continue;
      done.add(key);
      const full = win.getComputedStyle(u.el).getPropertyValue(u.prop);
      run([{ op: 'style', id, prop: u.prop, value: full.replace(CRE, c => mine(c) ? recolor(c, to) : c) }]);
    }
    left = still();
    if (cover) left = left.filter(u => !u.outer);
  }
  return { ops, cover, left: left.map(
    u => ({ id: idOf(u.el), tag: u.el.localName, pseudo: u.pseudo, prop: u.prop, outer: !!u.outer })) };
}

export function changeStop(sw, stop, scope, to, env) {
  const { doc, slide, scan, idOf, norm } = env, win = doc.defaultView, ops = [], oldC = sw.grad[stop],
    newC = recolor(oldC, to), edits = env.edits || (env.edits = new Map());
  normSites(scan, norm);
  const run = list => {
    for (const o of list) { applyLive(doc, o, env.srcText, env.rec); ops.push(o); }
  };
  let n = -1;
  const newGrad = sw.c.replace(CRE, c => ++n === stop ? newC : c);
  const here = sw.sites.map(i => scan.sites[i]).filter(st => st.c === oldC);
  if (scope === 'deck')
    run(siteOps(scan, here.map(st => st.i), to, edits, norm));
  else {
    run(siteOps(scan, here.filter(st => st.how === 'own' || (st.how === 'rule' && st.local)).map(st => st.i), to,
      edits, norm));
    const done = new Set();
    for (const u of sw.uses) {
      const id = idOf(u.el);
      if (u.pseudo || u.outer || id == null || done.has(id)) continue;
      const full = win.getComputedStyle(u.el).getPropertyValue(u.prop);
      if (!full.includes(sw.c)) continue;
      done.add(id);
      run([{ op: 'style', id, prop: u.prop, value: full.split(sw.c).join(newGrad) }]);
    }
  }
  finishTransitions(doc);
  const now = slideColors(doc, slide, scan, idOf, norm), left = [];
  for (const s of now)
    if (s.c === sw.c)
      for (const u of s.uses)
        left.push({ id: idOf(u.el), tag: u.el.localName, pseudo: u.pseudo, prop: u.prop, outer: !!u.outer });
  return { ops, left, newGrad, shared: here.some(st => st.how === 'var') };
}

export function guarded(kind, env, a, b, c, d) {
  const { doc, slide, scan, idOf, norm } = env;
  env.rec = recorder();
  finishTransitions(doc);
  const sig0 = paintSig(doc, slide, scan, idOf, norm);
  const r = kind === 'stop' ? changeStop(a, b, c, d, env) : changeColor(a, b, c, env);
  finishTransitions(doc);
  const sig1 = paintSig(doc, slide, scan, idOf, norm);
  if (r.ops.length && sig0 === sig1) {
    env.rec.before();
    r.rolledBack = r.ops.length;
    r.ops = [];
  }
  else if (!r.ops.length) env.rec.before();
  r.live = env.rec.snap();
  return r;
}

export function syncEdits(scan, edits, norm) {
  for (const st of scan.sites) {
    const t = edits.get(st.i);
    st.now = t;
    st.c = st.dyn ? null : norm(t || st.raw);
  }
}
