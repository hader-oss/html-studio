// Compares two versions of a deck and lists requests for an AI assistant.
export function bin(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 32768)
    s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768));
  return s;
}
export function unbin(s) {
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255;
  return u;
}

function tokens(s) {
  const at = [0];
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (c === 10 || c === 62) at.push(i + 1); }
  if (at[at.length - 1] !== s.length) at.push(s.length);
  return at;
}

function matches(a, b, maxD) {
  const n = a.length, m = b.length, off = maxD + 1, V = new Int32Array(2 * maxD + 3), trace = [];
  for (let d = 0; d <= maxD; d++) {
    trace.push(V.slice());
    for (let k = -d; k <= d; k += 2) {
      let x = (k === -d || (k !== d && V[off + k - 1] < V[off + k + 1])) ? V[off + k + 1] : V[off + k - 1] + 1,
        y = x - k;
      while (x < n && y < m && a[x] === b[y]) { x++; y++; }
      V[off + k] = x;
      if (x >= n && y >= m) {
        const pairs = [];
        let cx = n, cy = m;
        for (let e = d; e > 0; e--) {
          const W = trace[e], kk = cx - cy, pk = (kk === -e || (kk !== e && W[off + kk - 1] < W[off + kk + 1]))
            ? kk + 1 : kk - 1, px = W[off + pk], py = px - pk;
          while (cx > px && cy > py) {
            cx--;
            cy--;
            pairs.push(cx, cy);
          }
          cx = px;
          cy = py;
        }
        while (cx > 0 && cy > 0) {
          cx--;
          cy--;
          pairs.push(cx, cy);
        }
        return pairs;
      }
    }
  }
  return null;
}

function wordTokens(s) {
  const at = [0];
  let w = null;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i), isW = c >= 128 || (c >= 48 && c <= 57) || (c >= 65 && c <= 90) ||
      (c >= 97 && c <= 122) || c === 95;
    if (i && (isW !== w || !isW)) at.push(i);
    w = isW;
  }
  if (at[at.length - 1] !== s.length) at.push(s.length);
  return at;
}

function blocksOf(a, b, ta, tb, maxD) {
  const ids = new Map(), id = s => {
    let v = ids.get(s);
    if (v === undefined) ids.set(s, v = ids.size);
    return v;
  };
  const na = ta.length - 1, nb = tb.length - 1;
  let p = 0;
  while (p < na && p < nb && ta[p + 1] === tb[p + 1] && a.slice(ta[p], ta[p + 1]) === b.slice(tb[p], tb[p + 1]))
    p++;
  let q = 0;
  while (q < na - p && q < nb - p && a.slice(ta[na - q - 1], ta[na - q]) === b.slice(tb[nb - q - 1], tb[nb - q]))
    q++;
  const A2 = new Int32Array(na - p - q), B2 = new Int32Array(nb - p - q);
  for (let i = 0; i < A2.length; i++) A2[i] = id(a.slice(ta[p + i], ta[p + i + 1]));
  for (let j = 0; j < B2.length; j++) B2[j] = id(b.slice(tb[p + j], tb[p + j + 1]));
  const pr = matches(A2, B2, Math.min(maxD, Math.max(64, Math.floor(4e7 / (A2.length + B2.length + 1))))), out = [];
  if (!pr)
    out.push([0, A2.length, 0, B2.length]);
  else {
    let i = 0, j = 0;
    for (let k = pr.length - 2; k >= -2; k -= 2) {
      const mi = k >= 0 ? pr[k] : A2.length, mj = k >= 0 ? pr[k + 1] : B2.length;
      if (mi > i || mj > j) out.push([i, mi, j, mj]);
      i = mi + 1;
      j = mj + 1;
    }
  }
  return out.map(([i0, i1, j0, j1]) => [ta[p + i0], ta[p + i1], tb[p + j0], tb[p + j1]]);
}

export function diffBytes(A, B, maxD = 1500) {
  const a = typeof A === 'string' ? A : bin(A), b = typeof B === 'string' ? B : bin(B);
  if (a === b) return [];
  const hunks = [], push = (a0, a1, b0, b1) => {
    while (a0 < a1 && b0 < b1 && a.charCodeAt(a0) === b.charCodeAt(b0)) { a0++; b0++; }
    while (a1 > a0 && b1 > b0 && a.charCodeAt(a1 - 1) === b.charCodeAt(b1 - 1)) { a1--; b1--; }
    if (a0 !== a1 || b0 !== b1) hunks.push({ a0, a1, b0, b1 });
  };
  for (const [a0, a1, b0, b1] of blocksOf(a, b, tokens(a), tokens(b), maxD)) {
    if (a1 - a0 > 200000 || b1 - b0 > 200000) { push(a0, a1, b0, b1); continue; }
    const sa = a.slice(a0, a1), sb = b.slice(b0, b1);
    for (const [x0, x1, y0, y1] of blocksOf(sa, sb, wordTokens(sa), wordTokens(sb), maxD))
      push(a0 + x0, a0 + x1, b0 + y0, b0 + y1);
  }
  return hunks;
}

function count2(s, pat, from = 0) {
  const i = s.indexOf(pat, from);
  if (i < 0) return [0, -1];
  return [s.indexOf(pat, i + 1) < 0 ? 1 : 2, i];
}

export function mergeOnto(base, mine, theirs, opts = {}) {
  const B = typeof base === 'string' ? base : bin(base), M = typeof mine === 'string' ? mine : bin(mine),
    T = typeof theirs === 'string' ? theirs : bin(theirs);
  const hunks = diffBytes(B, M), put = [], failed = [], same = [];
  for (const h of hunks) {
    const old = B.slice(h.a0, h.a1), nw = M.slice(h.b0, h.b1);
    let done = null;
    for (const k of [16, 32, 64, 128, 256, 512, 1024, 2048, 4096]) {
      for (const [l, r] of [[k, k], [2 * k, 0], [0, 2 * k]]) {
        const L = B.slice(Math.max(0, h.a0 - l), h.a0), R = B.slice(h.a1, h.a1 + r);
        if (!L && !R && !old) continue;
        const pat = L + old + R;
        if (count2(B, pat)[0] !== 1) continue;
        const [n, at] = count2(T, pat);
        if (n === 1) {
          done = { at: at + L.length, end: at + L.length + old.length, text: nw, h };
          break;
        }
        if (n === 0 && count2(T, L + nw + R)[0] === 1) { done = { already: true, h }; break; }
      }
      if (done) break;
      if (h.a0 - k <= 0 && h.a1 + k >= B.length) break;
    }
    if (!done)
      failed.push({
        h,
        old,
        text: nw,
        near: B.slice(Math.max(0, h.a0 - 60), h.a0) + '[...]' +
          B.slice(h.a1, h.a1 + 60)
      });
    else if (done.already) same.push(done); else put.push(done);
  }
  put.sort((x, y) => x.at - y.at);
  for (let i = 1; i < put.length; i++)
    if (put[i].at < put[i - 1].end) {
      failed.push({
        h: put[i].h,
        old: B.slice(put[i].h.a0, put[i].h.a1),
        text: put[i].text,
        near: '(overlaps another edit)'
      });
      put.splice(i--, 1);
    }
  let out = '', pos = 0;
  for (const x of put) { out += T.slice(pos, x.at) + x.text; pos = x.end; }
  out += T.slice(pos);
  return {
    text: out,
    bytes: opts.string ? null : unbin(out),
    total: hunks.length,
    put: put.length,
    already: same.length,
    failed
  };
}

const plain = s => s.replace(/<script[\s\S]*?(<\/script>|$)|<style[\s\S]*?(<\/style>|$)/gi,
  ' ').replace(/<[^>]*>?/g, ' ').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g,
    '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/[ \t\r\n\f\v]+/g,
      ' ').replace(/^ | $/g, '');
function utf8(s) {
  try {
    return new TextDecoder('utf-8').decode(unbin(s)).replace(/^\ufffd+|\ufffd+$/g, '');
  } catch (e) { return s; }
}
function inside(s, at, open, close) {
  const o = s.lastIndexOf(open, at), c = s.lastIndexOf(close, at);
  return o >= 0 && o > c;
}

export function whatChanged(oldB, newB, slides = []) {
  const a = typeof oldB === 'string' ? oldB : bin(oldB), b = typeof newB === 'string' ? newB : bin(newB);
  const hunks = diffBytes(a, b), res = { slides: [], styles: 0, script: 0, other: 0, hunks: hunks.length },
    by = new Map();
  const la = a.toLowerCase(), lb = b.toLowerCase();
  for (const h of hunks) {
    const sl = slides.find(s => h.b0 >= s.b0 && h.b0 < s.b1) ||
      (h.b1 > h.b0 ? slides.find(s => h.b1 > s.b0 && h.b1 <= s.b1) : null);
    if (inside(lb, h.b0, '<style', '</style') ||
        inside(la, h.a0, '<style', '</style')) { if (!sl) { res.styles++; continue; } }
    else if (inside(lb, h.b0, '<script', '</script') ||
        inside(la, h.a0, '<script', '</script')) { if (!sl) { res.script++; continue; } }
    if (!sl) { res.other++; continue; }
    let e = by.get(sl.i);
    if (!e) by.set(sl.i, e = { i: sl.i, texts: [], edits: 0 });
    e.edits++;
    const wa = widen(a, h.a0, h.a1), wb = widen(b, h.b0, h.b1), ta = utf8(plain(a.slice(wa[0], wa[1]))),
      tb = utf8(plain(b.slice(wb[0], wb[1])));
    if (ta !== tb && e.texts.length < 3) e.texts.push([ta.slice(0, 80), tb.slice(0, 80)]);
  }
  res.slides = [...by.values()].sort((x, y) => x.i - y.i);
  return res;
}

function widen(s, x0, x1) {
  let i = x0, j = x1;
  while (i > 0 && s[i - 1] !== '>' && x0 - i < 200) i--;
  while (j < s.length && s[j] !== '<' && j - x1 < 200) j++;
  return [i, j];
}

export function changeWords(r, total) {
  const parts = [];
  for (const s of r.slides.slice(0, 6))
    parts.push('slide ' + (s.i + 1) +
        (s.texts.length ? ' (' +
            s.texts.map(([x, y]) => !x ? 'added "' + y + '"' : !y ? 'removed "' + x + '"' : '"' + x + '" -> "' +
                y + '"').join('; ') + ')' : ''));
  if (r.slides.length > 6)
    parts.push((r.slides.length - 6) + ' more slide' + (r.slides.length > 7 ? 's' : ''));
  if (r.styles) parts.push("the deck's styles");
  if (r.script) parts.push("the deck's script");
  if (r.other) parts.push('other parts of the file');
  if (!parts.length) return total ? 'nothing that shows on a slide' : 'nothing';
  return parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0];
}

export class RequestList {
  constructor(ui) {
    this.ui = ui;
    this.items = [];
    this.deck = null;
    const add = document.createElement('button');
    add.id = 'bAddReq';
    add.textContent = 'Add to list';
    add.dataset.tip = 'Keep this request in a list and write the next one; copy them all as one request at the end';
    add.addEventListener('click', () => this.add());
    ui.row.appendChild(add);
    this.addBtn = add;
    const box = document.createElement('div');
    box.id = 'reqList';
    box.className = 'rlist';
    box.hidden = true;
    box.innerHTML = '<div class="rhead"><b>Request list</b> <span id="reqN" class="muted small"></span></div>' +
      '<ol id="reqItems" class="small"></ol><div class="row"><button id="bCopyAll">Copy all as one request</button>' +
      '<button id="bSaveAll">Save all as file&hellip;</button><button id="bClearList" class="linkish">' +
      'Clear list</button></div>';
    ui.box.insertAdjacentElement('afterend', box);
    this.box = box;
    box.querySelector('#bCopyAll').addEventListener('click', () => this.copyAll());
    box.querySelector('#bSaveAll').addEventListener('click', () => this.saveAll());
    box.querySelector('#bSaveAll').hidden = !ui.canSave;
    box.querySelector('#bClearList').addEventListener('click', () => this.clear());
  }
  forDeck(name) {
    if (this.deck !== name) {
      this.deck = name;
      this.items = [];
      this.render();
    }
  }
  add(item) {
    const it = item || { words: this.ui.words().trim(), text: this.ui.build(), where: this.ui.where() };
    if (!item && !it.words) {
      this.ui.status('Type what the AI should change first, then add it to the list.', 'warn');
      return null;
    }
    this.items.push(it);
    this.render();
    if (!item) {
      this.ui.clear();
      this.ui.status('Added to the request list (' + this.items.length +
          '). Select the next part and type the next request, or copy them all as one.', 'ok');
    }
    return it;
  }
  remove(k) { this.items.splice(k, 1); this.render(); }
  clear() { this.items = []; this.render(); }
  render() {
    const box = this.box;
    box.hidden = !this.items.length;
    box.querySelector('#reqN').textContent = this.items.length ? '(' + this.items.length + ')' : '';
    const ol = box.querySelector('#reqItems');
    ol.textContent = '';
    this.items.forEach((it, k) => {
      const li = document.createElement('li'), t = document.createElement('span'), x = document.createElement('button');
      t.textContent = (it.where ? it.where + ': ' : '') + it.words;
      x.className = 'tb rx';
      x.textContent = '\u00d7';
      x.setAttribute('aria-label', 'Remove request ' + (k + 1));
      x.title = 'Remove from the list';
      x.addEventListener('click', () => this.remove(k));
      li.append(t, ' ', x);
      ol.appendChild(li);
    });
  }
  text() {
    const n = this.items.length,
      out = ['LastPixel request list: ' + n + ' change' + (n === 1 ? '' : 's') + ' to make in ' +
          (this.ui.name() || 'the deck') +
          '. Make each one; then tell the user to press "Reload from disk" in LastPixel.', ''];
    this.items.forEach((it, k) => {
      out.push('## Request ' + (k + 1) + ' of ' + n);
      out.push(it.text);
      out.push('');
    });
    return out.join('\n');
  }
  async copyAll() {
    if (!this.items.length) return null;
    const t = this.text();
    try {
      await navigator.clipboard.writeText(t);
      this.ui.status('Copied ' + this.items.length +
          ' requests as one. Paste it into your AI; when the AI is done, press Reload from disk.', 'ok');
    }
      catch (e) {
        this.ui.show(t);
        this.ui.status('Copy was blocked by the browser; the text is selected below, press Ctrl+C.', 'warn');
      }
    return t;
  }
  async saveAll() {
    if (!this.items.length) return null;
    const t = this.text();
    await this.ui.save(t);
    return t;
  }
}
