// Pictures, the right-click menu and keyboard editing.
import { textbar } from './textbar.js';
const SKIP = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|TITLE|META|LINK|HEAD|BR|WBR|SOURCE|TRACK)$/;
const MEDIA = /^(IMG|SVG|VIDEO|CANVAS|PICTURE|IFRAME|OBJECT|EMBED)$/i;
const PIC_TYPES = /^image\/(png|jpeg|gif|webp|svg\+xml)$/;
const MAX_SIDE = 1920;
const CSS = '#partMenu{min-width:236px}' +
  '#partMenu button{flex-direction:row;align-items:center;justify-content:space-between;gap:var(--s3)}' +
  '#partMenu hr{border:0;border-top:1px solid var(--hair);margin:var(--s1) 0}'
  + '#stage:focus{outline:none}#stage:focus-visible{outline:2px solid var(--interactive);outline-offset:-2px}'
  + '@media (max-width:639.98px),(max-height:499.98px){'
  + '#bar{flex-wrap:nowrap;height:56px;padding:0 6px;gap:2px;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;overscroll-behavior-x:contain}' +
  '#bar::-webkit-scrollbar{display:none}#bar.f6{overflow-x:auto;scrollbar-width:none}'
  + '#bar .tb{min-width:44px;height:44px;padding:0;justify-content:center}#bar .tb>span,#bar .seg button span,#bar .brand span{display:none}'
  + '#bar #bBake{height:34px;padding:0 11px 0 9px;gap:5px;font-size:13px;margin-left:2px}' +
  '#bar #bBake svg{width:16px;height:16px}#bar #bBake>span{display:inline}#bar .sep,#bar .grow{display:none}' +
  '#bar .docinfo{flex:none;min-width:0;max-width:60vw}'
  + '#bar .tb:disabled:not(#bBake){display:none}#bar .seg{height:auto;padding:2px;align-items:center}#bar .seg button{height:44px}'
  + '#bar .tgroup{flex-wrap:nowrap;height:auto}'
  + '#main{flex-direction:column}#stage{order:1;min-height:180px}'
  + '#rail{order:2;width:auto;height:104px;border-right:0;border-top:1px solid var(--hair);flex-direction:row;overflow-x:auto;overflow-y:hidden}'
  + '#rail .railhead,#rail .railnote{display:none}#slides{display:flex;flex-direction:row;gap:4px;padding:6px 8px;flex:none}'
  + '#slides li{padding:4px;flex:none;min-height:44px}#slides li .n{width:14px}' +
  '#slides li .thumb{width:128px;height:72px}' +
  '#slides li .tmore{width:44px;height:44px;opacity:1;top:2px;right:2px;background:color-mix(in srgb,var(--ground) 88%,transparent)}' +
  '#slides li:not(.cur) .tmore{display:none}'
  + '#chat{position:absolute;z-index:20;top:0;right:0;bottom:0;width:100%;border-left:0}#chat.closed{width:0}.chead .tb{width:44px;height:44px}'
  + '#sbar{flex-wrap:wrap;height:auto;min-height:32px}#status{white-space:normal}#sbar button{min-height:44px}' +
  '.menu{min-width:0;max-width:calc(100vw - 12px)}'
  + '#findBar{left:4px;right:4px;width:auto}#findBar button{min-height:44px}' +
  '#chat button,#chat select,#chat input:not([type=checkbox]):not([type=radio]){min-height:44px}}'
  + '#chat{gap:0}#chat .chead{margin-bottom:var(--s2)}.xsec{border-top:1px solid var(--hair);padding:var(--s2) 0}' +
  '.xsec:first-child{border-top:0;padding-top:0}'
  + '.xsec>h3,.xsec>.xh{margin:0;font-size:var(--step-0);font-weight:650;letter-spacing:-.011em;color:var(--ink)}'
  + '.xh{display:flex;width:100%;align-items:center;justify-content:space-between;gap:var(--s2);min-height:36px;padding:0;background:transparent;border:0;text-align:left;cursor:pointer}'
  + '.xh small{font-weight:500;color:var(--ink-muted);font-size:var(--step--1)}' +
  '.xh .chev{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.6;transition:transform var(--base) var(--ease)}' +
  '.xsec.fold .xh .chev{transform:rotate(-90deg)}'
  + '.xwrap{display:grid;grid-template-rows:1fr;opacity:1;transition:grid-template-rows var(--base) var(--ease),opacity var(--base) var(--ease)}' +
  '.xsec.fold .xwrap{grid-template-rows:0fr;opacity:0}' +
  '.xin{overflow:hidden;min-height:0;display:flex;flex-direction:column;gap:12px}'
  + '.xsec.xctx{display:grid;grid-template-rows:auto 1fr;transition:grid-template-rows var(--base) var(--ease),opacity var(--base) var(--ease),padding var(--base) var(--ease),border-color var(--base) var(--ease)}' +
  '.xsec.xctx.off{grid-template-rows:0fr 0fr;opacity:0;padding:0;border-color:transparent;overflow:hidden}' +
  '.xsec.xctx>*{min-height:0;overflow:hidden}'
  + '.xrow{display:flex;flex-wrap:wrap;gap:var(--s1);margin-top:var(--s1)}' +
  '.xrow button{height:36px;padding:0 14px;font-size:var(--step--1);border-radius:999px;box-shadow:inset 0 0 0 1px var(--line);color:var(--ink)}' +
  '.xrow button:hover:not(:disabled){background:var(--hover)}' +
  '.xrow button:disabled{color:var(--ink-muted);box-shadow:inset 0 0 0 1px var(--hair)}' +
  '.xrow button.sq{width:36px;padding:0}.xrow .fxb{font-family:Georgia,serif;font-size:15px}'
  + '.xrow button.on{background:var(--press);color:var(--ink)}' +
  '.xmeta{font-size:var(--step--1);color:var(--ink-muted);margin-top:2px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}' +
  '.xmeta b{color:var(--ink);font-weight:600}'
  + '.xcols{display:flex;flex-wrap:wrap;gap:6px;margin-top:var(--s1)}.xcols .cdot{width:28px;height:28px}'
  + '@media (prefers-reduced-motion:reduce){.xwrap,.xsec.xctx,.xh .chev{transition:none}}'
  + '@media (max-width:639.98px),(max-height:499.98px){.xrow button,.xh{min-height:44px;height:44px}' +
  '.xrow button.sq{width:44px}.xcols .cdot{width:44px;height:44px}}'
  + '#bar #bPanel.on,#bar #bChat.on{color:var(--ink)}'
  + '.xdata{display:flex;align-items:center;gap:var(--s2);font-size:var(--step--1);color:var(--ink-muted)}' +
  '.xdata span{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}' +
  '.xdata input{flex:0 0 46%;min-width:0;height:32px;padding:0 8px;border-radius:6px;border:1px solid var(--line);background:var(--ground);color:var(--ink);font:inherit;font-variant-numeric:tabular-nums}' +
  '.xdata input:focus-visible{outline:2px solid var(--interactive);outline-offset:1px}';

export function extras(S) {
  const { A, P, $ } = S;
  const st = A.x2 = { seq: 0, menuFor: null, lastPaste: null, lastCheck: null };
  const say = (msg, kind, acts) => S.status(msg, kind || '', acts || []);
  const refuse = (msg, el, ask) => {
    say(msg, 'warn', ask ? [['Ask AI', () => askClaude(el, ask)]] : []);
    A.lastReport = { refused: true, reason: msg };
    return { refused: true, reason: msg };
  };
  function askClaude(el, words) {
    S.handOff(el || null, 'editing');
    const a = $('ask');
    a.value = words;
    A.askAuto = words;
  }
  const busyNow = () => {
    if (A.covered || A.drawLoop || A.jobBusy || (A.jobs && A.jobs.length) ||
        A.baking) { say('Wait a moment: the slides are being updated.'); return true; }
    return false;
  };
  const FX = () => S.fx();
  const r2 = v => Math.round(v * 100) / 100;
  const escA = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g,
    '&gt;');
  const owns = el => !!(el && el.nodeType === 1 && el.hasAttribute && el.hasAttribute('data-ds-pic'));
  const styleOf = m => 'position:absolute;left:' + r2(m.left) + '%;top:' + r2(m.top) + '%;width:' + r2(m.width) +
    '%;height:auto;max-width:none;max-height:none;margin:0;z-index:' + (m.z || 20);
  const withHtml = m => Object.assign(m,
    { html: '<img src="' + escA(m.src) + '" alt="' + escA(m.alt) + '" style="' + styleOf(m) + '">' + m.tail });
  const setModel = (k, m) => A.S._set(k, m ? withHtml(m) : undefined, 'picture');
  const picKeys = () => A.S ? [...A.S.state.keys()].filter(k => /^pic:\d+:\d+$/.test(k)) : [];
  const liveSlide = id => A.doc && A.doc.querySelector('[data-ds="' + id + '"]:not([data-ds-s])');
  function sync() {
    if (!A.doc || !A.S) return;
    const keys = new Set(picKeys());
    for (const el of [...A.doc.querySelectorAll('[data-ds-pic]')])
      if (!keys.has(el.getAttribute('data-ds-pic'))) { if (A.sel === el) S.select(null); el.remove(); }
    for (const k of keys) {
      const m = A.S.state.get(k), host = liveSlide(+k.split(':')[1]);
      if (!host) continue;
      let el = host.querySelector(':scope > img[data-ds-pic="' + k + '"]');
      if (!el) {
        el = A.doc.createElement('img');
        el.setAttribute('data-ds-pic', k);
        host.appendChild(el);
      }
      if (el.__x2 !== m) {
        if (el.getAttribute('src') !== m.src) el.setAttribute('src', m.src);
        el.setAttribute('alt', m.alt);
        el.setAttribute('style', styleOf(m));
        el.__x2 = m;
      }
    }
    S.drawSel();
  }
  const liveSync = { undo: () => sync(), redo: () => sync() };
  function slideTarget(sl, what) {
    const words = 'Please ' + what + ' on slide ' + (A.cur + 1) + ' (LastPixel could not place it in the file).';
    if (!sl || !A.det || A.det.mode === 'headings')
      return { no: 'Not added: no slide is shown, so there is no place to put a picture.' };
    let s = null;
    try { s = P.sourceOf(A.S, sl); } catch (e) { }
    if (s && s.kind === 'source' && s.scope)
      return { no: 'Not added: this slide is a copy that is not baked yet. Press Bake first, then add the picture.' };
    const n = s && s.kind === 'source' && !s.clone && A.S.node(s.id);
    if (!n || n.implied || n.endTagStart == null || sl.namespaceURI === 'http://www.w3.org/2000/svg' ||
        sl.closest('svg,foreignObject'))
      return { no: 'Not added: this slide is built by the deck\'s script (or is a drawing), so there is no place in the file to put a picture. Ask AI.',
        words };
    if (A.win.getComputedStyle(sl).position === 'static')
      return { no: 'Not added: this slide does not place parts by position, so a new picture could land in the wrong place. Ask AI.',
        words };
    return { id: s.id, n };
  }
  function readUrl(file) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = () => rej(r.error || new Error('read failed'));
      r.readAsDataURL(file);
    });
  }
  async function loadPicture(file) {
    const type = (file && file.type || '').toLowerCase();
    if (!PIC_TYPES.test(type))
      return { error: (file && file.name ? file.name + ' is not' : 'That is not') +
          ' a picture the deck can show here. Use PNG, JPEG, GIF, WebP or SVG.' };
    let src;
    try { src = await readUrl(file); } catch (e) {
      return { error: 'The picture could not be read (' + (e.message || e) + ').' };
    }
    const img = new Image();
    img.src = src;
    try { await img.decode(); } catch (e) {
      return { error: 'The picture could not be opened: the file may be damaged.' };
    }
    let w = img.naturalWidth, h = img.naturalHeight, note = '';
    if (!/gif|svg/.test(type) && Math.max(w, h) > MAX_SIDE) {
      const f = MAX_SIDE / Math.max(w, h), W = Math.round(w * f), H = Math.round(h * f),
        c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      c.getContext('2d').drawImage(img, 0, 0, W, H);
      const out = type === 'image/png' ? 'image/png' : type === 'image/webp' ? 'image/webp' : 'image/jpeg';
      src = c.toDataURL(out, 0.9);
      note = ' (scaled down from ' + w + ' by ' + h + ' to ' + W + ' by ' + H + ' px)';
      w = W;
      h = H;
    }
    if (/gif|svg/.test(type) && src.length > 3 * 1024 * 1024)
      note += ' (large: ' + Math.round(src.length / 1048576) + ' MB of ' + (type.includes('gif') ? 'GIF' : 'SVG') +
      ' data inside the deck; GIF and SVG are not scaled down)';
    return {
      src,
      w,
      h,
      note,
      kb: Math.round(src.length / 1024),
      alt: file.name ? file.name.replace(/\.[^.]*$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 80) || 'Picture'
        : 'Picture'
    };
  }
  async function insertPicture(file, at) {
    if (!A.S || !A.ready) return { error: 'no deck' };
    S.commitText();
    if (A.mode !== 'edit') S.setMode('edit');
    if (busyNow()) return { busy: true };
    const sl = S.curSlideEl(), t = slideTarget(sl, 'add a picture (' + (file && file.name || 'pasted') + ')');
    if (t.no) return refuse(t.no, sl, t.words);
    busyMsg('Reading the picture...');
    const pic = await loadPicture(file);
    busyMsg('');
    if (pic.error) return refuse('Not added: ' + pic.error, null, null);
    const W = sl.clientWidth || 1, H = sl.clientHeight || 1, R = sl.getBoundingClientRect(),
      sx = (R.width / (sl.offsetWidth || 1)) || 1, sy = (R.height / (sl.offsetHeight || 1)) || 1;
    const wpx = Math.max(16, Math.min(pic.w || W * 0.3, W * 0.3)), hpx = pic.w ? wpx * pic.h / pic.w : wpx;
    let cx = W / 2, cy = H / 2;
    if (at) {
      cx = (at.x - R.left) / sx - sl.clientLeft;
      cy = (at.y - R.top) / sy - sl.clientTop;
    }
    const left = Math.max(0, Math.min(W - wpx, cx - wpx / 2)),
      top = Math.max(0, Math.min(Math.max(0, H - hpx), cy - hpx / 2));
    const tx = A.S.text;
    let i = t.n.endTagStart;
    while (i > 0 && /[ \t]/.test(tx[i - 1])) i--;
    const tail = (i > 0 && tx[i - 1] === '\n') ? (A.S.file.eol === '\r\n' ? '\r\n' : '\n') +
      tx.slice(i, t.n.endTagStart) : '';
    let zTop = 19;
    try {
      for (const e of sl.querySelectorAll('*')) {
        const c = A.win.getComputedStyle(e);
        if (c.position !== 'static') { const z = parseInt(c.zIndex, 10); if (z > zTop && z < 2147483000) zTop = z; }
      }
    } catch (e) { }
    const key = 'pic:' + t.id + ':' + (++st.seq),
      m = {
        left: left / W * 100,
        top: top / H * 100,
        width: wpx / W * 100,
        src: pic.src,
        alt: pic.alt,
        tail,
        z: zTop + 1
      };
    S.act('insert picture', () => setModel(key, m), liveSync);
    sync();
    const el = A.doc.querySelector('[data-ds-pic="' + key + '"]');
    if (!el) return refuse('Not added: the slide could not be found in the page.', null, null);
    try { await el.decode(); } catch (e) { }
    S.select(el);
    S.thumbRefresh(A.cur, 'after an edit');
    say('Picture added' + pic.note + ', ' + pic.kb +
        ' KB inside the deck. Drag to move it, pull a corner to resize. Ctrl+Z removes it.');
    return { ok: true, key, el };
  }
  function busyMsg(m) { try { S.busy(m); } catch (e) { } }
  const scaleOf = el => {
    const host = el.parentElement, R = host.getBoundingClientRect();
    return {
      host,
      W: host.clientWidth || 1,
      H: host.clientHeight || 1,
      sx: (R.width / (host.offsetWidth || 1)) ||
        1,
      sy: (R.height / (host.offsetHeight || 1)) || 1
    };
  };
  function moveNew(el, Dx, Dy) {
    const k = el.getAttribute('data-ds-pic'), m0 = A.S.state.get(k), b0 = el.getBoundingClientRect();
    try {
      S.act('move', () => {
        const g = scaleOf(el);
        let m = Object.assign({}, m0, { left: m0.left + Dx / g.sx / g.W * 100, top: m0.top + Dy / g.sy / g.H * 100 });
        setModel(k, m);
        sync();
        let b = el.getBoundingClientRect(), ex = b.left - b0.left - Dx, ey = b.top - b0.top - Dy;
        if (Math.abs(ex) > 2 || Math.abs(ey) > 2) {
          const fx = Math.abs(b.left - b0.left) > 0.5 ? Dx / (b.left - b0.left) : 1,
            fy = Math.abs(b.top - b0.top) > 0.5 ? Dy / (b.top - b0.top) : 1;
          m = Object.assign({}, m0, { left: m0.left + (m.left - m0.left) * fx, top: m0.top + (m.top - m0.top) * fy });
          setModel(k, m);
          sync();
          b = el.getBoundingClientRect();
          ex = b.left - b0.left - Dx;
          ey = b.top - b0.top - Dy;
          if (Math.abs(ex) > 2 || Math.abs(ey) > 2) throw new Error('3d');
        }
      }, liveSync);
    } catch (e) {
      sync();
      return refuse('Not moved: on this slide the picture would not land where you dropped it (the slide is shown in 3D). Ask AI to place it.',
        el, 'Please move the new picture on slide ' + (A.cur + 1) + ' to where I want it.');
    }
    S.drawSel();
    say('Moved.');
    return { ok: true };
  }
  function resizeNew(el, Dw, Dh, axes) {
    const k = el.getAttribute('data-ds-pic'), m = A.S.state.get(k), b = el.getBoundingClientRect();
    if (!b.width) return { refused: true };
    const nw = Math.max(4, axes === 'y' ? b.width + Dh * b.width / Math.max(1, b.height) : b.width + Dw);
    S.act('resize', () => setModel(k, Object.assign({}, m, { width: Math.max(0.5, m.width * nw / b.width) })),
      liveSync);
    sync();
    say('Resized (the height follows the width, so the picture keeps its shape).');
    return { ok: true };
  }
  function deleteNew(el) {
    const k = el.getAttribute('data-ds-pic');
    S.act('delete', () => setModel(k, null), liveSync);
    S.select(null);
    sync();
    say('Picture deleted. Undo with Ctrl+Z.');
    return { ok: true };
  }
  let picInput = null, picFor = null;
  function pickFile(el) {
    if (!picInput) {
      picInput = document.createElement('input');
      picInput.type = 'file';
      picInput.accept = 'image/png,image/jpeg,image/gif,image/webp,image/svg+xml';
      picInput.hidden = true;
      picInput.id = 'inPic';
      document.body.appendChild(picInput);
      picInput.onchange = () => {
        const f = picInput.files[0], t = picFor;
        picInput.value = '';
        picFor = null;
        if (!f) return;
        if (t === 'insert') insertPicture(f, null); else if (t && t.isConnected) changePicture(t, f);
      };
    }
    picFor = el || 'insert';
    picInput.click();
  }
  async function clipboardPicture() {
    if (!navigator.clipboard || !navigator.clipboard.read)
      return { error: 'This browser cannot read pictures from the clipboard here. Press Ctrl+V on the slide, or choose From a file.' };
    let items;
    try { items = await navigator.clipboard.read(); } catch (e) {
      return { error: 'The browser did not allow reading the clipboard (' + (e.message || e.name) +
          '). Allow it, or choose From a file.' };
    }
    for (const it of items) {
      const t = it.types.find(x => /^image\//.test(x));
      if (t) {
        const b = await it.getType(t);
        return { file: new File([b], 'Picture.' + (t.split('/')[1] || 'png').replace('svg+xml', 'svg'), { type: t }) };
      }
    }
    return { error: 'No picture on the clipboard. Copy a picture first, or choose From a file.' };
  }
  async function changeFromClipboard(el) {
    const c = await clipboardPicture();
    if (c.error) return refuse('Not changed: ' + c.error, null, null);
    return changePicture(el, c.file);
  }
  async function changePicture(el, file) {
    if (!A.S || !el || !el.isConnected) return { error: 'gone' };
    if (!owns(el) && el.tagName !== 'IMG')
      return refuse('Not changed: this picture is not an <img> in the file (it is a background or part of a drawing). Ask AI to change it.',
        el, 'Please change this picture to a new one (I will attach it).');
    if (!owns(el)) {
      let s = null;
      try { s = P.sourceOf(A.S, el); } catch (e) { }
      if (!s || s.kind !== 'source' || s.clone || A.S.node(s.id).implied)
        return refuse('Not changed: this picture is made by the deck\'s script while the deck runs, so the file holds nothing here to change. Ask AI.' ,
          el, 'Please change this picture to a new one (I will attach it).');
    }
    busyMsg('Reading the picture...');
    const pic = await loadPicture(file);
    busyMsg('');
    if (pic.error) return refuse('Not changed: ' + pic.error, null, null);
    if (owns(el)) {
      const k = el.getAttribute('data-ds-pic'), m = A.S.state.get(k);
      S.act('change picture', () => setModel(k, Object.assign({}, m, { src: pic.src })), liveSync);
      sync();
    }
    else {
      const r = S.replaceImage(el, pic.src);
      if (r && r.refused) return r;
      const h = A.hist[A.hist.length - 1];
      if (h && h.label === 'replace image') h.label = 'change picture';
    }
    S.select(el);
    S.thumbRefresh(A.cur, 'after an edit');
    say('Picture changed' + pic.note + ', ' + pic.kb +
        ' KB inside the deck. Its place and width stay. Ctrl+Z puts the old one back.');
    return { ok: true };
  }
  const MAX_MEDIA = 10 * 1024 * 1024;
  function mediaOf(el) {
    if (!el || el.nodeType !== 1) return null;
    if (/^(AUDIO|VIDEO)$/.test(el.tagName)) return el;
    if (el.tagName === 'SOURCE' && el.parentElement && /^(AUDIO|VIDEO)$/.test(el.parentElement.tagName))
      return el.parentElement;
    return null;
  }
  const mediaWord = m => m.tagName === 'VIDEO' ? 'video' : 'audio';
  function scriptText() {
    try {
      const t = A.S.text;
      let out = '';
      const re = /<script\b[^>]*>([\s\S]*?)<\/script(?:[\s/][^>]*)?>/gi;
      let x;
      while ((x = re.exec(t))) out += x[1] + '\n';
      return out;
    } catch (e) { return ''; }
  }
  const CUE = /addCue|TextTrack|cuechange|\.cues\b|data-cue|currentTime\s*(?:[<>]=?|===?)|(?:[<>]=?|===?)\s*\w+\.currentTime/;
  function mediaWhy(m) {
    if (isScriptMade(m))
      return 'it is made by the deck\'s script while the deck runs, so the file holds nothing here to change';
    const srcs = [...m.querySelectorAll('source')];
    if (srcs.length > 1)
      return 'it has ' + srcs.length + ' sources (formats), and they must all change together';
    if (srcs.length === 1 && isScriptMade(srcs[0])) return 'its source is made by the deck\'s script';
    if (m.querySelector('track')) return 'it has caption or cue tracks timed to it';
    const js = scriptText();
    if (m.id && js.includes(m.id)) {
      let i = -1;
      while ((i = js.indexOf(m.id, i + 1)) >= 0)
        if (CUE.test(js.slice(Math.max(0, i - 400), i + 400)))
          return 'the deck\'s script times other things to it (cue points), so a new file could break that timing';
    }
    if (A.doc && A.doc.querySelector('[data-cue],[data-cues],[data-cue-at]') && CUE.test(js))
      return 'the deck runs a cue-point timeline on its media, so a new file could break that timing';
    return '';
  }
  let mediaInput = null, mediaFor = null;
  function pickMedia(el) {
    const m = mediaOf(el);
    if (!m) return;
    const why = mediaWhy(m);
    if (why)
      return refuse('Not changed: this ' + mediaWord(m) + ' ' + why + '. Ask AI.', m, 'Please change the ' +
          mediaWord(m) + ' on slide ' + (A.cur + 1) + ' to a new file (I will attach it).');
    if (!mediaInput) {
      mediaInput = document.createElement('input');
      mediaInput.type = 'file';
      mediaInput.hidden = true;
      mediaInput.id = 'inMedia';
      document.body.appendChild(mediaInput);
      mediaInput.onchange = () => {
        const f = mediaInput.files[0], t = mediaFor;
        mediaInput.value = '';
        mediaFor = null;
        if (f && t && t.isConnected) changeMedia(t, f);
      };
    }
    mediaInput.accept = m.tagName === 'VIDEO' ? 'video/*' : 'audio/*';
    mediaFor = m;
    mediaInput.click();
  }
  async function changeMedia(el, file) {
    const m = mediaOf(el);
    if (!A.S || !m || !m.isConnected) return { error: 'gone' };
    const word = mediaWord(m), why = mediaWhy(m);
    if (why)
      return refuse('Not changed: this ' + word + ' ' + why + '. Ask AI.', m, 'Please change the ' + word +
          ' on slide ' + (A.cur + 1) + ' to a new file (I will attach it).');
    const type = (file && file.type || '').toLowerCase();
    if (!(word === 'video' ? /^video\//.test(type) : /^audio\//.test(type)))
      return refuse('Not changed: ' + (file && file.name || 'that file') + ' is not ' +
          (word === 'video' ? 'a video' : 'an audio') + ' file. Choose ' +
          (word === 'video' ? 'an MP4 or WebM video.' : 'an MP3, M4A, WAV, OGG or WebM sound.'), null, null);
    if (m.canPlayType && !m.canPlayType(type))
      return refuse('Not changed: this browser cannot play ' + type +
          ' files, so the deck could not either. Choose an MP3, MP4 or WebM file.', null, null);
    const holder = m.hasAttribute('src') || !m.querySelector('source') ? m : m.querySelector('source');
    let s;
    try { s = S.targetOf(holder); } catch (e) {
      return refuse('Not changed: this ' + word + ' is not in the file as written. Ask AI.', m,
        'Please change the ' + word + ' on slide ' + (A.cur + 1) + ' to a new file (I will attach it).');
    }
    busyMsg('Reading the ' + word + '...');
    let url;
    try { url = await readUrl(file); } catch (e) {
      busyMsg('');
      return refuse('Not changed: the file could not be read (' + (e.message || e) + ').', null, null);
    }
    busyMsg('');
    if (url === holder.getAttribute('src'))
      return refuse('Not changed: ' + (file.name || 'that file') + ' is the ' + word + ' this part already plays.',
        null, null);
    const before = { src: holder.getAttribute('src'), type: holder.getAttribute('type') },
      setType = holder.tagName === 'SOURCE' && holder.hasAttribute('type');
    const live = (src, ty) => {
      holder.setAttribute('src', src);
      if (setType) holder.setAttribute('type', ty);
      try { m.load(); } catch (e) { }
    };
    S.act('change ' + word, () => {
      A.S.setAttr(s.id, 'src', url, s.scope);
      if (setType) A.S.setAttr(s.id, 'type', type, s.scope);
    }, { undo: () => live(before.src, before.type), redo: () => live(url, type) });
    live(url, type);
    S.select(m);
    st.mediaChanged = (st.mediaChanged || 0) + 1;
    const mb = url.length / 1048576, size = mb >= 1 ? (Math.round(mb * 10) / 10) + ' MB'
      : Math.round(url.length / 1024) + ' KB';
    say((word === 'video' ? 'Video' : 'Audio') + ' changed, ' + size + ' inside the deck' +
        (url.length > MAX_MEDIA
            ? ' (large: the deck file grows by that much; a shorter or smaller file keeps it light)' : '') +
            '. Ctrl+Z puts the old one back.', url.length > MAX_MEDIA ? 'warn' : '');
    return { ok: true, bytes: url.length };
  }
  async function bakeCheck() {
    const items = [];
    for (const k of picKeys()) {
      const m = A.S.state.get(k);
      items.push({
        k,
        src: m.src,
        style: styleOf(m),
        el: A.doc && A.doc.querySelector('[data-ds-pic="' + k + '"]'),
        what: 'new picture'
      });
    }
    for (const [k, v] of A.S.state) {
      const mm = /^attr:(\d+):src$/.exec(k);
      if (mm && v && v.value && /^data:image\//.test(v.value))
        items.push({ src: v.value, el: A.doc && A.doc.querySelector('[data-ds="' + mm[1] + '"]:not([data-ds-s])'),
          what: 'changed picture' });
      else if (mm && v && v.value && /^data:(audio|video)\//.test(v.value))
        items.push({
          src: v.value,
          media: true,
          el: A.doc && A.doc.querySelector('[data-ds="' + mm[1] + '"]:not([data-ds-s])'),
          what: 'changed ' + (/^data:video/.test(v.value) ? 'video' : 'audio')
        });
    }
    if (!items.length) return null;
    busyMsg('Checking that the pictures show in the saved deck...');
    let res;
    try {
      res = await hiddenCheck(P.applyPatchesToText(A.S.text, A.S.patches()), items);
    } catch (e) { res = { bad: [], error: e.message }; }
    busyMsg('');
    st.lastCheck = { checked: items.length, bad: res.bad.map(b => b.why), error: res.error || null };
    if (res.error)
      res.bad.push({ it: items[0], why: 'the check could not run (' + res.error +
          '), so LastPixel cannot tell whether it shows' });
    if (!res.bad.length) return null;
    const list = res.bad.slice(0, 6).map(b => '<li>' + S.escHtml(b.it.what + ': ' + b.why) + '</li>').join('');
    const c = await S.modal('A picture would not show in the saved deck',
      '<p>LastPixel opened the saved deck in a hidden frame. There:</p><ul>' + list +
        '</ul><p class="small">Nothing has been written yet. AI can place the picture in a way this deck keeps. "Bake anyway" saves every edit as it is.</p>',
      [['Cancel', 'cancel'], ['Bake anyway', 'anyway'], ['Ask AI', 'claude', true]]);
    if (c === 'anyway') return null;
    if (c === 'claude') {
      const b = res.bad[0];
      say('Not baked. Ask AI to place the picture.', 'warn');
      askClaude(b.it.el && b.it.el.isConnected ? b.it.el : null, 'Please add this picture to slide ' +
          (A.cur + 1) + ' so it shows in the saved deck: ' + b.why + '. (I will attach the picture.)');
      return { pictures: st.lastCheck, choice: c };
    }
    say('Bake cancelled: a picture would not show in the saved deck.', 'warn');
    return { pictures: st.lastCheck, choice: c };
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
      const done = out => { f.remove(); res(out); };
      const t0 = Date.now();
      let fired = false;
      f.onload = () => {
        if (fired) return;
        fired = true;
        try { const h = A.win.location.hash; if (h) f.contentWindow.location.hash = h; } catch (e) { }
        const look = () => {
          const D = f.contentDocument, bad = [];
          let waiting = false;
          for (const it of items) {
            if (it.media) {
              const h = [...D.querySelectorAll('audio,video,source')].find(x => x.getAttribute('src') === it.src),
                me = h && (h.tagName === 'SOURCE' ? h.parentElement : h);
              if (!me) {
                bad.push({ it, why: 'the deck\'s script removes it when the deck opens' });
                continue;
              }
              if (!it.kicked) {
                it.kicked = 1;
                try {
                  me.muted = true;
                  me.preload = 'auto';
                  if (me.readyState < 1) me.load();
                } catch (e) { }
              }
              if (me.error) {
                bad.push({ it, why: 'the browser cannot play the new file (' +
                    (me.error.message || 'error ' + me.error.code) + ')' });
                continue;
              }
              if (me.readyState < 1) { waiting = true; continue; }
              continue;
            }
            const all = [...D.querySelectorAll('img')].filter(x => x.getAttribute('src') === it.src);
            if (!all.length) {
              bad.push({ it, why: 'the deck\'s script removes it when the deck opens' });
              continue;
            }
            const e = all[all.length - 1];
            if (!e.complete) { waiting = true; continue; }
            if (!e.naturalWidth) { bad.push({ it, why: 'the browser cannot show the picture data' }); continue; }
            const cs = f.contentWindow.getComputedStyle(e), ps = e.parentElement &&
              f.contentWindow.getComputedStyle(e.parentElement);
            if (it.style) {
              if (e.getAttribute('style') !== it.style) {
                bad.push({ it, why: 'the deck\'s script changes its place or size' });
                continue;
              }
              if (cs.position !== 'absolute') {
                bad.push({ it, why: 'the deck\'s style takes away its place on the slide' });
                continue;
              }
            }
            const parentShows = ps && ps.display !== 'none' && ps.visibility !== 'hidden' &&
              e.parentElement.getClientRects().length;
            if (parentShows &&
                (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0 ||
                    !e.getClientRects().length))
              bad.push({ it, why: 'the deck\'s style hides it' });
          }
          if (waiting && Date.now() - t0 < (items.some(x => x.media) ? 9000 : 4000))
            return setTimeout(look, 200);
          if (waiting)
            for (const it of items)
              if (it.media && !bad.some(b => b.it === it)) {
                const h = [...D.querySelectorAll('audio,video,source')].find(x =>
                    x.getAttribute('src') === it.src), me = h && (h.tagName === 'SOURCE' ? h.parentElement : h);
                if (me && me.readyState < 1)
                  bad.push({ it, why: 'the new file did not load in the saved deck in time' });
              }
          done({ bad });
        };
        setTimeout(look, 1200);
      };
      setTimeout(() => {
        if (!fired) {
          fired = true;
          done({ bad: [], error: 'the saved deck did not open in time' });
        }
      }, 15000);
      f.srcdoc = P.stampedCopy(P.buildSourceMap(txt), { shim: true });
    });
  }
  let menu = null;
  function makeMenu() {
    menu = document.createElement('div');
    menu.id = 'partMenu';
    menu.className = 'menu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', 'Part');
    menu.hidden = true;
    document.getElementById('app').appendChild(menu);
    menu.addEventListener('keydown', e => {
      const items = [...menu.querySelectorAll('button:not(:disabled)')], k = items.indexOf(document.activeElement);
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeMenu(true);
      }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        const x = items[(k + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length];
        x && x.focus();
      }
      else if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        e.stopPropagation();
        (e.key === 'Home' ? items[0] : items[items.length - 1]).focus();
      }
      else if (e.key === 'Tab') { e.preventDefault(); closeMenu(true); }
    });
    document.addEventListener('pointerdown',
      e => { if (!menu.hidden && !e.target.closest('#partMenu')) closeMenu(); }, true);
    window.addEventListener('resize', () => closeMenu());
  }
  function closeMenu(back) {
    if (!menu || menu.hidden) return;
    menu.hidden = true;
    st.menuFor = null;
    if (back) focusCanvas();
  }
  function isScriptMade(el) {
    if (owns(el) || (FX() && FX().owns(el))) return false;
    try {
      const s = P.sourceOf(A.S, el);
      return s.kind !== 'source' || s.clone || A.S.node(s.id).implied;
    } catch (e) { return true; }
  }
  const med0 = el => { try { return mediaOf(el); } catch (e) { return null; } };
  function openMenu(el, at) {
    if (!el || !A.S || A.mode !== 'edit') return false;
    if (!menu) makeMenu();
    if (A.sel !== el) S.select(el);
    const pic = owns(el) || el.tagName === 'IMG', script = isScriptMade(el), isSlide = S.slidesIn(el)[1],
      newBox = FX() && FX().owns(el);
    const why = script ? 'Made by the deck\'s script: Ask AI' : '';
    const rows = [['Type in it', 'Enter', () => { S.select(el); S.startText(el); }, pic || isSlide || !!med0(el),
      pic ? 'A picture has no text to type' : isSlide ? 'This is the slide itself' : 'Use Change to swap it'],
      ['Copy', 'Ctrl+C', () => copyPart(el), false, ''],
      ['Duplicate', 'Ctrl+D', () => { S.select(el); S.doDuplicate(); }, owns(el) || newBox, owns(el) || newBox
          ? 'New parts can be copied after Bake' : ''],
      ['Bring forward', '', () => bringForward(el), script || isSlide || owns(el) || newBox, isSlide
          ? 'This is the slide itself' : owns(el) || newBox ? 'A new part is already in front' : why]];
    const med = mediaOf(el);
    if (med) {
      const mw = mediaWhy(med);
      rows.push(null, ['Change ' + mediaWord(med) + ': From a file...', '', () => pickMedia(med), !!mw, mw
          ? 'Ask AI: ' + mw : '']);
    }
    if (pic)
      rows.push(null, ['Change picture: From a file...', '', () => pickFile(el), script, why],
        ['Change picture: From the clipboard', '', () => changeFromClipboard(el), script, why]);
    rows.push(null, ['Delete', 'Del', () => { S.select(el); S.doDelete(); }, false, '']);
    if (S.gr()) { const g = S.gr().rows(el); if (g.length) rows.push(null, ...g); }
    menu.innerHTML = '';
    st.menuFor = el;
    for (const r of rows) {
      if (!r) { menu.appendChild(document.createElement('hr')); continue; }
      const b = document.createElement('button');
      b.setAttribute('role', 'menuitem');
      const s1 = document.createElement('span');
      s1.textContent = r[0];
      b.appendChild(s1);
      if (r[1]) {
        const s2 = document.createElement('small');
        s2.textContent = r[1];
        b.appendChild(s2);
      }
      if (r[3]) {
        b.disabled = true;
        b.setAttribute('data-tip', r[4]);
        b.title = r[4];
      }
      b.onclick = () => { closeMenu(); r[2](); };
      menu.appendChild(b);
    }
    if (!at) {
      const R = el.getBoundingClientRect(), s = S.frameToStage(R), g = $('stage').getBoundingClientRect();
      at = { x: g.left + s.x + Math.min(s.w, 24), y: g.top + s.y + Math.min(s.h, 24) };
    }
    menu.hidden = false;
    const w = menu.offsetWidth, h = menu.offsetHeight, lim = $('sbar').getBoundingClientRect().top - 6;
    menu.style.left = Math.max(6, Math.min(innerWidth - w - 6, at.x)) + 'px';
    menu.style.top = Math.max(6, Math.min(lim - h, at.y)) + 'px';
    const f = menu.querySelector('button:not(:disabled)');
    f && f.focus();
    return true;
  }
  function frameMenu(e) {
    if (A.editing || !A.ready) return false;
    const t = A.sel;
    if (!t) return false;
    const many = A.fx && A.fx.multi.length > 1 ? A.fx.multi.slice() : null, GR = S.gr();
    if (many && GR) {
      if (!menu) makeMenu();
      const g = GR.isGroup(many), R0 = $('host').getBoundingClientRect();
      menu.innerHTML = '';
      for (const r of [g ? ['Ungroup', 'Ctrl+Shift+G', () => GR.ungroup()] : ['Group', 'Ctrl+G', () => GR.group()],
        null, ['Align centres', '', () => GR.align('cx')], ['Align middles', '', () => GR.align('cy')], null,
        ['Delete ' + many.length + ' parts', 'Del', () => FX().deleteMulti()]]) {
          if (!r) { menu.appendChild(document.createElement('hr')); continue; }
          const b = document.createElement('button');
          b.setAttribute('role', 'menuitem');
          const a = document.createElement('span');
          a.textContent = r[0];
          b.appendChild(a);
          if (r[1]) {
            const c = document.createElement('small');
            c.textContent = r[1];
            b.appendChild(c);
          }
          b.onclick = () => { closeMenu(); r[2](); };
          menu.appendChild(b);
        }
      menu.hidden = false;
      menu.style.left = Math.max(6, Math.min(innerWidth - menu.offsetWidth - 6, R0.left + e.clientX * A.scale)) + 'px';
      menu.style.top = Math.max(6,
        Math.min($('sbar').getBoundingClientRect().top - 6 - menu.offsetHeight, R0.top + e.clientY * A.scale)) + 'px';
      menu.querySelector('button').focus();
      return true;
    }
    const R = $('host').getBoundingClientRect();
    openMenu(t, { x: R.left + e.clientX * A.scale, y: R.top + e.clientY * A.scale });
    return true;
  }
  async function copyPart(el) {
    el = el || A.sel;
    if (!el) {
      say('Select a part first, then Ctrl+C copies its text.', 'warn');
      return { refused: true };
    }
    if (owns(el) || el.tagName === 'IMG') {
      try {
        const c = document.createElement('canvas');
        c.width = el.naturalWidth;
        c.height = el.naturalHeight;
        c.getContext('2d').drawImage(el, 0, 0);
        const blob = await new Promise(r => c.toBlob(r, 'image/png'));
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        say('Copied the picture.');
        return { ok: true, kind: 'picture' };
      }
        catch (e) {
          say('The browser did not allow copying this picture (' + (e.message || e.name) + ').', 'warn');
          return { refused: true };
        }
    }
    const run = S.lo().cur(), text = run ? run.text
      : (el.innerText || el.textContent || '').replace(/\s+\n/g, '\n').trim();
    let html = '';
    if (!run)
      try {
        const s = P.sourceOf(A.S, el);
        if (s.kind === 'source' && !s.clone) { const n = A.S.node(s.id); html = A.S.text.slice(n.start, n.end); }
      } catch (e) { }
    if (!text && !html) { say('This part has no text to copy.', 'warn'); return { refused: true }; }
    let ok = false;
    const on = ev => {
      ev.preventDefault();
      ev.clipboardData.setData('text/plain', text);
      if (html) ev.clipboardData.setData('text/html', html);
      ok = true;
    };
    document.addEventListener('copy', on, true);
    try { document.execCommand('copy'); } catch (e) { }
    document.removeEventListener('copy', on, true);
    if (!ok) { try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { } }
    st.lastCopy = { text, html: html.length };
    if (ok)
      say(text ? 'Copied the text of this part (' + text.length +
          ' characters). Paste it while typing, in another app or in your AI app.' : 'Copied the markup of this part.');
    else
      say('The browser did not allow copying here.', 'warn');
    return { ok, text };
  }
  function bringForward(el) {
    el = el || A.sel;
    if (!el) return;
    let s;
    try { s = S.targetOf(el); } catch (e) { return S.refusal(e, el, 'bringing forward'); }
    const w = A.win, cs = w.getComputedStyle(el), par = el.parentElement, pcs = par && w.getComputedStyle(par);
    const flexItem = pcs && /flex|grid/.test(pcs.display), positioned = cs.position !== 'static';
    if (!positioned && !flexItem &&
        [...el.querySelectorAll('*')].some(x => /absolute|fixed/.test(w.getComputedStyle(x).position)))
      return refuse('Not changed: bringing this part forward would change where the parts inside it are placed. Ask AI.',
        el, 'Please bring this part in front of the parts it overlaps.');
    const R = el.getBoundingClientRect(), z = v => { const n = parseInt(v, 10); return isNaN(n) ? 0 : n; };
    let top = -Infinity;
    for (const o of par ? par.children : []) {
      if (o === el || SKIP.test(o.tagName)) continue;
      const q = o.getBoundingClientRect();
      if (q.right <= R.left || q.left >= R.right || q.bottom <= R.top || q.top >= R.bottom) continue;
      top = Math.max(top, z(w.getComputedStyle(o).zIndex));
    }
    const mine = z(cs.zIndex), want = Math.max(1, (top === -Infinity ? mine : top) + 1);
    if (top !== -Infinity && mine > top && cs.zIndex !== 'auto') {
      say('Already in front of the parts it overlaps.');
      return { ok: true, same: true };
    }
    const watch = [el, ...el.querySelectorAll('*'), ...(par ? par.children : [])].slice(0, 400),
      before = watch.map(x => {
        const q = x.getBoundingClientRect();
        return [q.left, q.top, q.width, q.height];
      });
    const L = { before: el.getAttribute('style') };
    let res;
    try {
      res = S.act('bring forward', () => {
        A.S.setStyle(s.id, 'z-index', String(want), s.scope);
        if (!positioned && !flexItem) A.S.setStyle(s.id, 'position', 'relative', s.scope);
      }, { undo() { }, redo() { } });
    }
      catch (e) { S.restoreStyle(el, L.before); return S.refusal(e, el, 'bringing forward'); }
    el.style.setProperty('z-index', String(want));
    if (!positioned && !flexItem) el.style.setProperty('position', 'relative');
    const after = el.getAttribute('style'), h = A.hist[A.hist.length - 1];
    if (res.n && h)
      Object.assign(h, { undo: () => S.restoreStyle(el, L.before), redo: () => S.restoreStyle(el, after) });
    const moved = watch.some((x, i) => {
      const q = x.getBoundingClientRect(), b = before[i];
      return Math.abs(q.left - b[0]) > 0.5 || Math.abs(q.top - b[1]) > 0.5 || Math.abs(q.width - b[2]) > 0.5 ||
        Math.abs(q.height - b[3]) > 0.5;
    });
    if (moved) {
      S.undo();
      return refuse('Not changed: bringing this part forward moved other parts on this slide, so it was undone. Ask AI.',
        el, 'Please bring this part in front of the parts it overlaps.');
    }
    S.drawSel();
    say('Brought forward (z-index ' + want + (positioned || flexItem ? '' : ', position relative') +
        '). Ctrl+Z undoes it.');
    return { ok: true, z: want };
  }
  function focusCanvas() {
    const s = $('stage');
    if (document.activeElement !== s) try { s.focus({ preventScroll: true }); } catch (e) { }
  }
  function parts() {
    const sl = S.curSlideEl(), root = sl && sl.isConnected ? sl : A.doc && A.doc.body;
    if (!root) return [];
    const fx = FX(), out = [], w = A.win;
    for (const el of root.querySelectorAll('*')) {
      if (SKIP.test(el.tagName) || (fx && fx.isFmt(el))) continue;
      if (S.Mover.isSvgChild(el)) continue;
      const own = [...el.childNodes].some(c => c.nodeType === 3 && c.data.trim()), media = MEDIA.test(el.tagName);
      if (!own && !media && !owns(el) && !(fx && fx.owns(el))) continue;
      if (el.closest('[data-ds-pic]') !== null && !owns(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))
        continue;
      const p = el.parentElement;
      if (out.length && p && out.includes(p) && w.getComputedStyle(el).display === 'inline') continue;
      if (out.some(o => o.contains(el) && MEDIA.test(o.tagName))) continue;
      out.push(el);
    }
    if (!out.length && root !== A.doc.body && [...root.childNodes].some(c => c.nodeType === 3 && c.data.trim()))
      out.push(root);
    const box = new Map(out.map(e => [e, e.getBoundingClientRect()]));
    out.sort((a, b) => box.get(a).top - box.get(b).top);
    const rows = [];
    for (const e of out) {
      const t = box.get(e).top, r = rows[rows.length - 1];
      if (r && t - r.top <= 8) r.items.push(e); else rows.push({ top: t, items: [e] });
    }
    return rows.flatMap(r => r.items.sort((a, b) => box.get(a).left - box.get(b).left));
  }
  function announce(el, list) {
    const word = S.partWord(el),
      txt = (el.textContent || el.getAttribute('alt') || '').replace(/\s+/g, ' ').trim(), i = list.indexOf(el);
    say('Selected: ' + word + (txt ? ' "' + (txt.length > 40 ? txt.slice(0, 40) + '...' : txt) + '"' : '') +
        (i >= 0 ? ' (' + (i + 1) + ' of ' + list.length + ' on this slide)' : '') +
        '. Enter types, arrows move, Shift+F10 opens the menu.');
  }
  function tab(back) {
    const list = parts();
    if (!list.length) { say('This slide has no parts to select with Tab.'); return false; }
    let i = list.indexOf(A.sel);
    if (i < 0 && A.sel) {
      i = list.findIndex(x => A.sel.contains(x));
      if (i >= 0 && back) i++; else if (i >= 0) i--;
    }
    const j = i < 0 ? (back ? list.length - 1 : 0) : i + (back ? -1 : 1);
    if (j < 0 || j >= list.length) { S.select(null); return false; }
    S.select(list[j]);
    try { list[j].scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { }
    announce(list[j], list);
    return true;
  }
  function inCanvas() {
    const ae = document.activeElement;
    return ae === $('stage') || ae === A.frame || (ae && ae.closest && ae.closest('#stage'));
  }
  function key(e) {
    const k = e.key, mod = e.ctrlKey || e.metaKey;
    if (!A.S || A.mode !== 'edit') return false;
    if (TB && TB.key(e)) return true;
    if (k === 'Tab' && !mod && !e.altKey && A.ready && (inCanvas() || A.sel)) {
      if (tab(e.shiftKey)) { if (document.activeElement !== A.frame) focusCanvas(); return true; }
      return false;
    }
    if (!A.sel) return false;
    if ((k === 'F10' && e.shiftKey) || k === 'ContextMenu') { openMenu(A.sel, null); return true; }
    if (k === 'ArrowDown' && e.altKey) {
      const list = parts(), c = list.find(x => x !== A.sel && A.sel.contains(x)) ||
        [...A.sel.children].find(x => !SKIP.test(x.tagName) && x.getClientRects().length);
      if (c) { S.select(c); announce(c, list); } else say('Nothing inside this part to select.');
      return true;
    }
    if (mod && !e.altKey && (k === 'c' || k === 'C')) { copyPart(A.sel); return true; }
    return false;
  }
  function onPaste(e) {
    if (!A.S || A.mode !== 'edit') return;
    const dt = e.clipboardData;
    if (!dt) return;
    const types = [...dt.types], files = [...dt.files || []], img = files.find(f => /^image\//.test(f.type)),
      txt = dt.getData('text/plain');
    if (A.editing) {
      if (!txt) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const msg = img ? 'Nothing pasted: a picture cannot go inside text. Press Esc, then Ctrl+V adds it as a picture.'
          : types.includes('text/html')
          ? 'Nothing pasted: the clipboard holds formatted text only. Copy it again as plain text (for example from Notepad).'
          : 'Nothing pasted: the clipboard holds nothing that can go into text.';
        st.lastPaste = { kind: img ? 'picture' : 'formatted' };
        say(msg, 'warn');
        return;
      }
      if (/[\r\n]/.test(txt)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const res = S.pasteLines(txt);
        if (res.breaks) {
          st.lastPaste = { kind: 'breaks', lines: res.n };
          say('Pasted ' + res.n + ' lines: the line breaks are kept as new lines.');
          return;
        }
        if (res.n < 2) { st.lastPaste = { kind: 'plain' }; return; }
        st.lastPaste = { kind: 'lines' };
        say('Pasted as one line: the line breaks became spaces, because ' + res.why +
            '. Ask AI for a real line break.');
        return;
      }
      st.lastPaste = { kind: 'plain' };
      return;
    }
    if (!A.ready) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (img) {
      st.lastPaste = { kind: 'insert' };
      insertPicture(img, null);
      return;
    }
    st.lastPaste = { kind: 'ignored' };
    say(txt ? 'To paste text, double-click a part to type in it first, then Ctrl+V. On the slide, Ctrl+V adds a copied picture.'
        : 'Nothing to paste: copy a picture or some text first.');
  }
  function onDrop(e, inFrame) {
    if (!A.S || !A.ready || A.mode !== 'edit') return false;
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!f || !/^image\//.test(f.type)) return false;
    if (inFrame) {
      e.preventDefault();
      e.stopImmediatePropagation();
      insertPicture(f, { x: e.clientX, y: e.clientY });
      return true;
    }
    const R = $('host').getBoundingClientRect();
    insertPicture(f, { x: (e.clientX - R.left) / A.scale, y: (e.clientY - R.top) / A.scale });
    return true;
  }
  const CHEV = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  let P8 = null;
  function makePanel() {
    const chat = $('chat'), head = chat.querySelector('.chead');
    head.querySelector('h2').textContent = 'Inspector';
    $('bChatClose').setAttribute('data-tip', 'Hide the panel');
    $('bChatClose').setAttribute('aria-label', 'Hide the panel');
    chat.setAttribute('aria-label', 'Inspector and Ask AI');
    const body = document.createElement('div');
    body.className = 'xin';
    for (const c of [...chat.children]) if (c !== head) body.appendChild(c);
    const mk = (id, title, ctx) => {
      const s = document.createElement('section');
      s.id = id;
      s.className = 'xsec' + (ctx ? ' xctx off' : '');
      s.innerHTML = '<h3>' + title + '</h3><div class="xbox"></div>';
      return s;
    };
    const sel = mk('xSel', 'Selection', false), txt = mk('xText', 'Text', true), pic = mk('xPic', 'Picture', true),
      col = mk('xCol', 'Colours of this part', true), arr = mk('xArr', 'Arrange', true),
      dat = mk('xData', 'Data', true);
    const cl = document.createElement('section');
    cl.id = 'xClaude';
    cl.className = 'xsec fold';
    cl.innerHTML = '<button class="xh" id="xClaudeH" aria-expanded="false" aria-controls="xClaudeW"><span>Ask AI <small id="xClaudeN"></small></span>' +
      CHEV + '</button><div class="xwrap" id="xClaudeW"></div>';
    cl.querySelector('.xwrap').appendChild(body);
    chat.append(sel, txt, dat, pic, col, arr, cl);
    { const dk = S.dk && S.dk(); if (dk) dk.panel(dat); }
    const btn = (label, tip, fn, cls) => {
      const b = document.createElement('button');
      b.innerHTML = label;
      b.setAttribute('data-tip', tip);
      b.setAttribute('aria-label', tip.replace(/ \(.*$/, ''));
      if (cls) b.className = cls;
      b.addEventListener('pointerdown', e => e.preventDefault());
      b.addEventListener('mousedown', e => e.preventDefault());
      b.onclick = fn;
      return b;
    };
    sel.querySelector('.xbox').innerHTML =
      '<div id="xSelT" class="xmeta">Nothing selected. Click a part of the slide, or press Tab on the slide.</div>';
    txt.querySelector('.xbox').append(
      Object.assign(document.createElement('div'), { id: 'xTextT', className: 'xmeta' }));
    TB.inspector(txt.querySelector('.xbox'));
    const pr = document.createElement('div');
    pr.className = 'xrow';
    pr.append(btn('From a file...', 'Change picture: from a file', () => A.sel && pickFile(A.sel)),
      btn('From the clipboard', 'Change picture: from the clipboard', () => A.sel && changeFromClipboard(A.sel)),
      btn('Add picture', 'Add a picture to this slide', () => pickFile(null)));
    const mr = document.createElement('div');
    mr.className = 'xrow';
    mr.id = 'xMediaR';
    const mb = btn('From a file...', 'Change audio or video: from a file', () => A.sel && pickMedia(A.sel));
    mb.id = 'xMediaB';
    mr.append(mb);
    pr.id = 'xPicR';
    pic.querySelector('.xbox').append(
      Object.assign(document.createElement('div'),
        { className: 'xmeta', id: 'xPicT', textContent: 'Change picture: the place and width stay.' }), pr, mr);
    col.querySelector('.xbox').append(
      Object.assign(document.createElement('div'), { id: 'xColR', className: 'xcols' }),
      Object.assign(document.createElement('div'),
        { className: 'xmeta', textContent: 'Click a colour to change it on this slide or in the whole deck.' }));
    const ar = document.createElement('div');
    ar.className = 'xrow';
    ar.append(btn('Bring forward', 'Bring forward', () => bringForward(A.sel)),
      btn('Duplicate', 'Duplicate (Ctrl+D)', () => S.doDuplicate()),
      btn('Delete', 'Delete (Del)', () => S.doDelete()),
      btn('Box around', 'Select the box around (Alt+Up)', () => S.selectParent()),
      btn('Centre across', 'Put it in the middle of the slide, left to right', () => S.gr().align('cx')),
      btn('Centre down', 'Put it in the middle of the slide, top to bottom', () => S.gr().align('cy')));
    arr.querySelector('.xbox').append(ar);
    $('xClaudeH').onclick = () => fold(!cl.classList.contains('fold'), true);
    const pb = document.createElement('button');
    pb.id = 'bPanel';
    pb.className = 'tb';
    pb.setAttribute('data-tip', 'Show or hide the Inspector');
    pb.setAttribute('aria-label', 'Inspector');
    pb.setAttribute('aria-controls', 'chat');
    pb.innerHTML = '<svg><use href="#i-panel"/></svg>';
    $('bChat').before(pb);
    pb.onclick = () => S.toggleChat();
    $('bChat').setAttribute('data-tip', 'Ask AI: open the request builder in the side panel');
    $('bChat').onclick = claudeButton;
    P8 = { chat, cl, sel, txt, pic, col, arr, dat, key: '' };
  }
  function fold(f, byHand) {
    if (!P8) return;
    P8.cl.classList.toggle('fold', f);
    $('xClaudeH').setAttribute('aria-expanded', String(!f));
    syncBtns();
    if (byHand && !f)
      setTimeout(() => { try { $('ask').focus({ preventScroll: true }); } catch (e) { } }, 0);
    if (!f) askInView();
  }
  function askInView() {
    const go = () => {
      const a = $('ask'), ch = $('chat');
      if (!a || !ch || ch.classList.contains('closed')) return;
      const r = a.getBoundingClientRect(), c = ch.getBoundingClientRect();
      if (r.bottom > c.bottom - 8 || r.top < c.top)
        a.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    setTimeout(go, 0);
    setTimeout(go, 320);
  }
  function unfoldClaude() { fold(false); }
  function claudeButton() {
    const closed = $('chat').classList.contains('closed');
    if (closed) { S.toggleChat(true); fold(false, true); } else
      fold(!P8.cl.classList.contains('fold'), true);
  }
  function syncBtns() {
    const open = !$('chat').classList.contains('closed'), cf = !P8 || P8.cl.classList.contains('fold');
    const pb = $('bPanel');
    if (pb) {
      pb.classList.toggle('on', open);
      pb.setAttribute('aria-expanded', String(open));
    }
    $('bChat').classList.toggle('on', open && !cf);
    $('bChat').setAttribute('aria-expanded', String(open && !cf));
  }
  const show = (sec, on) => sec.classList.toggle('off', !on);
  function inspect() {
    if (!P8) return;
    syncBtns();
    const el = A.sel && A.sel.isConnected && A.sel.ownerDocument === A.doc ? A.sel : null, ed = A.editing,
      fc = A.forClaude ? A.forClaude.size : 0;
    $('xClaudeN').textContent = fc ? fc + ' for AI' : '';
    const LO = S.lo(), run = LO && el ? LO.cur() : null;
    let geo = '';
    if (el)
      try {
        const sl = S.curSlideEl(), r = run ? LO.rect() : el.getBoundingClientRect(), b = sl && sl.isConnected
          ? sl.getBoundingClientRect() : { left: 0, top: 0 }, k = sl && sl.offsetWidth
          ? (b.width / sl.offsetWidth) || 1 : 1;
        geo = [r.left - b.left, r.top - b.top, r.width, r.height].map(v => Math.round(v / k)).join(',');
      } catch (e) { }
    const pic = !!el && (owns(el) || el.tagName === 'IMG'), isMed = !!el && !!mediaOf(el),
      used = [...document.querySelectorAll('#colRow .cdot.used')].map(x => x.dataset.k).join(','), fs = ed
      ? ['bBold', 'bItal', 'bUnder'].map(id => $(id) && $(id).classList.contains('on') ? 1 : 0).join('') : '';
    const key = [el ? (el.getAttribute('data-ds') || el.getAttribute('data-ds-pic') || el.tagName) +
        (el.textContent || '').slice(0, 30) : '-', run ? run.text : '', geo, !!ed, fs, pic, isMed, used, A.cur,
      A.mode, !!A.S, A.ready].join('|');
    {
      const dk = S.dk && S.dk();
      let on = false;
      try { on = !!dk && !!el && A.mode === 'edit' && dk.render(el); } catch (e) { }
      show(P8.dat, on);
    }
    if (key === P8.key) return;
    P8.key = key;
    const t = $('xSelT');
    if (!A.S)
      t.textContent = 'Open a deck to edit it.';
    else if (!el) {
      t.textContent = 'Nothing selected. Click a part of slide ' + (A.cur + 1) + ', or press Tab on the slide.';
      const hid = A.doc ? [...A.doc.querySelectorAll('audio,video')].filter(m => !m.getClientRects().length ||
          (m.tagName === 'AUDIO' && !m.hasAttribute('controls'))).slice(0, 6) : [];
      if (hid.length && A.mode === 'edit') {
        const w = document.createElement('div');
        w.className = 'xrow';
        w.id = 'xHidMedia';
        const n = document.createElement('div');
        n.className = 'xmeta';
        n.textContent = 'Sounds and videos with no player on the page:';
        t.append(n, w);
        for (const m of hid) {
          const nm = m.id || m.getAttribute('title') || m.getAttribute('aria-label') ||
            (m.tagName === 'VIDEO' ? 'video' : 'sound'), why = mediaWhy(m);
          const b = document.createElement('button');
          b.textContent = 'Change "' + nm.slice(0, 24) + '"...';
          b.setAttribute('data-tip', why ? 'Ask AI: ' + why : 'Change this ' + mediaWord(m) + ': from a file');
          b.addEventListener('click', () => pickMedia(m));
          b.dataset.media = nm;
          if (why) b.disabled = true;
          w.appendChild(b);
        }
      }
    }
    else {
      const tx = run ? run.text : S.wordsOf(el) || (el.getAttribute('alt') || '').trim(), g = geo.split(',');
      t.innerHTML = '';
      const b = document.createElement('b');
      b.textContent = S.partWord(el) + (tx ? ' "' + (tx.length > 48 ? tx.slice(0, 48) + '...' : tx) + '"' : '');
      t.append(b, document.createTextNode(' on slide ' + (A.cur + 1) +
          (g.length === 4 ? '. x ' + g[0] + ', y ' + g[1] + ', ' + g[2] + ' by ' + g[3] + ' px' : '') +
          (isScriptMade(el) ? '. Made by the deck\'s script: changes go to AI.' : '')));
    }
    const textish = !!el && !pic && !/^(SVG|CANVAS|VIDEO)$/i.test(el.tagName) && !S.slidesIn(el)[0];
    show(P8.txt, !!A.S && A.ready && A.mode === 'edit' && (textish || !!ed));
    TB.setInspectorOn(!P8.txt.classList.contains('off'));
    TB.render(true);
    $('xTextT').textContent = run ? 'Size, style and colour change "' + run.text +
      '"; the rest changes the whole line.' : ed
      ? 'Typing. Style and highlight change the words you select; the rest changes the whole part.'
      : 'These change the whole part. To style single words, double-click the text and select them.';
    $('xTextT').setAttribute('data-tip', 'F6 moves the keyboard to the text tools');
    const med = el && mediaOf(el);
    P8.pic.querySelector('h3').textContent = med ? (med.tagName === 'VIDEO' ? 'Video' : 'Audio') : 'Picture';
    $('xPicR').hidden = !!med;
    $('xMediaR').hidden = !med;
    if (med) {
      const mw = mediaWhy(med);
      $('xPicT').textContent = mw ? 'Ask AI to change it: ' + mw + '.' : 'Change ' + mediaWord(med) +
        ': a new file goes inside the deck. Its place and size stay.';
      $('xMediaB').disabled = !!mw;
    } else
      $('xPicT').textContent = 'Change picture: the place and width stay.';
    show(P8.pic, (pic || !!med) && A.mode === 'edit');
    const cr = $('xColR');
    cr.innerHTML = '';
    for (const d of document.querySelectorAll('#colRow .cdot.used')) {
      const b = document.createElement('button');
      b.className = d.className.replace(/\bused\b/, '');
      b.setAttribute('style', d.getAttribute('style') || '');
      b.setAttribute('aria-label', d.getAttribute('aria-label') || 'Colour');
      b.setAttribute('data-tip', d.getAttribute('data-tip') || d.getAttribute('aria-label') || 'Change this colour');
      b.dataset.k = d.dataset.k;
      b.innerHTML = d.innerHTML;
      b.onclick = () => {
        const real = document.querySelector('#colRow .cdot[data-k="' + CSS.escape(b.dataset.k) + '"]');
        if (real) { real.scrollIntoView({ block: 'nearest', inline: 'nearest' }); real.click(); }
      };
      cr.appendChild(b);
    }
    show(P8.col, !!el && cr.children.length > 0 && A.mode === 'edit');
    show(P8.arr, !!el && A.mode === 'edit');
  }
  function makeButton() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    const b = document.createElement('button');
    b.id = 'bPic';
    b.className = 'tb lab';
    b.setAttribute('data-tip', 'Add a picture to this slide (or paste one with Ctrl+V, or drop a file)');
    b.setAttribute('aria-label', 'Add a picture');
    b.innerHTML = '<svg viewBox="0 0 24 24"><rect x="3.5" y="5.5" width="13" height="12" rx="1.5"/>' +
      '<circle cx="8" cy="10" r="1.5"/><path d="m16.5 15-3.5-3.5-6.5 6M19.5 4v6M16.5 7h6"/></svg><span>Picture</span>';
    b.disabled = true;
    const ref = $('bAddText') || $('bText');
    ref.parentNode.insertBefore(b, ref.nextSibling);
    b.onclick = () => pickFile(null);
    const sg = $('stage');
    sg.tabIndex = 0;
    sg.setAttribute('aria-label', 'Slide canvas. Tab selects the parts of this slide.');
    sg.addEventListener('focus', () => {
      if (A.S && A.ready && A.mode === 'edit' && !A.sel && !A.editing)
        say('Slide canvas: Tab and Shift+Tab select the parts of this slide; Enter types, arrows move, Shift+F10 opens the menu.');
    });
    document.addEventListener('paste', e => {
      const t = e.target;
      if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT')) return;
      if (!$('modal').hidden) return;
      onPaste(e);
    });
  }
  function refresh() {
    const b = $('bPic');
    if (b) b.disabled = !A.S || !A.ready || A.mode !== 'edit';
    try { if (st.mediaCss) st.mediaCss.disabled = A.mode !== 'edit'; } catch (e) { }
    try { inspect(); } catch (e) { }
  }
  function mediaAt(target, x, y) {
    try {
      let best = null;
      for (const m of A.doc.querySelectorAll('audio[controls],video,iframe,embed,object')) {
        const r = m.getBoundingClientRect();
        if (r.width && r.height && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom &&
            m.getClientRects().length)
          best = m;
      }
      return best || target;
    } catch (e) { return target; }
  }
  function frameReady() {
    try {
      const s = A.doc.createElement('style');
      s.setAttribute('data-ds-ui', 'media');
      s.textContent = 'audio[controls],video,iframe,embed,object{pointer-events:none!important}';
      (A.doc.head || A.doc.documentElement).appendChild(s);
      st.mediaCss = s;
      s.disabled = A.mode !== 'edit';
    } catch (e) { }
    sync();
    try { TB.frameReady(); } catch (e) { }
    try {
      A.win.addEventListener('paste', onPaste, true);
      A.win.addEventListener('dragover', e => {
        if (e.dataTransfer && [...e.dataTransfer.types].includes(
          'Files')) { e.preventDefault(); e.stopImmediatePropagation(); }
      }, true);
      A.win.addEventListener('drop', e => {
        if (!(e.dataTransfer && [...e.dataTransfer.types].includes('Files'))) return;
        if (onDrop(e, true)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        const f = e.dataTransfer.files[0];
        if (f && /^image\//.test(f.type)) { say('To add a picture, switch to Edit and drop it on the slide.'); return; }
        S.dropDeck(e);
      }, true);
    } catch (e) { }
  }
  const TB = textbar({
    A,
    $,
    fx: S.fx,
    lo: S.lo,
    tk: () => (S.tk ? S.tk() : null),
    frameToStage: S.frameToStage,
    slidesIn: S.slidesIn,
    status: S.status,
    escHtml: S.escHtml,
    handOff: S.handOff
  });
  makeButton();
  makePanel();
  setInterval(() => { try { if (!document.hidden) inspect(); } catch (e) { } }, 400);
  return {
    mediaAt,
    mediaOf,
    mediaWhy,
    pickMedia,
    changeMedia,
    tbar: TB,
    state: st,
    unfoldClaude,
    fold,
    claudeButton,
    inspect,
    syncBtns,
    owns,
    sync,
    insertPicture,
    loadPicture,
    moveNew,
    resizeNew,
    deleteNew,
    changePicture,
    changeFromClipboard,
    pickFile,
    bakeCheck,
    openMenu,
    closeMenu,
    frameMenu,
    copyPart,
    bringForward,
    parts,
    tab,
    key,
    onPaste,
    onDrop,
    refresh,
    frameReady
  };
}
