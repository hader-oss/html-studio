// Move, resize and rotate.
import { sourceOf } from './patcher.js';
export const Mover = (() => {
  const REPL = /^(img|svg|video|canvas|iframe|object|embed|input|select|textarea|button)$/i;
  const num = v => { const m = /^(-?[\d.]+)px$/.exec(String(v).trim()); return m ? +m[1] : null; };
  const r2 = x => Math.round(x * 100) / 100;
  const fmt = x => { const v = r2(x); return (Object.is(v, -0) ? 0 : v) + 'px'; };
  function scaleOf(el) {
    let s = 1, sx = 1, sy = 1;
    const win = el.ownerDocument.defaultView;
    for (let p = el.parentElement; p; p = p.parentElement) {
      if (p instanceof win.SVGElement && p.tagName === 'foreignObject' && p.getScreenCTM) {
        const m = p.getScreenCTM();
        if (m) { sx *= Math.hypot(m.a, m.b); sy *= Math.hypot(m.c, m.d); }
        break;
      }
      const cs = win.getComputedStyle(p);
      if (cs.transform && cs.transform !== 'none') {
        const m = new win.DOMMatrix(cs.transform);
        sx *= Math.hypot(m.a, m.b);
        sy *= Math.hypot(m.c, m.d);
      }
      if (cs.scale && cs.scale !== 'none') {
        const v = cs.scale.split(/\s+/).map(parseFloat);
        sx *= v[0];
        sy *= (v[1] ?? v[0]);
      }
      const z = parseFloat(cs.zoom);
      if (z && z !== 1) { sx *= z; sy *= z; }
    }
    return { sx, sy };
  }
  function has3D(el) {
    const win = el.ownerDocument.defaultView;
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const cs = win.getComputedStyle(e);
      if (cs.transform && cs.transform !== 'none' && !new win.DOMMatrix(cs.transform).is2D) return true;
      if ((cs.perspective && cs.perspective !== 'none') || cs.transformStyle === 'preserve-3d')
        return true;
      if (cs.rotate && cs.rotate !== 'none' && /^[xyz]\b|\s/.test(cs.rotate.trim()) && !/^z\b/.test(cs.rotate.trim()))
        return true;
    }
    return false;
  }
  const isSvgChild = el => {
    const win = el && el.ownerDocument && el.ownerDocument.defaultView;
    return !!win && el instanceof win.SVGElement && !!el.ownerSVGElement;
  };
  function svgSpace(el) {
    const p = el.parentNode;
    const m = p && p.getScreenCTM && p.getScreenCTM();
    if (!m || !m.a && !m.b) return null;
    const inv = m.inverse();
    return { sx: Math.hypot(m.a, m.b), sy: Math.hypot(m.c, m.d),
      toLocal: (dx, dy) => [inv.a * dx + inv.c * dy, inv.b * dx + inv.d * dy] };
  }
  function deltaToLocal(el, Dx, Dy) {
    if (isSvgChild(el)) { const sp = svgSpace(el); if (sp) return sp.toLocal(Dx, Dy); }
    const { sx, sy } = scaleOf(el);
    return [Dx / sx, Dy / sy];
  }
  function noTransition(el) {
    const v = el.style.getPropertyValue('transition'), p = el.style.getPropertyPriority('transition');
    el.style.setProperty('transition', 'none', 'important');
    return () => {
      if (v) el.style.setProperty('transition', v, p); else el.style.removeProperty('transition');
      if (el.getAttribute('style') === '') el.removeAttribute('style');
    };
  }
  function refuse(code, msg) {
    const e = new Error(msg);
    e.code = code;
    throw e;
  }
  function noConverge(el, styleBefore, what, got, want) {
    if (styleBefore == null) el.removeAttribute('style'); else el.setAttribute('style', styleBefore);
    refuse('NO_CONVERGE', 'Not ' + what + ': this part did not end up where you dragged it (it moved ' + got +
        ' instead of ' + want + '), so nothing was recorded. Ask AI for this one.');
  }
  function curDecl(S, T, prop) { return S.curStyle(T.id, prop, T.scope); }
  function idOf(S, el) {
    const src = sourceOf(S, el);
    if (src.kind !== 'source') {
      const e = new Error('NO_SOURCE_NODE: this part is made by the deck\'s script while the deck runs, so the file holds nothing here to change' );
      e.code = 'NO_SOURCE_NODE';
      e.src = src;
      throw e;
    }
    if (src.clone) {
      const e = new Error('CLONE: several live elements share this source node (template or clone)');
      e.code = 'CLONE';
      throw e;
    }
    if (S.node(src.id).implied) {
      const e = new Error('IMPLIED: the browser added this element while repairing the markup');
      e.code = 'NO_SOURCE_NODE';
      throw e;
    }
    return { id: src.id, scope: src.scope || '' };
  }
  function put(S, id, el, decls, imp) {
    for (const [p, v] of decls) {
      el.style.setProperty(p, v, imp ? 'important' : '');
      S.setStyle(id.id, p, v + (imp ? ' !important' : ''), id.scope);
    }
  }
  const rect = el => {
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  };
  function wins(el, prop, val) {
    const cs = el.ownerDocument.defaultView.getComputedStyle(el).getPropertyValue(prop).trim();
    return cs === val || (num(cs) != null && num(val) != null && Math.abs(num(cs) - num(val)) < 0.02);
  }
  function parseTranslate(v) {
    if (!v || v === 'none') return [0, 0];
    const p = v.trim().split(/\s+/);
    const x = num(p[0]), y = p[1] == null ? 0 : num(p[1]);
    return x == null || y == null || p.length > 2 ? null : [x, y];
  }
  function translateBase(S, id, el) {
    const d = curDecl(S, id, 'translate');
    const imp = d != null && /!important\s*$/i.test(d);
    const base = d != null ? d.replace(/\s*!important\s*$/i, '')
      : el.ownerDocument.defaultView.getComputedStyle(el).translate;
    return { base, xy: parseTranslate(base), imp };
  }
  function translateValue(b, lx, ly) {
    if (b.xy) return fmt(b.xy[0] + lx) + ' ' + fmt(b.xy[1] + ly);
    const p = b.base.trim().split(/\s+/);
    return 'calc(' + p[0] + ' + ' + fmt(lx) + ') calc(' + (p[1] || '0px') + ' + ' + fmt(ly) + ')';
  }
  function move(S, el, Dx, Dy, tech = 'translate') {
    const id = idOf(S, el), win = el.ownerDocument.defaultView, cs = win.getComputedStyle(el),
      styleBefore = el.getAttribute('style');
    const svg = isSvgChild(el), sp = svg ? svgSpace(el) : null;
    if (svg && !sp)
      refuse('SVG_SPACE', 'This part of the drawing has no measurable position (it is hidden or has no size). Ask AI.');
    const { sx, sy } = svg ? sp : scaleOf(el);
    const [ux, uy] = deltaToLocal(el, Dx, Dy);
    let lx = svg ? r2(ux) : Math.round(ux), ly = svg ? r2(uy) : Math.round(uy);
    const before = rect(el), out =
      { tech, scale: [r2(sx), r2(sy)], logical: [lx, ly], decls: [], important: false, svg };
    const restoreT = noTransition(el);
    try {
      let decls;
      if (tech === 'translate') {
        const b = translateBase(S, id, el);
        decls = [['translate', translateValue(b, lx, ly)]];
      } else if (tech === 'transform') {
        const d = curDecl(S, id, 'transform');
        const base = d != null ? d : cs.transform;
        decls = [['transform', 'translate(' + fmt(lx) + ', ' + fmt(ly) + ')' +
            (base && base !== 'none' ? ' ' + base : '')]];
      } else if (tech === 'lefttop') {
        if (cs.position === 'static')
          decls = [['position', 'relative'], ['left', fmt(lx)], ['top', fmt(ly)]];
        else
          decls = [['left', fmt((num(cs.left) || 0) + lx)], ['top', fmt((num(cs.top) || 0) + ly)]];
      } else if (tech === 'margin') {
        decls = [['margin-left', fmt((num(cs.marginLeft) || 0) + lx)],
          ['margin-top', fmt((num(cs.marginTop) || 0) + ly)]];
      } else
        throw new Error('unknown tech ' + tech);
      if (tech === 'translate' && !svg && cs.display === 'inline' && !REPL.test(el.tagName)) {
        out.fallback = 'inline box: position:relative + left/top';
        if (cs.position === 'static')
          decls = [['position', 'relative'], ['left', fmt(lx)], ['top', fmt(ly)]];
        else
          decls = [['left', fmt((num(cs.left) || 0) + lx)], ['top', fmt((num(cs.top) || 0) + ly)]];
      }
      put(S, id, el, decls, false);
      let wantX = svg ? Dx : lx * sx, wantY = svg ? Dy : ly * sy;
      const ok = () => {
        const a = rect(el);
        return Math.abs((a.x - before.x) - wantX) <= Math.max(1, sx) &&
          Math.abs((a.y - before.y) - wantY) <= Math.max(1, sy);
      };
      const isTr = tech === 'translate' && decls.length === 1 && decls[0][0] === 'translate';
      if (isTr && !ok() && !wins(el, 'translate', decls[0][1])) { put(S, id, el, decls, true); out.important = true; }
      const tb = isTr ? translateBase(S, id, el) : null;
      if (isTr && !ok() && tb) {
        const base = (() => {
          const p = parseTranslate(String(decls[0][1]));
          return p ? [p[0] - lx, p[1] - ly] : null;
        })();
        if (base) {
          const pr = out.important ? 'important' : '',
            setLive = (x, y) => el.style.setProperty('translate', fmt(base[0] + x) + ' ' + fmt(base[1] + y), pr);
          const at = (x, y) => {
            setLive(x, y);
            const a = rect(el);
            return [a.x - before.x, a.y - before.y];
          };
          const u = at(100, 0), v = at(0, 100);
          const det = u[0] * v[1] - v[0] * u[1];
          if (Math.abs(det) > 1) {
            const a1 = 100 * (Dx * v[1] - v[0] * Dy) / det, a2 = 100 * (u[0] * Dy - Dx * u[1]) / det;
            lx = r2(a1);
            ly = r2(a2);
            decls = [['translate', fmt(base[0] + lx) + ' ' + fmt(base[1] + ly)]];
            put(S, id, el, decls, out.important);
            wantX = Dx;
            wantY = Dy;
            out.calibrated = true;
            out.logical = [lx, ly];
          } else
            setLive(lx, ly);
          for (let it = 0; out.calibrated && it < 4 && !ok(); it++) {
            const c = at(lx, ly), rx = Dx - c[0], ry = Dy - c[1], h = 20;
            const p = at(lx + h, ly), q = at(lx, ly + h),
              j = [(p[0] - c[0]) / h, (p[1] - c[1]) / h, (q[0] - c[0]) / h, (q[1] - c[1]) / h],
              dt = j[0] * j[3] - j[2] * j[1];
            if (Math.abs(dt) < 1e-6) { setLive(lx, ly); break; }
            lx = r2(lx + (rx * j[3] - j[2] * ry) / dt);
            ly = r2(ly + (j[0] * ry - rx * j[1]) / dt);
            setLive(lx, ly);
            out.refined = it + 1;
          }
          if (out.refined) {
            decls = [['translate', fmt(base[0] + lx) + ' ' + fmt(base[1] + ly)]];
            put(S, id, el, decls, out.important);
            out.logical = [lx, ly];
          }
        }
      }
      const after = rect(el);
      out.decls = decls.map(d => d[0] + ':' + d[1] + (out.important ? ' !important' : ''));
      out.liveDelta = [r2((after.x - before.x) / sx), r2((after.y - before.y) / sy)];
      out.liveOk = ok();
      out.screenDelta = [r2(after.x - before.x), r2(after.y - before.y)];
      if (!out.liveOk && (Math.abs(Dx) + Math.abs(Dy) > 0))
        noConverge(el, styleBefore, 'moved', out.screenDelta.map(Math.round).join(', ') + ' px', Math.round(Dx) +
            ', ' + Math.round(Dy) + ' px');
      return out;
    } finally {
      if (el.getAttribute('style') !== styleBefore || el.style.getPropertyValue('transition') === 'none')
        restoreT();
    }
  }
  const boxW = e => e.offsetWidth != null ? e.offsetWidth
    : parseFloat(e.ownerDocument.defaultView.getComputedStyle(e).width) || 0;
  const boxH = e => e.offsetHeight != null ? e.offsetHeight
    : parseFloat(e.ownerDocument.defaultView.getComputedStyle(e).height) || 0;
  function animatedBox(el) {
    try {
      return el.getAnimations().some(a => a.playState === 'running' &&
          !(a instanceof el.ownerDocument.defaultView.CSSTransition) && a.effect &&
          a.effect.getKeyframes().some(k =>
              ['transform', 'rotate', 'translate', 'scale', 'width', 'height'].some(p => p in k)));
    } catch (e) { return false; }
  }
  const VUNIT = /^(-?[\d.]+)(s|l|d)?(vw|vh|vi|vb|vmin|vmax)$|^(-?[\d.]+)(cqw|cqh|cqi|cqb|cqmin|cqmax)$/i;
  function specificity(sel) {
    let a = 0, b = 0, c = 0;
    let s = sel.replace(/:where\([^()]*\)/g, '').replace(/\\./g, 'x');
    s = s.replace(/:(is|not|has)\(([^()]*)\)/g, (m, f, inner) => {
      const best = inner.split(',').map(specificity).sort((x, y) => y[0] - x[0] || y[1] - x[1] ||
          y[2] - x[2])[0] || [0, 0, 0];
      a += best[0];
      b += best[1];
      c += best[2];
      return '';
    });
    a += (s.match(/#[\w-]+/g) || []).length;
    b += (s.match(/\.[\w-]+|\[[^\]]*\]|:(?!:)[\w-]+/g) || []).length;
    c += (s.replace(/#[\w-]+|\.[\w-]+|\[[^\]]*\]|:[\w-]+/g, ' ').match(/(^|[\s>+~(])[a-zA-Z][\w-]*/g) ||
        []).length + (s.match(/::[\w-]+/g) || []).length;
    return [a, b, c];
  }
  function sheetDecl(el, prop) {
    const win = el.ownerDocument.defaultView;
    let best = null, order = 0;
    const spc = (k, q) => (k[0] - q[0]) || (k[1] - q[1]) || (k[2] - q[2]), cmp = (x, y) => (x.imp - y.imp) ||
      spc(x.sp, y.sp) || (x.order - y.order);
    const walk = rules => {
      for (const r of rules) {
        order++;
        if (r.type === 1) {
          const v = r.style.getPropertyValue(prop);
          if (!v) continue;
          let sp = null;
          for (const one of r.selectorText.split(/,(?![^(]*\))/)) {
            try {
              if (el.matches(one)) { const k = specificity(one.trim()); if (!sp || spc(k, sp) > 0) sp = k; }
            } catch (e) { }
          }
          if (!sp) continue;
          const cand = { value: v.trim(), imp: r.style.getPropertyPriority(prop) === 'important' ? 1 : 0, sp, order };
          if (!best || cmp(cand, best) >= 0) best = cand;
        }
        else if (r.cssRules && (!r.media || win.matchMedia(r.media.mediaText || 'all').matches) &&
            !(r.type === 12 && !win.CSS.supports(r.conditionText)))
          walk(r.cssRules);
      }
    };
    for (const sh of el.ownerDocument.styleSheets) {
      try {
        if (!sh.disabled && (!sh.media || !sh.media.mediaText || win.matchMedia(sh.media.mediaText).matches))
          walk(sh.cssRules);
      } catch (e) { }
    }
    return best;
  }
  function unitFor(S, id, el, prop) {
    const d = curDecl(S, id, prop);
    let v = d != null ? d.replace(/\s*!important\s*$/i, '').trim() : null;
    if (v == null) { const sd = sheetDecl(el, prop); v = sd && sd.value; }
    const m = v && VUNIT.exec(v);
    if (!m) return null;
    const unit = (m[5] || ((m[2] || '') + m[3])).toLowerCase();
    const before = el.style.getPropertyValue('outline-offset'), pr = el.style.getPropertyPriority('outline-offset');
    el.style.setProperty('outline-offset', '100' + unit, 'important');
    const px = parseFloat(el.ownerDocument.defaultView.getComputedStyle(el).outlineOffset) / 100;
    if (before)
      el.style.setProperty('outline-offset', before, pr);
    else
      el.style.removeProperty('outline-offset');
    if (el.getAttribute('style') === '') el.removeAttribute('style');
    return px > 0.01 && isFinite(px) ? { unit, px, from: v } : { unit, px: 0, from: v, bad: true };
  }
  const fmtU = (x, u) => {
    const v = Math.round(x * 1000) / 1000;
    return (Object.is(v, -0) ? 0 : v) + u.unit;
  };
  function resize(S, el, Dw, Dh, tech = 'size', axes = 'xy') {
    const id = idOf(S, el), win = el.ownerDocument.defaultView, cs = win.getComputedStyle(el),
      styleBefore = el.getAttribute('style');
    const svgKid = isSvgChild(el), sp = svgKid ? svgSpace(el) : null;
    if (svgKid && (!sp || !/^(rect|image|foreignObject|svg|use)$/.test(el.tagName)))
      refuse('SVG_RESIZE', 'Resizing a <' + el.tagName +
          '> inside a drawing (SVG) is not supported here: its size is not a CSS box. Drag works; for the size, ask AI.');
    if (!svgKid && !/^(absolute|fixed)$/.test(cs.position) && cs.columnSpan !== 'all') {
      for (let p = el.parentElement; p && p !== el.ownerDocument.body; p = p.parentElement) {
        const c = win.getComputedStyle(p);
        if (c.columnCount !== 'auto' || c.columnWidth !== 'auto')
          refuse('COLUMNS', 'Not resized: this text runs through the columns of the box around it, so the columns decide its width and height. Select that box (Alt+Up) and resize it, or ask AI.');
        if (/^(absolute|fixed)$/.test(c.position) || /^(flex|grid|inline-flex|inline-grid)$/.test(c.display))
          break;
      }
    }
    let { sx, sy } = svgKid ? sp : scaleOf(el);
    const in3D = !svgKid && has3D(el);
    if (in3D && animatedBox(el))
      refuse('ANIMATED', 'Not resized: the deck keeps this part moving (it is animated), so LastPixel cannot check a new size here. Nothing was changed. Ask AI.');
    if (in3D) {
      const st0 = el.getAttribute('style'), back = () => {
        if (st0 == null) el.removeAttribute('style'); else el.setAttribute('style', st0);
      };
      el.style.setProperty('transition', 'none', 'important');
      if (cs.display === 'inline' && !REPL.test(el.tagName))
        el.style.setProperty('display', 'inline-block', 'important');
      if (el.parentElement && /flex/.test(win.getComputedStyle(el.parentElement).display))
        el.style.setProperty('flex', 'none', 'important');
      const r0 = rect(el), w0 = boxW(el), h0 = boxH(el);
      el.style.setProperty('box-sizing', 'border-box', 'important');
      el.style.setProperty('max-width', 'none', 'important');
      el.style.setProperty('min-width', '0px', 'important');
      el.style.setProperty('width', (w0 + 100) + 'px', 'important');
      const r1 = rect(el), gx = boxW(el) - w0;
      el.style.setProperty('width', w0 + 'px', 'important');
      el.style.setProperty('max-height', 'none', 'important');
      el.style.setProperty('min-height', '0px', 'important');
      el.style.setProperty('height', (h0 + 100) + 'px', 'important');
      const r2b = rect(el), gy = boxH(el) - h0;
      back();
      const rx = gx > 50 ? (r1.w - r0.w) / gx : 0, ry = gy > 50 ? (r2b.h - r0.h) / gy : 0;
      if (!(rx > 0.25 && ry > 0.25 && rx < 4 && ry < 4))
        refuse('IN_3D', 'Not resized: this part is turned in 3D space, so LastPixel cannot measure a resize here. Nothing was changed. Dragging works; for the size, ask AI.');
      sx = rx;
      sy = ry;
    }
    const os = svgKid ? [1, 1] : ownScale(el), lw = svgKid ? r2(Dw / sx) : Math.round(Dw / sx / os[0]), lh = svgKid
      ? r2(Dh / sy) : Math.round(Dh / sy / os[1]);
    if (svgKid && (Math.abs(sp.toLocal(1, 0)[1]) > 1e-6 || Math.abs(sp.toLocal(0, 1)[0]) > 1e-6))
      refuse('SVG_RESIZE', 'This drawing is rotated or skewed, so a resize here would go the wrong way. Ask AI.');
    const lay = () => svgKid ? [el.getBBox().width, el.getBBox().height] : el.offsetWidth != null
      ? [el.offsetWidth, el.offsetHeight]
      : (() => { const r = el.getBoundingClientRect(); return [r.width / sx, r.height / sy]; })();
    const [W, H] = lay();
    const before = rect(el), out =
      { tech, scale: [r2(sx), r2(sy)], logical: [lw, lh], layoutBefore: [W, H], decls: [], notes: [] };
    const restoreT = noTransition(el);
    try {
      const all = [];
      let uW = null, uH = null;
      const shiftValue = (b, ex, ey) => {
        if (!uW && !uH) return translateValue(b, ex, ey);
        const part = (base, e, u) => {
          const v = u ? fmtU(e / u.px, u) : fmt(e);
          return base == null ? v : base === 0 ? v : 'calc(' + fmt(base) + ' + ' + v + ')';
        };
        if (b.xy)
          return part(b.xy[0], ex, Math.abs(ex) > 0.5 ? uW : null) + ' ' +
          part(b.xy[1], ey, Math.abs(ey) > 0.5 ? uH : null);
        return translateValue(b, ex, ey);
      };
      const anchor = () => {
        const a = rect(el);
        const ex = (before.x - a.x) / sx, ey = (before.y - a.y) / sy;
        if (Math.abs(ex) > 0.5 || Math.abs(ey) > 0.5) {
          const b = translateBase(S, id, el);
          const d = [['translate', shiftValue(b, ex, ey)]];
          put(S, id, el, d, false);
          const a2 = rect(el);
          let imp = false;
          if (Math.abs(a2.x - before.x) / sx > 1 ||
              Math.abs(a2.y - before.y) / sy > 1) { put(S, id, el, d, true); imp = true; }
          all.push(...d.map(x => [x[0], x[1] + (imp ? ' !important' : '')]));
          out.notes.push('anchor-corrected ' + fmt(ex) + ' ' + fmt(ey) + (imp ? ' !important' : ''));
          for (let it = 0; in3D && it < 4; it++) {
            const c = rect(el);
            if (Math.abs(c.x - before.x) <= 0.4 && Math.abs(c.y - before.y) <= 0.4) break;
            const tb = translateBase(S, id, el);
            if (!tb.xy) break;
            const [x0, y0] = tb.xy, pr = imp ? 'important' : '', h = 10,
              set = (x, y) => el.style.setProperty('translate', fmt(x) + ' ' + fmt(y), pr);
            set(x0 + h, y0);
            const p = rect(el);
            set(x0, y0 + h);
            const q = rect(el);
            set(x0, y0);
            const j = [(p.x - c.x) / h, (p.y - c.y) / h, (q.x - c.x) / h, (q.y - c.y) / h],
              dt = j[0] * j[3] - j[2] * j[1], rx = before.x - c.x, ry = before.y - c.y;
            if (Math.abs(dt) < 1e-6) break;
            const nd = [['translate', fmt(x0 + (rx * j[3] - j[2] * ry) / dt) + ' ' +
                fmt(y0 + (j[0] * ry - rx * j[1]) / dt)]];
            put(S, id, el, nd, imp);
            for (let k = all.length - 1; k >= 0; k--) if (all[k][0] === 'translate') all.splice(k, 1);
            all.push([nd[0][0], nd[0][1] + (imp ? ' !important' : '')]);
            out.refined = it + 1;
          }
        }
      };
      if (tech === 'scale') {
        const fx = (W + lw) / W, fy = (H + lh) / H;
        const d = [['scale', +fx.toFixed(5) + ' ' + +fy.toFixed(5)]];
        put(S, id, el, d, false);
        all.push(...d);
        anchor();
      } else {
        if (!svgKid && cs.display === 'inline' && !REPL.test(el.tagName)) {
          out.notes.push('display:inline ignores width/height');
          if (tech === 'size') {
            put(S, id, el, [['display', 'inline-block']], false);
            all.push(['display', 'inline-block']);
          }
        }
        const bb = cs.boxSizing === 'border-box';
        const padX = bb ? 0 : num(cs.paddingLeft) + num(cs.paddingRight) + num(cs.borderLeftWidth) +
          num(cs.borderRightWidth);
        const padY = bb ? 0 : num(cs.paddingTop) + num(cs.paddingBottom) + num(cs.borderTopWidth) +
          num(cs.borderBottomWidth);
        const tw = W + lw, th = H + lh;
        uW = !svgKid && axes.includes('x') ? unitFor(S, id, el, 'width') : null;
        uH = !svgKid && axes.includes('y') ? unitFor(S, id, el, 'height') : null;
        for (const u of [uW, uH])
          if (u && u.bad)
            refuse('UNIT', 'Not resized: this part\'s size is set as ' + u.from +
                ', and LastPixel cannot work out how big one ' + u.unit + ' is here. Nothing was changed. Ask AI.');
        const val = (x, u) => u ? fmtU(x / u.px, u) : fmt(x);
        const d = [['width', val(tw - padX, uW)],
          ['height', val(th - padY, uH)]].filter(x => axes.includes(x[0] === 'width' ? 'x' : 'y'));
        put(S, id, el, d, false);
        all.push(...d);
        if (uW || uH) out.units = [uW && uW.unit, uH && uH.unit];
        if (tech === 'size') {
          const fix = [];
          if (axes.includes('x') && Math.abs(lay()[0] - tw) > 0.5) {
            const c = win.getComputedStyle(el);
            if (c.maxWidth !== 'none' && num(c.maxWidth) != null && num(c.maxWidth) < tw - padX + 0.5)
              fix.push(['max-width', 'none']);
            if (num(c.minWidth) > tw - padX) fix.push(['min-width', '0px']);
            if (/flex/.test(win.getComputedStyle(el.parentElement).display)) fix.push(['flex', 'none']);
          }
          if (axes.includes('y') && Math.abs(lay()[1] - th) > 0.5) {
            const c = win.getComputedStyle(el);
            if (c.maxHeight !== 'none' && num(c.maxHeight) != null && num(c.maxHeight) < th - padY + 0.5)
              fix.push(['max-height', 'none']);
            if (num(c.minHeight) > th - padY) fix.push(['min-height', '0px']);
            if (/flex/.test(win.getComputedStyle(el.parentElement).display) && !fix.some(f => f[0] === 'flex'))
              fix.push(['flex', 'none']);
          }
          if (fix.length) {
            put(S, id, el, fix, false);
            all.push(...fix);
            out.notes.push('lifted ' + fix.map(f => f[0]).join(','));
          }
          if ((axes.includes('x') && Math.abs(lay()[0] - tw) > 0.5) ||
              (axes.includes('y') && Math.abs(lay()[1] - th) > 0.5)) {
                put(S, id, el, d, true);
                for (const x of d) {
                  const k = all.findIndex(y => y[0] === x[0]);
                  all[k] = [x[0], x[1] + ' !important'];
                }
                out.notes.push('width/height !important (a stylesheet !important won)');
              }
          anchor();
        }
      }
      out.decls = all.map(d => d[0] + ':' + d[1]);
      const a = rect(el);
      const [W2, H2] = lay();
      out.layoutAfter = [W2, H2];
      if (tech === 'scale')
        out.liveSize = [r2((a.w - before.w) / sx), r2((a.h - before.h) / sy)];
      else
        out.liveSize = [r2(W2 - W), r2(H2 - H)];
      out.liveCorner = [r2((a.x - before.x) / sx), r2((a.y - before.y) / sy)];
      const tol = svgKid ? Math.max(0.5, 1 / Math.min(sx, sy)) : 1;
      if (!axes.includes('y')) out.liveSize[1] = lh;
      if (!axes.includes('x')) out.liveSize[0] = lw;
      out.liveOk = Math.abs(out.liveSize[0] - lw) <= tol && Math.abs(out.liveSize[1] - lh) <= tol &&
        (tech === 'size-naive' || (Math.abs(out.liveCorner[0]) <= tol && Math.abs(out.liveCorner[1]) <= tol));
      if (in3D) {
        out.in3D = true;
        out.screenGrow = [r2(a.w - before.w), r2(a.h - before.h)];
        const okS = (g, d) => Math.abs(g - d) <= 2 + 0.03 * Math.abs(d);
        if (!okS(out.screenGrow[0], axes.includes('x') ? Dw : 0) ||
            !okS(out.screenGrow[1], axes.includes('y') ? Dh : 0))
          out.liveOk = false;
      }
      if (!out.liveOk && tech !== 'size-naive' && (Math.abs(Dw) + Math.abs(Dh) > 0)) {
        const sizeOk = Math.abs(out.liveSize[0] - lw) <= tol && Math.abs(out.liveSize[1] - lh) <= tol;
        if (sizeOk) {
          if (styleBefore == null) el.removeAttribute('style'); else el.setAttribute('style', styleBefore);
          refuse('NO_CONVERGE',
            'Not resized: the part got the new size, but its top-left corner did not stay in place (it shifted ' +
              out.liveCorner.map(v => Math.round(v * sx)).join(', ') +
              ' px on screen), so nothing was recorded. Ask AI for this one.');
        }
        noConverge(el, styleBefore, 'resized', 'size ' + out.liveSize.map(Math.round).join(', '), Math.round(lw) +
            ', ' + Math.round(lh));
      }
      return out;
    } finally {
      if (el.getAttribute('style') !== styleBefore || el.style.getPropertyValue('transition') === 'none')
        restoreT();
    }
  }
  const TXT = ['font-size', 'line-height', 'letter-spacing'],
    PAD = ['padding-top', 'padding-right', 'padding-bottom', 'padding-left'];
  const kids = el => [...el.querySelectorAll('*')].filter(e =>
      !/^(br|script|style|template|noscript)$/i.test(e.tagName) && e.namespaceURI === 'http://www.w3.org/1999/xhtml');
  const readT = (win, e, ps) => {
    const c = win.getComputedStyle(e), o = {};
    for (const p of ps) o[p] = num(c.getPropertyValue(p));
    return o;
  };
  function timesF(S, id, e, prop, f, px) {
    const d = curDecl(S, id, prop);
    let v = d != null ? d.replace(/\s*!important\s*$/i, '').trim() : null;
    if (v == null && !/^padding/.test(prop)) { const sd = sheetDecl(e, prop); v = sd && String(sd.value).trim(); }
    const r = x => Math.round(x * 1000) / 1000;
    let m;
    if (v && (m = /^(-?[\d.]+)(px|em|rem|%|pt|[sld]?v(?:w|h|i|b|min|max)|cq(?:w|h|i|b|min|max))$/i.exec(v)))
      return m[2].toLowerCase() === 'px' ? r(px * f) + 'px' : r(+m[1] * f) + m[2];
    if (v && (m = /^calc\(([\d.]+) \* (.+)\)$/.exec(v)))
      return 'calc(' + r(+m[1] * f) + ' * ' + m[2] + ')';
    if (v && /^(clamp|min|max|calc)\(.*\)$/.test(v)) return 'calc(' + r(f) + ' * ' + v + ')';
    return r(px * f) + 'px';
  }
  const shiftOf = cs => {
    const v = cs.translate === 'none' ? [] : cs.translate.match(/calc\([^)]*\)|\S+/g) || [];
    return [v[0] || '0px', v[1] || '0px'];
  };
  const shifted = (t, dx, dy) => 'calc(' + t[0] + ' + ' + dx + 'px) calc(' + t[1] + ' + ' + dy + 'px)';
  const kept = new WeakMap(), partKey = x => x.getAttribute('data-ds') + '|' + (x.getAttribute('data-ds-s') || '');
  function keepParts(el) {
    const pool = kept.get(el) || new Map();
    for (const x of el.querySelectorAll('[data-ds]')) pool.set(partKey(x), x);
    kept.set(el, pool);
    return pool;
  }
  function putHtml(el, html) {
    const pool = keepParts(el);
    el.innerHTML = html;
    for (const n of [...el.querySelectorAll('[data-ds]')]) {
      const o = pool.get(partKey(n));
      if (!o || o === n || o.tagName !== n.tagName || el.contains(o)) continue;
      for (const a of [...o.attributes]) if (!n.hasAttribute(a.name)) o.removeAttribute(a.name);
      for (const a of n.attributes)
        if (o.getAttribute(a.name) !== a.value) o.setAttribute(a.name, a.value);
      o.replaceChildren(...n.childNodes);
      n.replaceWith(o);
    }
  }
  function putStyle(e, v) {
    if (v == null) { e.getAttribute('style'); e.removeAttribute('style'); } else
      e.setAttribute('style', v);
  }
  function linesOf(el) {
    const r = el.ownerDocument.createRange();
    r.selectNodeContents(el);
    const ys = [];
    for (const q of r.getClientRects())
      if (q.width > 0.5 && !ys.some(y => Math.abs(y - (q.top + q.bottom) / 2) < q.height * 0.45))
        ys.push((q.top + q.bottom) / 2);
    return ys.length;
  }
  function textPull(el) {
    const win = el.ownerDocument.defaultView, all = [el, ...kids(el)], was = all.map(e => e.getAttribute('style')),
      base = (all.forEach(noTransition), all.map((e, i) => readT(win, e, i ? TXT : TXT.concat(PAD)))),
      c0 = win.getComputedStyle(el), bb = c0.boxSizing === 'border-box', W = el.offsetWidth, H = el.offsetHeight,
      fs = base[0]['font-size'] || 16, n0 = linesOf(el);
    const inline = c0.display === 'inline', alone = inline &&
      (el.parentElement.textContent || '').trim() === el.textContent.trim(), r0 = rect(el), sc = scaleOf(el),
      tr0 = shiftOf(c0);
    const hold = () => {
      const a = rect(el), ex = (r0.x - a.x) / sc.sx, ey = (r0.y - a.y) / sc.sy;
      if (Math.abs(ex) > 0.5 || Math.abs(ey) > 0.5) set('translate', shifted(tr0, ex, ey));
    };
    const bx = num(c0.borderLeftWidth) + num(c0.borderRightWidth), px = num(c0.paddingLeft) + num(c0.paddingRight),
      set = (p, v) => el.style.setProperty(p, v, 'important');
    const end = () => all.forEach((e, i) => { putStyle(e, was[i]); });
    set('transition', 'none');
    set('height', 'auto');
    set('min-height', '0px');
    const fixedH = Math.abs(el.offsetHeight - H) > 1;
    end();
    const font = (f, pads) => all.forEach((e, i) => {
      e.style.setProperty('transition', 'none', 'important');
      for (const p in base[i])
        if (base[i][p] && (pads || !/^padding/.test(p)))
          e.style.setProperty(p, base[i][p] * f + 'px', 'important');
    });
    const wide = (w, f, pads) => set('width', (bb ? w : Math.max(1, w - bx - px * (pads ? f : 1))) + 'px'),
      lim = f => Math.max(Math.min(1, 6 / fs), Math.min(12, f));
    const word = () => {
      const v = el.style.getPropertyValue('width');
      set('width', 'min-content');
      const w = el.offsetWidth;
      set('width', v || 'auto');
      return w;
    };
    function plan(mode, rx, ry) {
      end();
      if (inline && mode !== 'side') {
        const f = lim(mode === 'bottom' ? ry : (rx * W * W + ry * H * H) / (W * W + H * H));
        font(f, true);
        if (alone) { set('display', 'inline-block'); hold(); }
        return { mode: 'corner', f, w: null, h: null, block: alone, from: fs, to: fs * f };
      }
      set('transition', 'none');
      if (inline) set('display', 'inline-block');
      set('max-width', 'none');
      set('min-width', '0px');
      set('max-height', 'none');
      set('min-height', '0px');
      set('height', 'auto');
      let f = 1, w = W;
      if (mode === 'corner') {
        f = lim((rx * W * W + ry * H * H) / (W * W + H * H));
        w = Math.ceil(W * f);
        font(f, true);
        wide(w, f, true);
        for (let k = 0; k < 6 && linesOf(el) > n0; k++)
          wide(w += Math.max(1, Math.round(w * 0.004)), f, true);
        for (let k = 0; k < 6 && linesOf(el) < n0 && w > 20; k++)
          wide(w -= Math.max(1, Math.round(w * 0.004)), f, true);
      }
      else if (mode === 'side') {
        w = Math.max(16, Math.round(W * rx));
        wide(w);
        const need = word();
        if (need > w + 0.5) {
          f = lim((w - bx - px) / Math.max(1, need - bx - px));
          font(f);
          for (let k = 0; k < 4 && word() > w + 0.5; k++) font(f = lim(f * 0.985));
        }
        wide(w);
      }
      else {
        const h = Math.max(8, H * ry), fits = g => {
          font(g);
          wide(W);
          return el.offsetHeight <= h + 0.5 && (g <= 1 || word() <= W + 0.5);
        };
        let lo = lim(0.05), hi = lim(12);
        if (fits(lo))
          for (let k = 0; k < 14; k++) { const g = (lo + hi) / 2; if (fits(g)) lo = g; else hi = g; }
        f = lo;
        font(f);
        wide(W);
      }
      let h = null;
      if (fixedH) {
        h = mode === 'corner' ? Math.max(el.offsetHeight, Math.round(H * f)) : mode === 'bottom'
          ? Math.max(el.offsetHeight, Math.round(H * ry)) : Math.max(H, el.offsetHeight) ;
        set('height', (bb ? h : h - num(win.getComputedStyle(el).paddingTop) - num(
          win.getComputedStyle(el).paddingBottom) - num(c0.borderTopWidth) - num(c0.borderBottomWidth)) + 'px');
      }
      hold();
      return {
        mode,
        f,
        w: Math.abs(w - W) < 0.5 ? null : w,
        h: h != null && Math.abs(h - H) < 0.5 ? null : h,
        from: fs,
        to: fs * f
      };
    }
    return { plan, end };
  }
  function scaleText(S, el, pl) {
    const id = idOf(S, el), win = el.ownerDocument.defaultView, f = pl.f, all = [el, ...kids(el)],
      still = all.map(noTransition) , before = rect(el),
      base = all.map((e, i) => readT(win, e, i || pl.mode !== 'corner' ? TXT : TXT.concat(PAD))),
      out = { decls: [], notes: [], from: pl.from }, { sx, sy } = scaleOf(el);
    try {
      if (Math.abs(f - 1) > 0.001)
        all.forEach((e, i) => {
          let eid = i ? null : id;
          const now = p => num(win.getComputedStyle(e).getPropertyValue(p));
          for (const p of Object.keys(base[i])) {
            const b = base[i][p];
            if (!b || Math.abs(now(p) - b * f) <= Math.max(0.05, Math.abs(b * f) * 0.004)) continue;
            if (!eid) {
              try { eid = idOf(S, e); } catch (
                x) { out.notes.push('a part made by the deck\'s script kept its size'); return; }
            }
            const ok = () => Math.abs(now(p) - b * f) <= Math.max(0.6, Math.abs(b * f) * 0.02);
            let d = timesF(S, eid, e, p, f, b), imp = false;
            put(S, eid, e, [[p, d]], false);
            if (!ok()) { d = Math.round(b * f * 1000) / 1000 + 'px'; put(S, eid, e, [[p, d]], false); }
            if (!ok()) { imp = true; put(S, eid, e, [[p, d]], true); }
            if (!ok())
              refuse('NO_CONVERGE',
                'Not resized: the deck\'s own style or script sets the size of this text, so nothing was recorded. Ask AI.');
            if (!i) out.decls.push(p + ':' + d + (imp ? ' !important' : ''));
          }
        });
      if (pl.block) {
        put(S, id, el, [['display', 'inline-block']], false);
        out.decls.push('display:inline-block');
      }
      if (pl.w != null && Math.abs(el.offsetWidth - pl.w) > 0.5)
        out.decls.push(...resize(S, el, (pl.w - el.offsetWidth) * sx * ownScale(el)[0], 0, 'size', 'x').decls);
      if (pl.h != null && Math.abs(el.offsetHeight - pl.h) > 0.5)
        out.decls.push(...resize(S, el, 0, (pl.h - el.offsetHeight) * sy * ownScale(el)[1], 'size', 'y').decls);
      const a = rect(el), ex = (before.x - a.x) / sx, ey = (before.y - a.y) / sy;
      if ((Math.abs(ex) > 0.5 || Math.abs(ey) > 0.5) && win.getComputedStyle(el).display !== 'inline')
        out.decls.push(nudge(S, el, ex, ey));
      out.to = num(win.getComputedStyle(el).fontSize);
      return out;
    } finally { still.forEach(x => x()); }
  }
  const ownScale = el => {
    const v = el.ownerDocument.defaultView.getComputedStyle(el).scale;
    if (!v || v === 'none') return [1, 1];
    const a = v.split(/\s+/).map(parseFloat);
    return [a[0], a[1] == null ? a[0] : a[1]];
  };
  const scaleV = (s, f) => {
    const r = x => Math.round(x * 10000) / 10000, a = r(s[0] * f), b = r(s[1] * f);
    return a === b ? String(a) : a + ' ' + b;
  };
  function scalePreview(el) {
    const was = el.getAttribute('style'), c = el.ownerDocument.defaultView.getComputedStyle(el), s0 = ownScale(el),
      sc = scaleOf(el), t0 = shiftOf(c), inl = c.display === 'inline';
    return { set(f, x, y) {
      const p = (k, v) => el.style.setProperty(k, v, 'important');
      p('transition', 'none');
      if (inl) p('display', 'inline-block');
      p('scale', scaleV(s0, f));
      p('translate', shifted(t0, 0, 0));
      const r = rect(el);
      p('translate', shifted(t0, (x - r.x) / sc.sx, (y - r.y) / sc.sy));
    }, end() { putStyle(el, was); } };
  }
  function scaleBox(S, el, f) {
    const id = idOf(S, el), still = noTransition(el);
    try {
      if (isSvgChild(el))
        refuse('SVG_RESIZE', 'Not resized: this is a part of a drawing (SVG). Pick the whole drawing, or ask AI.');
      if (has3D(el))
        refuse('IN_3D', 'Not resized: this part is turned in 3D space, so LastPixel cannot measure it here. Ask AI.');
      const b = rect(el), { sx, sy } = scaleOf(el), out = { decls: [], notes: [] };
      let d = [['scale', scaleV(ownScale(el), f)]], imp = false;
      const ok = () => Math.abs(rect(el).w - b.w * f) <= Math.max(1, b.w * f * 0.01) &&
        Math.abs(rect(el).h - b.h * f) <= Math.max(1, b.h * f * 0.01);
      if (el.ownerDocument.defaultView.getComputedStyle(el).display === 'inline') {
        d.unshift(
          ['display', 'inline-block']);
      }
      put(S, id, el, d, false);
      if (!ok()) { imp = true; put(S, id, el, d, true); }
      if (!ok())
        refuse('NO_CONVERGE', 'Not resized: the deck\'s own style or animation sets the size of this part, so nothing was recorded. Ask AI.');
      out.decls = d.map(x => x[0] + ':' + x[1] + (imp ? ' !important' : ''));
      const a = rect(el), ex = (b.x - a.x) / sx, ey = (b.y - a.y) / sy;
      if (Math.abs(ex) > 0.3 || Math.abs(ey) > 0.3) out.decls.push(nudge(S, el, ex, ey));
      return out;
    } finally { still(); }
  }
  function parseDeg(v) {
    v = String(v == null ? '' : v).trim();
    if (!v || v === 'none') return 0;
    const m = /^(-?[\d.]+)(deg|turn|rad|grad)$/.exec(v);
    if (!m) return null;
    return +m[1] * { deg: 1, turn: 360, rad: 180 / Math.PI, grad: 0.9 }[m[2]];
  }
  function rotate(S, el, deg) {
    const id = idOf(S, el), win = el.ownerDocument.defaultView, cs = win.getComputedStyle(el),
      styleBefore = el.getAttribute('style');
    if (isSvgChild(el))
      refuse('SVG_ROTATE', 'Not rotated: turning a part inside a drawing (SVG) is not supported here. Ask AI.');
    if (cs.display === 'inline' && !REPL.test(el.tagName))
      refuse('INLINE_ROTATE', 'Not rotated: this is a run of text inside a line, which cannot turn on its own. Select the whole line (Alt+Up), or ask AI.');
    if (has3D(el))
      refuse('IN_3D', 'Not rotated: this part is turned in 3D space, so LastPixel cannot check a rotation here. Nothing was changed. Ask AI.');
    const d0 = curDecl(S, id, 'rotate'), cur = parseDeg(d0 != null ? d0.replace(/\s*!important\s*$/i, '') : cs.rotate);
    if (cur == null)
      refuse('ROTATE_AXIS', 'Not rotated: this part already turns around another axis (' + (d0 || cs.rotate) +
          '). Ask AI.');
    let a = Math.round(deg * 10) / 10;
    a = ((a % 360) + 540) % 360 - 180;
    if (a === -180) a = 180;
    a = Math.round(a * 10) / 10;
    const v = (Object.is(a, -0) ? 0 : a) + 'deg',
      out = { deg: a, from: Math.round(cur * 10) / 10, decls: [], important: false };
    const restoreT = noTransition(el);
    try {
      const before = rect(el), W = el.offsetWidth, H = el.offsetHeight;
      put(S, id, el, [['rotate', v]], false);
      const got = () => parseDeg(win.getComputedStyle(el).rotate);
      if (got() == null || Math.abs(got() - a) > 0.05) { put(S, id, el, [['rotate', v]], true); out.important = true; }
      if (got() == null || Math.abs(got() - a) > 0.05) {
        if (styleBefore == null) el.removeAttribute('style'); else el.setAttribute('style', styleBefore);
        refuse('NO_CONVERGE', 'Not rotated: the deck\'s own style or animation sets this part\'s rotation, so nothing was recorded. Ask AI.');
      }
      let plain = (!cs.transform || cs.transform === 'none' || /^matrix\(1, 0, 0, 1,/.test(cs.transform)) &&
        (!cs.scale || cs.scale === 'none');
      for (let p = el.parentElement; p && plain; p = p.parentElement) {
        const t = win.getComputedStyle(p).transform;
        if (t && t !== 'none') {
          const m = new win.DOMMatrix(t);
          if (Math.abs(m.b) > 1e-6 || Math.abs(m.c) > 1e-6 || !m.is2D) plain = false;
        }
      }
      if (plain && W && H) {
        const { sx, sy } = scaleOf(el), t = a * Math.PI / 180,
          ew = (Math.abs(W * Math.cos(t)) + Math.abs(H * Math.sin(t))) * sx,
          eh = (Math.abs(W * Math.sin(t)) + Math.abs(H * Math.cos(t))) * sy, r = rect(el);
        out.box = [r2(r.w), r2(r.h)];
        out.expect = [r2(ew), r2(eh)];
        if (Math.abs(r.w - ew) > 1.5 + 0.02 * ew || Math.abs(r.h - eh) > 1.5 + 0.02 * eh) {
          if (styleBefore == null) el.removeAttribute('style'); else el.setAttribute('style', styleBefore);
          refuse('NO_CONVERGE', 'Not rotated: on screen this part did not turn by ' + a +
              ' degrees, so nothing was recorded. Ask AI.');
        }
        out.checked = 'box';
      } else
        out.checked = 'value';
      out.decls = ['rotate:' + v + (out.important ? ' !important' : '')];
      return out;
    } finally {
      if (el.getAttribute('style') !== styleBefore || el.style.getPropertyValue('transition') === 'none')
        restoreT();
    }
  }
  function nudge(S, el, ex, ey) {
    const id = idOf(S, el), b = translateBase(S, id, el);
    const v = translateValue(b, ex, ey);
    put(S, id, el, [['translate', v]], b.imp);
    return 'translate:' + v + (b.imp ? ' !important' : '');
  }
  return {
    rotate,
    parseDeg,
    has3D,
    scaleOf,
    deltaToLocal,
    isSvgChild,
    move,
    resize,
    scaleText,
    textPull,
    scaleBox,
    scalePreview,
    ownScale,
    putStyle,
    putHtml,
    keepParts,
    nudge,
    curDecl,
    rect
  };
})();
