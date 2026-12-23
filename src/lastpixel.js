// The editor.
import * as P from './patcher.js';
import { Mover } from './mover.js';
import DSFIND_SRC from './ds-find.min.js';
import { Thumbs } from './thumbs.js';
import { findSlideLinks, scriptsIn } from './links.js';
import { colourPanel } from './colour-ui.js';
import { features } from './features.js';
import { extras } from './extras.js';
import { groups } from './groups.js';
import { loose } from './loose.js';
import { textkit } from './textkit.js';
import { RequestList, mergeOnto, whatChanged, changeWords } from './review.js';
import { datakit } from './datakit.js';
import { present } from './present.js';

const VERSION = __VERSION__;
let FX = null;
let LO = null;
let GR = null;
let TK = null;
let X2 = null;
let DK = null;
let RL = null;
let PZ = null;
let CP = null;
const FRAME_W = 1600, FRAME_H = 900;
const $ = id => document.getElementById(id);
const A = {
  file: null,
  S: null,
  name: '',
  handle: null,
  dirHandle: null,
  stamp: null,
  sessionOriginal: null,
  backupDone: false,
  frame: null,
  doc: null,
  win: null,
  scale: 1,
  det: null,
  slides: [],
  cur: 0,
  detecting: false,
  ready: false,
  sel: null,
  editing: null,
  mode: 'edit',
  hist: [],
  redo: [],
  jobs: [],
  drag: null,
  lastReport: null,
  watchT: null,
  bakes: 0,
  log: [],
};
const DS_TEST = !!(window.__DS_TEST || /[?&]dstest(=1)?(&|$)/.test(location.search));
const HID = new Set(['handle', 'dirHandle']);
const Apub = DS_TEST ? A : new Proxy(A, {
  get: (t, k) => HID.has(k) ? undefined : t[k],
  has: (t, k) => !HID.has(k) && k in t,
  getOwnPropertyDescriptor: (t, k) => HID.has(k) ? undefined : Reflect.getOwnPropertyDescriptor(t, k),
  ownKeys: t => Reflect.ownKeys(t).filter(k => !HID.has(k))
});
const DSAPI = { A: Apub, P, Mover, version: VERSION, test: DS_TEST };
if (DS_TEST || navigator.webdriver) window.LastPixel = DSAPI;
const T = new Thumbs({
  list: $('slides'),
  root: $('rail'),
  W: FRAME_W,
  H: FRAME_H,
  onGo: (i, e) => railClick(i, e),
  label: i => A.slides[i] && A.slides[i].label,
  onDone: st => { A.thumbStats = st; railNote(); }
});
DSAPI.thumbs = T;

function railNote() {
  const n = $('railNote');
  if (!n) return;
  const s = T.items.map(it => it.snap ? it.snap.src : 'card');
  const exact = s.filter(x => x === 'main' || x === 'capture').length;
  n.textContent = !T.items.length ? '' : T.done
    ? (exact === s.length ? '' : exact + ' of ' + s.length + ' previews exact; hover a slide to see why')
    : 'Building previews...';
}

const typingDirty = () => !!(A.editing && A.editing.el.innerHTML !== A.editing.html);
const unsavedCount = () => A.hist.length + (typingDirty() ? 1 : 0) + (A.restored && !A.hist.length ? 1 : 0);

function status(msg, kind = '', actions = []) {
  const s = $('status');
  s.className = kind;
  s.textContent = '';
  s.title = '';
  $('sbar').dataset.kind = kind;
  $('sbar').classList.remove('full');
  {
    const t = document.createElement('span');
    t.className = 'stext';
    t.textContent = msg;
    s.appendChild(t);
  }
  A.refused = kind === 'warn' && actions.length ? A.sel || 0 : null;
  A.log.push({ t: Date.now(), kind, msg });
  A.statusAt = performance.now();
  if (kind === 'warn' && actions.length && A.fx) A.fx.lastRefusal = msg;
  try {
    if (A.S && !A.handle && A.name && window.showOpenFilePicker && preloadLive() &&
        !actions.some(a => /^Connect /.test(a[0])))
      actions = actions.concat([['Connect ' + A.name + '...', () => connectPreload()]]);
  } catch (e) { }
  for (const [label, fn] of actions) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = fn;
    s.appendChild(b);
  }
}

function flashOnce() {
  if (A.flashed) return;
  A.flashed = 1;
  const b = $('sbar');
  b.classList.remove('flash');
  void b.offsetWidth;
  b.classList.add('flash');
  setTimeout(() => b.classList.remove('flash'), 1800);
}

function hush(where, e) {
  const m = where + ': ' + String(e && e.message || e);
  (A.hushed || (A.hushed = [])).push(m);
  if (A.hushed.length > 50) A.hushed.shift();
  try { console.debug('LastPixel: ' + m); } catch (x) { }
}

function busy(msg, own) {
  const b = $('busy');
  if (A.pill && !own) return;
  if (msg && A.drawQuiet) return;
  if (msg) { b.textContent = msg; b.hidden = false; } else { b.hidden = true; b.textContent = ''; }
}

function modal(title, bodyHtml, buttons, escVal, safeFocus) {
  return new Promise(res => {
    const back = document.activeElement;
    $('mTitle').textContent = title;
    $('mBody').innerHTML = bodyHtml;
    const row = $('mBtns');
    row.innerHTML = '';
    const esc = escVal !== undefined ? escVal : (buttons.find(b => /^(cancel|close)$/.test(b[1])) || buttons[0])[1];
    const close = val => {
      $('modal').hidden = true;
      document.removeEventListener('keydown', onK, true);
      if (back && back.isConnected &&
          back !== document.body) { try { back.focus({ preventScroll: true }); } catch (e) { } }
      res(val);
    };
    const onK = e => {
      if ($('modal').hidden) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close(esc);
        return;
      }
      if (e.key === 'Tab') {
        const f = [...$('modal').querySelectorAll('button,[href],pre.lic,textarea,input,summary')].filter(x =>
            !x.disabled && x.offsetParent);
        if (!f.length) return;
        const i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey &&
            (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener('keydown', onK, true);
    buttons.forEach(([label, val, primary]) => {
      const b = document.createElement('button');
      b.textContent = label;
      if (primary) b.className = 'primary';
      b.dataset.val = val;
      b.onclick = () => close(val);
      row.appendChild(b);
    });
    $('modal').hidden = false;
    const p = safeFocus ? row.firstChild : row.querySelector('.primary') || row.lastChild;
    p && p.focus();
  });
}

const plural = (n, one, many) => n + ' ' + (n === 1 ? one : (many || one + 's'));
const escHtml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g,
  '&quot;');

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

const sameBytes = (a, b) => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
};
const baseName = n => n.replace(/\.(html?|xhtml)$/i, '');

async function pickAndOpen() {
  if (window.showOpenFilePicker) {
    let h;
    try {
      [h] = await window.showOpenFilePicker(
        { types: [{ description: 'HTML deck', accept: { 'text/html': ['.html', '.htm'] } }] });
    } catch (e) {
      if (e.name !== 'AbortError')
        status('The file picker did not open (' + e.message + '). Use the file field instead.', 'warn');
      return;
    }
    return openHandle(h);
  }
  $('inFile').click();
}

async function openHandle(h) {
  if (!(await confirmDiscard())) return;
  const f = await h.getFile();
  return openBytes(new Uint8Array(await f.arrayBuffer()), f.name,
    { handle: h, stamp: { lastModified: f.lastModified, size: f.size }, user: true });
}

async function openFile(f) {
  if (!(await confirmDiscard())) return;
  return openBytes(new Uint8Array(await f.arrayBuffer()), f.name,
    { handle: null, stamp: { lastModified: f.lastModified, size: f.size }, user: true });
}

async function confirmDiscard() {
  commitText();
  if (!A.hist.length) return true;
  return (await modal('Discard edits?', '<p>You have ' + plural(A.hist.length, 'edit') + ' that ' +
      (A.hist.length === 1 ? 'is' : 'are') + ' not baked into the file yet. Continue and lose ' +
      (A.hist.length === 1 ? 'it' : 'them') + '?</p>', [['Keep editing', 'no'], ['Discard', 'yes', true]],
    undefined, true)) === 'yes';
}

function notHtml(bytes, name) {
  const b = bytes, m = (...x) => x.every((v, i) => b[i] === v);
  const kind = m(0x89, 0x50, 0x4e, 0x47) ? 'a PNG picture' : m(0xff, 0xd8, 0xff) ? 'a JPEG picture'
    : m(0x47, 0x49, 0x46, 0x38) ? 'a GIF picture' : m(0x25, 0x50, 0x44, 0x46) ? 'a PDF' : m(0x50, 0x4b, 0x03, 0x04)
    ? 'a zip archive (or an Office file)' : m(0x52, 0x49, 0x46, 0x46) ? 'a RIFF file (WebP, WAV or AVI)' : null;
  if (kind) return name + ' is ' + kind + ', not an HTML deck. Open the .html file of the deck.';
  if (!/\.(x?html?|xht)$/i.test(name)) {
    const head = b.subarray(0, 4096);
    let lt = false, nul = 0;
    for (const c of head) { if (c === 0x3c) lt = true; if (c === 0) nul++; }
    if (!lt && !(head[0] === 0xff || head[0] === 0xfe))
      return name + ' does not look like an HTML file (no tags at its start). Open the .html file of the deck.';
  }
  return null;
}

async function openBytes(bytes, name, o = {}) {
  let file;
  const nh = notHtml(bytes, name);
  if (nh) { status(nh, 'err'); return { error: nh }; }
  try { file = P.decodeFile(bytes); } catch (e) { status(e.message, 'err'); return { error: e.message }; }
  if (o.user && A.preload) preloadOff();
  const t0 = performance.now();
  const S = new P.Session(file);
  const sameDeck = A.name === name && o.keepOriginal;
  if (!sameDeck || !o.afterBake) { A.forClaude = new Map(); A.loads = (A.loads || 0) + 1; }
  Object.assign(A, {
    keepThumbs: !!o.keepThumbs,
    srcUrl: o.srcUrl !== undefined ? o.srcUrl : (sameDeck ? A.srcUrl : null),
    file,
    S,
    name,
    handle: o.handle || null,
    stamp: o.stamp || null,
    hist: [],
    redo: [],
    cancelOut: null,
    restored: false,
    restoredBase: null,
    draftSig: null,
    bakedThis: !!o.afterBake,
    sel: null,
    editing: null,
    ready: false,
    det: null,
    slides: [],
    cur: 0,
    geo: new Map()
  });
  A.refTok = null;
  if (!sameDeck) {
    A.sessionOriginal = bytes;
    A.backupDone = false;
    A.dirHandle = o.dirHandle || null;
    A.pendDel = null;
  }
  $('empty').hidden = true;
  $('fname').textContent = name;
  fitBar();
  $('fname').title = name + ' (' +
    (bytes.length < 1048576 ? Math.max(1, Math.round(bytes.length / 1024)) + ' KB'
        : (bytes.length / 1048576).toFixed(1) + ' MB') + ', ' + bytes.length.toLocaleString('en-US') + ' bytes' +
        ', ' + file.encoding + (file.bom ? ' with BOM' : '') + ', ' + (file.eol === '\r\n' ? 'CRLF' : 'LF') + ')';
  busy('Loading the deck...');
  if (!A.keepThumbs) { T.reset(0); $('detect').textContent = 'Finding slides...'; }
  renderChatContext();
  refresh();
  A.gen = (A.gen || 0) + 1;
  A.railPick = new Set();
  if (!sameDeck || !o.afterBake) A.slideKeep = false;
  A.ford = null;
  A.dsq = null;
  A.baseToks = null;
  A.rgone = null;
  if (!A.trustSaid) {
    A.trustSaid = true;
    $('trust').hidden = false;
    layout();
  }
  await loadFrame(S.stamped({ shim: true }));
  const loadMs = Math.round(performance.now() - t0);
  refresh();
  status('Opening ' + name + '...' + (file.note ? ' ' + file.note : ''), file.note ? 'warn' : '');
  await detectSlides(A.adapter && A.adapterFor === name ? A.adapter : undefined, o.reuse);
  A.ready = true;
  A.fileCount = A.det ? A.det.count || 0 : 0;
  A.origToks = slideToks();
  refresh();
  startWatch();
  renderChatContext();
  if (/\.(?:lastpixel|studio)-draft(-\d+)?\.html?$/i.test(name))
    A.draftNote = 'This file is a LastPixel draft of unsaved edits. Open the deck itself, then choose its folder, to restore them.';
  else
    A.draftNote = null;
  const readyMs = Math.round(performance.now() - t0), n = A.det ? A.det.count || 0 : 0;
  const askDir = !!(A.handle && !o.afterBake && !o.noDraftCheck && !A.draftNote && window.showDirectoryPicker &&
      !(A.dirHandle && (await draftFolder())));
  const openedSay = wait => status('Opened ' + name + ': ' +
      (A.det && A.det.page ? 'one page (no slides in it)' : plural(n, 'slide')) +
      (wait ? ' found, checking how the deck changes slide...' : ', ready in ' + (readyMs / 1000).toFixed(1) +
          ' s.') + (file.note ? ' ' + file.note : '') + (A.draftNote ? ' ' + A.draftNote : '') +
          (askDir ? ' Choose its folder to find unsaved edits left by a crash.' : ''), file.note || A.draftNote
          ? 'warn' : '', askDir ? [['Choose folder...', chooseDraftFolder]] : []);
  openedSay(!!A.navPending);
  if (askDir) A.draftSaid = A.name;
  if (A.handle && A.dirHandle && !o.afterBake && !o.noDraftCheck) setTimeout(() => checkDraft(), 0);
  if (A.navPending) {
    const g = A.gen;
    await A.navWait;
    A.navMs = Math.round(performance.now() - t0);
    if (g === A.gen && /checking how the deck changes slide\.\.\./.test($('status').textContent))
      openedSay(false);
  }
  return {
    navMs: A.navMs || readyMs,
    loadMs,
    readyMs,
    slides: A.det && A.det.count,
    confidence: A.det &&
      A.det.confidence,
    reused: !!(A.det && A.det.reused)
  };
}

async function loadFrame(stamped) {
  A.stampedText = stamped;
  const host = $('host');
  host.innerHTML = '';
  A.goBusy = 0;
  const fr = document.createElement('iframe');
  fr.setAttribute('sandbox', P.DECK_SANDBOX);
  fr.title = 'Deck';
  fr.width = FRAME_W;
  fr.height = FRAME_H;
  fr.style.width = FRAME_W + 'px';
  fr.style.height = FRAME_H + 'px';
  if (A.popsFor === A.name) fr.setAttribute('data-quiet', ''); else A.popsFor = A.name;
  host.appendChild(fr);
  await new Promise(r => { fr.onload = r; fr.srcdoc = stamped; });
  A.frame = fr;
  A.doc = fr.contentDocument;
  A.win = fr.contentWindow;
  layout();
  installFrameHandlers();
}

function injectFinder() {
  const s = A.doc.createElement('script');
  s.textContent = DSFIND_SRC;
  (A.doc.head || A.doc.documentElement).appendChild(s);
  s.remove();
}

function reusableDet() {
  const d = A.det;
  if (!d || !d.count || d.mode === 'headings' || d.reused === false) return null;
  if (!A.usedAdapter && d.via !== 'heuristic') return null;
  const a = adapterForCopy(d);
  if (!a) return null;
  const ad = Object.assign({}, a);
  delete ad.count;
  delete ad.currentFn;
  return { det: d, adapter: ad, usedAdapter: A.usedAdapter };
}

async function detectSlides(adapter, reuse, prevNav) {
  A.detecting = true;
  refresh();
  busy('Finding slides...');
  try {
    if (!A.win.DSFind) injectFinder();
    if (!adapter && reuse) {
      const t0 = performance.now();
      let d = null;
      try { d = await A.win.DSFind.useAdapter(reuse.adapter, { finish: true }); } catch (e) { d = null; }
      if (d && d.count === reuse.det.count) {
        A.det = Object.assign({}, reuse.det,
          { reused: true, ms: { total: Math.round(performance.now() - t0), reused: true } });
        A.usedAdapter = reuse.usedAdapter;
        return finishDetect();
      }
    }
    let embedded = null;
    if (!adapter) {
      const tag = A.doc.querySelector('script[type="application/x-ds-adapter+json"]');
      if (tag)
        try { embedded = JSON.parse(tag.textContent); } catch (e) {
          status('The deck carries an adapter that is not valid JSON: ' + e.message, 'warn');
        }
    }
    const a = adapter || embedded;
    const big = A.file.bytes.length > (A.captureMax != null ? A.captureMax : CAPTURE_MAX_BYTES);
    if (!a && !big) {
      A.det = await A.win.DSFind.detect({ noNav: true, loadMaxMs: 2500 });
      if (A.det.nav && A.det.nav.method === 'pending') {
        if (weakPage(A.det)) { }
        else if (prevNav && A.det.count >= 2 && A.det.mode !== 'headings') {
          A.win.DSFind.adoptNav(prevNav.nav, prevNav.confidence);
          A.det = Object.assign({}, A.det, prevNav);
        }
        else if (A.det.count >= 2 && A.det.mode !== 'headings')
          navPending();
        else { $('host').classList.add('finding'); A.det = await A.win.DSFind.detect(); }
      }
    } else {
      $('host').classList.add('finding');
      const prog = k => busy('Finding slides: checking how the deck changes slide (try ' + k + ')...');
      A.det = a ? await A.win.DSFind.useAdapter(a) : await A.win.DSFind.detect({ progress: prog });
    }
    if (a) A.det.via = adapter ? 'adapter (pasted)' : 'adapter (inside the deck)';
    if (!a && (!(A.det && A.det.count) || weakPage(A.det)) && pageLike()) {
      try {
        const d = await A.win.DSFind.useAdapter({ ds: 1, slides: 'body' });
        if (d && d.count === 1)
          A.det = Object.assign({}, d,
            {
              via: 'page',
              page: true,
              mode: 'page',
              confidence: 'high',
              reasons: ['no slides in this page, so it is shown as one page']
            });
      } catch (e) { }
    }
    if (!a && A.det && A.det.nav && A.det.nav.method === 'pending' &&
        !A.navPending) { $('host').classList.add('finding'); A.det = await A.win.DSFind.detect(); }
    A.usedAdapter = a || null;
  } catch (e) {
    A.det = { count: 0, confidence: 'low', via: 'error', reasons: [String(e.message || e)] };
  }
  showSteps();
  return finishDetect();
}

function weakPage(d) {
  return !!d && d.via === 'heuristic' && !(d.score >= 0.75) && !d.page && pageLike();
}

function pageLike() {
  try {
    const d = A.doc;
    if (!d.body || !d.body.children.length) return false;
    if (d.querySelector('[class*="slide" i],[id*="slide" i],[data-slide],[data-slides],[data-marpit-svg],[data-ch],.reveal>' +
        '.slides,#impress,.impress,.bespoke-parent,deck-slide,section[data-state]'))
      return false;
    const src = (A.S && A.S.text) || '';
    for (const [, js] of scriptsIn(src)) if (/slide/i.test(js)) return false;
    return true;
  } catch (e) { return false; }
}

function wordsOf(el, max = 400) {
  let s = '';
  const walk = n => {
    for (const x of n.childNodes) {
      if (s.length > max) return;
      if (x.nodeType === 3) { s += x.data; continue; }
      if (x.nodeType !== 1 || /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT)$/i.test(x.nodeName)) continue;
      if (x.nodeName === 'BR') { s += ' '; continue; }
      let gap = /^(text|tspan)$/.test(x.nodeName) &&
        (x.nodeName === 'text' || x.hasAttribute('x') || x.hasAttribute('dy'));
      if (!gap)
        try {
          gap = !/^(inline|contents)$/.test(x.ownerDocument.defaultView.getComputedStyle(x).display);
        } catch (e) { }
      if (gap) s += ' ';
      walk(x);
      if (gap) s += ' ';
    }
  };
  walk(el);
  return s.replace(/\s+/g, ' ').trim();
}

function slideWords(el) {
  const out = [];
  let n = 0;
  try {
    const w = A.doc.createTreeWalker(el, 4);
    let x;
    while ((x = w.nextNode()) && n < 90) {
      if (/^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT)$/.test(x.parentNode.nodeName)) continue;
      const t = x.data.trim();
      if (t) { out.push(t); n += t.length + 1; }
    }
  } catch (e) { }
  return out.join(' ');
}

function finishDetect() {
  busy('');
  A.detecting = false;
  $('host').classList.remove('finding');
  if (A.dsq != null && A.dsq !== A.drawSeq) return A.det;
  const res = A.win.DSFind && A.win.DSFind._res && A.win.DSFind._res();
  const keepTok = A.pendDel && A.pendDel.size ? (A.slides[A.cur] || {}).tok : null;
  A.slides = [];
  for (let i = 0; i < (A.det.count || 0); i++) {
    const el = res && res.slides && res.slides[i];
    let label = '';
    if (el) {
      const off = A.win.getComputedStyle(el).visibility !== 'visible',
        hs = [...el.querySelectorAll('h1,h2,h3,h4,h5,h6')], shown = x => {
          for (let n = x; n && n !== el; n = n.parentNode) {
            const cs = A.win.getComputedStyle(n);
            if (cs.display === 'none' || (!off && cs.visibility === 'hidden')) return false;
          }
          return true;
        }, h = hs.find(x => shown(x) && x.textContent.trim()) || null,
        own = ['data-t', 'data-title', 'aria-label', 'title'].map(a => el.getAttribute(a)).find(v => v && v.trim());
      label = (h ? wordsOf(h) : own || (hs[0] && wordsOf(hs[0])) || slideWords(el)).replace(/\s+/g,
        ' ').trim().slice(0, 70);
    }
    A.slides.push({ label: label || 'Slide ' + (i + 1), tok: el ? slideTok(el) : null });
  }
  A.cur = 0;
  try { const c = A.win.DSFind.current(); if (c >= 0) A.cur = c; } catch (e) { }
  {
    const w = A.drawWant && A.drawWant.want;
    if (A.dsq != null && w != null) A.cur = Math.max(0, Math.min(w, A.slides.length - 1));
  }
  if (A.S && !A.ford) A.baseToks = A.slides.every(x => x.tok) ? A.slides.map(x => x.tok) : null;
  A.inFinish = true;
  try {
    renderRail();
    renderChatContext();
    if (A.pendDel && A.pendDel.size) railKeep(keepTok);
  } finally { A.inFinish = false; }
  coverSync();
  noteRefusals();
  return A.det;
}

function navPending() {
  if (A.navRelease) A.navRelease(null);
  A.navPending = true;
  A.navTry = 0;
  const gen = (A.navGen = (A.navGen || 0) + 1);
  A.navWait = new Promise(r => {
    A.navRelease = r;
    A.navDone = det => {
      if (gen !== A.navGen) return;
      A.navPending = false;
      A.navRelease = null;
      r(det);
    };
  });
}

function navLearned(r) {
  if (!A.navPending || !A.det) return;
  if (r && r.count === A.det.count && A.win && A.win.DSFind) {
    A.win.DSFind.adoptNav(r.nav, r.confidence);
    A.det = Object.assign({}, A.det,
      {
        nav: r.nav,
        confidence: r.confidence,
        reasons: r.reasons,
        ms: Object.assign({}, A.det.ms, { navInCopy: r.ms })
      });
  } else {
    A.win.DSFind.adoptNav({ method: 'none', tried: [],
      log: ['the hidden copy ' + (r ? 'found ' + r.count + ' slides' : 'failed')] }, 'low');
    A.det = Object.assign({}, A.det, { nav: { method: 'none' }, confidence: 'low' });
  }
  A.navDone(A.det);
  renderRailHead();
  refresh();
  renderChatContext();
  markRail();
  const w = A.navWant;
  A.navWant = null;
  if (w != null) goSlide(w);
  if (/shows in a moment/.test($('status').textContent))
    status('Slide ' + ((w != null ? w : A.cur) + 1) + ' is ready. Click a part to select it.');
}

function renderRail() {
  renderRailHead();
  if (!A.det) { T.reset(0); return; }
  const keep = A.keepThumbs, carry = A.thumbCarry;
  A.keepThumbs = false;
  A.thumbCarry = null;
  const prev = carry && carry.items ? A.slides.map(x => (x.tok && carry.items.get(x.tok)) || null) : null;
  if (prev && prev.some(Boolean)) {
    T.rebuild(A.slides.length, prev);
    const g = A.rgone;
    if (g)
      for (const x of A.slides)
        if (x.tok && g.has(x.tok) && prev.includes(g.get(x.tok).it)) g.delete(x.tok);
  }
  else
    T.reset(A.slides.length, keep);
  T.mark(A.cur);
  if (carry)
    A.slides.forEach((x, i) => {
      let j = carry.keep.indexOf(x.tok);
      if (j < 0 && x.tok && x.tok[0] === 'c') {
        const d = A.S.state.get('dup:' + x.tok);
        j = d ? carry.keep.indexOf('n' + d.of) : -1;
      }
      const sn = j >= 0 && carry.old[j];
      if (sn && sn.html && !(prev && prev[i])) T.put(i, sn, sn.src, '', true);
    });
  startThumbs();
}

function renderRailHead() {
  const d = A.det, box = $('detect');
  if (!d) {
    $('app').classList.remove('onePage');
    box.textContent = 'Open a deck to see its slides.';
    return;
  }
  if (A.navPending) {
    box.innerHTML = '<span class="pill' + (d.best && d.best !== 'high' ? ' ' + escHtml(d.best) : '') + '">' +
      plural(+d.count || 0, 'slide') + '</span>' + ' <span class="conf">' +
      (d.best && d.best !== 'high' ? 'not sure' : 'checking') + '</span>' + '<div class="via" id="navProg">' +
      'Getting slide previews ready...' + '</div>';
    $('adapterBox').hidden = true;
    return;
  }
  const word = { high: 'sure', medium: 'not sure', low: 'not sure' }[d.confidence] || d.confidence;
  const how = /^framework:/.test(d.via || '') ? d.via.slice(10) + ' deck' : /^adapter/.test(d.via || '')
    ? 'from the adapter' : d.via === 'marker' ? 'marked in the deck' : d.via === 'page'
    ? 'no slides in it, so it is shown whole' : d.via === 'headings' ? 'one per heading' : d.via === 'heuristic'
    ? 'found from the layout' : d.via === 'none' || !d.count ? 'no slides found' : d.via === 'error'
    ? 'slide search failed' : '';
  const tech = 'How LastPixel found them: ' + (d.via || '?') +
    (d.nav && d.nav.method ? '; navigation: ' + d.nav.method + (d.nav.detail ? ' ' + d.nav.detail : '') : '') +
    ((d.reasons || []).length ? '; ' + d.reasons.join('; ') : '');
  $('app').classList.toggle('onePage', !!d.page);
  box.innerHTML = '<span class="pill ' + escHtml(d.confidence) + '">' +
    (d.page ? 'One page' : plural(+(A.pendDel && A.pendDel.size ? A.slides.length : d.count) || 0, 'slide')) +
    '</span>' + (d.confidence !== 'high' ? ' <span class="conf">' + escHtml(word) + '</span>' : '') +
    (how ? '<div class="via" title="' + escHtml(tech) + '">' + escHtml(how) + '</div>' : '') +
    (d.confidence !== 'high' ? '<a id="fixSlides" href="#" role="button">Fix with AI or an adapter</a>' : '');
  const fx = $('fixSlides');
  if (fx)
    fx.onclick = e => {
      e.preventDefault();
      openChat();
      if (X2) X2.unfoldClaude();
      setTimeout(() => $('adapterIn').focus(), 260);
    };
  $('adapterBox').hidden = d.confidence === 'high';
  $('adapterWhy').textContent = d.confidence === 'high' ? '' : 'LastPixel is ' + word + ' about the slides (' +
    (d.count || 0) + ' found, ' + (d.reasons || []).slice(0, 2).join('; ') +
    '). AI can write a small adapter: a few lines of JSON that say where the slides are and how to go to one.';
}

const CAPTURE_MAX_BYTES = 30 * 1048576;

function showSteps() {
  try {
    const d = A.doc, r = finderRes(), slides = (r && r.slides) || [], hides = {};
    if (A.stepSheet && d.adoptedStyleSheets.includes(A.stepSheet)) return;
    A.stepSheet = null;
    for (const s of d.styleSheets) {
      let l = [];
      try { l = s.cssRules; } catch (e) { }
      for (const c of l) {
        const m = c.style && c.style.opacity === '0' && /^\.(fragment|step)$/.exec(c.selectorText);
        if (m) hides[m[1]] = c.style.transform ? ';transform:none' : '';
      }
    }
    const css = ['fragment', 'step'].filter(c => (c === 'fragment' || c in hides) && d.querySelector('.' + c) &&
        !slides.some(s => s.classList.contains(c))).map(c => '.' + c +
            '{opacity:1!important;visibility:inherit!important' + (hides[c] || '') + '}').join('');
    if (!css) return;
    const sh = new A.win.CSSStyleSheet();
    sh.replaceSync(css);
    sh.disabled = A.mode !== 'edit';
    d.adoptedStyleSheets = [...d.adoptedStyleSheets, sh];
    A.stepSheet = sh;
  } catch (e) { hush('show steps', e); }
}

function finderRes() { try { return A.win.DSFind._res(); } catch (e) { return null; } }

function startThumbs() {
  const d = A.det;
  if (!d || !d.count) { T.finish(); return; }
  if (d.mode === 'headings') {
    for (let i = 0; i < d.count; i++)
      T.put(i, null, 'card', 'this document is split at its headings, so a slide has no box of its own to preview',
        true);
    T.finish();
    return;
  }
  let fc = A.cur;
  try { const c = A.win.DSFind.current(); if (c >= 0 && c < d.count) fc = c; } catch (e) { }
  try { T.fromMain(A.doc, A.win.DSFind, fc, fc, true); } catch (e) { hush('rail preview', e); }
  for (let i = 0; i < d.count; i++)
    if (i !== fc) {
      try {
        if (!T.fromMain(A.doc, A.win.DSFind, i, fc, false))
          T.put(i, null, 'card',
            'this deck keeps only the current slide in the page; the preview appears when LastPixel has shown the slide');
      } catch (e) { T.put(i, null, 'card', 'could not copy this slide (' + e.message + ')'); }
    }
  const big = A.file.bytes.length > (A.captureMax != null ? A.captureMax : CAPTURE_MAX_BYTES);
  const learn = A.navPending ? { progress: k => { A.navTry = k; }, done: navLearned } : null;
  T.capture({
    fast: true,
    learn,
    text: A.stampedText,
    finderSrc: DSFIND_SRC,
    adapter: learn ? null : adapterForCopy(d),
    skipWhy: big ? 'the deck is ' + Math.round(A.file.bytes.length / 1048576) +
      ' MB, so LastPixel does not open a second copy of it to build previews; previews become exact when you visit a slide'
      : null
  });
}

const NAV_CALL_RE = /^([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\((\{[in]\})\)$/;

function adapterForCopy(d) {
  if (A.usedAdapter) return A.usedAdapter;
  const sel = d.selector, nav = d.nav || {}, m = nav.method, det = nav.detail || '';
  if (!sel) return null;
  const a = { ds: 1, slides: sel, count: d.count };
  const S = JSON.stringify(sel);
  if (m === 'call') { if (!NAV_CALL_RE.test(det.trim())) return null; a.goto = { js: det.trim() }; }
  else if (m === 'hash')
    a.goto = { js: '(function(i){var T=' + JSON.stringify(det) + ',s=document.querySelectorAll(' + S +
        ')[i],h=T.replace("{n}",i+1).replace("{i}",i).replace("{id}",s&&s.id);if(location.hash===h)location.hash="#";location.hash=h})({i})' };
  else if (m === 'scroll')
    a.goto = { js: 'document.querySelectorAll(' + S +
        ')[{i}].scrollIntoView({block:"start",inline:"start",behavior:"instant"})' };
  else if (m === 'api' && /^reveal/.test(det))
    a.goto = { js: '(function(){var x=Reveal.getIndices(Reveal.getSlides()[{i}]);Reveal.slide(x.h,x.v||0)})()' };
  else if (m === 'api' && /^impress/.test(det))
    a.goto = { js: 'impress().goto(document.querySelectorAll(' + S + ')[{i}],0)' };
  else if (m === 'keys') {
    const k = det.split(/[\/ ]/);
    a.goto = { keys: { first: 'Home', next: k[0] } };
  }
  else if (m === 'none')
    a.goto = { force: true };
  else
    return null;
  return a;
}

function slideIndexOf(el) {
  const r = finderRes();
  if (!r || !r.slides || !el) return A.cur;
  for (let i = 0; i < r.slides.length; i++)
    if (r.slides[i] && r.slides[i].contains && r.slides[i].contains(el))
      return r.adapter && r.count !== r.slides.length ? A.cur : i;
  return A.cur;
}

function onScreen(el) {
  if (!el || !el.isConnected) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.left < FRAME_W - 1 && r.right > 1 && r.top < FRAME_H - 1 &&
    r.bottom > 1 && (!el.checkVisibility || el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }));
}

function thumbRefresh(i, why, ms) {
  if (i == null || !A.det || !A.det.count || A.det.mode === 'headings' || !T.items[i]) return;
  if (A.pendDel && A.pendDel.size) return;
  T.later(i, () => {
    if (!A.win || !A.win.DSFind || (A.pendDel && A.pendDel.size)) return;
    let el = null;
    try { el = A.win.DSFind.slideEl(i); } catch (e) { }
    const exact = i === A.cur || onScreen(el);
    try { T.fromMain(A.doc, A.win.DSFind, i, A.cur, exact, why, true); } catch (e) { hush('rail preview', e); }
  }, ms == null ? 250 : ms);
}

async function goSlide(i, fast) {
  if (!A.det || !A.det.count || i < 0 || i >= A.det.count) return;
  if (A.navPending) {
    A.navWant = i;
    select(null);
    T.mark(A.cur, i);
    status('Slide ' + (i + 1) + ' shows in a moment: LastPixel is still getting the slides ready.');
    const w = A.navWait;
    await w;
    return;
  }
  commitText();
  select(null);
  A.cur = i;
  markRail();
  refresh();
  renderChatContext();
  const fi = frameIdx(i);
  let before = null;
  try { const el = A.win.DSFind.slideEl(fi); if (el) before = new Set(el.classList); } catch (e) { }
  const gs = A.goBusy = A.goSeq = (A.goSeq || 0) + 1;
  A.goBusyAt = performance.now();
  try { await A.win.DSFind.goTo(fi, fast ? { finish: true } : undefined); } catch (
    e) {
      status('Could not go to slide ' + (i + 1) + ': ' + e.message,
        'warn');
    } finally { if (A.goBusy === gs) A.goBusy = 0; if (A.covered) setTimeout(coverSync, 0); }
  if (A.cur === i) {
    try {
      const el = A.win.DSFind.slideEl(fi);
      if (before && el) T.learn(before, new Set(el.classList));
    } catch (e) { }
    thumbRefresh(i, '', 0);
  }
  renderChatContext();
  refresh();
}

function markRail() { T.mark(A.cur); }

function frameIdx(i) {
  const t = (A.slides[i] || {}).tok, r = finderRes();
  if (!t || !(A.pendDel && A.pendDel.size) || !r || !r.slides) return i;
  const k = r.slides.findIndex(el => el && slideTok(el) === t);
  return k < 0 ? i : k;
}

function railIdx(f) {
  const r = finderRes();
  if (!(A.pendDel && A.pendDel.size) || !r || !r.slides || !r.slides[f]) return f;
  const t = slideTok(r.slides[f]);
  return t ? A.slides.findIndex(x => x.tok === t) : f;
}

let syncT = null;
let holdN = 0;
setInterval(() => {
  try {
    if (A.mode !== 'edit' || !A.ready || !A.win || !A.win.DSFind || !A.det || !A.det.count || A.drag ||
        A.editing || A.goBusy || A.drawLoop || A.navPending || A.detecting || A.baking || A.covered)
      return;
    const nav = A.det.nav && A.det.nav.method;
    if (!nav || nav === 'none' || nav === 'scroll' || A.det.mode === 'headings') return;
    if (performance.now() - (A.userAt || 0) < 1500 || performance.now() - (A.goBusyAt || 0) < 1500)
      return;
    const c = A.win.DSFind.current(), want = frameIdx(A.cur);
    if (c < 0 || want < 0 || c === want) { holdN = 0; return; }
    if (++holdN > 3) return;
    A.holdBack = (A.holdBack || 0) + 1;
    goSlide(A.cur);
  } catch (e) { }
}, 700);

function syncNow() {
  if (!A.ready || !A.win || !A.win.DSFind || !A.det || !A.det.count) return -1;
  let c = -1;
  try { c = A.win.DSFind.current(); } catch (e) { hush('slide now', e); }
  if (c >= 0) c = railIdx(c);
  if (c < 0 || c >= A.det.count || c >= A.slides.length) return -1;
  if (c !== A.cur) {
    A.cur = c;
    markRail();
    renderChatContext();
    thumbRefresh(c, '', 300);
  }
  return c;
}

function syncCur() {
  clearTimeout(syncT);
  syncT = setTimeout(async () => {
    if (!A.ready || A.drag || !A.win || !A.win.DSFind || !A.det || !A.det.count) return;
    let c = -1;
    try { c = A.win.DSFind.current(); } catch (e) { }
    if (c >= 0) c = railIdx(c);
    if (c < 0 || c === A.cur || c >= A.det.count || c >= A.slides.length) return;
    A.cur = c;
    markRail();
    refresh();
    renderChatContext();
    if (A.refused != null && (A.inputAt || 0) > (A.statusAt || 0) && performance.now() - (A.userAt || 0) < 1500)
      status('');
    try { await A.win.DSFind.settle({ quietMs: 300, maxMs: 3000 }); } catch (e) { }
    if (A.cur === c) thumbRefresh(c, '', 0);
  }, A.mode === 'edit' ? 450 : 60);
}

function layout() {
  if (!A.frame) return;
  const st = $('stage'), W = st.clientWidth,
    H = st.clientHeight - (A.S && A.mode === 'edit' && CP ? Math.max(A.colH || 0, A.colRoom || 56)
        : (A.colH || 0)), pad = W < 640 || H < 360 ? 8 : 32;
  const fit = Math.max(0.1, Math.min((W - 2 * pad) / FRAME_W, (H - 2 * pad) / FRAME_H)), note = $('trust').hidden
    ? 0 : $('trust').offsetTop + $('trust').offsetHeight + 8;
  if (A.zoomFor !== A.name) {
    A.zoom = null;
    A.pan = null;
    A.zoomFor = A.name;
  }
  const s = A.zoom || fit;
  A.fitScale = fit;
  A.scale = s;
  A.frame.style.transform = 'scale(' + s + ')';
  const host = $('host'), fw = FRAME_W * s, fh = FRAME_H * s, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  let left = Math.round((W - fw) / 2), top = Math.round((H - fh) / 2);
  if (note > top) top = Math.max(top, Math.min(note, Math.round(H - fh - 4)));
  if (A.zoom && A.pan) {
    if (fw + 2 * pad > W) left = Math.round(clamp(A.pan.x, W - fw - pad, pad));
    if (fh + 2 * pad > H) top = Math.round(clamp(A.pan.y, H - fh - pad, pad));
  }
  A.pan = A.zoom ? { x: left, y: top } : null;
  host.style.left = left + 'px';
  host.style.top = top + 'px';
  zoomSync();
  drawSel();
  if (A.S) refresh(); else coverSync();
}

window.addEventListener('resize', layout);
const ZOOMS = [0.1, 0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4], ZMIN = 0.1, ZMAX = 4;

function setZoom(z, px, py) {
  if (!A.frame) return;
  const st = $('stage'), host = $('host'), s0 = A.scale || 1;
  if (z != null) {
    z = Math.max(ZMIN, Math.min(ZMAX, Math.round(z * 1000) / 1000));
    if (Math.abs(z - (A.fitScale || 0)) < 0.002 && !A.zoom) return;
  }
  if (px == null) { px = st.clientWidth / 2; py = st.clientHeight / 2; }
  const fx = (px - host.offsetLeft) / s0, fy = (py - host.offsetTop) / s0;
  A.zoom = z;
  A.zoomFor = A.name;
  A.pan = z ? { x: px - fx * z, y: py - fy * z } : null;
  layout();
}

const TP = { pts: new Map(), pinch: null, hold: false, lp: null, lpFired: false, pinches: 0, menus: 0 };

function touchDown(e, p, menu) {
  TP.pts.set(e.pointerId, p);
  if (TP.pts.size === 1) {
    TP.hold = false;
    TP.lpFired = false;
    clearTimeout(TP.lp && TP.lp.t);
    if (menu && A.mode === 'edit' && !A.editing) {
      const x = e.clientX, y = e.clientY;
      TP.lp = { id: e.pointerId, p, t: setTimeout(() => {
        if (!TP.pts.has(e.pointerId) || TP.pinch || A.editing || (A.cancelDrag && (!A.drag || A.drag.moved)))
          return;
        const pm = $('partMenu');
        if (pm && !pm.hidden) return;
        if (A.cancelDrag) A.cancelDrag();
        if (menu({ clientX: x, clientY: y })) { TP.lpFired = true; TP.menus++; }
      }, 500) };
    }
    return false;
  }
  clearTimeout(TP.lp && TP.lp.t);
  TP.lp = null;
  if (TP.pts.size === 2 && A.frame) {
    if (A.cancelDrag) A.cancelDrag();
    if (A.drag) A.drag = null;
    const [a, b] = [...TP.pts.values()], s0 = A.scale || 1, H = $('host'),
      m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    TP.pinch = { d0: Math.max(8, Math.hypot(a.x - b.x, a.y - b.y)), z0: s0,
      f: { x: (m.x - H.offsetLeft) / s0, y: (m.y - H.offsetTop) / s0 } };
    TP.pinches++;
  }
  return true;
}

function touchMove(e, p) {
  if (!TP.pts.has(e.pointerId)) return false;
  TP.pts.set(e.pointerId, p);
  if (TP.lp && TP.lp.id === e.pointerId &&
      Math.hypot(p.x - TP.lp.p.x, p.y - TP.lp.p.y) > 10) { clearTimeout(TP.lp.t); TP.lp = null; }
  if (TP.pinch && TP.pts.size >= 2) {
    const [a, b] = [...TP.pts.values()], q = TP.pinch, m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const k = Math.hypot(a.x - b.x, a.y - b.y) / q.d0;
    if (!q.zooming && Math.abs(k - 1) > 0.06) q.zooming = true;
    if (!q.zooming && (!A.zoom || A.zoom <= (A.fitScale || 0) + 0.002)) {
      if (q.m)
        try {
          A.win.scrollBy((q.m.x - m.x) / (A.scale || 1), (q.m.y - m.y) / (A.scale || 1));
        } catch (er) { }
      q.m = m;
      TP.scrolls = (TP.scrolls || 0) + 1;
      return true;
    }
    const z = Math.max(ZMIN, Math.min(ZMAX, q.z0 * k));
    A.zoom = z;
    A.zoomFor = A.name;
    A.pan = { x: m.x - q.f.x * z, y: m.y - q.f.y * z };
    layout();
    return true;
  }
  return TP.hold || TP.lpFired;
}

function touchUp(e) {
  if (!TP.pts.has(e.pointerId)) return false;
  TP.pts.delete(e.pointerId);
  if (TP.lp && TP.lp.id === e.pointerId) { clearTimeout(TP.lp.t); TP.lp = null; }
  const was = TP.hold || TP.lpFired || !!TP.pinch;
  if (TP.pinch) { TP.pinch = null; TP.hold = TP.pts.size > 0; }
  if (!TP.pts.size) {
    TP.hold = false;
    const f = TP.lpFired;
    TP.lpFired = false;
    return was || f;
  }
  return was;
}

function zoomStep(dir, px, py) {
  const s = A.scale || 1, z = dir > 0 ? ZOOMS.find(v => v > s + 0.005) : [...ZOOMS].reverse().find(v => v < s - 0.005);
  setZoom(z != null ? z : dir > 0 ? ZMAX : ZMIN, px, py);
}

function zoomSync() {
  const c = $('zoomCtl');
  if (!c) return;
  const on = !!(A.S && A.frame);
  if (c.hidden === on) c.hidden = !on;
  if (!on) return;
  const pc = Math.round((A.scale || 1) * 100) + '%', b = $('bZoomPct');
  if (b.textContent !== pc) {
    b.textContent = pc;
    b.setAttribute('aria-label', 'Zoom ' + pc + (A.zoom ? '' : ' (fitted to the window)') + '. Click for ' +
        (A.zoom ? 'Fit' : '100%'));
  }
  $('bZoomFit').setAttribute('aria-pressed', String(!A.zoom));
  $('bZoomFit').classList.toggle('on', !A.zoom);
  $('bZoomOut').disabled = (A.scale || 1) <= ZMIN + 0.001;
  $('bZoomIn').disabled = (A.scale || 1) >= ZMAX - 0.001;
  $('stage').classList.toggle('zoomed', !!A.zoom);
}

let wheelRaf = 0, wheelAcc = null;

function zoomWheel(e, x, y) {
  if (!A.frame || !A.S) return false;
  if (e.ctrlKey || e.metaKey) {
    const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    const z = (A.scale || 1) * Math.exp(-Math.max(-120, Math.min(120, d)) * 0.0025);
    wheelAcc = { z, x, y };
    if (!wheelRaf)
      wheelRaf = requestAnimationFrame(() => {
        wheelRaf = 0;
        const a = wheelAcc;
        wheelAcc = null;
        if (a) setZoom(a.z, a.x, a.y);
      });
    return true;
  }
  if (!A.zoom || !A.pan) return false;
  const st = $('stage'), H = $('host');
  const wide = FRAME_W * A.scale + 64 > st.clientWidth, tall = FRAME_H * A.scale + 64 > st.clientHeight;
  if (!wide && !tall) return false;
  const k = e.deltaMode === 1 ? 16 : 1;
  let dx = e.deltaX * k, dy = e.deltaY * k;
  if (e.shiftKey && !dx) { dx = dy; dy = 0; }
  A.pan = { x: H.offsetLeft - dx, y: H.offsetTop - dy };
  if (!wheelRaf) wheelRaf = requestAnimationFrame(() => { wheelRaf = 0; layout(); });
  return true;
}

{
  const sp = e => {
    const r = $('stage').getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }, mine = e => e.isTrusted && e.pointerType === 'touch' && A.frame &&
    (e.target === $('stage') || e.target === $('host') || e.target === $('overlay') || e.target === A.frame);
  const menuAt = ({ clientX, clientY }) => {
    if (!A.doc || A.mode !== 'edit') return false;
    const r = A.frame.getBoundingClientRect(), fx = (clientX - r.left) / (A.scale || 1),
      fy = (clientY - r.top) / (A.scale || 1);
    const el = A.doc.elementFromPoint(fx, fy), t = el && pickAt(el, fx, fy);
    if (!t) return false;
    select(t);
    return !!(X2 && X2.frameMenu({ clientX: fx, clientY: fy }));
  };
  $('stage').addEventListener('pointerdown', e => {
    if (mine(e) && touchDown(e, sp(e), e.target === A.frame ? menuAt : null)) e.preventDefault();
  });
  $('stage').addEventListener('pointermove', e => {
    if (TP.pts.has(e.pointerId) && e.pointerType === 'touch' && touchMove(e, sp(e))) e.preventDefault();
  });
  for (const t of ['pointerup', 'pointercancel'])
    $('stage').addEventListener(t, e => { if (e.pointerType === 'touch') touchUp(e); });
}
$('stage').addEventListener('wheel', e => {
  if (!e.isTrusted) return;
  const r = $('stage').getBoundingClientRect();
  if (zoomWheel(e, e.clientX - r.left, e.clientY - r.top)) e.preventDefault();
}, { passive: false });
$('bZoomIn').onclick = () => zoomStep(1);
$('bZoomOut').onclick = () => zoomStep(-1);
$('bZoomFit').onclick = () => setZoom(null);
$('bZoomPct').onclick = () => setZoom(A.zoom ? null : 1);
function frameToStage(r) {
  const host = $('host');
  return {
    x: host.offsetLeft + r.left * A.scale,
    y: host.offsetTop + r.top * A.scale,
    w: r.width * A.scale,
    h: r.height * A.scale
  };
}
const gone = el => !el.isConnected || el.ownerDocument !== A.doc;

function dropGone() {
  if (A.sel && gone(A.sel)) {
    if (FX && A.fx && A.fx.multi && A.fx.multi.length) { A.fx.multi = A.fx.multi.filter(x => !gone(x)); }
    select(null);
  } else if (FX && A.fx && A.fx.multi &&
      A.fx.multi.some(gone)) { A.fx.multi = A.fx.multi.filter(x => !gone(x)); FX.drawMulti(); }
}

const COARSE = matchMedia('(pointer:coarse)');

function drawSel() {
  if (FX) FX.drawMulti();
  const box = $('selbox'), el = A.sel;
  if (!el || gone(el)) { box.style.display = 'none'; return; }
  const run = LO && LO.rect(), r = frameToStage(run || el.getBoundingClientRect());
  Object.assign(box.style, {
    display: 'block',
    left: r.x - 2 + 'px',
    top: r.y - 2 + 'px',
    width: r.w + 4 + 'px',
    height: r.h + 4 + 'px'
  });
  const small = r.w + 4 < 36 || r.h + 4 < 36, gE = !small ? 0 : COARSE.matches ? 20 : 12, gC = !small ? 0
    : COARSE.matches ? 28 : run ? 6 : 22;
  box.classList.toggle('small', small);
  const st = $('stage'), ox = Math.max(0, r.x + r.w + 9 + gC - st.clientWidth),
    oy = Math.max(0, r.y + r.h + 9 + gC - st.clientHeight);
  const hE = box.querySelector('.h.e'), hS = box.querySelector('.h.s'), hSE = box.querySelector('.h.se');
  hE.style.right = (ox - 7 - gE) + 'px';
  hSE.style.right = (ox - 7 - gC) + 'px';
  hS.style.bottom = (oy - 7 - gE) + 'px';
  hSE.style.bottom = (oy - 7 - gC) + 'px';
  const dn = small ? gC + 14 : 0, hR = box.querySelector('.h.rot'), room = r.y - 32 >= 4 ? 'up' : r.y + r.h + 32 +
    dn <= st.clientHeight - 4 ? 'down' : 'in';
  hR.dataset.at = room;
  hR.style.right = (ox - 7) + 'px';
  hR.style.top = room === 'up' ? '' : room === 'down' ? (r.h + 4 + 18 + dn) + 'px' : Math.max(8, 6 - r.y) + 'px';
  hE.style.top = 'calc(' + Math.min(50, 100 * (st.clientHeight - r.y - 6) / Math.max(1, r.h)) + '% - 6px)';
  hS.style.left = 'calc(' + Math.min(50, 100 * (st.clientWidth - r.x - 6) / Math.max(1, r.w)) + '% - 6px)';
  if (A.selInfoEl !== el) {
    const src = P.sourceOf(A.S, el);
    A.selInfo = { src, script: (src.kind !== 'source' || src.clone || A.S.node(src.id).implied) &&
        !(FX && FX.owns(el)) && !(X2 && X2.owns(el)) , norot: Mover.isSvgChild(el) ||
        (A.win.getComputedStyle(el).display === 'inline' &&
            !/^(IMG|SVG|VIDEO|CANVAS|INPUT|SELECT|TEXTAREA|BUTTON)$/i.test(el.tagName)) };
    A.selInfoEl = el;
  }
  const src = A.selInfo.src, script = A.selInfo.script;
  box.className = (script ? 'script' : '') + (A.editing ? ' editing' : '') + (A.selInfo.norot ? ' norot' : '') +
    (run ? ' loose' : '') + (A.drag && A.drag.moved ? ' dragging' : '');
  const tag = $('seltag'), tt = partWord(el) +
    (A.editing ? ' typing (Esc to finish)' : script ? (src.clone ? ' copy of a template' : ' made by a script') : '');
  if (tag.textContent !== tt) tag.textContent = tt;
  const k = [tt, r.x, r.y, r.w, r.h].map(v => typeof v === 'number' ? Math.round(v) : v).join();
  if (A.selInfo.tagKey !== k && !(A.drag && A.drag.moved)) {
    A.selInfo.tagKey = k;
    const p = tagSpot(el, r, tag.offsetWidth + 2, small);
    tag.style.left = p[0] + 'px';
    tag.style.top = p[1] + 'px';
  }
  knobClear(box, hR, tag, r, st);
  if (GR) {
    box.classList.toggle('inmulti', !!(FX && FX.multiN() > 1));
    box.classList.toggle('adding', GR.st.adding);
  }
}

function knobClear(box, hR, tag, r, st) {
  if (hR.dataset.at !== 'up' || getComputedStyle(hR).display === 'none' || getComputedStyle(tag).display === 'none')
    return;
  const kw = hR.offsetWidth, kl = hR.offsetLeft, kt = hR.offsetTop, tl = tag.offsetLeft, tr = tl + tag.offsetWidth,
    tt = tag.offsetTop, tb = tt + tag.offsetHeight;
  if (kl > tr + 5 || kl + kw < tl - 5 || kt > tb + 5 || kt + kw < tt - 5) return;
  const right = tr + 6, left = tl - 6 - kw, bx = r.x - 2 + box.clientLeft;
  if (bx + right + kw <= st.clientWidth - 2)
    hR.style.right = (box.clientWidth - right - kw) + 'px';
  else if (bx + left >= 2) hR.style.right = (box.clientWidth - left - kw) + 'px';
}

function partWord(el) {
  const t = el.tagName.toLowerCase();
  return slidesIn(el)[1] ? 'slide' : /^(iframe|embed|object)$/.test(t) ? 'embedded page'
    : /^(img|picture|video)$/.test(t) ? 'picture' : /^(svg|canvas)$/.test(t) ? 'drawing' : Mover.isSvgChild(el)
    ? 'part of a drawing' : /^(section|article)$/.test(t) ? 'section'
    : [...el.childNodes].some(c => (c.nodeType === 3 || (c.nodeType === 1 && c.hasAttribute('data-ds-f'))) &&
        c.textContent.trim()) || /^(h\d|p|span|a|b|i|em|strong|li|label|button|td|th|small)$/.test(t) ||
        lineOfWords(el) ? 'text' : 'box';
}

function lineOfWords(el) {
  const k = el.children;
  if (k.length < 2 || k.length > 40) return false;
  for (const c of k) {
    if (!/^(span|b|i|em|strong|small|sup|sub|u|s|mark)$/i.test(c.tagName) || !c.textContent.trim())
      return false;
    const s = A.win.getComputedStyle(c);
    if (s.display !== 'inline' || s.position !== 'static' || s.backgroundImage !== 'none' &&
        s.webkitBackgroundClip !== 'text' || !/, 0\)$|^transparent$/.test(s.backgroundColor) ||
        ['paddingLeft', 'paddingRight', 'marginLeft', 'marginRight', 'borderLeftWidth',
          'borderBottomWidth'].some(p => parseFloat(s[p])))
      return false;
  }
  return true;
}

function ownText(h, x, y) {
  const H = $('host');
  for (const t of h.childNodes) {
    if (t.nodeType !== 3 || !t.data.trim()) continue;
    const rg = A.doc.createRange();
    rg.selectNodeContents(t);
    for (const q of rg.getClientRects()) {
      const X = H.offsetLeft + q.left * A.scale, Y = H.offsetTop + q.top * A.scale;
      if (x >= X && x <= X + q.width * A.scale && y >= Y && y <= Y + q.height * A.scale) return true;
    }
  }
  return false;
}

function tagSpot(el, r, w, small) {
  const st = $('stage'), H = $('host');
  let best, bn = 99;
  for (const [x, y] of small ? [[-1.5, -31], [-w - 8, 0]]
      : [[-1.5, -25], [-1.5, r.h + 8], [-w - 8, 0], [r.w + 10, 0]]) {
        const X = r.x - 2 + x, Y = r.y - 2 + y;
        let n = 0;
        if (X < 0 || Y < 0 || X + w > st.clientWidth || Y + 24 > st.clientHeight) continue;
        try {
          for (const f of [.1, .5, .9])
            for (const g of [.2, .5, .8])
              for (const h of A.doc.elementsFromPoint((X + w * f - H.offsetLeft) / A.scale,
                (Y + 24 * g - H.offsetTop) / A.scale)) {
                  if (el.contains(h)) break;
                  if (h.contains(el)) { if (ownText(h, X + w * f, Y + 24 * g)) n++; break; }
                  const c = A.win.getComputedStyle(h);
                  if ([...h.childNodes].some(t => t.nodeType === 3 && t.data.trim()) ||
                      /^(IMG|svg|CANVAS|VIDEO)$/.test(h.tagName) ||
                      !/, 0\)|^transparent/.test(c.backgroundColor) || c.backgroundImage !== 'none' ||
                      parseFloat(c.borderTopWidth)) { n++; break; }
                }
        } catch (e) { }
        if (n < bn) { bn = n; best = [x, y]; }
        if (!n) break;
      }
  return best || [-1.5, small ? -31 : -25];
}

(function tick() { if (A.sel) drawSel(); requestAnimationFrame(tick); })();

function select(el) {
  if (el && A.doc && el.ownerDocument !== A.doc) el = null;
  if (A.editing && el !== A.editing.el) commitText();
  if (LO) LO.clear();
  if (el && A.hintMsg && $('status').textContent === A.hintMsg) status('');
  A.hintMsg = null;
  if (A.refused != null && el !== A.refused && (A.inputAt || 0) > (A.statusAt || 0)) status('');
  if (FX) FX.onSelect(el);
  A.sel = el && el.nodeType === 1 && el !== A.doc.documentElement && el !== A.doc.body ? el : null;
  A.selInfoEl = null;
  if (A.sel) A.railActive = false;
  drawSel();
  refresh();
  renderChatContext();
}

function selectable(t) {
  while (t && t.nodeType !== 1) t = t.parentNode;
  while (t && FX && FX.isFmt(t)) t = t.parentNode;
  if (!t || t === A.doc.documentElement || t === A.doc.body) return null;
  return t;
}

function curSlideEl() { try { return A.win.DSFind.slideEl(A.cur); } catch (e) { return null; } }

function pickAt(target, x, y) {
  if (X2) target = X2.mediaAt(target, x, y);
  let t = selectable(target);
  if (!t) return null;
  if (ghost(t)) {
    let v = null;
    try {
      for (const el of A.doc.elementsFromPoint(x, y)) {
        const s =
          selectable(el);
        if (s && !ghost(s)) { v = s; break; }
      }
    } catch (e) { }
    if (v) t = v;
  }
  const d = A.det, r = finderRes();
  if (!d || !d.count || d.mode === 'headings' || !r || !r.slides) return t;
  const cur = curSlideEl();
  if (!cur || !cur.isConnected || cur.contains(t)) return t;
  const other = r.slides.findIndex(sl => sl && sl !== cur && sl.contains && sl.contains(t));
  if (other < 0) return t;
  for (const el of A.doc.elementsFromPoint(x, y)) if (cur.contains(el)) return selectable(el);
  A.pickMiss = other;
  return null;
}

function ghost(el) {
  try {
    let op = 1;
    for (let n = el; n && n.nodeType === 1 && n !== A.doc.body; n = n.parentNode) {
      const cs = A.win.getComputedStyle(n);
      if (n === el && cs.visibility === 'hidden') return true;
      op *= parseFloat(cs.opacity);
      if (op < 0.04) {
        try {
          for (let m = el; m && m.nodeType === 1; m = m.parentNode)
            if (m.getAnimations && m.getAnimations().some(x => x.playState === 'running')) return false;
        } catch (e) { }
        return true;
      }
    }
  } catch (e) { }
  return false;
}

function pickMissNote() {
  const k = A.pickMiss;
  A.pickMiss = null;
  if (k == null || k < 0 || !A.det || k >= A.det.count) return;
  status('That part belongs to slide ' + (k + 1) + ', not the slide shown. Go to slide ' + (k + 1) +
      ' to edit it.', '', [['Go to slide ' + (k + 1), async () => {
        await goSlide(k);
        status('Slide ' + (k + 1) + '. Click a part to select it.');
      }]]);
  A.hintMsg = $('status').textContent;
}

function slideBox(el) {
  const r = finderRes();
  if (!el || !r || !r.slides || !A.det || A.det.mode === 'headings' || A.det.page) return false;
  for (const c of el.childNodes) if (c.nodeType === 3 && c.data.trim()) return false;
  return r.slides.some(sl => sl && (sl === el || (el.contains && el.contains(sl))));
}

function installFrameHandlers() {
  const w = A.win, d = A.doc;
  const block = e => { e.stopImmediatePropagation(); };
  const inEditing = e => A.editing && A.editing.el.contains(e.target);
  for (const t of ['pointerdown', 'keydown', 'wheel', 'touchstart'])
    w.addEventListener(t, e => { if (e.isTrusted) A.userAt = A.inputAt = performance.now(); }, true);
  w.addEventListener('wheel', e => {
    if (!e.isTrusted || w !== A.win) return;
    const H = $('host');
    if (zoomWheel(e, H.offsetLeft + e.clientX * A.scale, H.offsetTop +
        e.clientY * A.scale)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, { capture: true, passive: false });
  try {
    if (matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0) {
      const sh = new w.CSSStyleSheet();
      sh.replaceSync('html{touch-action:none}');
      w.document.adoptedStyleSheets = [...w.document.adoptedStyleSheets, sh];
      A.touchSheet = sh;
      sh.disabled = A.mode !== 'edit';
    }
  } catch (e) { hush('touch sheet', e); }
  const tpos = e => {
    const H = $('host');
    return { x: H.offsetLeft + e.clientX * A.scale, y: H.offsetTop + e.clientY * A.scale };
  };
  w.addEventListener('pointerdown', e => {
    if (e.isTrusted && e.pointerType === 'touch' &&
        touchDown(e, tpos(e), e => X2 && X2.frameMenu(e))) { block(e); e.preventDefault(); }
  }, true);
  w.addEventListener('pointermove', e => {
    if (e.isTrusted && e.pointerType === 'touch' && touchMove(e, tpos(e))) { block(e); e.preventDefault(); }
  }, true);
  for (const t of ['pointerup', 'pointercancel'])
    w.addEventListener(t, e => { if (e.isTrusted && e.pointerType === 'touch' && touchUp(e)) block(e); }, true);
  w.addEventListener('pointerdown', e => {
    if (!e.isTrusted || A.mode !== 'edit') return;
    block(e);
    if (inEditing(e)) return;
    e.preventDefault();
    {
      const ae = document.activeElement;
      if (ae && ae !== document.body && ae !== A.frame) ae.blur();
    }
    if (A.editing) commitText();
    if (!A.ready) return;
    if (A.navPending && A.navWant != null) {
      status('Slide ' + (A.navWant + 1) +
          ' shows in a moment: LastPixel is still getting the slides ready. Click its parts once it shows.');
      return;
    }
    A.pickMiss = null;
    A.railActive = false;
    let t = pickAt(e.target, e.clientX, e.clientY), deep = null;
    if (GR && t) t = GR.pick(t, e);
    const run = LO && t ? LO.at(e, t) : null;
    if (GR) GR.over(null);
    if (t && A.sel && A.sel !== t && A.sel.isConnected &&
        (A.sel.contains(t) || inBoxOf(A.sel, e.clientX, e.clientY)) && e.button === 0 && !e.altKey &&
        !e.shiftKey && !e.ctrlKey && !e.metaKey && !(FX && FX.multiN && FX.multiN() > 1) &&
        !(GR && GR.members(t)) && !slidesIn(A.sel)[1] ) { deep = t; t = A.sel; }
    const was = !deep && A.sel === t && (!LO || LO.is(run));
    if (FX && FX.down(e, t)) return;
    if (!deep) { select(t); if (run) LO.set(run); }
    if (!t) pickMissNote();
    if (t && !deep && /^(IFRAME|EMBED|OBJECT)$/.test(t.tagName)) embedSay(t);
    if (t && e.button === 0) {
      A.drag = {
        el: t,
        x: e.clientX,
        y: e.clientY,
        was,
        deep,
        run,
        moved: false,
        styleBefore: t.getAttribute('style'),
        id: e.pointerId
      };
      A.cancelDrag = () => {
        const g = A.drag;
        A.drag = null;
        A.cancelDrag = null;
        if (!g) return;
        if (g.moved) {
          A.dragEndAt = performance.now();
          restoreStyle(g.el, g.styleBefore);
          drawGuides(null);
          status('Move cancelled: nothing changed.');
        }
        drawSel();
      };
    }
  }, true);
  w.addEventListener('pointermove', e => {
    if (!e.isTrusted || A.mode !== 'edit') return;
    if (GR) GR.over(e);
    if (FX && FX.move(e)) { block(e); return; }
    const g = A.drag;
    if (!g) return;
    block(e);
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.moved && Math.hypot(dx, dy) < 4) return;
    if (!g.moved) {
      g.moved = true;
      if (LO) LO.clear();
      g.preview = movePreviewStart(g.el);
      try { g.hold = holdPrep([g.el]); } catch (err) { g.hold = null; }
      try { g.snapP = snapPrep(g.el); } catch (err) { g.snapP = null; }
      try { g.el.setPointerCapture && g.el.setPointerCapture(g.id); } catch (err) { }
    }
    const kept = holdMove(e.altKey ? null : g.hold, dx, dy);
    let sx = kept.dx, sy = kept.dy, sn = null;
    g.held = kept.held;
    if (g.snapP && !e.altKey) {
      sn = snapMove(g.snapP, sx, sy);
      sx = sn.dx;
      sy = sn.dy;
    }
    if (g.hold && !g.hold.out && !e.altKey) {
      const at = (to, k, d, lo, hi) => k !== d || (kept.held && !k) ? k : Math.max(lo, Math.min(hi, to)),
        cx = at(sx, kept.dx, dx, g.hold.x0, g.hold.x1), cy = at(sy, kept.dy, dy, g.hold.y0, g.hold.y1);
      if (sn)
        sn.guides = sn.guides.filter(q => (q.gap ? q.horiz : q.axis === 'x') ? cx === sx : cy === sy);
      sx = cx;
      sy = cy;
      if (kept.held) sn = { guides: [holdGuide(g.hold)] };
    }
    g.snap = [sx, sy];
    if (g.preview) g.preview(sx, sy);
    drawGuides(sn && sn.guides);
    drawSel();
  }, true);
  w.addEventListener('pointerup', e => {
    if (!e.isTrusted || A.mode !== 'edit') return;
    block(e);
    if (inEditing(e)) return;
    if (FX && FX.up(e)) return;
    const g = A.drag;
    A.drag = null;
    A.cancelDrag = null;
    if (!g) return;
    if (g.moved) {
      A.dragEndAt = performance.now();
      restoreStyle(g.el, g.styleBefore);
      drawGuides(null);
      const snapped = g.snap && !e.altKey, dx = snapped ? g.snap[0] : e.clientX - g.x, dy = snapped ? g.snap[1]
        : e.clientY - g.y;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) {
        if (g.held) heldNote(); else status('Dropped where it started: nothing changed.');
        drawSel();
        return;
      }
      doMove(g.el, dx, dy);
    }
    else if (g.deep) {
      select(g.deep);
      if (g.run) LO.set(g.run);
      if (/^(IFRAME|EMBED|OBJECT)$/.test(g.deep.tagName)) embedSay(g.deep);
    }
    else if (g.was && !/^(IFRAME|EMBED|OBJECT)$/.test(g.el.tagName)) openText(g.el, e.clientX, e.clientY);
  }, true);
  w.addEventListener('contextmenu', e => {
    if (!e.isTrusted || A.mode !== 'edit' || inEditing(e)) return;
    if (X2) X2.frameMenu(e);
  }, true);
  for (const t of ['mousedown', 'mouseup', 'click', 'auxclick', 'contextmenu', 'touchstart', 'touchend'])
    w.addEventListener(t, e => {
      if (!e.isTrusted || A.mode !== 'edit') return;
      block(e);
      if (!inEditing(e) && e.cancelable) e.preventDefault();
    }, true);
  w.addEventListener('dblclick', e => {
    if (!e.isTrusted || A.mode !== 'edit') return;
    block(e);
    if (inEditing(e)) {
      e.preventDefault();
      selectWordAt(e.clientX, e.clientY);
      return;
    }
    e.preventDefault();
    if (performance.now() - (A.dragEndAt || -1e9) < 700) return;
    let t = pickAt(e.target, e.clientX, e.clientY);
    if (t && GR) t = GR.pick(t, e);
    if (t) openText(t, e.clientX, e.clientY, true);
  }, true);
  w.addEventListener('submit', e => { if (A.mode === 'edit') { e.preventDefault(); block(e); } }, true);
  w.addEventListener('scroll', () => { drawSel(); syncCur(); }, true);
  for (const t of ['keyup', 'pointerup'])
    w.addEventListener(t, () => { if (A.mode !== 'edit') syncCur(); }, true);
  d.addEventListener('input', () => {
    if (A.editing) { refresh(); thumbRefresh(slideIndexOf(A.editing.el), 'while typing', 700); }
  }, true);
  const userNow = () => {
    A.inInput = true;
    clearTimeout(A.inInputT);
    A.inInputT = setTimeout(() => { A.inInput = false; }, 0);
  };
  for (const t of ['beforeinput', 'compositionstart', 'compositionupdate', 'compositionend', 'paste', 'cut', 'drop'])
    d.addEventListener(t, userNow, true);
  d.addEventListener('input', () => {
    const ed = A.editing;
    if (ed && ed.mo) { try { ed.mo.takeRecords(); } catch (e) { } }
  }, true);
  d.addEventListener('beforeinput', e => {
    const ed = A.editing;
    if (!ed) return;
    if (e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') {
      e.preventDefault();
      if (ed.keepsBreaks) {
        const r = curRange();
        if (r) typeIn(r, [''], 1, true);
        A.lastBreak = { ok: true, nl: true };
        return;
      }
      const r = curRange();
      const why = r ? breakWhy(r) : 'there is no caret in the text';
      if (why) {
        status('No new line here: ' + why + '.', 'warn',
          [['Ask AI', () => handOff(A.editing ? A.editing.el : A.sel, 'adding a line break to')]]);
        A.lastBreak = { ok: false, why, ed };
        flashOnce();
        return;
      }
      typeIn(r, [''], 1);
      A.lastBreak = { ok: true };
      return;
    }
    if (!e.isComposing && !ed.keepsBreaks) {
      const r = targetRange(e) || curRange(), n = r && besidePart(r), hole = ed.hole && holeAt(ed.hole, r);
      ed.hole = null;
      if (/^delete/.test(e.inputType)) {
        const x = n || (r && r.collapsed && r.startContainer.nodeType === 3 ? r.startContainer : null);
        if (x) ed.hole = { was: x, host: x.parentNode, next: x.nextSibling };
      }
      else if (/^insert(Text|ReplacementText|FromPaste)$/.test(e.inputType) && (n || hole)) {
        const txt = String((e.data != null ? e.data : e.dataTransfer ? e.dataTransfer.getData('text/plain')
            : '') || '').replace(/[\r\n]+/g, ' ');
        if (txt) {
          e.preventDefault();
          let at = hole;
          if (n) { at = A.doc.createRange(); at.selectNodeContents(n); }
          typeIn(at, [txt === ' ' ? '\u00a0' : txt], 0);
          return;
        }
      }
    }
    if (!ed.deco.length || e.isComposing ||
        !/^(insertText|insertReplacementText|insertFromPaste|insertFromYank|delete)/.test(e.inputType))
      return;
    if (/^delete/.test(e.inputType)) {
      const c = curRange();
      if (c && c.collapsed && decoBeside(ed, c.startContainer, c.startOffset, /Backward/.test(e.inputType))) {
        e.preventDefault();
        status('The small mark in this part (a dot or an icon) is part of its design and stays. Ask AI to remove it.');
        A.lastDecoKeep = (A.lastDecoKeep || 0) + 1;
        return;
      }
    }
    const r = targetRange(e) || curRange();
    if (!r || !touchesDeco(ed, r)) return;
    e.preventDefault();
    if (/^delete/.test(e.inputType)) {
      const h0 = ed.el.innerHTML;
      const at = safeDelete(ed, r);
      setCaret(at[0], at[1]);
      if (ed.el.innerHTML === h0) {
        status('The small mark in this part (a dot or an icon) is part of its design and stays. Ask AI to remove it.');
        A.lastDecoKeep = (A.lastDecoKeep || 0) + 1;
      }
      typed();
      return;
    }
    const txt = e.data != null ? e.data : (e.dataTransfer ? e.dataTransfer.getData('text/plain') : '');
    typeIn(r, [String(txt || '').replace(/[\r\n]+/g, ' ')], 0);
  }, true);
  w.__dsKeyGuard = e => {
    if (!e.isTrusted) return;
    if (PZ && PZ.state.on) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.type === 'keydown') { if (e.key === 'Escape') PZ.close(); else PZ.grab(); }
      return;
    }
    if (e.type === 'keydown' && e.key === 'Escape' && !A.editing && CP && CP.state.offer && !CP.isOpen()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      CP.hideOffer();
      return;
    }
    if (e.type === 'keydown' && PZ && !A.editing && PZ.key(e)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (A.editing) {
      e.stopImmediatePropagation();
      A.inInput = true;
      clearTimeout(A.inInputT);
      A.inInputT = setTimeout(() => { A.inInput = false; }, 0);
      if ((e.ctrlKey || e.metaKey) && !e.altKey && /^[-+=_0]$/.test(e.key)) {
        e.preventDefault();
        zoomKey(e);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === 'a' || e.key === 'A')) {
        e.preventDefault();
        if (e.type === 'keydown') selectOwnText();
        return;
      }
      if (TK && TK.editKey(e)) { e.preventDefault(); return; }
      if (FX && FX.editKey(e)) { e.preventDefault(); return; }
      if (e.type === 'keydown' && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey &&
          (e.key === 'z' || e.key === 'Z') && !typingDirty()) {
            e.preventDefault();
            undo();
            return;
          }
      if (e.type === 'keydown' && e.key === 'Enter' && !e.ctrlKey && !e.metaKey &&
          A.editing.el.namespaceURI === 'http://www.w3.org/2000/svg') {
            e.preventDefault();
            const why = 'text drawn in an SVG picture is one line';
            status('No new line here: ' + why + '.', 'warn',
              [['Ask AI', () => handOff(A.editing ? A.editing.el : A.sel, 'adding a line break to')]]);
            A.lastBreak = { ok: false, why, ed: A.editing };
            flashOnce();
            return;
          }
      if (e.type === 'keydown' &&
          (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey)))) { e.preventDefault(); commitText(); }
      else if (e.type === 'keydown' && (e.ctrlKey || e.metaKey) &&
          (e.key === 's' || e.key === 'S')) { e.preventDefault(); bake(); }
      else if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) e.preventDefault();
      return;
    }
    if (A.mode !== 'edit') return;
    e.stopImmediatePropagation();
    if (e.type === 'keydown') { if (onKey(e)) e.preventDefault(); } else if (
      !(e.ctrlKey || e.metaKey))
      e.preventDefault();
  };
  if (FX) FX.frameReady();
  if (X2) X2.frameReady();
}

function inBoxOf(el, x, y) {
  try {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  } catch (e) { return false; }
}

function embedSay(el) {
  status('This part is an embedded page: what is inside it is edited with AI. Here you can move or resize its frame.',
    '', [['Ask AI', () => handOff(el, 'editing the page shown inside this frame')]]);
  A.hintMsg = $('status').textContent;
}

const restoreStyle = (el, v) => Mover.putStyle(el, v);

function movePreviewStart(el) {
  const cs = A.win.getComputedStyle(el);
  const t = (cs.translate || 'none').trim();
  let bx = 0, by = 0;
  if (t !== 'none') {
    const p = t.split(/\s+/);
    bx = parseFloat(p[0]);
    by = parseFloat(p[1] || '0');
    if (!/px$/.test(p[0]) || (p[1] && !/px$/.test(p[1]))) return null;
  }
  return (dx, dy) => {
    const [lx, ly] = Mover.deltaToLocal(el, dx, dy);
    el.style.setProperty('translate', (bx + lx) + 'px ' + (by + ly) + 'px', 'important');
  };
}

const SNAP_PX = 6;

function shapeLike(e, cs) {
  if (e instanceof A.win.SVGElement)
    return /^(rect|circle|ellipse|polygon|path|svg|image|use)$/i.test(e.tagName);
  if (/^(IMG|VIDEO|CANVAS|PICTURE)$/.test(e.tagName)) return true;
  const bd = k => parseFloat(cs['border' + k + 'Width']) > 0 && cs['border' + k + 'Style'] !== 'none';
  return !/^(rgba\(0, 0, 0, 0\)|transparent)$/.test(cs.backgroundColor) || cs.backgroundImage !== 'none' ||
    (bd('Top') && bd('Left')) || cs.boxShadow !== 'none';
}

const plainName = e => e instanceof A.win.SVGElement ? 'shape' : /^(IMG|PICTURE)$/.test(e.tagName) ? 'picture'
  : e.tagName === 'VIDEO' ? 'video' : e.tagName === 'CANVAS' ? 'drawing' : 'card';

function snapPrep(el) {
  const slide = curSlideEl(), r0 = el.getBoundingClientRect(), xs = [], ys = [], boxes = [];
  const R = e => {
    const r = e.getBoundingClientRect();
    return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height };
  };
  const ok = r => r.w > 1 && r.h > 1 && r.r > 0 && r.b > 0 && r.l < FRAME_W && r.t < FRAME_H;
  let S = slide && slide.isConnected ? R(slide) : null;
  if (!S || !ok(S)) S = { l: 0, t: 0, r: FRAME_W, b: FRAME_H, w: FRAME_W, h: FRAME_H };
  const both = (b, kind, name) => {
    xs.push({ v: b.l, b, kind, label: name + ' edge' },
      {
        v: b.l + b.w / 2,
        b,
        kind,
        label: (kind === 'box' ? 'centre in ' : '') + name +
          (kind === 'box' ? '' : ' centre')
      }, { v: b.r, b, kind, label: name + ' edge' });
    ys.push({ v: b.t, b, kind, label: name + ' edge' },
      {
        v: b.t + b.h / 2,
        b,
        kind,
        label: (kind === 'box' ? 'centre in ' : '') + name +
          (kind === 'box' ? '' : ' centre')
      }, { v: b.b, b, kind, label: name + ' edge' });
  };
  both(S, 'slide', 'slide');
  const scope = slide && slide.contains(el) ? slide : A.doc.body;
  let best = null, n = 0, area = S.w * S.h * 0.9;
  for (const e of scope.querySelectorAll('*')) {
    if (++n > 4000) break;
    if (e === el || el.contains(e) || e.closest('script,style,template')) continue;
    const r = R(e);
    if (!ok(r) || r.l > r0.left + 1 || r.t > r0.top + 1 || r.r < r0.right - 1 || r.b < r0.bottom - 1 ||
        r.w * r.h >= area || (r.w * r.h) <= r0.width * r0.height * 1.02)
      continue;
    if (!shapeLike(e, A.win.getComputedStyle(e))) continue;
    best = { e, r };
    area = r.w * r.h;
  }
  if (best) both(best.r, 'box', plainName(best.e));
  let k = 0;
  for (let p = el; p && p !== scope && p.parentElement && k < 80; p = p.parentElement)
    for (const sb of p.parentElement.children) {
      if (sb === p || sb.contains(el) || /^(SCRIPT|STYLE|TEMPLATE)$/.test(sb.tagName)) continue;
      const r = R(sb);
      if (!ok(r) || (r.w >= S.w * 0.95 && r.h >= S.h * 0.95)) continue;
      boxes.push(r);
      both(r, 'part', 'part');
      if (++k >= 80) break;
    }
  return { xs, ys, boxes, S, r0, box: best && best.e };
}

function snapAxis(cands, lo, w, th) {
  let best = null;
  for (const c of cands)
    for (const [at, off] of [['start', 0], ['centre', w / 2], ['end', w]]) {
      const d = c.v - (lo + off), ad = Math.abs(d);
      if (ad > th) continue;
      if ((c.label.endsWith('centre') || c.label.startsWith('centre')) !== (at === 'centre') && c.kind !== 'part')
        continue;
      const rank = ad - (c.kind === 'box' ? th * 0.5 : c.kind === 'slide' ? th * 0.3 : 0);
      if (!best || rank < best.rank) best = { d, c, at, rank };
    }
  return best;
}

function snapGaps(boxes, lo, w, cross0, cross1, horiz, th) {
  const L = b => horiz ? b.l : b.t, Rr = b => horiz ? b.r : b.b, C0 = b => horiz ? b.t : b.l, C1 = b => horiz ? b.b
    : b.r;
  const row = boxes.filter(b => C1(b) > cross0 && C0(b) < cross1).sort((a, b) => L(a) - L(b));
  let best = null;
  const take = (v, g, a, b) => {
    const d = v - lo;
    if (Math.abs(d) <= th && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, gap: g, a, b };
  };
  const left = row.filter(b => Rr(b) <= lo + th), right = row.filter(b => L(b) >= lo + w - th);
  const A1 = left[left.length - 1], B1 = right[0];
  if (A1 && B1) { const g = (L(B1) - Rr(A1) - w) / 2; if (g > 0) take(Rr(A1) + g, g, A1, B1); }
  if (A1 && left.length > 1) {
    const A0 = left[left.length - 2], g = L(A1) - Rr(A0);
    if (g > 0) take(Rr(A1) + g, g, A0, A1);
  }
  if (B1 && right.length > 1) {
    const B2 = right[1], g = L(B2) - Rr(B1);
    if (g > 0) take(L(B1) - g - w, g, B1, B2);
  }
  return best;
}

function snapMove(p, dx, dy) {
  const th = SNAP_PX / A.scale, r = p.r0, l = r.left + dx, t = r.top + dy, guides = [];
  let bx = snapAxis(p.xs, l, r.width, th), by = snapAxis(p.ys, t, r.height, th);
  const gx = snapGaps(p.boxes, l, r.width, t, t + r.height, true, th),
    gy = snapGaps(p.boxes, t, r.height, l, l + r.width, false, th);
  const unit = (() => { try { return Mover.scaleOf(A.sel || p.el).sx || 1; } catch (e) { return 1; } })();
  if (gx && (!bx || Math.abs(gx.d) < Math.abs(bx.d) - 0.5)) bx = { d: gx.d, gap: gx };
  if (gy && (!by || Math.abs(gy.d) < Math.abs(by.d) - 0.5)) by = { d: gy.d, gap: gy };
  const sdx = dx + (bx ? bx.d : 0), sdy = dy + (by ? by.d : 0), nl = r.left + sdx, nt = r.top + sdy;
  if (bx)
    guides.push(bx.gap ? {
      gap: true,
      horiz: true,
      a: bx.gap.a,
      b: bx.gap.b,
      at: [nl, nt, r.width, r.height],
      label: 'equal gap ' + Math.round(bx.gap.gap / unit)
    }
        : {
          axis: 'x',
          v: bx.c.v,
          from: Math.min(bx.c.b.t, nt),
          to: Math.max(bx.c.b.b, nt + r.height),
          label: bx.c.label
        });
  if (by)
    guides.push(by.gap ? {
      gap: true,
      horiz: false,
      a: by.gap.a,
      b: by.gap.b,
      at: [nl, nt, r.width, r.height],
      label: 'equal gap ' + Math.round(by.gap.gap / unit)
    }
        : {
          axis: 'y',
          v: by.c.v,
          from: Math.min(by.c.b.l, nl),
          to: Math.max(by.c.b.r, nl + r.width),
          label: by.c.label
        });
  return { dx: sdx, dy: sdy, guides };
}

const HOLD_PX = 28;

function holdPrep(els) {
  const slide = curSlideEl(), el = els[0];
  if (!slide || !slide.contains(el) || slide === el ||
      els.some(e => Mover.isSvgChild(e) || (FX && FX.owns(e)) || (X2 && X2.owns(e))))
    return null;
  const a = els.map(e => e.getBoundingClientRect()),
    r = {
      l: Math.min(...a.map(q => q.left)),
      t: Math.min(...a.map(q => q.top)),
      r: Math.max(...a.map(q => q.right)),
      b: Math.max(...a.map(q => q.bottom))
    }, S = slide.getBoundingClientRect();
  const flows = els.every(e => !/absolute|fixed/.test(A.win.getComputedStyle(e).position));
  for (let p = el.parentElement; p && p !== slide && slide.contains(p); p = p.parentElement) {
    if (!els.every(e => p.contains(e) && p !== e) || partWord(p) === 'text') continue;
    const q = p.getBoundingClientRect();
    if (q.width * q.height > S.width * S.height / 2) return null;
    if (q.left > r.l + 2 || q.top > r.t + 2 || q.right < r.r - 2 || q.bottom < r.b - 2) return null;
    if (q.width < r.r - r.l + 3 && q.height < r.b - r.t + 3) continue;
    if (shapeLike(p, A.win.getComputedStyle(p)) ||
        (flows && [...p.children].filter(c => c.getClientRects().length).length > 1))
      return {
        x0: Math.min(0, q.left - r.l),
        x1: Math.max(0, q.right - r.r),
        y0: Math.min(0, q.top - r.t),
        y1: Math.max(0, q.bottom - r.b),
        box: q,
        out: false
      };
  }
  return null;
}

function holdMove(h, dx, dy) {
  if (!h) return { dx, dy, held: false };
  const x = Math.max(h.x0, Math.min(h.x1, dx)), y = Math.max(h.y0, Math.min(h.y1, dy)),
    past = Math.max(Math.abs(dx - x), Math.abs(dy - y)) * A.scale;
  if (past > HOLD_PX) h.out = true; else if (past < 1) h.out = false;
  if (h.out) return { dx, dy, held: false };
  const held = past >= 1, wobble = v => held && Math.abs(v) * A.scale < 8 ? 0 : v;
  return { dx: wobble(x), dy: wobble(y), held };
}

const holdGuide = h => ({ box: h.box, label: 'pull further to take it out' }),
  heldNote = () => status('Kept in its place. Pull further to take it out of its box, or hold Alt while dragging.');

function drawGuides(list) {
  const g = $('guides');
  if (!g) return;
  if (!list || !list.length) {
    g.innerHTML = '';
    g.style.display = 'none';
    A.guidesShown = null;
    return;
  }
  const host = $('host'), X = v => host.offsetLeft + v * A.scale, Y = v => host.offsetTop + v * A.scale;
  let h = '';
  const line = (x1, y1, x2, y2) => {
    h += '<line class="gh" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 +
      '"/><line class="gl" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"/>';
  };
  const st = $('stage'), SW = st.clientWidth, SH = st.clientHeight;
  const R = A.sel && frameToStage(A.sel.getBoundingClientRect());
  const lab = (x, y, t) => {
    const w = 16 + t.length * 7.5,
      fit = (a, b) => [Math.max(4, Math.min(a, SW - w - 8)), Math.max(4, Math.min(b, SH - 30))],
      hit = ([a, b]) => R && a < R.x + R.w + 10 && a + w > R.x - 10 && b < R.y + R.h + 10 && b + 22 > R.y - 10;
    let q = fit(x + 4, y + 4);
    if (hit(q))
      q = [fit(x + 4, R.y - 34), fit(x + 4, R.y + R.h + 12), fit(R.x - w - 14, y),
        fit(R.x + R.w + 14, y)].find(v => !hit(v)) || q;
    x = q[0];
    y = q[1];
    h += '<foreignObject x="' + x + '" y="' + y + '" width="' + Math.ceil(w + 24) +
      '" height="26"><span xmlns="http://www.w3.org/1999/xhtml" class="glab">' + escHtml(t) + '</span></foreignObject>';
  };
  for (const q of list) {
    if (q.box) {
      const [l, t, r, b] = [X(q.box.left), Y(q.box.top), X(q.box.right), Y(q.box.bottom)];
      line(l, t, r, t);
      line(r, t, r, b);
      line(r, b, l, b);
      line(l, b, l, t);
      lab(l, t - 30, q.label);
    }
    else if (q.gap) {
      const [l, t, w, hh] = q.at;
      const mid = q.horiz ? Y(t + hh / 2) : X(l + w / 2);
      const pairs = q.horiz ? (q.b.l >= l + w ? [[q.a.r, l], [l + w, q.b.l]] : [[q.a.r, q.b.l], [q.b.r, l]])
        : (q.b.t >= t + hh ? [[q.a.b, t], [t + hh, q.b.t]] : [[q.a.b, q.b.t], [q.b.b, t]]);
      for (const [a, b] of pairs)
        if (q.horiz) line(X(a), mid, X(b), mid); else line(mid, Y(a), mid, Y(b));
      lab(q.horiz ? X(pairs[1][0]) : mid, q.horiz ? mid : Y(pairs[1][0]), q.label);
    } else if (q.axis === 'x') { line(X(q.v), Y(q.from), X(q.v), Y(q.to)); lab(X(q.v), Y(q.from), q.label); }
    else {
      line(X(q.from), Y(q.v), X(q.to), Y(q.v));
      lab(X(q.to), Y(q.v) - 26, q.label);
    }
  }
  g.innerHTML = h;
  g.style.display = 'block';
  A.guidesShown = list.map(q => q.label);
}

function act(label, fn, live) {
  if (LO) LO.clear();
  const n0 = A.S.history.length;
  let r;
  try { r = fn(); } catch (e) {
    const k = A.S.history.length - n0;
    for (let i = 0; i < k; i++) A.S.undo();
    throw e;
  }
  const n = A.S.history.length - n0;
  if (n > 0) {
    const sl = slideIndexOf(A.sel);
    A.hist.push(Object.assign({
      label,
      n,
      undo: live.undo,
      redo: live.redo,
      slide: sl,
      slideTok: (A.slides[sl] || {}).tok ,
      gen: A.gen
    }, live.x));
    A.redo = [];
    thumbRefresh(sl, 'after an edit');
  }
  A.editSeq = (A.editSeq || 0) + 1;
  refresh();
  renderChatContext();
  return { r, n };
}

function undo(now) {
  queueMicrotask(dropGone);
  commitText();
  if (slideWork() && now !== NOW && (A.jobs.length || A.jobBusy)) return later(() => undo(NOW));
  const h = A.hist.pop();
  if (h) A.editSeq = (A.editSeq || 0) + 1;
  if (!h) {
    if (A.bakedThis && A.S) {
      status('Nothing to undo: your edits are baked into the file.' + backupWords());
    }
    return;
  }
  const j = jumpFor(h);
  for (let i = 0; i < h.n; i++) A.S.undo();
  A.redo.push(h);
  if (h.gen !== A.gen || A.drawLoop) {
    if (h.slideOp) railPreview(h.back);
    return redraw(h.back != null ? h.back : j != null ? j : A.cur, 'Undone' + onSl(j) + ': ' + h.label);
  }
  h.undo();
  if (X2) X2.sync();
  status('Undone: ' + h.label);
  refresh();
  renderChatContext();
  drawSel();
  tilesAfter(h, 'after undo');
  if (j != null) jumpTo(j, 'Undone', h);
}

function tilesAfter(h, why) {
  if (h.allTiles && A.det) {
    for (let i = 0; i < (A.det.count || 0); i++) thumbRefresh(i, why, i === A.cur ? 250 : 600);
  } else
    thumbRefresh(h.slide, why);
}

function redo(now) {
  queueMicrotask(dropGone);
  commitText();
  if (slideWork() && now !== NOW && (A.jobs.length || A.jobBusy)) return later(() => redo(NOW));
  const h = A.redo.pop();
  if (!h) return;
  A.editSeq = (A.editSeq || 0) + 1;
  const j = jumpFor(h);
  for (let i = 0; i < h.n; i++) A.S.redo();
  A.hist.push(h);
  if (h.gen !== A.gen || A.drawLoop) {
    if (h.slideOp) railPreview(h.to);
    return redraw(h.to != null ? h.to : j != null ? j : A.cur, 'Redone' + onSl(j) + ': ' + h.label);
  }
  h.redo();
  if (X2) X2.sync();
  status('Redone: ' + h.label);
  refresh();
  renderChatContext();
  drawSel();
  tilesAfter(h, 'after redo');
  if (j != null) jumpTo(j, 'Redone', h);
}

function jumpFor(h) {
  if (!h || h.slideOp || !h.slideTok || !A.det || !A.det.count || A.det.mode === 'headings')
    return null;
  const i = A.slides.findIndex(x => x.tok === h.slideTok);
  return i >= 0 && i !== A.cur ? i : null;
}

function onSl(j) { return j != null ? ' on slide ' + (j + 1) : ''; }

async function jumpTo(j, verb, h) {
  A.jumping = (A.jumping || 0) + 1;
  try { await goSlide(j); } finally { A.jumping--; }
  if (A.cur === j) status(verb + ' on slide ' + (j + 1) + ': ' + h.label + '.');
}

function styleLive(el) {
  const before = el.getAttribute('style');
  return { before, done: () => {
    const after = el.getAttribute('style');
    return { undo: () => restoreStyle(el, before), redo: () => restoreStyle(el, after) };
  } };
}

function refusal(e, el, what) {
  const script = e && (e.code === 'NO_SOURCE_NODE' || e.code === 'CLONE');
  const msg = e.code === 'CLONE' ? 'This element is one of several copies made from one template, so ' + what +
    ' it here would change all of them. Ask AI.' : script
    ? 'This part is made by the deck\'s script while the deck runs, so the file holds nothing here to change. Ask AI.'
    : (e.message || String(e));
  status(msg, 'warn', [['Ask AI', () => handOff(el, what)]]);
  A.lastReport = { refused: true, reason: msg, code: e.code || null };
  return { refused: true, reason: msg };
}

function needSel() {
  if (!A.sel) { status('Select an element first (click it).', 'warn'); return false; }
  return true;
}

function track(el) {
  try {
    const s = P.sourceOf(A.S, el);
    if (s.kind !== 'source' || s.scope || s.clone || A.geo.has(s.id)) return;
    const orig = {};
    for (const p of GEO_PROPS) orig[p] = A.S.curStyle(s.id, p, '');
    A.geo.set(s.id, { el, id: s.id, props: new Set(), orig });
  } catch (e) { hush('track a part (made by a script?)', e); }
}

const GEO_PROPS = ['translate', 'width', 'height', 'left', 'top', 'margin-left', 'margin-top', 'rotate'];

function addProps(el, decls) {
  try {
    const s = P.sourceOf(A.S, el), g = s.kind === 'source' && A.geo.get(s.id);
    if (g)
      for (const d of decls || []) {
        const p = d.split(':')[0];
        if (/^(translate|width|height|left|top|margin-left|margin-top|rotate)$/.test(p)) g.props.add(p);
      }
  } catch (e) { hush('track a part (made by a script?)', e); }
}

function doMove(el, Dx, Dy) {
  if (FX && FX.owns(el)) return FX.moveNew(el, Dx, Dy);
  if (X2 && X2.owns(el)) return X2.moveNew(el, Dx, Dy);
  track(el);
  const L = styleLive(el);
  let res;
  try {
    res = act('move', () => {
      const r = Mover.move(A.S, el, Dx, Dy, 'translate');
      unZero(el);
      return r;
    }, { undo() { }, redo() { } });
  }
    catch (e) { restoreStyle(el, L.before); return refusal(e, el, 'moving'); }
  const h = A.hist[A.hist.length - 1];
  if (res.n && h) Object.assign(h, L.done());
  addProps(el, res.r.decls);
  const b = el.getBoundingClientRect(), cs = curSlideEl(), sr = cs && cs.isConnected ? cs.getBoundingClientRect()
    : { left: 0, top: 0, right: FRAME_W, bottom: FRAME_H }, off = b.right < sr.left + 4 || b.left > sr.right - 4 ||
    b.bottom < sr.top + 4 || b.top > sr.bottom - 4;
  if (res.n && h) ownCheck(el, 'moving', h, res.r.decls);
  status((res.r.svg ? 'Moved by ' + Math.round(Dx) + ', ' + Math.round(Dy) + ' px (' + res.r.logical.join(', ') +
      ' inside the drawing).' : 'Moved by ' + res.r.logical.join(', ') + ' px.' ) +
      (off ? ' It is now off the slide, so it cannot be seen or clicked there: Ctrl+Z brings it back.' : ''), off
      ? 'warn' : '');
  drawSel();
  return res.r;
}

function doRotate(el, deg) {
  if (FX && FX.owns(el)) {
    status('A new text box turns after Bake: press Bake first, then rotate it.', 'warn');
    return { refused: true };
  }
  if (X2 && X2.owns(el)) {
    status('A new picture turns after Bake: press Bake first, then rotate it.', 'warn');
    return { refused: true };
  }
  track(el);
  const L = styleLive(el);
  let res;
  try {
    res = act('rotate', () => {
      const r = Mover.rotate(A.S, el, deg);
      unRot(el);
      return r;
    }, { undo() { }, redo() { } });
  }
    catch (e) { restoreStyle(el, L.before); return refusal(e, el, 'rotating'); }
  const h = A.hist[A.hist.length - 1];
  if (res.n && h) Object.assign(h, L.done());
  addProps(el, res.r.decls);
  status(res.n ? 'Rotated to ' + res.r.deg + '\u00b0 (from ' + res.r.from +
      '\u00b0). Shift while turning keeps to 15\u00b0 steps.' : 'Same angle as before: nothing changed.');
  drawSel();
  return res.r;
}

function unRot(el) {
  try {
    const s = P.sourceOf(A.S, el);
    if (s.kind !== 'source') return;
    const sc = s.scope || '', g = A.geo.get(s.id);
    const v = A.S.curStyle(s.id, 'rotate', sc), orig = g ? g.orig.rotate : null;
    if (v == null) return;
    if ((/^0(deg)?$/.test(v.trim()) && orig == null) ||
        v === orig) { A.S._set(sc + 'style:' + s.id + ':rotate', undefined, 'style'); }
  } catch (e) { hush('rotate: clear the live rotate', e); }
}

function unZero(el) {
  try {
    const s = P.sourceOf(A.S, el);
    if (s.kind !== 'source') return;
    const sc = s.scope || '', g = A.geo.get(s.id);
    const v = A.S.curStyle(s.id, 'translate', sc), orig = g ? g.orig.translate : null;
    if (v == null) return;
    const zero = /^0(px)?(\s+0(px)?){0,2}$/.test(v.trim());
    if ((zero && orig == null) || v === orig)
      A.S._set(sc + 'style:' + s.id + ':translate', undefined, 'style');
  } catch (e) { hush('move: clear the live translate', e); }
}

function doResize(el, Dw, Dh, axes) {
  if (FX && FX.owns(el)) return FX.resizeNew(el, Dw, Dh, axes);
  if (X2 && X2.owns(el)) return X2.resizeNew(el, Dw, Dh, axes);
  track(el);
  const L = styleLive(el);
  let res;
  try {
    res = act('resize', () => Mover.resize(A.S, el, Dw, Dh, 'size', axes), { undo() { }, redo() { } });
  }
    catch (e) { restoreStyle(el, L.before); return refusal(e, el, 'resizing'); }
  const h = A.hist[A.hist.length - 1];
  if (res.n && h) Object.assign(h, L.done());
  addProps(el, res.r.decls);
  if (res.n && h) ownCheck(el, 'resizing', h, res.r.decls);
  try { A.win.dispatchEvent(new A.win.Event('resize')); } catch (e) { }
  status('Resized' + (res.r.notes.length ? ' (' + res.r.notes.join('; ') + ')' : '') + '.');
  drawSel();
  return res.r;
}

const scalesText = el => partWord(el) === 'text' && !Mover.isSvgChild(el) &&
  !/^(td|th|tr|input|select|textarea)$/i.test(el.tagName) && !!el.textContent.trim() && !Mover.has3D(el);

function pastEdge(el) {
  try {
    const s = curSlideEl();
    if (!s || !s.contains(el) || A.det.page || A.det.mode === 'headings') return '';
    const a = el.getBoundingClientRect(), b = s.getBoundingClientRect(), t = 3;
    return b.width > 50 && (a.right > b.right + t || a.bottom > b.bottom + t || a.left < b.left - t ||
        a.top < b.top - t) ? ' It runs past the edge of the slide.' : '';
  } catch (e) { return ''; }
}

function doScaleText(el, pl) {
  const px = v => Math.round(v * 10) / 10, same = Math.abs(pl.f - 1) < 0.002,
    words = r => (same ? 'Box resized; the text is still ' + px(r.from) + ' px and wraps to fit.'
        : 'Text resized from ' + px(r.from) + ' to ' + px(r.to) + ' px.');
  if (FX && FX.owns(el)) {
    FX.scaleNew(el, pl);
    const pe = pastEdge(el);
    status(words(pl) + pe, pe ? 'warn' : '');
    drawSel();
    return pl;
  }
  track(el);
  const all = [el, ...el.querySelectorAll('*')], b0 = all.map(e => e.getAttribute('style')),
    back = v => () => all.forEach((e, i) => restoreStyle(e, v[i]));
  let res;
  try {
    res = act(same ? 'resize' : 'resize text', () => Mover.scaleText(A.S, el, pl), { undo() { }, redo() { } });
  } catch (e) {
    back(b0)();
    drawSel();
    return refusal(e, el, 'resizing');
  }
  const h = A.hist[A.hist.length - 1];
  if (res.n && h) {
    Object.assign(h, { undo: back(b0), redo: back(all.map(e => e.getAttribute('style'))) });
    ownCheck(el, 'resizing', h, res.r.decls);
  }
  addProps(el, res.r.decls);
  try { A.win.dispatchEvent(new A.win.Event('resize')); } catch (e) { }
  const pe = pastEdge(el);
  status(words(res.r) + pe + (res.r.notes.length ? ' (' + [...new Set(res.r.notes)].join('; ') + ')' : ''), pe
      ? 'warn' : '');
  drawSel();
  return res.r;
}

function ownCheck(el, what, h, decls) {
  let want = [];
  try {
    const ps = new Set((decls || []).map(d => String(d).split(':')[0].trim()).filter(Boolean));
    want = [...ps].map(p => [p, el.style.getPropertyValue(p)]).filter(x => x[1]);
  } catch (e) { return; }
  if (!want.length) return;
  const g = A.gen;
  let n = 0;
  h.ownWant = want;
  const look = () => {
    if (g !== A.gen || !el.isConnected || A.hist[A.hist.length - 1] !== h || A.baking) return;
    if (A.cancelDrag || A.drag) { setTimeout(look, 300); return; }
    const lost = h.ownWant.filter(([p, v]) => el.style.getPropertyValue(p) !== v);
    if (!lost.length) { if (++n < 3) setTimeout(look, 300); return; }
    const x = undo();
    Promise.resolve(x).then(() => {
      if (A.redo[A.redo.length - 1] === h) A.redo.pop();
      const msg = 'Not ' + (what === 'moving' ? 'moved' : 'resized') + ': the deck\'s script sets this part\'s ' +
        lost.map(z => z[0]).join(' and ') +
        ' itself (it is animated), so the change would be lost in the saved deck. Ask AI to change it in the script.';
      status(msg, 'warn', [['Ask AI',
        () => handOff(el, what + ' this part (the deck\'s script keeps setting its ' +
            lost.map(z => z[0]).join(', ') + ')')]]);
      A.lastReport = { refused: true, reason: msg, code: 'SCRIPT_STYLE', lost: lost.map(z => z[0]) };
      drawSel();
    });
  };
  setTimeout(look, 200);
}

function nudge(dx, dy) {
  if (FX && FX.multiN() > 1) return FX.nudgeMulti(dx, dy);
  if (!needSel()) return;
  const el = A.sel, p = A.hist[A.hist.length - 1], k = A.hist.length, svg = Mover.isSvgChild(el), sc = svg ? null
    : Mover.scaleOf(el);
  const r = svg ? doMove(el, dx, dy) : doMove(el, dx * sc.sx, dy * sc.sy);
  const h = A.hist[k];
  if (h && A.hist.length === k + 1) {
    h.nudge = el;
    if (p && p.nudge === el) {
      A.hist.pop();
      p.n += h.n;
      p.redo = h.redo;
      if (p.ownWant) p.ownWant = p.ownWant.map(([q]) => [q, el.style.getPropertyValue(q)]);
      refresh();
      renderChatContext();
    }
  }
  return r;
}

function targetOf(el) {
  const s = P.sourceOf(A.S, el);
  if (s.kind !== 'source') {
    const e = new Error('no source');
    e.code = 'NO_SOURCE_NODE';
    throw e;
  }
  if (s.clone) {
    const e = new Error('clone');
    e.code = 'CLONE';
    throw e;
  }
  if (A.S.node(s.id).implied) {
    const e = new Error('This element was added by the browser while repairing the markup; there is no tag for it in the file.');
    e.code = 'NO_SOURCE_NODE';
    throw e;
  }
  return s;
}

function scriptCode() {
  if (A.codeFor === A.doc) return A.code;
  let t = '';
  try {
    for (const x of A.doc.querySelectorAll('script'))
      if (!x.src && !/json|template|text\/(plain|html)|x-ds/.test(x.type || ''))
        t += x.textContent + '\n';
    for (const x of A.doc.querySelectorAll('*'))
      for (const a of x.attributes) if (/^on/.test(a.name)) t += a.value + '\n';
  } catch (e) { }
  A.codeFor = A.doc;
  return (A.code = t);
}

function usesTip(list) {
  if (list && list.length)
    $('status').title = 'The deck\'s script finds this part by ' + list.slice(0, 4).join(', ') + '.';
}

function plainUses(list) {
  const w = u => /^a <(input|select|textarea|button|form)>$/.test(u) ? 'a form field'
    : /^a <(audio|video)>$/.test(u) ? 'a sound or video' : u === 'a <iframe>' ? 'an embedded page'
    : u === 'a <canvas>' ? 'a drawing' : 'a part the deck\'s script uses';
  return [...new Set(list.map(w))].join(' and ');
}

function scriptUses(el) {
  const code = scriptCode(), hits = [];
  if (!code) return hits;
  const q = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const e of [el, ...el.querySelectorAll('[id],[class]')]) {
    if (hits.length > 3) break;
    if (e.id && new RegExp('([\'"`])' + q(e.id) + '\\1|[\'"`][^\'"`\\n]*#' + q(e.id) + '(?![\\w-])|' +
        (/^[A-Za-z_$][\w$]*$/.test(e.id) ? '(^|[^\\w$.])' + q(e.id) + '\\s*\\.\\s*[a-zA-Z]' : '$^')).test(code))
      hits.push('#' + e.id);
    for (const c of e.classList || []) {
      if (/^ds-/.test(c) || hits.includes('.' + c)) continue;
      if (!new RegExp('[\'"`][^\'"`\\n]*\\.' + q(c) + '(?![\\w-])|ClassName\\(\\s*[\'"`]' + q(c) + '[\'"`]').test(code))
        continue;
      let outside = false;
      for (const o of A.doc.getElementsByClassName(c)) if (!el.contains(o)) { outside = true; break; }
      if (!outside) hits.push('.' + c);
    }
  }
  return [...new Set(hits)];
}

function slidesIn(el) {
  const r = finderRes();
  if (!el || !r || !r.slides || !A.det || A.det.mode === 'headings' || A.det.page) return [0, false];
  const sl = r.slides.filter(x => x && (x === el || el.contains(x)));
  return [sl.length, sl.includes(el)];
}

async function deleteAnyway(el) {
  const k = A.hist.length;
  doDelete(true);
  if (A.hist.length !== k + 1) return;
  const h = A.hist[k];
  let why = null;
  let ran = false;
  A.guardSkipped = false;
  A.lastGuard = null;
  try {
    why = await bakeGuard(P.applyPatchesToText(A.S.text, A.S.patches()));
    ran = !A.guardSkipped && !!A.lastGuard && A.lastGuard.saved.n >= 0;
  } catch (e) { why = null; hush('delete anyway', e); } finally { busy(''); }
  if (!why || A.hist[A.hist.length - 1] !== h) {
    if (!why)
      status(ran ? 'Deleted. The deck still runs without it (checked). Undo with Ctrl+Z.'
          : 'Deleted, but LastPixel could not check that the deck still runs without it' +
          (A.guardSkipped ? ' (the deck is over 30 MB)' : '') + '. Bake checks again; undo with Ctrl+Z.', ran ? ''
          : 'warn');
    return;
  }
  await undo();
  if (A.redo[A.redo.length - 1] === h) A.redo.pop();
  const msg = 'Not deleted: ' + why.replace(/^with these edits /, 'without this part ') +
    '. Ask AI to remove it safely.';
  status(msg, 'warn', [['Ask AI', () => handOff(el, 'deleting (the deck\'s script needs it)')]]);
  A.lastReport = { refused: true, reason: msg, code: 'SCRIPT_NEEDS' };
}

function doDelete(force) {
  if (FX && FX.multiN() > 1) return FX.deleteMulti();
  if (LO && LO.cur()) return LO.remove();
  if (FX && FX.owns(A.sel)) return FX.deleteNew(A.sel);
  if (X2 && X2.owns(A.sel)) return X2.deleteNew(A.sel);
  if (!needSel()) return;
  const el = A.sel;
  let s;
  try { s = targetOf(el); } catch (e) { return refusal(e, el, 'deleting'); }
  const [nSl, isSlide] = slidesIn(el), su = nSl ? scriptUses(el) : [];
  if (nSl && (!isSlide || su.length)) {
    const msg = !isSlide ? 'Not deleted: this part holds ' + (nSl > 1 ? nSl + ' slides' : 'a slide') +
      ', so deleting it would break the deck. To remove a slide, click empty space on that slide, or ask AI.'
      : 'Not deleted: the deck\'s script needs a part of this slide. Without it the deck would stop working. Ask AI to remove this slide safely.';
    status(msg, 'warn', [['Ask AI',
      () => handOff(el, isSlide ? 'deleting (the deck\'s script uses ' + su.join(', ') + ')' : 'deleting')]]);
    usesTip(su);
    A.lastReport = { refused: true, reason: msg, code: isSlide ? 'SLIDE_SCRIPT' : 'HOLDS_SLIDES', uses: su };
    return { refused: true, reason: msg, uses: su };
  }
  if (isSlide) {
    const k = (slideEls() || []).indexOf(el);
    if (k >= 0) return slideDelete([k]);
  }
  const uses = force === true ? [] : scriptUses(el);
  if (uses.length) {
    const msg = 'Not deleted yet: the deck\'s script uses this part, so after Bake that script would stop working. Ask AI to remove it safely, or delete it anyway.';
    status(msg, 'warn', [['Ask AI',
      () => handOff(el, 'deleting (the deck\'s script uses ' + uses.join(', ') + ')')],
      ['Delete anyway', () => { select(el); deleteAnyway(el); }]]);
    usesTip(uses);
    A.lastReport = { refused: true, reason: msg, code: 'SCRIPT_USES', uses };
    return { refused: true, reason: msg, uses };
  }
  const parent = el.parentNode, next = el.nextSibling;
  const r = act('delete', () => A.S.deleteElement(s.id, s.scope),
    { undo: () => parent.insertBefore(el, next), redo: () => el.remove() });
  if (r.n && isSlide) A.hist[A.hist.length - 1].slideDel = 1;
  el.remove();
  select(null);
  status(isSlide ? 'Slide deleted. It goes from the rail when you bake. Undo with Ctrl+Z.'
      : 'Deleted. Undo with Ctrl+Z.');
}

function doDuplicate(force) {
  if (GR && A.fx && A.fx.multi && A.fx.multi.length > 1) return GR.duplicate();
  if (FX && FX.owns(A.sel)) {
    status('A new text box can be copied after Bake: press Bake first.', 'warn');
    return { refused: true };
  }
  if (X2 && X2.owns(A.sel)) {
    status('A new picture can be copied after Bake: press Bake first.', 'warn');
    return { refused: true };
  }
  if (!needSel()) return;
  const el = A.sel;
  let s;
  try { s = targetOf(el); } catch (e) { return refusal(e, el, 'duplicating'); }
  {
    const [nSl, isSl] = slidesIn(el), k = isSl ? (slideEls() || []).indexOf(el) : -1;
    if (k >= 0) return slideDuplicate(k);
    if (nSl) {
      const msg = 'Not duplicated: this part holds ' + (nSl > 1 ? nSl + ' slides' : 'a slide') +
        '. To copy a slide, use Duplicate slide in the slide list (right-click a slide), or ask AI.';
      status(msg, 'warn', [['Ask AI', () => handOff(el, 'duplicating')]]);
      A.lastReport = { refused: true, reason: msg, code: 'HOLDS_SLIDES' };
      return A.lastReport;
    }
  }
  const uses = force === true ? [] : scriptUses(el),
    ids = [el, ...el.querySelectorAll('[id]')].filter(x => x.id).map(x => '#' + x.id);
  if (uses.length) {
    const msg = 'Not duplicated yet: the deck\'s script uses this part, so the copy would not work' +
      (ids.length ? ' and two parts would have the same name' : '') +
      '. Ask AI to add a working copy, or duplicate it anyway.';
    status(msg, 'warn', [['Ask AI',
      () => handOff(el, 'duplicating (the deck\'s script uses ' + uses.join(', ') + ')')],
      ['Duplicate anyway', () => { select(el); doDuplicate(true); }]]);
    usesTip(uses);
    A.lastReport = { refused: true, reason: msg, code: 'SCRIPT_USES', uses };
    return { refused: true, reason: msg, uses };
  }
  let cs;
  const clone = el.cloneNode(true);
  act('duplicate', () => { cs = A.S.duplicateElement(s.id, s.scope); },
    { undo: () => clone.remove(), redo: () => el.after(clone) });
  for (const x of [clone, ...clone.querySelectorAll('[' + P.STAMP + ']')])
    if (x.hasAttribute(P.STAMP)) x.setAttribute(P.SCOPE_ATTR, cs);
  el.after(clone);
  select(clone);
  let up = 0;
  try {
    const sl = curSlideEl(), sr = sl && sl.getBoundingClientRect(), cr = clone.getBoundingClientRect();
    if (sr && cr.height && cr.bottom > sr.bottom - 2 && cr.height < sr.height - 24)
      up = Math.round(Math.min(cr.bottom - sr.bottom + 16, cr.top - sr.top - 8));
  } catch (e) { }
  if (up > 0) {
    const hd = A.hist[A.hist.length - 1], k = A.hist.length;
    const r = doMove(clone, 0, -up);
    if (r && !r.refused && A.hist.length === k + 1 && hd) {
      const hm = A.hist.pop(), u0 = hd.undo, r0 = hd.redo;
      hd.n += hm.n;
      hd.undo = () => { hm.undo(); u0(); };
      hd.redo = () => { r0(); hm.redo(); };
    } else
      up = 0;
    select(clone);
  }
  status('Duplicated. The copy is selected' + (up > 0 ? ' and moved up onto the slide' : '') +
      ': drag it where you want it.' +
      (ids.length ? ' It has the same name as the original; the deck\'s script does not use that name.' : ''));
  return cs;
}

function pickImage() {
  if (!needSel()) return;
  if (X2 && (X2.owns(A.sel) || A.sel.tagName === 'IMG')) return X2.pickFile(A.sel);
  if (A.sel.tagName !== 'IMG') {
    status('Select an image (<img>) first. Background images and SVG images: ask AI.', 'warn',
      [['Ask AI', () => handOff(A.sel, 'replacing the image of')]]);
    return;
  }
  $('inImg').click();
}

function replaceImage(el, dataUrl) {
  let s;
  try { s = targetOf(el); } catch (e) { return refusal(e, el, 'changing the image of'); }
  const before = { src: el.getAttribute('src'), srcset: el.getAttribute('srcset') };
  act('replace image', () => {
    A.S.setImageSrc(s.id, dataUrl, s.scope);
    if (el.hasAttribute('srcset') || A.S.node(s.id).attrVals.srcset != null)
      A.S.setAttr(s.id, 'srcset', null, s.scope);
  },
    { undo: () => {
      el.setAttribute('src', before.src);
      if (before.srcset != null) el.setAttribute('srcset', before.srcset);
    }, redo: () => { el.setAttribute('src', dataUrl); el.removeAttribute('srcset'); } });
  el.setAttribute('src', dataUrl);
  el.removeAttribute('srcset');
  status('Image replaced (' + Math.round(dataUrl.length / 1024) + ' KB inlined).');
}

function selectParent() {
  if (!A.sel) return;
  if (LO && LO.cur()) return select(A.sel);
  const p = A.sel.parentElement;
  if (p && p !== A.doc.body && p !== A.doc.documentElement) select(p);
}

function slideTok(el) {
  try {
    const s = P.sourceOf(A.S, el);
    if (s.kind !== 'source' || s.clone || A.S.node(s.id).implied) return null;
    return !s.scope ? 'n' + s.id : /^c\d+\/$/.test(s.scope) ? s.scope.slice(0, -1) : null;
  } catch (e) { return null; }
}

function slideEls() {
  const r = finderRes();
  return r && r.slides && A.det && A.det.count === r.slides.length ? r.slides.slice() : null;
}
function slideToks() {
  const els = slideEls();
  if (!els) return null;
  const t = els.map(slideTok);
  return t.every(Boolean) && new Set(t).size === t.length ? t : null;
}

function orderBlock() {
  const d = A.det, els = slideEls();
  if (!d || !els || d.mode === 'headings')
    return 'LastPixel splits this document at its headings, so a slide has no box of its own to move';
  if (!slideToks())
    return 'some slides are made by the deck\'s script, so the file has no tag to move for them';
  if (/impress/.test((d.via || '') + ' ' + ((d.nav && d.nav.detail) || '')) ||
      els.some(e => e.hasAttribute('data-x') || e.hasAttribute('data-y') || e.hasAttribute('data-rotate')))
    return 'this deck places each slide by its own coordinates (impress.js style), not by its order in the file';
  if (els.some(e => e.parentNode !== els[0].parentNode))
    return 'the slides sit in different groups (for example vertical stacks), so their order is not one list in the file';
  for (let i = 1; i < els.length; i++)
    if (!(els[i - 1].compareDocumentPosition(els[i]) & 4))
      return 'the deck shows its slides in another order than the file has them';
  if (els.some(e => /\bdata-(order|index|position|step)\b/.test(e.getAttribute('data-ds') != null
      ? [...e.attributes].map(a => a.name).join(' ') : '')))
    return 'the slides carry their own order numbers (data-order or similar)';
  const ids = els.map(e => e.id).filter(Boolean), code = scriptCode();
  if (ids.length >= 2 && new RegExp('\\[[^\\]]*([\'"`])(' +
      ids.map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\1[^\\]]*([\'"`])(' +
      ids.map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\3').test(code))
    return 'the deck\'s script lists the slides by name in its own order';
  return null;
}

function timingBlock() {
  if (!A.S) return null;
  if (A.timeFor === A.S.text) return A.timeWhy;
  A.timeFor = A.S.text;
  let why = null;
  const code = scriptCode(), media = !!(A.doc && A.doc.querySelector('audio,video'));
  if (/\sdata-(?:cue|cues|cue-[\w-]+|start-time|time-start)\s*=/i.test(A.S.text))
    why = 'its slides carry cue points (data-cue) that tie each slide to a time in the sound track';
  else if (media && /\.currentTime\s*=(?!=)\s*(?!0\s*[;,)}\n]|0$)|fastSeek\s*\(|addCue\s*\(|oncuechange|['"`]cuechange['"`]/.test(
    code))
    why = 'its script moves the sound or video to a time for each slide';
  else if (/chapters\s*[:=]\s*\[\s*\[\s*[\d.]+\s*,/.test(code + A.S.text))
    why = 'its script runs a timeline with chapters that point at times in the deck';
  return (A.timeWhy = why);
}

function timingRefuse(el, verb, what) {
  const why = timingBlock();
  if (!why) return null;
  const msg = 'Not ' + verb + ': ' + why +
    ', so the deck\'s timing would no longer match its slides after this change. Ask AI to change the slides and the times together.';
  status(msg, 'warn', [['Ask AI', () => handOff(el, what + ' (' + why + '; the times must change with the slides)')]]);
  A.lastReport = { refused: true, reason: msg, code: 'SLIDE_TIMING' };
  return A.lastReport;
}

function slideLinks() {
  if (A.linksFor === A.S.text) return A.links;
  A.linksFor = A.S.text;
  return (A.links = findSlideLinks(A.S.text, A.fileCount || 0));
}

function slideMapWords() {
  const toks = slideToks() || [], o = A.origToks || [], w = [], at = new Map(toks.map((t, i) => [t, i]));
  o.forEach((t, i) => {
    const j = at.get(t);
    if (j == null)
      w.push('slide ' + (i + 1) + ' was deleted');
    else if (j !== i) w.push('slide ' + (i + 1) + ' is now slide ' + (j + 1));
  });
  toks.forEach((t, j) => {
    if (t[0] === 'c') {
      const of = A.S.state.get('dup:' + t);
      const k = of ? o.indexOf('n' + of.of) : -1;
      w.push('slide ' + (j + 1) + ' is a new copy' + (k >= 0 ? ' of slide ' + (k + 1) : ''));
    }
  });
  return w;
}

function slideNote() {
  const L = slideLinks(), on = L.length && (A.hist.some(h => h.slideOp) || A.slideKeep);
  if (A.forClaude) {
    if (on)
      A.forClaude.set('slides', 'renumbering the slide links and counters (' + plural(L.length, 'place') + ')');
    else
      A.forClaude.delete('slides');
  }
  if (!on || A.hist.some(h => h.slideOp))
    A.slideReq = on ? 'After my slide changes (' + slideMapWords().join('; ') +
    '), please update the numbers in the deck that point at slides, so every link and counter matches the new order. LastPixel found: ' +
    L.slice(0, 12).map(x => (x.kind === 'counter' ? 'counter "' + x.text + '"' : '`' + x.text + '`') +
        ' at line ' + x.line).join(', ') + (L.length > 12 ? ', and ' + (L.length - 12) + ' more' : '') + '.' +
        (L.some(x => x.kind === 'link')
            ? ' The deck\'s script may count slides from 0: check it before changing a link.' : '') +
            ' Change only those numbers; keep everything else.' : null;
  refresh();
  return on;
}

function askSlides() {
  openChat();
  const ask = $('ask');
  if (A.slideReq) {
    ask.value = A.slideReq;
    A.askAuto = ask.value;
    A.askKey = askKey();
    A.askFor = null;
  }
  renderChatContext();
  ask.focus();
}

const NOW = {};
function slideWork() { return !!(A.drawLoop || A.jobBusy || A.jobs.length); }
function pin(i) {
  const t = (A.slides[i] || {}).tok;
  return () => !t ? i : (slideToksFromState() || A.slides.map(s => s.tok)).indexOf(t);
}

function railKeep(t) {
  const c = t || (A.slides[A.cur] || {}).tok;
  railPreview();
  const k = A.slides.findIndex(s => s.tok === c);
  if (k >= 0) {
    A.viewCur = A.cur = k;
    T.mark(k);
    refresh();
  }
}

function later(fn) {
  return new Promise(res => {
    A.jobs.push(async () => {
      try { res(await fn()); } catch (e) { res({ error: String(e && e.message || e) }); }
    });
    setTimeout(runJobs, 0);
  });
}

async function runJobs() {
  if (A.jobBusy || A.drawLoop) return;
  const j = A.jobs.shift();
  if (!j) {
    if (A.pill) drawPill(false);
    const d = A.redrawDone;
    A.redrawing = A.redrawDone = null;
    d && d();
    coverSync();
    healTiles();
    return;
  }
  A.jobBusy = true;
  try { await j(); } finally { A.jobBusy = false; setTimeout(runJobs, 0); }
}

function healTiles() {
  clearTimeout(A.healT);
  const go = () => { if (!slideWork() && !(A.pendDel && A.pendDel.size)) T.heal(); };
  go();
  A.healT = setTimeout(go, 1500);
}

function redraw(want, msg) {
  const my = A.drawSeq = (A.drawSeq || 0) + 1;
  A.drawWant = { want, msg };
  if (!A.redrawing) A.redrawing = new Promise(r => { A.redrawDone = r; });
  const wait = () => (A.drawnSeq || 0) >= my ? A.drawOk : (A.drawLoop || (A.drawLoop = drawLoop())).then(wait);
  return wait();
}

async function drawLoop() {
  try {
    while ((A.drawnSeq || 0) < A.drawSeq) {
      const s = A.drawSeq, w = A.drawWant;
      A.drawOk = await drawOnce(w.want, w.msg, s);
      A.drawnSeq = s;
    }
  }
    finally {
      A.drawLoop = null;
      A.dsq = null;
      if (A.pill && !A.jobs.length && !A.jobBusy) drawPill(false);
      coverSync();
      setTimeout(runJobs, 0);
    }
}

function drawPill(on) {
  A.pill = on;
  busy(on ? 'Updating the slides...' : '', true);
  if (on) $('rail').setAttribute('aria-busy', 'true'); else $('rail').removeAttribute('aria-busy');
}

async function drawOnce(want, msg, seq) {
  A.drawQuiet = !A.pill;
  const bt = A.pill ? 0 : setTimeout(() => { A.drawQuiet = false; drawPill(true); }, 300);
  const ae = document.activeElement, railFocus = A.railActive || !!(ae && ae.closest && ae.closest('#slides'));
  try {
    await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
    commitText();
    select(null);
    A.railPick = new Set();
    let txt;
    try { txt = P.renderState(A.S); } catch (e) {
      status('Could not draw the slides again: ' + e.message, 'err');
      return false;
    }
    const ordAt = A.S.state.get('ord') || null;
    const reuse = reusableDet(), keep = A.slides.map(x => x.tok), old = T.items.map(it => it.snap);
    A.gen++;
    A.ready = false;
    A.dsq = seq;
    A.ford = ordAt;
    const tm0 = performance.now();
    await loadFrame(txt);
    const tm1 = performance.now();
    for (const g of A.geo.values()) {
      const e = A.doc.querySelector('[' + P.STAMP + '="' + g.id + '"]:not([' + P.SCOPE_ATTR + '])');
      if (e) g.el = e;
    }
    const n = (A.S.state.get('ord') || A.baseToks || slideToksFromState() || []).length;
    const prevNav = A.det && A.det.nav && A.det.nav.method && !/^(pending|none)$/.test(A.det.nav.method) &&
      !A.navPending ? { nav: A.det.nav, confidence: A.det.confidence, reasons: A.det.reasons } : null;
    const items = new Map();
    if (A.rgone) for (const [t, x] of A.rgone) items.set(t, x.it);
    T.items.forEach((it, k) => { const t = keep[k]; if (t) items.set(t, it); });
    A.thumbCarry = { keep, old, items };
    await detectSlides(A.adapter && A.adapterFor === A.name ? A.adapter : undefined, reuse && n
        ? Object.assign({}, reuse, { det: Object.assign({}, reuse.det, { count: n }) }) : null, prevNav);
    A.ready = true;
    const tm2 = performance.now();
    const more = A.drawSeq !== seq;
    if (more) railPreview(A.viewCur);
    refresh();
    slideNote();
    const w2 = A.pendDel && A.pendDel.size ? null : A.drawWant && A.drawWant.want != null ? A.drawWant.want : want;
    const c = Math.max(0, Math.min(w2 == null ? A.cur : w2, (A.det && A.det.count || 1) - 1));
    if (!more && A.det && A.det.count) await goSlide(c, true);
    A.drawTimes = { load: Math.round(tm1 - tm0), find: Math.round(tm2 - tm1), go: Math.round(performance.now() - tm2) };
    if (msg && !more)
      status(msg + (A.slideReq ? ' The deck has slide numbers in links or counters: AI can update them.' : ''), '',
        A.slideReq ? [['Ask AI', askSlides]] : []);
    return true;
  } finally {
    clearTimeout(bt);
    A.drawQuiet = false;
    if (A.drawSeq === seq && A.pill && !A.jobs.length && !A.jobBusy) drawPill(false);
    const f = document.activeElement;
    if (railFocus && (!f || f === document.body)) {
      const li = $('slides').querySelector('li.cur');
      li && li.focus({ preventScroll: true });
    }
  }
}

function curToks() { return A.S && (A.S.state.get('ord') || A.baseToks) || null; }

function railPreview(cur) {
  const pd = A.pendDel, toks = pd && pd.size ? (curToks() || []).filter(t => !pd.has(t)) : curToks(),
    list = $('slides');
  if (!toks || !toks.length || !T.items.length) return false;
  if (!A.navPending) T.halt();
  const by = new Map(), items = [], slides = [];
  T.items.forEach((it, k) => {
    const t = A.slides[k] && A.slides[k].tok;
    if (t && !by.has(t)) by.set(t, { it, s: A.slides[k] });
  });
  const all = new Map(by);
  const gone = A.rgone || (A.rgone = new Map());
  for (const t of toks) {
    let x = by.get(t) || gone.get(t);
    if (x) {
      if (gone.get(t) === x && !x.parked) { x.it.painted = null; x.back = 1; }
      x.parked = false;
      by.delete(t);
      gone.delete(t);
      T.io.observe(x.it.li);
    }
    else {
      const d = t[0] === 'c' && A.S.state.get('dup:' + t), o = d && all.get('n' + d.of),
        li = (o || all.values().next().value).it.li.cloneNode(true);
      for (const f of li.querySelectorAll('iframe')) f.remove();
      li.querySelector('.thumb').classList.remove('ready');
      li.classList.remove('cur', 'want', 'pick', 'drag');
      li.addEventListener('click', e => T.ui.onGo(+li.dataset.i, e));
      x = { it: { li, snap: null, frame: null, painted: null, visible: true, why: '' },
        s: { label: o ? o.s.label : 'Copy', tok: t } };
    }
    items.push(x.it);
    slides.push(x.s);
  }
  for (const [t, x] of by) {
    T.io.unobserve(x.it.li);
    x.parked = railPark(x.it.li);
    gone.set(t, x);
  }
  items.forEach((it, j) => {
    it.i = j;
    it.li.dataset.i = j;
    it.li.__it = it;
    it.li.querySelector('.n').textContent = j + 1;
    const ref = list.children[j] || null;
    if (ref !== it.li) {
      try { list.moveBefore(it.li, ref); } catch (e) { list.insertBefore(it.li, ref); }
    }
  });
  T.items = items;
  A.slides = slides;
  items.forEach(it => T.label(it));
  items.forEach(it => {
    if (it.painted === null && it.snap && it.snap.html) { it.visible = true; T.paint(it); }
  });
  A.viewCur = A.cur = Math.max(0, Math.min(cur == null ? A.cur : cur, items.length - 1));
  if (A.det)
    A.det = Object.assign({}, A.det,
      { count: items.length + (pd && pd.size ? (curToks() || []).filter(t => pd.has(t)).length : 0) });
  renderRailHead();
  T.mark(A.cur);
  refresh();
  renderChatContext();
  return true;
}

function coverSync() {
  const c = $('cover');
  if (!c) return;
  const going = !!A.goBusy && performance.now() - A.goBusyAt < 5000, wait = !!A.coverHold &&
    (slideWork() || !!A.navPending);
  const on = !!A.S && (!!(A.pendDel && A.pendDel.size) || wait || (!!A.coverHold && going));
  if (on && A.coverHold && going && !wait && !(A.pendDel && A.pendDel.size)) {
    clearTimeout(A.coverT);
    A.coverT = setTimeout(coverSync, 5050 - (performance.now() - A.goBusyAt));
  }
  if (!on) {
    A.coverHold = false;
    if (A.covered) {
      A.covered = false;
      c.hidden = true;
      c.innerHTML = '';
      c.dataset.tok = '';
      $('stage').removeAttribute('aria-busy');
    }
    return;
  }
  if (!A.covered) {
    A.covered = true;
    select(null);
    c.hidden = false;
    $('stage').setAttribute('aria-busy', 'true');
  }
  const host = $('host'), s = A.scale || 1;
  Object.assign(c.style, {
    left: host.style.left || '0px',
    top: host.style.top || '0px',
    width: Math.round(FRAME_W * s) + 'px',
    height: Math.round(FRAME_H * s) + 'px'
  });
  for (const f of c.querySelectorAll('iframe')) f.style.transform = 'scale(' + s + ')';
  const x = A.slides[A.cur] || {}, it = T.items[A.cur], key = (x.tok || '#' + A.cur) + '|' +
    (it && it.snap ? it.snap.at : '');
  if (c.dataset.tok === key || A.inFinish) return;
  c.dataset.tok = key;
  let html = null;
  try {
    const f = it && it.frame;
    if (f && f.contentDocument && f.contentDocument.documentElement)
      html = '<!DOCTYPE html>' + f.contentDocument.documentElement.outerHTML;
  } catch (e) { }
  if (!html && it && it.snap && it.snap.html) html = it.snap.html;
  const note = c.querySelector('.cnote') ||
    c.appendChild(Object.assign(document.createElement('div'), { className: 'cnote' }));
  note.textContent = 'Slide ' + (A.cur + 1) + ' shows in a moment.';
  if (!html) {
    for (const o of c.querySelectorAll('iframe')) o.remove();
    c.classList.add('plain');
    return;
  }
  const f = document.createElement('iframe');
  f.setAttribute('sandbox', 'allow-same-origin');
  f.setAttribute('aria-hidden', 'true');
  f.tabIndex = -1;
  f.width = FRAME_W;
  f.height = FRAME_H;
  Object.assign(f.style, {
    width: FRAME_W + 'px',
    height: FRAME_H + 'px',
    transform: 'scale(' + s + ')',
    opacity: '0'
  });
  f.onload = () => {
    if (!f.isConnected) return;
    if (c.dataset.tok !== key) { f.remove(); return; }
    f.style.opacity = '1';
    c.classList.remove('plain');
    for (const o of c.querySelectorAll('iframe')) if (o !== f) o.remove();
  };
  f.srcdoc = html;
  c.appendChild(f);
}

function coverSay() {
  status('Wait a moment: the slides are being updated. You can edit again when "Updating the slides..." is gone.');
}

function railPark(li) {
  let h = $('railGone');
  if (!h) {
    h = document.createElement('div');
    h.id = 'railGone';
    h.hidden = true;
    $('slides').after(h);
  }
  try { h.moveBefore(li, null); return true; } catch (e) { li.remove(); return false; }
}

function slideToksFromState() {
  const o = A.S.state.get('ord');
  if (o) return o;
  const t = slideToks();
  return t;
}

function slideBusy() {
  if (!A.ready || A.drawLoop || A.detecting ||
      A.baking) { status('Wait a moment: the slides are being drawn.'); return true; }
  if (!A.det || !A.det.count) { status('No slides found in this deck.', 'warn'); return true; }
  return false;
}

function refusesDelete(el) {
  if (timingBlock()) return true;
  try { targetOf(el); } catch (e) { return true; }
  return scriptUses(el).length > 0;
}

function noteRefusals() {
  const g = A.gen, els = slideEls();
  if (!els || els.length > 200) return;
  const m = A.refTok || (A.refTok = new Map());
  let i = 0;
  const step = () => {
    if (g !== A.gen || A.drawLoop) return;
    const t0 = performance.now();
    for (; i < els.length && performance.now() - t0 < 8; i++) {
      const t = (A.slides[i] || {}).tok;
      if (t && !m.has(t) && els[i]) m.set(t, refusesDelete(els[i]));
    }
    if (i < els.length) setTimeout(step, 0);
  };
  setTimeout(step, 0);
}

const START_MARK = /^(active|current|present|is-active|is-current|shown|visible|show|on|selected)$/;

function startMark(els, list, ops) {
  try {
    const clsOf = s => {
      const k = (s.scope || '') + 'attr:' + s.id + ':class';
      const v = A.S.state.get(k);
      return (v ? (v.remove ? '' : v.value) : (A.S.node(s.id).attrVals.class || '')) || '';
    };
    const marks = new Set();
    ops.forEach(s => clsOf(s).split(/\s+/).filter(c => START_MARK.test(c)).forEach(c => marks.add(c)));
    if (!marks.size) return null;
    const left = els.map((e, i) => i).filter(i => !list.includes(i));
    if (!left.length) return null;
    const tgt = left.map(i => { try { return targetOf(els[i]); } catch (e) { return null; } });
    if (tgt.some(t => !t)) return null;
    const add = [...marks].filter(m => !tgt.some(t => clsOf(t).split(/\s+/).includes(m)));
    if (!add.length) return null;
    const first = tgt[0], cur = clsOf(first).trim();
    return { id: first.id, scope: first.scope || '', cls: (cur ? cur + ' ' : '') + add.join(' '), add };
  } catch (e) { hush('start mark', e); return null; }
}

async function slideDelete(list, now) {
  if (A.det && A.det.page) {
    status('This page has no slides to delete, copy or move: it is shown as one page. Edit its parts on the canvas.');
    return { refused: 'one page' };
  }
  commitText();
  if (slideWork() && now !== NOW) {
    const L = list == null ? [A.cur] : list, r = L.map(pin),
      ts = L.map(i => (A.slides[i] || {}).tok).filter(Boolean), pd = A.pendDel || (A.pendDel = new Set()),
      was = (A.slides[A.cur] || {}).tok;
    const willRefuse = () => L.some(i => {
      const t = (A.slides[i] || {}).tok;
      if (t && A.refTok && A.refTok.has(t)) return A.refTok.get(t);
      try {
        const els = A.drawLoop ? null : slideEls(), el = els && els[frameIdx(i)];
        return !!el && refusesDelete(el);
      } catch (e) { return false; }
    });
    if (ts.length && ts.length < A.slides.length && !willRefuse()) {
      select(null);
      ts.forEach(t => pd.add(t));
      if (A.drawWant) A.drawWant.want = null;
      railPreview(Math.min(...L));
      A.coverHold = true;
      coverSync();
      status(ts.length > 1 ? ts.length + ' slides will be deleted in a moment.'
          : 'The slide will be deleted in a moment.');
    } else if (ts.length && ts.length < A.slides.length) {
      select(null);
      A.coverHold = true;
      coverSync();
      status('The Delete waits for the slides to be drawn.');
    }
    return later(async () => {
      ts.forEach(t => pd.delete(t));
      railKeep();
      const res = await slideDelete(r.map(f => f()).filter(i => i >= 0), NOW);
      if (!res || !res.ok) { railKeep(was); if (A.det && A.det.count) await goSlide(A.cur); }
      return res;
    });
  }
  if (slideBusy()) return { busy: true };
  const els = slideEls();
  list = [...new Set(list == null ? [A.cur] : list)].filter(i => i >= 0 &&
      i < (els || []).length).sort((a, b) => a - b);
  if (!els || !list.length) return { refused: true };
  if (list.length >= els.length) {
    status('Not deleted: a deck needs at least one slide.', 'warn');
    return { refused: true, reason: 'last slide' };
  }
  {
    const r = timingRefuse(els[list[0]], 'deleted', 'deleting ' +
        (list.length > 1 ? list.length + ' slides' : 'slide ' + (list[0] + 1)));
    if (r) return r;
  }
  const toks = slideToks(), ops = [];
  for (const i of list) {
    const el = els[i];
    let s;
    try { s = targetOf(el); } catch (e) { return refusal(e, el, 'deleting'); }
    const su = scriptUses(el);
    if (su.length) {
      const msg = 'Not deleted: the deck\'s script needs a part of slide ' + (i + 1) +
        '. Without it the deck would stop working. Ask AI to remove this slide safely.';
      status(msg, 'warn', [['Ask AI', () => handOff(el, 'deleting (the deck\'s script uses ' + su.join(', ') + ')')]]);
      usesTip(su);
      A.lastReport = { refused: true, reason: msg, code: 'SLIDE_SCRIPT', uses: su };
      return A.lastReport;
    }
    ops.push(s);
  }
  const back = A.cur, to = Math.min(list[0], els.length - list.length - 1);
  const mark = startMark(els, list, ops);
  select(null);
  act(list.length > 1 ? 'delete ' + list.length + ' slides' : 'delete slide', () => {
    for (const s of ops) A.S.deleteElement(s.id, s.scope);
    if (mark) A.S.setAttr(mark.id, 'class', mark.cls, mark.scope);
    if (toks) A.S.setOrder(toks.filter((t, i) => !list.includes(i)));
  }, { undo() { }, redo() { }, x: { slideOp: 1, slideDel: list.length, back, to } });
  if (toks) {
    railPreview(to);
    A.coverHold = true;
    coverSync();
  }
  await redraw(to, (list.length > 1 ? list.length + ' slides deleted' : 'Slide ' + (list[0] + 1) + ' deleted') +
      '.' + (mark ? ' The deck opens on the slide marked "' + mark.add.join(' ') +
          '", so that mark moves to the slide that comes first now.' : '') + ' Undo with Ctrl+Z.');
  A.lastReport = { ok: true, deleted: list.length };
  return A.lastReport;
}

async function slideDuplicate(i, now) {
  if (A.det && A.det.page) {
    status('This page has no slides to delete, copy or move: it is shown as one page. Edit its parts on the canvas.');
    return { refused: 'one page' };
  }
  commitText();
  if (slideWork() && now !== NOW) {
    const r = pin(i == null ? A.cur : i);
    return later(() => { const k = r(); return k < 0 ? { nothing: true } : slideDuplicate(k, NOW); });
  }
  if (slideBusy()) return { busy: true };
  i = i == null ? A.cur : i;
  const els = slideEls(), el = els && els[i];
  if (!el) return { refused: true };
  {
    const r = timingRefuse(el, 'duplicated', 'duplicating slide ' + (i + 1));
    if (r) return r;
  }
  let s;
  try { s = targetOf(el); } catch (e) { return refusal(e, el, 'duplicating'); }
  let ids = [el, ...el.querySelectorAll('[id]')].filter(x => x.id &&
      x.getAttribute(P.STAMP) != null).map(x => '#' + x.id);
  const su = scriptUses(el);
  let rid = ids.length === 1 && ids[0] === '#' + el.id && !su.length &&
    (A.S.text.match(new RegExp('(?<![\\w-])' + el.id.replace(/[^\w-]/g, '\\$&') + '(?![\\w-])', 'g')) ||
        []).length === 1;
  if (rid && orderBlock()) rid = false;
  if (rid) ids = [];
  if (ids.length || su.length) {
    const msg = 'Not duplicated: slide ' + (i + 1) +
      (ids.length ? ' has named parts, and a copy would give two parts the same name'
          : ' has parts the deck\'s script uses, so the copy would not work') + '. Ask AI to add a working copy.';
    status(msg, 'warn', [['Ask AI',
      () => handOff(el, 'duplicating this slide (' +
          (ids.length ? 'it has ids ' + ids.slice(0, 4).join(', ') + '; the copy needs new ones'
              : 'the deck\'s script uses ' + su.join(', ')) + ')')]]);
    A.lastReport = { refused: true, reason: msg, code: ids.length ? 'SLIDE_IDS' : 'SLIDE_SCRIPT', ids, uses: su };
    return A.lastReport;
  }
  if (s.scope && [...A.S.state.keys()].some(k => k.startsWith(s.scope + 'dup:'))) {
    status('Bake first, then duplicate this copy again: it holds copied parts of its own.', 'warn');
    return { refused: true, reason: 'nested copy' };
  }
  const toks = slideToks();
  select(null);
  act('duplicate slide', () => {
    const cs = A.S.duplicateElement(s.id, s.scope, true);
    if (rid) A.S.setAttr(s.id, 'id', null, cs);
    if (toks) {
      const t = toks.slice();
      t.splice(i + 1, 0, cs.slice(0, -1));
      A.S.setOrder(t);
    }
  }, { undo() { }, redo() { }, x: { slideOp: 1, slideDup: 1, back: i, to: i + 1 } });
  if (toks) railPreview(i + 1);
  await redraw(i + 1, 'Slide ' + (i + 1) + ' duplicated: the copy is slide ' + (i + 2) +
      (rid ? ', without the id ' + el.id : '') + '. Undo with Ctrl+Z.');
  A.lastReport = { ok: true, copy: i + 1, idLeftOff: rid ? el.id : null };
  return A.lastReport;
}

async function slideMove(from, to, now) {
  if (A.det && A.det.page) {
    status('This page has no slides to delete, copy or move: it is shown as one page. Edit its parts on the canvas.');
    return { refused: 'one page' };
  }
  commitText();
  const msg = 'Slide ' + (from + 1) + ' moved to place ' + (to + 1) + '. Undo with Ctrl+Z.';
  if (slideWork() && now !== NOW) {
    const t = curToks();
    if (A.jobs.length || A.jobBusy || A.orderFor !== A.S || A.orderWhy || !t) {
      const r = pin(from);
      return later(() => {
        const f = r();
        return f < 0 ? { nothing: true } : slideMove(f, f + to - from, NOW);
      });
    }
    if (from < 0 || from >= t.length || to < 0 || to >= t.length || from === to)
      return { nothing: true };
    const x = t.slice();
    x.splice(to, 0, x.splice(from, 1)[0]);
    act('move slide', () => A.S.setOrder(x),
      { undo() { }, redo() { }, x: { slideOp: 1, back: from, to, gen: -1, check: 1 } });
    railPreview(to);
    status(msg);
    await redraw(to, msg);
    return moveCheck(from, to);
  }
  if (slideBusy()) return { busy: true };
  const els = slideEls(), n = els ? els.length : 0;
  if (!els || from < 0 || from >= n || to < 0 || to >= n || from === to) return { nothing: true };
  const tw = timingBlock();
  if (tw) {
    A.orderFor = A.S;
    A.orderWhy = tw;
    return timingRefuse(els[from], 'moved', 'moving slide ' + (from + 1) + ' to place ' + (to + 1));
  }
  const why = orderBlock();
  A.orderFor = A.S;
  A.orderWhy = why;
  if (why) {
    const msg = 'Not moved: ' + why + '. AI can change the order.';
    status(msg, 'warn', [['Ask AI',
      () => handOff(els[from], 'moving this slide to place ' + (to + 1) + ' (' + why + ')')]]);
    A.lastReport = { refused: true, reason: msg, code: 'ORDER' };
    return A.lastReport;
  }
  const t = slideToks(), x = t.splice(from, 1)[0];
  t.splice(to, 0, x);
  select(null);
  act('move slide', () => A.S.setOrder(t), { undo() { }, redo() { }, x: { slideOp: 1, back: from, to, check: 1 } });
  railPreview(to);
  status(msg);
  await redraw(to, msg);
  return moveCheck(from, to);
}

async function moveCheck(from, to) {
  if (A.drawLoop) return (A.lastReport = { ok: true, from, to });
  let c = -1;
  try { c = A.win.DSFind.current(); } catch (e) { }
  const nav = A.det && A.det.nav && A.det.nav.method;
  if (nav && nav !== 'none' && c >= 0 && c !== A.cur) {
    try {
      if (A.navPending && A.navWait) await A.navWait;
      const k = A.cur;
      await goSlide(k);
      await new Promise(r => setTimeout(r, 300));
      c = A.win.DSFind.current();
      if (A.cur !== k) c = A.cur;
    } catch (e) { }
  }
  if (nav && nav !== 'none' && c >= 0 && c !== A.cur) {
    const u = [];
    while (A.hist.length && A.hist[A.hist.length - 1].check) u.push(undo(NOW));
    await Promise.all(u);
    const msg = 'Not moved: the deck still showed another slide in place ' + (to + 1) +
      ', so it keeps its own order in its script. AI can change the order.';
    status(msg, 'warn', [['Ask AI', () => handOff(slideEls()[from], 'moving this slide to place ' + (to + 1))]]);
    A.lastReport = { refused: true, reason: msg, code: 'ORDER_SCRIPT' };
    return A.lastReport;
  }
  for (const h of A.hist) delete h.check;
  A.lastReport = { ok: true, from, to };
  return A.lastReport;
}

function slideMenu(i, at) {
  const m = $('slideMenu'), n = A.det ? A.det.count : 0, pick = A.railPick && A.railPick.size > 1 &&
    A.railPick.has(i) ? [...A.railPick] : null;
  if (i == null || !n) { m.hidden = true; return; }
  m.dataset.i = i;
  const b = m.querySelectorAll('button');
  for (const x of $('slides').querySelectorAll('.tmore'))
    x.setAttribute('aria-expanded', x.closest('li').dataset.i === String(i) ? 'true' : 'false');
  b[0].firstChild.textContent = pick ? 'Delete ' + pick.length + ' slides' : 'Delete slide';
  b[2].disabled = !!pick || i <= 0;
  b[3].disabled = !!pick || i >= n - 1;
  b[1].disabled = !!pick;
  m.hidden = false;
  const w = m.offsetWidth, h = m.offsetHeight;
  const lim = $('sbar').getBoundingClientRect().top - 6, y = at.y + h > lim
    ? (at.top != null ? at.top : at.y) - h - 4 : at.y;
  m.style.left = Math.max(6, Math.min(innerWidth - w - 6, at.x)) + 'px';
  m.style.top = Math.max(6, Math.min(lim - h, y)) + 'px';
  const f = [...b].find(x => !x.disabled);
  f && f.focus();
}

function closeSlideMenu(back) {
  const m = $('slideMenu');
  if (m.hidden) return;
  m.hidden = true;
  for (const x of $('slides').querySelectorAll('.tmore[aria-expanded=true]'))
    x.setAttribute('aria-expanded', 'false');
  if (back) {
    const c = $('slides').querySelector('li.cur');
    c && c.focus({ preventScroll: true });
  }
}

{
  const m = $('slideMenu'), go = f => {
    const i = +m.dataset.i;
    closeSlideMenu(true);
    f(i);
  };
  const [bd, bu, bup, bdn] = m.querySelectorAll('button');
  bd.onclick = () => go(i => slideDelete(A.railPick.size > 1 && A.railPick.has(i) ? [...A.railPick] : [i]));
  bu.onclick = () => go(i => slideDuplicate(i));
  bup.onclick = () => go(i => slideMove(i, i - 1));
  bdn.onclick = () => go(i => slideMove(i, i + 1));
  m.addEventListener('keydown', e => {
    const items = [...m.querySelectorAll('button:not(:disabled)')], k = items.indexOf(document.activeElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeSlideMenu(true);
    }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      const x = items[(k + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length];
      x && x.focus();
    }
    else if (e.key === 'Tab') { e.preventDefault(); closeSlideMenu(true); }
  });
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest && e.target.closest('.tmore');
    A.moreWasOpen = !m.hidden && b && b.closest('li') && m.dataset.i === b.closest('li').dataset.i;
    if (!m.hidden && !e.target.closest('#slideMenu')) closeSlideMenu();
  }, true);
  window.addEventListener('resize', () => closeSlideMenu());
  $('rail').addEventListener('scroll', () => closeSlideMenu());
  const list = $('slides'), tileAt = e => {
    const li = e.target.closest && e.target.closest('#slides li');
    return li ? +li.dataset.i : null;
  };
  list.addEventListener('contextmenu', e => {
    const i = tileAt(e);
    if (i == null) return;
    e.preventDefault();
    if (!A.railPick.has(i)) {
      A.railPick = new Set();
      railPicks();
      if (i !== A.cur) goSlide(i);
    }
    slideMenu(i, { x: e.clientX, y: e.clientY });
  });
  list.addEventListener('click', e => {
    const b = e.target.closest('.tmore');
    if (!b) return;
    e.stopPropagation();
    const li = b.closest('li'), i = +li.dataset.i, r = b.getBoundingClientRect();
    if ((!m.hidden && m.dataset.i === String(i)) || A.moreWasOpen) {
      A.moreWasOpen = false;
      closeSlideMenu(true);
      return;
    }
    if (i !== A.cur && !A.railPick.has(i)) goSlide(i);
    slideMenu(i, { x: r.left, y: r.bottom + 4, top: r.top });
  }, true);
  list.addEventListener('pointerdown', e => {
    const li = e.target.closest('li');
    if (!li || e.button !== 0 || e.target.closest('.tmore') || e.shiftKey || e.ctrlKey || e.metaKey)
      return;
    const from = +li.dataset.i, y0 = e.clientY, x0 = e.clientX, line = $('railLine');
    let on = false, to = null;
    const slot = y => {
      const its = T.items;
      let k = its.length;
      for (let j = 0; j < its.length; j++) {
        const r = its[j].li.getBoundingClientRect();
        if (y < r.top + r.height / 2) { k = j; break; }
      }
      return k;
    };
    let last = null, auto = 0;
    const edge = () => {
      auto = 0;
      if (!on || !last) return;
      const rl = $('rail'), rr = rl.getBoundingClientRect(), d = last.clientY < rr.top + 48
        ? last.clientY - rr.top - 48 : last.clientY > rr.bottom - 48 ? last.clientY - rr.bottom + 48 : 0;
      if (d) {
        const t = rl.scrollTop;
        rl.scrollTop += Math.sign(d) * Math.min(24, 4 + Math.abs(d) / 3);
        if (rl.scrollTop !== t) place(last);
      }
      auto = requestAnimationFrame(edge);
    };
    const mv = ev => {
      if (!on) {
        if (Math.abs(ev.clientY - y0) + Math.abs(ev.clientX - x0) < 6 || !A.ready || A.redrawing ||
            (A.det && A.det.count < 2))
          return;
        on = true;
        li.classList.add('drag');
        document.body.classList.add('dragging');
        closeSlideMenu();
        try { li.setPointerCapture(e.pointerId); } catch (x) { }
      }
      last = { clientX: ev.clientX, clientY: ev.clientY };
      place(last);
      if (!auto) auto = requestAnimationFrame(edge);
    };
    const place = ev => {
      const k = slot(ev.clientY), its = T.items, rl = $('rail'), lr = rl.getBoundingClientRect();
      const ref = k < its.length ? its[k].li.getBoundingClientRect()
        : its[its.length - 1].li.getBoundingClientRect(), y = k < its.length ? ref.top : ref.bottom;
      to = k > from ? k - 1 : k;
      line.hidden = to === from || ev.clientX < lr.left || ev.clientX >= lr.right || ev.clientY < lr.top - 4 ||
        ev.clientY > lr.bottom + 4;
      const th = li.querySelector('.thumb').getBoundingClientRect();
      line.style.top = (y - lr.top + rl.scrollTop - 1 + (k === 0 ? 2 : k === its.length ? -2 : 0)) + 'px';
      line.style.left = (th.left - lr.left - 6) + 'px';
      line.style.width = (th.width + 12) + 'px';
    };
    const end = ev => {
      list.removeEventListener('pointermove', mv);
      list.removeEventListener('pointerup', end);
      list.removeEventListener('pointercancel', end);
      A.cancelDrag = null;
      cancelAnimationFrame(auto);
      auto = 0;
      li.classList.remove('drag');
      document.body.classList.remove('dragging');
      line.hidden = true;
      if (!on) return;
      A.railDragEnd = performance.now();
      const rr = $('rail').getBoundingClientRect(), inRail = ev && ev.clientX >= rr.left &&
        ev.clientX < rr.right && ev.clientY >= rr.top - 4 && ev.clientY <= rr.bottom + 4;
      if (ev && ev.type === 'pointerup' && !inRail) { status('Move cancelled: nothing changed.'); return; }
      if (ev && ev.type === 'pointerup' && to != null && to !== from) slideMove(from, to);
    };
    list.addEventListener('pointermove', mv);
    list.addEventListener('pointerup', end);
    list.addEventListener('pointercancel', end);
    A.cancelDrag = () => {
      const was = on;
      on = false;
      end(null);
      if (was) status('Move cancelled: nothing changed.');
    };
  });
}
function railPicks() {
  for (const it of T.items)
    it.li.classList.toggle('pick', A.railPick.size > 1 && A.railPick.has(it.i));
}

function railClick(i, e) {
  if (A.railDragEnd && performance.now() - A.railDragEnd < 300) return;
  if (e && (e.shiftKey || e.ctrlKey || e.metaKey) && A.det && A.det.count) {
    if (!A.railPick.size) A.railPick.add(A.cur);
    if (e.shiftKey) {
      const a = Math.min(A.cur, i), b = Math.max(A.cur, i);
      A.railPick = new Set();
      for (let k = a; k <= b; k++) A.railPick.add(k);
    }
    else if (A.railPick.has(i) && A.railPick.size > 1) A.railPick.delete(i); else A.railPick.add(i);
    railPicks();
    status(A.railPick.size > 1 ? A.railPick.size + ' slides picked. Delete removes them; Esc clears.' : '');
    return;
  }
  if (A.railPick.size) { A.railPick = new Set(); railPicks(); }
  A.railActive = true;
  if (slideWork()) {
    A.viewCur = A.cur = i;
    if (A.drawLoop && A.drawWant) A.drawWant.want = i;
    markRail();
    refresh();
    renderChatContext();
    const r = pin(i), t = (A.slides[i] || {}).tok;
    later(() => goSlide(t ? A.slides.findIndex(x => x.tok === t) : r()));
    return;
  }
  goSlide(i).then(() => {
    const li = $('slides').querySelector('li.cur');
    if (A.railActive && li && document.activeElement === A.frame) li.focus({ preventScroll: true });
  });
}

function railKey(e) {
  const k = e.key, mod = e.ctrlKey || e.metaKey;
  if (k !== 'Escape' && k !== 'Tab') A.railActive = true;
  if (k === 'Delete' || k === 'Backspace') {
    slideDelete(A.railPick.size > 1 ? [...A.railPick]
        : [A.cur]);
    return true;
  }
  if (mod && (k === 'd' || k === 'D')) { slideDuplicate(A.cur); return true; }
  if (e.altKey && (k === 'ArrowUp' || k === 'ArrowDown')) {
    slideMove(A.cur, A.cur +
        (k === 'ArrowUp' ? -1 : 1));
    return true;
  }
  if (k === 'ContextMenu' || (e.shiftKey && k === 'F10')) {
    const c = $('slides').querySelector('li.cur');
    if (c) {
      const r = c.querySelector('.thumb').getBoundingClientRect();
      slideMenu(A.cur, { x: r.left + 12, y: r.top + 12 });
    }
    return true;
  }
  if (k === 'Escape' && A.railPick.size) {
    A.railPick = new Set();
    railPicks();
    status('');
    return true;
  }
  return false;
}

const NO_TEXT = /^(IMG|SVG|VIDEO|AUDIO|CANVAS|IFRAME|OBJECT|EMBED|INPUT|SELECT|HR|BR|PICTURE|SOURCE)$/i;

function openText(el, x, y, word) {
  let t = el;
  const run = LO && LO.cur();
  if (run && x == null) {
    LO.clear();
    startText(el);
    if (A.editing) LO.words(run);
    return;
  }
  try { if (GR) t = GR.typing(el, x, y); } catch (e) { hush('typing: which part', e); }
  if (t !== A.sel) select(t);
  startText(t, x, y, word);
  if (A.editing && t !== el) A.editing.whole = el;
}

function startText(el, x, y, word) {
  if (A.mode !== 'edit' || !A.ready) return;
  if (A.covered) { coverSay(); return; }
  if (A.editing) { if (A.editing.el === el) return; commitText(); }
  if (NO_TEXT.test(el.tagName) ||
      (el.namespaceURI === 'http://www.w3.org/2000/svg' && !/^(text|tspan|textPath)$/.test(el.tagName))) {
        status('This element has no text to type into. Drag to move it, pull a handle to resize.');
        return;
      }
  if (slideBox(el)) {
    status('That is the slide itself, not a text. Double-click a text on the slide to type in it.');
    return;
  }
  if (!el.textContent.trim() && !el.children.length) { }
  const tok = P.beginEdit(A.S, el);
  const ed = {
    el,
    tok,
    html: el.innerHTML,
    ce: el.getAttribute('contenteditable'),
    us: el.style.userSelect,
    ss: el.getAttribute('spellcheck'),
    keepsBreaks: /^(pre|pre-wrap|pre-line|break-spaces)$/.test(A.win.getComputedStyle(el).whiteSpace),
    deco: decosIn(el)
  };
  try { ed.slots = FX ? FX.writableSlots(el) : new Map(); } catch (e) { ed.slots = new Map(); }
  Mover.keepParts(el);
  try { ed.live = GR ? GR.lives(el) : []; } catch (e) { ed.live = []; }
  A.editing = ed;
  try {
    ed.startAt = performance.now();
    ed.mo = new A.win.MutationObserver(() => {
      const now = performance.now();
      if (!A.inInput && now - ed.startAt > 120 && now - (A.parentAt || 0) > 400) ed.deckTouched = true;
    });
    ed.mo.observe(el, { characterData: true, childList: true, subtree: true });
  } catch (e) { hush('typing: watch', e); }
  el.setAttribute('contenteditable', 'plaintext-only');
  el.setAttribute('spellcheck', 'false');
  el.style.userSelect = 'text';
  ed.ol = [el.style.getPropertyValue('outline'), el.style.getPropertyPriority('outline')];
  el.style.setProperty('outline', 'none', 'important');
  el.focus({ preventScroll: true });
  const sel = A.win.getSelection();
  let r = null;
  if (x != null && A.doc.caretRangeFromPoint) r = A.doc.caretRangeFromPoint(x, y);
  if (!r || !el.contains(r.startContainer)) {
    r = A.doc.createRange();
    r.selectNodeContents(el);
    r.collapse(false);
  }
  {
    const p = outOfDeco(ed, r.startContainer, r.startOffset, 0);
    r.setStart(p[0], p[1]);
    r.collapse(true);
  }
  sel.removeAllRanges();
  sel.addRange(r);
  if (word && x != null) selectWordAt(x, y);
  drawSel();
  refresh();
  status('Typing. Press Esc or click elsewhere to finish.');
}

const WORDS = (() => {
  try { return new Intl.Segmenter(undefined, { granularity: 'word' }); } catch (e) { return null; }
})();

function selectWordAt(x, y) {
  const ed = A.editing;
  if (!ed || !A.doc.caretRangeFromPoint) return false;
  const r = A.doc.caretRangeFromPoint(x, y);
  if (!r || r.startContainer.nodeType !== 3 || !ed.el.contains(r.startContainer) || decoOf(ed, r.startContainer))
    return false;
  const t = r.startContainer, s = t.data, o = r.startOffset;
  let seg = null;
  if (WORDS) {
    const g = WORDS.segment(s);
    for (const at of [o, o - 1]) {
      if (at < 0 || at >= s.length) continue;
      const c = g.containing(at);
      if (c && c.isWordLike) { seg = [c.index, c.index + c.segment.length]; break; }
    }
  }
  else {
    const isW = ch => /[\p{L}\p{N}_'\u2019-]/u.test(ch);
    let a = o, b = o;
    if (!isW(s[a] || '') && isW(s[a - 1] || '')) a = b = o - 1;
    if (isW(s[a] || '')) {
      while (a > 0 && isW(s[a - 1])) a--;
      while (b < s.length && isW(s[b])) b++;
      seg = [a, b];
    }
  }
  if (!seg) {
    const sign = c => /[^\p{L}\p{N}\s]/u.test(c || '');
    let a = sign(s[o]) ? o : o - 1, z = a;
    if (!sign(s[a])) return false;
    while (sign(s[a - 1])) a--;
    while (sign(s[z + 1])) z++;
    seg = [a, z + 1];
  }
  const w = A.doc.createRange();
  w.setStart(t, seg[0]);
  w.setEnd(t, seg[1]);
  const sel = A.win.getSelection();
  sel.removeAllRanges();
  sel.addRange(w);
  A.lastWord = s.slice(seg[0], seg[1]);
  return true;
}

function decosIn(el) {
  const out = [], inside = new Set();
  for (const x of el.querySelectorAll('*')) {
    if (inside.has(x.parentElement)) { inside.add(x); continue; }
    if (x.tagName === 'BR' || x.hasAttribute('data-ds-f') || x.textContent.trim()) continue;
    out.push(x);
    inside.add(x);
  }
  return out;
}

function decoOf(ed, n) {
  for (const d of ed.deco) if (d === n || d.contains(n)) return d;
  return null;
}
const idxOf = n => Array.prototype.indexOf.call(n.parentNode.childNodes, n);

function outOfDeco(ed, c, o, side) {
  const d = decoOf(ed, c);
  if (!d || d === ed.el) return [c, o];
  if (!side) {
    let n = d.nextSibling;
    while (n && n.nodeType === 3 && !n.data.trim()) n = n.nextSibling;
    side = n ? 1 : -1;
  }
  return [d.parentNode, idxOf(d) + (side > 0 ? 1 : 0)];
}

function targetRange(e) {
  try {
    const t = e.getTargetRanges()[0];
    if (!t) return null;
    const r = A.doc.createRange();
    r.setStart(t.startContainer, t.startOffset);
    r.setEnd(t.endContainer, t.endOffset);
    return r;
  } catch (x) { return null; }
}

function besidePart(r) {
  if (r.collapsed) return null;
  const root = r.commonAncestorContainer, tw = A.doc.createTreeWalker(root.nodeType === 3 ? root.parentNode : root, 4);
  let hit = null;
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (!r.intersectsNode(n)) continue;
    const a = n === r.startContainer ? r.startOffset : 0, b = n === r.endContainer ? r.endOffset : n.data.length;
    if (a >= b) continue;
    if (hit || a > 0 || b < n.data.length) return null;
    hit = n;
  }
  const tag = x => x && x.nodeType === 1 && x.tagName !== 'BR';
  return hit && (tag(hit.previousSibling) || tag(hit.nextSibling)) ? hit : null;
}

function holeAt(h, r) {
  if (!r || !r.collapsed || (h.was.isConnected && h.was.data) || !h.host.isConnected ||
      (h.next && h.next.parentNode !== h.host))
    return null;
  const at = A.doc.createRange();
  at.setStart(h.host, h.next ? idxOf(h.next) : h.host.childNodes.length);
  at.collapse(true);
  const gap = at.cloneRange();
  if (r.compareBoundaryPoints(0, at) < 0)
    gap.setStart(r.startContainer, r.startOffset);
  else
    gap.setEnd(r.startContainer, r.startOffset);
  return gap.toString() ? null : at;
}

function curRange() {
  const ed = A.editing;
  try {
    const s = A.win.getSelection();
    if (!s.rangeCount) return null;
    const r = s.getRangeAt(0);
    return ed && ed.el.contains(r.commonAncestorContainer) ? r.cloneRange() : null;
  } catch (e) { return null; }
}

function touchesDeco(ed, r) {
  return !!(decoOf(ed, r.startContainer) || decoOf(ed, r.endContainer) ||
      ed.deco.some(d => d.isConnected && r.intersectsNode(d)));
}

function decoBeside(ed, c, o, back) {
  if (!ed.deco.length) return null;
  if (c.nodeType === 3 && /\S/.test(back ? c.data.slice(0, o) : c.data.slice(o))) return null;
  const caret = A.doc.createRange();
  try { caret.setStart(c, o); caret.collapse(true); } catch (e) { return null; }
  let best = null;
  const w = A.doc.createTreeWalker(ed.el, 5);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const d = decoOf(ed, n), leaf = d ||
      (n.nodeType === 3 ? (/\S/.test(n.data) && n !== c ? n : null)
          : (n.tagName === 'BR' && !n.hasAttribute('data-ds-tmp') ? n : null));
    if (!leaf) continue;
    if (back) { if (caret.comparePoint(leaf.parentNode, idxOf(leaf) + 1) <= 0) best = leaf; }
    else if (!best && caret.comparePoint(leaf.parentNode, idxOf(leaf)) >= 0) best = leaf;
  }
  return best && ed.deco.includes(best) ? best : null;
}

function setCaret(c, o) {
  try {
    const r = A.doc.createRange();
    r.setStart(c, o);
    r.collapse(true);
    const s = A.win.getSelection();
    s.removeAllRanges();
    s.addRange(r);
  } catch (e) { }
}

function safeDelete(ed, r) {
  let s = outOfDeco(ed, r.startContainer, r.startOffset, r.collapsed ? 0 : 1), e = r.collapsed ? s
    : outOfDeco(ed, r.endContainer, r.endOffset, -1);
  const R = A.doc.createRange();
  try { R.setStart(s[0], s[1]); R.setEnd(e[0], e[1]); } catch (er) { return s; }
  if (R.collapsed) return [R.startContainer, R.startOffset];
  const cuts = [];
  let from = [R.startContainer, R.startOffset];
  for (const d of ed.deco)
    if (d.isConnected && R.intersectsNode(d)) {
      cuts.push([from, [d.parentNode, idxOf(d)]]);
      from = [d.parentNode, idxOf(d) + 1];
    }
  cuts.push([from, [R.endContainer, R.endOffset]]);
  for (let j = cuts.length - 1; j >= 0; j--) {
    try {
      const x = A.doc.createRange();
      x.setStart(cuts[j][0][0], cuts[j][0][1]);
      x.setEnd(cuts[j][1][0], cuts[j][1][1]);
      if (!x.collapsed) x.deleteContents();
    } catch (er) { }
  }
  return [R.startContainer, R.startOffset];
}

function typeIn(r, lines, breaks, nl) {
  const ed = A.editing;
  let [c, o] = safeDelete(ed, r);
  const doc = A.doc;
  const putText = txt => {
    if (!txt) return;
    if (c.nodeType === 3) {
      c.insertData(o, txt);
      o += txt.length;
      return;
    }
    const prev = c.childNodes[o - 1], next = c.childNodes[o];
    if (prev && prev.nodeType === 3 && !decoOf(ed, prev)) {
      prev.appendData(txt);
      c = prev;
      o = prev.data.length;
      return;
    }
    if (next && next.nodeType === 3 && !decoOf(ed, next)) {
      next.insertData(0, txt);
      c = next;
      o = txt.length;
      return;
    }
    const t = doc.createTextNode(txt);
    c.insertBefore(t, next || null);
    c = t;
    o = txt.length;
  };
  const putBr = () => {
    if (c.nodeType === 3 && o > 0 && o < c.data.length && /[\uD800-\uDBFF]/.test(c.data[o - 1]) &&
        /[\uDC00-\uDFFF]/.test(c.data[o]))
      o++;
    if (nl) { putText('\n'); return; }
    const br = doc.createElement('br');
    if (c.nodeType === 3) {
      const rest = c.splitText(o);
      rest.parentNode.insertBefore(br, rest);
      c = rest;
      o = 0;
      if (!rest.data.length) {
        c = br.parentNode;
        o = idxOf(br) + 1;
        rest.remove();
      }
    }
    else { c.insertBefore(br, c.childNodes[o] || null); o = idxOf(br) + 1; }
  };
  lines.forEach((ln, i) => { if (i) putBr(); putText(ln); });
  for (let i = 0; i < breaks; i++) putBr();
  if (breaks || (lines.length > 1 && !lines[lines.length - 1])) {
    for (const b of ed.el.querySelectorAll('br[data-ds-tmp]')) b.remove();
    if (!textAfter(ed, c, o)) {
      const t = doc.createElement('br');
      t.setAttribute('data-ds-tmp', '');
      const at = c.nodeType === 3 ? c.parentNode : c;
      at.insertBefore(t, c.nodeType === 3 ? c.nextSibling : (c.childNodes[o] || null));
    }
  }
  setCaret(c, o);
  typed();
}

function textAfter(ed, c, o) {
  const r = A.doc.createRange();
  r.setStart(c, o);
  r.setEndAfter(ed.el.lastChild || ed.el);
  return /\S/.test(r.toString()) || ed.deco.some(d => d.isConnected && r.intersectsNode(d));
}

function typed() {
  refresh();
  try { thumbRefresh(slideIndexOf(A.editing.el), 'while typing', 700); } catch (e) { }
}

function breakShows(host, cs) {
  if (/flex$/.test(cs.display)) return /column/.test(cs.flexDirection);
  const cols = String(cs.gridTemplateColumns || 'none').trim();
  return /row/.test(cs.gridAutoFlow || 'row') && (cols === 'none' || cols.split(/\s+/).length === 1);
}

function breakWhy(r) {
  const ed = A.editing, p = outOfDeco(ed, r.startContainer, r.startOffset, 0), host = p[0].nodeType === 3
    ? p[0].parentNode : p[0];
  if (host.namespaceURI === 'http://www.w3.org/2000/svg')
    return 'text in a drawing cannot hold a new line';
  const cs = A.win.getComputedStyle(host);
  if (/(flex|grid)$/.test(cs.display) && !breakShows(host, cs))
    return 'this part lays its text out side by side, so a new line would not show';
  if (host.closest('[data-ds-add]')) return '';
  const at = FX && FX.slotAtPos(p[0], p[1]), ok = at && ed.slots && ed.slots.get(at.E);
  if (!ok || !ok.has(at.k)) {
    let src = null;
    try { src = P.sourceOf(A.S, at ? at.E : host); } catch (e) { }
    if (src && src.kind === 'source' && src.scope)
      return 'this part is a copy made since the last Bake; press Bake first, then add the line break';
    if (src && src.kind === 'source' && src.clone)
      return 'this text is repeated from one place in the file, so a new line here cannot be saved on its own';
    return 'this text is made by the deck\'s script, so a new line cannot be saved in the file';
  }
  if (!r.collapsed) {
    const q = FX.slotAtPos(r.endContainer, r.endOffset);
    if (!q || q.E !== at.E || q.k !== at.k)
      return 'the selection covers more than one piece of text; select less, or place the caret';
  }
  return '';
}

function pasteLines(txt) {
  const ed = A.editing, r = curRange();
  if (!ed || !r) return { n: 0, breaks: false, why: 'there is no caret in the text' };
  const lines = String(txt).replace(/\r\n?/g, '\n').replace(/^\n+|\n+$/g, '').split('\n');
  if (ed.keepsBreaks) {
    typeIn(r, lines, 0, true);
    return { n: lines.length, breaks: lines.length > 1, why: '' };
  }
  const why = lines.length > 1 ? breakWhy(r) : '';
  if (!why) {
    typeIn(r, lines, 0);
    return { n: lines.length, breaks: lines.length > 1, why: '' };
  }
  typeIn(r, [lines.map(x => x.replace(/^[ \t]+|[ \t]+$/g, '')).join(' ')], 0);
  return { n: lines.length, breaks: false, why };
}

function selectOwnText() {
  const ed = A.editing;
  if (!ed) return;
  const tw = A.doc.createTreeWalker(ed.el, 4);
  let a = null, b = null;
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (!n.data.trim() || decoOf(ed, n)) continue;
    if (!a) a = n;
    b = n;
  }
  const r = A.doc.createRange();
  if (a) {
    r.setStart(a, a.data.search(/\S/));
    r.setEnd(b, b.data.replace(/\s+$/, '').length);
  } else { r.selectNodeContents(ed.el); if (ed.deco.length) r.collapse(false); }
  const s = A.win.getSelection();
  s.removeAllRanges();
  s.addRange(r);
}

function decoLost(ed) {
  return ed.deco.filter(d => !d.isConnected || !ed.el.contains(d) || d.textContent.trim());
}

function lostParts(el, html) {
  const out = [];
  let tpl;
  try { tpl = A.doc.createElement('template'); tpl.innerHTML = html; } catch (e) { return out; }
  for (const x of tpl.content.querySelectorAll('[data-ds]')) {
    const ds = x.getAttribute('data-ds'), s = x.getAttribute('data-ds-s');
    if (el.querySelector('[data-ds="' + ds + '"]' + (s ? '[data-ds-s="' + s + '"]' : ':not([data-ds-s])')))
      continue;
    if (/^(INPUT|SELECT|TEXTAREA|BUTTON|FORM|AUDIO|VIDEO|IFRAME|CANVAS)$/.test(x.tagName)) {
      out.push(x.id ? '#' + x.id : 'a <' + x.tagName.toLowerCase() + '>');
      continue;
    }
    let u = [];
    try { u = scriptUses(x); } catch (e) { hush('typing: script use check', e); }
    if (u.length) out.push(u[0]);
  }
  return [...new Set(out)];
}

const numberIn = t => {
  const m = /^(\D*)(\d(?:[\d.,\u00a0 ]*\d)?)(\D*)$/.exec(String(t).replace(/\s+/g, ' ').trim());
  return m && { pre: m[1].trim(), num: m[2].replace(/[,\u00a0 ]/g, ''), suf: m[3].trim() };
};

function countUp(e, text) {
  const n = numberIn(text), out = {};
  if (!n || !e.attributes) return null;
  const code = scriptCode();
  for (const a of e.attributes) {
    if (!/^data-(?!ds|group$)/.test(a.name)) continue;
    const v = a.value.trim(), prop = a.name.slice(5).replace(/-(\w)/g, (m, c) => c.toUpperCase());
    if (!v || !(code.includes(a.name) || new RegExp('dataset(\\.|\\[[\'"])' + prop + '\\b').test(code)))
      continue;
    if (!out.num && (v.replace(/,/g, '') === n.num || v.replace(/,/g, '') === n.pre + n.num)) {
      out.num =
        a.name;
      out.signed = v.replace(/,/g, '') !== n.num;
    } else if (!out.pre && v === n.pre)
      out.pre =
      a.name;
    else if (!out.suf && v === n.suf) out.suf = a.name;
  }
  return out.num ? out : null;
}

function countEdits(ed) {
  const out = [], was = A.doc.createElement('template');
  was.innerHTML = ed.html;
  let lost = false;
  for (const e of [ed.el, ...ed.el.querySelectorAll('[' + P.STAMP + ']')]) {
    const o = e === ed.el ? was.content
      : was.content.querySelector('[' + P.STAMP + '="' + e.getAttribute(P.STAMP) + '"]');
    if (!o || o.textContent === e.textContent) continue;
    const a = numberIn(o.textContent), c = a && countUp(e, o.textContent);
    if (!c) continue;
    const z = numberIn(e.textContent);
    let s = null;
    try { s = P.sourceOf(A.S, e); } catch (x) { }
    if (!z || !s || s.kind !== 'source' || s.clone || (z.pre !== a.pre && !c.pre && !c.signed) ||
        (z.suf !== a.suf && !c.suf)) { lost = true; continue; }
    const put = (k, v) => {
      const w = e.getAttribute(c[k]);
      if (c[k] && w !== v) out.push([e, c[k], w, v, s]);
    };
    put('num', (c.signed ? z.pre : '') + z.num);
    put('pre', z.pre);
    put('suf', z.suf);
  }
  return { list: out, lost };
}

function commitText() {
  const ed = A.editing;
  if (!ed) return null;
  A.editing = null;
  if (ed.mo) { try { ed.mo.disconnect(); } catch (e) { } }
  const el = ed.el;
  if (ed.whole && ed.whole.isConnected && A.sel === el) { if (GR) GR.st.pieceOf = null; select(ed.whole); }
  if (ed.ce == null)
    el.removeAttribute('contenteditable');
  else
    el.setAttribute('contenteditable', ed.ce);
  if (ed.ss == null) el.removeAttribute('spellcheck'); else el.setAttribute('spellcheck', ed.ss);
  el.style.userSelect = ed.us;
  if (ed.ol) {
    if (ed.ol[0])
      el.style.setProperty('outline', ed.ol[0], ed.ol[1]);
    else
      el.style.removeProperty('outline');
  }
  if (el.getAttribute('style') === '') el.removeAttribute('style');
  try { A.win.getSelection().removeAllRanges(); } catch (e) { }
  for (const b of [...el.querySelectorAll('br[data-ds-tmp]')]) b.remove();
  const after = el.innerHTML;
  if (after === ed.html) {
    if (/^Typing\./.test($('status').textContent)) status('');
    drawSel();
    refresh();
    return { changed: false };
  }
  if (ed.deco && decoLost(ed).length) {
    Mover.putHtml(el, ed.html);
    drawSel();
    refresh();
    status('Not changed: the typing would change the small mark in this part (a dot or an icon), which is part of its design. Type in the text itself, or ask AI.',
      'warn', [['Ask AI', () => handOff(el, 'changing the text of', after)]]);
    A.lastReport = [{ ok: false, reason: 'typing would change a decoration' }];
    return { changed: false, refused: true };
  }
  {
    const gone = lostParts(el, ed.html);
    if (!gone.length && ed.live.some(x => !el.contains(x))) gone.push('text the deck fills in');
    if (gone.length) {
      Mover.putHtml(el, ed.html);
      drawSel();
      refresh();
      status('Not changed: the typing would remove ' + plainUses(gone) + ' from this box, and the deck needs ' +
          (gone.length > 1 ? 'them' : 'it') + '. Type in the text itself, or ask AI.', 'warn',
        [['Ask AI', () => handOff(el, 'changing the text of', after)]]);
      A.lastReport = [{ ok: false, reason: 'typing would remove parts the deck needs' }];
      return { changed: false, refused: true };
    }
  }
  let report;
  const counts = countEdits(ed), putCounts = k => counts.list.forEach(c => c[0].setAttribute(c[1], c[k]));
  const res = act('type', () => {
    report = FX && FX.commitOwns(ed) ? FX.commit(ed) : P.commitEdit(A.S, ed.tok);
    const failed = report.some(x => !x.ok), traced = report.some(x => x.scriptMade);
    if (failed) counts.list = [];
    if (failed || traced) counts.lost = false;
    if (!traced) for (const [, name, , v, s] of counts.list) A.S.setAttr(s.id, name, v, s.scope);
  }, { undo: () => { Mover.putHtml(el, ed.html); putCounts(2); },
    redo: () => { Mover.putHtml(el, after); putCounts(3); } });
  putCounts(3);
  A.lastReport = report;
  if (DK) DK.noteTyped(report);
  const bad = report.filter(x => !x.ok), script = report.filter(x => x.ok && x.scriptMade);
  A.breakNote = A.lastBreak && !A.lastBreak.ok && A.lastBreak.ed === ed ? ' No new line: ' + A.lastBreak.why + '.' : '';
  if (ed.deckTouched && script.length && res.n) {
    undo();
    A.lastReport = [{ ok: false, scriptMade: true, reason: 'the deck\'s script changed this text while you typed' }];
    status('Not changed: the deck\'s own script changed this text while you typed, so LastPixel cannot tell your typing from the deck\'s. Ask AI for this one.',
      'warn', [['Ask AI', () => handOff(el, 'changing the text of', after)]]);
    return { changed: false, refused: true };
  }
  if (bad.length && !res.n) {
    Mover.putHtml(el, ed.html);
    let why = bad[0].reason;
    try {
      if (!bad[0].data && P.sourceOf(A.S, el).kind !== 'source') {
        let p = el.parentElement;
        while (p && P.sourceOf(A.S, p).kind !== 'source') p = p.parentElement;
        if (p && p !== A.doc.body)
          why = 'the deck\'s script builds this text from <' + p.tagName.toLowerCase() +
          (p.className && typeof p.className === 'string' ? ' class="' +
              p.className.trim().split(/\s+/).slice(0, 3).join(' ') + '"' : '') + '> ("' +
              p.textContent.replace(/\s+/g, ' ').trim().slice(0, 30) +
              '") in the file, so typing on its letters cannot be saved here';
      }
    } catch (e) { hush('typing: where the text comes from', e); }
    if (bad.length === 1 && report.length === 1 && bad[0].trace) {
      A.traceNote = why;
      status('Following this text back to the deck\'s script in a hidden copy of the deck...');
      A.verifying = traceScriptText(el, ed, after, bad[0], why);
    }
    else
      status('Not changed: ' + why + '.', 'warn', [['Ask AI', () => handOff(el, 'changing the text of', after)]]);
  } else if (bad.length)
    status('Partly saved: ' + bad[0].reason + '. Check the result; undo with Ctrl+Z.', 'warn',
      [['Ask AI', () => handOff(el, 'changing the text of', after)]]);
  else if (script.length) {
    status('This text is set by the deck\'s own script; checking that the edited deck shows it...' + A.breakNote);
    A.verifying = verifyScriptEdit(A.hist[A.hist.length - 1], script);
  }
  else if (report.some(x => x.shared))
    status('Changed. Note: this text comes from a template used in several places; all of them change.' +
        A.breakNote, 'warn');
  else if (counts.lost)
    status('Text changed, but the deck counts this number up and writes its own text again each time the slide shows. Ask AI to change it there.',
      'warn', [['Ask AI', () => handOff(el, 'changing the text of', after)]]);
  else
    status((counts.list.length ? 'Text changed, and the number the deck counts up to with it.' : 'Text changed.') +
        A.breakNote, A.breakNote ? 'warn' : '');
  drawSel();
  refresh();
  return { changed: true, report };
}

const VERIFY_MAX_MS = 6000;

function navCall(w) {
  const nv = A.det && A.det.nav;
  if (!nv || nv.method !== 'call' || !nv.detail) return false;
  const m = NAV_CALL_RE.exec(nv.detail.trim());
  if (!m) return false;
  const path = m[1].split('.');
  let self = w, fn = w;
  for (const k of path) {
    if (fn == null || !Object.prototype.hasOwnProperty.call(Object(fn), k) && !(k in Object(fn)))
      return false;
    self = fn;
    fn = fn[k];
  }
  if (typeof fn !== 'function') return false;
  fn.call(path.length > 1 ? self : w, m[2] === '{n}' ? A.cur + 1 : A.cur);
  return true;
}

async function verifyScriptEdit(h, items) {
  const visible = doc => {
    const w = doc.createTreeWalker(doc.body, 4), out = [];
    let n;
    while ((n = w.nextNode())) {
      if (n.parentElement.closest('script,style,template')) continue;
      if (n.data.trim()) out.push(n.data);
    }
    return out;
  };
  const shimmed = txt => P.stampedCopy({ text: txt, nodes: P.buildSourceMap(txt).nodes },
    { shim: true }).replace(/ data-ds="\d+"/g, '');
  const mk = txt => new Promise(res => {
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', P.DECK_SANDBOX);
    f.style.cssText = HIDDEN_FRAME_CSS;
    f.tabIndex = -1;
    f.setAttribute('aria-hidden', 'true');
    document.body.appendChild(f);
    f.onload = () => {
      try {
        const h = A.win.location.hash;
        if (h) f.contentWindow.location.hash = h;
        navCall(f.contentWindow);
      } catch (e) { hush('verify: go to the slide', e); }
      settle(f).then(t => { f.remove(); res(t); });
    };
    f.srcdoc = shimmed(txt);
  });
  const settle = f => new Promise(done => {
    let last = null, same = 0;
    const t0 = performance.now();
    const poll = () => {
      let t = [];
      try { t = visible(f.contentDocument); } catch (e) { }
      const k = JSON.stringify(t);
      same = k === last ? same + 1 : 0;
      last = k;
      const el = performance.now() - t0;
      if ((el >= 900 && same >= 4) || el >= VERIFY_MAX_MS) done(t); else setTimeout(poll, 150);
    };
    setTimeout(poll, 300);
  });
  let patched;
  try { patched = P.applyPatchesToText(A.S.text, A.S.patches()); } catch (
    e) { status('Could not check: ' + e.message, 'err'); return; }
  const [a, b] = await Promise.all([mk(A.S.text), mk(patched)]);
  const bag = new Map();
  for (const x of a) bag.set(x, (bag.get(x) || 0) + 1);
  const added = [];
  for (const x of b) { if (bag.get(x)) bag.set(x, bag.get(x) - 1); else added.push(x); }
  const numLike = x => /^[\s\d.,\u00A0'_+-]*\d[\s\d.,\u00A0'_+-]*$/.test(x), num = x => x.replace(/[\s,\u00A0'_]/g, '');
  const same = (x, n) => x.trim() === n.trim() ||
    (numLike(x) && numLike(n) && (num(x) === num(n) || (items.some(it => it.data) && +num(x) === +num(n))));
  const ok = items.every(it => {
    const n = it.new || '';
    if (!n.trim() || n === it.old) return true;
    return added.some(x => same(x, n));
  });
  if (A.hist[A.hist.length - 1] !== h) {
    if (!ok && A.hist.includes(h)) {
      const d = dropEdit(h);
      A.lastDrop = d;
      if (d.ok)
        status('One edit was taken out: that text is set by the deck\'s own script, and the edited deck did not show the new text. Your later edits are kept. Ask AI for that one.',
          'warn');
      else {
        (A.badScript || (A.badScript = new Set())).add(h);
        status('An earlier text edit (text set by the deck\'s own script) did not show up when the edited deck was opened, and it cannot be taken out on its own: ' +
            d.why + '. Bake waits until it is undone: undo back to it (Ctrl+Z).', 'warn', [['Undo', () => undo()]]);
      }
    }
    A.lastVerify = { ok, added: added.length, late: true };
    return { ok };
  }
  const dw = items.find(it => it.data);
  if (ok)
    status(dw ? 'Changed in the deck\'s data' + (dw.data.label ? ' (' + dw.data.label + ')' : '') +
        ': LastPixel opened the edited deck and checked that it shows ' + dw.new.trim() + '. Bake saves it.'
        : 'Text changed. The deck\'s own script shows this text; LastPixel opened the edited deck and checked that it shows the new text.' +
        (A.breakNote || ''), A.breakNote ? 'warn' : 'ok');
  else {
    undo();
    status('Undone: this text is set by the deck\'s own script, and the edited deck did not show the new text. Ask AI for this one.',
      'warn', [['Ask AI', () => handOff(A.sel, 'changing the text of')]]);
  }
  A.lastVerify = { ok, added: added.length };
  return { ok };
}

const TR_A = '\uE0F1', TR_B = '\uE0F2', TR_MAX = 10;
const TR_HOOK = '<script>(function(){var M="' + TR_A +
  '",n=0;window.__dsTrHtml=function(){return n};function f(v){if(String(v).indexOf(M)>=0)n++}' +
  'function w(p,k){var d=Object.getOwnPropertyDescriptor(p,k);if(!d||!d.set)return;Object.defineProperty(p,k,{configurable:true,enumerable:d.enumerable,get:d.get,set:function(v){f(v);return d.set.call(this,v)}}' +
  ')}' +
  'w(Element.prototype,"innerHTML");w(Element.prototype,"outerHTML");var ia=Element.prototype.insertAdjacentHTML;Element.prototype.insertAdjacentHTML=function(p,h){f(h);return ia.call(this,p,h)}' +
  ';var dw=document.write;document.write=function(){f([].join.call(arguments,""));return dw.apply(document,arguments)}}' +
  ')()</script>';

async function traceScriptText(el, ed, after, it, why) {
  const S = A.S, gen = A.gen, old = it.old, nw = it.new, h0 = A.hist.length;
  const refuse = (more) => {
    if (A.S !== S || A.gen !== gen) return { ok: false };
    A.lastTrace = { ok: false, why: more };
    status('Not changed: ' + why + (more ? ' (' + more + ')' : '') + '.', 'warn',
      [['Ask AI', () => handOff(el, 'changing the text of', after)]]);
    return { ok: false };
  };
  const words = old.match(/[\p{L}\p{N}]{2,}|\p{N}/gu) || [], L = S.literals, cands = [];
  for (const l of [...L.lits, ...L.tpl]) {
    const key = l.kind + '@' + l.start, cur = S._curLit(key, l.cooked);
    if (!cur || cur.length > 4000) continue;
    if (words.some(w => cur.includes(w))) cands.push({ key, cur });
  }
  if (!cands.length) return refuse('');
  if (cands.length > TR_MAX) return refuse('too many strings in the script hold these words');
  const read = f => {
    const d = f.contentDocument, w = d.createTreeWalker(d.body, 4), out = [];
    let n;
    while ((n = w.nextNode())) {
      if (n.parentElement.closest('script,style,template')) continue;
      out.push(n.data);
    }
    return { t: out, html: f.contentWindow.__dsTrHtml ? f.contentWindow.__dsTrHtml() : 0 };
  };
  const run = txt => new Promise(res => {
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', P.DECK_SANDBOX);
    f.style.cssText = HIDDEN_FRAME_CSS;
    f.tabIndex = -1;
    f.setAttribute('aria-hidden', 'true');
    document.body.appendChild(f);
    const fin = v => { f.remove(); res(v); };
    f.onload = () => {
      try {
        const hs = A.win.location.hash;
        if (hs) f.contentWindow.location.hash = hs;
        navCall(f.contentWindow);
      } catch (e) { hush('trace: go to the slide', e); }
      const t0 = performance.now();
      let last = '', same = 0;
      const poll = () => {
        let r = { t: [], html: 0 };
        try { r = read(f); } catch (e) { hush('trace: read', e); }
        const k = r.t.join('\u0000'), hit = k.includes(TR_A);
        same = k === last ? same + 1 : 0;
        last = k;
        const ms = performance.now() - t0;
        if ((hit && same >= 3 && ms >= 600) || (!hit && ms >= 2500) || ms >= VERIFY_MAX_MS)
          fin(r);
        else
          setTimeout(poll, 150);
      };
      setTimeout(poll, 200);
    };
    let src = P.stampedCopy({ text: txt, nodes: P.buildSourceMap(txt).nodes },
      { shim: true }).replace(/ data-ds="\d+"/g, '');
    src = /<head[^>]*>/i.test(src) ? src.replace(/<head[^>]*>/i, m => m + TR_HOOK) : TR_HOOK + src;
    f.srcdoc = src;
  });
  let a = 0;
  while (a < old.length && a < nw.length && old[a] === nw[a]) a++;
  let b = 0;
  while (b < old.length - a && b < nw.length - a && old[old.length - 1 - b] === nw[nw.length - 1 - b])
    b++;
  const hits = [];
  for (const c of cands) {
    if (A.S !== S || A.gen !== gen) return { ok: false };
    const k = 'lit:' + c.key, had = S.state.has(k), prev = S.state.get(k);
    let txt;
    S.state.set(k, TR_A + c.cur + TR_B);
    try { txt = P.applyPatchesToText(S.text, S.patches()); } catch (e) {
      txt =
        null;
    } finally { if (had) S.state.set(k, prev); else S.state.delete(k); }
    if (txt == null) continue;
    const r = await run(txt), at = [];
    r.t.forEach((d, i) => {
      const p = d.indexOf(TR_A), q = d.indexOf(TR_B);
      if (p < 0 || q < p || d.indexOf(TR_A, p + 1) >= 0 || d.indexOf(TR_B, q + 1) >= 0) return;
      if (d.slice(0, p) + d.slice(p + 1, q) + d.slice(q + 1) !== old) return;
      at.push({ i, pre: d.slice(0, p), mid: d.slice(p + 1, q), suf: d.slice(q + 1) });
    });
    const m = at.find(x => x.i === it.trace.node) || (at.length === 1 ? at[0] : null);
    if (!m || m.mid !== c.cur) continue;
    if (a < m.pre.length || old.length - b > m.pre.length + m.mid.length) continue;
    if ((m.pre || m.suf) && !/[\s<]/.test(c.cur)) continue;
    hits.push({ c, m, html: r.html > 0 });
  }
  if (A.S !== S || A.gen !== gen || A.hist.length !== h0 || A.editing) return { ok: false };
  if (hits.length !== 1)
    return refuse(hits.length ? 'more than one string in the script could make it' : '');
  const { c, m, html } = hits[0];
  let seg = nw.slice(m.pre.length, nw.length - m.suf.length);
  if (html) seg = escHtml(seg);
  let report;
  const res = act('type', () => {
    S.setLiteral(c.key, seg);
    report = [{
      ok: true,
      scriptMade: true,
      how: 'traced to one ' + c.key.split('@')[0] + ' string (marked and found in a hidden copy of the deck)',
      key: c.key,
      value: seg,
      old,
      new: nw,
      traced: true
    }];
  }, { undo: () => { Mover.putHtml(el, ed.html); }, redo: () => { Mover.putHtml(el, after); } });
  if (!res.n) return refuse('');
  Mover.putHtml(el, after);
  A.lastReport = report;
  A.lastTrace = { ok: true, key: c.key };
  drawSel();
  refresh();
  status('This text is set by the deck\'s own script; LastPixel followed it to one string in the file and is checking that the edited deck shows it...');
  return verifyScriptEdit(A.hist[A.hist.length - 1], report);
}

function zoomKey(e) {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || !A.frame || !A.S || e.type !== 'keydown') return false;
  const k = e.key, c = e.code;
  if (k === '+' || k === '=' || c === 'NumpadAdd') { zoomStep(1); return true; }
  if (k === '-' || k === '_' || c === 'NumpadSubtract') { zoomStep(-1); return true; }
  if ((k === '0' || c === 'Numpad0' || c === 'Digit0') && !e.shiftKey) { setZoom(null); return true; }
  return false;
}

function onKey(e) {
  dropGone();
  if ((e.ctrlKey || e.metaKey) && e.altKey && !e.shiftKey && (e.code === 'Digit1' || e.key === '1') &&
      !A.editing) { toggleRail(); return true; }
  if (zoomKey(e)) return true;
  if (FX && FX.key(e)) return true;
  if (TK && TK.key(e)) return true;
  if (X2 && X2.key(e)) return true;
  if (e.key === 'Escape' && A.cancelDrag) { A.cancelDrag(); return true; }
  {
    const ae = document.activeElement;
    if (!A.sel && (A.ready || slideWork()) && ((ae && ae.closest && ae.closest('#slides')) || A.railActive) &&
        railKey(e))
      return true;
  }
  if (e.key === 'Tab' && A.mode === 'edit' && document.activeElement === A.frame) {
    const c = $('slides').querySelector('li.cur');
    (e.shiftKey || !c ? $('bOpen') : c).focus();
    return true;
  }
  const k = e.key, mod = e.ctrlKey || e.metaKey;
  if (mod && (k === 'z' || k === 'Z') && !e.shiftKey) { undo(); return true; }
  if (mod && (k === 'y' || k === 'Y' || ((k === 'z' || k === 'Z') && e.shiftKey))) { redo(); return true; }
  if (mod && (k === 's' || k === 'S')) { bake(); return true; }
  if (mod && (k === 'o' || k === 'O')) { pickAndOpen(); return true; }
  if (mod && (k === 'd' || k === 'D')) { doDuplicate(); return true; }
  if (!A.ready) return false;
  if (k === 'Delete' || k === 'Backspace') { doDelete(); return true; }
  if (k === 'Escape') { select(null); return true; }
  if ((k === 'Enter' || k === 'F2') && A.sel) { openText(A.sel); return true; }
  if (k === 'ArrowUp' && e.altKey) { selectParent(); return true; }
  const step = e.shiftKey ? 10 : 1;
  if (A.sel && /^Arrow/.test(k)) {
    nudge(k === 'ArrowLeft' ? -step : k === 'ArrowRight' ? step : 0, k === 'ArrowUp' ? -step : k === 'ArrowDown'
        ? step : 0);
    return true;
  }
  if (k === 'PageDown' || (!A.sel && k === 'ArrowDown')) { goSlide(A.cur + 1); return true; }
  if (k === 'PageUp' || (!A.sel && k === 'ArrowUp')) { goSlide(A.cur - 1); return true; }
  return false;
}

document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
    e.preventDefault();
    if ($('modal').hidden) bake();
    return;
  }
  if (!$('modal').hidden) return;
  if (PZ && PZ.key(e)) { e.preventDefault(); return; }
  const t = e.target;
  if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.tagName === 'SELECT')) return;
  if (t && t.closest && t.closest('button,a,summary,[role=menuitem]') && (e.key === 'Enter' || e.key === ' '))
    return;
  if (A.mode !== 'edit' && !(e.ctrlKey || e.metaKey)) return;
  if (onKey(e)) e.preventDefault();
});

$('selbox').addEventListener('pointerdown', e => {
  if (!e.isTrusted || e.pointerType !== 'touch') return;
  const r = $('stage').getBoundingClientRect();
  if (touchDown(e, { x: e.clientX - r.left, y: e.clientY - r.top },
    null)) { e.stopImmediatePropagation(); e.preventDefault(); }
}, true);
$('selbox').addEventListener('pointerdown', e => {
  const h = e.target.dataset && e.target.dataset.h;
  if (!h || !A.sel) return;
  e.preventDefault();
  e.stopPropagation();
  commitText();
  const el = A.sel, x0 = e.clientX, y0 = e.clientY, box = $('selbox'), w0 = box.offsetWidth, h0 = box.offsetHeight;
  e.target.setPointerCapture(e.pointerId);
  if (h === 'se' && LO && LO.cur()) { LO.pull(e, w0, h0); return; }
  if (h === 'se' && !e.shiftKey && GR && GR.scalesBox(el)) { GR.pullBox(e, el, w0, h0); return; }
  if (/^(se|e|s)$/.test(h) && !e.shiftKey && scalesText(el)) {
    const turn = Math.abs(((Mover.parseDeg(A.win.getComputedStyle(el).rotate) || 0) % 180 + 180) % 180 - 90) < 45,
      mode = h === 'se' ? 'corner' : (h === 'e') !== turn ? 'side' : 'bottom', t = e.target, lab = $('rotlab'),
      st = $('stage').getBoundingClientRect();
    let T0 = null, last = e, pl = null, raf = 0;
    const paint = () => {
      raf = 0;
      if (!T0) T0 = Mover.textPull(el);
      const rx = Math.max(0.02, (w0 + last.clientX - x0) / w0), ry = Math.max(0.02, (h0 + last.clientY - y0) / h0),
        one = h === 'e' ? rx : ry;
      pl = T0.plan(mode, mode === 'corner' ? rx : one, mode === 'corner' ? ry : one);
      drawSel();
      lab.hidden = false;
      lab.textContent = mode === 'side' && Math.abs(pl.f - 1) < 0.002
        ? Math.round(pl.w == null ? el.offsetWidth : pl.w) + ' wide' : Math.round(pl.to) + ' px text';
      const lx = last.clientX - st.left, ly = last.clientY - st.top;
      lab.style.left = Math.max(4, Math.min(lx + 16, st.width - lab.offsetWidth - 4)) + 'px';
      lab.style.top = Math.max(4, ly + 18 > st.height - 28 ? ly - 34 : ly + 18) + 'px';
    };
    const stop = () => {
      A.cancelDrag = null;
      lab.hidden = true;
      cancelAnimationFrame(raf);
      t.removeEventListener('pointermove', go);
      t.removeEventListener('pointerup', end);
      t.removeEventListener('pointercancel', quit);
      if (T0) T0.end();
    };
    const go = ev => { last = ev; if (!raf) raf = requestAnimationFrame(paint); };
    const end = ev => {
      last = ev;
      const far = Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) >= 2;
      if (far) paint();
      stop();
      if (!far || !pl || (Math.abs(pl.f - 1) < 0.002 && pl.w == null && pl.h == null)) { drawSel(); return; }
      doScaleText(el, pl);
    };
    const quit = () => {
      stop();
      drawSel();
      status('Resize cancelled: nothing changed.');
    };
    t.addEventListener('pointermove', go);
    t.addEventListener('pointerup', end);
    t.addEventListener('pointercancel', quit);
    A.cancelDrag = quit;
    return;
  }
  const keep = h === 'se' && /^(IMG|VIDEO)$/i.test(el.tagName) && w0 > 8 && h0 > 8, at = ev => {
    let dx = h.includes('e') ? ev.clientX - x0 : 0, dy = h.includes('s') ? ev.clientY - y0 : 0;
    if (keep && !ev.shiftKey) {
      const w = w0 - 4, k = h0 - 4, f = Math.max(0.02, 1 + (dx * w + dy * k) / (w * w + k * k));
      dx = w * (f - 1);
      dy = k * (f - 1);
    }
    return [dx, dy];
  };
  const mv = ev => {
    const [dx, dy] = at(ev);
    box.style.width = Math.max(8, w0 + dx) + 'px';
    box.style.height = Math.max(8, h0 + dy) + 'px';
  };
  const up = ev => {
    A.cancelDrag = null;
    e.target.removeEventListener('pointermove', mv);
    e.target.removeEventListener('pointerup', up);
    const [dx, dy] = at(ev);
    if (Math.abs(dx) + Math.abs(dy) < 2) { drawSel(); return; }
    doResize(el, dx / A.scale, dy / A.scale, h === 'e' ? 'x' : h === 's' ? 'y' : 'xy');
  };
  e.target.addEventListener('pointermove', mv);
  e.target.addEventListener('pointerup', up);
  A.cancelDrag = () => {
    A.cancelDrag = null;
    e.target.removeEventListener('pointermove', mv);
    e.target.removeEventListener('pointerup', up);
    box.style.width = w0 + 'px';
    box.style.height = h0 + 'px';
    drawSel();
    status('Resize cancelled: nothing changed.');
  };
});

$('selbox').addEventListener('pointerdown', e => {
  if (!(e.target.dataset && e.target.dataset.h === 'rot') || !A.sel) return;
  e.preventDefault();
  e.stopPropagation();
  commitText();
  const el = A.sel, st = $('stage').getBoundingClientRect(), cs = A.win.getComputedStyle(el),
    r = frameToStage(el.getBoundingClientRect());
  const base = Mover.parseDeg(cs.rotate);
  if (base == null) {
    status('This part already turns around another axis; rotate it with AI.', 'warn',
      [['Ask AI', () => handOff(el, 'rotating')]]);
    return;
  }
  const cx = st.left + r.x + r.w / 2, cy = st.top + r.y + r.h / 2, a0 = Math.atan2(e.clientY - cy, e.clientX - cx),
    before = el.getAttribute('style'), lab = $('rotlab');
  let ang = base;
  e.target.setPointerCapture(e.pointerId);
  const mv = ev => {
    let a = base + (Math.atan2(ev.clientY - cy, ev.clientX - cx) - a0) * 180 / Math.PI;
    a = ((a % 360) + 540) % 360 - 180;
    if (ev.shiftKey)
      a = Math.round(a / 15) * 15;
    else {
      const q = Math.round(a / 90) * 90;
      a = Math.abs(a - q) <= 2 ? q : Math.round(a);
    }
    if (a === -180) a = 180;
    ang = a;
    el.style.setProperty('transition', 'none', 'important');
    el.style.setProperty('rotate', a + 'deg', 'important');
    lab.hidden = false;
    lab.textContent = a + '\u00b0';
    const lx = ev.clientX - st.left, ly = ev.clientY - st.top;
    lab.style.left = Math.min(lx + 14, st.width - lab.offsetWidth - 4) + 'px';
    lab.style.top = (ly < 34 ? ly + 18 : ly - 30) + 'px';
  };
  const up = () => {
    A.cancelDrag = null;
    e.target.removeEventListener('pointermove', mv);
    e.target.removeEventListener('pointerup', up);
    lab.hidden = true;
    restoreStyle(el, before);
    if (Math.abs(ang - base) < 0.05) { drawSel(); return; }
    doRotate(el, ang);
  };
  e.target.addEventListener('pointermove', mv);
  e.target.addEventListener('pointerup', up);
  A.cancelDrag = () => {
    A.cancelDrag = null;
    e.target.removeEventListener('pointermove', mv);
    e.target.removeEventListener('pointerup', up);
    lab.hidden = true;
    restoreStyle(el, before);
    drawSel();
    status('Turn cancelled: nothing changed.');
  };
});

const GEO_WATCH_MS = 4000, GEO_WATCH_MAX_MS = 8000;
const HIDDEN_FRAME_CSS = 'position:fixed;left:0;top:0;width:' + FRAME_W + 'px;height:' + FRAME_H +
  'px;transform:scale(.001);transform-origin:0 0;opacity:0;pointer-events:none;border:0;z-index:-1';
const LATE_MIN_MS = 1000, LATE_MAX_MS = 4500;

async function lateReplay(f, items, read, key, ids) {
  const w = f.contentWindow, d = f.contentDocument;
  if (!w || !d) return null;
  const pause = ms => new Promise(z => setTimeout(z, ms)),
    fire = (t, ev) => { try { t.dispatchEvent(ev); } catch (e) { hush('late check: event', e); } };
  for (const g of items) {
    let e = null;
    try {
      const nid = ids.get(g.id);
      e = nid != null ? d.querySelector('[' + P.STAMP + '="' + nid + '"]') : null;
    } catch (x) { e = null; }
    if (e && !e.closest('a[href],form,[type=submit]'))
      fire(e, new w.MouseEvent('click', { bubbles: true, cancelable: true, view: w }));
  }
  await pause(300);
  const sl = [...new Set(items.map(g => slideIndexOf(g.el)).filter(i => i >= 0))], n = A.det && A.det.count || 0;
  let went = false;
  if (sl.length && n > 1) {
    try {
      for (const s of sl) { await hiddenGoTo(w, s === n - 1 ? s - 1 : s + 1); await hiddenGoTo(w, s); }
      went = true;
    } catch (e) { hush('late check: slides', e); }
  }
  if (!went)
    for (const k of ['ArrowRight', 'ArrowLeft']) {
      const c = k === 'ArrowRight' ? 39 : 37;
      fire(d, new w.KeyboardEvent('keydown',
        { key: k, code: k, keyCode: c, which: c, bubbles: true, cancelable: true }));
      fire(d, new w.KeyboardEvent('keyup', { key: k, code: k, keyCode: c, which: c, bubbles: true }));
      await pause(400);
    }
  fire(w, new w.Event('resize'));
  const t0 = Date.now();
  let last = key(read()), still = Date.now();
  while (Date.now() - t0 < LATE_MAX_MS) {
    await pause(250);
    const k = key(read());
    if (k !== last) {
      last = k;
      still = Date.now();
      A.geoChanges++;
    } else if (Date.now() - t0 >= LATE_MIN_MS && Date.now() - still >= 600) break;
  }
  A.geoLateMs = Date.now() - t0;
  return read();
}

async function hiddenGoTo(w, i) {
  const sc = w.document.createElement('script');
  sc.textContent = DSFIND_SRC;
  if (!w.DSFind) { w.document.documentElement.appendChild(sc); sc.remove(); }
  const a = A.det && adapterForCopy(A.det);
  if (!w.__dsDet) {
    if (a) {
      const ad = Object.assign({}, a);
      delete ad.count;
      delete ad.currentFn;
      await w.DSFind.useAdapter(ad);
    } else
      await w.DSFind.detect({ noNav: true, loadMaxMs: 2000 });
    w.__dsDet = 1;
  }
  await w.DSFind.goTo(i);
  try { await w.DSFind.settle({ maxMs: 1500 }); } catch (e) { }
}

async function checkGeometry(patches) {
  for (const g of A.geo.values())
    g.live = new Set([...g.props].filter(p => A.S.curStyle(g.id, p, '') !== g.orig[p]));
  for (const g of A.geo.values())
    if (!(g.el && g.el.isConnected && g.el.ownerDocument === A.doc)) {
      let e = null;
      try {
        for (const x of A.doc.querySelectorAll('[' + P.STAMP + '="' + g.id + '"]'))
          if (!x.hasAttribute('data-ds-s')) { e = x; break; }
      } catch (err) { }
      if (e) g.el = e;
    }
  const items = [...A.geo.values()].filter(g => g.el && g.el.isConnected && g.el.ownerDocument === A.doc &&
      g.el.ownerDocument.defaultView && g.live.size);
  A.geoLateMs = 0;
  A.geoLate = 0;
  if (!items.length) return null;
  const val = (el, p) => el.ownerDocument.defaultView.getComputedStyle(el).getPropertyValue(p).trim();
  const want = new Map(items.map(g => [g.id, [...g.live].map(p => [p, val(g.el, p)])]));
  const txt = P.applyPatchesToText(A.S.text, patches), sm = P.buildSourceMap(txt);
  const byStart = new Map();
  for (const n of sm.nodes) if (!n.implied && !byStart.has(n.start)) byStart.set(n.start, n);
  const ids = new Map();
  for (const g of items) {
    const o = A.S.node(g.id);
    let shift = 0;
    for (const p of patches) if (p.end <= o.start) shift += p.text.length - (p.end - p.start);
    const n = byStart.get(o.start + shift);
    if (n && n.tag === o.tag) ids.set(g.id, n.id);
  }
  let firstRef = () => null;
  const got = await new Promise(res => {
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', P.DECK_SANDBOX);
    f.style.cssText = HIDDEN_FRAME_CSS;
    f.width = FRAME_W;
    f.height = FRAME_H;
    f.tabIndex = -1;
    f.setAttribute('aria-hidden', 'true');
    document.body.appendChild(f);
    f.onload = () => {
      try {
        const h = A.win.location.hash;
        if (h) f.contentWindow.location.hash = h;
        navCall(f.contentWindow);
      } catch (e) { hush('geometry: go to the slide', e); }
      const read = () => {
        const out = new Map();
        try {
          for (const g of items) {
            const nid = ids.get(g.id);
            const e = nid != null && f.contentDocument.querySelector('[' + P.STAMP + '="' + nid + '"]');
            if (e) out.set(g.id, [...g.live].map(p => [p, val(e, p)]));
          }
        } catch (e) { }
        return out;
      };
      const key = m => JSON.stringify([...m]);
      let last = null, stillSince = Date.now(), first = null;
      const t0 = Date.now();
      A.geoChanges = 0;
      firstRef = () => first;
      const tick = () => {
        const cur = read(), k = key(cur), now = Date.now();
        if (last != null && k !== last) { stillSince = now; A.geoChanges++; }
        last = k;
        if ((now - t0 >= GEO_WATCH_MS && now - stillSince >= 900) || now - t0 > GEO_WATCH_MAX_MS) {
          A.geoWatchedMs = now - t0;
          first = cur;
          lateReplay(f, items, read, key, ids).then(fin => { f.remove(); res(fin || cur); }, e => {
            hush('late check', e);
            f.remove();
            res(cur);
          });
          return;
        }
        setTimeout(tick, 250);
      };
      setTimeout(tick, 250);
    };
    f.srcdoc = P.stampedCopy(sm, { shim: true });
  });
  const eq = (a, b) => {
    if (a === b) return true;
    const x = a.split(/\s+/), y = b.split(/\s+/);
    return x.length === y.length && x.every((v, i) => {
      const m = parseFloat(v), n = parseFloat(y[i]);
      return !isNaN(m) && !isNaN(n) && Math.abs(m - n) <= 0.5;
    });
  };
  const bad = [], ok = [], unchecked = [];
  for (const g of items) {
    const w = want.get(g.id), b = got.get(g.id);
    if (!b) { unchecked.push(g); continue; }
    const diff = w.filter(([p, v], i) =>
        !eq(v, b[i][1])).map(([p, v]) => ({ prop: p, here: v, saved: b.find(x => x[0] === p)[1] }));
    const f0 = firstRef(), b0 = f0 && f0.get(g.id),
      late = !!(diff.length && b0 && w.every(([p, v], i) => eq(v, b0[i][1])));
    if (diff.length) bad.push({ g, diff, late }); else ok.push(g);
  }
  A.geoLate = bad.filter(x => x.late).length;
  return { ok, bad, unchecked };
}

function editName(k) {
  const h = A.hist[k];
  return '"' + h.label + '"' + (h.slide >= 0 && A.det && A.det.count > 1 ? ' on slide ' + (h.slide + 1) : '') +
    ' (edit ' + (k + 1) + ' of ' + A.hist.length + ')';
}

async function firstBadEdit(fails) {
  const H = A.hist.slice(), S = A.S, ops = H.map(h => h.n);
  let at = H.length;
  const goTo = m => {
    while (at > m) { at--; for (let i = 0; i < ops[at]; i++) S.undo(); }
    while (at < m) { for (let i = 0; i < ops[at]; i++) S.redo(); at++; }
  };
  try {
    goTo(0);
    if (await fails(0)) return -1;
    let lo = 0, hi = H.length;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      goTo(mid);
      if (await fails(mid)) hi = mid; else lo = mid;
    }
    return hi - 1;
  }
    finally { goTo(H.length); }
}

function dropEdit(h) {
  const i = A.hist.indexOf(h);
  if (i < 0) return { ok: false, why: 'that edit is not in the history any more' };
  if (i === A.hist.length - 1) {
    undo();
    A.redo.pop();
    return { ok: true, last: true };
  }
  if (h.slideOp) return { ok: false, why: 'it added, removed or moved a slide' };
  const H = A.S.history, total = A.hist.reduce((s, x) => s + x.n, 0);
  if (total !== H.length) return { ok: false, why: 'the history holds restored edits' };
  const s = A.hist.slice(0, i).reduce((t, x) => t + x.n, 0), mine = H.slice(s, s + h.n),
    keys = new Set(mine.map(x => x.key));
  if (H.slice(s + h.n).some(x => keys.has(x.key)))
    return { ok: false, why: 'a later edit changed the same part' };
  for (let k = mine.length - 1; k >= 0; k--) {
    const x = mine[k];
    if (x.prev === undefined) A.S.state.delete(x.key); else A.S.state.set(x.key, x.prev);
  }
  H.splice(s, h.n);
  A.hist.splice(i, 1);
  A.redo = [];
  A.S.redoStack = [];
  A.editSeq = (A.editSeq || 0) + 1;
  if (h.gen !== A.gen || A.drawLoop)
    redraw(A.cur, 'One edit removed: ' + h.label);
  else {
    try { h.undo(); } catch (e) { hush('drop one edit', e); }
    if (X2) X2.sync();
    refresh();
    renderChatContext();
    drawSel();
  }
  return { ok: true };
}

function undoBack(k) {
  return async () => {
    const n = A.hist.length - k;
    for (let i = 0; i < n && A.hist.length > k; i++) await undo();
  }
}
function undoWords(k) {
  const n = A.hist.length - k;
  return n <= 1 ? ['Undo', undoBack(k)] : ['Undo ' + n + ' edits', undoBack(k)];
}

async function bakeRefused(e) {
  A.lastRefusedBake = { error: String(e && e.message || e) };
  const k = await firstBadEdit(() => { try { A.S.patches(); return false; } catch (x) { return true; } });
  A.lastRefusedBake.edit = k;
  const which = k >= 0 ? ' The edit that causes this is ' + editName(k) +
    (k < A.hist.length - 1 ? '; Undo goes back through the newer edits to it' : '') + '.' : '';
  status('Bake refused, nothing written: two of your edits change the same part of the file in ways that cannot both be saved.' +
      which + ' Undo it, or ask AI to make the change.', 'warn',
    [k >= 0 ? undoWords(k) : ['Undo', undo], ['Ask AI', () => {
      openChat();
      renderChatContext();
      $('ask').focus();
    }]]);
  $('status').title = 'For AI: ' + A.lastRefusedBake.error;
  return { error: A.lastRefusedBake.error, edit: k };
}

async function bake() {
  if (A.baking) return { busy: true };
  if (preloadLive() && !A.noConnect) {
    const c = await connectPreload('bake');
    if (!A.handle) return Object.assign({ notConnected: true }, c);
    if (c && c.changed) return Object.assign({ notBaked: true }, c);
  }
  if (A.redrawing) await A.redrawing;
  A.baking = true;
  try { return await bakeInner(); } finally { A.baking = false; }
}

function blockedMsg(why) {
  return 'Saving into the file is blocked in this browser (permission: ' + String(why).replace(/^error: /, '') +
    '). Your organisation may block it (Edge policy DefaultFileSystemWriteGuardSetting = 2). Nothing was written. Download copy saves the edited deck to your downloads folder.';
}

const POLICY_MSG = 'This computer blocks saving to files from the browser. Download the edited copy instead.';

function blocked(bytes, policy, why) {
  const act = bytes ? [['Download copy', () => {
    download(new Blob([bytes], { type: 'text/html' }), A.name);
    status('Downloaded ' + A.name, 'ok');
  }]] : [];
  status(policy ? POLICY_MSG : blockedMsg(why), 'warn', act);
  A.lastBlocked = { policy: !!policy, why: String(why) };
}

function checkFailed(which, err) {
  busy('');
  A.lastCheckFail = { which, error: String(err && err.message || err) };
  status('Could not check the deck, so nothing was written.', 'warn',
    [['Bake anyway', () => { A.skipFailed = which; bake().finally(() => { A.skipFailed = null; }); }],
      ['Ask AI', () => {
        const ask = $('ask');
        if (!ask.value.trim() || ask.value === A.askAuto)
          A.askAuto = ask.value = 'LastPixel could not check my edits (' + which + ' check: ' +
          A.lastCheckFail.error.slice(0, 80) + '). Please make them in the file.';
        openChat();
        renderChatContext();
        ask.focus();
      }]]);
  A.refused = null;
  return { checkFailed: which, error: A.lastCheckFail.error, written: false };
}

const testThrow = k => {
  if (DS_TEST && A.testThrow && A.testThrow[k]) throw new Error('test: ' + k + ' check made to fail');
};

async function diskChanged(bytes, nEdits, late) {
  const f = await A.handle.getFile(), base = A.restoredBase || A.file.bytes;
  if (f.lastModified === A.stamp.lastModified && f.size === A.stamp.size) return null;
  const now = new Uint8Array(await f.arrayBuffer());
  if (sameBytes(now, base)) { A.stamp = { lastModified: f.lastModified, size: f.size }; return null; }
  if (late) {
    status('Not saved: ' + A.name +
        ' was changed by something else (perhaps the AI) while Bake was waiting. Saving now would overwrite that change, so nothing was written.',
      'warn', [['Reload from disk', () => {
        A.hist = [];
        A.restored = false;
        reloadFromDisk(true);
      }], ['Download my version',
        () => download(new Blob([bytes], { type: 'text/html' }), baseName(A.name) + '.lastpixel-copy.html')]]);
    return { conflict: true, late: true };
  }
  const c = await modal('The file changed on disk', '<p><b>' + escHtml(A.name) +
      '</b>' +
      ' was changed by something else (perhaps the AI) after you opened it. Saving now would overwrite that change, so nothing was written.</p>' +
      '<p>Put your ' +
      plural(nEdits, 'LastPixel edit') +
      ' on top of the new version (you see the result before anything is saved), reload the new version (your edits will be dropped), or download your version as a separate copy.</p>',
    [['Cancel', 'cancel'], ['Download my version', 'dl'], ['Reload from disk', 'reload'],
      ['Put my edits on top', 'merge', true]]);
  if (c === 'merge') { const m = await mergeMine(); return { conflict: true, choice: c, merge: m }; }
  if (c === 'reload') {
    A.hist = [];
    A.restored = false;
    await reloadFromDisk(true);
  }
  if (c === 'dl')
    download(new Blob([bytes], { type: 'text/html' }), baseName(A.name) + '.lastpixel-copy.html');
  status('Not saved: the file had changed on disk.', 'warn');
  return { conflict: true, choice: c };
}

async function bakeInner() {
  commitText();
  if (A.S && !A.hist.length && !A.restored) { status('Nothing to bake: no edits yet.'); return { nothing: true }; }
  if (A.handle && A.S && (A.hist.length || A.restored)) {
    let pre = null;
    try { pre = A.S.patches().length || (A.restored ? 1 : 0); } catch (e) { hush('bake', e); }
    if (pre) {
      let perm = 'granted', q = null;
      try {
        q = perm = await A.handle.queryPermission({ mode: 'readwrite' });
        if (perm !== 'granted') perm = await A.handle.requestPermission({ mode: 'readwrite' });
      } catch (e) { perm = 'error: ' + e.message; }
      if (perm !== 'granted') {
        let bytes0 = null;
        try { bytes0 = P.concatParts(A.S.bake('splice').parts); } catch (e) { hush('bake', e); }
        blocked(bytes0, q === 'denied', perm);
        return { error: 'permission ' + perm, policy: q === 'denied' };
      }
    }
  }
  if (A.verifying) {
    busy('Checking the last text edit...');
    try { await A.verifying; } catch (e) { hush('bake', e); }
    busy('');
    A.verifying = null;
  }
  if (!A.S) return { error: 'no deck' };
  if (A.badScript && A.hist.some(h => A.badScript.has(h))) {
    status('Not baked: a text edit in text set by the deck\'s own script did not show up when the edited deck was opened, so it would change the deck\'s script and not its text. Undo back to it (Ctrl+Z), then Bake.',
      'warn', [['Undo', () => undo()]]);
    return { error: 'a script-text edit failed its check' };
  }
  if (!A.hist.length && !A.restored) { status('Nothing to bake: no edits yet.'); return { nothing: true }; }
  let b;
  try { b = A.S.bake('splice'); } catch (e) { return bakeRefused(e); }
  if (!b.patches.length && !A.restored) {
    A.cancelOut = A.editSeq || 0;
    refresh();
    status('Nothing to bake: the edits cancel out, so the file already matches what you see.');
    return { nothing: true };
  }
  const bytes = P.concatParts(b.parts), nEdits = A.hist.length + (A.restored ? 1 : 0) , wasRestored = !!A.restored,
    before = A.det ? A.det.count : 0, curBefore = A.cur, nSlideOps = A.hist.filter(h => h.slideOp).length,
    fileBefore = A.fileCount;
  const changed = b.patches.reduce((s, p) => s + (p.end - p.start) + p.text.length, 0);
  let geo = null;
  if (A.geo.size) {
    busy('Checking that moved and resized parts show the same in the saved deck...');
    try { testThrow('geometry'); geo = await checkGeometry(A.S.patches()); } catch (e) {
      if (A.skipFailed !== 'geometry') return checkFailed('geometry', e);
      geo = { ok: [], bad: [], unchecked: [], error: e.message };
    }
    busy('');
    if (geo && geo.bad.length) {
      const fmtD = x => x.diff.map(d => d.prop + ' ' + escHtml(d.here) + ' in LastPixel, ' + escHtml(d.saved) +
          ' in the saved deck').join('; ');
      const list = geo.bad.map(x => '<li>&lt;' + escHtml(x.g.el.tagName.toLowerCase()) + '&gt;' +
          ((x.g.el.textContent || '').trim() ? ' ' + escHtml(x.g.el.textContent.trim().slice(0, 40))
              : (x.g.el.id ? ' #' + escHtml(x.g.el.id) : '')) + ': ' + fmtD(x) +
              (x.late ? ' (it showed as in LastPixel at first; a click or a slide change sets it back)' : '') +
              '</li>').join('');
      A.lastGeo = { bad: geo.bad.map(x => ({ tag: x.g.el.tagName.toLowerCase(), diff: x.diff, late: !!x.late })),
        watchedMs: A.geoWatchedMs, lateMs: A.geoLateMs };
      const c = await modal('Some edits would not show in the saved deck',
        '<p>LastPixel opened the saved deck in a hidden frame and watched it for ' +
          Math.round((A.geoWatchedMs || GEO_WATCH_MS) / 1000) + ' s' +
          (A.geoLateMs ? ', then clicked the moved parts and showed their slides again' : '') +
          '. Its own script sets the position or size of ' + (geo.bad.length === 1 ? 'this part' : 'these parts') +
          ' again, so ' + (geo.bad.length === 1 ? 'the edit does' : 'the edits do') + ' not show:</p><ul>' + list +
          '</ul><p class="small">' +
          'Nothing has been written yet. AI can change the deck\'s script instead. "Bake anyway" saves the other edits too, and these parts will look unchanged.</p>',
        [['Cancel', 'cancel'], ['Bake anyway', 'anyway'], ['Ask AI', 'claude', true]]);
      if (c === 'claude') {
        const x = geo.bad[0];
        status('Not baked. Ask AI to change the deck\'s script for this part.', 'warn');
        handOff(x.g.el, 'moving or resizing (the deck\'s own script resets its inline style when the slide shows)');
        return { geometry: A.lastGeo, choice: c };
      }
      if (c !== 'anyway') {
        status('Bake cancelled: ' + plural(geo.bad.length, 'edit') + ' would not show in the saved deck.', 'warn');
        return { geometry: A.lastGeo, choice: c };
      }
    }
  }
  let col = null;
  if (CP) {
    const txt = P.applyPatchesToText(A.S.text, A.S.patches());
    busy('Checking that changed colours show the same in the saved deck...');
    try { testThrow('colour'); col = await CP.bakeCheck(txt, P.buildSourceMap(txt)); } catch (e) {
      if (A.skipFailed !== 'colour') return checkFailed('colour', e);
      col = { bad: [], error: e.message };
    }
    busy('');
    A.lastColCheck = col && { ok: col.ok, bad: col.bad.length, error: col.error || null };
    if (col && col.bad.length) {
      const list = [...new Set(
        col.bad.map(x => '<li>&lt;' + escHtml(x.el.localName) + (x.pseudo ? escHtml(x.pseudo) : '') + '&gt; ' +
            escHtml(x.prop) + ' on slide ' + (x.slide + 1) + '</li>'))].slice(0, 8).join('');
      const c = await modal('Some colour changes would not show in the saved deck',
        '<p>LastPixel opened the saved deck in a hidden frame. ' +
          (col.bad.length === 1 ? 'This part still shows' : 'These parts still show') +
          ' the old colour there:</p><ul>' + list +
          '</ul><p class="small">Nothing has been written yet. AI can change the deck instead. "Bake anyway" saves the other edits too.</p>',
        [['Cancel', 'cancel'], ['Bake anyway', 'anyway'], ['Ask AI', 'claude', true]]);
      if (c === 'claude') {
        status('Not baked. Ask AI to change the colour.', 'warn');
        handOff(col.bad[0].el.isConnected ? col.bad[0].el : null,
          'changing a colour (the saved deck still shows the old colour on ' + col.bad[0].prop + ')');
        return { colour: A.lastColCheck, choice: c };
      }
      if (c !== 'anyway') {
        status('Bake cancelled: ' + plural(col.bad.length, 'colour change') + ' would not show in the saved deck.',
          'warn');
        return { colour: A.lastColCheck, choice: c };
      }
    }
  }
  if (X2) { const pc = await X2.bakeCheck(); if (pc) return pc; }
  if (TK) { const tc = await TK.bakeCheck(); if (tc) return tc; }
  if (DK) {
    let dc;
    try { dc = await DK.bakeCheck(P.applyPatchesToText(A.S.text, A.S.patches())); } catch (
      e) { if (A.skipFailed !== 'data') return checkFailed('data', e); }
    if (dc) return dc;
  }
  let g = null;
  A.guardSkipped = false;
  try {
    testThrow('guard');
    g = await bakeGuard(P.applyPatchesToText(A.S.text, A.S.patches()));
  } catch (e) { busy(''); if (A.skipFailed !== 'guard') return checkFailed('guard', e); }
  if (g) {
    const ask = $('ask');
    A.pendingExtra = 'LastPixel note: Bake was stopped and the file is unchanged, because ' + g +
      '. Make the change below in the file so the deck keeps working.';
    if (!ask.value.trim() || ask.value === A.askAuto)
      A.askAuto = ask.value = 'My edits (' + A.hist.map(h => h.label).join(', ') +
      ') would break this deck when saved. Please make them safely.';
    A.askKey = askKey();
    const lg = A.lastGuard, k = A.hist.length > 1
      ? await firstBadEdit(m =>
          bakeGuard(P.applyPatchesToText(A.S.text, A.S.patches()), A.hist.slice(0, m)).then(x => !!x, () => true))
          : A.hist.length - 1;
    A.lastGuard = lg;
    A.lastGuard.edit = k;
    busy('');
    const which = k < 0 ? ' Undo your edits (Ctrl+Z)' : k === A.hist.length - 1
      ? ' The edit that does this is the last one, ' + editName(k) + '. Undo it (Ctrl+Z)'
      : ' The edit that does this is ' + editName(k) +
      ', not the last one. Undo goes back through the newer edits to it (the button does this)';
    status('Not saved: ' + g + '. Nothing was written.' + which + ', or ask AI to make the change.', 'warn',
      [k >= 0 ? undoWords(k) : ['Undo', undo], ['Ask AI', () => {
        openChat();
        renderChatContext();
        ask.focus();
      }]]);
    return { guard: g, edit: k };
  }
  const reuse = reusableDet();
  if (A.handle) {
    let perm = 'granted';
    try {
      perm = await A.handle.queryPermission({ mode: 'readwrite' });
      if (perm !== 'granted') perm = await A.handle.requestPermission({ mode: 'readwrite' });
    } catch (e) { perm = 'error: ' + e.message; }
    if (perm !== 'granted') { blocked(bytes, false, perm); return { error: 'permission ' + perm }; }
    { const cf = await diskChanged(bytes, nEdits); if (cf) return cf; }
    const bk = await backup();
    if (bk === 'cancel') { status('Bake cancelled.'); return { cancelled: true }; }
    if (bk === 'cancel-full') return { cancelled: true, backupFull: true };
    { const cf = await diskChanged(bytes, nEdits, true); if (cf) return cf; }
    try {
      const wr = await A.handle.createWritable();
      await wr.write(new Blob(b.parts));
      await wr.close();
    }
      catch (e) {
        if (!/NotAllowed|Security|NoModification|InvalidState/.test(e && e.name || '')) throw e;
        blocked(bytes, true, e.name);
        return { error: 'blocked ' + e.name, policy: true };
      }
    const f2 = await A.handle.getFile();
    const back = new Uint8Array(await f2.arrayBuffer());
    if (!sameBytes(back, bytes)) {
      status('Written, but reading the file back gave different bytes. Check the file.' +
          (backupWords() || ' No backup was made.'), 'err');
      return { error: 'readback mismatch' };
    }
    A.bakes++;
    await draftDelete();
    await openBytes(back, A.name,
      {
        handle: A.handle,
        stamp: { lastModified: f2.lastModified, size: f2.size },
        keepOriginal: true,
        keepThumbs: true,
        reuse,
        afterBake: true
      });
  } else {
    const bk = await backup();
    if (bk === 'cancel') { status('Bake cancelled.'); return { cancelled: true }; }
    download(new Blob(b.parts, { type: 'text/html' }), A.name);
    A.bakes++;
    await openBytes(bytes, A.name,
      {
        handle: null,
        stamp: { lastModified: Date.now(), size: bytes.length },
        keepOriginal: true,
        keepThumbs: true,
        reuse,
        afterBake: true
      });
  }
  const after = A.det ? A.det.count : 0, same = after === before;
  if (nSlideOps && A.forClaude && A.forClaude.has('slides')) A.slideKeep = true;
  const where = A.handle ? 'Saved into ' + A.name : 'Downloaded the edited ' + A.name;
  const parts = n => plural(n, 'moved or resized part');
  const geoShort = !geo ? '' : geo.error ? ' Could not check the moved parts (' + geo.error + ').'
    : (geo.bad.length ? ' WARNING: ' + parts(geo.bad.length) +
        ' will look unchanged in the saved deck (its script resets them).' : '') +
        (geo.unchecked.length ? ' ' + parts(geo.unchecked.length) + ' could not be checked; look at them.' : '');
  const okGeo = geo && !geo.error && geo.ok.length ? '; ' +
    (geo.ok.length === 1 ? 'the moved part shows' : 'the ' + geo.ok.length + ' moved parts show') +
    ' as in LastPixel' : '';
  const geoWarn = geo && (geo.bad.length || geo.unchecked.length || geo.error);
  const guardNote = A.guardSkipped ? ' The "deck still works" check was skipped: the deck is over 30 MB.' : '';
  const restNote = wasRestored
    ? ' The restored edits were checked only for the deck still running, not one by one: look over the slides they change.'
    : '';
  let msg = where + ': ' + plural(nEdits, 'edit') + '. ' +
    (same ? plural(after, 'slide') +
        (nSlideOps ? (fileBefore !== after ? ' (' + fileBefore + ' before)' : '') + ', as in LastPixel'
            : ', same as before') + okGeo + '.' + (nSlideOps ? backupWords() : '') : 'Now ' +
            plural(after, 'slide') + ', before it was ' + before + '. Check the deck.' + backupWords()) +
            geoShort + guardNote + restNote, kind = same && !geoWarn ? 'ok' : 'warn';
  const details = (A.handle ? ''
      : 'A page opened this way cannot write to the file itself, so the edited deck was downloaded. ') +
      plural(nEdits, 'edit') + ', ' + plural(b.patches.length, 'change') + ', ' + plural(changed, 'character') +
      ' touched in the file.' +
      (geo && geo.ok.length ? ' Checked ' + parts(geo.ok.length) + ' in the saved deck for the first ' +
          Math.round((A.geoWatchedMs || GEO_WATCH_MS) / 1000) + ' s after it opens.' : '');
  A.lastBakeDetails = details;
  {
    const fcN = A.forClaude ? A.forClaude.size : 0;
    if (fcN) msg += ' ' + (fcN === 1 ? '1 is' : fcN + ' are') + ' waiting for AI.';
  }
  status(msg, kind);
  $('status').title = details;
  if (same && curBefore > 0 && curBefore < after) {
    const fr0 = A.frame;
    await Promise.race([goSlide(curBefore), new Promise(r => {
      const iv = setInterval(() => { if (A.frame !== fr0) { clearInterval(iv); r(); } }, 100);
      setTimeout(() => { clearInterval(iv); r(); }, 8000);
    })]);
    if ($('status').textContent !== msg) { status(msg, kind); $('status').title = details; }
  }
  renderChatContext();
  return {
    ok: true,
    patches: b.patches.length,
    bytes: bytes.length,
    slidesBefore: before,
    slidesAfter: after,
    savedInPlace: !!A.handle,
    backup: A.backupDone,
    guardSkipped: !!A.guardSkipped,
    geometry: geo && { ok: geo.ok.length, bad: geo.bad.length, unchecked: geo.unchecked.length, error: geo.error }
  };
}

const ERR_SHIM = '<script>window.__dsErr=[];addEventListener("error",function(e){__dsErr.push(String(e.message))}' +
  ');addEventListener("unhandledrejection",function(e){__dsErr.push(String(e.reason&&e.reason.message||e.reason))}' +
  ')</' +
  'script>';

function deckRun(txt, sel) {
  return new Promise(res => {
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', P.DECK_SANDBOX);
    f.style.cssText = HIDDEN_FRAME_CSS;
    f.width = FRAME_W;
    f.height = FRAME_H;
    f.tabIndex = -1;
    document.body.appendChild(f);
    const end = n => {
      clearTimeout(to);
      let e = [], k = -1;
      try { e = [...new Set(f.contentWindow.__dsErr)]; } catch (x) { }
      try { if (sel) k = f.contentDocument.querySelectorAll(sel).length; } catch (x) { }
      f.remove();
      res({ n, e, k });
    }, to = setTimeout(() => end(-1), 15000);
    f.onload = async () => {
      let n = -1;
      try {
        const w = f.contentWindow, d = f.contentDocument, s = d.createElement('script');
        s.textContent = DSFIND_SRC;
        d.documentElement.appendChild(s);
        s.remove();
        n = (await w.DSFind.detect({ noNav: true, loadMaxMs: 2500 })).count || 0;
      } catch (x) { }
      end(n);
    };
    f.srcdoc = P.stampedCopy({ text: txt, nodes: P.buildSourceMap(txt).nodes },
      { shim: true }).replace(P.FRAME_SHIM, P.FRAME_SHIM + ERR_SHIM).replace(/ data-ds="\d+"/g, '');
  });
}

async function bakeGuard(txt, hist = A.hist) {
  if (A.file.bytes.length > CAPTURE_MAX_BYTES) { A.guardSkipped = true; return null; }
  busy('Checking that the saved deck still works...');
  if (A.guardFor !== A.S.text) { A.guardOrig = deckRun(A.S.text); A.guardFor = A.S.text; }
  const [o, b] = await Promise.all([A.guardOrig, deckRun(txt, A.det && A.det.selector)]);
  busy('');
  A.lastGuard = { orig: o, saved: b };
  const del = hist.reduce((k, h) => k + (h.slideDel || 0), 0),
    dup = hist.reduce((k, h) => k + (h.slideDup || 0), 0), have = o.n, want = have - del + dup,
    err = b.e.filter(x => !o.e.includes(x) && !/ResizeObserver/.test(x));
  A.lastGuard.want = want;
  if (want === 1 && b.n >= 0 && b.n < 1 && b.k === 1) { A.lastGuard.oneLeft = true; b.n = 1; }
  if (have > 0 && b.n === 0)
    return 'with these edits the deck would show no slides (it has ' + have + ' now)';
  if (have > 0 && b.n >= 0 && b.n < want)
    return 'with these edits the deck would show ' + b.n + ' slides, not ' + want +
    (del || dup ? ' (' + have + (del ? ' less the ' + plural(del, 'slide') + ' you deleted' : '') +
        (dup ? (del ? ', plus ' : ' plus ') + plural(dup, 'copy', 'copies') + ' you made' : '') + ')' : '');
  if (err.length)
    return 'with these edits the deck\'s own script stops with an error ("' + err[0].slice(0, 90) + '")';
  return null;
}

function backupWords() {
  const bk = String(A.backupDone || '');
  return /^(folder|download):/.test(bk) ? ' The version you opened is kept as ' +
    bk.replace(/^(folder|download):/, '').replace(/ \(already there\)$/, '') +
    (/^download:/.test(bk) ? ' in your downloads folder (your browser may add a number to the name, like "(2)", if a file of that name is already there).'
        : ' next to the deck.') : bk === 'declined' ? ' You chose no backup for this session.' : '';
}

const BACKUP_MAX = 1000;

async function backup() {
  if (A.backupDone) return 'done';
  const name = baseName(A.name) + '.before-lastpixel.html', blob = new Blob([A.sessionOriginal], { type: 'text/html' });
  let inFolder = false;
  if (A.dirHandle && A.handle) {
    try {
      const dh = await A.dirHandle.getFileHandle(A.name);
      inFolder = await dh.isSameEntry(A.handle);
    } catch (e) { hush('backup: the deck is not in the granted folder', e); }
  }
  if (inFolder) {
    try {
      let n = 1, target = name;
      let free = false;
      for (; n < BACKUP_MAX; n++) {
        target = n === 1 ? name : baseName(A.name) + '.before-lastpixel-' + n + '.html';
        let have = null;
        try {
          const h0 = await A.dirHandle.getFileHandle(target);
          have = new Uint8Array(await (await h0.getFile()).arrayBuffer());
        } catch (e) { have = null; }
        if (!have) { free = true; break; }
        if (sameBytes(have, A.sessionOriginal)) {
          A.backupDone = 'folder:' + target +
            ' (already there)';
          return 'folder';
        }
      }
      if (!free) {
        A.backupFull = true;
        status('Not saved: the deck\'s folder already holds ' + (BACKUP_MAX - 1) + ' backups of ' + A.name + ' (' +
            baseName(A.name) + '.before-lastpixel-' + (BACKUP_MAX - 1) +
            '.html is the last name), and LastPixel never overwrites one. Move some of them out of the folder, then press Bake again.',
          'warn');
        return 'cancel-full';
      }
      const fh = await A.dirHandle.getFileHandle(target, { create: true });
      const w = await fh.createWritable();
      await w.write(blob);
      await w.close();
      A.backupDone = 'folder:' + target;
      return 'folder';
    }
      catch (e) {
        status('Could not write the backup into the folder (' + e.message + ').', 'warn');
      }
  }
  status('Bake is waiting for your answer: keep a copy of the original?');
  const c = await modal('Keep a copy of the original?', '<p>This is the first bake for <b>' + escHtml(A.name) +
      '</b> in this session. LastPixel can keep the version you opened as <b>' + escHtml(name) + '</b>.</p>' +
      (window.showDirectoryPicker && A.handle
          ? '<p class="small">Choose the deck\'s folder to put the backup next to it, or download it to your downloads folder.</p>'
          : '<p class="small">The backup goes to your downloads folder.</p>'),
    [['Cancel', 'cancel'], ['No backup', 'none'], window.showDirectoryPicker && A.handle
        ? ['Choose folder...', 'folder'] : null, ['Download backup', 'dl', true]].filter(Boolean));
  if (c === 'cancel') return 'cancel';
  if (c === 'none') { A.backupDone = 'declined'; return 'none'; }
  if (c === 'folder') {
    try {
      const d = await window.showDirectoryPicker({ mode: 'readwrite' });
      let ok = false;
      try {
        ok = A.handle && await (await d.getFileHandle(A.name)).isSameEntry(A.handle);
      } catch (e) { hush('backup: the chosen folder does not hold the deck', e); }
      if (ok) {
        A.dirHandle = d;
        A.draftOff = null;
        return backup();
      }
      status('That folder does not contain ' + A.name + '; downloading the backup instead.', 'warn');
    }
      catch (e) { status('No folder chosen; downloading the backup instead.', 'warn'); }
  }
  download(blob, name);
  A.backupDone = 'download:' + name;
  return 'download';
}

function preloadLive() { return !!(A.preload && !A.handle && A.name === A.preload.name); }
function preloadOff() { A.preload = null; A.preloadEnded = true; }

async function preloadOpen() {
  const el = document.getElementById('dsPreload');
  if (!el || !/\S/.test(el.textContent) || A.preloadEnded || A.S) return null;
  let p, u;
  try {
    p = JSON.parse(el.textContent);
    const bin = atob(p.b64 || '');
    u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    if (u.length !== p.size || !p.name) throw new Error('the size does not match');
  }
    catch (e) {
      status('This launch copy holds a deck that could not be read (' + e.message +
          '). Use Open to choose the deck.', 'warn', [['Open...', pickAndOpen]]);
      return { error: e.message };
    }
  A.preload = { name: p.name, size: p.size, mtime: p.mtime || 0 };
  const r = await openBytes(u, p.name,
    { handle: null, stamp: { lastModified: p.mtime || 0, size: p.size }, preload: true });
  if (r && !r.error && preloadLive())
    preloadSay('Opened ' + p.name + ': ' + (A.det && A.det.page ? 'one page' : plural(r.slides || 0, 'slide')) +
        ', as the AI saved it' + (p.mtime ? ' (' + new Date(p.mtime).toLocaleString() + ')' : '') + '. ');
  return r;
}

function preloadSay(lead) {
  status((lead || '') + 'To Bake into the file and see AI\'s next edits here, connect it once.', 'warn',
    window.showOpenFilePicker ? [['Connect ' + A.name + '...', () => connectPreload()]] : []);
}

async function connectPreload(why) {
  if (!preloadLive()) return { none: true };
  if (!window.showOpenFilePicker) {
    status('This browser cannot save into files (use Edge or Chrome). Bake downloads the edited copy.', 'warn');
    A.noConnect = true;
    return { unsupported: true };
  }
  const name = A.name, want = A.preload;
  let h;
  try {
    [h] = await window.showOpenFilePicker(
      { id: 'deck', types: [{ description: 'HTML deck', accept: { 'text/html': ['.html', '.htm'] } }] });
  }
    catch (e) {
      const act = [['Connect ' + name + '...', () => connectPreload()]];
      if (why === 'bake')
        act.push(['Download the edited deck',
          () => { A.noConnect = true; bake().finally(() => { A.noConnect = false; }); }]);
      status((why === 'bake' ? 'Not baked: ' : 'Not connected: ') +
          (e.name === 'AbortError' ? 'no file was chosen.' : e.message) + ' Choose ' + name + ' to save into it.',
        'warn', act);
      return { cancelled: true };
    }
  if (!preloadLive() || A.preload !== want) return { none: true };
  const f = await h.getFile();
  if (f.name !== name) {
    status('That is ' + f.name + ', not ' + name + '. Nothing was connected. To work on ' + f.name + ', use Open.',
      'warn', [['Connect ' + name + '...', () => connectPreload()]]);
    return { wrong: f.name };
  }
  const disk = new Uint8Array(await f.arrayBuffer()), same = sameBytes(disk, A.restoredBase || A.file.bytes);
  A.handle = h;
  A.preload = null;
  A.preloadEnded = true;
  if (same) {
    A.stamp = { lastModified: f.lastModified, size: f.size };
    startWatch();
    status('Connected ' + name + '. Bake writes into it, and AI\'s edits to it show here.', 'ok',
      window.showDirectoryPicker ? [['Choose folder...', chooseDraftFolder]] : []);
    return { connected: true, same: true };
  }
  A.stamp = { lastModified: -1, size: -1 };
  startWatch();
  if (!unsavedCount()) {
    await reloadFromDisk(true);
    status('Connected ' + name +
        '. It had changed since this copy was made (AI?), so the version on disk is shown now.', 'ok');
    return { connected: true, changed: true, reloaded: true };
  }
  const n = unsavedCount();
  A.diskSaid = f.lastModified + ':' + f.size;
  status('Connected ' + name + ', but it changed since this copy was made (AI?). Your ' + plural(n, 'edit') +
      (n === 1 ? ' is' : ' are') + ' not baked.', 'warn',
    [['Put my edits on top', () => mergeMine()], ['Reload (drop my edits)', () => reloadFromDisk(true)]]);
  return { connected: true, changed: true };
}

async function reloadFromDisk(force) {
  if (!A.S) return;
  if (!A.handle && A.srcUrl) {
    if (!force && !(await confirmDiscard())) return { cancelled: true };
    A.hist = [];
    return openUrl(A.srcUrl, A.name, true);
  }
  if (!A.handle && preloadLive()) {
    preloadSay('Reload from disk needs the file. ');
    return { error: 'not connected' };
  }
  if (!A.handle) {
    status('This deck was opened without file access, so it cannot be re-read. Open it again.', 'warn',
      [['Open...', pickAndOpen]]);
    return { error: 'no handle' };
  }
  if (!force && !(await confirmDiscard())) return { cancelled: true };
  A.hist = [];
  const f = await A.handle.getFile(), cur = A.cur, sc = $('rail').scrollTop;
  const prev = A.name === f.name ? A.restoredBase || A.file.bytes : null, nb = new Uint8Array(await f.arrayBuffer());
  const r = await openBytes(nb, f.name,
    { handle: A.handle, stamp: { lastModified: f.lastModified, size: f.size }, keepOriginal: true });
  $('rail').scrollTop = sc;
  if (cur > 0 && A.det && cur < A.det.count) {
    await Promise.race([goSlide(cur), new Promise(z => setTimeout(z, 8000))]);
    $('rail').scrollTop = sc;
  }
  if (prev && !sameBytes(prev, nb)) {
    A.prevVersion = { bytes: prev, now: nb, name: f.name };
    A.lastChange = changesOf(prev, nb);
    if (!force) changedSay();
  }
  return r;
}

function slideRanges() {
  const out = [], els = slideEls() || [];
  els.forEach((el, i) => {
    try {
      const s = P.sourceOf(A.S, el);
      if (s.kind !== 'source' || s.clone || A.S.node(s.id).implied) return;
      const L = A.S.locate(s.id);
      if (L) out.push({ i, b0: L.byteStart, b1: L.byteEnd });
    } catch (e) { }
  });
  return out;
}

function changesOf(prev, nb) {
  try {
    const r = whatChanged(prev, nb, slideRanges());
    r.words = changeWords(r, r.hunks);
    return r;
  } catch (e) {
    return { words: 'could not compare the versions (' + e.message + ')', slides: [], hunks: 0 };
  }
}

function changedSay(lead) {
  const c = A.lastChange;
  if (!c) return;
  status((lead || 'Reloaded ' + A.name + ': it changed on disk (AI?).') + ' Changed: ' + c.words + '.', 'ok',
    A.prevVersion ? [['Go back to the version before', goBack]] : []);
  for (const t of document.querySelectorAll('#slides > li'))
    t.classList.toggle('changed', c.slides.some(x => x.i === +t.dataset.i));
}

async function goBack() {
  const pv = A.prevVersion;
  if (!pv || pv.name !== A.name || !A.handle) {
    status('There is no earlier version to go back to.', 'warn');
    return { none: true };
  }
  if (!(await confirmDiscard())) return { cancelled: true };
  const stamp = A.stamp, h = A.handle;
  await openBytes(pv.bytes, A.name, { handle: h, stamp, keepOriginal: true, noDraftCheck: true });
  A.restored = true;
  A.restoredBase = pv.now;
  A.draftSig = { n: 0, last: undefined, seq: A.editSeq || 0, r: true };
  refresh();
  const r = await bake();
  if (r && r.ok) {
    A.prevVersion = null;
    A.lastChange = null;
    status('Went back: ' + A.name + ' is the version before the change again.', 'ok');
  }
  return r;
}

async function mergeMine() {
  if (!A.S || !A.handle) return { error: 'no file' };
  commitText();
  const mine = P.concatParts(A.S.bake('splice').parts), base = A.restoredBase || A.file.bytes,
    f = await A.handle.getFile(), theirs = new Uint8Array(await f.arrayBuffer());
  const m = mergeOnto(base, mine, theirs), cur = A.cur;
  A.prevVersion = null;
  A.lastChange = changesOf(base, theirs);
  await openBytes(m.bytes, A.name,
    {
      handle: A.handle,
      stamp: { lastModified: f.lastModified, size: f.size },
      keepOriginal: true,
      noDraftCheck: true
    });
  A.restored = !sameBytes(m.bytes, theirs);
  A.restoredBase = theirs;
  A.draftSig = { n: 0, last: undefined, seq: A.editSeq || 0, r: A.restored };
  refresh();
  if (cur > 0 && A.det && cur < A.det.count)
    await Promise.race([goSlide(cur), new Promise(z => setTimeout(z, 8000))]);
  const n = m.total, ok = m.put + m.already, bad = m.failed.length;
  if (bad) {
    const short = x => x.replace(/(data:[\w\/+.-]+;base64,)[A-Za-z0-9+\/=]{60,}/g, '$1...').replace(/\s+/g,
      ' ').slice(0, 300);
    const text = 'LastPixel could not put ' + plural(bad, 'LastPixel edit') + ' on the new version of ' + A.name +
      ' (the text around ' + (bad === 1 ? 'it' : 'them') + ' changed). Please make ' +
      (bad === 1 ? 'it' : 'them') + ' in the file:\n' +
      m.failed.map((x, k) => (k + 1) + '. Replace `' + short(x.old) + '` with `' + short(x.text) +
          '` (it stood here: `' + short(x.near) + '`)').join('\n');
    if (RL)
      RL.add({ words: 'Make ' + plural(bad, 'edit') + ' LastPixel could not put on the new version',
        text: buildRequest(text, null, null), where: 'not re-applied' });
    const ask = $('ask');
    if (!ask.value.trim() || ask.value === A.askAuto) A.askAuto = ask.value = text;
    renderChatContext();
  }
  status('Put ' + ok + ' of ' + plural(n, 'edit') + ' on the new version of ' + A.name +
      (bad ? '; ' + bad + ' no longer ' + (bad === 1 ? 'matches' : 'match') + ' and ' +
          (bad === 1 ? 'is' : 'are') + ' kept as a request for AI' : '') + '. The new version also changed: ' +
          (A.lastChange.words || 'nothing') + '. Bake to save, or Reload from disk to drop your edits.', bad
          ? 'warn' : 'ok', bad ? [['Ask AI', () => { openChat(); }]] : []);
  return { total: n, put: m.put, already: m.already, failed: bad, restored: A.restored };
}

function startWatch() {
  clearInterval(A.watchT);
  if (!A.handle) return;
  A.watchT = setInterval(async () => {
    if (!A.handle || !A.ready || A.watching) return;
    A.watching = true;
    try {
      const f = await A.handle.getFile();
      if (f.lastModified !== A.stamp.lastModified || f.size !== A.stamp.size) {
        if (!A.hist.length && !A.editing && !A.restored) {
          await reloadFromDisk(true);
          if (A.lastChange && A.prevVersion)
            changedSay('The file changed on disk (AI?); reloaded it.');
          else
            status('The file changed on disk (AI?); reloaded it.', 'ok');
        }
        else {
          const n = unsavedCount();
          if (A.diskSaid !== f.lastModified + ':' + f.size) {
            A.diskSaid = f.lastModified + ':' + f.size;
            status('The file changed on disk. Your ' + plural(n, 'edit') + (n === 1 ? ' is' : ' are') +
                ' not baked.', 'warn',
              [['Put my edits on top', () => mergeMine()], ['Reload (drop my edits)', () => reloadFromDisk(true)]]);
          }
        }
      }
    } catch (e) { hush('watch the file on disk', e); } finally { A.watching = false; }
  }, 2000);
}

const DRAFT_MARK = '\n<!-- lastpixel-draft ';
const DRAFT_EVERY_MS = 3000;
const DRAFT_BIG_BYTES = 5 * 1024 * 1024, DRAFT_BIG_EVERY_MS = 30000, DRAFT_BIG_IDLE_MS = 5000;
const draftName = n => baseName(A.name) + '.lastpixel-draft' + (n > 1 ? '-' + n : '') + '.html';
const DRAFT_MAX_N = 50;
const draftRe = () => new RegExp('^' + baseName(A.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
    '\\.(?:lastpixel|studio)-draft(?:-(\\d+))?\\.html$', 'i');
const ownDraft = d => A.draftWritten && A.draftWritten.deck === A.name && A.draftWritten.d === d
  ? A.draftWritten.name : null;

async function sha256(u8) {
  try {
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', u8));
    return [...h].map(x => x.toString(16).padStart(2, '0')).join('');
  } catch (e) { return null; }
}

async function deckMeta(u8, stamp) {
  if (A.metaFor === u8) return A.metaVal;
  const m = { size: u8.length, sha256: await sha256(u8), lastModified: stamp ? stamp.lastModified : null };
  A.metaFor = u8;
  A.metaVal = m;
  return m;
}

function makeDraft(bytes, meta) {
  const tail = DRAFT_MARK + JSON.stringify(
    { v: 1, deck: A.name, base: meta, len: bytes.length, t: Date.now(), by: VERSION }).replace(/--/g, '-\\u002d') +
    ' -->\n';
  const t = new Uint8Array(tail.length);
  for (let i = 0; i < tail.length; i++) t[i] = tail.charCodeAt(i) & 0x7f;
  return P.concatParts([bytes, t]);
}

function parseDraft(u8) {
  const from = Math.max(0, u8.length - 4096);
  let s = '';
  for (let i = from; i < u8.length; i++) s += String.fromCharCode(u8[i]);
  const mark = [...s.matchAll(/\n<!-- (?:lastpixel|\w+-studio)-draft /g)].pop();
  if (!mark) return null;
  const k = mark.index;
  let m = null;
  try { const tail = s.slice(k + mark[0].length).trimEnd(); m = JSON.parse(tail.endsWith('-->') ? tail.slice(0, -3) : tail); } catch (e) { return null; }
  if (!m || typeof m.len !== 'number' || m.len !== from + k) return null;
  return { bytes: u8.slice(0, m.len), meta: m };
}

async function draftFolder() {
  if (!A.handle || !A.dirHandle) return null;
  if (A.draftDirOk && A.draftDirOk.d === A.dirHandle && A.draftDirOk.h === A.handle)
    return A.dirHandle;
  let ok = false;
  try { ok = await (await A.dirHandle.getFileHandle(A.name)).isSameEntry(A.handle); } catch (
    e) { hush('drafts: folder check', e); }
  if (!ok) return null;
  A.draftDirOk = { d: A.dirHandle, h: A.handle };
  return A.dirHandle;
}

async function fileThere(d, name) {
  try { await (await d.getFileHandle(name)).getFile(); return true; } catch (e) { return false; }
}

async function draftNames(d) {
  const re = draftRe(), out = [];
  if (d.values) {
    try {
      for await (const h of d.values()) if (h.kind === 'file' && re.test(h.name)) out.push(h.name);
      return out;
    } catch (e) { out.length = 0; }
  }
  for (let n = 1; n <= DRAFT_MAX_N; n++) if (await fileThere(d, draftName(n))) out.push(draftName(n));
  return out;
}

async function freeDraftName(d) {
  for (let n = 1; n <= DRAFT_MAX_N; n++) if (!(await fileThere(d, draftName(n)))) return draftName(n);
  return null;
}

function draftSay(msg, kind, acts) {
  if (A.draftSaid === A.name) return;
  const k = $('sbar').dataset.kind;
  if (k === 'warn' || k === 'err' || !$('modal').hidden) return;
  if (kind !== 'warn' && (A.editing || performance.now() - (A.statusAt || 0) < 4000)) return;
  A.draftSaid = A.name;
  status(msg, kind || '', acts || []);
}

async function chooseDraftFolder() {
  try {
    const d = await window.showDirectoryPicker({ mode: 'readwrite' });
    let ok = false;
    try { ok = await (await d.getFileHandle(A.name)).isSameEntry(A.handle); } catch (
      e) { hush('drafts: choose folder', e); }
    if (!ok) {
      status('That folder does not contain ' + A.name + ', so no draft is written.', 'warn');
      return;
    }
    A.dirHandle = d;
    A.draftOff = null;
    const r = await checkDraft();
    if (!r || r.none) {
      A.draftSig = null;
      status('Unsaved edits are now kept in a crash-recovery draft (' + baseName(A.name) +
          '.lastpixel-draft*.html) next to the deck until you Bake.', 'ok');
    }
  }
    catch (e) { hush('drafts: choose folder', e); }
}

async function draftTick(force) {
  if (!A.S || !A.ready || !A.handle || A.baking || A.drafting || A.redrawing || A.draftChecking)
    return;
  if (A.editing && !force) return;
  const last = A.hist[A.hist.length - 1], sig = A.draftSig;
  const seq = A.editSeq || 0;
  if (!A.seen || A.seen.n !== A.hist.length || A.seen.last !== last || A.seen.seq !== seq || A.seen.r !== !!A.restored)
    A.seen = { n: A.hist.length, last, seq, r: !!A.restored, t: Date.now() };
  if (!force && sig && sig.n === A.hist.length && sig.last === last && sig.seq === seq && sig.r === !!A.restored)
    return;
  if (!A.hist.length && !A.restored) {
    A.draftSig = { n: 0, last, seq, r: false };
    if (A.dirHandle && ownDraft(A.dirHandle)) await draftDelete();
    return;
  }
  if (A.draftOff === A.name) return;
  const big = A.file && A.file.bytes.length > DRAFT_BIG_BYTES;
  if (big && !force && (Date.now() - A.seen.t < DRAFT_BIG_IDLE_MS ||
      (A.lastDraft && A.lastDraft.deck === A.name && Date.now() - A.lastDraft.t < DRAFT_BIG_EVERY_MS)))
    return;
  const d = await draftFolder();
  if (!d) {
    draftSay('No crash-recovery draft: LastPixel has no access to the folder of ' + A.name +
        '. Your edits are kept only in this tab until you Bake.', '', window.showDirectoryPicker
        ? [['Choose folder...', chooseDraftFolder]] : []);
    return;
  }
  A.drafting = true;
  const want = { n: A.hist.length, last, seq, r: !!A.restored };
  await new Promise(r => (window.requestIdleCallback || setTimeout)(r, { timeout: big ? 10000 : 1500 }));
  let name = null, made = false;
  try {
    if (!A.S || A.baking) return;
    name = ownDraft(d) || await freeDraftName(d);
    if (!name) throw new DOMException('no free draft name', 'QuotaExceededError');
    const bytes = P.concatParts(A.S.bake('splice').parts),
      meta = await deckMeta(A.restoredBase || A.file.bytes, A.stamp);
    const data = makeDraft(bytes, meta);
    made = !(await fileThere(d, name));
    const fh = await d.getFileHandle(name, { create: true }), w = await fh.createWritable();
    await w.write(new Blob([data]));
    await w.close();
    made = false;
    A.draftSig = want;
    A.draftWritten = { name, d, deck: A.name };
    A.lastDraft = { t: Date.now(), bytes: data.length, deckBytes: bytes.length, name, deck: A.name, big };
  } catch (e) {
    if (made && name) {
      try { await d.removeEntry(name); } catch (er) { hush('drafts: remove the empty draft', er); }
    }
    A.draftOff = A.name;
    A.lastDraftError = e && e.name || String(e);
    A.draftSaid = null;
    draftSay('Could not write the crash-recovery draft ' + (name || draftName()) + ' (' + (e && e.name || e) +
        '). Editing goes on without one; Bake saves as usual.', 'warn');
  } finally { A.drafting = false; }
}

async function draftDelete(name) {
  const d = await draftFolder();
  if (!d) return false;
  const own = ownDraft(d), n = name || own;
  if (!n) return false;
  try {
    await d.removeEntry(n);
    if (n === own) A.draftWritten = null;
    return true;
  } catch (e) { return false; }
}

async function checkDraft() {
  const d = await draftFolder();
  if (!d) return { none: true, why: 'no folder' };
  if (A.draftChecking) return { none: true, why: 'busy' };
  A.draftChecking = true;
  try {
    const own = ownDraft(d), found = [];
    for (const name of await draftNames(d)) {
      if (name === own) continue;
      let u8;
      try {
        u8 = new Uint8Array(await (await (await d.getFileHandle(name)).getFile()).arrayBuffer());
      } catch (e) { continue; }
      const p = parseDraft(u8);
      if (p) found.push({ name, p });
    }
    if (!found.length) return { none: true };
    found.sort((a, b) => (b.p.meta.t || 0) - (a.p.meta.t || 0));
    const res = [];
    for (const f of found) {
      const r = await offerDraft(d, f.name, f.p, found.length);
      res.push(r);
      if (r.restored) break;
    }
    const r0 = Object.assign({}, res.find(r => !r.none) || res[0]);
    if (found.length > 1) r0.all = res;
    return r0;
  } finally { A.draftChecking = false; }
}

async function offerDraft(d, name, p, count) {
  const cur = await deckMeta(A.file.bytes, A.stamp), match = p.meta.base && p.meta.base.size === cur.size &&
    (p.meta.base.sha256 && cur.sha256 ? p.meta.base.sha256 === cur.sha256
        : p.meta.base.lastModified === cur.lastModified);
  if (match && sameBytes(p.bytes, A.file.bytes)) {
    await draftDelete(name);
    return { none: true,
      why: 'same as deck', name };
  }
  const when = new Date(p.meta.t || Date.now()).toLocaleString(), more = count > 1 ? ' (' + count +
    ' drafts found; newest first)' : '';
  const keep = async () => {
    const next = ownDraft(d) || await freeDraftName(d);
    status('Kept the unsaved edits in ' + name + '; it is not overwritten.' +
        (next ? ' New edits are kept in ' + next + '.' : ''), 'ok');
  };
  if (match) {
    const c = await modal('Restore unsaved edits?', '<p>LastPixel found edits to <b>' + escHtml(A.name) +
        '</b> that were not baked (<b>' + escHtml(name) + '</b>, from ' + escHtml(when) + ')' + escHtml(more) +
        '. The deck has not changed since, so they can be restored. Nothing is written into the deck until you Bake.</p>',
      [['Discard', 'discard'], ['Restore unsaved edits', 'restore', true]], 'later');
    A.lastDraftOffer = { match: true, choice: c, name };
    if (c === 'restore') { await restoreDraft(p.bytes, name, d); return { restored: true, name }; }
    if (c === 'discard') {
      await draftDelete(name);
      status('Discarded the unsaved edits in ' + name + '.');
    } else
      await keep();
    return { offered: true, match: true, choice: c, name };
  }
  const copy = baseName(A.name) + '.lastpixel-copy.html';
  const c = await modal('Unsaved edits for an older version', '<p>LastPixel found edits to <b>' +
      escHtml(A.name) + '</b> that were not baked (<b>' + escHtml(name) + '</b>, from ' + escHtml(when) + ')' +
      escHtml(more) + ', but the deck has changed since (perhaps the AI edited it). They are not restored over it. You can keep them as a separate copy, <b>' +
      escHtml(copy) + '</b>, next to the deck.</p>',
    [['Keep for later', 'later'], ['Discard', 'discard'], ['Save as a copy', 'copy', true]], 'later');
  A.lastDraftOffer = { match: false, choice: c, name };
  if (c === 'copy') {
    let cn = copy;
    try {
      for (let n = 2; n < 1000; n++) {
        if (!(await fileThere(d, cn))) break;
        cn = baseName(A.name) + '.lastpixel-copy-' + n + '.html';
      }
      let fh = null;
      try {
        fh = await d.getFileHandle(cn, { create: true });
        const w = await fh.createWritable();
        await w.write(new Blob([p.bytes]));
        await w.close();
      } catch (e) {
        if (fh) {
          try { await d.removeEntry(cn); } catch (er) { hush('drafts: remove the empty copy', er); }
        }
        throw e;
      }
      await draftDelete(name);
      status('Saved the unsaved edits as ' + cn + ' next to the deck. ' + A.name + ' is unchanged.', 'ok');
      return { copy: cn, name };
    }
      catch (e) {
        download(new Blob([p.bytes], { type: 'text/html' }), cn);
        status('Downloaded the unsaved edits as ' + cn + '. ' + A.name + ' is unchanged.', 'ok');
        return { copy: cn, downloaded: true, name };
      }
  }
  if (c === 'discard') {
    await draftDelete(name);
    status('Discarded the unsaved edits in ' + name + '.');
  } else
    await keep();
  return { offered: true, match: false, choice: c, name };
}

async function restoreDraft(bytes, name, d) {
  const base = A.file.bytes, stamp = A.stamp, h = A.handle;
  await openBytes(bytes, A.name, { handle: h, stamp, keepOriginal: true, noDraftCheck: true });
  A.restored = true;
  A.restoredBase = base;
  A.draftSig = { n: 0, last: undefined, seq: A.editSeq || 0, r: true };
  refresh();
  if (name && d) A.draftWritten = { name, d, deck: A.name };
  status('Restored unsaved edits from ' + (name || draftName()) + '. Bake to save them into ' + A.name +
      ', or Reload from disk to drop them.', 'ok');
}

setInterval(() => { draftTick().catch(() => { A.drafting = false; }); }, DRAFT_EVERY_MS);

function shortenData(s) {
  return s.replace(/(data:[\w\/+.-]+;base64,)[A-Za-z0-9+\/=]{120,}/g, (m, p) => p + '...[' + m.length + ' chars]');
}

function describe(el) {
  if (!el || !A.S) return null;
  const src = P.sourceOf(A.S, el);
  if (src.kind === 'source' && !src.clone && !A.S.node(src.id).implied) {
    const L = A.S.locate(src.id);
    let snip = L.outer;
    if (snip.length > 2500) snip = snip.slice(0, 1200) + '\n...\n' + snip.slice(-600);
    return { kind: 'source', text: 'Selected element: <' + L.tag + '> at line ' + L.line + ', column ' + L.col +
        ' (characters ' + L.start + '-' + L.end + ', bytes ' + L.byteStart + '-' + L.byteEnd + ' of the file)' +
        (src.scope ? '. Note: it is an unsaved duplicate; bake first.' : '') +
        '\nSource snippet (exact text from the file):\n```html\n' + shortenData(snip) + '\n```' };
  }
  let near = null;
  for (let p = el.parentElement; p; p = p.parentElement) {
    const s = P.sourceOf(A.S, p);
    if (s.kind === 'source' && !s.clone) { near = A.S.locate(s.id); break; }
  }
  let live = el.outerHTML.replace(/ data-ds(-s)?="[^"]*"| style=""/g, '');
  return { kind: 'script', text: 'Selected element: <' + el.tagName.toLowerCase() + '>, ' +
      (src.clone ? 'one of ' + src.twins + ' copies made from one <template> in the file'
          : 'made by a script while the deck runs (the file has no tag for it)') +
          '.\nWhat the browser shows (live HTML):\n```html\n' + shortenData(live) + '\n```' +
          (near ? '\nNearest tag that is in the file: <' + near.tag + '> at line ' + near.line + ' (characters ' +
              near.start + '-' + near.end + '): `' + shortenData(near.startTag).slice(0, 300) + '`' : '') +
              '\nFind the script or data that builds it and change that.' };
}

function slideWhere() {
  let el = null;
  try { el = A.win.DSFind.slideEl(A.cur); } catch (e) { }
  if (!el) return 'Current slide: ' + (A.cur + 1) + ' (LastPixel could not find its element).';
  const src = P.sourceOf(A.S, el);
  if (src.kind === 'source' && !src.clone && !A.S.node(src.id).implied) {
    const L = A.S.locate(src.id);
    return 'Current slide (nothing selected, so the request is about this slide): <' + L.tag + '> at line ' +
      L.line + ', column ' + L.col + ' (characters ' + L.start + '-' + L.end + ', bytes ' + L.byteStart + '-' +
      L.byteEnd + ' of the file). Its start tag: `' + shortenData(L.startTag).slice(0, 300) + '`';
  }
  let near = null;
  for (let p = el.parentElement; p; p = p.parentElement) {
    const s2 = P.sourceOf(A.S, p);
    if (s2.kind === 'source' && !s2.clone) { near = A.S.locate(s2.id); break; }
  }
  const h = el.querySelector('h1,h2,h3');
  return 'Current slide (nothing selected): made by a script while the deck runs, so the file has no tag for it' +
    (h ? '; its heading reads "' + wordsOf(h).slice(0, 80) + '"' : '') + '.' +
    (near ? ' Nearest tag that is in the file: <' + near.tag + '> at line ' + near.line + ' (characters ' +
        near.start + '-' + near.end + ').' : '');
}

function buildRequest(words, el, extra) {
  const d = A.det, lines = [];
  lines.push('LastPixel request (' + VERSION + ')');
  lines.push('Deck file: ' + (A.name || '(none)') +
      (A.file ? ' (' + (A.file.bytes.length / 1048576).toFixed(2) + ' MB, ' + A.file.encoding +
          (A.file.bom ? ', BOM' : '') + ', ' + (A.file.eol === '\r\n' ? 'CRLF' : 'LF') + ')' : ''));
  if (d)
    lines.push('Slide: ' + (d.count ? (A.cur + 1) + ' of ' + d.count : 'unknown') + ' (slides found via ' +
        (d.via || '?') + ', confidence ' + d.confidence + (d.selector ? ', selector `' + d.selector + '`' : '') + ')');
  lines.push(A.hist.length ? 'Unsaved LastPixel edits: ' + A.hist.length +
      ' (the user should press Bake before you edit, or they will be asked to choose)' : 'Unsaved LastPixel edits: none');
  const D = describe(el);
  if (D)
    lines.push(D.text);
  else if (d && d.count) lines.push(slideWhere());
  if (extra) lines.push(extra);
  lines.push('Request: ' + (words && words.trim() ? words.trim() : '(the user did not type anything yet)'));
  lines.push('How to apply: edit the deck file in place with the smallest exact text replacements (no reformatting, no re-serialising, keep it one self-contained file, keep its encoding and line endings). Then tell the user to press "Reload from disk" in LastPixel.');
  return lines.join('\n');
}

const askKey = () => A.name + '#' + A.cur + '#' + A.loads;

function editList() {
  const fc = A.forClaude ? [...A.forClaude.entries()] : [];
  if (!A.hist.length && !fc.length) return '';
  const what = k => {
    try { return what0(k); } catch (e) { hush('edit list', e); return 'A part'; }
  }, what0 = k => typeof k === 'string'
    ? (k === 'slides' ? 'Slide links and counters' : k === 'colour' ? 'A colour' : 'A change') : k &&
    k.nodeType === 1 ? partWord(k)[0].toUpperCase() + partWord(k).slice(1) +
    (k.textContent && k.textContent.trim() ? ' "' + wordsOf(k).slice(0, 24) + '"' : '') : 'A part';
  const base = A.hist.length - Math.min(12, A.hist.length);
  const editName = h => h.allTiles ? h.label + ', whole deck' : h.slideOp
    ? (h.slideDel || h.to == null ? h.label : h.label + ' ' + (h.back + 1) +
        (h.slideDup ? '' : ' to place ' + (h.to + 1))) : h.label +
        (h.slide >= 0 && A.det && A.det.count > 1 ? ', slide ' + (h.slide + 1) : '');
  const rows = A.hist.slice(-12).map((h, i) => '<li class="eitem"><span class="emark" aria-hidden="true"></span>' +
      escHtml(editName(h)) + ' <button type="button" class="edrop" data-drop="' + (base + i) +
      '" title="Take this one edit out; the others stay" aria-label="Remove this edit: ' + escHtml(h.label) +
      '">Remove</button></li>')
      .concat(fc.map(([k, v]) => '<li class="eitem forclaude" title="' +
          escHtml('Waiting for AI: ' + v +
              '. AI can make this change in the file; after that, press Reload from disk.') +
              '"><span class="dmark" aria-label="for AI"></span>' + escHtml(what(k)) + ': for AI</li>'));
  return '<ul class="elist" aria-label="Edits">' +
    (A.hist.length > 12 ? '<li class="eitem">' + (A.hist.length - 12) + ' earlier edits</li>' : '') +
    rows.join('') + '</ul>';
}

function removeOneEdit(i) {
  const h = A.hist[i];
  if (!h || A.editing || A.baking) return null;
  const d = dropEdit(h);
  A.lastDrop = d;
  if (d.ok)
    status('Removed one edit: ' + h.label + '. Your other edits are kept.');
  else
    status('Not removed: ' + d.why + '. Undo goes back through the newer edits to it (Ctrl+Z), or ask AI.', 'warn',
      [undoWords(i)]);
  renderChatContext();
  return d;
}

document.addEventListener('click', e => {
  const b = e.target && e.target.closest && e.target.closest('button[data-drop]');
  if (b) removeOneEdit(+b.getAttribute('data-drop'));
});

function renderChatContext() {
  if (RL) RL.forDeck(A.name);
  const ctx = $('ctx');
  if (!A.baking && A.askKey && A.askKey !== askKey()) {
    if ($('ask').value === A.askAuto) $('ask').value = '';
    A.askKey = A.askFor = A.pendingExtra = A.askAuto = null;
  }
  if (!A.S) {
    ctx.textContent = 'No deck open.';
    $('reqText').textContent = '';
    return;
  }
  const D = describe(A.sel);
  ctx.innerHTML = '<b>' + escHtml(A.name) + '</b>' +
    (A.det && A.det.count ? ', slide ' + (A.cur + 1) + ' of ' + +A.det.count : '') + '<br>' +
    (A.sel ? 'Selected: ' + partWord(A.sel) +
        (D && D.kind === 'script'
            ? (FX && FX.owns(A.sel) ? ' (new text box, not baked yet)' : ' (made by a script)') : '')
            : 'Nothing selected: the request is about the slide or deck.') +
            (A.hist.length ? '<br><span class="warnline">' + plural(A.hist.length, 'edit') +
                ' not baked: bake first so the AI sees ' + (A.hist.length === 1 ? 'it' : 'them') + '.</span>'
                : '') + editList();
  {
    const rt = $('reqText'), v = buildRequest($('ask').value, A.sel, A.pendingExtra);
    let held = false;
    try {
      held = !!A.reqHold && rt.textContent === A.reqHold && getSelection().toString() === A.reqHold;
    } catch (e) { }
    if (!held) { A.reqHold = null; if (rt.textContent !== v) rt.textContent = v; }
  }
}

function openChat() {
  if (X2) X2.unfoldClaude();
  if ($('chat').classList.contains('closed')) toggleChat(true);
}

function handOff(el, what, typed) {
  openChat();
  if (el) select(el);
  if (el && A.forClaude && !A.forClaude.has(el)) { A.forClaude.set(el, what || 'editing'); refresh(); }
  const ask = $('ask'), hk = (what || '') + '|' + (typed || '');
  if (!ask.value.trim() || (el && A.askFor && A.askFor !== el) || (ask.value === A.askAuto && A.askWhat !== hk)) {
    A.askWhat = hk;
    const w = (what || 'editing').trimEnd(), at = w.endsWith(')') ? w.indexOf('(') : -1, V = {
      deleting: 'delete',
      duplicating: 'duplicate',
      moving: 'move',
      resizing: 'resize',
      rotating: 'rotate',
      changing: 'change',
      replacing: 'replace',
      adding: 'add',
      editing: 'edit'
    };
    ask.value = typed ? 'Please change this text to read "' +
      wordsOf(new DOMParser().parseFromString(typed, 'text/html').body, 5000) + '".' : 'Please ' +
      (at < 0 ? w : w.slice(0, at).trimEnd()).replace(/\w+/g, x => (x.endsWith('ing') && V[x]) || x) + ' this part safely' + (at < 0 || at === w.length - 2 ? '' : '; ' + w.slice(at + 1, -1)) + '.';
    A.askAuto = ask.value;
  }
  if (el) A.askFor = el;
  A.askKey = askKey();
  renderChatContext();
  ask.focus();
  ask.select();
}

async function copyRequest() {
  const text = buildRequest($('ask').value, A.sel, A.pendingExtra);
  $('reqText').textContent = text;
  try {
    await navigator.clipboard.writeText(text);
    status('Request copied. Paste it into your AI; when the AI is done, press Reload from disk.', 'ok');
  }
    catch (e) {
      $('preview').open = true;
      A.reqHold = text;
      const r = document.createRange();
      r.selectNodeContents($('reqText'));
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(r);
      status('Copy was blocked by the browser; the text is selected below, press Ctrl+C.', 'warn');
    }
  return text;
}

async function saveRequest(t0) {
  const text = typeof t0 === 'string' ? (A.reqLast = t0) : t0 && A.reqLast ? A.reqLast
    : (A.reqLast = null, buildRequest($('ask').value, A.sel, A.pendingExtra));
  try {
    if (A.dirHandle && A.handle) {
      let ok = false;
      try { ok = await (await A.dirHandle.getFileHandle(A.name)).isSameEntry(A.handle); } catch (
        e) { hush('request: the folder does not hold the deck', e); }
      if (!ok) A.dirHandle = null;
    }
    if (!A.dirHandle) {
      const d = await window.showDirectoryPicker({ mode: 'readwrite' });
      let ok = false;
      try {
        const fh0 = await d.getFileHandle(A.name);
        ok = A.handle ? await fh0.isSameEntry(A.handle) : true;
      } catch (e) { hush('request: the chosen folder does not hold the deck', e); }
      if (!ok) {
        status('Not written: the folder "' + d.name + '" does not hold ' + A.name +
            '. Choose the folder the deck is in, or use Copy request.', 'warn',
          [['Choose folder...', saveRequest], ['Copy request', copyRequest]]);
        A.lastSaveReq = { wrongFolder: d.name };
        return null;
      }
      A.dirHandle = d;
      A.draftOff = null;
    }
    const fh = await A.dirHandle.getFileHandle('lastpixel-request.md', { create: true });
    const w = await fh.createWritable();
    await w.write(text);
    await w.close();
    status('Wrote lastpixel-request.md in the folder "' + A.dirHandle.name +
        '". Tell your AI: "Handle lastpixel-request.md".', 'ok');
    return text;
  } catch (e) {
    if (e && e.name === 'AbortError')
      status('No folder chosen, so the request file was not written. Use Copy request instead.');
    else
      status('Could not write the request file (' + e.message + '). Use Copy request instead.', 'warn');
  }
}

function askAdapter() {
  const d = A.det || {};
  A.pendingExtra = 'Slide detection report: ' +
    JSON.stringify({
      count: d.count,
      confidence: d.confidence,
      via: d.via,
      selector: d.selector,
      nav: d.nav &&
        d.nav.method,
      reasons: d.reasons,
      candidates: d.ranked
    }).slice(0, 1500) +
    '\nPlease write a LastPixel slide adapter (JSON, see the skill instructions "Slide adapters") for this deck, and reply with the JSON only.';
  A.askAuto = $('ask').value = 'LastPixel is not sure where the slides are in this deck. Write an adapter for it.';
  renderChatContext();
  copyRequest();
}

async function applyAdapter(json) {
  let a;
  try {
    a = typeof json === 'string' ? JSON.parse(json.trim().replace(/^```(json)?|```$/g, '')) : json;
  } catch (e) {
    status('That is not valid JSON: ' + e.message, 'err');
    return { error: e.message };
  }
  if (!a || !a.slides) {
    status('The adapter needs at least a "slides" CSS selector.', 'err');
    return { error: 'no slides' };
  }
  A.adapter = a;
  A.adapterFor = A.name;
  const d = await detectSlides(a);
  A.pendingExtra = null;
  status('Adapter applied: ' + d.count +
      ' slides. It lasts while this page is open; ask AI to put it inside the deck to keep it.', 'ok');
  return d;
}

function refresh() {
  if (!A.edgesQ) { A.edgesQ = 1; requestAnimationFrame(() => { A.edgesQ = 0; edges(); }); }
  const has = !!A.S, sel = !!A.sel && A.ready && A.mode === 'edit';
  $('bUndo').disabled = !A.hist.length;
  $('bRedo').disabled = !A.redo.length;
  const n = unsavedCount(), typing = typingDirty();
  const noop = !typing && A.hist.length && A.cancelOut === (A.editSeq || 0);
  const fc = A.forClaude ? A.forClaude.size : 0;
  $('count').textContent = (noop ? 'No change to bake' : n + ' edit' + (n === 1 ? '' : 's') +
      (typing ? ' (typing)' : '')) + (fc ? ', ' + fc + ' for AI' : '');
  $('count').hidden = !has;
  $('count').dataset.tip = fc ? (n ? 'Bake writes ' + (n === 1 ? 'the 1 edit' : 'the ' + n + ' edits') +
      ' into the file. ' : 'No edits to bake. ') + 'Waiting for AI: ' + [...A.forClaude.values()].join('; ') +
      '. Copy the request in the AI panel; after the AI edits the file, press Reload from disk.'
      : 'Edits not baked into the file yet';
  $('count').removeAttribute('title');
  $('count').dataset.state = typing ? 'typing' : noop ? 'noop' : n ? 'dirty' : 'clean';
  $('fname').classList.toggle('dirty', n > 0 && !noop);
  for (const id of ['bParent', 'bText', 'bDup', 'bDel']) $(id).disabled = !sel;
  $('bImg').disabled = !(sel && A.sel.tagName === 'IMG');
  $('bBake').disabled = !has || (!n && !A.editing) || !!noop;
  $('bReload').disabled = !(A.handle || A.srcUrl);
  const dl = has && !A.handle;
  if ($('bBakeLabel').dataset.dl !== String(dl)) {
    $('bBakeLabel').dataset.dl = String(dl);
    $('bBakeLabel').textContent = 'Bake';
    $('bBake').setAttribute('data-tip', dl
        ? 'Bake the edits into the deck (Ctrl+S). Here the browser cannot write into the file, so the baked deck goes to your downloads folder; the status line says so.'
        : 'Write the edits into the HTML file (Ctrl+S)');
  }
  $('bBake').dataset.tip = dl ? 'This page cannot write to the deck file here, so Bake downloads the edited deck (Ctrl+S)'
    : 'Write the edits into the HTML file (Ctrl+S)';
  for (const [id, on] of [['bEdit', A.mode === 'edit'], ['bPreview', A.mode !== 'edit']]) {
    $(id).classList.toggle('on', on);
    $(id).setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  $('sinfo').textContent = has && A.det && A.det.count
    ? (A.det.page ? 'One page' : 'Slide ' + (A.cur + 1) + ' of ' +
        (A.pendDel && A.pendDel.size ? A.slides.length : A.det.count)) + ', zoom ' + Math.round(A.scale * 100) +
        '%' : '';
  railNote();
  coverSync();
  if (CP) CP.update();
  if (FX) FX.refresh();
  if (X2) X2.refresh();
  if (PZ) PZ.refresh();
  const fk = $('count').textContent + '|' + $('count').hidden + '|' + $('bBakeLabel').dataset.dl + '|' +
    $('fname').textContent;
  if (fk !== A.fitKey) { A.fitKey = fk; fitBar(); }
}

const FIT_LEVELS = 6;
const PHONE_BAR = window.matchMedia('(max-width:639.98px),(max-height:499.98px)');
let barDesk = null, bakeNext = null;

function barOrder() {
  const bar = $('bar'), pin = bar && bar.querySelector('.pin'), ph = PHONE_BAR.matches;
  if (!bar || ph === !!barDesk) return;
  if (ph) {
    barDesk = [[bar, [...bar.children]], [pin, [...pin.children]]];
    for (const el of [$('bPanel'), $('bChat'), $('bOpen') && $('bOpen').parentNode, bar.querySelector('.docinfo'),
      $('bTheme'), $('bBake')])
      if (el && bar.contains(el)) bar.appendChild(el);
  }
  else {
    for (const [box, l] of barDesk) for (const el of l) if (bar.contains(el)) box.appendChild(el);
    barDesk = null;
  }
  bar.scrollLeft = 0;
}

function bakeLast(on) {
  const b = $('bBake'), had = document.activeElement === b;
  if (on === !!bakeNext || (!on && !bakeNext)) return;
  if (on) { bakeNext = b.nextElementSibling; if (bakeNext) b.parentNode.appendChild(b); } else {
    bakeNext.before(
      b);
    bakeNext = null;
  }
  if (had) b.focus({ preventScroll: true });
}

function fitBar() {
  const bar = $('bar'), fn = $('fname'), di = document.querySelector('#bar .docinfo'),
    pin = document.querySelector('#bar .pin');
  if (!bar) return;
  barOrder();
  {
    const c = $('count'), t = c.textContent;
    c.style.minWidth = '';
    if (A.S && !c.hidden && t.length < 22) {
      c.textContent = '88 edits, 1 for AI';
      c.style.minWidth = c.offsetWidth + 'px';
      c.textContent = t;
    }
  }
  const setLv = lv => {
    bar.classList.remove('w44');
    for (let k = 1; k <= FIT_LEVELS; k++) bar.classList.toggle('f' + k, k <= lv);
    bar.dataset.fit = lv;
  };
  const fitsAt = floor => bar.scrollWidth <= bar.clientWidth + 1 && pin.scrollWidth <= pin.clientWidth + 1 &&
    fn.clientWidth + 1 >= Math.min(fn.scrollWidth, floor) && di.scrollWidth <= di.clientWidth + 1;
  let fitted = false;
  for (const floor of [200, 100]) {
    for (let lv = 0; lv < FIT_LEVELS && !fitted; lv++) { setLv(lv); fitted = fitsAt(floor); }
    if (fitted) break;
  }
  for (let lv = FIT_LEVELS; lv <= FIT_LEVELS && !fitted; lv++) {
    setLv(lv);
    if (fitsAt(200)) break;
  }
  {
    bar.classList.add('w44');
    if (!(bar.scrollWidth <= bar.clientWidth + 1 && pin.scrollWidth <= pin.clientWidth + 1 && fn.clientWidth +
        1 >= Math.min(fn.scrollWidth, 100) && di.scrollWidth <= di.clientWidth + 1))
      bar.classList.remove('w44');
  }
  if (bar.dataset.fit > 4 && fn.scrollWidth > fn.clientWidth + 1) $('count').style.minWidth = '';
  if (!barDesk) bakeLast(bar.scrollWidth > bar.clientWidth + 1);
  edges();
}

window.addEventListener('resize', fitBar);

function edges() {
  for (const el of [$('bar'), ...document.querySelectorAll('.crow')]) {
    const over = el.scrollWidth > el.clientWidth + 1, l = over && el.scrollLeft > 1, r = over && el.scrollLeft +
      el.clientWidth < el.scrollWidth - 1;
    if (el.classList.contains('ovl') !== l) el.classList.toggle('ovl', l);
    if (el.classList.contains('ovr') !== r) el.classList.toggle('ovr', r);
    if (el.id === 'bar') {
      const br = el.getBoundingClientRect(), kr = $('bBake').getBoundingClientRect(), bk = r && kr.width &&
        kr.right > br.right - 34 ? Math.ceil(br.right - kr.left + 8) + 'px' : '0px';
      if (el.style.getPropertyValue('--bkw') !== bk) el.style.setProperty('--bkw', bk);
      const pn = over ? Math.ceil(el.querySelector('.pin').getBoundingClientRect().right - br.left) + 'px' : '0px';
      if (el.style.getPropertyValue('--pnw') !== pn) el.style.setProperty('--pnw', pn);
    }
  }
}

document.addEventListener('scroll', e => {
  if (e.target && e.target.nodeType === 1 && (e.target.id === 'bar' || e.target.classList.contains('crow')))
    edges();
}, true);
window.addEventListener('resize', () => requestAnimationFrame(edges));
new ResizeObserver(() => edges()).observe(document.querySelector('#bar .docinfo'));
$('bar').addEventListener('wheel', e => {
  const b = $('bar');
  if (e.ctrlKey || b.scrollWidth <= b.clientWidth + 1 || Math.abs(e.deltaX) > Math.abs(e.deltaY))
    return;
  b.scrollLeft += e.deltaY;
  e.preventDefault();
}, { passive: false });
{
  let g = null;
  document.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button) return;
    const el = e.target.closest && e.target.closest('#bar,.crow');
    if (!el || el.scrollWidth <= el.clientWidth + 1) return;
    g = { el, x: e.clientX, s: el.scrollLeft, moved: false };
  }, true);
  document.addEventListener('pointermove', e => {
    if (!g) return;
    if (!(e.buttons & 1)) { g = null; return; }
    const dx = e.clientX - g.x;
    if (!g.moved && Math.abs(dx) > 6) { g.moved = true; g.el.classList.add('dragging'); }
    if (g.moved) { g.el.scrollLeft = g.s - dx; e.preventDefault(); }
  }, true);
  document.addEventListener('pointerup', () => {
    if (!g) return;
    const was = g;
    g = null;
    if (!was.moved) return;
    was.el.classList.remove('dragging');
    A.dragScrolls = (A.dragScrolls || 0) + 1;
    const stop = ev => { ev.stopImmediatePropagation(); ev.preventDefault(); };
    window.addEventListener('click', stop, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', stop, true), 0);
  }, true);
  document.addEventListener('wheel', e => {
    const el = e.target.closest && e.target.closest('.crow');
    if (!el || e.ctrlKey || el.scrollWidth <= el.clientWidth + 1 || Math.abs(e.deltaX) > Math.abs(e.deltaY))
      return;
    el.scrollLeft += e.deltaY;
    e.preventDefault();
  }, { passive: false, capture: true });
}
$('bar').addEventListener('focusin', e => {
  const b = $('bar');
  if (b.scrollWidth > b.clientWidth + 1 && e.target !== $('bBake') && !e.target.closest('.pin')) {
    try { e.target.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (x) { }
    requestAnimationFrame(edges);
  }
});

function setMode(m) {
  commitText();
  const back = m === 'edit' && A.mode !== 'edit' && A.det && A.det.count > 1 ? syncNow() : null;
  A.mode = m;
  for (const s of [A.touchSheet, A.stepSheet]) if (s) s.disabled = m !== 'edit';
  if (m !== 'edit') select(null);
  refresh();
  status(m === 'edit' ? (back === -1 ? 'Edit mode on slide ' + (A.cur + 1) +
      ': the deck does not say which slide it is showing, so LastPixel stays on the slide it knew.'
      : 'Edit mode: click to select, double-click to type, drag to move.')
      : 'Preview mode: the deck gets your clicks and keys. Switch back to Edit to change things.');
  if (m !== 'edit' && A.frame) A.frame.focus();
}

$('bar').addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('button');
  if (b && e.detail > 0 && b !== $('bSamples')) {
    b.blur();
    if (A.editing && A.editing.el.isConnected) {
      try { A.frame.focus(); A.editing.el.focus({ preventScroll: true }); } catch (er) { }
    }
  }
});
$('bOpen').onclick = pickAndOpen;
$('inFile').onchange = e => {
  const f = e.target.files[0];
  if (f) openFile(f);
  e.target.value = '';
};
$('bUndo').onclick = undo;
$('bRedo').onclick = redo;
$('bBake').onclick = () => bake();
for (const t of ['pointerdown', 'keydown'])
  document.addEventListener(t, () => { A.parentAt = performance.now(); }, true);
$('bTrust').onclick = () => { $('trust').hidden = true; layout(); };
$('bEdit').onclick = () => setMode('edit');
$('bPreview').onclick = () => setMode('preview');
$('bParent').onclick = selectParent;
$('bText').onclick = () => A.sel && openText(A.sel);
$('bDup').onclick = doDuplicate;
$('bDel').onclick = doDelete;
$('bImg').onclick = pickImage;
$('inImg').onchange = e => {
  const f = e.target.files[0], el = A.sel;
  e.target.value = '';
  if (!f || !el) return;
  const r = new FileReader();
  r.onload = () => replaceImage(el, r.result);
  r.readAsDataURL(f);
};
$('bReload').onclick = () => reloadFromDisk(false);

function toggleChat(open) {
  const c = $('chat').classList.toggle('closed', open === undefined ? undefined : !open);
  $('bChat').setAttribute('aria-expanded', c ? 'false' : 'true');
  $('bChat').classList.toggle('on', !c);
  if (X2) X2.syncBtns();
  setTimeout(layout, 200);
  layout();
}

$('bChat').onclick = () => toggleChat();
$('bChatClose').onclick = () => { toggleChat(false); $('bChat').focus(); };
const RAIL_KEY = 'lastpixel-rail', RAIL_MIN = 160, RAIL_DEF = 236;
const railMax = () => Math.max(RAIL_MIN, Math.min(480, Math.round(window.innerWidth * 0.4)));
const RAILST = { w: RAIL_DEF, off: false };
try {
  const m = /^(\d{2,4})(,off)?$/.exec(localStorage.getItem(RAIL_KEY) || '');
  if (m) { RAILST.w = Math.max(RAIL_MIN, Math.min(480, +m[1])); RAILST.off = !!m[2]; }
} catch (e) { }
function railSave() {
  try {
    localStorage.setItem(RAIL_KEY, Math.round(RAILST.w) + (RAILST.off ? ',off' : ''));
  } catch (e) { }
}

function railApply(save) {
  const w = Math.max(RAIL_MIN, Math.min(railMax(), Math.round(RAILST.w))), app = $('app'), b = $('bRail'),
    g = $('railGrip');
  app.style.setProperty('--railW', w + 'px');
  app.style.setProperty('--thumbW', (w - 60) + 'px');
  app.classList.toggle('railOff', RAILST.off);
  b.setAttribute('aria-expanded', String(!RAILST.off));
  b.classList.toggle('on', !RAILST.off);
  b.dataset.tip = (RAILST.off ? 'Show' : 'Hide') + ' the slides list (Ctrl+Alt+1)';
  g.setAttribute('aria-valuenow', String(RAILST.off ? 0 : w));
  g.setAttribute('aria-valuemax', String(railMax()));
  g.setAttribute('aria-valuetext', RAILST.off ? 'Slides list hidden' : w + ' pixels wide');
  if (!RAILST.off)
    for (const f of $('slides').querySelectorAll('.thumb iframe.tf')) {
      const bw = f.parentNode.clientWidth, fw = parseFloat(f.style.width);
      if (bw && fw) f.style.transform = 'scale(' + (bw / fw) + ')';
    }
  if (save) railSave();
  layout();
}

function toggleRail(show) {
  RAILST.off = show === undefined ? !RAILST.off : !show;
  if (RAILST.off && $('rail').contains(document.activeElement)) $('bRail').focus();
  railApply(true);
  return !RAILST.off;
}

$('bRail').onclick = () => toggleRail();
{
  const g = $('railGrip');
  let d = null;
  const setW = w => {
    if (w < RAIL_MIN * 0.6) { if (!RAILST.off) { RAILST.off = true; railApply(false); } return; }
    RAILST.off = false;
    RAILST.w = Math.max(RAIL_MIN, Math.min(railMax(), w));
    railApply(false);
  };
  g.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    try { g.setPointerCapture(e.pointerId); } catch (x) { }
    d = { left: $('main').getBoundingClientRect().left };
    g.classList.add('drag');
    document.body.classList.add('railDrag');
  });
  g.addEventListener('pointermove', e => { if (d) setW(e.clientX - d.left); });
  const end = e => {
    if (!d) return;
    d = null;
    g.classList.remove('drag');
    document.body.classList.remove('railDrag');
    try { g.releasePointerCapture(e.pointerId); } catch (x) { }
    railSave();
  };
  g.addEventListener('pointerup', end);
  g.addEventListener('pointercancel', end);
  g.addEventListener('lostpointercapture', end);
  g.addEventListener('dblclick', () => {
    RAILST.off = false;
    RAILST.w = RAIL_DEF;
    railApply(true);
  });
  g.addEventListener('keydown', e => {
    const k = e.key;
    let w = RAILST.off ? RAIL_MIN : Math.min(railMax(), RAILST.w);
    if (k === 'Enter' || k === ' ') {
      e.preventDefault();
      e.stopPropagation();
      toggleRail();
      return;
    }
    if (k === 'ArrowLeft')
      w -= 16;
    else if (k === 'ArrowRight')
      w += 16;
    else if (k === 'Home') w = RAIL_MIN; else if (k === 'End') w = railMax(); else return;
    e.preventDefault();
    e.stopPropagation();
    RAILST.off = false;
    RAILST.w = Math.max(RAIL_MIN, Math.min(railMax(), w));
    railApply(true);
  });
  window.addEventListener('resize', () => railApply(false));
}
railApply(false);
const THEME_KEY = 'lastpixel-theme';
function theme() {
  return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

function applyTheme(t) {
  const dark = t === 'dark', b = $('bTheme');
  if (dark)
    document.documentElement.setAttribute('data-theme', 'dark');
  else
    document.documentElement.removeAttribute('data-theme');
  b.setAttribute('aria-pressed', dark ? 'true' : 'false');
  b.dataset.tip = dark ? 'Switch to light mode' : 'Switch to dark mode';
}

function setTheme(t, animate) {
  const go = () => applyTheme(t);
  const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (animate && !still && document.startViewTransition) {
    try { document.startViewTransition(go); } catch (
      e) { go(); }
  } else
    go();
  try { localStorage.setItem(THEME_KEY, t); } catch (e) { }
  A.theme = t;
  return t;
}

applyTheme(theme());
$('bTheme').onclick = () => setTheme(theme() === 'dark' ? 'light' : 'dark', true);
const NARROW_PX = 1100;

function narrowCheck() {
  const n = Math.min(window.innerWidth, document.documentElement.clientWidth || 1e9) < NARROW_PX, app = $('app') ,
    was = app.classList.contains('narrow');
  if (n === was) return;
  app.classList.toggle('narrow', n);
  if (n) { A.chatWide = !$('chat').classList.contains('closed'); toggleChat(false); } else
    toggleChat(A.chatWide !== false);
}

window.addEventListener('resize', narrowCheck);
narrowCheck();
for (const ev of ['pointerdown', 'mousedown', 'click', 'dblclick', 'contextmenu'])
  $('cover').addEventListener(ev, e => {
    e.preventDefault();
    e.stopPropagation();
    if (ev === 'pointerdown') coverSay();
  });
$('bOpen2').onclick = pickAndOpen;
$('sver').textContent = 'LastPixel ' + VERSION;

function licenceText() {
  const t = document.getElementById('dsLicenses');
  return t ? t.textContent.replace(/^\s*LICENSES\.txt \(non-ASCII[^\n]*\n/, '').replace(/\\u([0-9a-fA-F]{4})/g,
    (m, h) => String.fromCharCode(parseInt(h, 16))).trim() : null;
}

function about() {
  const t = licenceText();
  return modal('About LastPixel ' + VERSION,
    '<p>' +
      'Edit self-contained HTML decks and pages in place. LastPixel itself sends nothing anywhere. Your deck\'s own scripts, pictures and links still run as they do in a browser, so they may make requests of their own. Only open decks you trust.</p>' +
      '<p class="small">LastPixel is free software under the MIT License. Copyright (c) 2026 Hader OSS.</p>' +
      '<p class="small">' +
      'It includes third-party code (parse5, MIT; entities, BSD-2-Clause) and the Inter typeface (SIL Open Font License 1.1). The MIT text and their full licence texts:</p>' +
      (t ? '<pre class="lic">' + escHtml(t).replace(/\S+\.(js|css|html|txt)\b/g, '<i>$&</i>') + '</pre>'
          : '<p class="small">See LICENSES.txt next to this file.</p>'), [['Close', 'close', true]]);
}

$('sver').onclick = about;
$('status').addEventListener('click', e => {
  if (e.target.closest('button')) return;
  const t = $('status').querySelector('.stext');
  if (t && (t.scrollWidth > t.clientWidth + 1 || $('sbar').classList.contains('full')))
    $('sbar').classList.toggle('full');
});
$('bCopy').onclick = copyRequest;
$('bSaveReq').onclick = () => saveRequest();
$('bSaveReq').hidden = !window.showDirectoryPicker;
RL = new RequestList({
  row: $('bCopy').parentElement,
  box: $('bCopy').parentElement,
  canSave: !!window.showDirectoryPicker,
  name: () => A.name,
  build: () => buildRequest($('ask').value, A.sel, A.pendingExtra),
  words: () => $('ask').value,
  where: () => (A.det && A.det.count ? 'Slide ' + (A.cur + 1) : '') +
    (A.sel ? (A.det && A.det.count ? ', ' : '') + partWord(A.sel) : ''),
  clear: () => {
    $('ask').value = '';
    A.askAuto = A.askFor = A.pendingExtra = null;
    renderChatContext();
  },
  show: t => {
    $('reqText').textContent = t;
    $('preview').open = true;
    const r = document.createRange();
    r.selectNodeContents($('reqText'));
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
  },
  status,
  save: t => saveRequest(t)
});
DSAPI.reqList = RL;
DSAPI.review = { mergeMine, goBack, changes: () => A.lastChange, prev: () => !!A.prevVersion };
$('ask').oninput = () => { A.askKey = askKey(); renderChatContext(); };
$('bAskAdapter').onclick = askAdapter;
$('bApplyAdapter').onclick = () => applyAdapter($('adapterIn').value);
const stage = $('stage');
CP = colourPanel({
  A,
  P,
  $,
  act,
  status,
  plural,
  escHtml,
  undo: () => undo(),
  redo: () => redo(),
  thumbRefresh,
  frameToStage,
  curSlideEl,
  layout: () => layout(),
  HIDDEN_FRAME_CSS,
  hiddenGo: async (w, i) => {
    const sc = w.document.createElement('script');
    sc.textContent = DSFIND_SRC;
    w.document.documentElement.appendChild(sc);
    sc.remove();
    const a = A.det && adapterForCopy(A.det);
    if (a) {
      const ad = Object.assign({}, a);
      delete ad.count;
      delete ad.currentFn;
      await w.DSFind.useAdapter(ad);
    } else
      await w.DSFind.detect({ noNav: true, loadMaxMs: 2000 });
    await w.DSFind.goTo(i);
    try { await w.DSFind.settle({ maxMs: 1500 }); } catch (e) { }
  },
  FRAME_W,
  FRAME_H,
  ask: text => {
    openChat();
    const ask = $('ask');
    ask.value = text;
    A.askAuto = text;
    A.askFor = null;
    A.askKey = askKey();
    if (A.forClaude && !A.forClaude.has('colour'))
      A.forClaude.set('colour', 'a colour LastPixel cannot change');
    refresh();
    renderChatContext();
    ask.focus();
  }
});
DSAPI.colours = CP;
FX = features({
  countUp,
  gr: () => GR,
  lo: () => LO,
  A,
  P,
  $,
  act,
  status,
  select,
  goSlide,
  handOff,
  commitText,
  startText,
  setMode,
  refresh,
  drawSel,
  thumbRefresh,
  slideIndexOf,
  curSlideEl,
  finderRes,
  frameToStage,
  track,
  addProps,
  unZero,
  Mover,
  restoreStyle,
  scriptUses,
  slidesIn,
  slideBox,
  movePreviewStart,
  holdPrep,
  holdMove,
  holdGuide,
  heldNote,
  drawGuides,
  escHtml
});
DSAPI.fx = FX;
DK = datakit({
  A,
  P,
  act,
  status,
  handOff,
  commitText,
  refresh,
  drawSel,
  modal,
  busy,
  escHtml,
  goSlide,
  verify: (h, items) => verifyScriptEdit(h, items),
  navCall,
  HIDDEN_FRAME_CSS,
  FRAME_W,
  FRAME_H
});
DSAPI.dk = DK;
DSAPI.dropEdit = dropEdit;
DSAPI.removeOneEdit = removeOneEdit;
X2 = extras({
  gr: () => GR,
  lo: () => LO,
  dropDeck,
  pasteLines,
  A,
  P,
  $,
  act,
  toggleChat,
  selectParent,
  status,
  select,
  goSlide,
  handOff,
  commitText,
  startText,
  setMode,
  refresh,
  drawSel,
  thumbRefresh,
  curSlideEl,
  frameToStage,
  Mover,
  restoreStyle,
  escHtml,
  modal,
  busy,
  partWord,
  wordsOf,
  slidesIn,
  targetOf,
  refusal,
  doDuplicate,
  doDelete,
  replaceImage,
  undo,
  HIDDEN_FRAME_CSS,
  FRAME_W,
  FRAME_H,
  fx: () => FX,
  tk: () => TK ,
  dk: () => DK
});
LO = loose({ A, $, status, startText, commitText, drawSel, refresh, slidesIn, pastEdge, fx: () => FX, gr: () => GR });
DSAPI.lo = LO;
GR = groups({
  lo: () => LO,
  A,
  P,
  $,
  act,
  status,
  select,
  scriptUses,
  fx: () => FX,
  x2: () => X2,
  curSlideEl,
  slidesIn,
  slideBox,
  partWord,
  frameToStage,
  drawSel,
  Mover,
  restoreStyle,
  track,
  addProps,
  unZero,
  scalesText,
  pastEdge,
  pickQuiet: (t, x, y) => {
    const k = A.pickMiss, r = pickAt(t, x, y);
    A.pickMiss = k;
    return r;
  }
});
DSAPI.gr = GR;
if (!DSAPI.fx) DSAPI.fx = FX;
DSAPI.x2 = X2;
DSAPI.handOff = handOff;
TK = textkit({
  lo: () => LO,
  A,
  P,
  act,
  status,
  handOff,
  commitText,
  startText,
  restoreStyle,
  targetOf,
  refusal,
  modal,
  busy,
  escHtml,
  refresh,
  drawSel,
  undo: () => undo(),
  HIDDEN_FRAME_CSS,
  FRAME_W,
  FRAME_H,
  fx: () => FX,
  x2: () => X2
});
DSAPI.tk = TK;
PZ = present({
  A,
  P,
  $,
  status,
  plural,
  commitText,
  goSlide,
  refresh: () => refresh(),
  undo: () => undo(),
  adapterForCopy,
  finderSrc: DSFIND_SRC
});
PZ.panel($('xClaude'));
DSAPI.present = PZ;
DSAPI.rail = { state: RAILST, toggle: toggleRail, KEY: RAIL_KEY };
DSAPI.zoom = { set: setZoom, step: zoomStep };
DSAPI.touch = TP;
const hasFiles = e => !!(e.dataTransfer && [...e.dataTransfer.types].includes('Files'));

function dropDeck(e) {
  const it = e.dataTransfer.items && e.dataTransfer.items[0], f = e.dataTransfer.files[0];
  const hp = it && it.getAsFileSystemHandle ? it.getAsFileSystemHandle() : null;
  (async () => {
    let h = null;
    try { h = hp ? await hp : null; } catch (err) { }
    if (h && h.kind === 'file') return openHandle(h);
    if (f) return openFile(f);
  })();
}

document.addEventListener('dragover', e => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  $('empty').classList.toggle('drag', stage.contains(e.target));
}, true);
stage.addEventListener('dragleave', () => $('empty').classList.remove('drag'));
document.addEventListener('drop', e => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  e.stopPropagation();
  $('empty').classList.remove('drag');
  if (stage.contains(e.target) && X2 && X2.onDrop(e)) return;
  const f = e.dataTransfer.files[0];
  if (f && /^image\//.test(f.type) && A.S) {
    status(A.mode === 'edit' ? 'To add a picture, drop it on the slide.'
        : 'To add a picture, switch to Edit and drop it on the slide.', 'warn');
    return;
  }
  dropDeck(e);
}, true);
window.addEventListener('beforeunload', e => { if (unsavedCount()) { e.preventDefault(); e.returnValue = ''; } });
new ResizeObserver(layout).observe(stage);
{
  const b = $('sbar'), wide = matchMedia(
    '(min-width:1200px) and (min-height:500px),(min-width:900px) and (min-height:500px) and (pointer:fine)'), BAR = 35;
  const over = () => {
    const x = wide.matches ? Math.max(0, Math.ceil(b.getBoundingClientRect().height - BAR)) : 0;
    b.style.marginTop = x ? -x + 'px' : '';
    $('app').style.setProperty('--sbo', x + 'px');
  };
  new ResizeObserver(over).observe(b);
  wide.addEventListener('change', over);
}
{
  const h = document.querySelector('.railhead');
  new ResizeObserver(() => $('rail').style.scrollPaddingTop = h.offsetHeight + 'px').observe(h);
}
new ResizeObserver(() => {
  const rl = $('rail'), c = $('slides').querySelector('li.cur');
  if (!c) return;
  const r = c.getBoundingClientRect(), b = rl.getBoundingClientRect();
  if (r.bottom > b.top && r.top < b.bottom &&
      (r.bottom > b.bottom || r.top < b.top + (parseFloat(rl.style.scrollPaddingTop) || 0)))
    c.scrollIntoView({ block: 'nearest' });
}).observe($('rail'));
refresh();
fitBar();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitBar);

const SAMPLES = (() => {
  try {
    const t = document.getElementById('dsSamples');
    return t ? JSON.parse(t.textContent) : null;
  } catch (e) { return null; }
})();

async function openUrl(url, name, force) {
  if (!force && !(await confirmDiscard())) return { cancelled: true };
  let u;
  try { u = new URL(url, location.href); } catch (
    e) { status('Not a valid address: ' + url, 'err'); return { error: 'bad url' }; }
  if (!/^https?:$/.test(location.protocol) || u.origin !== location.origin) {
    status('Decks can be opened by address only when LastPixel itself is served over http(s), and only from the same site (' +
        url + ').', 'warn');
    return { error: 'not same origin' };
  }
  busy('Loading ' + (name || u.pathname.split('/').pop()) + '...');
  try {
    const r = await fetch(u.href, { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const b = new Uint8Array(await r.arrayBuffer());
    busy('');
    const nm = name || decodeURIComponent(u.pathname.split('/').pop()) || 'deck.html';
    return await openBytes(b, nm,
      {
        handle: null,
        stamp: { lastModified: Date.now(), size: b.length },
        srcUrl: u.href,
        keepOriginal: force &&
          A.name === nm,
        user: true
      });
  } catch (e) {
    busy('');
    status('Could not load ' + url + ': ' + e.message, 'err');
    return { error: e.message };
  }
}

function samplesMenu(open) {
  const m = $('menuSamples'), b = $('bSamples');
  if (open === false || (open === undefined && !m.hidden)) {
    m.hidden = true;
    b.setAttribute('aria-expanded', 'false');
    return;
  }
  const r = b.getBoundingClientRect();
  m.style.left = r.left + 'px';
  m.style.top = (r.bottom + 6) + 'px';
  m.hidden = false;
  b.setAttribute('aria-expanded', 'true');
  const first = m.querySelector('button');
  first && first.focus();
}

if (SAMPLES && SAMPLES.length) {
  const mk = (box, cls) => {
    for (const x of SAMPLES) {
      const bt = document.createElement('button');
      if (cls) bt.setAttribute('role', cls);
      bt.innerHTML = '<span>' + escHtml(x.title || x.file) + '</span><small>' + escHtml(x.note || x.file) + '</small>';
      bt.onclick = () => {
        samplesMenu(false);
        openUrl('samples/' + encodeURIComponent(x.file), x.file);
      };
      box.appendChild(bt);
    }
  };
  mk($('menuSamples'), 'menuitem');
  const es = $('emptySamples');
  es.hidden = false;
  es.innerHTML = '<div class="shead">Or try a sample deck</div>';
  mk(es);
  $('bSamples').hidden = false;
  fitBar();
  $('bSamples').onclick = e => { e.stopPropagation(); samplesMenu(); };
  document.addEventListener('pointerdown', e => {
    if (!$('menuSamples').hidden && !e.target.closest('#menuSamples,#bSamples')) samplesMenu(false);
  });
  $('menuSamples').addEventListener('keydown', e => {
    const items = [...$('menuSamples').querySelectorAll('button')], i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      samplesMenu(false);
      $('bSamples').focus();
    }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length];
      n && n.focus();
    }
  });
}
{
  const q = new URLSearchParams(location.search).get('deck');
  if (q) openUrl(q, null, true); else preloadOpen();
}

(function tips() {
  const tip = $('tip');
  let t = null, cur = null;
  let warm = 0;
  const hide = () => {
    if (!tip.hidden) warm = performance.now() + 400;
    cur = null;
    clearTimeout(t);
    tip.hidden = true;
  };
  const show = (el, ms) => {
    cur = el;
    clearTimeout(t);
    t = setTimeout(() => {
      if (cur !== el || !el.isConnected || !el.dataset.tip) return;
      tip.textContent = el.dataset.tip;
      tip.style.left = tip.style.top = 0;
      tip.hidden = false;
      const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
      tip.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2)) + 'px';
      tip.style.top = (r.bottom + 8 + h > innerHeight ? r.top - h - 8 : r.bottom + 8) + 'px';
    }, ms);
  };
  document.addEventListener('mouseover', e => {
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (el) { if (el !== cur) show(el, !tip.hidden || performance.now() < warm ? 0 : 450); } else if (cur) hide();
  });
  document.addEventListener('focusin', e => {
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (el && el.matches(':focus-visible')) show(el, 150); else hide();
  });
  document.addEventListener('focusout', hide);
  document.addEventListener('pointerdown', hide, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); }, true);
})();

Object.assign(DSAPI, { checkDraft, restoreDraft, draftTick, parseDraft, draftDelete, chooseDraftFolder, });
Object.assign(DSAPI, {
  doScaleText,
  scalesText,
  Mover,
  slideDelete,
  slideDuplicate,
  slideMove,
  slideLinks,
  orderBlock,
  slideToks,
  setTheme,
  theme,
  about,
  licenceText,
  fitBar,
  openUrl,
  buildThumbs: startThumbs,
  openBytes,
  openHandle,
  openFile,
  bake,
  preloadOpen,
  connectPreload,
  undo,
  redo,
  select,
  startText,
  commitText,
  goSlide,
  doMove,
  doRotate,
  doResize,
  doDelete,
  doDuplicate,
  replaceImage,
  nudge,
  reloadFromDisk,
  buildRequest,
  copyRequest,
  applyAdapter,
  setMode,
  describe,
  backup,
  frameToStage
});
for (const t of ['pointerdown', 'keydown', 'touchstart'])
  window.addEventListener(t, e => { if (e.isTrusted) A.inputAt = performance.now(); }, true);
