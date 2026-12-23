// Picks and sizes the sign beside a number.
const LONGEST = 12;
const SIGN = '[+\\-\\u2212\\u2013\\u00b1~\\u2248<>\\u2264\\u2265]?';
const AMOUNT = new RegExp('^(' + SIGN + '\\p{Sc})?(' + SIGN +
    '\\d(?:[\\d.,]*\\d)?)(?:\\s?([^\\d\\s.,][^\\d\\s]{0,5}))?$', 'u');

export function loose(S) {
  const { A, $ } = S, FX = () => S.fx(), GR = () => S.gr(), st = { run: null, busy: false, live: null };
  const rangeOf = r => {
    const g = A.doc.createRange();
    g.setStart(r.node, r.so);
    g.setEnd(r.node, r.eo);
    return g;
  };
  const sizeOf = r => parseFloat(A.win.getComputedStyle(r.node.parentElement).fontSize) || 16;
  const canWrite = r => !!(FX().newRoot(r.el) || FX().slotOf(r.node));
  function runs(el) {
    const boxed = /flex|grid/.test(A.win.getComputedStyle(el).display);
    const out = [], all = el.textContent.trim(), tw = A.doc.createTreeWalker(el, 4);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      const text = n.data.trim();
      if (!text || FX().ownerOf(n) !== el) continue;
      const m = !boxed && AMOUNT.exec(text);
      let parts = m ? m.slice(1).filter(Boolean) : [], at = 0;
      if (parts.length < 2) parts = text.length <= LONGEST ? [text] : [];
      for (const p of parts) {
        const so = n.data.indexOf(p, at);
        at = so + p.length;
        if (p !== all) out.push({ el, node: n, so, eo: at, text: p });
      }
    }
    return out;
  }
  const list = el => {
    try {
      return el.namespaceURI === 'http://www.w3.org/1999/xhtml' && !S.slidesIn(el)[0] ? runs(el).filter(canWrite) : [];
    } catch (e) { return []; }
  };
  function at(e, el) {
    const g = GR(), among = g.st.pieceOf === el && (cur() || (A.sel !== el && A.sel && el.contains(A.sel)));
    if (!el || e.shiftKey || !(e.ctrlKey || e.metaKey || e.altKey || among) || g.whole(el) !== el)
      return null;
    const l = list(el).filter(r =>
        [...rangeOf(r).getClientRects()].some(q => e.clientX >= q.left && e.clientX <= q.right &&
            e.clientY >= q.top && e.clientY <= q.bottom));
    if (l.length < 2) return l[0] || null;
    const c = A.doc.caretRangeFromPoint(e.clientX, e.clientY);
    return c && l.find(r => r.node === c.startContainer && c.startOffset >= r.so && c.startOffset <= r.eo) || l[0];
  }
  function cur() {
    const r = st.run;
    if (!r || A.sel !== r.el || !r.el.isConnected || A.editing || A.mode !== 'edit' || FX().multiN() > 1)
      return null;
    if (st.live) return r;
    if (r.el.contains(r.node) && r.node.data.slice(r.so, r.eo) === r.text) return r;
    const same = runs(r.el).filter(x => x.text === r.text)[r.nth];
    return same ? Object.assign(r, same) : null;
  }
  function set(r) {
    st.run = null;
    if (!r) return;
    const same = runs(r.el).filter(x => x.text === r.text);
    st.run = Object.assign({}, r, { nth: Math.max(0, same.findIndex(x => x.node === r.node && x.so === r.so)) });
    GR().st.pieceOf = r.el;
    S.drawSel();
    S.refresh();
  }
  const clear = () => { if (st.busy) return; st.run = null; };
  const is = r => { const c = cur(); return r ? !!c && c.node === r.node && c.so === r.so : !c; };
  const rect = () => {
    const r = cur();
    return !r ? null : st.live ? st.live.getBoundingClientRect() : rangeOf(r).getBoundingClientRect();
  };
  const words = r => {
    const s = A.win.getSelection();
    s.removeAllRanges();
    s.addRange(rangeOf(r));
  };
  function use(fn) {
    const r = cur();
    if (!r) return null;
    const was = document.activeElement;
    let out, now = null;
    S.startText(r.el);
    if (!A.editing) return { refused: true };
    st.busy = true;
    try {
      words(r);
      out = fn(r);
      const s = A.editing && A.win.getSelection();
      if (s && s.rangeCount && s.toString() === r.text)
        now = A.doc.createTreeWalker(s.getRangeAt(0).commonAncestorContainer, 4);
      if (now) now = now.root.nodeType === 3 ? now.root : now.nextNode();
    } finally { S.commitText(); st.busy = false; }
    if (now && now.data === r.text)
      set({ el: r.el, node: now, so: 0, eo: r.text.length, text: r.text });
    if (was && was !== document.body && was !== A.frame && was.offsetParent)
      was.focus({ preventScroll: true });
    S.drawSel();
    S.refresh();
    return out;
  }
  const px = v => Math.round(v * 10) / 10;
  function pull(e, w0, h0) {
    const r = cur(), t = e.target, x0 = e.clientX, y0 = e.clientY, lab = $('rotlab'),
      sg = $('stage').getBoundingClientRect(), from = sizeOf(r), node = r.node, full = node.data,
      home = node.parentElement;
    const own = FX().sizedSpan(home, r.text), base = own
      ? parseFloat(A.win.getComputedStyle(own.parentElement).fontSize) : from, style0 = own &&
      own.getAttribute('style');
    let span = own, tail = null, last = e, raf = 0, to = from;
    const begin = () => {
      if (!span) {
        const mid = node.splitText(r.so);
        tail = mid.splitText(r.text.length);
        span = A.doc.createElement('span');
        span.setAttribute('data-ds-f', '');
        mid.before(span);
        span.append(mid);
      }
      st.live = span;
    };
    const end = () => {
      st.live = null;
      if (own)
        own.setAttribute('style', style0);
      else if (span) {
        span.remove();
        tail.remove();
        node.data = full;
      }
    };
    const paint = () => {
      raf = 0;
      const f = 1 + ((last.clientX - x0) * w0 + (last.clientY - y0) * h0) / (w0 * w0 + h0 * h0);
      to = Math.max(4, Math.min(2000, from * Math.max(0.02, f)));
      begin();
      span.style.fontSize = to / base + 'em';
      S.drawSel();
      lab.hidden = false;
      lab.textContent = Math.round(to) + ' px text';
      lab.style.left = Math.max(4, Math.min(last.clientX - sg.left + 16, sg.width - lab.offsetWidth - 4)) + 'px';
      lab.style.top = Math.max(4, Math.min(last.clientY - sg.top + 18, sg.height - 28)) + 'px';
    };
    const stop = () => {
      A.cancelDrag = null;
      cancelAnimationFrame(raf);
      lab.hidden = true;
      t.removeEventListener('pointermove', go);
      t.removeEventListener('pointerup', up);
      t.removeEventListener('pointercancel', quit);
      end();
    };
    const go = ev => { last = ev; if (!raf) raf = requestAnimationFrame(paint); };
    const up = ev => {
      last = ev;
      const far = Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) >= 2;
      if (far) paint();
      stop();
      if (!far || Math.abs(to - from) < 0.5) { S.drawSel(); return; }
      const res = use(() => FX().fmtSize(0, px(to)));
      if (res && res.ok) {
        const past = S.pastEdge(r.el);
        S.status('"' + r.text + '" resized from ' + px(from) + ' to ' + px(to) + ' px.' + past, past ? 'warn' : '');
      }
    };
    const quit = () => {
      stop();
      S.drawSel();
      S.status('Resize cancelled: nothing changed.');
    };
    t.addEventListener('pointermove', go);
    t.addEventListener('pointerup', up);
    t.addEventListener('pointercancel', quit);
    A.cancelDrag = quit;
  }
  function remove() {
    const r = cur(), n = A.hist.length;
    use(() => {
      const g = A.win.getSelection().getRangeAt(0);
      let e = r.node.parentElement;
      g.deleteContents();
      while (FX().isFmt(e) && !e.textContent) {
        const p = e.parentElement;
        e.remove();
        e = p;
      }
    });
    clear();
    S.drawSel();
    S.refresh();
    if (A.hist.length > n) S.status('Deleted "' + r.text + '". Undo with Ctrl+Z.');
  }
  return { list, at, cur, set, clear, is, rect, rangeOf, words, use, pull, remove, sizeOf, st };
}
