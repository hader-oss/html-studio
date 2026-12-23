// Finds the strings in JavaScript.
const KW_BEFORE_EXPR = new Set(
  ['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield',
    'await', 'extends']);
const isIdChar = c => (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 36 ||
  c === 95 || c >= 128 || c === 92;

export function jsStrings(src) {
  const out = [], n = src.length, tpl = [];
  let i = 0, brace = 0, prev = null, lastWord = '';
  const parens = [];
  if (src.startsWith('#!')) { while (i < n && src[i] !== '\n') i++; }
  const lineComment = () => {
    while (i < n && src[i] !== '\n' && src[i] !== '\r' && src[i] !== '\u2028' && src[i] !== '\u2029')
      i++;
  };
  const template = () => {
    const s = i;
    while (i < n) {
      const c = src[i];
      if (c === '\\') { i += 2; continue; }
      if (c === '`') {
        if (i > s) out.push({ q: '`', start: s, end: i });
        i++;
        prev = 'v';
        return;
      }
      if (c === '$' && src[i + 1] === '{') {
        if (i > s) out.push({ q: '`', start: s, end: i });
        i += 2;
        tpl.push(brace);
        brace++;
        prev = 'o';
        return;
      }
      i++;
    }
    if (i > s) out.push({ q: '`', start: s, end: Math.min(i, n) });
  };
  while (i < n) {
    const c = src.charCodeAt(i), ch = src[i];
    if (c === 32 || c === 9 || c === 10 || c === 13 || c === 11 || c === 12 || c === 0xA0 || c === 0xFEFF ||
        c === 0x2028 || c === 0x2029) { i++; continue; }
    if (ch === '/' && src[i + 1] === '/') { lineComment(); continue; }
    if (ch === '/' && src[i + 1] === '*') {
      const e = src.indexOf('*/', i + 2);
      i = e < 0 ? n : e + 2;
      continue;
    }
    if (ch === '<' && src.startsWith('<!--', i)) { lineComment(); continue; }
    if (ch === '-' && src.startsWith('-->', i) && prev !== 'v') { lineComment(); continue; }
    if (ch === '"' || ch === "'") {
      const s = i + 1;
      i = s;
      while (i < n && src[i] !== ch) { if (src[i] === '\\') i++; else if (src[i] === '\n') break; i++; }
      out.push({ q: ch, start: s, end: Math.min(i, n) });
      i++;
      prev = 'v';
      continue;
    }
    if (ch === '`') {
      i++;
      template();
      continue;
    }
    if (ch === '/') {
      if (prev === 'v') {
        i++;
        prev = 'o';
        continue;
      }
      i++;
      let cls = false;
      while (i < n) {
        const d = src[i];
        if (d === '\\') { i += 2; continue; }
        if (d === '\n') break;
        if (cls) { if (d === ']') cls = false; } else if (d === '[') cls = true; else if (d === '/') { i++; break; }
        i++;
      }
      while (i < n && isIdChar(src.charCodeAt(i))) i++;
      prev = 'v';
      continue;
    }
    if (isIdChar(c)) {
      const s = i;
      while (i < n && isIdChar(src.charCodeAt(i))) i++;
      const w = src.slice(s, i);
      prev = KW_BEFORE_EXPR.has(w) ? 'o' : 'v';
      lastWord = w;
      continue;
    }
    if (ch === '{') {
      brace++;
      prev = 'o';
      i++;
      continue;
    }
    if (ch === '}') {
      if (tpl.length && tpl[tpl.length - 1] === brace - 1) {
        tpl.pop();
        brace--;
        i++;
        template();
        continue;
      }
      brace--;
      prev = 'v';
      i++;
      continue;
    }
    if (ch === '(') {
      parens.push(/^(if|while|for|with)$/.test(lastWord) && prev !== null);
      lastWord = '';
      prev = 'o';
      i++;
      continue;
    }
    if (ch === ')') {
      prev = parens.pop() ? 'o' : 'v';
      lastWord = '';
      i++;
      continue;
    }
    if (ch === ']') {
      prev = 'v';
      lastWord = '';
      i++;
      continue;
    }
    if ((ch === '+' || ch === '-') && src[i + 1] === ch) { i += 2; continue; }
    prev = 'o';
    lastWord = '';
    i++;
  }
  return out;
}
