// The text toolbar.
const CSS = '#tkBar{position:absolute;left:0;top:0;z-index:6;display:flex;flex-direction:column;gap:2px;padding:4px;max-width:calc(100% - 16px);box-sizing:border-box;background:var(--ground);color:var(--ink);border-radius:14px;box-shadow:var(--sheet),0 0 0 1px var(--hair);opacity:0;transform:translateY(4px);transition:opacity var(--fast) var(--ease),transform var(--fast) var(--ease);pointer-events:none}'
  + '#tkBar.show{opacity:1;transform:none;pointer-events:auto}#tkBar[hidden]{display:none}'
  + '#tkBar button{height:30px;min-width:30px;padding:0 7px;border-radius:999px;background:transparent;color:var(--ink);font-size:var(--step--1)}' +
  '#tkBar button:hover:not([aria-disabled=true]){background:var(--hover)}'
  + '.tkc.on{background:var(--press)!important}.tkc[aria-disabled=true]{opacity:.4;cursor:default}.tkc[aria-disabled=true]:active{transform:none}'
  + '.tkRow{display:flex;align-items:center;justify-content:space-between;gap:2px}.tkRow>*{flex:none}' +
  '#tkBar .tkFam{display:block;line-height:30px;flex:0 1 auto;min-width:44px;max-width:120px}' +
  '#tkBar.tight .tkRow{flex-wrap:wrap;justify-content:flex-start}' +
  '.tkSep{flex:none;width:1px;height:20px;background:var(--hair);margin:0 3px}'
  + '.tkSel{font:inherit;font-size:var(--step--1);height:30px;border:0;border-radius:999px;background:var(--well);color:var(--ink);padding:0 8px;max-width:150px;cursor:pointer}' +
  '.tkSel:disabled{opacity:.4;cursor:default}'
  + '#tkBar #tb-lh{appearance:none;width:76px;padding:0 0 0 25px;background:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23808286%27 stroke-width=%272%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27M11 6h9M11 12h9M11 18h9M5 5v14M3 7l2-2 2 2M3 17l2 2 2-2%27/%3E%3C/svg%3E") no-repeat 7px center/14px,url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23808286%27 stroke-width=%272%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27m7 10 5 5 5-5%27/%3E%3C/svg%3E") no-repeat right 6px center/12px var(--well)}' +
  '#tkBar #tb-lh option{background:var(--ground);color:var(--ink)}'
  + '.tkNum{font:inherit;font-size:var(--step--1);width:44px;height:30px;box-sizing:border-box;border:0;border-radius:999px;background:var(--well);color:var(--ink);text-align:center;font-variant-numeric:tabular-nums}' +
  '.tkNum:disabled{opacity:.4}'
  + '.tkc svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}' +
  '.tkc .tkg{font-family:Georgia,serif;font-size:15px;line-height:1}'
  + '.tkc .tkbar{display:block;width:16px;height:3px;border-radius:2px;margin-top:1px;background:var(--tkc,var(--ink));box-shadow:0 0 0 1px var(--hair)}' +
  '.tkc .tkcol{display:flex;flex-direction:column;align-items:center;line-height:1}'
  + '#xText .tkSel{height:36px;box-shadow:inset 0 0 0 1px var(--line);background:transparent;max-width:none;flex:1 1 84px;min-width:0;padding:0 10px}' +
  '#xText .tkc .tkbar{width:18px}'
  + '#xText .tgrid{display:grid;grid-template-columns:48px minmax(0,1fr);align-items:center;gap:6px var(--s2);margin-top:var(--s2)}' +
  '#xText .tlab{font-size:var(--step--1);color:var(--ink-muted);white-space:nowrap}' +
  '#xText .tlab2{margin-left:var(--s1)}'
  + '#xText .tctl{display:flex;flex-wrap:wrap;align-items:center;gap:6px var(--s2);min-width:0}'
  + '#xText .tseg{display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:999px;background:var(--well);box-shadow:inset 0 0 0 1px var(--hair)}'
  + '#xText .tseg .tkc{width:33px;height:30px;padding:0;border-radius:999px;background:transparent;color:var(--ink)}' +
  '#xText .tseg .tkc:hover:not([aria-disabled=true]){background:var(--hover)}'
  + '#xText .tseg .tkc.on{background:var(--ground)!important;box-shadow:0 0 0 1px var(--line)}'
  + '#xText .tseg .tkNum{width:46px;height:30px;background:var(--ground);box-shadow:inset 0 0 0 1px var(--hair)}' +
  '#xText .tseg .tkNum:focus-visible{outline-offset:1px}'
  + '#xText .tkFam{width:100%;flex:1 1 100%;justify-content:flex-start;padding-right:28px;background:transparent url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23808286%27 stroke-width=%272%27 stroke-linecap=%27round%27%3E%3Cpath d=%27m7 10 5 5 5-5%27/%3E%3C/svg%3E") no-repeat right 8px center/16px}'
  + '#xText #xTextT{margin-top:var(--s2)}'
  + '.tkFam{text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:96px}'
  + '#tkPop.tkFonts{width:300px}' +
  '#tkPop .tkfs{width:100%;box-sizing:border-box;height:36px;border:0;border-radius:999px;box-shadow:inset 0 0 0 1px var(--line);background:transparent;color:var(--ink);font:inherit;padding:0 12px;margin:var(--s2) 0}'
  + '#tkPop .tkfl{max-height:min(320px,50vh);overflow:auto;margin:0 -4px;padding:0 4px}' +
  '#tkPop .tkfg{font-size:var(--step--1);color:var(--muted,var(--ink));opacity:.75;margin:8px 0 2px}'
  + '#tkPop .tkfo{display:flex;align-items:center;gap:8px;width:100%;min-height:34px;padding:0 10px;border-radius:999px;background:transparent;color:var(--ink);text-align:left;font-size:15px}' +
  '#tkPop .tkfo:hover,#tkPop .tkfo:focus{background:var(--hover)}'
  + '#tkPop .tkfo .tkfn{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
  '#tkPop .tkfo .tkft{font-family:var(--font,sans-serif);font-size:11px;opacity:.7;white-space:nowrap}' +
  '#tkPop .tkfo .tkfk{width:14px;font-family:var(--font,sans-serif)}'
  + '#tkPop .tkfnote{font-size:var(--step--1);opacity:.8;margin:6px 0 0}' +
  '#tkPop .tkfrow{display:flex;flex-wrap:wrap;gap:var(--s2);margin-top:var(--s2)}' +
  '#tkPop .tkfrow button{height:32px}'
  + '#tkPop{position:fixed;z-index:30;width:232px}' +
  '#tkPop .tksw{display:flex;flex-wrap:wrap;gap:6px;margin:var(--s2) 0}' +
  '#tkPop .tksw .cdot{width:28px;min-width:28px;height:28px}'
  + '#tkPop .tkrow{display:flex;gap:var(--s2);align-items:center}' +
  '#tkPop input[type=color]{width:44px;height:32px;padding:0;border:0;background:none;cursor:pointer}' +
  '#tkPop .tkrow button{height:32px}'
  + '@media (prefers-reduced-motion:reduce){#tkBar{transition:none;transform:none}}'
  + '@media (max-width:639.98px),(max-height:499.98px){#tkBar{display:none!important}' +
  '#xText .tkc,#xText .tkSel,#xText .tkNum{min-height:44px;height:44px;min-width:44px}' +
  '#xText .tgrid{grid-template-columns:minmax(0,1fr);gap:2px}#xText .tlab{margin-top:6px}' +
  '#xText .tlab2{margin:0 0 0 var(--s1)}#xText .tseg .tkc,#xText .tseg .tkNum{width:44px;height:44px}' +
  '#tkPop .tksw .cdot{width:44px;min-width:44px;height:44px}' +
  '#tkPop input[type=color],#tkPop .tkrow button{height:44px}' +
  '#tkPop .tkfo,#tkPop .tkfrow button,#tkPop .tkfs{min-height:44px}#tkPop.tkFonts{width:calc(100vw - 16px)}}';

const I = {
  left: '<svg viewBox="0 0 18 18"><path d="M3 4h12M3 8h8M3 12h12M3 16h7"/></svg>',
  center: '<svg viewBox="0 0 18 18"><path d="M3 4h12M5 8h8M3 12h12M5.5 16h7"/></svg>',
  right: '<svg viewBox="0 0 18 18"><path d="M3 4h12M7 8h8M3 12h12M8 16h7"/></svg>',
  justify: '<svg viewBox="0 0 18 18"><path d="M3 4h12M3 8h12M3 12h12M3 16h12"/></svg>',
  ul: ('<svg viewBox="0 0 18 18"><path d="M7 5h8M7 9h8M7 13h8"/><circle cx="3.5" cy="5" r=".9"/>' +
      '<circle cx="3.5" cy="9" r=".9"/><circle cx="3.5" cy="13" r=".9"/></svg>'),
  ol: '<svg viewBox="0 0 18 18"><path d="M7 5h8M7 9h8M7 13h8M3 3.5v3M2.5 11.5h2l-2 3h2"/></svg>',
  hil: '<svg viewBox="0 0 18 18"><path d="M4 12l6-8 4 3-6 8H4z"/><path d="M3 16h12" style="stroke:var(--tkc,currentColor);stroke-width:3"/></svg>'
};
const LH = ['1', '1.15', '1.5', '2'];
const MIN_W = 640;

export function textbar(S) {
  const { A, $ } = S;
  let tkOver = null;
  const LO = () => (S.lo && S.lo()) || null, FX = () => (S.fx && S.fx()) || null,
    TK = () => (tkOver && tkOver()) || (S.tk && S.tk()) || null;
  const st = { sets: [], pop: null, popFor: null, key: '', shown: false, last: null, raf: 0, calls: [] };
  const has = (o, f) => !!(o && typeof o[f] === 'function');
  const CTL = [
    { k: 'fam', type: 'font', tip: 'Font', lvl: 'part' },
    {
      k: 'sdn',
      html: '<span class="tkg">A-</span>',
      tip: 'Smaller text (Ctrl+[)',
      lvl: 'size',
      fn: () => FX().fmtSize(-1) || TK().sizeStep(-1)
    },
    { k: 'sz', type: 'num', tip: 'Text size in px', lvl: 'size' },
    {
      k: 'sup1',
      html: '<span class="tkg">A+</span>',
      tip: 'Larger text (Ctrl+])',
      lvl: 'size',
      fn: () => FX().fmtSize(1) || TK().sizeStep(1)
    },
    { sep: 1 },
    { k: 'b', html: '<span class="tkg" style="font-weight:700">B</span>', tip: 'Bold (Ctrl+B)', lvl: 'word', tag: 'b' },
    {
      k: 'i',
      html: '<span class="tkg" style="font-style:italic">I</span>',
      tip: 'Italic (Ctrl+I)',
      lvl: 'word',
      tag: 'i'
    },
    {
      k: 'u',
      html: '<span class="tkg" style="text-decoration:underline">U</span>',
      tip: 'Underline (Ctrl+U)',
      lvl: 'word',
      tag: 'u'
    },
    {
      k: 's',
      html: '<span class="tkg" style="text-decoration:line-through">S</span>',
      tip: 'Strikethrough (Ctrl+Shift+X)',
      lvl: 'word',
      tag: 's'
    },
    { k: 'sp', html: '<span class="tkg">x<sup>2</sup></span>', tip: 'Superscript (Ctrl+.)', lvl: 'word', tag: 'sup' },
    { k: 'sb', html: '<span class="tkg">x<sub>2</sub></span>', tip: 'Subscript (Ctrl+,)', lvl: 'word', tag: 'sub' },
    { row: 1 },
    {
      k: 'col',
      html: '<span class="tkcol"><span class="tkg">A</span><span class="tkbar"></span></span>',
      tip: 'Text colour',
      lvl: 'colour',
      pop: 'color'
    },
    { k: 'hil', html: I.hil, tip: 'Highlight', lvl: 'word', pop: 'background-color' },
    { sep: 1 },
    { k: 'al', html: I.left, tip: 'Align left (Ctrl+Shift+L)', lvl: 'part', align: 'left' },
    { k: 'ac', html: I.center, tip: 'Centre (Ctrl+Shift+E)', lvl: 'part', align: 'center' },
    { k: 'ar', html: I.right, tip: 'Align right (Ctrl+Shift+R)', lvl: 'part', align: 'right' },
    { k: 'aj', html: I.justify, tip: 'Justify (Ctrl+Shift+J)', lvl: 'part', align: 'justify' },
    { sep: 1 },
    { k: 'lh', type: 'select', tip: 'Line spacing', lvl: 'part' },
    { k: 'ul', html: I.ul, tip: 'Bulleted list (Ctrl+Shift+8)', lvl: 'part', list: 'disc' },
    { k: 'ol', html: I.ol, tip: 'Numbered list (Ctrl+Shift+7)', lvl: 'part', list: 'decimal' }
  ];
  const noSteal = b => {
    b.addEventListener('pointerdown', e => e.preventDefault());
    b.addEventListener('mousedown', e => e.preventDefault());
  };
  function build(prefix, groups) {
    const els = {}, mkOne = c => {
      let e;
      if (c.type === 'select') {
        e = document.createElement('select');
        e.className = 'tkSel tkf';
        if (c.k === 'lh') {
          e.innerHTML = '<option value="">' + (prefix === 'tb-' ? 'Auto' : 'Spacing') + '</option>' +
            LH.map(v => '<option value="' + v + '">' + v + '</option>').join('');
        }
      }
      else if (c.type === 'font') {
        e = document.createElement('button');
        e.type = 'button';
        e.className = 'tkSel tkFam tkf';
        e.setAttribute('aria-haspopup', 'listbox');
        e.setAttribute('aria-expanded', 'false');
        e.textContent = 'Font';
        noSteal(e);
        e.addEventListener('click', () => press(c, e));
      }
      else if (c.type === 'num') {
        e = document.createElement('input');
        e.type = 'text';
        e.inputMode = 'numeric';
        e.className = 'tkNum tkf';
        e.autocomplete = 'off';
      }
      else {
        e = document.createElement('button');
        e.type = 'button';
        e.className = 'tkc tkf';
        e.innerHTML = c.html;
        noSteal(e);
        e.addEventListener('click', () => press(c, e));
        if (c.tag || c.align || c.list) e.setAttribute('aria-pressed', 'false');
        if (c.pop) {
          e.setAttribute('aria-haspopup', 'dialog');
          e.setAttribute('aria-expanded', 'false');
        }
      }
      e.id = prefix + c.k;
      e.setAttribute('aria-label', c.tip.replace(/ \(.*$/, ''));
      e.dataset.tip = c.tip;
      e._c = c;
      if (c.k === 'lh')
        e.addEventListener('change', () => { if (e.value) call(c, () => TK().lineHeight(+e.value)); });
      if (c.k === 'sz') {
        const go = () => {
          if (e._applied === e.value) return;
          e._applied = e.value;
          const v = parseFloat(e.value);
          if (v > 0 && v < 2000) call(c, () => FX().fmtSize(0, v) || TK().size(v)); else render(true);
        };
        e.addEventListener('change', go);
        e.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); go(); } });
      }
      els[c.k] = e;
      return e;
    };
    const root = document.createElement('div');
    if (!groups) {
      let row = null;
      const line = () => {
        row = document.createElement('div');
        row.className = 'tkRow';
        root.appendChild(row);
      };
      line();
      for (const c of CTL) {
        if (c.row)
          line();
        else if (c.sep) {
          const s = document.createElement('span');
          s.className = 'tkSep';
          s.setAttribute('aria-hidden', 'true');
          row.appendChild(s);
        } else
          row.appendChild(mkOne(c));
      }
    }
    else
      for (const g of groups) {
        const r = document.createElement('div');
        r.className = 'xrow';
        for (const k of g) r.appendChild(mkOne(CTL.find(c => c.k === k)));
        root.appendChild(r);
      }
    const set = { prefix, root, els };
    st.sets.push(set);
    return set;
  }
  function words() {
    const ed = A.editing;
    if (!ed || !A.win) return false;
    try {
      const s = A.win.getSelection();
      if (!s.rangeCount || s.isCollapsed) return false;
      const r = s.getRangeAt(0);
      return ed.el.contains(r.commonAncestorContainer);
    } catch (e) { return false; }
  }
  function partOf() {
    const el = A.editing ? A.editing.el : (A.sel && A.sel.isConnected && A.sel.ownerDocument === A.doc ? A.sel : null);
    if (!el || el.nodeType !== 1) return null;
    if (/^(IMG|SVG|VIDEO|CANVAS|PICTURE|IFRAME|OBJECT|EMBED)$/i.test(el.tagName)) return null;
    if (el.hasAttribute('data-ds-pic')) return null;
    try { if (S.slidesIn(el)[0]) return null; } catch (e) { }
    return (el.textContent || '').trim() ? el : null;
  }
  function state() {
    const run = LO() && LO().cur();
    const fx = FX(), tk = TK(), ed = !!A.editing || !!run, w = !!run || words(), el = partOf();
    let fs = {};
    if (ed && has(fx, 'fmtState'))
      try { fs = fx.fmtState(run ? run.node.parentElement : null) || {}; } catch (e) { fs = {}; }
    let ts = null;
    if (el && has(tk, 'state'))
      try { ts = tk.state(); } catch (e) { ts = { can: false, why: 'Not available here: ' + (e.message || e) }; }
    const wordWhy = !ed ? 'Double-click the text (or press Enter) to type, then select words' : !w
      ? 'Select some words first' : '';
    const partWhy = !el ? 'Select a text part first' : !tk ? 'Not available in this build' : !ts
      ? 'Not available here' : ts.can ? '' : (ts.why || 'Not for this part');
    let size = ts && ts.size;
    if (run)
      size = LO().sizeOf(run);
    else if (w)
      try {
        const n = A.win.getSelection().getRangeAt(0).commonAncestorContainer;
        size = parseFloat(A.win.getComputedStyle(n.nodeType === 1 ? n : n.parentNode).fontSize);
      } catch (e) { }
    return { fx, tk, run, ed, w, el, fs, ts: ts || {}, size, wordWhy, partWhy };
  }
  function whyFor(c, s) {
    if (c.lvl === 'size')
      return s.w ? (has(s.fx, 'fmtSize') ? '' : 'Not available in this build') : s.partWhy;
    if (c.lvl === 'part') return s.partWhy;
    if (c.lvl === 'word') {
      if (s.wordWhy) return s.wordWhy;
      if (c.tag && !has(s.fx, 'fmt')) return 'Not available in this build';
      if (c.pop && !has(s.fx, 'fmtSpan')) return 'Not available in this build';
      return '';
    }
    if (s.w) return has(s.fx, 'fmtSpan') ? '' : 'Not available in this build';
    return s.partWhy;
  }
  function onOf(c, s) {
    if (c.tag) return !!s.fs[c.tag];
    if (c.align) return !s.partWhy && s.ts.align === c.align;
    if (c.list) return !s.partWhy && s.ts.list === c.list;
    return false;
  }
  function render(force) {
    const s = state();
    st.last = s;
    const colNow = s.w ? (s.fs.color || '') : (s.ts.color || ''), bgNow = s.fs.bg || '';
    const now = performance.now();
    if (force || !st.fontsAt || now - st.fontsAt > 2000 || st.fontsTk !== s.tk) {
      st.fontsAt = now;
      st.fontsTk = s.tk;
      st.fonts = [];
      if (has(s.tk, 'fonts')) try { st.fonts = s.tk.fonts() || []; } catch (e) { st.fonts = []; }
    }
    const fonts = st.fonts;
    const key = JSON.stringify(
      [s.ed, s.w, s.run ? s.run.text : '', s.fs, s.ts, s.size, s.wordWhy, s.partWhy, fonts.length, !!s.fx, !!s.tk]);
    if (!force && key === st.key) return s;
    st.key = key;
    for (const set of st.sets) {
      for (const c of CTL) {
        if (c.sep || c.row) continue;
        const e = set.els[c.k];
        if (!e) continue;
        const why = whyFor(c, s);
        if (e.tagName === 'BUTTON') {
          e.setAttribute('aria-disabled', why ? 'true' : 'false');
          if (e.hasAttribute('aria-pressed')) {
            const on = !why && onOf(c, s);
            e.classList.toggle('on', on);
            e.setAttribute('aria-pressed', String(on));
          }
        }
        else { e.disabled = !!why; }
        e.dataset.tip = why ? c.tip.replace(/ \(.*$/, '') + ': ' + why.charAt(0).toLowerCase() + why.slice(1) : c.tip;
        e.title = '';
      }
      const fam = set.els.fam;
      if (fam) {
        const cur = s.ts.family || '';
        fam.textContent = cur || 'Font';
        fam.style.fontFamily = cur ? '"' + cur.replace(/"/g, '') + '", var(--font, sans-serif)' : '';
      }
      const sz = set.els.sz;
      if (sz && document.activeElement !== sz) {
        sz.value = s.size ? String(Math.round(s.size * 10) / 10) : '';
        sz._applied = sz.value;
      }
      const lh = set.els.lh;
      if (lh && document.activeElement !== lh) {
        const v = s.ts.lh != null ? String(+(+s.ts.lh).toFixed(2)) : '';
        lh.value = LH.includes(v) ? v : '';
      }
      if (set.els.col) set.els.col.style.setProperty('--tkc', colNow || 'var(--ink)');
      if (set.els.hil) set.els.hil.style.setProperty('--tkc', bgNow || 'currentColor');
    }
    return s;
  }
  function call(c, fn) {
    const s = state(), why = whyFor(c, s);
    if (why) {
      S.status(c.tip.replace(/ \(.*$/, '') + ': ' + why + '.');
      render(true);
      return { refused: true, reason: why };
    }
    let r;
    try { st.calls.push(c.k); r = s.run && c.lvl !== 'part' ? LO().use(fn) : fn(); } catch (e) {
      S.status('Not changed: ' + (e.message || e), 'warn');
      r = { error: String(e && e.message || e) };
    }
    Promise.resolve(r).finally(() => {
      render(true);
      place(true);
      setTimeout(() => { render(true); place(true); }, 120);
    });
    return r;
  }
  function press(c, btn) {
    if (btn.getAttribute('aria-disabled') === 'true') {
      const s = state();
      S.status(c.tip.replace(/ \(.*$/, '') + ': ' + whyFor(c, s) + '.');
      return;
    }
    if (c.type === 'font') return openFonts(c, btn);
    if (c.pop) return openPop(c, btn);
    if (c.tag) return call(c, () => FX().fmt(c.tag));
    if (c.align) return call(c, () => TK().align(c.align));
    if (c.list) return call(c, () => TK().list(c.list));
    if (c.fn) return call(c, c.fn);
  }
  function swatches() {
    const out = [], seen = new Set(), add = (css, name) => {
      const k = css.replace(/\s+/g, '').toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      out.push([css, name]);
    };
    for (const d of document.querySelectorAll('#colRow .cdot.solid')) {
      const k = d.dataset.rgb;
      if (k && /^\d+,\d+,\d+$/.test(k)) add('rgb(' + k + ')', 'Deck colour ' + hex(k));
    }
    for (const [c, n] of [['#000000', 'Black'], ['#404040', 'Dark grey'], ['#808080', 'Grey'],
      ['#c0c0c0', 'Light grey'], ['#ffffff', 'White']])
      add(c, n);
    return out;
  }
  const hex = k => '#' + k.split(',').map(v => (+v).toString(16).padStart(2, '0')).join('');
  function toHex(css) {
    try {
      const c = document.createElement('canvas').getContext('2d');
      c.fillStyle = '#000';
      c.fillStyle = css;
      const v = c.fillStyle;
      return /^#[0-9a-f]{6}$/i.test(v) ? v : '#000000';
    } catch (e) { return '#000000'; }
  }
  function openPop(c, btn, shell) {
    if (!shell && st.pop && !st.pop.hidden && st.popFor === btn) return closePop(true);
    if (!st.pop) {
      st.pop = document.createElement('div');
      st.pop.id = 'tkPop';
      st.pop.className = 'cpop';
      st.pop.setAttribute('role', 'dialog');
      st.pop.hidden = true;
      document.body.appendChild(st.pop);
      st.pop.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          closePop(true);
        } else
          e.stopPropagation();
      });
      document.addEventListener('pointerdown', e => {
        if (st.pop && !st.pop.hidden && !st.pop.contains(e.target) && e.target !== st.popFor &&
            !(st.popFor && st.popFor.contains(e.target)))
          closePop(false);
      }, true);
    }
    const s = st.last || state(), wordsNow = c.pop === 'background-color' || s.w, title = c.pop === 'color'
      ? (wordsNow ? 'Colour of the selected words' : 'Text colour of this part') : 'Highlight the selected words';
    const p = st.pop;
    p.classList.remove('tkFonts');
    p.innerHTML = '';
    p.setAttribute('aria-label', title);
    st.popFor = btn;
    st.popKind = c;
    if (shell) {
      p.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      return;
    }
    const h = document.createElement('div');
    h.className = 'chead2 small';
    h.textContent = title;
    p.appendChild(h);
    const sw = document.createElement('div');
    sw.className = 'tksw';
    sw.setAttribute('role', 'list');
    const apply = v => {
      const cc = c;
      closePop(false);
      if (cc.pop === 'background-color') return call(cc, () => FX().fmtSpan('background-color', v));
      if (wordsNow) return call(cc, () => FX().fmtSpan('color', v));
      return call(cc, () => TK().color(v));
    };
    for (const [css, name] of swatches()) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cdot solid';
      b.style.setProperty('--c', css);
      b.setAttribute('aria-label', name);
      b.dataset.tip = name;
      noSteal(b);
      b.addEventListener('click', () => apply(toHex(css)));
      sw.appendChild(b);
    }
    p.appendChild(sw);
    const row = document.createElement('div');
    row.className = 'tkrow';
    const pick = document.createElement('input');
    pick.type = 'color';
    pick.id = 'tkPick';
    pick.setAttribute('aria-label', 'Any colour');
    pick.value = toHex(c.pop === 'color' ? ((s.w ? s.fs.color : s.ts.color) || '#000000') : (s.fs.bg || '#ffff00'));
    pick.addEventListener('change', () => apply(pick.value));
    const def = document.createElement('button');
    def.type = 'button';
    def.id = 'tkDefault';
    def.textContent = c.pop === 'color' ? 'Default' : 'None';
    def.dataset.tip = c.pop === 'color' ? 'Take the colour off (back to the deck\'s own)' : 'Take the highlight off';
    noSteal(def);
    def.addEventListener('click', () => apply(''));
    const x = document.createElement('button');
    x.type = 'button';
    x.id = 'tkPopClose';
    x.textContent = 'Close';
    noSteal(x);
    x.addEventListener('click', () => closePop(true));
    row.append(pick, def, x);
    p.appendChild(row);
    p.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    const br = btn.getBoundingClientRect(), pr = p.getBoundingClientRect(), W = innerWidth, H = innerHeight;
    let left = Math.min(Math.max(8, br.left), W - pr.width - 8), top = br.bottom + 6;
    if (top + pr.height > H - 8) top = Math.max(8, br.top - pr.height - 6);
    p.style.left = Math.round(left) + 'px';
    p.style.top = Math.round(top) + 'px';
    if (!A.editing) { const f = sw.querySelector('button'); if (f) f.focus(); }
  }
  const KIND = { embedded: ['in the file',
    'Embedded in the deck: it travels with the file and shows on every computer'],
    linked: ['linked', 'Loaded from a link in the deck: it shows only where that link can be reached'],
    system: ['system', 'A system font: it shows only on computers that have it; elsewhere a similar font is used'] };
  function openFonts(c, btn) {
    if (st.pop && !st.pop.hidden && st.popFor === btn) return closePop(true);
    openPop({ pop: 'font' }, btn, true);
    const p = st.pop, tk = TK(), s = st.last || state(), cur = (s.ts.family || '').toLowerCase();
    p.classList.add('tkFonts');
    p.innerHTML = '';
    p.setAttribute('aria-label', 'Font');
    const h = document.createElement('div');
    h.className = 'chead2 small';
    h.textContent = 'Font of this part';
    p.appendChild(h);
    const q = document.createElement('input');
    q.type = 'search';
    q.className = 'tkfs';
    q.id = 'tkFontQ';
    q.placeholder = 'Search fonts';
    q.setAttribute('aria-label', 'Search fonts');
    q.autocomplete = 'off';
    p.appendChild(q);
    const list = document.createElement('div');
    list.className = 'tkfl';
    list.id = 'tkFontList';
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', 'Fonts');
    p.appendChild(list);
    let g = { deck: [], standard: [] };
    try {
      g = has(tk, 'fontGroups') ? tk.fontGroups() : { deck: [], standard: has(tk, 'fonts') ? tk.fonts() : [] };
    } catch (e) { }
    const groups = [['In this deck', g.deck.map(x => ({ name: x.name, kind: x.kind }))],
      ['Standard', g.standard.map(
        n => ({ name: n, kind: /^(sans-serif|serif|monospace|system-ui)$/.test(n) ? 'generic' : 'system' }))]];
    if (st.localFonts && st.localFonts.length)
      groups.push(['On this computer',
        st.localFonts.filter(n =>
            !groups.some(([, l]) => l.some(x => x.name.toLowerCase() === n.toLowerCase()))).map(
              n => ({ name: n, kind: 'system' }))]);
    const pick = name => { closePop(false); return call(c, () => TK().family(name)); };
    const draw = () => {
      const f = q.value.trim().toLowerCase();
      list.innerHTML = '';
      for (const [title, items] of groups) {
        const shown = items.filter(x => !f || x.name.toLowerCase().includes(f));
        if (!shown.length) continue;
        const gh = document.createElement('div');
        gh.className = 'tkfg';
        gh.textContent = title;
        gh.setAttribute('role', 'presentation');
        list.appendChild(gh);
        for (const x of shown) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'tkfo';
          b.setAttribute('role', 'option');
          const on = x.name.toLowerCase() === cur;
          b.setAttribute('aria-selected', String(on));
          b.dataset.font = x.name;
          const k = document.createElement('span');
          k.className = 'tkfk';
          k.textContent = on ? '\u2713' : '';
          k.setAttribute('aria-hidden', 'true');
          const n = document.createElement('span');
          n.className = 'tkfn';
          n.textContent = x.name;
          n.style.fontFamily = /^(sans-serif|serif|monospace|system-ui)$/.test(x.name) ? x.name : '"' +
            x.name.replace(/"/g, '') + '", ' +
            (tk && tk.fallbackOf ? tk.fallbackOf(x.name) || 'sans-serif' : 'sans-serif');
          b.append(k, n);
          if (KIND[x.kind] && title === 'In this deck') {
            const t = document.createElement('span');
            t.className = 'tkft';
            t.textContent = KIND[x.kind][0];
            b.appendChild(t);
          }
          b.dataset.tip = x.kind === 'generic' ? 'The reader\'s own default ' + x.name + ' font'
            : (KIND[x.kind] || KIND.system)[1];
          b.addEventListener('click', () => pick(x.name));
          list.appendChild(b);
        }
      }
      if (!list.children.length) {
        const e = document.createElement('div');
        e.className = 'tkfnote';
        e.textContent = 'No font matches. Ask AI to add one to the deck.';
        list.appendChild(e);
      }
    };
    draw();
    q.addEventListener('input', draw);
    const opts = () => [...list.querySelectorAll('.tkfo')];
    p.addEventListener('keydown', e => {
      if (!p.classList.contains('tkFonts')) return;
      const o = opts(), i = o.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); (o[i + 1] || o[0] || q).focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (i <= 0) q.focus(); else o[i - 1].focus(); }
      else if (e.key === 'Enter' &&
          document.activeElement === q) { e.preventDefault(); if (o.length) pick(o[0].dataset.font); }
    });
    const row = document.createElement('div');
    row.className = 'tkfrow';
    if (typeof window.queryLocalFonts === 'function' && !st.localDenied && !(st.localFonts && st.localFonts.length)) {
      const lb = document.createElement('button');
      lb.type = 'button';
      lb.id = 'tkLocalFonts';
      lb.textContent = 'Fonts on this computer';
      lb.dataset.tip = 'Ask the browser for the fonts installed here (it may ask for permission). Nothing is sent anywhere.';
      lb.addEventListener('click', async () => {
        try {
          const all = await window.queryLocalFonts();
          st.localFonts = [...new Set(all.map(x => x.family))].sort((a, b) => a.localeCompare(b));
          closePop(false);
          openFonts(c, btn);
        }
          catch (e) {
            st.localDenied = String(e && e.name || e);
            lb.remove();
            const n = document.createElement('div');
            n.className = 'tkfnote';
            n.id = 'tkLocalNote';
            n.textContent = 'This computer\'s font list is not available here (' +
              (e && e.name === 'NotAllowedError' ? 'permission not given' : 'blocked by the browser') +
              '). The fonts above still work.';
            p.appendChild(n);
            q.focus();
          }
      });
      row.appendChild(lb);
    }
    const ask = document.createElement('button');
    ask.type = 'button';
    ask.id = 'tkFontAsk';
    ask.textContent = 'Ask AI to embed a font';
    ask.dataset.tip = 'A font embedded in the deck travels with the file; AI can add one';
    ask.addEventListener('click', () => {
      closePop(false);
      const el = partOf();
      try { S.handOff(el, 'embedding a font for'); } catch (e) { }
    });
    row.appendChild(ask);
    p.appendChild(row);
    const x = document.createElement('button');
    x.type = 'button';
    x.textContent = 'Close';
    x.addEventListener('click', () => closePop(true));
    row.appendChild(x);
    const br = btn.getBoundingClientRect(), pr = p.getBoundingClientRect(), W = innerWidth, H = innerHeight;
    let left = Math.min(Math.max(8, br.left), W - pr.width - 8), top = br.bottom + 6;
    if (top + pr.height > H - 8) top = Math.max(8, br.top - pr.height - 6);
    p.style.left = Math.round(left) + 'px';
    p.style.top = Math.round(top) + 'px';
    const sel = list.querySelector('[aria-selected=true]');
    if (sel) sel.scrollIntoView({ block: 'nearest' });
    q.focus();
  }
  function closePop(back) {
    if (!st.pop || st.pop.hidden) return;
    st.pop.hidden = true;
    const b = st.popFor;
    st.popFor = null;
    if (b) {
      b.setAttribute('aria-expanded', 'false');
      if (back && !A.editing) try { b.focus(); } catch (e) { }
    }
  }
  let bar = null;
  function makeBar() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    const set = build('tb-', null);
    bar = set.root;
    bar.id = 'tkBar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Text tools');
    bar.hidden = true;
    $('stage').appendChild(bar);
    bar.addEventListener('keydown', barKey);
    bar.addEventListener('focusin', () => bar.classList.add('kb'));
  }
  const ctls = () => [...bar.querySelectorAll('.tkf')];
  function barKey(e) {
    const t = e.target, items = ctls(), i = items.indexOf(t);
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      back();
      return;
    }
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && i >= 0) {
      if (t.tagName === 'INPUT') {
        const v = t.value.length, a = t.selectionStart, b = t.selectionEnd;
        if (a !== b || (e.key === 'ArrowLeft' && a > 0) ||
            (e.key === 'ArrowRight' && a < v)) { e.stopPropagation(); return; }
      }
      e.preventDefault();
      e.stopPropagation();
      const n = items[(i + (e.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length];
      n.focus();
      return;
    }
    if (e.key === 'Home' && t.tagName !== 'INPUT') { e.preventDefault(); items[0].focus(); }
    if (e.key === 'End' && t.tagName !== 'INPUT') { e.preventDefault(); items[items.length - 1].focus(); }
    e.stopPropagation();
  }
  function back() {
    closePop(false);
    if (A.editing && A.editing.el && A.editing.el.isConnected) {
      try { A.frame.focus(); A.editing.el.focus({ preventScroll: true }); } catch (e) { }
    }
    else {
      const sg = $('stage');
      try { sg.focus({ preventScroll: true }); } catch (e) { }
    }
  }
  function focusBar() {
    if (!st.shown) return false;
    const f = ctls()[0];
    if (f) { f.focus(); return true; }
    return false;
  }
  function showable() {
    if (A.fx && A.fx.multi.length > 1) return null;
    if (!bar || !A.S || !A.ready || A.mode !== 'edit') return null;
    if (innerWidth < MIN_W || innerHeight < 500) return null;
    if (A.drag && A.drag.moved) return null;
    if (A.baking || A.covered || A.drawLoop) return null;
    const pm = $('partMenu');
    if (pm && !pm.hidden) return null;
    if (!$('modal').hidden) return null;
    return partOf();
  }
  function forbidden(sr) {
    const out = [];
    for (const id of ['findBar', 'colours']) {
      const e = $(id);
      if (e && !e.hidden && e.offsetParent) {
        const r = e.getBoundingClientRect();
        out.push({ x: r.left - sr.left, y: r.top - sr.top, w: r.width, h: r.height });
      }
    }
    return out;
  }
  function shape(e) {
    if (!/^(IMG|VIDEO|CANVAS)$/.test(e.tagName) && !(e.ownerSVGElement && e.tagName !== 'g'))
      return false;
    const r = e.getBoundingClientRect();
    return r.width * r.height < A.win.innerWidth * A.win.innerHeight * 0.4;
  }
  function covers(x, y, w, h, el) {
    try {
      const o = S.frameToStage({ left: 0, top: 0, width: 1000, height: 1000 }), k = o.w / 1000, d = A.doc;
      let n = 0;
      for (let i = 0; i < 7; i++)
        for (let j = 0; j < 3; j++) {
          const fx = (x + w * (i + .5) / 7 - o.x) / k, fy = (y + h * (j + .5) / 3 - o.y) / k;
          const e = d.elementFromPoint(fx, fy);
          if (e && e !== d.body && e !== d.documentElement && !el.contains(e) && !e.contains(el))
            n += [...e.childNodes].some(c => c.nodeType === 3 && c.data.trim()) ? 2 : shape(e) ? 1 : 0;
        }
      return n;
    } catch (e) { return 0; }
  }
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  function place(force) {
    const el = showable();
    if (!el) { if (st.shown || !bar.hidden) hideBar(); return; }
    let r;
    try { r = el.getBoundingClientRect(); } catch (e) { r = null; }
    if (!r || (!r.width && !r.height)) { hideBar(); return; }
    const sg = $('stage'), SW = sg.clientWidth, SH = sg.clientHeight, sr0 = sg.getBoundingClientRect();
    let box = S.frameToStage(r);
    const sb = $('selbox');
    if (sb && sb.offsetParent && getComputedStyle(sb).display !== 'none') {
      let x0 = box.x, y0 = box.y, x1 = box.x + box.w, y1 = box.y + box.h;
      for (const e of [sb, ...sb.querySelectorAll('*')]) {
        const q = e.getBoundingClientRect();
        if (!q.width && !q.height) continue;
        if (getComputedStyle(e).display === 'none' || getComputedStyle(e).visibility === 'hidden') continue;
        x0 = Math.min(x0, q.left - sr0.left);
        y0 = Math.min(y0, q.top - sr0.top);
        x1 = Math.max(x1, q.right - sr0.left);
        y1 = Math.max(y1, q.bottom - sr0.top);
      }
      box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }
    const key = [Math.round(box.x), Math.round(box.y), Math.round(box.w), Math.round(box.h), SW, SH,
      !!A.editing].join();
    if (!force && st.shown && key === st.pkey) return;
    st.pkey = key;
    if (bar.hidden) { bar.hidden = false; bar.classList.remove('show'); }
    bar.style.maxWidth = (SW - 16) + 'px';
    bar.classList.toggle('tight', SW < 384);
    const bw = bar.offsetWidth, bh = bar.offsetHeight, gap = 10, sr = sg.getBoundingClientRect(), bad = forbidden(sr);
    const cx = v => Math.min(Math.max(8, v), Math.max(8, SW - bw - 8)), ok = c => c.y >= 8 && c.y + bh <= SH - 8 &&
      !bad.some(b => hit({ x: c.x, y: c.y, w: bw, h: bh }, b));
    const xs = [cx(box.x + box.w / 2 - bw / 2), cx(box.x), cx(box.x + box.w - bw)], cands = [];
    for (const y of [box.y - bh - gap, box.y + box.h + gap]) for (const x of xs) cands.push({ x, y });
    let fr = null;
    try {
      fr = S.frameToStage({ left: 0, top: 0, width: A.win.innerWidth, height: A.win.innerHeight });
    } catch (e) { }
    if (fr) {
      if (fr.y - bh - gap >= 8) cands.push({ x: xs[0], y: fr.y - bh - gap });
      if (fr.y + fr.h + gap + bh <= SH - 8) cands.push({ x: xs[0], y: fr.y + fr.h + gap });
    }
    const fits = cands.filter(ok);
    let best = null, bn = 1e9;
    for (const c of fits) {
      const n = covers(c.x, c.y, bw, bh, el);
      if (n < bn) { bn = n; best = c; }
      if (!n) break;
    }
    let x = best ? best.x : xs[0], y = best ? best.y : null;
    if (y == null) {
      const up = box.y, down = SH - (box.y + box.h);
      y = up >= down ? 8 : SH - bh - 8;
      for (const b of bad)
        if (hit({ x, y, w: bw, h: bh }, b))
          y = b.y > SH / 2 ? Math.max(8, b.y - bh - 4) : Math.min(SH - bh - 8, b.y + b.h + 4);
    }
    bar.style.transform = '';
    bar.style.left = Math.round(x) + 'px';
    bar.style.top = Math.round(y) + 'px';
    st.pos = { x, y, w: bw, h: bh, box };
    if (!st.shown) { st.shown = true; requestAnimationFrame(() => bar.classList.add('show')); }
  }
  function hideBar() {
    st.shown = false;
    st.pkey = '';
    if (!bar) return;
    bar.classList.remove('show');
    if (bar.contains(document.activeElement)) back();
    bar.hidden = true;
    if (st.pop && !st.pop.hidden && bar.contains(st.popFor)) closePop(false);
  }
  function loop(t) {
    st.raf = 0;
    try {
      place(false);
      if ((st.shown || (P && P.txtOn)) && !(t - (st.rt || 0) < 200)) { st.rt = t; render(false); }
    } catch (e) { }
    st.raf = requestAnimationFrame(loop);
  }
  let P = null;
  function inspector(box) {
    const LAY = [['Font', [['fam']]], ['Size', [['sdn', 'sz', 'sup1'], ['lh']]],
      ['Style', [['b', 'i', 'u', 's', 'sp', 'sb']]], ['Colour', [['col', 'hil'], 'List', ['ul', 'ol']]],
      ['Align', [['al', 'ac', 'ar', 'aj']]]];
    const set = build('ti-', [LAY.flatMap(r => r[1].flatMap(g => typeof g === 'string' ? [] : g))]),
      row = set.root.firstChild;
    set.root.className = 'tgrid';
    set.root.setAttribute('role', 'group');
    set.root.setAttribute('aria-label', 'Text tools');
    for (const [label, groups] of LAY) {
      const l = document.createElement('span');
      l.className = 'tlab';
      l.textContent = label;
      const c = document.createElement('div');
      c.className = 'tctl';
      for (const g of groups) {
        if (typeof g === 'string') {
          const m = document.createElement('span');
          m.className = 'tlab tlab2';
          m.textContent = g;
          c.appendChild(m);
          continue;
        }
        if (g.length === 1) { c.appendChild(set.els[g[0]]); continue; }
        const sg = document.createElement('div');
        sg.className = 'tseg';
        sg.setAttribute('role', 'group');
        sg.setAttribute('aria-label', label === 'Colour' && g[0] === 'ul' ? 'List' : label);
        for (const k of g) sg.appendChild(set.els[k]);
        c.appendChild(sg);
      }
      set.root.append(l, c);
    }
    row.remove();
    box.prepend(set.root);
    P = { set, txtOn: false };
    return set;
  }
  function setInspectorOn(on) { if (P) P.txtOn = !!on; }
  const isBarKey = e => e.type === 'keydown' && !e.ctrlKey && !e.metaKey &&
    ((e.key === 'F6' && !e.altKey && !e.shiftKey) || (e.key === 'F10' && e.altKey && !e.shiftKey));
  function key(e) {
    if (!isBarKey(e)) return false;
    if (focusBar()) return true;
    if (P && P.txtOn && !$('chat').classList.contains('closed')) {
      const f = P.set.root.querySelector('.tkf:not(:disabled)');
      if (f) { f.focus(); return true; }
    }
    return false;
  }
  function frameReady() {
    try {
      const w = A.win, g = w && w.__dsKeyGuard;
      if (g && !g.__tk) {
        const n = e => {
          if (isBarKey(e) && A.editing && focusBar()) {
            e.stopImmediatePropagation();
            e.preventDefault();
            return;
          }
          return g(e);
        };
        n.__tk = 1;
        w.__dsKeyGuard = n;
      }
    } catch (e) { }
    try {
      A.doc.addEventListener('selectionchange', () => { if (A.editing) render(false); });
    } catch (e) { }
  }
  makeBar();
  st.raf = requestAnimationFrame(loop);
  return {
    _setTk: f => { tkOver = f || null; st.key = ''; },
    state: st,
    render,
    place,
    inspector,
    setInspectorOn,
    key,
    frameReady,
    focusBar,
    closePop,
    words,
    partOf,
    CTL
  };
}
