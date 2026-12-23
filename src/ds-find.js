// Finds the slides in a deck and moves between them.
(function () {
  'use strict';
  var W = window, D = document;
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var frame = function () {
    return new Promise(function (r) { requestAnimationFrame(function () { r(); }); });
  };
  var now = function () { return performance.now(); };
  var STATE_CLASS = /^(active|on|in|out|present|past|future|current|visible|hidden|show|shown|is-[\w-]+|selected|enter|leave|stack|bespoke-marp-[\w-]+|fragment|cur)$/;
  var SLIDE_NAME = /(^|[-_ ])(slides?|page|frame|fr|panel|step|sl|scene|s)([-_ ]|\d|$)/i;
  var NOT_SLIDE_NAME = /(nav|menu|dot|thumb|toolbar|btn|button|footer|header|drawer|toc|legend|item|card)/i;
  var res = null;
  function vp() { return { w: W.innerWidth, h: W.innerHeight }; }
  function isVisible(el) {
    if (!el.isConnected) return false;
    if (el.checkVisibility)
      return el.checkVisibility(
        { opacityProperty: true, visibilityProperty: true, checkOpacity: true, checkVisibilityCSS: true });
    var cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0;
  }
  function onScreen(el) {
    var r = el.getBoundingClientRect(), v = vp();
    var w = Math.max(0, Math.min(r.right, v.w) - Math.max(r.left, 0)),
      h = Math.max(0, Math.min(r.bottom, v.h) - Math.max(r.top, 0));
    return (w * h) / (v.w * v.h);
  }
  function opacityChain(el) {
    var o = 1;
    for (var e = el; e && e.nodeType === 1; e = e.parentElement) o *= +getComputedStyle(e).opacity;
    return o;
  }
  async function settle(opts) {
    opts = opts || {};
    var quietMs = opts.quietMs || 300, maxMs = opts.maxMs || 5000, ignore = opts.ignore || null,
      until = opts.until || null, okSince = null;
    var t0 = now(), lastMut = now(), muts = 0;
    var mo = new MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) {
        var t = list[i].target;
        if (ignore && t.closest && t.closest(ignore)) continue;
        lastMut = now();
        muts++;
        return;
      }
    });
    mo.observe(D.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    var lastScroll = null, reason = 'timeout', scrolling = false;
    await frame();
    await frame();
    while (now() - t0 < maxMs) {
      await frame();
      var sc = scrollSig();
      scrolling = lastScroll !== null && sc !== lastScroll;
      lastScroll = sc;
      if (scrolling) lastMut = now();
      var running = D.getAnimations().filter(function (a) {
        if (a.playState !== 'running') return false;
        var t = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null;
        if (!t || !isFinite(t.endTime) || t.endTime > 10000) return false;
        var tg = a.effect.target;
        if (ignore && tg && tg.closest && tg.closest(ignore)) return false;
        var stage = res && res.slides && res.slides[0] && res.slides[0].parentElement;
        if (stage && tg && stage.isConnected && !stage.contains(tg) && !tg.contains(stage)) return false;
        if (opts.finish) { try { a.finish(); return false; } catch (e) { } }
        return true;
      }).length;
      if (!running && !scrolling && now() - lastMut >= quietMs) { reason = 'quiet'; break; }
      if (until) {
        var u = false;
        try { u = !scrolling && until(); } catch (e) { }
        if (!u)
          okSince = null;
        else if (okSince === null)
          okSince = now();
        else if (now() - okSince >= (opts.untilMs || 150)) { reason = 'until'; break; }
      }
    }
    mo.disconnect();
    return { ms: Math.round(now() - t0), reason: reason, mutations: muts };
  }
  function scrollSig() {
    var se = D.scrollingElement, s = se ? se.scrollTop + ',' + se.scrollLeft : '';
    if (res && res.slides && res.slides[0] && res.slides[0].parentElement) {
      var p = res.slides[0].parentElement;
      s += '|' + p.scrollTop + ',' + p.scrollLeft;
    }
    return s;
  }
  function realClasses(e) {
    return [].filter.call(e.classList, function (c) { return !STATE_CLASS.test(c); });
  }
  function groupsOf(parent) {
    var kids = [].filter.call(parent.children, function (c) {
      return !/^(SCRIPT|STYLE|TEMPLATE|LINK|META|NOSCRIPT|BR|DEFS)$/i.test(c.tagName);
    });
    var byTag = {};
    kids.forEach(function (k) { (byTag[k.tagName] = byTag[k.tagName] || []).push(k); });
    var out = [];
    Object.keys(byTag).forEach(function (t) {
      var els = byTag[t];
      if (els.length < 2) return;
      var freq = {};
      els.forEach(function (e) { realClasses(e).forEach(function (c) { freq[c] = (freq[c] || 0) + 1; }); });
      var common = Object.keys(freq).filter(function (c) { return freq[c] === els.length; });
      var noClass = els.every(function (e) { return realClasses(e).length === 0; });
      if (common.length || noClass) { out.push({ parent: parent, els: els, classes: common }); return; }
      var best = Object.keys(freq).sort(function (a, b) { return freq[b] - freq[a]; })[0];
      if (best && freq[best] >= 2)
        out.push({ parent: parent, els: els.filter(function (e) { return e.classList.contains(best); }),
          classes: [best] });
      if (family(els)) out.push({ parent: parent, els: els, classes: [] });
    });
    return out;
  }
  function family(els) {
    var pos = getComputedStyle(els[0]).position, boxes = [], hidden = [], disp = null;
    for (var i = 0; i < els.length; i++) {
      var e = els[i], cs = getComputedStyle(e);
      if (cs.position !== pos) return false;
      if (e.offsetWidth || e.offsetHeight) {
        boxes.push([e.offsetWidth, e.offsetHeight, e.offsetLeft, e.offsetTop]);
        if (!disp) disp = cs.display;
      }
      else if (cs.display === 'none') hidden.push(e);
    }
    if (boxes.length < 2 && boxes.length >= 1 && hidden.length)
      boxes = boxes.concat(measureShown(hidden, disp));
    if (boxes.length < 2) return false;
    return boxes.every(function (b) {
      return Math.abs(b[0] - boxes[0][0]) <= 0.1 * boxes[0][0] + 2 &&
        Math.abs(b[1] - boxes[0][1]) <= 0.15 * boxes[0][1] + 2 &&
        (pos === 'static' || pos === 'relative' || pos === 'sticky' ||
            (Math.abs(b[2] - boxes[0][2]) <= 4 && Math.abs(b[3] - boxes[0][3]) <= 4));
    });
  }
  function measureShown(hidden, disp) {
    var out = [], prev, sheet;
    if (!disp || disp === 'none' || !D.adoptedStyleSheets || typeof CSSStyleSheet !== 'function')
      return out;
    try {
      var rules = hidden.map(function (e) { return cssPath(e) + '{display:' + disp + '!important}'; }).join('\n');
      sheet = new CSSStyleSheet();
      sheet.replaceSync(rules);
      prev = [].slice.call(D.adoptedStyleSheets);
      D.adoptedStyleSheets = prev.concat([sheet]);
      hidden.forEach(function (e) {
        if (e.offsetWidth || e.offsetHeight)
          out.push([e.offsetWidth, e.offsetHeight, e.offsetLeft, e.offsetTop]);
      });
    } catch (err) { out = []; }
      finally { if (prev) D.adoptedStyleSheets = prev; }
    return out.length === hidden.length ? out : [];
  }
  function expandStacks(els) {
    var out = [], nested = false;
    els.forEach(function (e) {
      var kids = [].filter.call(e.children, function (c) { return !/^(SCRIPT|STYLE|TEMPLATE)$/.test(c.tagName); });
      var same = kids.filter(function (c) { return c.tagName === e.tagName; });
      var full = same.every(function (c) {
        return !c.offsetWidth || !e.offsetWidth || c.offsetWidth >= 0.8 * e.offsetWidth;
      });
      if (same.length >= 2 && same.length === kids.length &&
          full) { nested = true; out.push.apply(out, expandStacks(same).els); } else
        out.push(e);
    });
    return { els: out, nested: nested };
  }
  function textLen(root) {
    var n = 0, w = D.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: function (t) {
      return t.parentElement && t.parentElement.closest('script,style,template,noscript')
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    } });
    while (w.nextNode()) n += w.currentNode.nodeValue.trim().length;
    return n;
  }
  function featureScore(g, els) {
    var v = vp(), n = els.length, reasons = [];
    var vis = els.filter(isVisible);
    var areas = vis.map(function (e) {
      var r = e.getBoundingClientRect();
      return Math.min(1, (r.width * r.height) / (v.w * v.h));
    }).sort(function (a, b) { return a - b; });
    var medArea = areas.length ? areas[areas.length >> 1] : 0;
    var maxArea = areas.length ? areas[areas.length - 1] : 0;
    var sizeOK = Math.min(1, Math.max(medArea, maxArea * 0.9) / 0.35);
    var dims = vis.map(function (e) { return [e.offsetWidth, e.offsetHeight]; });
    var uni = 1;
    if (dims.length >= 2) {
      var w0 = dims[0][0], h0 = dims[0][1];
      uni = dims.every(function (d) {
        return Math.abs(d[0] - w0) <= 0.1 * w0 + 2 && Math.abs(d[1] - h0) <= 0.15 * h0 + 2;
      }) ? 1 : 0;
    }
    var snapAlign = els.some(function (e) { return getComputedStyle(e).scrollSnapAlign !== 'none'; });
    var snapType = [g.parent, D.documentElement,
      D.body].some(function (e) { return e && getComputedStyle(e).scrollSnapType !== 'none'; });
    var mode = 'flow', modeS = 0;
    var onCount = els.filter(function (e) { return isVisible(e) && onScreen(e) > 0.02; }).length;
    if (n >= 2 && vis.length >= 1 && vis.length <= Math.max(1, Math.ceil(n * 0.34)) && maxArea > 0.2) {
      mode = 'stack';
      modeS = 1;
      reasons.push(vis.length + '/' + n + ' visible (one-at-a-time stack)');
    }
    else if (snapAlign && snapType) {
      mode = 'scroll-snap';
      modeS = 1;
      reasons.push('scroll-snap container');
    }
    else if (vis.length === n && medArea > 0.6 && onCount <= 2) {
      mode = 'scroll';
      modeS = 0.6;
      reasons.push('viewport-sized panels in flow');
    }
    else if (onCount > 2) reasons.push(onCount + ' members on screen at once');
    var cls = g.classes.join(' ');
    var name = (cls + ' ' + (els[0].id || '') + ' ' + els[0].tagName).trim();
    var naming = SLIDE_NAME.test(cls) || SLIDE_NAME.test(els[0].id || '') ? 1
      : (/^(SECTION|ARTICLE)$/.test(els[0].tagName) ? 0.6 : 0);
    if (NOT_SLIDE_NAME.test(cls)) naming -= 0.6;
    var txt = els.reduce(function (s, e) { return s + textLen(e); }, 0), btxt = textLen(D.body) || 1;
    var hasMedia = els.some(function (e) {
      return e.matches('img,svg,video,canvas') || e.querySelector('img,svg,video,canvas');
    });
    var coverage = Math.min(1, (txt / btxt) / 0.5);
    if (!txt && !hasMedia) coverage = 0;
    var many = n >= 3 ? 1 : 0.4;
    var score = (!txt && !hasMedia ? 0.5 : 1) * (0.28 * sizeOK + 0.14 * uni + 0.30 * modeS +
        0.10 * Math.max(0, naming) + 0.10 * many + 0.08 * coverage);
    var se = D.scrollingElement || D.documentElement, pageScrolls = se.scrollHeight > v.h * 1.15 ||
      se.scrollWidth > v.w * 1.15;
    var dominant = mode === 'stack' ? (!pageScrolls || coverage >= 0.6) : mode === 'scroll' ||
      mode === 'scroll-snap' ? els.reduce(function (s, e) { return s + e.offsetHeight; },
        0) >= 0.8 * se.scrollHeight || coverage >= 0.8 : coverage >= 0.8;
    if (!dominant) reasons.push('slides do not dominate the page (page scrolls=' + pageScrolls + ')');
    reasons.push('n=' + n, 'area=' + medArea.toFixed(2), 'uniform=' + uni, 'naming=' + naming.toFixed(1),
      'coverage=' + coverage.toFixed(2));
    return { score: +score.toFixed(3), mode: mode, reasons: reasons, dominant: dominant };
  }
  function cssPath(el) {
    if (el === D.body) return 'body';
    if (el === D.documentElement) return 'html';
    var tag = el.tagName.toLowerCase();
    if (el.id && /^[A-Za-z][\w-]*$/.test(el.id) && D.querySelectorAll('#' + el.id).length === 1)
      return tag + '#' + el.id;
    var p = el.parentElement;
    if (!p) return tag;
    var cls = realClasses(el).filter(function (c) {
      return /^[A-Za-z_][\w-]*$/.test(c) && !/^(has-|focused|ready|slide$|center)/.test(c);
    }).slice(0, 1);
    var s = tag + cls.map(function (c) { return '.' + c; }).join('');
    var sib = [].filter.call(p.children, function (c) { return c.matches(s); });
    if (sib.length > 1) s += ':nth-child(' + ([].indexOf.call(p.children, el) + 1) + ')';
    return cssPath(p) + ' > ' + s;
  }
  function selectorFor(g, els, nested) {
    var t = els[0].tagName.toLowerCase(), pp = cssPath(g.parent);
    var cands = [pp + ' > ' + t + g.classes.map(function (c) { return '.' + c; }).join('')];
    if (nested) cands.unshift(pp + ' ' + t + ':not(:has(> ' + t + '))');
    for (var i = 0; i < cands.length; i++) {
      try {
        var q = [].slice.call(D.querySelectorAll(cands[i]));
        if (q.length === els.length && q.every(function (e, k) { return e === els[k]; })) return cands[i];
      } catch (e) { }
    }
    return null;
  }
  function candidates() {
    var out = [];
    if (!D.body) return out;
    var parents = [D.body].concat([].slice.call(D.body.querySelectorAll('*')));
    parents.forEach(function (p) {
      if (p.children.length < 2) return;
      if (p.closest('script,style,template,head')) return;
      if (p.ownerSVGElement && !p.closest('svg[data-marpit-svg]')) return;
      groupsOf(p).forEach(function (g) { out.push(g); });
    });
    return out;
  }
  function framework() {
    try {
      if (W.Reveal && typeof W.Reveal.getSlides === 'function' && W.Reveal.getSlides().length) {
        return {
          name: 'reveal',
          slides: W.Reveal.getSlides(),
          selector: '.reveal .slides section:not(:has(> section))',
          goTo: function (i) { var x = W.Reveal.getIndices(res.slides[i]); W.Reveal.slide(x.h, x.v || 0); }
        };
      }
      if (W.impress && D.getElementById('impress')) {
        var st = [].slice.call(D.querySelectorAll('#impress .step'));
        if (st.length)
          return {
            name: 'impress',
            slides: st,
            selector: '#impress .step',
            goTo: function (i) { W.impress().goto(res.slides[i], 0); },
            current: function () {
              return res.slides.findIndex(function (s) { return s.classList.contains('active'); });
            }
          };
      }
    } catch (e) { }
    return null;
  }
  function current() {
    if (!res || !res.slides) return -1;
    if (res.adapter && res.adapter.currentFn) return res.adapter.currentFn();
    if (res.fw && res.fw.current) return res.fw.current();
    if (res.mode === 'headings') {
      if (res.lastGo != null) {
        var r = res.slides[res.lastGo].getBoundingClientRect();
        if (r.top >= -1 && r.bottom <= vp().h + 1) return res.lastGo;
      }
      var c = 0;
      res.slides.forEach(function (h, i) { if (h.getBoundingClientRect().top <= 5) c = i; });
      return c;
    }
    var best = -1, bv = 0.02;
    res.slides.forEach(function (s, i) {
      if (!s.isConnected || !isVisible(s)) return;
      var v = onScreen(s) * opacityChain(s);
      if (v > bv + 1e-6) { bv = v; best = i; }
    });
    return best;
  }
  var KEYS = {
    ArrowRight: 39,
    ArrowLeft: 37,
    ArrowDown: 40,
    ArrowUp: 38,
    Home: 36,
    End: 35,
    PageDown: 34,
    PageUp: 33,
    ' ': 32
  };
  function key(k) {
    var t = D.activeElement && D.activeElement !== D.documentElement ? D.activeElement : D.body;
    ['keydown', 'keyup'].forEach(function (type) {
      t.dispatchEvent(new KeyboardEvent(type,
        { key: k, code: k === ' ' ? 'Space' : k, keyCode: KEYS[k], which: KEYS[k], bubbles: true, cancelable: true }));
    });
  }
  var NAV_NAME = /^(go|goto|goTo|show|showPage|showSlide|goSlide|goToSlide|goToPanel|gotoSlide|setSlide|slide|jump|jumpTo|navigate|goPage|toSlide)$/i;
  function globalNavFns() {
    var out = [];
    var isUser = function (f) {
      try {
        return typeof f === 'function' && !/\[native code\]/.test(Function.prototype.toString.call(f));
      } catch (e) { return false; }
    };
    Object.keys(W).forEach(function (k) {
      if (k === 'DSFind' || /^(webkit|on)/.test(k) || /^(top|parent|opener|frames|self|window|globalThis)$/.test(k))
        return;
      var v;
      try { v = W[k]; } catch (e) { return; }
      try { if (v && v.window === v) return; } catch (e) { return; }
      if (isUser(v) && NAV_NAME.test(k))
        out.push({ path: k, fn: v, self: W });
      else if (v && typeof v === 'object' && !(v instanceof Node) && v !== W && v !== D) {
        try {
          Object.keys(v).forEach(function (m) {
            var f;
            try { f = v[m]; } catch (e) { return; }
            if (isUser(f) && NAV_NAME.test(m)) out.push({ path: k + '.' + m, fn: f, self: v });
          });
        } catch (e) { }
      }
    });
    return out;
  }
  function hashTemplates() {
    var t = ['#{n}', '#/{n}', '#s{n}', '#p{n}', '#a{n}', '#slide-{n}', '#{i}', '#/{i}'];
    var h = location.hash, cur = current(), m = /^(#\D*?)(\d+)$/.exec(h);
    if (m && cur >= 0) {
      var num = +m[2];
      if (num === cur + 1) t.unshift(m[1] + '{n}'); else if (num === cur) t.unshift(m[1] + '{i}');
    }
    if (res.slides.every(function (s) { return s.id; })) t.unshift('#{id}', '#/{id}');
    return t.filter(function (x, i) { return t.indexOf(x) === i; });
  }
  function fillT(t, i) {
    return t.replace('{n}', i + 1).replace('{i}', i).replace('{id}', res.slides[i].id);
  }
  var prog = null, tries = 0;
  async function verify(goFn, label, log) {
    tries++;
    if (prog) try { prog(tries, label); } catch (e) { }
    var r = await verify1(goFn, label, log, true);
    if (!r.ok && r.early) {
      log.push(label + ': fast check failed, checking again with full settle');
      r = await verify1(goFn, label, log, false);
    }
    return r;
  }
  var hashTry = false;
  async function verify1(goFn, label, log, fast) {
    var n = res.slides.length,
      targets = [Math.min(2, n - 1), n - 1, Math.min(1, n - 1),
        0].filter(function (x, i, a) { return a.indexOf(x) === i; });
    var ok = true, t0 = now(), settles = [], early = false;
    for (var k = 0; k < targets.length; k++) {
      try { await goFn(targets[k]); } catch (e) {
        ok = false;
        log.push(label + ': threw ' + e.message);
        break;
      }
      var want = targets[k], c0 = current();
      var s = await settle(fast ? { quietMs: 250, maxMs: 2500, until: function () { return current() === want; } }
          : { quietMs: 250, maxMs: 2500 });
      settles.push(s.ms);
      if (s.reason === 'until') early = true;
      var c = current();
      if (c !== want && (c !== c0 || hashTry) && fast)
        for (var rt = 0; rt < (hashTry ? 3 : 1) && c !== want; rt++) {
          await sleep(1100 + rt * 900);
          c = current();
          if (c !== want) {
            try { await goFn(want); } catch (e) { }
            await settle({ quietMs: 250, maxMs: 2500, until: function () { return current() === want; } });
            c = current();
          }
        }
      if (c !== targets[k]) {
        ok = false;
        log.push(label + ': want ' + targets[k] + ' got ' + c);
        break;
      }
    }
    if (ok) log.push(label + ': ok on ' + targets.join(',') + (fast ? ' (fast)' : ''));
    return { ok: ok, ms: Math.round(now() - t0), settles: settles, early: early };
  }
  async function learnNav() {
    var tried = [], log = [], n = res.slides.length;
    if (n < 2) return { method: 'none', tried: tried, log: log };
    var navAttr = D.querySelector('[data-ds-nav]');
    if (navAttr) {
      var hv0 = navAttr.getAttribute('data-ds-nav'), parts = hv0.split(':'), hgo0 = null;
      if (parts[0] === 'call') {
        var base0 = +(parts[2] || 0);
        hgo0 = function (i) { var r = resolvePath(parts[1]); return r.fn.call(r.self, i + base0); };
      }
      else if (parts[0] === 'hash')
        hgo0 = function (i) { location.hash = fillT(hv0.slice(5), i); };
      else if (parts[0] === 'scroll')
        hgo0 = function (i) { res.slides[i].scrollIntoView({ block: 'start', behavior: 'instant' }); };
      if (hgo0) {
        var v0 = await verify(hgo0, 'data-ds-nav ' + hv0, log);
        tried.push('data-ds-nav');
        if (v0.ok) return { method: 'marker', detail: hv0, go: hgo0, tried: tried, log: log };
      }
    }
    if (res.fw && res.fw.goTo) {
      var v = await verify(res.fw.goTo, 'framework:' + res.fw.name, log);
      tried.push('framework');
      if (v.ok)
        return { method: 'api', detail: res.fw.name + ' API', go: res.fw.goTo, tried: tried, log: log };
    }
    var fns = globalNavFns();
    for (var f = 0; f < fns.length; f++) {
      var F = fns[f];
      for (var base = 0; base <= 1; base++) {
        var go = (function (F, base) { return function (i) { return F.fn.call(F.self, i + base); }; })(F, base);
        var vr = await verify(go, 'call ' + F.path + '(' + (base ? 'n' : 'i') + ')', log);
        tried.push('call:' + F.path + '+' + base);
        if (vr.ok)
          return {
            method: 'call',
            detail: F.path + '(' + (base ? '{n}' : '{i}') + ')',
            go: go,
            tried: tried,
            log: log
          };
      }
    }
    var code = [].map.call(D.querySelectorAll('script:not([src])'), function (x) { return x.textContent; }).join('\n');
    var tpls = /location\.hash|hashchange|\.hash\b/.test(code) || D.querySelector('script[src]') ? hashTemplates() : [];
    tpls.sort(function (a, b) {
      var pa = a.replace(/\{.*$/, ''), pb = b.replace(/\{.*$/, '');
      var ia = pa.length > 1 && code.indexOf("'" + pa + "'") >= 0 || code.indexOf('"' + pa + '"') >= 0 ? 0 : 1,
        ib = pb.length > 1 && code.indexOf("'" + pb + "'") >= 0 || code.indexOf('"' + pb + '"') >= 0 ? 0 : 1;
      return ia - ib;
    });
    var hashLive = /hashchange|popstate/.test(code) || !!D.querySelector('script[src]'), hashMax = hashLive ? 7 : 1;
    for (var t = 0; t < tpls.length && t < hashMax; t++) {
      var T = tpls[t];
      var hgo = (function (T) {
        return function (i) {
          var h = fillT(T, i);
          if (location.hash === h) location.hash = '#';
          location.hash = h;
        };
      })(T);
      hashTry = hashLive;
      var hv;
      try { hv = await verify(hgo, 'hash ' + T, log); } finally { hashTry = false; }
      tried.push('hash:' + T);
      if (hv.ok) return { method: 'hash', detail: T, go: hgo, tried: tried, log: log };
    }
    if (res.mode !== 'stack') {
      var sgo = function (i) {
        res.lastGo = i;
        res.slides[i].scrollIntoView({ block: 'start', inline: 'start', behavior: 'instant' });
      };
      var sv = await verify(sgo, 'scrollIntoView', log);
      tried.push('scroll');
      if (sv.ok) return { method: 'scroll', detail: 'scrollIntoView', go: sgo, tried: tried, log: log };
    }
    var pairs = [['ArrowRight', 'ArrowLeft'], ['ArrowDown', 'ArrowUp'], ['PageDown', 'PageUp']];
    for (var p = 0; p < pairs.length; p++) {
      var P = pairs[p];
      var kgo = (function (P) {
        return async function (i) {
          var g = 0, my = goGen;
          key('Home');
          await settle({ quietMs: 120, maxMs: 1200 });
          while (my === goGen && current() > i &&
              g++ < n * 4) { key(P[1]); await settle({ quietMs: 120, maxMs: 1200 }); }
          g = 0;
          while (my === goGen && current() < i &&
              g++ < n * 4) { key(P[0]); await settle({ quietMs: 120, maxMs: 1200 }); }
        };
      })(P);
      var kv = await verify(kgo, 'keys ' + P[0], log);
      tried.push('keys:' + P[0]);
      if (kv.ok)
        return { method: 'keys', detail: P[0] + '/' + P[1] + ' until current==i', go: kgo, tried: tried, log: log };
    }
    return { method: 'none', tried: tried, log: log };
  }
  function adoptNav(nav, conf) {
    var m = nav && nav.method, d = (nav && nav.detail) || '', go = null, n = res.slides.length;
    if (m === 'api' && res.fw && res.fw.goTo)
      go = res.fw.goTo;
    else if (m === 'call') {
      var path = d.replace(/\(.*$/, ''), base = /\{n\}/.test(d) ? 1 : 0;
      go = function (i) { var r = resolvePath(path); return r.fn.call(r.self, i + base); };
    }
    else if (m === 'hash')
      go = function (i) {
        var h = fillT(d, i);
        if (location.hash === h) location.hash = '#';
        location.hash = h;
      };
    else if (m === 'scroll')
      go = function (i) {
        res.lastGo = i;
        res.slides[i].scrollIntoView({ block: 'start', inline: 'start', behavior: 'instant' });
      };
    else if (m === 'keys') {
      var P = d.split(' ')[0].split('/');
      go = async function (i) {
        var g = 0, my = goGen;
        key('Home');
        await settle({ quietMs: 120, maxMs: 1200 });
        while (my === goGen && current() > i && g++ < n * 4) { key(P[1]); await settle({ quietMs: 120, maxMs: 1200 }); }
        g = 0;
        while (my === goGen && current() < i && g++ < n * 4) { key(P[0]); await settle({ quietMs: 120, maxMs: 1200 }); }
      };
    }
    else if (m === 'marker') {
      var parts = d.split(':');
      if (parts[0] === 'call') {
        var b0 = +(parts[2] || 0);
        go = function (i) { var r = resolvePath(parts[1]); return r.fn.call(r.self, i + b0); };
      } else if (parts[0] === 'hash')
        go = function (i) { location.hash = fillT(d.slice(5), i); };
      else if (parts[0] === 'scroll')
        go = function (i) { res.slides[i].scrollIntoView({ block: 'start', behavior: 'instant' }); };
    }
    res.go = go;
    res.nav = nav;
    if (conf) res.confidence = conf;
    return !!go || m === 'none';
  }
  function forceShow(i) {
    res.slides.forEach(function (s, k) {
      if (k === i) {
        s.style.setProperty('visibility', 'visible', 'important');
        s.style.setProperty('opacity', '1', 'important');
        if (getComputedStyle(s).display === 'none') s.style.setProperty('display', 'block', 'important');
      }
      else
        s.style.setProperty('visibility', 'hidden', 'important');
    });
    res.slides[i].scrollIntoView({ block: 'start', behavior: 'instant' });
  }
  async function detect(opts) {
    opts = opts || {};
    var t0 = now(), timing = {};
    prog = opts.progress || null;
    tries = 0;
    var fastEl = null;
    if (opts.fast) {
      fastEl = D.createElement('style');
      fastEl.setAttribute('data-ds-tmp', '');
      fastEl.textContent = '*,*::before,*::after{animation-duration:1ms!important;animation-delay:0s!important;transition-duration:1ms!important;transition-delay:0s!important}';
      (D.head || D.documentElement).appendChild(fastEl);
    }
    try { return await detect0(opts, t0, timing); } finally { if (fastEl) fastEl.remove(); prog = null; }
  }
  async function detect0(opts, t0, timing) {
    var s0 = await settle({ quietMs: 300, maxMs: opts.loadMaxMs || 4000 });
    timing.loadSettle = s0.ms;
    var t1 = now();
    res = { reasons: [] };
    var marked = [].slice.call(D.querySelectorAll('[data-ds-slide]'));
    var fw = opts.noFramework ? null : framework();
    var ranked = [], cands = [];
    if (marked.length) {
      if (fw) res.fw = fw;
      res.slides = marked;
      res.via = 'marker';
      res.selector = '[data-ds-slide]';
      res.mode = 'marked';
      res.score = 1;
      res.margin = 1;
      res.reasons.push(marked.length + ' data-ds-slide markers');
    } else {
      cands = candidates().map(function (g) {
        var ex = expandStacks(g.els);
        var f = featureScore(g, ex.els);
        return {
          g: g,
          els: ex.els,
          nested: ex.nested,
          score: f.score,
          mode: f.mode,
          reasons: f.reasons,
          dominant: f.dominant
        };
      }).sort(function (a, b) { return b.score - a.score; });
      ranked = cands.slice(0, 6);
      var best = cands[0];
      var second = cands.slice(1).filter(function (c) {
        return !(c.g.parent === best.g.parent) && !best.els.some(function (e) { return e.contains(c.g.parent); });
      })[0];
      var margin = best ? best.score - (second ? second.score : 0) : 0;
      res.genericBest = best ? { n: best.els.length, selector: selectorFor(best.g, best.els, best.nested),
        score: best.score } : null;
      if (fw) {
        res.slides = fw.slides;
        res.via = 'framework:' + fw.name;
        res.fw = fw;
        res.mode = 'framework';
        res.score = 0.95;
        res.margin = 0.5;
        res.selector = fw.selector;
        res.genericAgrees = !!(best && best.els.length === fw.slides.length && best.els.every(function (e, k) {
          return e === fw.slides[k] || e.contains(fw.slides[k]) || fw.slides[k].contains(e);
        }));
        res.reasons.push('framework ' + fw.name + ' recognised; generic heuristic ' +
            (res.genericAgrees ? 'agrees' : 'disagrees'));
      } else if (best && best.score >= 0.45) {
        res.slides = best.els;
        res.via = 'heuristic';
        res.mode = best.mode;
        res.score = best.score;
        res.margin = +margin.toFixed(3);
        res.reasons = best.reasons.slice();
        res.nested = best.nested;
        res.dominant = best.dominant;
        res.selector = selectorFor(best.g, best.els, best.nested);
      }
      if (!res.slides || res.score < 0.6) {
        var sib = function (tag) {
          var by = new Map();
          [].forEach.call(D.querySelectorAll('body ' + tag),
            function (h) { var k = h.parentElement; by.set(k, (by.get(k) || []).concat([h])); });
          var bestH = [];
          by.forEach(function (v) { if (v.length > bestH.length) bestH = v; });
          return bestH;
        };
        var hs = sib('h1');
        if (hs.length < 3) hs = sib('h2');
        if (hs.length >= 3) {
          res.slides = hs;
          res.via = 'headings';
          res.mode = 'headings';
          res.score = 0.5;
          res.margin = 0;
          res.selector = 'body ' + hs[0].tagName.toLowerCase();
          res.reasons = ['no confident slide group (best ' + (best ? best.score : 0) +
              '); fell back to one slide per ' + hs[0].tagName.toLowerCase()];
        }
      }
    }
    timing.select = Math.round(now() - t1);
    if (!res.slides || !res.slides.length) {
      res.slides = [];
      res.count = 0;
      res.confidence = 'low';
      res.nav = { method: 'none' };
      res.via = 'none';
      res.reasons.push('no slide-like structure found');
      res.ms = Object.assign({ total: Math.round(now() - t0) }, timing);
      res.ranked = ranked.map(brief);
      return out();
    }
    res.count = res.slides.length;
    if (opts.noNav && res.via.indexOf('framework') !== 0 && res.via !== 'marker') {
      res.nav = { method: 'pending' };
      res.go = null;
      res.confidence = 'pending';
      res.best = res.count < 2 ? 'low' : res.via === 'heuristic'
        ? ((res.score >= 0.75 && res.margin >= 0.15 && res.dominant && res.count >= 3) ? 'high' : res.score >= 0.55
            ? 'medium' : 'low') : 'medium';
      res.ms = Object.assign({ total: Math.round(now() - t0) }, timing);
      res.ranked = ranked.map(brief);
      return out();
    }
    var t2 = now();
    var nav = await learnNav();
    res.nav = { method: nav.method, detail: nav.detail || null, tried: nav.tried, log: nav.log };
    res.go = nav.go || null;
    timing.nav = Math.round(now() - t2);
    var detached = res.slides.filter(function (s) { return !s.isConnected; }).length;
    if (detached)
      res.reasons.push(detached + ' slide elements were replaced during navigation (slides re-rendered)');
    var c = 'low';
    if (res.via === 'marker' || res.via.indexOf('framework') === 0)
      c = nav.method !== 'none' ? 'high' : 'medium';
    else if (res.via === 'heuristic')
      c = (res.score >= 0.75 && res.margin >= 0.15 && res.dominant && nav.method !== 'none' && res.count >= 3)
      ? 'high' : (res.score >= 0.55 && nav.method !== 'none' ? 'medium' : 'low');
    else if (res.via === 'headings') c = nav.method !== 'none' ? 'medium' : 'low';
    if (detached || res.count < 2) c = 'low';
    res.confidence = c;
    if (nav.go) {
      try { await nav.go(0); } catch (e) { }
      await settle({ quietMs: 250, maxMs: 2500 });
    }
    res.ms = Object.assign({ total: Math.round(now() - t0) }, timing);
    res.ranked = ranked.map(brief);
    return out();
  }
  function brief(c) {
    return {
      parent: cssPath(c.g.parent),
      tag: c.els[0].tagName.toLowerCase(),
      classes: c.g.classes,
      n: c.els.length,
      score: c.score,
      mode: c.mode
    };
  }
  function out() {
    return {
      selector: res.selector || null,
      count: res.count,
      via: res.via || null,
      mode: res.mode || null,
      nav: res.nav,
      confidence: res.confidence,
      best: res.best,
      score: res.score,
      margin: res.margin,
      genericAgrees: res.genericAgrees,
      genericBest: res.genericBest,
      nested: !!res.nested,
      reasons: res.reasons,
      ms: res.ms,
      ranked: res.ranked
    };
  }
  var goQ = Promise.resolve(), goGen = 0;
  function move(i, my) {
    var p = goQ.then(function () {
      if (my !== goGen) return false;
      if (res.go) return Promise.resolve(res.go(i)).then(function () { return true; });
      forceShow(i);
      return true;
    });
    goQ = p.catch(function () { });
    return p;
  }
  async function goTo(i, o) {
    if (!res) throw new Error('detect() first');
    var my = ++goGen;
    if (!(await move(i, my))) return { ms: 0, reason: 'replaced' };
    if (o && o.noSettle) return { ms: 0, reason: 'skipped' };
    var S = Object.assign({ quietMs: 300, maxMs: 5000 }, (res.adapter && res.adapter.settle) || {}, o && o.finish
        ? { finish: true } : {}), r = await settle(S);
    for (var k = 0; k < 2 && res.go && my === goGen && current() >= 0 &&
        current() !== i; k++) { if (!(await move(i, my))) break; r = await settle(S); }
    return r;
  }
  function resolvePath(p) {
    var o = W, self = W;
    p.split('.').forEach(function (k) { self = o; o = o[k]; });
    return { fn: o, self: self };
  }
  async function useAdapter(a, o) {
    var t0 = now();
    await settle(Object.assign({ quietMs: 300, maxMs: 4000 }, a.settle || {}, o && o.finish
        ? { finish: true, maxMs: 1000 } : {}));
    res = { via: 'adapter', mode: 'adapter', reasons: ['adapter v' + a.ds], adapter: a, selector: a.slides };
    var mounted = function () { return [].slice.call(D.querySelectorAll(a.slides)); };
    res.slides = mounted();
    res.count = a.count || res.slides.length;
    var G = a.goto || { force: true };
    if (G.call) {
      res.go = function (i) { var r = resolvePath(G.call); return r.fn.call(r.self, i + (G.base || 0)); };
    }
    else if (G.hash)
      res.go = function (i) { location.hash = G.hash.replace('{n}', i + 1).replace('{i}', i); };
    else if (G.keys)
      res.go = async function (i) {
        var nx = G.keys.next || 'ArrowRight', pv = G.keys.prev ||
          { ArrowRight: 'ArrowLeft', ArrowDown: 'ArrowUp', PageDown: 'PageUp' }[nx] || null;
        key(G.keys.first || 'Home');
        await settle({ quietMs: 120, maxMs: 1500 });
        var g = 0, c;
        while ((c = current()) !== i && g++ < res.count * 4) {
          key(c > i && pv ? pv : nx);
          await settle({ quietMs: 120, maxMs: 1500, until: function () { return current() !== c; }, untilMs: 60 });
          if (current() === c) await sleep(250);
        }
      };
    else if (G.scroll)
      res.go = function (i) { mounted()[i].scrollIntoView({ block: 'start', behavior: 'instant' }); };
    else if (G.js)
      res.go = function (i) { return (0, eval)(G.js.replace(/\{i\}/g, i).replace(/\{n\}/g, i + 1)); };
    else
      res.go = null;
    var C = a.current || { visible: true };
    if (C.hash) {
      var re = new RegExp('^' + C.hash.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{n\}|\{i\}/, '(\\d+)') +
          '$'), one = C.hash.indexOf('{n}') >= 0 ? 1 : 0;
      a.currentFn = function () { var m = re.exec(location.hash); return m ? +m[1] - one : 0; };
    }
    else if (C['class'])
      a.currentFn = function () {
        return mounted().findIndex(function (s) { return s.classList.contains(C['class']); });
      };
    else if (C.js) a.currentFn = function () { return (0, eval)(C.js); };
    res.confidence = 'high';
    res.nav = { method: 'adapter:' + Object.keys(G)[0] };
    res.ms = { total: Math.round(now() - t0) };
    return out();
  }
  function slideEl(i) {
    if (res.adapter && res.count !== res.slides.length) return D.querySelector(res.adapter.slides);
    return res.slides[i];
  }
  W.DSFind = {
    adoptNav: adoptNav,
    detect: detect,
    goTo: goTo,
    current: current,
    settle: settle,
    useAdapter: useAdapter,
    slideEl: slideEl,
    version: 'r5-0.1',
    _res: function () { return res; }
  };
})();
