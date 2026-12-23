// Slide previews.
import { DECK_SANDBOX } from './patcher.js';
const FREEZE = '*,*::before,*::after{animation-delay:-1000s!important;animation-play-state:paused!important;transition:none!important;caret-color:transparent!important;cursor:default!important}' +
  'html,body{overflow:hidden!important}[data-ds-ts],[data-ds-ts] *{pointer-events:auto!important}' +
  '::-webkit-scrollbar{display:none}[data-ds-pad]{display:none!important}' +
  '.fragment{opacity:1!important;visibility:inherit!important}';
const ON = /^(active|present|current|visible|shown|show|in|on|selected|enter|entered|is-active|is-current|is-visible|cur)$/i;
const OFF = /^(past|future|prev|previous|next|before|after|hidden|inactive|off|out|leave|exit|exited|is-hidden|is-past|is-future|stack-past|stack-future)$/i;
const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;
const RANK = { card: 0, approx: 1, capture: 2, main: 3 };
const qa = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const attrs = el => {
  let s = '';
  for (const a of el.attributes) s += ' ' + a.name + '="' + qa(a.value) + '"';
  return s;
};

function cutScripts(h) {
  for (let was; was !== h;) { was = h; h = h.replace(/<script\b[\s\S]*?<\/script(?:[\s/][^>]*)?>/gi, ''); }
  return h;
}

function styles(doc, slide) {
  let h = '';
  for (const n of doc.querySelectorAll('style,link[rel~="stylesheet"]')) {
    if (slide.contains(n) || n.hasAttribute('data-ds-tmp')) continue;
    if (n.tagName === 'STYLE') {
      let t = n.textContent;
      try {
        if (!t.trim() && n.sheet && n.sheet.cssRules.length)
          t = Array.from(n.sheet.cssRules, r => r.cssText).join('\n');
      } catch (e) { }
      h += '<style' + attrs(n) + '>' + t.replace(/<\/style/gi, '<\\/style') + '</style>';
    } else
      h += '<link' + attrs(n) + '>';
  }
  try {
    for (const s of doc.adoptedStyleSheets || [])
      h += '<style>' + Array.from(s.cssRules, r => r.cssText).join('\n') + '</style>';
  } catch (e) { }
  return h;
}

function sharedShapes(doc, slide, html) {
  const out = new Map(), seek = h => {
    for (const m of h.matchAll(/(?:href="#|url\((?:&quot;|["'])?#)([^"')&\s]+)/g)) {
      const e = out.has(m[1]) ? null : doc.getElementById(m[1]);
      if (!e || slide.contains(e) || !e.ownerSVGElement) continue;
      const own = cutScripts(e.outerHTML);
      out.set(m[1], own);
      if (out.size < 200) seek(own);
    }
  };
  seek(html);
  return out.size ? '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
    [...out.values()].join('') + '</defs></svg>' : '';
}

export function snapshot(doc, slide, fix, at) {
  const chain = [];
  for (let p = slide.parentElement; p && p !== doc.body && p !== doc.documentElement; p = p.parentElement)
    chain.unshift(p);
  let open = '', close = '';
  for (const p of chain) {
    const t = p.localName;
    open += '<' + t + attrs(p) + '>';
    close = '</' + t + '>' + close;
  }
  const c = slide.cloneNode(true);
  c.setAttribute('data-ds-ts', '');
  for (const x of c.querySelectorAll('script,noscript')) x.remove();
  for (const x of c.querySelectorAll('iframe[srcdoc]'))
    x.setAttribute('srcdoc', cutScripts(x.getAttribute('srcdoc')));
  for (const x of c.querySelectorAll('iframe[src^="data:text/html" i]')) {
    try {
      const s = x.getAttribute('src'), k = s.indexOf(','), head = s.slice(0, k), body = s.slice(k + 1),
        b64 = /;base64$/i.test(head);
      x.setAttribute('src', head + ',' +
          (b64 ? btoa(cutScripts(atob(body))) : encodeURIComponent(cutScripts(decodeURIComponent(body)))));
    } catch (e) { }
  }
  const wait = shrinkMedia(slide, c);
  if (fix) fix(c);
  const canv = [];
  const live = slide.querySelectorAll('canvas');
  for (let i = 0; i < live.length; i++) {
    try { canv.push(live[i].width && live[i].height ? live[i].toDataURL() : null); } catch (e) { canv.push(null); }
  }
  const pad = e => {
    let h = '';
    for (; e; e = e.nextElementSibling === slide ? null : e.nextElementSibling) {
      const t = /^(script|noscript|style|link|meta|iframe|object|embed|template)$/.test(e.localName) ? 'template'
        : e.localName;
      h += '<' + t + ' data-ds-pad' +
        (e.classList.length ? ' class="' +
            qa([...e.classList].filter(k => !ON.test(k) && !OFF.test(k)).join(' ')) + '"' : '') + '>' +
            (VOID.test(t) ? '' : '</' + t + '>');
    }
    return h;
  };
  const pre = slide.parentElement && slide.parentElement.firstElementChild !== slide
    ? pad(slide.parentElement.firstElementChild) : '', post = slide.nextElementSibling
    ? pad(slide.nextElementSibling) : '';
  const own = c.outerHTML, html = '<!DOCTYPE html><html' + attrs(doc.documentElement) +
    '><head><meta charset="utf-8">' + styles(doc, slide) + '<style>' + FREEZE + '</style></head><body' +
    (doc.body ? attrs(doc.body) : '') + '>' + open + pre + own + post + close + sharedShapes(doc, slide, own) +
    '</body></html>';
  let text = '';
  const tw = c.ownerDocument.createTreeWalker(c, 4);
  for (let n; (n = tw.nextNode()) && text.length < 400;)
    if (!n.parentElement.closest('style,template')) text += n.data;
  if (!at) { const r = slide.getBoundingClientRect(); at = { x: r.left, y: r.top }; }
  return { html, canv, text: text.replace(/\s+/g, ' ').trim().slice(0, 200), pos: { x: at.x, y: at.y }, wait };
}

const BIG = 100000;

function shrinkMedia(live, c) {
  const li = live.querySelectorAll('img'), ci = c.querySelectorAll('img');
  for (let k = 0; k < ci.length; k++) {
    const im = ci[k], src = im.getAttribute('src') || '', l = li[k];
    if (src.length < BIG && (im.getAttribute('srcset') || '').length < BIG) continue;
    let small = '';
    try {
      if (l && l.complete && l.naturalWidth) {
        const w = Math.min(480, l.naturalWidth), h = Math.max(1, Math.round(l.naturalHeight * w / l.naturalWidth));
        const cv = l.ownerDocument.createElement('canvas');
        cv.width = w;
        cv.height = h;
        cv.getContext('2d').drawImage(l, 0, 0, w, h);
        small = cv.toDataURL('image/webp', 0.8);
      }
    } catch (e) { small = ''; }
    im.removeAttribute('srcset');
    im.setAttribute('src', small || 'data:image/gif;base64,R0lGODlhAQABAAAAACw=');
    im.removeAttribute('loading');
  }
  for (const m of c.querySelectorAll('audio,video,source')) {
    if ((m.getAttribute('src') || '').length >= BIG) m.removeAttribute('src');
    if ((m.getAttribute('poster') || '').length >= BIG) m.removeAttribute('poster');
  }
  const wait = [];
  for (const x of c.querySelectorAll('[style]')) {
    const s = x.getAttribute('style');
    if (s.length >= BIG)
      x.setAttribute('style', s.replace(/url\((['"]?)(data:[^)'"]{2000,})\1\)/g, (m, q, u) => {
        const sm = smallOf(u);
        if (sm) return 'url(' + sm + ')';
        if (sm === '') {
          const id = SMALL_ID.get(u);
          if (!wait.includes(id)) wait.push(id);
          return 'none/*ds-wait:' + id + '*/';
        }
        return 'none';
      }));
  }
  return wait;
}

const SMALL = new Map(), SMALL_ID = new Map(), smallWaiters = new Set();

function smallOf(u) {
  if (SMALL.has(u)) return SMALL.get(u);
  SMALL.set(u, '');
  SMALL_ID.set(u, SMALL_ID.size + 1);
  const done = sm => {
    SMALL.set(u, sm);
    for (const f of smallWaiters) try { f(SMALL_ID.get(u), sm); } catch (e) { }
  };
  try {
    const im = new Image();
    im.onload = () => {
      let sm = null;
      try {
        const w = Math.min(640, im.naturalWidth),
          h = Math.max(1, Math.round(im.naturalHeight * w / im.naturalWidth)), cv = document.createElement('canvas');
        cv.width = w;
        cv.height = h;
        cv.getContext('2d').drawImage(im, 0, 0, w, h);
        sm = cv.toDataURL('image/webp', 0.8);
        if (sm.length >= BIG) sm = null;
      } catch (e) { sm = null; }
      done(sm);
    };
    im.onerror = () => done(null);
    im.src = u;
  } catch (e) { done(null); }
  return SMALL.get(u);
}

function shows(D, sl, W, H) {
  const r = sl.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  for (const [fx, fy] of [[.5, .5], [.25, .25], [.75, .25], [.25, .75], [.75, .75]]) {
    const x = r.left + r.width * fx, y = r.top + r.height * fy;
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    const e = D.elementFromPoint(x, y);
    if (e && (e === sl || sl.contains(e))) return true;
  }
  return false;
}

const classes = el => new Set(el.classList ? [...el.classList] : []);
const VISP = ['opacity', 'visibility'];

function partRules(cur, learned) {
  const isOn = k => ON.test(k) || learned.on.has(k);
  const tok = el => {
    const t = [];
    for (const a of el.attributes)
      if (/^data-/.test(a.name) && !/^data-ds/.test(a.name)) t.push('@' + a.name);
    for (const k of el.classList) if (!isOn(k) && !OFF.test(k)) t.push('.' + k);
    return t;
  };
  const seen = new Map();
  for (const el of cur.querySelectorAll('*')) {
    if (el.namespaceURI !== 'http://www.w3.org/1999/xhtml' && !el.classList.length) continue;
    const on = new Set([...el.classList].filter(isOn)), st = {};
    for (const p of VISP) { const v = el.style && el.style.getPropertyValue(p); if (v) st[p] = v; }
    for (const t of tok(el)) {
      const r = seen.get(t);
      if (!r) { seen.set(t, { on: new Set(on), st: Object.assign({}, st) }); continue; }
      for (const k of [...r.on]) if (!on.has(k)) r.on.delete(k);
      for (const p of Object.keys(r.st)) if (r.st[p] !== st[p]) delete r.st[p];
    }
  }
  const rules = new Map();
  for (const [t, r] of seen) if (r.on.size || Object.keys(r.st).length) rules.set(t, r);
  return rules;
}

function showLike(cur, learned) {
  const cc = classes(cur), rules = partRules(cur, learned);
  return c => {
    for (const k of [...c.classList])
      if (!cc.has(k) && (OFF.test(k) || learned.off.has(k))) c.classList.remove(k);
    for (const k of cc)
      if ((ON.test(k) || learned.on.has(k)) && !c.classList.contains(k)) c.classList.add(k);
    c.removeAttribute('hidden');
    c.removeAttribute('aria-hidden');
    c.removeAttribute('inert');
    for (const p of ['display', 'visibility', 'opacity', 'transform']) {
      const v = cur.style.getPropertyValue(p);
      if (v) c.style.setProperty(p, v, cur.style.getPropertyPriority(p)); else c.style.removeProperty(p);
    }
    if (c.getAttribute('style') === '') c.removeAttribute('style');
    if (!rules.size) return;
    for (const el of c.querySelectorAll('*')) {
      const ts = [];
      for (const a of el.attributes) if (/^data-/.test(a.name)) ts.push('@' + a.name);
      for (const k of el.classList) ts.push('.' + k);
      for (const t of ts) {
        const r = rules.get(t);
        if (!r) continue;
        for (const k of r.on) el.classList.add(k);
        for (const p of Object.keys(r.st)) if (el.style) el.style.setProperty(p, r.st[p]);
      }
    }
  };
}

export const WARP = 8;

export function warpText(text) {
  const js = '<script data-ds-tmp>' +
    '(function(){var w=window,P=w.performance,pn=P.now.bind(P),dn=Date.now.bind(Date),st=w.setTimeout.bind(w),si=w.setInterval.bind(w),raf=w.requestAnimationFrame.bind(w),F=1,r0=pn(),v0=r0,d0=dn()-r0;' +
    'function vn(){return v0+(pn()-r0)*F}w.__dsWarp=function(f){v0=vn();r0=pn();F=f>0?f:1;return F};' +
    'P.now=function(){return vn()};Date.now=function(){return Math.round(d0+vn())};' +
    'w.setTimeout=function(f,ms){var a=[].slice.call(arguments,2);return st.apply(w,[f,(+ms||0)/F].concat(a))};' +
    'w.setInterval=function(f,ms){var a=[].slice.call(arguments,2);return si.apply(w,[f,(+ms||0)/F].concat(a))};' +
    'w.requestAnimationFrame=function(cb){return raf(function(){cb(vn())})};' +
    'var vt=document.startViewTransition;if(vt)document.startViewTransition=function(){var t=vt.apply(document,arguments);try{t.skipTransition()}' +
    'catch(e){}return t}})()</script>' +
    '<style data-ds-tmp>*{scroll-behavior:auto!important}</style>';
  const m = /^\uFEFF?\s*<!doctype[^>]*>/i.exec(text);
  return m ? text.slice(0, m[0].length) + js + text.slice(m[0].length) : js + text;
}

const cap = (p, ms, what) => new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('no answer while ' + what + ' after ' + Math.round(ms / 1000) + ' s')), ms);
  Promise.resolve(p).then(v => { clearTimeout(t); res(v); }, e => { clearTimeout(t); rej(e); });
});

export class Thumbs {
  constructor(ui) {
    smallWaiters.add((id, sm) => {
      for (const it of this.items)
        for (const sn of [it.snap, it.shown]) {
          if (!sn || !sn.wait || !sn.wait.includes(id)) continue;
          sn.html = sn.html.split('none/*ds-wait:' + id + '*/').join(sm ? 'url(' + sm + ')' : 'none');
          sn.wait = sn.wait.filter(x => x !== id);
          if (sn === it.snap && it.visible) { it.painted = null; this.paint(it); }
        }
    });
    this.ui = ui;
    this.items = [];
    this.gen = 0;
    this.learned = { on: new Set(), off: new Set() };
    this.stats = {};
    this.timers = new Map();
    this.io = new IntersectionObserver(es => {
      for (const e of es) {
        const it = e.target.__it;
        if (!it) continue;
        it.visible = e.isIntersecting;
        if (it.visible) this.paint(it);
      }
      this.kick && this.kick();
    }, { root: ui.root, rootMargin: '300px 0px' });
  }
  reset(n, keep) {
    this.gen++;
    this.stopCapture();
    const old = keep && this.items.length === n ? this.items.map(it => it.snap) : null;
    for (const it of this.items) this.io.unobserve(it.li);
    this.items = [];
    this.ui.list.innerHTML = '';
    this.learned = { on: new Set(), off: new Set() };
    this.stats = {
      n,
      t0: performance.now(),
      firstPaintMs: null,
      allTrueMs: null,
      renders: 0,
      renderMs: 0,
      snapMs: 0,
      capture: null
    };
    for (let i = 0; i < n; i++) {
      const it = this.make(i, old ? old[i] : null);
      this.items.push(it);
      this.ui.list.appendChild(it.li);
      this.io.observe(it.li);
    }
  }
  make(i, snap) {
    const li = document.createElement('li');
    li.dataset.i = i;
    li.tabIndex = i ? -1 : 0;
    li.setAttribute('role', 'option');
    li.innerHTML = '<span class="n">' + (i + 1) +
      '</span><span class="thumb"><span class="card"><b></b></span><button class="tmore" tabindex="-1" aria-haspopup="menu" aria-label="Slide ' +
      (i + 1) + ' actions" title="Delete, duplicate or move this slide"><svg viewBox="0 0 16 16">' +
      '<circle cx="3" cy="8" r="1.4"/><circle cx="8" cy="8" r="1.4"/><circle cx="13" cy="8" r="1.4"/></svg></button>' +
      '</span>';
    const it = { i, li, snap: snap || null, frame: null, painted: null, visible: false, why: '' };
    li.__it = it;
    li.addEventListener('click', e => this.ui.onGo(+li.dataset.i, e));
    li.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.ui.onGo(+li.dataset.i); }
    });
    this.label(it);
    return it;
  }
  rebuild(n, prev) {
    this.gen++;
    this.stopCapture();
    const keep = new Set(prev.filter(Boolean)), list = this.ui.list;
    for (const it of this.items) { this.io.unobserve(it.li); if (!keep.has(it)) it.li.remove(); }
    this.items = [];
    this.learned = { on: new Set(), off: new Set() };
    this.stats = {
      n,
      t0: performance.now(),
      firstPaintMs: null,
      allTrueMs: null,
      renders: 0,
      renderMs: 0,
      snapMs: 0,
      capture: null
    };
    for (let i = 0; i < n; i++) {
      const it = prev[i] || this.make(i, null), li = it.li;
      it.i = i;
      it.tried = false;
      li.classList.remove('pick', 'drag');
      li.dataset.i = i;
      li.tabIndex = i ? -1 : 0;
      li.querySelector('.n').textContent = i + 1;
      const mb = li.querySelector('.tmore');
      if (mb) mb.setAttribute('aria-label', 'Slide ' + (i + 1) + ' actions');
      li.__it = it;
      this.items.push(it);
      const ref = list.children[i] || null;
      if (ref !== li) { try { list.moveBefore(li, ref); } catch (e) { list.insertBefore(li, ref); } }
      this.label(it);
      this.io.observe(li);
    }
    while (list.children.length > n) list.lastElementChild.remove();
  }
  label(it) {
    const t = this.ui.label(it.i) || 'Slide ' + (it.i + 1);
    it.li.querySelector('.card b').textContent = t;
    const src = it.snap ? it.snap.src : 'card';
    const how = {
      main: 'Preview from LastPixel',
      capture: 'Preview',
      approx: 'Quick preview (a full preview is being built)',
      card: 'No preview'
    }[src];
    it.li.title = 'Slide ' + (it.i + 1) + ': ' + t + '\n' + how + (it.why ? ': ' + it.why : '') + '.';
    it.li.setAttribute('aria-label', 'Slide ' + (it.i + 1) + ': ' + t);
    it.li.dataset.src = src;
  }
  put(i, snap, src, why, force) {
    const it = this.items[i];
    if (!it) return false;
    if (!force && it.snap && RANK[it.snap.src] > RANK[src]) return false;
    it.snap = snap ? Object.assign(snap, { src, at: performance.now() }) : { src: 'card', at: performance.now() };
    it.why = why || '';
    this.label(it);
    if (it.visible) this.paint(it);
    return true;
  }
  paint(it) {
    const s = it.snap;
    if (!s || it.painted === s) return;
    it.painted = s;
    const box = it.li.querySelector('.thumb');
    if (!s.html) {
      it.pending = null;
      for (const o of box.querySelectorAll('iframe.tf')) o.remove();
      it.frame = null;
      box.classList.remove('ready');
      return;
    }
    const t0 = performance.now(), W = this.ui.W, H = this.ui.H;
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-same-origin');
    f.setAttribute('aria-hidden', 'true');
    f.tabIndex = -1;
    f.width = W;
    f.height = H;
    f.className = 'tf';
    f.style.width = W + 'px';
    f.style.height = H + 'px';
    f.style.transform = 'scale(' + ((box.clientWidth || 176) / W) + ')';
    it.pending = f;
    f.onload = () => {
      if (it.pending !== f) {
        if (it.frame === f) {
          it.frame = null;
          it.painted = null;
          if (it.visible) this.paint(it);
          return;
        }
        f.remove();
        return;
      }
      let drawn = true;
      try {
        const D = f.contentDocument, sl = D.querySelector('[data-ds-ts]');
        if (sl && s.pos) {
          const r = sl.getBoundingClientRect(), dx = s.pos.x - r.left, dy = s.pos.y - r.top;
          if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
            const v0 = sl.style.getPropertyValue('translate'), p0 = sl.style.getPropertyPriority('translate'),
              m = /^(-?[\d.e+-]+)px(?: (-?[\d.e+-]+)px)?(?: (-?[\d.e+-]+)px)?$/.exec(
                D.defaultView.getComputedStyle(sl).translate.replace(/^none$/, '0px'));
            s.shift = [Math.round(dx), Math.round(dy)];
            if (m)
              sl.style.setProperty('translate', (+m[1] + dx) + 'px ' + ((+m[2] || 0) + dy) + 'px' +
                  (m[3] ? ' ' + m[3] + 'px' : ''), 'important');
            if (!m || !shows(D, sl, W, H)) {
              if (v0) sl.style.setProperty('translate', v0, p0); else sl.style.removeProperty('translate');
              D.body.style.setProperty('translate', Math.round(dx) + 'px ' + Math.round(dy) + 'px', 'important');
              s.shiftBy = 'page';
            } else
              s.shiftBy = 'slide';
          }
          drawn = shows(D, sl, W, H);
        }
      } catch (e) { }
      s.drawn = drawn;
      if (!drawn && it.shown && it.shown !== s) {
        f.remove();
        it.pending = null;
        it.snap = it.painted = it.shown;
        it.kept = (it.kept || 0) + 1;
        this.label(it);
        return;
      }
      if (drawn) it.shown = s;
      try {
        const cs = f.contentDocument.querySelectorAll('canvas');
        s.canv.forEach((u, k) => {
          if (!u || !cs[k]) return;
          const im = new Image();
          im.onload = () => { try { cs[k].getContext('2d').drawImage(im, 0, 0); } catch (e) { } };
          im.src = u;
        });
      } catch (e) { }
      f.classList.add('on');
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (it.pending !== f) { f.remove(); return; }
        it.pending = null;
        it.frame = f;
        box.classList.add('ready');
        for (const o of box.querySelectorAll('iframe.tf')) if (o !== f) o.remove();
        this.stats.renders++;
        this.stats.renderMs += performance.now() - t0;
        if (this.stats.firstPaintMs == null)
          this.stats.firstPaintMs = Math.round(performance.now() - this.stats.t0);
      }));
    };
    f.srcdoc = s.html;
    const under = box.querySelector('iframe.tf.on');
    if (under) box.insertBefore(f, under); else box.appendChild(f);
  }
  mark(cur, want) {
    const inRail = document.activeElement && document.activeElement.parentNode === this.ui.list;
    for (const it of this.items) {
      const on = it.i === cur;
      it.li.classList.toggle('cur', on);
      it.li.classList.toggle('want', it.i === want);
      it.li.setAttribute('aria-selected', on ? 'true' : 'false');
      it.li.tabIndex = on ? 0 : -1;
    }
    const c = this.items[want != null ? want : cur];
    if (c) {
      c.li.scrollIntoView({ block: 'nearest' });
      if (inRail) c.li.focus({ preventScroll: true });
    }
  }
  fromMain(doc, finder, i, cur, exact, why, force) {
    const t0 = performance.now();
    let el = null;
    try { el = finder.slideEl(i); } catch (e) { }
    if (exact) { el = el || (finder._res() && finder._res().slides[i]); }
    if (!el || !el.isConnected) return false;
    let snap;
    if (exact)
      snap = snapshot(doc, el);
    else {
      let ce = null;
      try { ce = finder.slideEl(cur); } catch (e) { }
      if (!ce || ce === el) return false;
      const r = ce.getBoundingClientRect();
      snap = snapshot(doc, el, showLike(ce, this.learned), { x: r.left, y: r.top });
    }
    this.stats.snapMs += performance.now() - t0;
    return this.put(i, snap, exact ? 'main' : 'approx', why, exact || force);
  }
  learn(before, after) {
    for (const k of after) if (!before.has(k)) this.learned.on.add(k);
    for (const k of before) if (!after.has(k)) this.learned.off.add(k);
  }
  later(i, fn, ms) {
    clearTimeout(this.timers.get(i));
    this.timers.set(i, setTimeout(() => { this.timers.delete(i); fn(); }, ms));
  }
  needTrue() {
    return this.items.filter(it => !it.tried && (!it.snap || RANK[it.snap.src] < RANK.capture));
  }
  async capture(o) {
    const gen = this.gen, st = this.stats;
    st.capture = { started: Math.round(performance.now() - st.t0) };
    if (o.skipWhy) {
      st.capture.skipped = o.skipWhy;
      this.finish(o.skipWhy);
      return;
    }
    if (!this.needTrue().length && !o.learn) {
      st.capture.skipped = 'all previews already exact';
      this.finish();
      return;
    }
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', DECK_SANDBOX);
    this.cf = f;
    f.style.cssText = 'position:fixed;left:0;top:0;width:' + this.ui.W + 'px;height:' + this.ui.H + 'px;' +
      (o.learn ? '' : 'transform:scale(.001);') +
      'transform-origin:0 0;opacity:0;pointer-events:none;border:0;z-index:-1';
    f.width = this.ui.W;
    f.height = this.ui.H;
    f.tabIndex = -1;
    f.setAttribute('aria-hidden', 'true');
    f.title = 'preview builder';
    const t0 = performance.now();
    try {
      await cap(new Promise((res, rej) => {
        f.onload = res;
        f.onerror = rej;
        f.srcdoc = o.warp === 0 || globalThis.__dsWarpF === 1 ? o.text : warpText(o.text);
        document.body.appendChild(f);
      }), 20000, 'loading');
      st.capture.onloadMs = Math.round(performance.now() - t0);
      if (gen !== this.gen) return;
      const W = f.contentWindow, D = f.contentDocument;
      const mute = () => {
        for (const m of D.querySelectorAll('audio,video')) { try { m.muted = true; m.pause(); } catch (e) { } }
      };
      mute();
      const fastCss = () => {
        if (!o.fast) return;
        const q = D.createElement('style');
        q.setAttribute('data-ds-tmp', '');
        q.textContent = '*,*::before,*::after{animation-duration:1ms!important;animation-delay:0s!important;transition-duration:1ms!important;transition-delay:0s!important}';
        (D.head || D.documentElement).appendChild(q);
      };
      fastCss();
      const warp = () => {
        try {
          if (o.warp !== 0 && W.__dsWarp)
            st.capture.warp = W.__dsWarp(o.warp || globalThis.__dsWarpF || WARP);
        } catch (e) { st.capture.warpError = String(e && e.message || e); }
      };
      warp();
      const s = D.createElement('script');
      s.textContent = o.finderSrc;
      (D.head || D.documentElement).appendChild(s);
      s.remove();
      let r;
      try {
        r = await cap(o.adapter ? W.DSFind.useAdapter(o.adapter)
            : W.DSFind.detect(o.learn ? { progress: o.learn.progress } : undefined), o.learn ? 60000 : 20000,
          'finding the slides');
      }
        catch (e) { if (o.learn) o.learn.done(null); throw e; }
      if (o.learn) { if (gen === this.gen) o.learn.done(r); f.style.transform = 'scale(.001)'; }
      st.capture.loadMs = Math.round(performance.now() - t0);
      if (gen !== this.gen) return;
      if (r.count !== this.items.length)
        throw new Error('the hidden copy found ' + r.count + ' slides, not ' + this.items.length);
      let done = 0;
      for (; ;) {
        if (gen !== this.gen) return;
        const todo = this.needTrue();
        if (!todo.length) break;
        const it = todo.find(x => x.visible) || todo[0];
        const t1 = performance.now();
        try { await cap(W.DSFind.goTo(it.i), 6000, 'going to the slide'); } catch (e) {
          it.why =
            'the hidden copy could not go to this slide (' + e.message + ')';
        }
        for (let k = 0; k < 3; k++)
          try {
            if (W.DSFind.current() === it.i || gen !== this.gen) break;
            await new Promise(r2 => setTimeout(r2, 400 / (st.capture.warp || 1)));
            await cap(W.DSFind.goTo(it.i), 6000, 'going to the slide');
          } catch (e) { }
        try {
          await cap(W.DSFind.settle({ quietMs: 500, maxMs: 2500 * Math.min(4, st.capture.warp || 1) }), 4000,
            'settling');
        } catch (e) { }
        mute();
        if (gen !== this.gen) return;
        const el = W.DSFind.slideEl(it.i);
        if (el && el.isConnected) { const sn = snapshot(D, el); if (!this.put(it.i, sn, 'capture')) { } }
        else
          this.put(it.i, null, 'card', 'this slide is not in the page even when shown', true);
        it.tried = true;
        done++;
        st.capture.perSlideMs = (st.capture.perSlideMs || []).concat(Math.round(performance.now() - t1));
        await new Promise(r2 => setTimeout(r2, 0));
      }
      st.capture.slides = done;
      st.capture.totalMs = Math.round(performance.now() - t0);
      this.finish();
    } catch (e) {
      if (o.learn && !o.learnDone) { try { o.learn.done(null); } catch (e2) { } }
      st.capture.error = String(e && e.message || e);
      this.finish('the hidden copy of the deck failed (' + st.capture.error + ')');
    } finally { if (this.cf === f) { f.remove(); this.cf = null; } }
  }
  finish(why) {
    for (const it of this.items) {
      if (!it.snap || it.snap.src === 'card') {
        if (!it.why) it.why = why || 'this slide could not be shown on its own';
        this.label(it);
      }
      else if (it.snap.src === 'approx') {
        it.why = why ? 'quick preview only: ' + why : 'quick preview only';
        this.label(it);
      }
    }
    this.stats.allTrueMs = Math.round(performance.now() - this.stats.t0);
    this.done = true;
    if (this.ui.onDone) this.ui.onDone(this.stats);
  }
  halt() {
    this.gen++;
    this.stopCapture();
    for (const x of this.timers.values()) clearTimeout(x);
    this.timers.clear();
  }
  stopCapture() { if (this.cf) { this.cf.remove(); this.cf = null; } this.done = false; }
  heal() {
    let n = 0;
    for (const it of this.items) {
      const s = it.snap;
      if (!s || !s.html || it.pending) continue;
      const box = it.li.querySelector('.thumb'), f = it.frame;
      let ok = !!(box && f && f.isConnected && box.contains(f) && box.classList.contains('ready'));
      if (ok)
        try {
          const D = f.contentDocument;
          ok = !!(D && D.body && D.body.childElementCount);
        } catch (e) { }
      if (!ok) {
        it.painted = null;
        n++;
        if (it.visible) this.paint(it);
      }
    }
    this.stats.healed = (this.stats.healed || 0) + n;
    return n;
  }
  state() {
    return this.items.map(it => (
      {
        i: it.i,
        src: it.snap ? it.snap.src : 'none',
        painted: !!(it.frame && it.painted === it.snap),
        why: it.why,
        title: it.li.title
      }));
  }
}
