// Opens the editor in the installed browser for the tests.
import { createRequire } from 'module';
import { fileURLToPath, pathToFileURL } from 'url';
import fs from 'fs';
import os from 'os';
import path from 'path';
export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const TMPBASE = path.join(os.tmpdir(), 'lastpixel-tests');
const pw = createRequire(import.meta.url)('playwright');
const BROWSER = { channel: process.platform === 'win32' ? 'msedge' : 'chrome' };
const DS_TEST_INIT = () => { window.__DS_TEST = 1; };

export async function launch(opts = {}) {
  const b = await pw.chromium.launch({ ...BROWSER, headless: true, args: ['--no-sandbox'], ...opts });
  const nc = b.newContext.bind(b);
  b.newContext = async (...a) => {
    const c = await nc(...a);
    if (!process.env.NO_DS_TEST) await c.addInitScript(DS_TEST_INIT);
    return c;
  };
  b.rawNewContext = nc;
  b.newPage = async (...a) => { const c = await b.newContext(...a); return c.newPage(); };
  return b;
}

export async function openEditor(browser, editorPath = path.join(ROOT, 'lastpixel.html'), vp = { width: 1500, height: 900 }) {
  const ctx = await browser.newContext(
    Object.assign({ viewport: { width: vp.width, height: vp.height }, acceptDownloads: true }, vp.touch
        ? { hasTouch: true, isMobile: !!vp.mobile, deviceScaleFactor: vp.dsf || 1 } : {}));
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  const page = await ctx.newPage();
  const errors = [], logs = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('dialog', d => d.accept());
  const writes = [];
  await page.exposeFunction('__fsRead', p => {
    const b = fs.readFileSync(p);
    const st = fs.statSync(p);
    return { b64: b.toString('base64'), mtime: Math.floor(st.mtimeMs), size: st.size };
  });
  await page.exposeFunction('__fsStat', p => {
    const st = fs.statSync(p);
    return { mtime: Math.floor(st.mtimeMs), size: st.size };
  });
  await page.exposeFunction('__fsRemove', p => {
    fs.rmSync(p);
    writes.push('rm:' + p);
    return true;
  });
  await page.exposeFunction('__fsWrite', (p, b64) => {
    fs.writeFileSync(p, Buffer.from(b64, 'base64'));
    writes.push(p);
    return true;
  });
  await page.goto(pathToFileURL(editorPath).href);
  await page.evaluate(() => {
    const b64 = u8 => {
      let s = '';
      for (let i = 0; i < u8.length; i += 32768)
        s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768));
      return btoa(s);
    };
    const fileHandle = (p, name) => ({
      kind: 'file',
      name,
      mock: true,
      async getFile() {
        const r = await window.__fsRead(p);
        const bin = atob(r.b64);
        const u = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
        return new File([u], name, { lastModified: r.mtime });
      },
      async queryPermission() { return 'granted'; },
      async requestPermission() { return 'granted'; },
      async createWritable() {
        const parts = [];
        return { async write(x) { parts.push(x); }, async close() {
          const u = new Uint8Array(await new Blob(parts).arrayBuffer());
          await window.__fsWrite(p, b64(u));
        } };
      },
      async isSameEntry(o) { return o && o.name === name; }
    });
    window.__mkHandle = fileHandle;
    window.__mkDir = (dir, name) => (
      {
        kind: 'directory',
        name,
        async getFileHandle(n) { return fileHandle(dir + '/' + n, n); },
        async removeEntry(n) { return window.__fsRemove(dir + '/' + n); }
      });
  });
  return { ctx, page, errors, writes };
}

export async function openDeck(st, deckPath, { handle = true, dir = null } = {}) {
  const { page } = st;
  if (handle)
    return page.evaluate(async ([p, n, d]) => {
      const r = window.LastPixel.openHandle(window.__mkHandle(p, n));
      const res = await r;
      if (d) window.LastPixel.A.dirHandle = window.__mkDir(d, d.split('/').pop());
      return res;
    }, [deckPath, path.basename(deckPath), dir]);
  await page.evaluate(() => { if (window.LastPixel.A) window.LastPixel.A.ready = false; });
  await page.setInputFiles('#inFile', deckPath);
  await page.waitForFunction(() => window.LastPixel.A.ready === true, null, { timeout: 120000 });
  return page.evaluate(() => ({ slides: window.LastPixel.A.det && window.LastPixel.A.det.count,
    confidence: window.LastPixel.A.det && window.LastPixel.A.det.confidence }));
}

export async function frameBox(page, sel, nth = 0) {
  return page.evaluate(([s, n]) => {
    const D = window.LastPixel, el = D.A.doc.querySelectorAll(s)[n];
    if (!el) return null;
    const r = D.frameToStage(el.getBoundingClientRect()), st = document.getElementById('stage').getBoundingClientRect();
    return {
      x: st.left + r.x,
      y: st.top + r.y,
      w: r.w,
      h: r.h,
      cx: st.left + r.x + r.w / 2,
      cy: st.top + r.y +
        r.h / 2
    };
  }, [sel, nth]);
}

export async function openStandalone(browser, file, vp = { width: 1600, height: 900 }) {
  const ctx = await browser.newContext({ viewport: vp });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto('file://' + file);
  await page.waitForTimeout(600);
  return { ctx, page, errors };
}
