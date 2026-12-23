// Makes the build smaller.
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
const ROOT = path.dirname(fileURLToPath(import.meta.url));
export const errCodes = { name: 'parse5-error-codes', setup(b) {
  b.onLoad({ filter: /parse5[\\/]dist[\\/]common[\\/]error-codes\.js$/ },
    () => ({ contents: 'export const ERR = new Proxy({}, { get: (t, k) => k });', loader: 'js' }));
} };
export const enumRev = { name: 'enum-rev', setup(b) {
  b.onLoad({ filter: /parse5[\\/](node_modules[\\/]entities[\\/])?dist[\\/].*\.js$/ },
    a => ({ contents: fs.readFileSync(a.path, 'utf8').replace(/^(\s+)(\w+)\[\2\["(\w+)"\] = (-?\d+)\] = "\3";/gm,
      '$1$2["$3"] = $4;'), loader: 'js' }));
} };
const exportNames = (() => {
  const out = new Set(), walk = d => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const q = path.join(d, f.name);
      if (f.isDirectory())
        walk(q);
      else if (/\.m?js$/.test(f.name)) {
        const t = fs.readFileSync(q, 'utf8');
        for (const m of t.matchAll(/export\s+(?:const|let|var|function\*?|class)\s+([A-Z][A-Z0-9_]+)/g))
          out.add(m[1]);
        for (const m of t.matchAll(/export\s*\{([^}]*)\}/g))
          for (const x of m[1].split(',')) {
            const k = x.trim().split(/\s+as\s+/).pop();
            if (/^[A-Z][A-Z0-9_]+$/.test(k)) out.add(k);
          }
      }
    }
  };
  walk(path.join(ROOT, 'node_modules/parse5/dist'));
  walk(path.join(ROOT, 'node_modules/parse5/node_modules/entities/dist'));
  walk(path.join(ROOT, 'src'));
  return [...out];
})();
export const MANGLE = { mangleProps: /^[A-Z][A-Z0-9_]+$/,
  reserveProps: new RegExp('^(PI|E|LN2|LN10|LOG2E|LOG10E|SQRT1_2|SQRT2|EPSILON|MAX_SAFE_INTEGER|MIN_SAFE_INTEGER|MAX_VALUE|MIN_VALUE|POSITIVE_INFINITY|NEGATIVE_INFINITY|[A-Z]+_NODE|SHOW_[A-Z_]+|FILTER_[A-Z]+|DOM_[A-Z_]+|' +
      exportNames.join('|') + ')$'), mangleQuoted: true };
const DD = path.join(ROOT, 'node_modules/parse5/node_modules/entities/dist/generated/decode-data-html.js');
const ddSrc = await (async () => {
  const { htmlDecodeData: dd } = await import(pathToFileURL(DD).href);
  if (!Array.isArray(dd) || dd.length !== 2) throw new Error('entities decode data changed shape');
  const AL = [...Array(92)].map((x, i) => String.fromCharCode(35 + i)).filter(c => !'\\`$'.includes(c)).join(''),
    B = 40, F = AL.slice(0, B), C = AL.slice(B, 2 * B);
  let enc = '', p = 0;
  for (let k = 0; k < dd[1].length; k++) {
    const c = dd[1].charCodeAt(k);
    let z = c - p;
    p = c;
    z = z < 0 ? -2 * z - 1 : 2 * z;
    const dg = [];
    do { dg.push(z % B); z = Math.floor(z / B); } while (z);
    enc += dg.map((v, i) => (i < dg.length - 1 ? C : F)[v]).join('');
  }
  const dec = 'function(s){var A=' + JSON.stringify(AL.slice(0, 2 * B)) +
    ',o="",p=0,z=0,m=1,i,k;for(k=0;k<s.length;k++){i=A.indexOf(s[k]);if(i>=' + B + '){z+=(i-' + B + ')*m;m*=' + B +
    '}else{z+=i*m;p+=z&1?-(z+1)/2:z/2;o+=String.fromCharCode(p);z=0;m=1}}return o}';
  if (new Function('return (' + dec + ')')()(enc) !== dd[1])
    throw new Error('decode data round trip failed');
  return 'export const htmlDecodeData = [' + JSON.stringify(dd[0]) + ', (' + dec + ')(' + JSON.stringify(enc) + ')];\n';
})();
export const ddPlug = { name: 'decode-data', setup(b) {
  b.onLoad({ filter: /entities[\\/]dist[\\/]generated[\\/]decode-data-html\.js$/ },
    () => ({ contents: ddSrc, loader: 'js' }));
} };
