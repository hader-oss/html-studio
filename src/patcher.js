// Maps edits back to the exact bytes of the file.
import * as parse5 from 'parse5';
import { decodeHTML } from '../node_modules/parse5/node_modules/entities/dist/decode.js';
import { jsStrings } from './jslex.js';
import { dataTyped, numAt } from './datakit.js';

export const STAMP = 'data-ds';
const markFmtTags = h => h.replace(/<(b|i|u|s|sup|sub)>/g, '<$1 data-ds-f>').replace(/<span style="/g,
  '<span data-ds-f style="');
export const SCOPE_ATTR = 'data-ds-s';

const SINGLE_BYTE = /^(windows-125\d|windows-874|iso-8859-\d+(-i)?|koi8-[ru]|macintosh|ibm866|x-mac-cyrillic)$/;
function normLabel(label) {
  try { return new TextDecoder(label.trim()).encoding; } catch (e) { return null; }
}

export function sniffDeclaredCharset(bytes) {
  const head = new TextDecoder('windows-1252').decode(bytes.subarray(0, 1024));
  const re = /<!--[\s\S]*?(?:-->|$)|<meta\b[^>]*>/gi;
  let m;
  while ((m = re.exec(head))) {
    const tag = m[0];
    if (tag.startsWith('<!--')) continue;
    const a = /\bcharset\s*=\s*(?:["']\s*)?([^\s"'>;\/]+)/i.exec(tag);
    if (a) {
      let e = normLabel(a[1]);
      if (!e) continue;
      if (/^utf-16/.test(e)) e = 'utf-8';
      if (e === 'x-user-defined') e = 'windows-1252';
      return { label: a[1], encoding: e };
    }
  }
  return null;
}

export function decodeFile(bytes) {
  let bom = 0, encoding = 'utf-8', declared = null, note = '';
  if (bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF)
    bom = 3;
  else if ((bytes[0] === 0xFF && bytes[1] === 0xFE) || (bytes[0] === 0xFE && bytes[1] === 0xFF))
    throw new Error('This file is saved as UTF-16 ("Unicode" in Notepad). LastPixel cannot edit UTF-16 files yet: save the deck as UTF-8 and open it again.');
  if (!bom) declared = sniffDeclaredCharset(bytes);
  let text;
  if (bom || (declared && declared.encoding === 'utf-8')) {
    try {
      text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bom ? bytes.subarray(bom) : bytes);
    }
      catch (e) {
        throw new Error('The file says it is UTF-8 but contains bytes that are not valid UTF-8 (the browser shows them as \uFFFD). LastPixel will not edit it, to avoid writing garbage. Ask AI to repair the encoding first.');
      }
  } else if (declared) {
    encoding = declared.encoding;
    if (!SINGLE_BYTE.test(encoding))
      throw new Error('The file declares the encoding "' + declared.label + '" (' + encoding +
          '). LastPixel edits UTF-8 and single-byte encodings only; save the deck as UTF-8 first.');
    text = new TextDecoder(encoding).decode(bytes);
  } else {
    try {
      text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    }
      catch (e) {
        encoding = 'windows-1252';
        text = new TextDecoder('windows-1252').decode(bytes);
        note = 'No encoding is declared and the bytes are not UTF-8: read as windows-1252 (what Chrome does in a western locale).';
      }
  }
  const crlf = (text.match(/\r\n/g) || []).length, lf = (text.match(/\n/g) || []).length - crlf;
  return {
    bytes,
    text,
    bom,
    encoding,
    declared: declared && declared.label,
    note,
    eol: crlf > lf ? '\r\n' : '\n',
    ascii: encoding === 'utf-8' && text.length === bytes.length - bom
  };
}

const _rev = new Map();

function reverseMap(encoding) {
  if (!_rev.has(encoding)) {
    const m = new Map(), d = new TextDecoder(encoding);
    for (let b = 128; b < 256; b++) {
      const ch = d.decode(new Uint8Array([b]));
      if (ch !== '\uFFFD' && !m.has(ch)) m.set(ch, b);
    }
    _rev.set(encoding, m);
  }
  return _rev.get(encoding);
}

export function encodeText(s, encoding, ctx = 'html') {
  if (encoding === 'utf-8') return new TextEncoder().encode(s);
  const rev = reverseMap(encoding), out = [];
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    if (cp < 128)
      out.push(cp);
    else if (rev.has(ch))
      out.push(rev.get(ch));
    else if (ctx === 'js') {
      const u = cp > 0xFFFF ? [0xD800 + ((cp - 0x10000) >> 10), 0xDC00 + ((cp - 0x10000) & 0x3FF)] : [cp];
      for (const x of u)
        for (const c of '\\u' + x.toString(16).padStart(4, '0')) out.push(c.charCodeAt(0));
    }
    else if (ctx === 'raw')
      throw new Error('The character "' + ch + '" cannot be written into this ' + encoding +
          ' file at this place (inside a script or style). Nothing was saved.');
    else
      for (const c of '&#' + cp + ';') out.push(c.charCodeAt(0));
  }
  return new Uint8Array(out);
}

export function byteOffsets(file, indices) {
  if (file.ascii || file.encoding !== 'utf-8') return indices.map(i => i + file.bom);
  const t = file.text, out = [];
  let b = file.bom, k = 0;
  for (let i = 0; k < indices.length; i++) {
    while (k < indices.length && indices[k] === i) { out.push(b); k++; }
    if (i >= t.length) break;
    const c = t.charCodeAt(i);
    b += c < 0x80 ? 1 : c < 0x800 ? 2 : (c >= 0xD800 && c <= 0xDBFF) ? (i++, 4) : 3;
  }
  return out;
}

export function applyPatchesToText(text, patches) {
  let out = '', pos = 0;
  for (const p of patches) { out += text.slice(pos, p.start) + p.text; pos = p.end; }
  return out + text.slice(pos);
}

export function encodeWhole(file, newText) {
  const body = encodeText(newText, file.encoding);
  const out = new Uint8Array(file.bom + body.length);
  out.set(file.bytes.subarray(0, file.bom));
  out.set(body, file.bom);
  return out;
}

export function spliceParts(file, patches) {
  const idx = [];
  for (const p of patches) idx.push(p.start, p.end);
  const off = byteOffsets(file, idx), parts = [];
  let pos = 0;
  patches.forEach((p, k) => {
    parts.push(file.bytes.subarray(pos, off[2 * k]));
    if (p.text) parts.push(encodeText(p.text, file.encoding, p.ctx || 'html'));
    pos = off[2 * k + 1];
  });
  parts.push(file.bytes.subarray(pos));
  return parts;
}

export function concatParts(parts) {
  let n = 0;
  for (const p of parts) n += p.length;
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

const LEADING_NL = /^(pre|textarea|listing)$/;

export function buildSourceMap(text) {
  const doc = parse5.parse(text, { sourceCodeLocationInfo: true });
  const nodes = [];
  function visit(n, parentId, inTemplate) { for (const c of n.childNodes || []) add(c, parentId, inTemplate); }
  function add(c, parentId, inTemplate) {
    const P = parentId >= 0 ? nodes[parentId] : null, l = c.sourceCodeLocation;
    if (c.nodeName === '#text') {
      if (P && l) {
        let start = l.startOffset;
        if (LEADING_NL.test(P.tag) && !P.implied && start === P.startTagEnd && P.children.length === 0) {
          if (text[start] === '\n')
            start += 1;
          else if (text[start] === '\r') start += text[start + 1] === '\n' ? 2 : 1;
        }
        P.children.push({ t: 't', start, end: l.endOffset, value: c.value });
      }
      return;
    }
    if (c.nodeName === '#comment') {
      if (P) P.children.push({ t: 'c', start: l ? l.startOffset : null, end: l ? l.endOffset : null });
      return;
    }
    if (c.nodeName === '#documentType') return;
    const id = nodes.length;
    const node = {
      id,
      tag: c.tagName,
      parent: parentId,
      children: [],
      inTemplate,
      implied: !l || !l.startTag,
      attrVals: {}
    };
    for (const a of c.attrs || []) node.attrVals[a.name.toLowerCase()] = a.value;
    if (!node.implied) {
      node.start = l.startOffset;
      node.startTagEnd = l.startTag.endOffset;
      node.endTagStart = l.endTag ? l.endTag.startOffset : null;
      node.rawEnd = l.endOffset;
      node.attrs = {};
      for (const [k, v] of Object.entries(l.startTag.attrs || {}))
        node.attrs[k.toLowerCase()] = { start: v.startOffset, end: v.endOffset };
    } else
      node.attrs = {};
    nodes.push(node);
    if (P) P.children.push({ t: 'e', id });
    if (c.content) visit(c.content, id, true); else visit(c, id, inTemplate);
    if (!node.implied) {
      if (l.endTag)
        node.end = l.endOffset;
      else {
        let e = node.startTagEnd;
        for (const ch of node.children) {
          const ce = ch.t === 't' ? ch.end : ch.t === 'e' ? endOfDeep(nodes[ch.id]) : ch.t === 'c' ? (ch.end || 0) : 0;
          if (ce > e) e = ce;
        }
        node.end = e;
      }
    }
  }
  function endOfDeep(n) {
    if (!n.implied) return n.end;
    let e = 0;
    for (const ch of n.children) {
      const ce = ch.t === 't' ? ch.end : ch.t === 'e' ? endOfDeep(nodes[ch.id]) : ch.t === 'c' ? (ch.end || 0) : 0;
      if (ce > e) e = ce;
    }
    return e;
  }
  visit(doc, -1, false);
  return { text, nodes };
}

export const FRAME_SHIM = '<script>' +
  '(function(){function M(){var d=Object.create(null);return{getItem:function(k){k=String(k);return k in d?d[k]:null}' +
  ',setItem:function(k,v){d[String(k)]=String(v)},removeItem:function(k){delete d[String(k)]}' +
  ',clear:function(){d=Object.create(null)},key:function(i){return Object.keys(d)[i]||null}' +
  ',get length(){return Object.keys(d).length}}}' +
  'try{Object.defineProperty(window,"localStorage",{value:M(),configurable:true}' +
  ');Object.defineProperty(window,"sessionStorage",{value:M(),configurable:true})}catch(e){}' +
  '["replaceState","pushState"].forEach(function(k){var f=history[k].bind(history);history[k]=function(s,t,u){try{return f(s,t,u)}' +
  'catch(e){var h=String(u==null?"":u),i=h.indexOf("#");if(i<0)return;try{return f(s,t,location.href.split("#")[0]+h.slice(i))}' +
  'catch(e1){}try{location.hash=h.slice(i)}catch(e2){}}}}' +
  ');["keydown","keyup","keypress"].forEach(function(t){addEventListener(t,function(e){var g=window.__dsKeyGuard;if(g){g(e);return}' +
  'if(e.target&&e.target.isContentEditable)e.stopImmediatePropagation()},true)}' +
  ');addEventListener("click",function(e){var a=e.target&&e.target.closest?e.target.closest("a"):null;if(!a||e.button||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;var h=a.getAttribute("href");if(h==null)h=a.getAttribute("xlink:href");if(h==null||h.charAt(0)!=="#")return;var t=a.getAttribute("target");if(t&&t!=="_self")return;var p=false,o=e.preventDefault;e.preventDefault=function(){p=true;return o.call(e)}' +
  ';o.call(e);setTimeout(function(){if(p)return;try{if(location.hash===h||h==="#"){var i=decodeURIComponent(h.slice(1)),el=i?document.getElementById(i)||document.getElementsByName(i)[0]:null;if(el)el.scrollIntoView();else if(!i)scrollTo(0,0);if(location.hash!==h)location.hash=h}' +
  'else location.hash=h}catch(x){}},0)}' +
  ',true);try{var fe=window.frameElement;if(!fe||fe.title!=="Deck"||fe.hasAttribute("data-quiet")){window.alert=function(){}' +
  ';window.confirm=function(){return true};window.prompt=function(){return null};window.print=function(){}}}' +
  'catch(e){}document.currentScript.remove()})()</' +
  'script>';
export const HISTORY_SHIM = FRAME_SHIM;
export const DECK_SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads allow-presentation allow-pointer-lock';

export function stampedCopy(sm, opts = {}) {
  const t = sm.text, ins = stampIns(sm);
  if (opts.shim) {
    const head = sm.nodes.find(n => n.tag === 'head' && !n.implied),
      html = sm.nodes.find(n => n.tag === 'html' && !n.implied);
    const m = /^\s*<!doctype[^>]*>/i.exec(t);
    ins.push([head ? head.startTagEnd : html ? html.startTagEnd : m ? m[0].length : 0, FRAME_SHIM, 2]);
  }
  ins.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
  const parts = [];
  let pos = 0;
  for (const [at, text] of ins) { parts.push(t.slice(pos, at), text); pos = at; }
  parts.push(t.slice(pos));
  return parts.join('');
}

function stampIns(sm) {
  const t = sm.text, ins = [], seenAt = new Set();
  for (const n of sm.nodes) {
    if (n.implied) continue;
    const at = n.start + 1 + n.tag.length, ch = t[at];
    if (t[n.start] !== '<' || !(ch === '>' || ch === '/' || /\s/.test(ch))) continue;
    if (seenAt.has(at)) continue;
    seenAt.add(at);
    ins.push([at, ' ' + STAMP + '="' + n.id + '"', 1]);
  }
  return ins;
}

export function renderState(S) {
  if (!S._st) {
    const ins = stampIns(S.sm).sort((a, b) => a[0] - b[0]), at = ins.map(x => x[0]), acc = [];
    let k = 0;
    for (const x of ins) acc.push(k += x[1].length);
    const st = new Session({ text: stampedCopy(S.sm), eol: S.file.eol });
    if (st.sm.nodes.length !== S.sm.nodes.length || st.sm.nodes.some((n, i) => n.tag !== S.sm.nodes[i].tag))
      throw new Error('the stamped copy parses differently');
    const shift = o => {
      let lo = 0, hi = at.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (at[m] < o) lo = m + 1; else hi = m; }
      return o + (lo ? acc[lo - 1] : 0);
    };
    st.scopeTag = true;
    S._st = { st, shift };
  }
  const { st, shift } = S._st;
  st.state = new Map([...S.state].map(([k, v]) =>
      [k.replace(/^lit:(\w+)@(\d+)/, (m, a, b) => 'lit:' + a + '@' + shift(+b)), v]));
  const P = st.patches(), out = applyPatchesToText(st.text, P);
  const head = st.sm.nodes.find(n => n.tag === 'head' && !n.implied),
    html = st.sm.nodes.find(n => n.tag === 'html' && !n.implied), m = /^\s*<!doctype[^>]*>/i.exec(st.text);
  let pos = head ? head.startTagEnd : html ? html.startTagEnd : m ? m[0].length : 0;
  const p0 = pos;
  for (const p of P) if (p.end <= p0) pos += p.text.length - (p.end - p.start);
  return out.slice(0, pos) + FRAME_SHIM + out.slice(pos);
}

const ENT_RE = /&(?:#[0-9]+|#[xX][0-9a-fA-F]+|[A-Za-z][A-Za-z0-9]*);/y;
const STRAY_END = /<\/[A-Za-z]/y;

export function htmlUnits(raw, base = 0, data = false) {
  const u = [], last = raw.lastIndexOf('>');
  for (let i = 0; i < raw.length;) {
    const c = raw.charCodeAt(i);
    if (c === 38) {
      ENT_RE.lastIndex = i;
      const m = ENT_RE.exec(raw);
      if (m) {
        const d = decodeHTML(m[0]);
        if (d !== m[0]) {
          u.push({ s: base + i, e: base + i + m[0].length, d });
          i += m[0].length;
          continue;
        }
      }
    }
    if (c === 13) {
      const n = raw.charCodeAt(i + 1) === 10 ? 2 : 1;
      u.push({ s: base + i, e: base + i + n, d: '\n' });
      i += n;
      continue;
    }
    if (data && c === 60 && last > i) {
      STRAY_END.lastIndex = i;
      if (STRAY_END.test(raw)) {
        const n = raw.indexOf('>', i) + 1 - i;
        u.push({ s: base + i, e: base + i + n, d: '' });
        i += n;
        continue;
      }
    }
    if (data && c === 0) {
      u.push({ s: base + i, e: base + i + 1, d: '' });
      i++;
      continue;
    }
    const n = (c >= 0xD800 && c <= 0xDBFF) ? 2 : 1;
    u.push({ s: base + i, e: base + i + n, d: raw.slice(i, i + n) });
    i += n;
  }
  return u;
}

const JS_SIMPLE = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0' };

export function jsUnits(raw, base, kind) {
  const u = [];
  for (let i = 0; i < raw.length;) {
    const c = raw[i];
    if (c === '\\') {
      const x = raw[i + 1];
      let n = 2, d;
      if (x === 'u' && raw[i + 2] === '{') {
        const j = raw.indexOf('}', i);
        n = j - i + 1;
        d = String.fromCodePoint(parseInt(raw.slice(i + 3, j), 16));
      }
      else if (x === 'u') { n = 6; d = String.fromCharCode(parseInt(raw.slice(i + 2, i + 6), 16)); }
      else if (x === 'x') { n = 4; d = String.fromCharCode(parseInt(raw.slice(i + 2, i + 4), 16)); }
      else if (x === '\r') { n = raw[i + 2] === '\n' ? 3 : 2; d = ''; }
      else if (x === '\n' || x === '\u2028' || x === '\u2029')
        d = '';
      else if (x in JS_SIMPLE)
        d = JS_SIMPLE[x];
      else
        d = x;
      u.push({ s: base + i, e: base + i + n, d });
      i += n;
      continue;
    }
    if (kind === '`' && c === '\r') {
      const n = raw[i + 1] === '\n' ? 2 : 1;
      u.push({ s: base + i, e: base + i + n, d: '\n' });
      i += n;
      continue;
    }
    const cc = raw.charCodeAt(i), n = (cc >= 0xD800 && cc <= 0xDBFF) ? 2 : 1;
    u.push({ s: base + i, e: base + i + n, d: raw.slice(i, i + n) });
    i += n;
  }
  return u;
}

const cook = units => {
  let s = '';
  for (const x of units) s += x.d;
  return s;
};

function layerHtml(units) {
  const cooked = cook(units), starts = [];
  let p = 0;
  for (const x of units) { starts.push(p); p += x.d.length; }
  starts.push(p);
  const h = htmlUnits(cooked, 0), out = [];
  for (const x of h) {
    const a = lowerBound(starts, x.s, true), b = lowerBound(starts, x.e, false);
    out.push({ s: units[a].s, e: units[Math.max(a, b - 1)].e, d: x.d });
  }
  return out;
}

function lowerBound(starts, v, floor) {
  let lo = 0, hi = starts.length - 1;
  if (floor) {
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= v) lo = m; else hi = m - 1; }
    return Math.min(lo, starts.length - 2);
  }
  while (lo < hi) { const m = (lo + hi) >> 1; if (starts[m] >= v) hi = m; else lo = m + 1; }
  return lo;
}

export const esc = {
  html: s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\u00A0/g, '&nbsp;').split('\uE000').join('<br>'),
  attr: q => s => {
    s = s.replace(/&/g, '&amp;');
    return q === '"' ? s.replace(/"/g, '&quot;') : q === "'" ? s.replace(/'/g, '&#39;') : s;
  },
  js: q => s => s.replace(/\\/g, '\\\\').replace(/\r/g, '\\r').replace(/\n/g, q === '`' ? '\n' : '\\n')
    .replace(/[\u2028\u2029]/g, c => '\\u' + c.charCodeAt(0).toString(16))
    .replace(q === '`' ? /`|\$\{/g : q === '"' ? /"/g : /'/g, m => '\\' + m).replace(/<\/(script)/gi,
      '<\\/$1').replace(/<!--/g, '<\\!--'),
  json: s => JSON.stringify(s).slice(1, -1).replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '\\u003c!--'),
};

function unitDiff(units, newDecoded, escFn, insertAt) {
  const old = cook(units);
  if (old === newDecoded) return null;
  let a = 0, ua = 0;
  while (ua < units.length && newDecoded.startsWith(units[ua].d, a) && a +
      units[ua].d.length <= newDecoded.length) { a += units[ua].d.length; ua++; }
  let b = newDecoded.length, ub = units.length;
  while (ub > ua && b - units[ub - 1].d.length >= a &&
      newDecoded.endsWith(units[ub - 1].d, b)) { b -= units[ub - 1].d.length; ub--; }
  const start = ua < units.length ? units[ua].s : (units.length ? units[units.length - 1].e : insertAt);
  const end = ub > ua ? units[ub - 1].e : start;
  return { start, end, text: escFn(newDecoded.slice(a, b)) };
}

export function buildLiteralIndex(sm) {
  const t = sm.text, lits = [], problems = [];
  for (const n of sm.nodes) {
    if (n.implied) continue;
    if (n.tag === 'script') {
      const body = n.children.find(c => c.t === 't');
      if (!body) continue;
      const type = (n.attrVals.type || '').toLowerCase(), src = t.slice(body.start, body.end);
      if (/json|importmap/.test(type)) {
        const re = /"((?:[^"\\\n]|\\.)*)"/g;
        let m;
        while ((m = re.exec(src)))
          lits.push({
            kind: 'json',
            q: 'json',
            start: body.start + m.index + 1,
            end: body.start + m.index + 1 +
              m[1].length,
            script: n.id
          });
      } else if (type === '' || /javascript|ecmascript|module/.test(type)) {
        for (const tok of jsStrings(src))
          lits.push({ kind: 'js', q: tok.q, start: body.start + tok.start, end: body.start + tok.end, script: n.id });
      }
    }
  }
  for (const l of lits) {
    const raw = t.slice(l.start, l.end);
    if (raw.length > 4000 && !/\s/.test(raw.slice(0, 2000))) { l.skip = true; continue; }
    l.units = jsUnits(raw, l.start, l.q);
    l.cooked = cook(l.units);
  }
  const attrs = [], tpl = [];
  for (const n of sm.nodes) {
    if (n.implied) continue;
    for (const [name, loc] of Object.entries(n.attrs)) {
      if (loc.end - loc.start > 4000 ||
          /^(style|class|id|src|href|d|points|viewbox|width|height|x|y|cx|cy|r|type|lang|dir|data-ds-slide)$/i.test(
            name))
        continue;
      const v = attrValueRange(t, loc);
      if (!v || v.end === v.start) continue;
      const units = htmlUnits(t.slice(v.start, v.end), v.start);
      attrs.push({ kind: 'attr', node: n.id, name, q: v.q, start: v.start, end: v.end, units, cooked: cook(units) });
    }
    if (n.inTemplate)
      n.children.forEach(c => {
        if (c.t === 't' && c.value.trim()) {
          const units = htmlUnits(t.slice(c.start, c.end), c.start, true);
          tpl.push({ kind: 'tpl', node: n.id, start: c.start, end: c.end, units, cooked: cook(units) });
        }
      });
  }
  return { lits: lits.filter(l => !l.skip), attrs, tpl, problems };
}

function attrValueRange(t, loc) {
  const raw = t.slice(loc.start, loc.end), eq = raw.indexOf('=');
  if (eq < 0) return null;
  let i = eq + 1;
  while (/\s/.test(raw[i])) i++;
  const q = raw[i];
  if (q === '"' || q === "'") return { start: loc.start + i + 1, end: loc.end - 1, q };
  return { start: loc.start + i, end: loc.end, q: '' };
}

function attrRemoveRange(t, loc) {
  let s = loc.start;
  while (/\s/.test(t[s - 1])) s--;
  return { start: s, end: loc.end, text: '' };
}

const RAWISH = /^(script|style|textarea|title|xmp|iframe|noembed|noframes|plaintext)$/;

export class Session {
  constructor(file) {
    this.file = file;
    this.text = file.text;
    this.sm = buildSourceMap(this.text);
    this.state = new Map();
    this.history = [];
    this.redoStack = [];
    this._lit = null;
    this.cloneSeq = 0;
  }
  get literals() { return this._lit || (this._lit = buildLiteralIndex(this.sm)); }
  stamped(opts) { return stampedCopy(this.sm, opts); }
  node(id) { return this.sm.nodes[id]; }
  _set(key, val, label) {
    const prev = this.state.has(key) ? this.state.get(key) : undefined;
    if (prev === val) return;
    this.history.push({ key, prev, next: val, label });
    this.redoStack.length = 0;
    if (val === undefined) this.state.delete(key); else this.state.set(key, val);
  }
  undo() {
    const h = this.history.pop();
    if (!h) return null;
    this.redoStack.push(h);
    if (h.prev === undefined) this.state.delete(h.key); else this.state.set(h.key, h.prev);
    return h;
  }
  redo() {
    const h = this.redoStack.pop();
    if (!h) return null;
    this.history.push(h);
    if (h.next === undefined) this.state.delete(h.key); else this.state.set(h.key, h.next);
    return h;
  }
  gaps(id) {
    const n = this.node(id), g = [{ texts: [], after: null }];
    const anchors = [];
    for (const c of n.children) {
      if (c.t === 't')
        g[g.length - 1].texts.push(c);
      else { anchors.push(c.t === 'e' ? c.id : 'c'); g.push({ texts: [], after: c }); }
    }
    return { gaps: g, anchors };
  }
  comments(id) { return this.node(id).children.filter(c => c.t === 'c'); }
  gapSourceText(id, k) { const g = this.gaps(id).gaps[k]; return g.texts.map(x => x.value).join(''); }
  _lookup(key) {
    if (this.state.has(key)) return { v: this.state.get(key) };
    const m = /^(.*?)(c\d+)\/([^\/]*)$/.exec(key);
    if (m) {
      const d = this.state.get(m[1] + 'dup:' + m[2]);
      if (d) { const hit = d.copy.find(([k]) => k === key); if (hit) return { v: hit[1] }; }
    }
    return null;
  }
  gapCurrentText(id, k, scope = '') {
    const r = this._lookup(scope + 'text:' + id + ':' + k);
    return r ? r.v : this.gapSourceText(id, k);
  }
  setText(id, gap, newText, scope = '') {
    this._set(scope + 'text:' + id + ':' + gap, !scope && newText === this.gapSourceText(id, gap) ? undefined
        : newText, 'text');
  }
  setAttr(id, name, value, scope = '') {
    name = name.toLowerCase();
    if (name === 'style')
      for (const k of [...this.state.keys()])
        if (k.startsWith(scope + 'style:' + id + ':')) this._set(k, undefined, 'style');
    const src = this.node(id).attrVals[name];
    const v = value === null ? (src === undefined && !scope ? undefined : { remove: true })
      : (src === value && !scope ? undefined : { value });
    this._set(scope + 'attr:' + id + ':' + name, v, 'attr');
  }
  setStyle(id, prop, value, scope = '') {
    this._set(scope + 'style:' + id + ':' + prop, value === null ? { remove: true } : { value }, 'style');
  }
  setImageSrc(id, url, scope = '') { this.setAttr(id, 'src', url, scope); }
  deleteElement(id, scope = '') {
    if (this.node(id).implied)
      throw new Error('This element was added by the browser while it repaired the markup; the file has nothing here to delete.');
    this._set(scope + 'del:' + id, true, 'delete');
  }
  deleteComment(id, k, scope = '') { this._set(scope + 'delc:' + id + ':' + k, true, 'delete comment'); }
  duplicateElement(id, scope = '', top) {
    if (this.node(id).implied)
      throw new Error('This element was added by the browser while it repaired the markup; the file has nothing here to copy.');
    const c = 'c' + (++this.cloneSeq), base = top ? '' : scope, cs = base + c + '/', inside = this.subtreeIds(id);
    const copy = [];
    for (const [k, v] of this._scopeEntries(scope)) {
      if (!k.startsWith(scope)) continue;
      const m = /^(text|attr|style|del|delc):(\d+)/.exec(k.slice(scope.length));
      if (m && inside.has(+m[2]) && !(m[1] === 'del' && +m[2] === id))
        copy.push([cs + k.slice(scope.length), v]);
    }
    this._set(base + 'dup:' + c, { of: id, copy }, 'duplicate');
    return cs;
  }
  _scopeEntries(scope) {
    const m = new Map();
    const sm = scope && /^(.*?)(c\d+)\/$/.exec(scope);
    if (sm) {
      const d = this.state.get(sm[1] + 'dup:' + sm[2]);
      if (d) for (const [k, v] of d.copy) m.set(k, v);
    }
    for (const [k, v] of this.state) if (k.startsWith(scope)) m.set(k, v);
    return m;
  }
  setOrder(tokens) { this._set('ord', tokens ? tokens.slice() : undefined, 'reorder'); }
  setLiteral(litKey, newCooked) { this._set('lit:' + litKey, newCooked, 'script-text'); }
  subtreeIds(id) {
    const s = new Set(), go = i => { s.add(i); for (const c of this.node(i).children) if (c.t === 'e') go(c.id); };
    go(id);
    return s;
  }
  curStyle(id, prop, scope = '') {
    const look = key => this._lookup(key);
    const s = look(scope + 'style:' + id + ':' + prop);
    if (s) return s.v.remove ? null : s.v.value;
    const a = look(scope + 'attr:' + id + ':style');
    const base = a ? (a.v.remove ? '' : a.v.value) : (this.node(id).attrVals.style || '');
    let hit = null;
    for (const d of splitDecls(base)) {
      const i = d.indexOf(':');
      if (i > 0 && d.slice(0, i).trim().toLowerCase() === prop) hit = d.slice(i + 1).trim();
    }
    return hit;
  }
  _patches(scope, restrictTo, seed) {
    const t = this.text, P = [], st = this.state;
    const merged = new Map(seed || []);
    for (const [k, v] of st)
      if (k.startsWith(scope) && !k.slice(scope.length).includes('/')) merged.set(k, v);
    const styles = new Map(), styleAttr = new Map(), dels = [];
    for (const [fullKey, v] of merged) {
      const k = fullKey.slice(scope.length), parts = k.split(':'), kind = parts[0];
      if (kind === 'ord') continue;
      if (kind === 'lit') {
        if (scope) continue;
        const l = this._litByKey(parts.slice(1).join(':'));
        const p = unitDiff(l.units, v, l.escFn, l.start);
        if (p) { p.ctx = l.ctx; P.push(p); }
        continue;
      }
      const id = +parts[1], n = this.node(id);
      if (restrictTo && !restrictTo.has(kind === 'dup' ? v.of : id)) continue;
      if (kind === 'text') {
        const gi = +parts[2], g = this.gaps(id).gaps[gi];
        let insertAt = g.after ? (g.after.t === 'e' ? this.node(g.after.id).end : g.after.end) : n.startTagEnd;
        if (!g.texts.length && (insertAt == null || Number.isNaN(insertAt)))
          throw new Error('cannot place new text here: the neighbouring markup has no position in the file');
        const first = g.texts[0];
        const isRaw = RAWISH.test(n.tag), isRcdata = /^(textarea|title)$/.test(n.tag);
        const units = first ? htmlUnits(t.slice(first.start, first.end), first.start, !isRaw) : [];
        let newText = v;
        if (this.file.eol === '\r\n') newText = newText.replace(/\n/g, '\r\n');
        const e = isRaw && !isRcdata ? (s => s) : esc.html;
        const ctx = isRaw && !isRcdata ? 'raw' : 'html';
        let p;
        if (first && cook(units) === first.value)
          p = unitDiff(this.file.eol === '\r\n'
              ? units.map(u => u.d === '\n' && u.e - u.s === 2 ? { ...u, d: '\r\n' } : u) : units, newText, e,
            insertAt);
        else
          p = first ? { start: first.start, end: first.end, text: e(newText) }
          : { start: insertAt, end: insertAt, text: e(newText) };
        if (p && LEADING_NL.test(n.tag) && gi === 0 && p.start === n.startTagEnd && /^\r?\n/.test(p.text))
          p.text = (this.file.eol === '\r\n' ? '\r\n' : '\n') + p.text;
        if (p) { p.ctx = ctx; P.push(p); }
        for (const extra of g.texts.slice(1)) P.push({ start: extra.start, end: extra.end, text: '' });
      } else if (kind === 'html') {
        const g = this.gaps(id).gaps[+parts[2]], first = g.texts[0], last = g.texts[g.texts.length - 1];
        const at = g.after ? (g.after.t === 'e' ? this.node(g.after.id).end : g.after.end) : n.startTagEnd;
        const raw = this.scopeTag ? markFmtTags(v.raw) : v.raw;
        P.push(first ? { start: first.start, end: last.end, text: raw, ctx: 'html' }
            : { start: at, end: at, text: raw, ctx: 'html' });
      } else if (kind === 'unw') {
        if (!this.scopeTag) {
          P.push({ start: n.start, end: n.startTagEnd, text: '' });
          if (n.endTagStart != null) P.push({ start: n.endTagStart, end: n.end, text: '' });
        }
      } else if (kind === 'add') {
        const h = this.scopeTag
          ? v.html.replace(/^<div /, '<div data-ds-add="' + k + '" ').replace(/^(<div [^>]*>)([\s\S]*)$/,
            (x, a, b) => a + markFmtTags(b)) : v.html;
        P.push({ start: n.endTagStart, end: n.endTagStart, text: h, ctx: 'html', order: -(+parts[2]) });
      } else if (kind === 'pic') {
        const h = this.scopeTag ? v.html.replace(/^<img /, '<img data-ds-pic="' + k + '" ') : v.html;
        P.push({ start: n.endTagStart, end: n.endTagStart, text: h, ctx: 'html', order: -(1e6 + +parts[2]) });
      } else if (kind === 'attr') {
        const name = parts.slice(2).join(':'), loc = n.attrs[name];
        if (name === 'style') {
          styleAttr.set(id, v);
          if (!styles.has(id)) styles.set(id, []);
          continue;
        }
        if (v.remove) { if (loc) P.push(attrRemoveRange(t, loc)); }
        else if (loc) {
          const r = attrValueRange(t, loc);
          if (!r)
            P.push({ start: loc.end, end: loc.end, text: '=' + this._quoteNew(n, v.value) });
          else if (r.q === '' && !/^[^\s"'=<>`]+$/.test(v.value))
            P.push({ start: r.start, end: r.end, text: '"' + esc.attr('"')(v.value) + '"' });
          else {
            const p = unitDiff(htmlUnits(t.slice(r.start, r.end), r.start), v.value, esc.attr(r.q), r.start);
            if (p) P.push(p);
          }
        } else
          P.push(this._newAttr(n, name, v.value));
      } else if (kind === 'style') {
        if (!styles.has(id)) styles.set(id, []);
        styles.get(id).push([parts.slice(2).join(':'), v]);
      }
      else if (kind === 'del')
        dels.push(n);
      else if (kind === 'delc') {
        const c = this.comments(id)[+parts[2]];
        if (c && c.start != null) P.push({ start: c.start, end: c.end, text: '' });
      }
      else if (kind === 'dup') {
        const src = this.node(v.of), cs = scope + parts[1] + '/';
        const rootGone = st.get(cs + 'del:' + v.of) === true;
        if (rootGone) {
          const sib = this._patches(cs, new Set([v.of]), v.copy).filter(p => p.dupOf === v.of &&
              p.start === src.end).sort((a, b) => b.order - a.order);
          if (sib.length)
            P.push({
              start: src.end,
              end: src.end,
              text: sib.map(p => p.text).join(''),
              order: +parts[1].slice(1),
              dupOf: v.of
            });
          continue;
        }
        const inner = this._patches(cs, this.subtreeIds(v.of), v.copy).map(p => p.del && p.core &&
            (p.start < src.start || p.end > src.end) ? Object.assign({}, p, { start: p.core[0], end: p.core[1] })
            : p).filter(p => p.start >= src.start && p.end <= src.end);
        let body = applyPatchesToText(t.slice(src.start, src.end),
          finalize(inner, t).map(p => ({ start: p.start - src.start, end: p.end - src.start, text: p.text })));
        if (this.scopeTag)
          body = body.replace(new RegExp(' ' + STAMP + '="\\d+"(?! ' + SCOPE_ATTR + '=)', 'g'), x => x + ' ' +
              SCOPE_ATTR + '="' + cs + '"');
        let ws = src.start;
        while (ws > 0 && /[ \t]/.test(t[ws - 1])) ws--;
        const lineStart = ws > 0 && (t[ws - 1] === '\n');
        const sep = lineStart ? (t[ws - 2] === '\r' ? '\r\n' : '\n') + t.slice(ws, src.start) : '';
        P.push({
          start: src.end,
          end: src.end,
          text: sep + body,
          order: +parts[1].slice(1),
          dupOf: v.of,
          tok: scope
            ? null : parts[1],
          sep
        });
      }
    }
    for (const [id, list] of styles) {
      const n = this.node(id), loc = n.attrs.style, r = loc && attrValueRange(t, loc);
      const fileVal = r ? cook(htmlUnits(t.slice(r.start, r.end), r.start)) : '';
      const av = styleAttr.get(id);
      let next = av ? (av.remove ? '' : av.value) : fileVal;
      for (const [prop, v] of list) next = editStyle(next, prop, v.remove ? null : v.value);
      if (av && av.remove && next.trim() === '') { if (loc) P.push(attrRemoveRange(t, loc)); continue; }
      if (next === fileVal && loc) continue;
      if (!loc) {
        if (next.trim() !== '' || (av && !av.remove)) P.push(this._newAttr(n, 'style', next));
        continue;
      }
      if (next.trim() === '' && !av) { P.push(attrRemoveRange(t, loc)); continue; }
      if (!r)
        P.push({ start: loc.end, end: loc.end, text: '=' + this._quoteNew(n, next) });
      else if (r.q === '' && !/^[^\s"'=<>`]+$/.test(next))
        P.push({ start: r.start, end: r.end, text: '"' + esc.attr('"')(next) + '"' });
      else {
        const p = unitDiff(htmlUnits(t.slice(r.start, r.end), r.start), next, esc.attr(r.q), r.start);
        if (p) P.push(p);
      }
    }
    for (const n of dels) {
      let s = n.start, e = n.end;
      let ls = s;
      while (ls > 0 && /[ \t]/.test(t[ls - 1])) ls--;
      let le = e;
      while (le < t.length && /[ \t]/.test(t[le])) le++;
      if ((ls === 0 || t[ls - 1] === '\n') &&
          (t[le] === '\n' || (t[le] === '\r' && t[le + 1] === '\n'))) { s = ls; e = le + (t[le] === '\r' ? 2 : 1); }
      P.push({ start: s, end: e, text: '', del: true, core: [n.start, n.end] });
    }
    const ord = !scope && !restrictTo && st.get('ord');
    if (ord) this._reorder(P, ord);
    return P;
  }
  _reorder(P, ord) {
    const t = this.text, slots = ord.map(tok => {
      if (tok[0] === 'n') {
        const n = this.node(+tok.slice(1));
        return { tok, pos: n.start, end: n.end, r: 1 };
      }
      const p = P.find(q => q.tok === tok);
      if (!p) throw new Error('slide order: the copied slide ' + tok + ' is gone');
      return { tok, pos: p.start, end: p.start, r: 0, p };
    });
    const nat = slots.slice().sort((a, b) => a.pos - b.pos || a.r - b.r || (a.p && b.p ? b.p.order - a.p.order : 0));
    for (let i = 1; i < nat.length; i++)
      if (nat[i].r && nat[i].pos < nat[i - 1].end)
        throw new Error('slide order: one slide holds another');
    const content = new Map(), gone = new Set();
    for (const x of slots) {
      if (!x.r) { content.set(x.tok, x.p.text.slice(x.p.sep.length)); continue; }
      const inner = P.filter(p => p.start >= x.pos && p.end <= x.end &&
          !(p.start === p.end && p.dupOf != null && (p.start === x.pos || p.start === x.end)));
      const seg = t.slice(x.pos, x.end);
      content.set(x.tok, applyPatchesToText(seg,
        finalize(inner.map(p =>
            Object.assign({}, p,
              { start: p.start - x.pos, end: p.end - x.pos, core: p.core &&
                  [p.core[0] - x.pos, p.core[1] - x.pos] })), seg)));
      x.inner = inner;
    }
    const add = [];
    nat.forEach((x, i) => {
      const want = ord[i];
      if (want === x.tok) return;
      if (x.r) {
        for (const p of x.inner) gone.add(p);
        add.push({ start: x.pos, end: x.end, text: content.get(want), moved: true });
      }
      else {
        gone.add(x.p);
        add.push({ start: x.pos, end: x.pos, text: x.p.sep + content.get(want), order: x.p.order, dupOf: x.p.dupOf });
      }
    });
    for (let i = P.length - 1; i >= 0; i--) if (gone.has(P[i])) P.splice(i, 1);
    P.push(...add);
  }
  _litByKey(key) {
    const [kind, start] = key.split('@');
    const L = this.literals;
    if (kind === 'num') {
      const s0 = parseInt(start, 10), raw = numAt(this.text, s0);
      return { start: s0, units: [...raw].map((d, i) => ({ s: s0 + i, e: s0 + i + 1, d })), escFn: x => x, ctx: 'js' };
    }
    const l = (kind === 'attr' ? L.attrs : kind === 'tpl' ? L.tpl : L.lits).find(x => x.start === parseInt(start, 10));
    const html = key.endsWith('#h');
    const base = l.kind === 'attr' ? esc.attr(l.q) : l.kind === 'tpl' ? esc.html : l.kind === 'json' ? esc.json
      : esc.js(l.q);
    return {
      start: l.start,
      units: html ? layerHtml(l.units) : l.units,
      escFn: html ? (s => base(esc.html(s))) : base,
      ctx: l.kind === 'js' || l.kind === 'json' ? 'js' : 'html'
    };
  }
  _quoteStyle(n) {
    const t = this.text;
    let dq = 0, sq = 0, nq = 0;
    const count = node => {
      for (const loc of Object.values(node.attrs || {})) {
        const r = attrValueRange(t, loc);
        if (!r) continue;
        r.q === '"' ? dq++ : r.q === "'" ? sq++ : nq++;
      }
    };
    count(n);
    if (!dq && !sq && !nq)
      for (let i = 0, c = 0; i < this.sm.nodes.length &&
          c < 400; i++) { if (!this.sm.nodes[i].implied) { count(this.sm.nodes[i]); c++; } }
    return sq > dq && sq >= nq ? "'" : nq > dq && nq > sq ? '' : '"';
  }
  _quoteNew(n, value) {
    let q = this._quoteStyle(n);
    if (q === '' && !/^[^\s"'=<>`]+$/.test(value)) q = '"';
    return q + esc.attr(q)(value) + q;
  }
  _newAttr(n, name, value) {
    const t = this.text;
    let at = n.startTagEnd - 1;
    const selfClose = t[at - 1] === '/';
    if (selfClose) at--;
    while (/\s/.test(t[at - 1])) at--;
    let q = this._quoteNew(n, value);
    if (selfClose && q[0] !== '"' && q[0] !== "'") q = '"' + esc.attr('"')(value) + '"';
    return { start: at, end: at, text: ' ' + name + '=' + q };
  }
  removeDuplicate(scope) {
    const m = /^(.*?)(c\d+)\/$/.exec(scope);
    this._set(m[1] + 'dup:' + m[2], undefined, 'remove duplicate');
  }
  patches() { return finalize(this._patches(''), this.text); }
  bake(mode = 'splice') {
    const patches = this.patches();
    if (mode === 'reencode')
      return { patches, bytes: encodeWhole(this.file, applyPatchesToText(this.text, patches)) };
    const parts = spliceParts(this.file, patches);
    return { patches, parts, get bytes() { return concatParts(parts); } };
  }
  locate(id) {
    const n = this.node(id), t = this.text;
    if (n.implied) return null;
    const [bs, be] = byteOffsets(this.file, [n.start, n.end]);
    if (!this._nl) {
      const a = [];
      for (let i = t.indexOf('\n'); i >= 0; i = t.indexOf('\n', i + 1)) a.push(i);
      this._nl = a;
    }
    let lo = 0, hi = this._nl.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (this._nl[m] < n.start) lo = m + 1; else hi = m;
    }
    const line = lo + 1, col = n.start - (lo ? this._nl[lo - 1] + 1 : 0) + 1;
    return {
      tag: n.tag,
      start: n.start,
      end: n.end,
      byteStart: bs,
      byteEnd: be,
      line,
      col,
      startTag: t.slice(n.start, n.startTagEnd),
      outer: t.slice(n.start, n.end)
    };
  }
  findProvenance(oldText, newText, hint = {}) {
    const L = this.literals;
    for (const id of hint.nodeIds || []) {
      for (const a of L.attrs.filter(a => a.node === id)) {
        const cur = this._curLit('attr@' + a.start, a.cooked);
        if (cur === oldText)
          return { ok: true, how: 'attribute ' + a.name, key: 'attr@' + a.start, value: newText };
        const num = s => s.replace(/[\s,\u00A0'_]/g, '');
        if (/^[\d.,\s\u00A0]+$/.test(oldText) && /\d/.test(oldText) && num(cur) === num(oldText) &&
            /^[\d.,\s\u00A0]+$/.test(newText))
          return {
            ok: true,
            how: 'attribute ' + a.name + ' (number, formatting removed)',
            key: 'attr@' + a.start,
            value: /[,\s]/.test(cur) ? newText : num(newText)
          };
      }
    }
    const cands = [];
    const add = (c, key) => {
      const cur = this._curLit(key, c.cooked);
      cands.push({ c, key, cur });
      if (/&[a-zA-Z#]/.test(cur)) {
        const hk = key + '#h';
        cands.push({ c, key: hk, cur: this._curLit(hk, cook(htmlUnits(cur))), html: true });
      }
    };
    L.lits.forEach(l => add(l, l.kind + '@' + l.start));
    L.attrs.forEach(a => add(a, 'attr@' + a.start));
    L.tpl.forEach(x => add(x, 'tpl@' + x.start));
    let exact = cands.filter(x => x.cur === oldText);
    if (exact.length === 1)
      return {
        ok: true,
        how: 'whole ' + exact[0].c.kind + ' string',
        key: exact[0].key,
        value: newText,
        mayNeedHtmlEscape: true
      };
    if (exact.length > 1) {
      if (hint.occurrence != null && hint.liveCount === exact.length) {
        exact.sort((a, b) => a.c.start - b.c.start);
        const x = exact[hint.occurrence];
        return {
          ok: true,
          how: 'whole ' + x.c.kind + ' string, picked by order (' + (hint.occurrence + 1) + ' of ' + exact.length +
            '), must be checked by re-render',
          key: x.key,
          value: newText,
          guess: true,
          mayNeedHtmlEscape: true
        };
      }
      return { ok: false, reason: 'the deck\'s script holds exactly this text in ' + exact.length +
          ' places, and LastPixel cannot tell which one shows here' };
    }
    let a = 0;
    while (a < oldText.length && a < newText.length && oldText[a] === newText[a]) a++;
    let b = 0;
    while (b < oldText.length - a && b < newText.length - a &&
        oldText[oldText.length - 1 - b] === newText[newText.length - 1 - b])
      b++;
    let cs = a, ce = oldText.length - b;
    while (cs > 0 && /\S/.test(oldText[cs - 1])) cs--;
    while (ce < oldText.length && /\S/.test(oldText[ce])) ce++;
    const core = oldText.slice(cs, ce);
    let best = [], bestLen = -1;
    if (core.length)
      for (const x of cands) {
        for (let i = x.cur.indexOf(core); i >= 0; i = x.cur.indexOf(core, i + 1)) {
          let l = 0;
          while (cs - l > 0 && i - l > 0 && x.cur[i - l - 1] === oldText[cs - l - 1]) l++;
          let r = 0;
          while (ce + r < oldText.length && i + core.length + r < x.cur.length &&
              x.cur[i + core.length + r] === oldText[ce + r])
            r++;
          const len = l + core.length + r, full = l === cs && ce + r === oldText.length;
          const m = { x, at: i - l, ctxStart: cs - l, len, full };
          if (len > bestLen) { best = [m]; bestLen = len; } else if (len === bestLen) best.push(m);
        }
      }
    if (best.length > 1 && best.every(m => m.full) && hint.occurrence != null && hint.liveCount === best.length) {
      best.sort((p, q) => p.x.c.start - q.x.c.start || p.at - q.at);
      best = [Object.assign(best[+hint.occurrence], { guess: true })];
    }
    {
      const alnum = s => (s.match(/[\p{L}\p{N}]/gu) || []).length, wch = c => !!c && /[\p{L}\p{N}_]/u.test(c);
      const unsafe = m => {
        const cur = m.x.cur;
        if (/^attr@/.test(m.x.key) || m.len === cur.length) return false;
        const seg = cur.slice(m.at, m.at + m.len);
        if (alnum(seg) < 2 && !/^\d$/.test(seg.trim())) return true;
        if (!/[\s<]/.test(cur)) return true;
        return (wch(cur[m.at - 1]) && wch(seg[0])) || (wch(cur[m.at + m.len]) && wch(seg[seg.length - 1]));
      };
      if (best.some(unsafe))
        return { ok: false, reason: 'the deck\'s script works this text out while the deck runs, so the file has no words here to change' };
    }
    if (best.length === 1 && (best[0].full || bestLen >= 12 || bestLen === best[0].x.cur.length)) {
      const m = best[0], seg = newText.slice(m.ctxStart, newText.length - (oldText.length - (m.ctxStart + m.len)));
      const inHtml = /<[a-zA-Z\/]/.test(m.x.cur);
      const value = m.x.cur.slice(0, m.at) + (inHtml && !m.x.html ? esc.html(seg) : seg) + m.x.cur.slice(m.at + m.len);
      return {
        ok: true,
        how: (m.full ? 'inside one ' : 'partly inside one ') + m.x.c.kind + ' string' +
          (m.full ? '' : ' (the rest of the visible text is computed)') +
          (m.guess ? ', picked by order, must be checked by re-render' : ''),
        key: m.x.key,
        value,
        partial: !m.full,
        guess: !!m.guess
      };
    }
    if (best.length > 1)
      return { ok: false, reason: 'the deck\'s script holds these words in ' + best.length +
          ' places, and LastPixel cannot tell which one shows here' };
    return { ok: false, reason: 'the deck\'s script works this text out while the deck runs, so the file has no words here to change' };
  }
  _curLit(key, orig) { return this.state.has('lit:' + key) ? this.state.get('lit:' + key) : orig; }
}

function finalize(P, t) {
  P = P.filter(Boolean).map(p => ({ ...p }));
  for (const d of P)
    if (d.del && d.core) {
      if (P.some(p => p !== d && !p.del && p.end >= d.start && p.start <= d.end &&
          (p.end <= d.core[0] || p.start >= d.core[1]))) { d.start = d.core[0]; d.end = d.core[1]; }
    }
  {
    const D0 = P.filter(p => p.del);
    P = P.filter(p => !p.del ||
        !D0.some(d => d !== p && d.start <= p.start && d.end >= p.end &&
            (d.start < p.start || d.end > p.end || D0.indexOf(d) < D0.indexOf(p))));
  }
  const dels = P.filter(p => p.del);
  P = P.filter(p => p.del || !dels.some(d => p.start >= d.start && p.end <= d.end &&
      !(p.start === p.end && (p.start === d.start || p.start === d.end))));
  P.sort((a, b) => a.start - b.start || a.end - b.end || (b.order || 0) - (a.order || 0));
  for (let i = 1; i < P.length; i++)
    if (P[i].start < P[i - 1].end)
      throw new Error('conflicting edits at source offsets ' + P[i - 1].start + '-' + P[i - 1].end + ' and ' +
          P[i].start + '-' + P[i].end);
  const out = [];
  for (const p of P) {
    let { start, end, text } = p;
    const hi = c => c >= 0xDC00 && c <= 0xDFFF;
    let a = 0;
    while (start + a < end && a < text.length && t[start + a] === text[a]) a++;
    while (a > 0 && hi(text.charCodeAt(a))) a--;
    start += a;
    text = text.slice(a);
    let b = 0;
    while (end - b > start && b < text.length && t[end - 1 - b] === text[text.length - 1 - b]) b++;
    while (b > 0 && hi(t.charCodeAt(end - b))) b--;
    end -= b;
    text = text.slice(0, text.length - b);
    if (start !== end || text) out.push({ start, end, text, ctx: p.ctx });
  }
  return out;
}

function splitDecls(value) {
  const out = [];
  let depth = 0, q = null, s = 0;
  for (let i = 0; i <= value.length; i++) {
    const c = value[i];
    if (i === value.length || (c === ';' && !depth && !q)) {
      out.push(value.slice(s, i));
      s = i + 1;
      continue;
    }
    if (q) { if (c === '\\') i++; else if (c === q) q = null; }
    else if (c === '"' || c === "'") q = c; else if (c === '(') depth++; else if (c === ')') depth--;
  }
  return out;
}

export function editStyle(value, prop, newVal) {
  const decls = [];
  let depth = 0, q = null, s = 0;
  for (let i = 0; i <= value.length; i++) {
    const c = value[i];
    if (i === value.length || (c === ';' && !depth && !q)) {
      decls.push([s, i]);
      s = i + 1;
      continue;
    }
    if (q) { if (c === '\\') i++; else if (c === q) q = null; }
    else if (c === '"' || c === "'") q = c; else if (c === '(') depth++; else if (c === ')') depth--;
  }
  let hit = null;
  for (const [ds, de] of decls) {
    const d = value.slice(ds, de), ci = d.indexOf(':');
    if (ci > 0 && d.slice(0, ci).trim().toLowerCase() === prop.toLowerCase()) hit = [ds, de, ci];
  }
  if (hit) {
    const [ds, de, ci] = hit;
    if (newVal === null) {
      let e = de < value.length ? de + 1 : de, st = ds;
      if (de >= value.length && st > 0) { st--; }
      return (value.slice(0, st) + value.slice(e)).replace(/^\s+$/, '');
    }
    const d = value.slice(ds, de), lead = /^\s*/.exec(d.slice(ci + 1))[0], trail = /\s*$/.exec(d)[0];
    return value.slice(0, ds + ci + 1) + lead + newVal + trail + value.slice(de);
  }
  if (newVal === null) return value;
  const spaced = /:\s/.test(value), semiSpace = /;\s+\S/.test(value), trimmed = value.replace(/\s+$/, '');
  if (!trimmed) return prop + (spaced ? ': ' : ':') + newVal;
  return trimmed + (trimmed.endsWith(';') ? (semiSpace ? ' ' : '') : (semiSpace ? '; ' : ';')) + prop +
    (spaced ? ': ' : ':') + newVal + (value.replace(/\s+$/, '').endsWith(';') ? ';' : '');
}

export function sourceOf(session, el) {
  const v = el.getAttribute && el.getAttribute(STAMP);
  if (v == null) {
    const up = el.parentElement && el.parentElement.closest('[' + STAMP + ']');
    return { kind: 'generated', nearest: up ? +up.getAttribute(STAMP) : null };
  }
  const id = +v, n = session.node(id), scope = el.getAttribute(SCOPE_ATTR) || '';
  let twins = 0;
  for (const e of el.ownerDocument.querySelectorAll('[' + STAMP + '="' + id + '"]'))
    if ((e.getAttribute(SCOPE_ATTR) || '') === scope) twins++;
  return { kind: 'source', id, scope, clone: twins > 1 || (n.inTemplate && !el.closest('template')), twins };
}

const SENT_BR = '\uE000';

function liveLayout(session, el) {
  const src = sourceOf(session, el);
  const seq = [{ text: '', nodes: [] }];
  let unknown = false;
  const anchors = src.kind === 'source' ? session.gaps(src.id).anchors : [];
  let ap = 0;
  for (const c of el.childNodes) {
    if (c.nodeType === 3) { seq[seq.length - 1].text += c.data; seq[seq.length - 1].nodes.push(c); }
    else if (c.nodeType === 8) {
      seq.push({ anchor: 'c', node: c }, { text: '', nodes: [] });
      while (ap < anchors.length && anchors[ap] !== 'c') ap++;
      ap++;
    }
    else if (c.nodeType === 1) {
      const s = c.getAttribute(STAMP);
      if (s != null && src.kind === 'source' && session.node(+s).parent === src.id) {
        seq.push({ anchor: +s, el: c }, { text: '', nodes: [] });
        const k = anchors.indexOf(+s, ap);
        if (k >= 0) ap = k + 1;
      }
      else if (s == null && src.kind === 'source' && ap < anchors.length && typeof anchors[ap] === 'number' &&
          session.node(anchors[ap]).implied && session.node(anchors[ap]).tag === c.tagName.toLowerCase()) {
            seq.push({ anchor: anchors[ap], el: c, implied: true }, { text: '', nodes: [] });
            ap++;
          }
      else if (s == null && c.tagName === 'BR')
        seq[seq.length - 1].text += SENT_BR;
      else { unknown = true; seq.push({ anchor: 'x', el: c }, { text: '', nodes: [] }); }
    }
  }
  return { src, seq, unknown };
}

export function beginEdit(session, el) {
  const snap = [];
  const walk = e => {
    const L = liveLayout(session, e);
    snap.push({ el: e, L });
    for (const s of L.seq) if (s.el && !s.implied) walk(s.el);
  };
  walk(el);
  return { root: el, snap };
}

export function commitEdit(session, token) {
  const report = [];
  for (const { el, L: before } of token.snap) {
    if (!el.isConnected) continue;
    const after = liveLayout(session, el), src = before.src, scope = src.scope || '';
    const aAnch = after.seq.filter(s => 'anchor' in s), bAnch = before.seq.filter(s => 'anchor' in s);
    if (src.kind === 'source' && !before.unknown && !after.unknown) {
      const { gaps, anchors } = session.gaps(src.id);
      const cIdx = [];
      anchors.forEach((a, i) => { if (a === 'c') cIdx.push(i); });
      const bCom = bAnch.filter(b => b.anchor === 'c');
      const comPos = new Map();
      const comOk = bCom.length === cIdx.length;
      if (comOk) bCom.forEach((b, k) => comPos.set(b.node, k));
      const posOf = a => a.anchor === 'c' ? (comPos.has(a.node) ? cIdx[comPos.get(a.node)] : -1)
        : anchors.indexOf(a.anchor);
      let scriptOwned = !comOk, k0 = 0;
      for (const s of before.seq) {
        if ('anchor' in s) { k0 = posOf(s) + 1; continue; }
        if (gaps[k0] === undefined) { scriptOwned = true; continue; }
        const cur = session.gapCurrentText(src.id, k0, scope);
        if (s.text !== cur && (s.text.trim() !== '' || cur.trim() !== '')) scriptOwned = true;
      }
      if (!scriptOwned) {
        const goneEls = bAnch.filter(b => typeof b.anchor === 'number' && !aAnch.some(a => a.anchor === b.anchor));
        const goneComs = bCom.filter(b => !aAnch.some(a => a.anchor === 'c' && a.node === b.node));
        let okStruct = true, prevPos = -1, curGap = 0;
        const liveGapText = new Map();
        for (const s of after.seq) {
          if ('anchor' in s) {
            const p = posOf(s);
            if (p < 0 || p <= prevPos) { okStruct = false; break; }
            prevPos = p;
            curGap = p + 1;
          }
          else
            liveGapText.set(curGap, (liveGapText.get(curGap) || '') + s.text);
        }
        if (okStruct) {
          for (const g of goneEls) {
            if (session.node(g.anchor).implied) {
              report.push({ ok: false,
                reason: 'a line break or part that the browser added while it repaired the deck was removed; the file has nothing there to remove' });
              continue;
            }
            session.deleteElement(g.anchor, scope);
            report.push({ ok: true, how: 'element removed while editing', id: g.anchor });
          }
          for (const g of goneComs) {
            session.deleteComment(src.id, comPos.get(g.node), scope);
            report.push({ ok: true,
              how: 'comment removed while editing (the browser drops it when typing over it)', id: src.id });
          }
          const anyGone = goneEls.length + goneComs.length > 0;
          for (let k = 0; k < gaps.length; k++) {
            const cur = session.gapCurrentText(src.id, k, scope);
            const now = liveGapText.has(k) ? liveGapText.get(k) : (anyGone ? '' : cur);
            if (now !== cur) {
              session.setText(src.id, k, now, scope);
              report.push({ ok: true, how: 'source text node', id: src.id, gap: k, shared: !!src.clone });
            }
          }
          continue;
        }
        if (src.kind === 'source') {
          report.push({ ok: false,
            reason: 'the markup of this element is not what the browser shows (it was repaired or rearranged), so the change cannot be placed safely; ask AI' });
          continue;
        }
      }
    }
    const hintIds = [];
    for (let p = el; p; p = p.parentElement) {
      const s = p.getAttribute(STAMP);
      if (s != null) { hintIds.push(+s); }
      if (hintIds.length >= 2) break;
    }
    before.seq.forEach((s, i) => {
      if ('anchor' in s) return;
      const now = after.seq[i] && !('anchor' in after.seq[i]) ? after.seq[i].text : null;
      if (now === null) {
        report.push({ ok: false, reason: 'the edit changed the element structure of script-made content',
          scriptMade: true });
        return;
      }
      if (now === s.text) return;
      const doc = el.ownerDocument, all = [];
      const w = doc.createTreeWalker(doc.body, 4);
      let nd, occ = null;
      let g = -1, gi = 0;
      while ((nd = w.nextNode())) {
        if (nd.parentElement.closest('script,style,template')) continue;
        if (nd === s.nodes[0]) {
          occ = all.length;
          all.push(nd);
          g = gi;
        } else if (nd.data === s.text) all.push(nd);
        gi++;
      }
      let r = session.findProvenance(s.text.split(SENT_BR).join('\n'), now.split(SENT_BR).join('\n'),
        { nodeIds: hintIds.slice(0, 1), occurrence: occ, liveCount: all.length });
      try {
        r = dataTyped(session, s.nodes[0] && s.nodes[0].parentElement || el, s.text, now, r);
      } catch (e) { }
      if (r.ok && !r.data && (r.partial || r.guess))
        r = { ok: false, reason: 'the deck\'s script builds this text while the deck runs, and LastPixel could not follow it back to one string in the file' };
      if (!r.ok && !r.data && s.nodes.length === 1 && !s.text.includes(SENT_BR) && !now.includes(SENT_BR))
        r.trace = { node: g };
      if (r.ok) session.setLiteral(r.key, r.value);
      report.push({ ...r, scriptMade: true, old: s.text, new: now });
    });
  }
  return report;
}
