// Builds lastpixel.html and both skills.
import { build, transform } from 'esbuild';
import { errCodes, enumRev, ddPlug, MANGLE } from './build-size.mjs';
import * as acorn from 'acorn';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const ROOT = path.dirname(fileURLToPath(import.meta.url)) , OUT = ROOT;
const CHUNK_MAX = +(process.env.CHUNK_MAX || 92000);
fs.rmSync(path.join(OUT, 'skill'), { recursive: true, force: true });
for (const d of ['skill/lastpixel/assets', 'skill/lastpixel/scripts'])
  fs.mkdirSync(path.join(OUT, d), { recursive: true });

function skillVariant(src, target) {
  const out = [];
  let only = null;
  for (const l of src.split('\n')) {
    const m = /^<!-- only:(\w+) -->$/.exec(l);
    if (m) { only = m[1]; continue; }
    if (l === '<!-- end -->') { only = null; continue; }
    if (!only || only === target) out.push(l);
  }
  return out.join('\n').replace(/\{\{VERSION\}\}/g, VER).replace(/\{\{SKILL_DIR\}\}/g, target === 'claude'
      ? '${CLAUDE_SKILL_DIR}' : '<skill folder>');
}

const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')), VER = 'v' +
  PKG.version.replace(/\.0$/, '');
const skillSrc = fs.readFileSync(path.join(ROOT, 'src/skill/SKILL.md'), 'utf8');
fs.writeFileSync(path.join(OUT, 'skill/lastpixel/SKILL.md'), skillVariant(skillSrc, 'claude'));
fs.copyFileSync(path.join(ROOT, 'src/skill/assemble.py'), path.join(OUT, 'skill/lastpixel/scripts/assemble.py'));
fs.copyFileSync(path.join(ROOT, 'src/skill/LICENSE'), path.join(OUT, 'skill/lastpixel/LICENSE'));

const finder = (await transform(fs.readFileSync(path.join(ROOT, 'src/ds-find.js'), 'utf8'),
  { minify: true, target: 'chrome110' })).code;
fs.writeFileSync(path.join(ROOT, 'src/ds-find.min.js'), 'export default ' + JSON.stringify(finder) + ';\n');

const r = await build({
  entryPoints: [path.join(ROOT, 'src/lastpixel.js')],
  bundle: true,
  format: 'esm',
  minify: true,
  define: { __VERSION__: JSON.stringify(VER) },
  write: false,
  target: 'chrome110',
  legalComments: 'none',
  charset: 'ascii',
  metafile: true,
  plugins: [errCodes, ddPlug, enumRev],
  ...(process.env.NO_MANGLE ? {} : MANGLE)
});
let code = r.outputFiles[0].text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, c => '\\x' +
    c.charCodeAt(0).toString(16).padStart(2, '0'));
const ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'module' });
const stmts = ast.body.filter(n => !/^Export/.test(n.type)).map(n => code.slice(n.start, n.end));
const names = [];
for (const n of ast.body) {
  if (n.type === 'VariableDeclaration')
    for (const d of n.declarations) {
      const walk = p => {
        if (!p) return;
        if (p.type === 'Identifier')
          names.push(p.name);
        else if (p.type === 'ObjectPattern')
          p.properties.forEach(q => walk(q.value || q.argument));
        else if (p.type === 'ArrayPattern')
          p.elements.forEach(walk);
        else if (p.type === 'RestElement')
          walk(p.argument);
        else if (p.type === 'AssignmentPattern') walk(p.left);
      };
      walk(d.id);
    }
  else if ((n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration') && n.id)
    names.push(n.id.name);
}
let globals = null;
try {
  const pw = createRequire(import.meta.url)('playwright');
  const b = await pw.chromium.launch(
    { ...(fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' }
        : { channel: 'msedge' }), headless: true });
  const pg = await b.newPage();
  globals = await pg.evaluate(() => {
    const s = new Set();
    for (let o = window; o; o = Object.getPrototypeOf(o))
      Object.getOwnPropertyNames(o).forEach(k => s.add(k));
    return [...s];
  });
  await b.close();
} catch (e) { console.warn('WARN: could not read window globals from Chrome:', e.message); }
const clash = globals ? names.filter(n => globals.includes(n)) : [];
if (clash.length) {
  console.error('Top-level names collide with window properties:', clash);
  process.exit(1);
}

const chunks = [];
let cur = '';
for (const s of stmts) {
  if (s.length > CHUNK_MAX) {
    console.error('A single top-level statement is ' + s.length + ' bytes, over the chunk limit');
    process.exit(1);
  }
  if (cur.length + s.length + 1 > CHUNK_MAX) { chunks.push(cur); cur = ''; }
  cur += s + (/[;}]$/.test(s) ? '\n' : ';\n');
}
if (cur) chunks.push(cur);
const header = i => '"use strict";\n// LastPixel ' + VER + ' (MIT) ' + (i + 1) + '/' + chunks.length +
  ', LICENSES.txt\n';
const pkgDirs = [...new Set(Object.keys(r.metafile.inputs).filter(f => f.includes('node_modules/')).map(f => {
  const i = f.lastIndexOf('node_modules/');
  const rest = f.slice(i + 13).split('/');
  return f.slice(0, i + 13) + (rest[0].startsWith('@') ? rest[0] + '/' + rest[1] : rest[0]);
}))].sort();
const licParts = ['LastPixel ' + VER +
    '. Its own code (editor, patcher, mover, slide finder, colour panel) is under the MIT License below. Then the third-party code in lastpixel.html and lastpixel-N.js, and the full licence text of each.',
  '', '='.repeat(32), 'LastPixel (MIT)', '='.repeat(32),
  fs.readFileSync(path.join(ROOT, 'src/skill/LICENSE'), 'utf8').trim(), ''];
const licInfo = [];
for (const d of pkgDirs) {
  const pj = JSON.parse(fs.readFileSync(path.join(ROOT, d, 'package.json'), 'utf8'));
  const lf = fs.readdirSync(path.join(ROOT, d)).find(f => /^licen[cs]e(\.(md|txt))?$/i.test(f));
  if (!lf) { console.error('No LICENSE file in ' + d); process.exit(1); }
  const repo = typeof pj.repository === 'string' ? pj.repository : pj.repository && pj.repository.url || '';
  licParts.push('='.repeat(32), pj.name + ' ' + pj.version + ' (' + pj.license + ')' +
      (repo ? ', ' + repo.replace(/^git\+/, '') : ''), '='.repeat(32),
    fs.readFileSync(path.join(ROOT, d, lf), 'utf8').trim(), '');
  licInfo.push({ name: pj.name, version: pj.version, license: pj.license, dir: d });
}
{
  const fi = {
    name: '@fontsource-variable/inter (the Inter typeface by Rasmus Andersson, cut to ASCII and weights 400 to 650)',
    version: '5.3.2',
    license: 'OFL-1.1',
    dir: 'src/fonts'
  };
  licParts.push('='.repeat(32), fi.name + ' ' + fi.version + ' (' + fi.license +
      '), https://github.com/rsms/inter', '='.repeat(32),
    fs.readFileSync(path.join(ROOT, 'src/fonts/Inter-OFL.txt'), 'utf8').trim(), '');
  licInfo.push(fi);
}
const RULE = /^[-=]{8,}$/, licText = licParts.join('\n').split('\n').reduce((a, l) => {
  const p = a.length - 1;
  if (p >= 0 && a[p].length > 39 && l && !RULE.test(l) && !RULE.test(a[p]))
    a[p] += ' ' + l;
  else
    a.push(l);
  return a;
}, []).join('\n');
const licBlock = '<script type="text/plain" id="dsLicenses">\nLICENSES.txt (non-ASCII letters are written as \\uXXXX)\n' +
  licText.replace(/[^\x00-\x7e]/g, c => '\\u' +
      c.charCodeAt(0).toString(16).padStart(4, '0')).replace(/<\/script/gi, '<\\/script').replace(/<!--/g,
        '<\\!--') + '\n</script>';
const css = fs.readFileSync(path.join(ROOT, 'src/lastpixel.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g,
  '').replace(/\s*\n\s*/g, '');
const shell = fs.readFileSync(path.join(ROOT, 'src/shell.html'), 'utf8').replace(/\n\s+</g,
  '\n<').replace('/*CSS*/', () => css);
const safe = s => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const fontCss = '/* Inter, SIL Open Font License 1.1, see LICENSES.txt */\n@font-face{font-family:"Inter";font-style:normal;font-weight:400 650;font-display:swap;src:url(data:font/woff2;base64,' +
  fs.readFileSync(path.join(ROOT, 'src/fonts/inter-latin-ascii-wght400-650.woff2')).toString('base64') +
  ') format("woff2")}\n';
const single = shell.replace('<!--FONT-->', () => '<style>' + fontCss + '</style>').replace('<!--SCRIPTS-->',
  () => chunks.map((c, i) => '<script>' + safe(header(i) + c) + '</script>').join('\n')).replace('<!--LICENSES-->',
    () => licBlock);
fs.writeFileSync(path.join(OUT, 'lastpixel.html'), single);
const A = path.join(OUT, 'skill/lastpixel/assets');
chunks.forEach((c, i) => fs.writeFileSync(path.join(A, 'lastpixel-' + (i + 1) + '.js'), header(i) + c));
fs.writeFileSync(path.join(A, 'lastpixel-font.css'), fontCss);
fs.writeFileSync(path.join(A, 'lastpixel.html'),
  shell.replace('<!--FONT-->', '<link rel="stylesheet" href="lastpixel-font.css">').replace('<!--SCRIPTS-->',
    () => chunks.map((c, i) => '<script src="lastpixel-' + (i + 1) + '.js"></script>').join('\n')));
fs.writeFileSync(path.join(A, 'LICENSES.txt'),
  licText.replace(/[^\x00-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')));
const nonAscii = f => {
  const t = fs.readFileSync(f, 'latin1');
  for (let i = 0; i < t.length; i++) if (t.charCodeAt(i) > 127) return i;
  return -1;
};
const codeFiles = [path.join(OUT, 'lastpixel.html'),
  ...fs.readdirSync(A).filter(f => /\.(js|html|css)$/.test(f)).map(f => path.join(A, f))];
const notAscii = codeFiles.map(f => [path.relative(OUT, f).replace(/\\/g, '/'), nonAscii(f)]).filter(x => x[1] >= 0);
if (notAscii.length) {
  console.error('Non-ASCII bytes in generated code:', notAscii);
  process.exit(1);
}
const byPkg = {};
for (const [f, v] of Object.entries(r.metafile.outputs[Object.keys(r.metafile.outputs)[0]].inputs)) {
  const k = f.includes('node_modules/') ? f.split('node_modules/')[1].split('/')[0] : 'own:' + path.basename(f);
  byPkg[k] = (byPkg[k] || 0) + v.bytesInOutput;
}
const info = {
  version: PKG.version,
  fontCssBytes: Buffer.byteLength(fontCss),
  licences: licInfo,
  asciiOnly: codeFiles.map(f => path.relative(OUT, f).replace(/\\/g, '/')),
  bundleBytes: code.length,
  topLevelStatements: stmts.length,
  topLevelNames: names.length,
  windowGlobalsChecked: globals ? globals.length : 0,
  collisions: clash,
  chunks: chunks.map((c, i) => ({ file: 'lastpixel-' + (i + 1) + '.js', bytes: Buffer.byteLength(header(i) + c) })),
  singleFileBytes: Buffer.byteLength(single),
  byInput: byPkg
};
const skillFiles = [];
(function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory())
      walk(p);
    else
      skillFiles.push({ file: path.relative(path.join(OUT, 'skill'), p), bytes: fs.statSync(p).size });
  }
})(path.join(OUT, 'skill'));
info.skill = {
  files: skillFiles,
  totalBytes: skillFiles.reduce((s, f) => s + f.bytes, 0),
  largest: Math.max(...skillFiles.map(f => f.bytes)),
  limitPerFile: 100000,
  limitTotal: 1000000,
  folderNamedDist: skillFiles.some(f => f.file.split(path.sep).includes('dist'))
};
info.skill.withinLimits = info.skill.largest <= info.skill.limitPerFile &&
  info.skill.totalBytes <= info.skill.limitTotal && !info.skill.folderNamedDist;
if (!info.skill.withinLimits) {
  console.error('The skill is over the size limits (100 KB a file, 1 MB in all):', info.skill);
  process.exit(1);
}
const CX = path.join(OUT, 'skill-codex/lastpixel');
fs.rmSync(path.join(OUT, 'skill-codex'), { recursive: true, force: true });
fs.cpSync(path.join(OUT, 'skill/lastpixel'), CX, { recursive: true });
fs.writeFileSync(path.join(CX, 'SKILL.md'), skillVariant(skillSrc, 'codex'));
fs.mkdirSync(path.join(CX, 'agents'), { recursive: true });
fs.writeFileSync(path.join(CX, 'agents/openai.yaml'),
  'interface:\n  display_name: "LastPixel"\n  short_description: "Edit a single-file HTML deck by clicking; apply the bigger edits it hands over"\npolicy:\n  allow_implicit_invocation: true\n');
info.skillCodex = { files: fs.readdirSync(CX, { recursive: true }).length,
  skillMdBytes: fs.statSync(path.join(CX, 'SKILL.md')).size };
fs.writeFileSync(path.join(OUT, 'build-info.json'), JSON.stringify(info, null, 1));
console.log(JSON.stringify(info, null, 1));
