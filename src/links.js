// Finds links between slides.
/** The scripts written in a page, each as [attributes, code]. One pass, however long or broken the page is. */
export function scriptsIn(t) {
  const out = [], open = /<script\b/gi, end = /<\/script(?=[\s/>])/gi;
  while (open.exec(t)) {
    const from = t.indexOf('>', open.lastIndex);
    end.lastIndex = from + 1;
    const e = from < 0 ? null : end.exec(t), to = e ? t.indexOf('>', end.lastIndex) : -1;
    if (to < 0) break;
    out.push([t.slice(open.lastIndex, from), t.slice(from + 1, e.index)]);
    open.lastIndex = to + 1;
  }
  return out;
}

export function findSlideLinks(t, n) {
  const out = [], line = i => t.slice(0, i).split('\n').length, esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let code = '';
  for (const [attrs, js] of scriptsIn(t))
    if (!/\btype\s*=\s*["']?[^"'\s>]*(json|template|plain|html|x-)/i.test(attrs)) code += js + '\n';
  for (const m of t.matchAll(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*')/gi))
    code += m[1].slice(1, -1) + '\n';
  const use = new Map(), ok = (v, base) => /^\d{1,3}$/.test(v) &&
    (base === 1 ? +v >= 1 && +v <= n : base === 0 ? +v < n : +v <= n);
  const navUse = name => {
    if (use.has(name)) return use.get(name);
    const cc = name.replace(/-([a-z])/g, (_, c) => c.toUpperCase()), rd = '(?:dataset\\.' + esc(cc) +
      '\\b|dataset\\[\\s*["\']' + esc(cc) + '["\']\\s*\\]|getAttribute\\(\\s*["\']data-' + esc(name) +
      '["\']\\s*\\)|\\.data\\(\\s*["\']' + esc(cc) + '["\']\\s*\\))';
    let r = 0, base;
    for (const m of code.matchAll(new RegExp(rd, 'g'))) {
      const pre = code.slice(Math.max(0, m.index - 60), m.index),
        post = code.slice(m.index + m[0].length, m.index + m[0].length + 160);
      if (/^[^;{}]*?(textContent|innerText|innerHTML|toFixed|toLocaleString|tween|animate|count)/i.test(post) ||
          /(textContent|innerText|innerHTML)\s*=\s*[^;]*$/.test(pre)) { r = r || -1; continue; }
      const f = /\b([\w$]+)\s*\(\s*(?:\+|~~|Number\(|parseInt\(|parseFloat\()?\s*[\w$.\[\]]*$/.exec(pre);
      if (f && !/^(parseInt|parseFloat|Number|String)$/.test(f[1]) &&
          !/\b(querySelector(All)?|getAttribute|matches|closest|setAttribute)\s*\([^)]*$/.test(pre)) {
            r = 1;
            base = /^\s*(,\s*\d+\s*)?\)?\s*-\s*1\b/.test(post) ? 1 : 0;
            break;
          }
      const v = /\b([\w$]+)\s*=\s*(?:\+|~~|Number\(|parseInt\(|parseFloat\()?\s*[\w$.\[\]]*$/.exec(pre);
      if (v && new RegExp('(?:^|[^\\w$.])(?!(?:if|for|while|switch|return|function)\\b)[\\w$]+\\s*\\(\\s*' +
          esc(v[1]) + '\\b').test(post) &&
          !new RegExp('(textContent|innerHTML|toFixed|toLocaleString)[^;]*\\b' + esc(v[1]) + '\\b').test(post)) {
            r = 1;
            base = new RegExp('\\b' + esc(v[1]) + '\\s*-\\s*1\\b').test(post) ? 1 : 0;
            break;
          }
    }
    use.set(name, [r, base]);
    return use.get(name);
  };
  const hashNav = /location\.hash|hashchange/.test(code) ||
    code.split(';').some(s => s.includes('location.href') && s.includes('#', s.indexOf('location.href')));
  for (const m of t.matchAll(/<[a-z][\w-]*\b[^>]*?\sdata-(goto|go|slide|to|target|page|index)\s*=\s*(["'])(\d{1,3})\2/gi)) {
    const name = m[1].toLowerCase(), [u, base] = navUse(name), tag = m[0];
    if (!ok(m[3], base)) continue;
    if (/^go(to)?$/.test(name) ? u < 0 : u < 1) continue;
    if (/\sclass\s*=\s*["'][^"']*\b(slide|step|page)\b/i.test(tag) && !/^go(to)?$/.test(name)) continue;
    const at = m.index + tag.lastIndexOf('data-');
    out.push({ kind: 'link', text: tag.slice(tag.lastIndexOf('data-')), line: line(at), value: +m[3] });
  }
  for (const m of t.matchAll(/\bhref\s*=\s*(["'])#(\/?(?:slide-?|page-?|s)?)(\d{1,3})\1/gi)) {
    if (!ok(m[3]) || !(hashNav || m[2] === '/')) continue;
    if (new RegExp('\\sid\\s*=\\s*["\']?' + esc(m[2] + m[3]) + '["\'\\s>]').test(t)) continue;
    out.push({ kind: 'link', text: m[0], line: line(m.index), value: +m[3] });
  }
  for (const m of t.matchAll(/>\s*0?(\d{1,3})\s*(?:\/|of)\s*0?(\d{1,3})\s*</g))
    if (+m[2] === n && +m[1] <= n)
      out.push({ kind: 'counter', text: m[0].slice(1, -1).trim(), line: line(m.index) });
  return out.sort((a, b) => a.line - b.line);
}
