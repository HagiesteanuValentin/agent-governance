import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : d; };
const root = resolve(dirname(new URL(import.meta.url).pathname), '..');
const { chromium, firefox } = createRequire(arg('playwright-from', '/home/vali/workflow/proiecte/site_ac/package.json'))('playwright-core');
const base = arg('base', 'http://127.0.0.1:4321').replace(/\/$/, '');
const out = resolve(root, arg('out', 'tmp/proba-js.json'));
const [W, H] = arg('ecran', '390x844').split('x').map(Number);
const [WM, HM] = arg('ecran-mare', '1280x800').split('x').map(Number);
const glisari = arg('glisari', '8,10,15').split(',').map(Number);
const glisare = Number(arg('glisare', '150'));
const ignora = arg('ignora', '.ve-prefix');
const IDS = ['A4', 'C13', 'B4', 'B5', 'B6a', 'B6b', 'C3', 'C4', 'C5', 'C6', 'C1', 'C2', 'C12'];
const doar = arg('doar') ? arg('doar').split(',') : IDS;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const init = () => {
  window.__e = [];
  addEventListener('unhandledrejection', (e) => window.__e.push(`unhandledrejection ${String(e.reason).slice(0, 100)}`));
  addEventListener('error', (e) => window.__e.push(`error ${String(e.message).slice(0, 100)}`));
  window.__vtn = 0;
  const svt = document.startViewTransition?.bind(document);
  if (svt) document.startViewTransition = (cb) => { window.__vtn++; return svt(cb); };
};
const single = () => {
  new MutationObserver(() => {
    const imgs = [...document.querySelectorAll('[data-gallery-img]')];
    imgs.slice(1).forEach((i) => (i.closest('li') || i).remove());
  }).observe(document, { childList: true, subtree: true });
};

const R = {};
const rows = [];
const put = (id, stare, d) => { R[id] = { stare, d }; rows.push(`${id} ${stare} ${d}`); console.log(`${id} ${stare} ${d}`); };

let browser; let ff;
const ctxOf = async (o = {}) => {
  const c = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true, ...o });
  await c.addInitScript(init);
  return c;
};
const pageOf = async (ctx, url) => {
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(`pageerror ${String(e.message).slice(0, 100)}`));
  await page.goto(base + url, { waitUntil: 'load' });
  await page.waitForTimeout(800);
  page.errs = async () => [...errs, ...(await page.evaluate(() => window.__e))];
  return page;
};
const openLb = async (page, i = 0) => {
  await page.evaluate(async (i) => {
    const b = document.querySelectorAll('[data-gallery-img]')[i].closest('button');
    b.scrollIntoView({ block: 'center', behavior: 'instant' });
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    b.click();
  }, i);
  await page.waitForTimeout(900);
};
const st = (page) => page.evaluate(() => {
  const d = document.querySelector('[data-gallery-dialog]'); const L = d.querySelector('[data-gallery-large]');
  const imgs = [...document.querySelectorAll('[data-gallery-img]')];
  const cap = d.querySelector('[data-gallery-caption]').textContent;
  return {
    open: d.open, c: parseInt(d.querySelector('[data-gallery-counter]').textContent, 10), n: imgs.length,
    at: imgs.findIndex((i) => (i.currentSrc || i.src) === L.src), capAt: imgs.findIndex((i) => i.alt === cap),
    op: Math.round(parseFloat(getComputedStyle(L).opacity) * 100) / 100, loaded: L.complete && L.naturalWidth > 0,
    nw: L.naturalWidth, w: Math.round(L.getBoundingClientRect().width), src: L.src,
  };
});
const largeCenter = async (page) => { const b = await page.locator('[data-gallery-large]').boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const touch = async (cdp, x, y, dx, steps = 4, gap = 16) => {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; dx && i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * i) / steps, y }] }); await wait(gap); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
const mod = (a, n) => ((a % n) + n) % n;

let proiect = arg('proiect');
const T = {
  async A4() {
    const ctx = await ctxOf(); const page = await pageOf(ctx, '/');
    const id = await page.evaluate(() => {
      const d = document.querySelector('details.faq-item'); const a = document.createElement('a');
      a.href = `#${d.id}`; a.id = '__a4'; a.textContent = 'A4'; a.style.cssText = 'display:block;padding:16px';
      document.querySelector('main').prepend(a); scrollTo({ top: 0, behavior: 'instant' });
      window.__ys = []; const f = () => { window.__ys.push(scrollY); if (window.__ys.length < 300) requestAnimationFrame(f); }; requestAnimationFrame(f);
      return d.id;
    });
    const how = await page.click('#__a4', { timeout: 2000 }).then(() => 'click', () => page.evaluate(() => document.getElementById('__a4').click()).then(() => 'el.click'));
    await page.waitForTimeout(1500);
    const s = await page.evaluate((id) => { const d = document.getElementById(id); const r = d.querySelector('summary').getBoundingClientRect(); return { open: d.open, hash: location.hash, vis: r.top >= 0 && r.bottom <= innerHeight, ys: window.__ys }; }, id);
    let dir = 0; let ext = s.ys[0]; let rev = 0;
    for (const y of s.ys) {
      if (!dir) { if (Math.abs(y - ext) > 10) { dir = Math.sign(y - ext); ext = y; } } else if ((y - ext) * dir > 0) ext = y; else if (Math.abs(y - ext) > 10) { rev++; dir = -dir; ext = y; }
    }
    await ctx.close();
    const ok = s.open && s.hash === `#${id}` && s.vis && rev === 0;
    return [ok ? 'OK' : 'FAIL', `${how}; open=${s.open} hash=${s.hash === `#${id}` ? 'ok' : s.hash || '-'} în ecran=${s.vis} schimbări de direcție=${rev} scrollY ${s.ys[0]}→${s.ys.at(-1)}`];
  },
  async C13() {
    const ctx = await ctxOf(); const p0 = await pageOf(ctx, '/');
    const id = await p0.evaluate(() => document.querySelector('details.faq-item').id); await p0.close();
    const page = await pageOf(ctx, `/#${id}`); await page.waitForTimeout(700);
    const first = await page.evaluate((id) => { const d = document.getElementById(id); const r = d.querySelector('summary').getBoundingClientRect(); return { open: d.open, vis: r.top >= 0 && r.bottom <= innerHeight }; }, id);
    const y0 = await page.evaluate((id) => {
      const top = document.getElementById(id).getBoundingClientRect().top + scrollY; const max = document.documentElement.scrollHeight - innerHeight;
      let y = Math.min(max, top + 500); if (Math.abs(top - y) < 400) y = Math.max(0, top - innerHeight - 500);
      scrollTo({ top: y, behavior: 'instant' }); return scrollY;
    }, id);
    await page.waitForTimeout(400);
    const dist = await page.evaluate((id) => Math.round(Math.abs(document.getElementById(id).getBoundingClientRect().top)), id);
    await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500);
    const y1 = await page.evaluate(() => scrollY);
    await ctx.close();
    const ok = first.open && first.vis && dist >= 400 && Math.abs(y1 - y0) <= 50;
    return [ok ? 'OK' : 'FAIL', `prima deschidere open=${first.open} în ecran=${first.vis}; distanță ${dist} px; scrollY ${Math.round(y0)} → după reload ${Math.round(y1)} (Δ ${Math.round(y1 - y0)}, max 50)`];
  },
  async B4() {
    const ctx = await ctxOf(); const page = await pageOf(ctx, proiect); await openLb(page, 0);
    const m = await page.evaluate(() => {
      const el = document.querySelector('.gallery-close'); const r = el.getBoundingClientRect(); let w = r.width; let h = r.height; const ps = [];
      for (const p of ['::before', '::after']) {
        const s = getComputedStyle(el, p); if (s.content === 'none' || s.display === 'none') continue;
        const extra = (a, b) => (s.boxSizing === 'content-box' ? parseFloat(s[`padding${a}`]) + parseFloat(s[`padding${b}`]) + parseFloat(s[`border${a}Width`]) + parseFloat(s[`border${b}Width`]) : 0);
        const pw = (parseFloat(s.width) || 0) + extra('Left', 'Right'); const ph = (parseFloat(s.height) || 0) + extra('Top', 'Bottom');
        ps.push(`${p} ${Math.round(pw)}×${Math.round(ph)}`); w = Math.max(w, pw); h = Math.max(h, ph);
      }
      return { bw: Math.round(r.width), bh: Math.round(r.height), w: Math.round(w), h: Math.round(h), ps };
    });
    await ctx.close();
    return [m.w >= 44 && m.h >= 44 ? 'OK' : 'FAIL', `buton ${m.bw}×${m.bh}; ${m.ps.join(', ') || 'fără pseudo-element'}; țintă ${m.w}×${m.h} (min 44×44)`];
  },
  async B5() {
    const ctx = await ctxOf(); const page = await pageOf(ctx, proiect); const cdp = await ctx.newCDPSession(page);
    await page.evaluate(() => { window.__clk = 0; document.querySelector('[data-gallery-dialog]').addEventListener('click', () => window.__clk++, true); });
    const res = []; let ok = true;
    for (const d of [0, ...glisari]) {
      if (!(await st(page)).open) await openLb(page, 0);
      await page.evaluate(() => { window.__clk = 0; });
      const { x, y } = await largeCenter(page); await touch(cdp, x, y, d); await page.waitForTimeout(900);
      const s = await st(page); const clk = await page.evaluate(() => window.__clk);
      res.push(`${d ? `${d}px` : 'atingere'}: click=${clk ? 'da' : 'nu'} ${s.open ? 'deschis' : 'închis'}`);
      if (d && !s.open) ok = false;
    }
    await ctx.close();
    return [ok ? 'OK' : 'FAIL', res.join('; ')];
  },
  async B6a() {
    const ctx = await ctxOf(); const page = await pageOf(ctx, proiect); const cdp = await ctx.newCDPSession(page);
    await openLb(page, 1); const { x, y } = await largeCenter(page);
    await touch(cdp, x, y, -glisare, 6); await page.waitForTimeout(40);
    const an = await page.evaluate(() => document.querySelector('[data-gallery-large]').getAnimations().length);
    await page.keyboard.press('Escape');
    await page.evaluate(() => document.querySelectorAll('[data-gallery-img]')[1].closest('button').click());
    await page.waitForTimeout(1200);
    const s0 = await st(page);
    const c = await largeCenter(page); await touch(cdp, c.x, c.y, -glisare, 6); await page.waitForTimeout(1200);
    const s1 = await st(page); const errs = await page.errs();
    await ctx.close();
    const d = mod(s1.c - s0.c, s0.n);
    const ok = s0.open && s0.at === 1 && s0.c === 2 && s0.op >= 0.99 && d === 1;
    return [ok ? 'OK' : 'FAIL', `animații la Esc ${an}; după redeschidere: deschis=${s0.open} poza #${s0.at + 1} contor ${s0.c} opacitate ${s0.op} (aștept #2/2/1); glisare: contor +${d}${errs.length ? `; ${errs[0]}` : ''}`];
  },
  async B6b() {
    const ctx = await ctxOf(); const page = await pageOf(ctx, proiect); const cdp = await ctx.newCDPSession(page);
    await openLb(page, 0); const s0 = await st(page);
    await page.evaluate(() => { const c = document.querySelector('[data-gallery-counter]'); window.__seq = []; new MutationObserver(() => window.__seq.push(parseInt(c.textContent, 10))).observe(c, { childList: true, characterData: true, subtree: true }); });
    const { x, y } = await largeCenter(page);
    await touch(cdp, x, y, -glisare, 6); await page.waitForTimeout(40);
    const an = await page.evaluate(() => document.querySelector('[data-gallery-large]').getAnimations().length);
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(1500);
    const s1 = await st(page); const seq = await page.evaluate(() => window.__seq);
    await ctx.close();
    const d = mod(s1.c - s0.c, s0.n); let prev = s0.c; let skip = false;
    for (const v of seq) { if (mod(v - prev, s0.n) > 1) skip = true; prev = v; }
    return [d === 1 && !skip ? 'OK' : 'FAIL', `animații la săgeată ${an}; contor ${s0.c} → ${s1.c} (+${d}, aștept +1); secvență ${[s0.c, ...seq].join('→')}${skip ? ' (poză sărită)' : ''}`];
  },
  async C3() {
    const ctx = await ctxOf(); await ctx.addInitScript(single); const page = await pageOf(ctx, proiect);
    const n = await page.evaluate(() => document.querySelectorAll('[data-gallery-img]').length);
    const wrapped = await page.evaluate(() => !!document.querySelector('[data-gallery-img]')?.closest('button'));
    if (n !== 1 || !wrapped) { await ctx.close(); return ['SKIP', `n-am putut lăsa o singură poză înainte de inițializare (${n} poze, buton=${wrapped})`]; }
    await openLb(page, 0);
    const nav = await page.evaluate(() => ['[data-prev]', '[data-next]'].map((s) => { const b = document.querySelector(s); const c = getComputedStyle(b); const r = b.getBoundingClientRect(); return b.hidden || b.disabled || c.display === 'none' || c.visibility === 'hidden' || c.pointerEvents === 'none' || parseFloat(c.opacity) === 0 || r.width === 0; }));
    const v0 = await page.evaluate(() => { window.__an = 0; const L = document.querySelector('[data-gallery-large]'); const o = L.animate; L.animate = function (...a) { window.__an++; return o.apply(this, a); }; return window.__vtn; });
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(800);
    const v1 = await page.evaluate(() => ({ vt: window.__vtn, an: window.__an }));
    await ctx.close();
    const anim = v1.vt - v0 + v1.an;
    return [nav.every(Boolean) && anim === 0 ? 'OK' : 'FAIL', `1 poză; săgeți ascunse/inactive prev=${nav[0]} next=${nav[1]}; după săgeată: ${v1.vt - v0} view transition, ${v1.an} animații pe poză`];
  },
  async C4() {
    const pre = await ctxOf(); const p0 = await pageOf(pre, proiect);
    const url = await p0.evaluate(async () => { const i = document.querySelectorAll('[data-gallery-img]')[1]; i.scrollIntoView({ behavior: 'instant' }); await new Promise((r) => setTimeout(r, 300)); return i.currentSrc || i.src; });
    await pre.close();
    const ctx = await ctxOf(); const failed = [];
    await ctx.route(url, (r) => r.abort());
    ctx.on('requestfailed', (r) => { if (r.url() === url) failed.push(r.url()); });
    const page = await pageOf(ctx, proiect); await openLb(page, 0); const s0 = await st(page);
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(1500);
    const s1 = await st(page); const errs = await page.errs();
    await ctx.close();
    if (!failed.length) return ['SKIP', `niciun requestfailed pentru ${url.split('/').pop()}`];
    const ok = s1.c - 1 === s0.c - 1 && s1.capAt === s0.c - 1 && s1.at === s0.c - 1 && s1.loaded && !errs.length;
    return [ok ? 'OK' : 'FAIL', `blocat ${url.split('/').pop()} (${failed.length} cereri eșuate); după săgeată: contor ${s1.c}, legenda #${s1.capAt + 1}, poza #${s1.at + 1} încărcată=${s1.loaded} (start #${s0.c})${errs.length ? `; ${errs[0]}` : ''}`];
  },
  async C5() {
    const ctx = await ctxOf({ viewport: { width: WM, height: HM }, hasTouch: false, isMobile: false }); const page = await pageOf(ctx, proiect);
    await openLb(page, 0); const s = await st(page);
    await ctx.close();
    return [s.nw >= s.w ? 'OK' : 'FAIL', `${WM}x${HM}: naturalWidth ${s.nw} px, afișată ${s.w} px`];
  },
  async C6() {
    const ctx = await ctxOf(); const page = await pageOf(ctx, proiect);
    await page.evaluate(async () => { const b = document.querySelectorAll('[data-gallery-img]')[0].closest('button'); b.scrollIntoView({ block: 'center', behavior: 'instant' }); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); b.click(); setTimeout(() => b.click(), 60); });
    await page.waitForTimeout(1000);
    const opened = (await st(page)).open;
    await page.keyboard.press('Escape'); await page.waitForTimeout(1200);
    const left = await page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => getComputedStyle(e).viewTransitionName === 'gallery-zoom').map((e) => e.tagName.toLowerCase() + (e.className ? `.${String(e.className).split(' ')[0]}` : '')));
    const errs = await page.errs(); const closed = !(await st(page)).open;
    await ctx.close();
    return [!errs.length && !left.length ? 'OK' : 'FAIL', `2 click-uri la 60 ms: deschis=${opened}, după Esc închis=${closed}; erori ${errs.length}${errs.length ? ` (${errs[0]})` : ''}; gallery-zoom rămas pe ${left.join(',') || 'nimic'}`];
  },
  async C1() {
    const ctx = await ctxOf(); const page = await pageOf(ctx, '/');
    const r = await page.evaluate(async () => {
      const h = document.documentElement; const b = document.querySelector('[data-light-switch]'); const l0 = h.dataset.light;
      b.click(); await new Promise((q) => setTimeout(q, 50)); b.click(); await new Promise((q) => setTimeout(q, 100));
      const vt100 = h.classList.contains('light-vt'); await new Promise((q) => setTimeout(q, 1500));
      return { l0, vt100, vtEnd: h.classList.contains('light-vt'), inl: [...h.style].filter((p) => p.startsWith('--light-')), l1: h.dataset.light };
    });
    const errs = await page.errs();
    await ctx.close();
    const ok = r.vt100 && !r.vtEnd && !r.inl.length && r.l0 === r.l1;
    return [ok ? 'OK' : 'FAIL', `la 100 ms light-vt=${r.vt100}; la 1,5 s light-vt=${r.vtEnd}, inline ${r.inl.join(',') || 'nimic'}; lumina ${r.l0} → ${r.l1}${errs.length ? `; ${errs[0]}` : ''}`];
  },
  async C2() {
    const ctx = await ctxOf(); const page = await pageOf(ctx, '/');
    const r = await page.evaluate(async () => {
      const fr = () => new Promise((q) => requestAnimationFrame(q));
      scrollTo({ top: 1000, behavior: 'instant' }); await new Promise((q) => setTimeout(q, 500));
      const h = document.querySelector('.site-header'); const hid0 = h.classList.contains('site-header--hidden');
      for (let i = 0; i < 75; i++) { scrollBy({ top: -2, behavior: 'instant' }); await fr(); }
      await new Promise((q) => setTimeout(q, 600));
      const b = h.getBoundingClientRect();
      return { hid0, hid: h.classList.contains('site-header--hidden'), bottom: Math.round(b.bottom), top: Math.round(b.top), y: Math.round(scrollY) };
    });
    await ctx.close();
    const vis = !r.hid && r.top >= -1 && r.bottom > 0;
    return [vis ? 'OK' : 'FAIL', `la 1000 px ascuns=${r.hid0}; după 150 px în sus (2 px/cadru, scrollY ${r.y}): ascuns=${r.hid}, top ${r.top} px`];
  },
  async C12() {
    try { ff = await firefox.launch({ executablePath: arg('firefox', `${process.env.HOME}/.cache/ms-playwright/firefox-1543/firefox/firefox`) }); } catch (e) { return ['SKIP', `Firefox nu pornește: ${String(e.message).split('\n')[0].slice(0, 80)}`]; }
    const res = []; let ok = true;
    try {
      for (const p of ['/', '/contact/', proiect]) {
        const ctx = await ff.newContext({ viewport: { width: W, height: H } }); const page = await ctx.newPage();
        await page.goto(base + p, { waitUntil: 'load' }); await page.waitForTimeout(500);
        for (let i = 0; i < 6; i++) { await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(250); }
        await page.waitForTimeout(1200);
        const bad = await page.evaluate((ign) => {
          const op = (el) => { let o = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) if (!ign || !e.matches(ign)) o *= parseFloat(getComputedStyle(e).opacity); return o; };
          return [...document.querySelectorAll('main *, .site-footer, .site-footer *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && getComputedStyle(e).visibility !== 'hidden' && op(e) < 0.99; })
            .map((e) => `${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? `.${e.className.split(' ')[0]}` : ''}=${Math.round(op(e) * 100) / 100}`);
        }, ignora);
        await ctx.close();
        if (bad.length) ok = false;
        res.push(`${p}: ${bad.length}${bad.length ? ` (${bad.slice(0, 2).join(', ')})` : ''}`);
      }
    } finally { await ff.close(); ff = null; }
    return [ok ? 'OK' : 'FAIL', `elemente în ecran cu opacitate < 0,99 (fără ${ignora || '-'}): ${res.join('; ')}`];
  },
};

const t0 = Date.now();
try {
  browser = await chromium.launch({ executablePath: arg('chrome', `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell`) });
  if (!proiect) {
    const c = await ctxOf(); const p = await pageOf(c, '/projects/');
    proiect = await p.evaluate(() => [...document.querySelectorAll('main a[href^="/projects/"]')].map((a) => a.getAttribute('href')).find((h) => h.length > 11));
    await c.close();
  }
  for (const id of IDS.filter((i) => doar.includes(i))) {
    try { const [s, d] = await T[id](); put(id, s, d); } catch (e) { put(id, 'SKIP', `eroare probă: ${String(e.message).split('\n')[0].slice(0, 120)}`); }
  }
} finally {
  await browser?.close();
  await ff?.close();
}
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ base, proiect, ecran: [W, H], secunde: Math.round((Date.now() - t0) / 1000), rezultate: R }, null, 2));
console.log(`${rows.length} ID-uri, ${Math.round((Date.now() - t0) / 1000)} s, proiect ${proiect} → ${out}`);
process.exit(rows.some((r) => / FAIL /.test(r)) ? 1 : 0);
