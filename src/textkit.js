// Text styling helpers.
const STEPS = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72, 80, 96, 112, 128, 144, 160,
  192, 224, 256];
const COMMON = ['Arial', 'Helvetica', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Segoe UI', 'Georgia',
  'Times New Roman', 'Courier New', 'Consolas', 'Impact'];
const GENERIC = ['sans-serif', 'serif', 'monospace', 'system-ui'];
const SERIFY = /serif|georgia|times|garamond|baskerville|palatino|cambria|book|caslon|merriweather|playfair|lora|bodoni|didot/i,
  MONOY = /mono|courier|consolas|menlo|code/i;
const fallbackOf = n => GENERIC.includes(n.toLowerCase()) ? '' : MONOY.test(n) ? 'monospace'
  : (SERIFY.test(n) && !/sans/i.test(n)) ? 'serif' : 'sans-serif';
const NOT_TEXT = /^(IMG|SVG|VIDEO|CANVAS|IFRAME|PICTURE|AUDIO|OBJECT|EMBED|svg)$/;
const WORD = {
  'font-size': 'size',
  'font-family': 'font',
  color: 'colour',
  'text-align': 'alignment',
  'line-height': 'line spacing',
  list: 'list'
};

export function textkit(S) {
  const { A, P } = S;
  const st = { edits: new Map(), lastCheck: null };
  const say = (m, k, acts) => S.status(m, k, acts || []);
  const FX = () => S.fx && S.fx(), X2 = () => S.x2 && S.x2();
  function askClaude(el, words) {
    S.handOff(el || null, 'editing');
    const a = document.getElementById('ask');
    if (a) { a.value = words; A.askAuto = words; }
  }
  const refuse = (msg, el, ask) => {
    say(msg, 'warn', ask ? [['Ask AI', () => askClaude(el, ask)]] : []);
    A.lastReport = { refused: true, reason: msg };
    return { refused: true, reason: msg };
  };
  const busyNow = () => {
    if (A.covered || A.drawLoop || A.jobBusy || (A.jobs && A.jobs.length) ||
        A.baking) { say('Wait a moment: the slides are being updated.'); return true; }
    return false;
  };
  const isNew = el => {
    const f = FX();
    return !!(f && f.owns && el && (f.owns(el) || (el.closest && el.closest('[data-ds-add]'))));
  };
  const newBox = el => el && el.closest ? el.closest('[data-ds-add]') : el;
  const isPic = el => { const x = X2(); return !!(x && x.owns && x.owns(el)); };
  function targets() {
    if (!A.S || !A.doc) return [];
    if (A.editing && A.editing.el && A.editing.el.isConnected) return [A.editing.el];
    const m = A.fx && A.fx.multi;
    if (m && m.length > 1) return m.filter(e => e && e.isConnected);
    return A.sel && A.sel.isConnected && A.sel.ownerDocument === A.doc ? [A.sel] : [];
  }
  function textless(el) {
    return !el || el.nodeType !== 1 || NOT_TEXT.test(el.tagName) || isPic(el) || !(el.textContent || '').trim();
  }
  const cs = el => A.win.getComputedStyle(el);
  const px = v => parseFloat(v) || 0;
  const firstFamily = f => (String(f || '').split(',')[0] || '').trim().replace(/^["']|["']$/g, '');
  function state() {
    const t = targets(), el = t[0];
    if (!el) return { can: false, why: 'Select a text part first.', n: 0 };
    if (t.every(textless))
      return { can: false, why: isPic(el) ? 'A picture has no text.' : 'This part has no text.', n: t.length };
    const c = cs(el), fs = px(c.fontSize), lh = c.lineHeight === 'normal' ? 'normal'
      : Math.round(px(c.lineHeight) / (fs || 1) * 100) / 100;
    const list = c.display === 'list-item' && /^(disc|decimal)$/.test(c.listStyleType) ? c.listStyleType : null;
    let why = '';
    if (!isNew(el))
      try { S.targetOf(el); } catch (e) {
        why = e.code === 'CLONE' ? 'This part is one of several copies made from one template: Ask AI.'
          : 'This part is made by the deck\'s script: Ask AI.';
      }
    return {
      can: !why,
      why,
      n: t.length,
      size: Math.round(fs * 10) / 10,
      family: firstFamily(c.fontFamily),
      color: c.color,
      align: normAlign(c.textAlign, c.direction),
      lh,
      list
    };
  }
  const normAlign = (a, dir) => a === 'start' ? (dir === 'rtl' ? 'right' : 'left') : a === 'end'
    ? (dir === 'rtl' ? 'left' : 'right') : a === '-webkit-center' ? 'center' : a;
  function fontGroups() {
    const deck = [], kindOf = new Map(), add = (f, kind) => {
      f = firstFamily(f);
      if (!f || GENERIC.includes(f.toLowerCase()) ||
          /^(inherit|initial|cursive|fantasy|-apple-system|blinkmacsystemfont)$/i.test(f))
        return;
      const k = f.toLowerCase(), had = kindOf.get(k);
      const rank = { embedded: 3, linked: 2, system: 1 };
      if (!had) { kindOf.set(k, kind); deck.push({ name: f, kind }); } else if (
        rank[kind] > rank[had]) { kindOf.set(k, kind); deck.find(x => x.name.toLowerCase() === k).kind = kind; }
    };
    try {
      for (const sh of A.doc.styleSheets) {
        let rules;
        try { rules = sh.cssRules; } catch (e) { continue; }
        for (const r of rules)
          if (r.type === 5 ) {
            const src = r.style.getPropertyValue('src') || '';
            add(r.style.getPropertyValue('font-family'), /data:/i.test(src) ? 'embedded' : /url\(/i.test(src)
                ? 'linked' : 'system');
          }
      }
      try { A.doc.fonts.forEach(ff => add(ff.family, 'linked')); } catch (e) { }
      const seen = new Set();
      for (const e of A.doc.querySelectorAll('body *')) {
        if (seen.size > 400) break;
        if (!e.firstChild || e.firstChild.nodeType !== 3) continue;
        const f = cs(e).fontFamily;
        if (!seen.has(f)) {
          seen.add(f);
          const one = String(f).split(',').map(x => x.trim().replace(/^["']|["']$/g, '')).find(x => x &&
              !GENERIC.includes(x.toLowerCase()));
          if (one) add(one, 'system');
        }
      }
    } catch (e) { }
    const standard = COMMON.filter(f => !kindOf.has(f.toLowerCase())).concat(GENERIC);
    return { deck, standard };
  }
  function fonts() {
    const out = [], add = f => {
      f = firstFamily(f);
      if (f && !/^(inherit|initial|serif|sans-serif|monospace|cursive|fantasy|-apple-system|blinkmacsystemfont)$/i.test(
        f) && !out.some(x => x.toLowerCase() === f.toLowerCase()))
        out.push(f);
    };
    try {
      for (const sh of A.doc.styleSheets) {
        let rules;
        try { rules = sh.cssRules; } catch (e) { continue; }
        for (const r of rules) if (r.type === 5 ) add(r.style.getPropertyValue('font-family'));
      }
      const seen = new Set();
      for (const e of A.doc.querySelectorAll('body *')) {
        if (seen.size > 400) break;
        if (!e.firstChild || e.firstChild.nodeType !== 3) continue;
        const f = cs(e).fontFamily;
        if (!seen.has(f)) { seen.add(f); add(f); }
      }
    } catch (e) { }
    for (const f of COMMON) add(f);
    return out;
  }
  const canvas = document.createElement('canvas').getContext('2d');
  function rgba(v) {
    const m = /rgba?\(([^)]+)\)/.exec(v || '');
    if (m) {
      const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    }
    canvas.fillStyle = '#000';
    canvas.fillStyle = v;
    const h = canvas.fillStyle;
    if (/^#/.test(h))
      return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 1];
    return rgba(h);
  }
  function holds(c, w) {
    switch (w.prop) {
      case 'font-size': return Math.abs(px(c.fontSize) - w.want) <= 0.6;
      case 'font-family': return firstFamily(c.fontFamily).toLowerCase() === firstFamily(w.want).toLowerCase();
      case 'color': {
        const a = rgba(c.color), b = rgba(w.want);
        return a.every((x, i) => Math.abs(x - b[i]) <= (i === 3 ? 0.02 : 1));
      }
      case 'text-align': return normAlign(c.textAlign, c.direction) === w.want;
      case 'line-height': return Math.abs(px(c.lineHeight) - w.want * px(c.fontSize)) <= 0.6;
      case 'list': return w.want === 'none' ? !(c.display === 'list-item' && c.listStyleType !== 'none')
        : c.display === 'list-item' && c.listStyleType === w.want;
    }
    return true;
  }
  function apply(what, plan, label, ask) {
    if (!A.S || A.mode !== 'edit') return refuse('Open a deck in Edit mode first.');
    if (busyNow()) return { busy: true };
    const all = targets();
    if (!all.length)
      return refuse('Select a text part first, then use the ' + (WORD[what] || what) + ' tool.');
    const els = all.filter(e => !textless(e));
    if (!els.length)
      return refuse('Not changed: ' + (isPic(all[0]) ? 'a picture has no text.' : 'this part has no text.'));
    const typing = A.editing && A.editing.el;
    if (typing) S.commitText();
    const olds = [], boxes = [], recs = [];
    for (const el of els) {
      if (isNew(el)) { boxes.push(el); continue; }
      let s;
      try { s = S.targetOf(el); } catch (e) {
        if (typing) S.startText(typing);
        return S.refusal(e, el, 'changing the ' + (WORD[what] || what) + ' of');
      }
      recs.push({ el, s, before: el.getAttribute('style') });
    }
    const plans = recs.map((r, i) => plan(r.el, i)), checks = [];
    let res;
    if (recs.length) {
      try {
        res = S.act(label, () => {
          recs.forEach((r, i) => {
            for (const [p, v] of plans[i].decls) {
              const key = (r.s.scope || '') + 'style:' + r.s.id + ':' + p;
              if (v === undefined)
                A.S._set(key, undefined, 'style');
              else
                A.S.setStyle(r.s.id, p, v, r.s.scope || '');
            }
          });
        }, { undo() { }, redo() { } });
      } catch (e) {
        recs.forEach(r => S.restoreStyle(r.el, r.before));
        if (typing) S.startText(typing);
        return S.refusal(e, recs[0].el, 'changing the ' + (WORD[what] || what) + ' of');
      }
      recs.forEach((r, i) => {
        for (const [p] of plans[i].decls) {
          const v = A.S.curStyle(r.s.id, p, r.s.scope || '');
          if (v == null || v === '') r.el.style.removeProperty(p); else r.el.style.setProperty(p, v);
        }
      });
      const afters = recs.map(r => r.el.getAttribute('style')), h = A.hist[A.hist.length - 1];
      if (res.n && h)
        Object.assign(h, { undo: () => recs.forEach(r => S.restoreStyle(r.el, r.before)),
          redo: () => recs.forEach((r, i) => S.restoreStyle(r.el, afters[i])) });
      const bad = recs.findIndex((r, i) => !holds(cs(r.el), plans[i].check));
      if (bad >= 0) {
        if (res.n) S.undo(); else recs.forEach(r => S.restoreStyle(r.el, r.before));
        if (typing && typing.isConnected) S.startText(typing);
        const el = recs[bad].el;
        return refuse('Not changed: the deck\'s own stylesheet or script sets the ' + (WORD[what] || what) +
            ' of this part, so it would not show. Ask AI.', el, ask(el));
      }
      recs.forEach((r, i) => {
        const c = plans[i].check, key = (r.s.scope || '') + 'style:' + r.s.id + ':' +
          (c.prop === 'list' ? 'display' : c.prop);
        st.edits.set(key, {
          id: r.s.id,
          scope: r.s.scope || '',
          prop: c.prop,
          want: c.want,
          key,
          what: WORD[what] || what
        });
      });
    }
    let boxNote = '';
    for (const b of boxes) {
      const f = FX();
      if (!f || !f.boxStyle) { boxNote = ' A new text box takes this after Bake.'; continue; }
      const pl = plan(b, recs.length);
      for (const [p, v] of pl.decls) {
        try { f.boxStyle(newBox(b), p, v == null ? '' : v); } catch (e) { boxNote = ' ' + e.message; }
      }
    }
    if (typing && typing.isConnected) S.startText(typing);
    S.drawSel();
    S.refresh();
    if (!recs.length && boxNote) return refuse('Not changed:' + boxNote);
    return { ok: true, n: recs.length + boxes.length, note: boxNote };
  }
  const em = (el, want) => {
    const p = el.parentElement ? px(cs(el.parentElement).fontSize) : 16;
    return (Math.round(want / (p || 16) * 10000) / 10000) + 'em';
  };
  function size(v) {
    const want = Math.round(+v * 10) / 10;
    if (!(want >= 4 && want <= 1000)) return refuse('Type a size between 4 and 1000 px.');
    const r = apply('font-size',
      el => ({ decls: [['font-size', em(el, want)]], check: { prop: 'font-size', want } }), 'text size',
      el => 'Please make this text ' + want + ' px on slide ' + (A.cur + 1) + '.');
    if (r.ok)
      say('Text size ' + want + ' px' + (r.n > 1 ? ' on ' + r.n + ' parts' : '') + '. Ctrl+Z undoes it.' +
          (r.note || ''));
    return r;
  }
  function sizeStep(dir) {
    const t = targets().filter(e => !textless(e));
    if (!t.length) return refuse('Select a text part first, then press A+ or A-.');
    const cur = px(cs(t[0]).fontSize);
    const next = dir > 0 ? (STEPS.find(s => s > cur + 0.5) || Math.round(cur * 1.1))
      : ([...STEPS].reverse().find(s => s < cur - 0.5) || Math.max(4, Math.round(cur * 0.9)));
    return size(next);
  }
  function family(name) {
    name = String(name || '').trim();
    if (!name || /[;{}<>"]/.test(name)) return refuse('Pick a font from the list.');
    const fb = fallbackOf(name), val = (/^[\w-]+$/.test(name) ? name : "'" + name.replace(/'/g, '') + "'") +
      (fb ? ', ' + fb : '');
    const r = apply('font-family',
      () => ({ decls: [['font-family', val]], check: { prop: 'font-family', want: name } }), 'font',
      el => 'Please set the font of this text to ' + name + ' on slide ' + (A.cur + 1) + '.');
    if (r.ok)
      say('Font ' + name + (r.n > 1 ? ' on ' + r.n + ' parts' : '') + '. Ctrl+Z undoes it.' + (r.note || ''));
    return r;
  }
  function color(v) {
    v = String(v || '').trim();
    if (!v || /[;{}<>"]/.test(v)) return refuse('Pick a colour.');
    const r = apply('color', () => ({ decls: [['color', v]], check: { prop: 'color', want: v } }), 'text colour',
      el => 'Please make this text ' + v + ' on slide ' + (A.cur + 1) + '.');
    if (r.ok)
      say('Text colour changed' + (r.n > 1 ? ' on ' + r.n + ' parts' : '') + '. Ctrl+Z undoes it.' + (r.note || ''));
    return r;
  }
  function align(v) {
    if (!/^(left|center|right|justify)$/.test(v)) return refuse('Pick left, centre, right or justify.');
    const r = apply('text-align', () => ({ decls: [['text-align', v]], check: { prop: 'text-align', want: v } }),
      'align ' + v, el => 'Please align this text ' + v + ' on slide ' + (A.cur + 1) + '.');
    if (r.ok)
      say('Aligned ' + (v === 'center' ? 'centre' : v) + (r.n > 1 ? ' (' + r.n + ' parts)' : '') +
          '. Ctrl+Z undoes it.' + (r.note || ''));
    return r;
  }
  function lineHeight(v) {
    const n = +v;
    if (!(n >= 0.5 && n <= 5)) return refuse('Pick a line spacing between 0.5 and 5.');
    const r = apply('line-height',
      () => ({ decls: [['line-height', String(n)]], check: { prop: 'line-height', want: n } }), 'line spacing',
      el => 'Please set the line spacing of this text to ' + n + ' on slide ' + (A.cur + 1) + '.');
    if (r.ok)
      say('Line spacing ' + n + (r.n > 1 ? ' on ' + r.n + ' parts' : '') + '. Ctrl+Z undoes it.' + (r.note || ''));
    return r;
  }
  const LIST_PROPS = ['display', 'list-style-type', 'list-style-position', 'counter-set'];
  function list(kind) {
    if (!/^(disc|decimal)$/.test(kind)) return refuse('Pick bullets or numbers.');
    const t = targets().filter(e => !textless(e));
    if (!t.length) return refuse('Select one or more text parts first, then press the list button.');
    const order = t.slice().sort((a, b) => {
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      return Math.abs(ra.top - rb.top) > 8 ? ra.top - rb.top : ra.left - rb.left;
    });
    const on = t.every(e => {
      const c = cs(e);
      return c.display === 'list-item' && c.listStyleType === kind;
    });
    const ours = el => {
      try {
        const s = S.targetOf(el);
        return A.S.state.has((s.scope || '') + 'style:' + s.id + ':display');
      } catch (e) { return false; }
    };
    const word = kind === 'disc' ? 'bullets' : 'numbers';
    const r = apply('list', el => {
      if (on)
        return ours(el) ? { decls: LIST_PROPS.map(p => [p, undefined]), check: { prop: 'list', want: 'none' } }
        : { decls: [['list-style-type', 'none']], check: { prop: 'list', want: 'none' } };
      const d = [['display', 'list-item'], ['list-style-type', kind], ['list-style-position', 'inside']];
      if (kind === 'decimal')
        d.push(['counter-set', 'list-item ' + (order.indexOf(el) + 1)]);
      else if (ours(el)) d.push(['counter-set', undefined]);
      return { decls: d, check: { prop: 'list', want: kind } };
    }, on ? word + ' off' : word, el => 'Please make these lines a ' +
        (kind === 'disc' ? 'bulleted' : 'numbered') + ' list on slide ' + (A.cur + 1) + '.');
    if (r.ok)
      say((on ? (kind === 'disc' ? 'Bullets' : 'Numbers') + ' off' : (kind === 'disc' ? 'Bullets' : 'Numbers') +
          ' on' + (r.n > 1 ? ' for ' + r.n + ' parts' : '')) + '. Ctrl+Z undoes it.' + (r.note || ''));
    return r;
  }
  const sizeKey = dir => {
    const f = FX(), lo = S.lo();
    return (lo.cur() ? lo.use(() => f.fmtSize(dir)) : f.fmtSize(dir)) || sizeStep(dir);
  };
  function which(e) {
    const mod = e.ctrlKey || e.metaKey;
    if (!mod || e.altKey) return null;
    if (!e.shiftKey && (e.key === ']' || e.code === 'BracketRight')) return () => sizeKey(1);
    if (!e.shiftKey && (e.key === '[' || e.code === 'BracketLeft')) return () => sizeKey(-1);
    if (e.shiftKey) {
      const c = e.code || '', k = (e.key || '').toLowerCase();
      if (c === 'KeyL' || k === 'l') return () => align('left');
      if (c === 'KeyE' || k === 'e') return () => align('center');
      if (c === 'KeyR' || k === 'r') return () => align('right');
      if (c === 'KeyJ' || k === 'j') return () => align('justify');
      if (c === 'Digit8' || k === '*') return () => list('disc');
      if (c === 'Digit7' || k === '&') return () => list('decimal');
    }
    return null;
  }
  function key(e) {
    if (!A.S) return false;
    const f = which(e);
    if (!f) return false;
    if (e.type === 'keydown' && !e.repeat) f();
    return true;
  }
  const editKey = key;
  async function bakeCheck() {
    const items = [];
    for (const [k, w] of st.edits) {
      const sv = A.S.state.get(k);
      if (!sv || sv.remove) { if (!(w.prop === 'list' && w.want === 'none')) continue; }
      if (w.scope) continue;
      items.push(w);
    }
    if (!items.length) return null;
    try { S.busy('Checking that the text changes show in the saved deck...'); } catch (e) { }
    let res;
    try {
      const pts = A.S.patches(), txt = P.applyPatchesToText(A.S.text, pts), sm = P.buildSourceMap(txt);
      const byStart = new Map();
      for (const n of sm.nodes) if (!n.implied) byStart.set(n.start, n);
      for (const it of items) {
        const n0 = A.S.node(it.id);
        let o = n0.start, gone = false;
        for (const p of pts) {
          if (p.end <= n0.start && true)
            o += p.text.length - (p.end - p.start);
          else if (p.start < n0.start && p.end > n0.start) gone = true;
        }
        const n1 = !gone && byStart.get(o);
        it.sid = n1 && n1.tag === n0.tag ? n1.id : null;
      }
      res = await hiddenCheck(P.stampedCopy(sm, { shim: true }), items);
    } catch (e) { res = { bad: [], error: e.message }; }
    try { S.busy(''); } catch (e) { }
    st.lastCheck = { checked: items.length, bad: res.bad.map(b => b.why), error: res.error || null };
    if (res.error)
      res.bad.push({ it: items[0], why: 'the check could not run (' + res.error +
          '), so LastPixel cannot tell whether it shows' });
    if (!res.bad.length) return null;
    const list = res.bad.slice(0, 6).map(b => '<li>' + S.escHtml(b.it.what + ': ' + b.why) + '</li>').join('');
    const c = await S.modal('A text change would not show in the saved deck',
      '<p>LastPixel opened the saved deck in a hidden frame. There:</p><ul>' + list +
        '</ul><p class="small">Nothing has been written yet. AI can make the change in a way this deck keeps. "Bake anyway" saves every edit as it is.</p>',
      [['Cancel', 'cancel'], ['Bake anyway', 'anyway'], ['Ask AI', 'claude', true]]);
    if (c === 'anyway') return null;
    if (c === 'claude') {
      const b = res.bad[0], el = A.doc && A.doc.querySelector('[data-ds="' + b.it.id + '"]:not([data-ds-s])');
      say('Not baked. Ask AI to make the text change.', 'warn');
      askClaude(el, 'Please change the ' + b.it.what + ' of this text so it shows in the saved deck: ' + b.why + '.');
      return { text: st.lastCheck, choice: c };
    }
    say('Bake cancelled: a text change would not show in the saved deck.', 'warn');
    return { text: st.lastCheck, choice: c };
  }
  function hiddenCheck(txt, items) {
    return new Promise(res => {
      const f = document.createElement('iframe');
      f.setAttribute('sandbox', P.DECK_SANDBOX);
      f.style.cssText = S.HIDDEN_FRAME_CSS;
      f.width = S.FRAME_W;
      f.height = S.FRAME_H;
      f.tabIndex = -1;
      f.setAttribute('aria-hidden', 'true');
      document.body.appendChild(f);
      let fired = false;
      const done = out => {
        clearTimeout(tm);
        f.remove();
        res(out);
      };
      const tm = setTimeout(() => done({ bad: [], error: 'the saved deck did not open within 15 s' }), 15000);
      f.onload = () => {
        if (fired) return;
        fired = true;
        try { const h = A.win.location.hash; if (h) f.contentWindow.location.hash = h; } catch (e) { }
        setTimeout(() => {
          try {
            const D = f.contentDocument, W = f.contentWindow, bad = [];
            for (const it of items) {
              const e = it.sid != null && D.querySelector('[data-ds="' + it.sid + '"]');
              if (!e) {
                bad.push({ it, why: 'the part is not in the saved deck as LastPixel placed it' });
                continue;
              }
              if (!holds(W.getComputedStyle(e), it))
                bad.push({ it, why: 'the deck\'s stylesheet or script sets it back when the deck opens' });
            }
            done({ bad });
          } catch (e) { done({ bad: [], error: e.message }); }
        }, 1200);
      };
      f.srcdoc = txt;
    });
  }
  return {
    state,
    targets,
    fontGroups,
    fallbackOf,
    fonts,
    size,
    sizeStep,
    family,
    color,
    align,
    lineHeight,
    list,
    key,
    editKey,
    bakeCheck,
    st,
    STEPS
  };
}
