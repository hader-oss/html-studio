// Full-screen presenting.
const CSS = '#pz{position:fixed;inset:0;z-index:1000;background:#000;display:flex}#pz iframe{flex:1;width:100%;height:100%;border:0;background:#fff}'
  + '#pzCover{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#000;color:#c9cbcf;font:500 15px/1.4 var(--font,sans-serif);transition:opacity 200ms linear}' +
  '#pzCover.off{opacity:0;pointer-events:none}'
  + '#pzHint{position:absolute;left:50%;top:64px;transform:translateX(-50%);max-width:min(640px,calc(100% - 32px));padding:8px 16px;border-radius:999px;background:rgba(17,18,20,.86);color:#fff;font:500 13px/1.4 var(--font,sans-serif);text-align:center;opacity:0;pointer-events:none;transition:opacity 250ms linear}' +
  '#pzHint.on{opacity:1}'
  + '#pzExit{position:absolute;left:50%;top:10px;transform:translateX(-50%);height:44px;min-width:44px;padding:0 16px;border-radius:999px;background:rgba(17,18,20,.86);color:#fff;font:500 13px/1 var(--font,sans-serif);opacity:0;pointer-events:none;transition:opacity 200ms linear}' +
  '#pzExit.on,#pzExit:focus-visible{opacity:1;pointer-events:auto}#pzExit:hover{background:#111214}'
  + '#xPresent .xrow button{flex:1 1 120px}' +
  '#xPresent .xrow button.xic{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:0 14px 0 12px}' +
  '#xPresent .xic svg{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round}'
  + '@media (prefers-reduced-motion:reduce){#pzCover,#pzHint,#pzExit{transition:none}}';

export function present(S) {
  const { A, P, $ } = S;
  const st = {
    on: false,
    wrap: null,
    frame: null,
    from: null,
    at: null,
    fs: false,
    note: '',
    opened: 0,
    last: null,
    paused: []
  };
  {
    const s = document.createElement('style');
    s.textContent = CSS;
    document.head.appendChild(s);
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const why = () => !A.S ? 'Open a deck first' : (!A.ready || A.detecting) ? 'The deck is still opening' : '';
  function textNow() {
    return A.hist.length || A.restored ? P.applyPatchesToText(A.S.text, A.S.patches()) : A.S.text;
  }
  function hint(msg, ms) {
    const h = $('pzHint');
    if (!h) return;
    h.textContent = msg;
    h.classList.add('on');
    clearTimeout(st.hintT);
    st.hintT = setTimeout(() => h.classList.remove('on'), ms || 3200);
  }
  function poke(e) {
    const x = $('pzExit');
    if (!x || !e) return;
    const y = e.clientY, cx = innerWidth / 2, on = x.classList.contains('on');
    const near = on && y < 72 && Math.abs(e.clientX - cx) < 140;
    if ((y <= 6 && Math.abs(e.clientX - cx) <= 160) || near) {
      x.classList.add('on');
      clearTimeout(st.pokeT);
      st.pokeT = setTimeout(() => x.classList.remove('on'), 2200);
    }
    else if (on) {
      clearTimeout(st.pokeT);
      st.pokeT = setTimeout(() => x.classList.remove('on'), 300);
    }
  }
  function touchTop(e) {
    if (e.pointerType !== 'touch' || e.clientY >= 32 || Math.abs(e.clientX - innerWidth / 2) > 160)
      return;
    const x = $('pzExit');
    if (x && !x.classList.contains('on')) st.touchAt = performance.now();
    poke({ clientX: e.clientX, clientY: 0 });
  }
  function parentKey(e) {
    if (!st.on) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close('esc');
      return;
    }
    e.stopPropagation();
    if (e.key === 'F5' || ((e.ctrlKey || e.metaKey) && /^[szyod]$/i.test(e.key))) e.preventDefault();
    if (e.target && e.target.id === 'pzExit' && !e.ctrlKey && !e.metaKey && !e.altKey &&
        (e.key === 'Enter' || e.key === ' ' || e.key === 'Tab'))
      return;
    try { st.frame.focus(); } catch (x) { }
  }
  function fsChange() {
    if (!st.on) return;
    if (document.fullscreenElement === st.wrap) st.fs = true; else if (st.fs) close('fullscreen');
  }
  document.addEventListener('keydown', parentKey, true);
  document.addEventListener('fullscreenchange', fsChange);
  async function start(fromStart) {
    if (st.on) return { already: true };
    const w0 = why();
    if (w0) { S.status(w0 + ', then Present.', 'warn'); return { refused: w0 }; }
    if (!$('modal').hidden) return { refused: 'a dialog is open' };
    const wrap = document.createElement('div');
    wrap.id = 'pz';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-label', 'Presentation. Escape returns to LastPixel.');
    wrap.innerHTML = '<div id="pzCover"></div><div id="pzHint" role="status"></div><button type="button" id="pzExit" aria-label="End the presentation">Exit (Esc)</button>';
    document.body.appendChild(wrap);
    st.on = true;
    st.wrap = wrap;
    st.frame = null;
    st.fs = false;
    st.note = '';
    st.at = null;
    st.opened++;
    const my = st.opened;
    let fsErr = null;
    try {
      const p = wrap.requestFullscreen ? wrap.requestFullscreen() : Promise.reject(new Error('no full screen here'));
      p.then(() => { if (st.wrap === wrap) st.fs = true; }, e => { fsErr = e; });
    } catch (e) { fsErr = e; }
    wrap.querySelector('#pzExit').addEventListener('click',
      () => { if (performance.now() - (st.touchAt || 0) < 600) return; close('button'); });
    wrap.addEventListener('pointermove', poke);
    wrap.addEventListener('pointerdown', touchTop, true);
    const cover = wrap.querySelector('#pzCover');
    try {
      S.commitText();
      if (A.redrawing) {
        cover.textContent = 'Getting the slides ready...';
        try { await A.redrawing; } catch (e) { }
      }
      if (!st.on || my !== st.opened) return { closed: true };
      const i = fromStart ? 0 : Math.max(0, A.cur || 0), n = A.det ? A.det.count || 0 : 0;
      st.from = fromStart ? 'start' : i;
      let txt;
      try { txt = textNow(); } catch (e) {
        close('refused', true);
        S.status('Cannot present: two of your edits change the same part of the file in ways that cannot both be shown. Undo the last edit, then Present.',
          'warn', [['Undo', () => S.undo()]]);
        return { refused: 'edits conflict', error: String(e && e.message || e) };
      }
      st.bytes = txt.length;
      st.paused = [];
      try {
        for (const m of A.doc.querySelectorAll('audio,video'))
          if (!m.paused) { m.pause(); st.paused.push(m); }
      } catch (e) { }
      if (i > 0)
        cover.textContent = 'Starting at slide ' + (i + 1) + '...';
      else
        cover.classList.add('off');
      const mk = () => new Promise(res => {
        const f = document.createElement('iframe');
        f.setAttribute('sandbox', P.DECK_SANDBOX);
        f.setAttribute('allow', 'fullscreen; autoplay');
        f.title = 'Presentation';
        f.onload = () => res(f);
        f.srcdoc = P.stampedCopy({ text: txt, nodes: P.buildSourceMap(txt).nodes },
          { shim: true }).replace(/ data-ds="\d+"/g, '');
        if (st.frame) st.frame.remove();
        st.frame = f;
        wrap.insertBefore(f, cover);
      });
      const hook = f => {
        try {
          const w = f.contentWindow;
          w.addEventListener('keydown', e => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopImmediatePropagation();
              close('esc');
            }
          }, true);
          w.addEventListener('pointermove', poke, true);
          w.addEventListener('pointerdown', touchTop, true);
          clickPlay(w);
          f.focus();
        } catch (e) { }
      };
      let f = await mk();
      if (!st.on || my !== st.opened) return { closed: true };
      hook(f);
      const t0 = performance.now();
      let at = 0, known = false;
      const arm = async (w, quick) => {
        const sc = w.document.createElement('script');
        sc.textContent = S.finderSrc;
        w.document.documentElement.appendChild(sc);
        sc.remove();
        const a = A.det && n >= 1 && A.det.mode !== 'headings' ? S.adapterForCopy(A.det) : null;
        if (!a) return null;
        if (a.goto && a.goto.force) return 'force';
        const ad = Object.assign({}, a);
        delete ad.count;
        delete ad.currentFn;
        ad.settle = Object.assign({}, a.settle || {}, quick ? { quietMs: 150, maxMs: 1500 } : {});
        const d = await w.DSFind.useAdapter(ad);
        return d && (d.count === n || a.count === n) ? 'ok' : 'count';
      };
      let how = null;
      try {
        how = await arm(f.contentWindow, true);
        if (how === 'count') how = await arm(f.contentWindow, false);
      } catch (e) { how = null; st.armErr = String(e && e.message || e); }
      if (!st.on || my !== st.opened) return { closed: true };
      if (i > 0) {
        if (how === 'ok') {
          const w = f.contentWindow, on = () => { try { return w.DSFind.current(); } catch (e) { return -1; } };
          for (let k = 0; k < 2 && on() !== i; k++) {
            try { await w.DSFind.goTo(i, { noSettle: true }); } catch (e) { st.goErr = String(e && e.message || e); }
            for (let t = 0; t < 20 && on() !== i; t++) await sleep(150);
          }
          at = on();
          known = at >= 0;
          if (at !== i)
            st.note = 'This deck did not go to slide ' + (i + 1) +
            ' when asked, so the presentation is on slide ' + (at >= 0 ? at + 1 : 1) +
            '. Use the deck\'s own keys to move.';
        } else {
          st.note = 'This deck gives LastPixel no way to jump to a slide, so the presentation starts at the deck\'s first slide. Use the deck\'s own keys to reach slide ' +
            (i + 1) + '.';
          at = 0;
          if (how === 'count') {
            f = await mk();
            if (!st.on || my !== st.opened) return { closed: true };
            hook(f);
            how = null;
          }
        }
      } else { known = how === 'ok'; at = 0; }
      if (!st.on || my !== st.opened) return { closed: true };
      st.at = at;
      st.known = how === 'ok';
      st.ms = Math.round(performance.now() - t0);
      cover.classList.add('off');
      try { f.focus(); } catch (e) { }
      await sleep(60);
      const fsNote = st.fs || document.fullscreenElement === wrap ? ''
        : 'Full screen is not allowed here, so the presentation fills the window. ';
      try {
        const dw = f.contentDocument.documentElement.scrollWidth;
        if (dw > innerWidth + 8)
          st.note = (st.note ? st.note + ' ' : '') + 'This deck\'s slides are ' + dw +
          ' px wide, wider than this window; parts may be cut off.';
      } catch (e) { }
      const touch = !!(window.matchMedia && matchMedia('(pointer:coarse)').matches);
      hint((st.note ? st.note + ' ' : '') + fsNote +
          (touch ? 'Tap the top centre of the screen for Exit.'
              : 'Esc returns to LastPixel (or the Exit button at the top centre).'), st.note || fsNote ? 7000 : 2600);
      st.last = {
        from: st.from,
        at,
        known,
        how,
        note: st.note,
        fs: !!st.fs,
        fsErr: fsErr ? String(fsErr.message || fsErr) : null,
        ms: st.ms,
        bytes: st.bytes,
        edits: A.hist.length
      };
      return Object.assign({ ok: true }, st.last);
    } catch (e) {
      close('error', true);
      S.status('Could not present: ' + String(e && e.message || e), 'warn');
      return { refused: 'error', error: String(e && e.message || e) };
    }
  }
  function clickPlay(w) {
    let dbl = 0;
    const seen = () => { dbl = performance.now(); };
    w.addEventListener('dblclick', seen, true);
    w.addEventListener('click', e => { if (e.detail >= 2) seen(); }, true);
    w.addEventListener('click', e => {
      const v = e.target;
      if (e.defaultPrevented || e.button || e.detail >= 2 || !v || v.tagName !== 'VIDEO' || !v.controls)
        return;
      const r = v.getBoundingClientRect();
      if (e.clientY > r.bottom - Math.min(56, r.height * 0.3)) return;
      const was = v.paused, t0 = performance.now();
      st.clickPlay = (st.clickPlay || 0) + 1;
      setTimeout(() => {
        if (dbl > t0 || v.paused !== was || !v.isConnected) return;
        try {
          if (was) { const p = v.play(); if (p && p.catch) p.catch(() => {}); } else v.pause();
          st.clickPlayed = (st.clickPlayed || 0) + 1;
        } catch (er) { }
      }, 400);
    }, false);
  }
  function close(how, quiet) {
    if (!st.on) return;
    st.on = false;
    clearTimeout(st.hintT);
    clearTimeout(st.pokeT);
    let end = -1;
    try {
      if (st.known && st.frame && st.frame.contentWindow.DSFind)
        end = st.frame.contentWindow.DSFind.current();
    } catch (e) { end = -1; }
    const wrap = st.wrap;
    st.wrap = null;
    if (st.frame) { try { st.frame.srcdoc = ''; } catch (e) { } }
    st.frame = null;
    try {
      if (document.fullscreenElement === wrap) document.exitFullscreen().catch(() => {});
    } catch (e) { }
    if (wrap) wrap.remove();
    for (const m of st.paused) {
      try {
        if (m.isConnected) { const p = m.play(); if (p && p.catch) p.catch(() => {}); }
      } catch (e) { }
    }
    st.paused = [];
    st.closed = { how, end };
    S.refresh();
    if (quiet) return;
    const n = A.det ? A.det.count || 0 : 0, go = end >= 0 && end < n && end !== A.cur && A.ready && !A.editing;
    S.status('Back in LastPixel' + (go ? ' on slide ' + (end + 1) + ', where the presentation ended' : '') +
        '. Nothing was written to the file' +
        (A.hist.length ? '; your ' + S.plural(A.hist.length, 'edit') + (A.hist.length === 1 ? ' is' : ' are') +
            ' still waiting for Bake.' : '.'));
    if (go) S.goSlide(end);
    try { (A.frame || $('bPresent')).focus(); } catch (e) { }
  }
  function panel(before) {
    const s = document.createElement('section');
    s.id = 'xPresent';
    s.className = 'xsec';
    s.innerHTML = '<h3>Present</h3><div class="xbox"><div class="xrow">' +
      '<button type="button" id="xPresHere" class="xic" data-tip="Present from this slide (Shift+F5)">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg><span>From this slide</span>' +
      '</button><button type="button" id="xPresStart" class="xic" data-tip="Present from the first slide (F5)">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 5.5v13"/><path d="M9.5 5.5v13l10-6.5z"/></svg><span>' +
      'From the start</span></button></div><div class="xmeta">' +
      'Full screen, with your edits as they are now. Nothing is written to the file. Esc comes back.</div></div>';
    before.parentNode.insertBefore(s, before);
    $('xPresHere').addEventListener('click', () => start(false));
    $('xPresStart').addEventListener('click', () => start(true));
  }
  function refresh() {
    const w = why(), n = A.det && A.det.count ? A.cur + 1 : 0;
    for (const id of ['bPresent', 'xPresHere', 'xPresStart']) { const b = $(id); if (b) b.disabled = !!w; }
    const h = $('xPresHere');
    if (h) {
      const l = h.querySelector('span') || h;
      const noJump = !!(A.det && !A.det.page && A.det.nav && A.det.nav.method === 'none' && !A.navPending);
      l.textContent = noJump ? 'From the first slide' : n ? 'From slide ' + n : 'From this slide';
      h.dataset.tip = noJump ? 'This deck gives LastPixel no way to jump to a slide, so Present starts at its first slide (Shift+F5)'
        : 'Present from this slide (Shift+F5)';
    }
  }
  function key(e) {
    if (e.key !== 'F5' || e.ctrlKey || e.metaKey || e.altKey || !A.S) return false;
    start(!e.shiftKey);
    return true;
  }
  $('bPresent').addEventListener('click', () => start(false));
  return {
    start,
    close: () => close('api'),
    state: st,
    panel,
    refresh,
    key,
    textNow,
    why,
    grab: () => { try { st.frame.focus(); } catch (x) { } }
  };
}
