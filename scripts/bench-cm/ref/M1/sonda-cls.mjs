// Usage and flags: scripts/SCRIPTS.md, rândul «sonda-cls.mjs» din tabel; cauzele în PATTERNS «Fonturi»
import { createRequire } from 'node:module';
import { join, relative, sep } from 'node:path';
import { readdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire('/home/vali/workflow/proiecte/site_ac/package.json')('playwright-core');

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const flag = (k) => argv.includes(`--${k}`);
const base = arg('base', 'http://127.0.0.1:4332');
const widths = arg('widths', '390,1200').split(',').map(Number);
const exe = arg('chrome', join(process.env.HOME, '.cache/ms-playwright/chromium-1243/chrome-linux64/chrome'));
const fontDelay = Number(arg('font-delay', '0'));
const fontAbort = flag('font-abort');
const android = flag('android');
const nojs = flag('nojs');
const jsonOut = arg('json', '');

function rute(dir) {
  const out = [];
  const umbla = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) { if (relative(dir, p) !== 'admin') umbla(p); }
      else if (e.name === 'index.html') out.push('/' + relative(dir, d).split(sep).filter(Boolean).map((s) => s + '/').join(''));
    }
  };
  umbla(dir);
  return [...out.sort(), '/404/'];
}
const paths = flag('all') ? rute(arg('dist', 'dist')) : arg('paths', '/,/404/,/journal/,/stay/').split(',');

const DESKTOP_LOCAL = /local\(["']?(Arial|Liberation ?Sans|Times New Roman|Liberation ?Serif)[^)]*\)/g;

const masoara = () => {
  window.__shifts = [];
  window.__fontsDone = null;
  const descrie = (n) => {
    const el = n?.nodeType === 3 ? n.parentElement : n;
    if (!el) return '?';
    const cls = typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
    return `${el.tagName?.toLowerCase()}${cls}${n?.nodeType === 3 ? '#text' : ''} «${(el.textContent || '').trim().slice(0, 28)}»`;
  };
  const dr = (r) => r && `${Math.round(r.x * 10) / 10},${Math.round(r.y * 10) / 10} ${Math.round(r.width * 10) / 10}x${Math.round(r.height * 10) / 10}`;
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) {
      if (e.hadRecentInput) continue;
      window.__shifts.push({
        value: e.value, t: Math.round(e.startTime),
        surse: (e.sources ?? []).map((s) => ({ el: descrie(s.node), inainte: dr(s.previousRect), dupa: dr(s.currentRect) })),
      });
    }
  }).observe({ type: 'layout-shift', buffered: true });
  document.fonts?.addEventListener('loadingdone', () => { window.__fontsDone = Math.round(performance.now()); });
  window.__snap = () => [...document.body.querySelectorAll('*')].map((el) => {
    const r = el.getBoundingClientRect();
    const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    return { x: r.x, y: r.y, w: r.width, h: r.height, text, bloc: getComputedStyle(el).display === 'block', el: descrie(el) };
  });
  document.addEventListener('DOMContentLoaded', () => requestAnimationFrame(() => { window.__A = window.__snap(); }));
};

const cauze = (sel) => {
  const A = window.__A, B = window.__snap();
  if (!A || A.length !== B.length) return ['(fără instantaneu comparabil)'];
  if (sel) {
    const toate = [...document.body.querySelectorAll('*')];
    const f = (r) => `${r.x.toFixed(1)},${r.y.toFixed(1)} ${r.w.toFixed(1)}x${r.h.toFixed(1)}`;
    return [...document.querySelectorAll(sel)].map((el) => { const i = toate.indexOf(el); return `${B[i].el}: ${f(A[i])} → ${f(B[i])}`; });
  }
  return B.map((b, i) => ({ ...b, dw: b.w - A[i].w, dh: b.h - A[i].h, a: A[i] }))
    .filter((x) => x.text && (Math.abs(x.dh) >= 0.5 || (!x.bloc && Math.abs(x.dw) >= 0.5)))
    .sort((x, y) => Math.abs(y.dh) * y.w + Math.abs(y.dw) * y.h - (Math.abs(x.dh) * x.w + Math.abs(x.dw) * x.h))
    .slice(0, 10)
    .map((x) => `${x.el}: ${x.a.w.toFixed(1)}x${x.a.h.toFixed(1)} → ${x.w.toFixed(1)}x${x.h.toFixed(1)}`);
};

const repere = () => {
  const r = performance.getEntriesByType('resource');
  const max = (f) => { const v = r.filter(f).map((e) => e.responseEnd); return v.length ? Math.round(Math.max(...v)) : null; };
  const nav = performance.getEntriesByType('navigation')[0];
  return {
    font: max((e) => /\.woff2/.test(e.name)),
    poza: max((e) => e.initiatorType === 'img' || /\.(avif|webp|jpe?g|png)/.test(e.name)),
    script: max((e) => e.initiatorType === 'script'),
    fontsDone: window.__fontsDone,
    load: nav ? Math.round(nav.loadEventEnd) : null,
  };
};

const moment = (t, rp) => ['font', 'poza', 'script', 'load']
  .map((k) => rp[k] == null ? null : `${t < rp[k] ? 'înainte' : 'după'} ${k}`).filter(Boolean).join(', ');

let fail = 0;
const tot = [];
const b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'], ignoreDefaultArgs: ['--hide-scrollbars'] });
try {
  for (const w of widths) {
    for (const path of paths) {
      const mobil = w < 768;
      const ctx = await b.newContext({
        viewport: { width: w, height: mobil ? 823 : 940 },
        deviceScaleFactor: mobil ? 1.75 : 1, isMobile: mobil, hasTouch: mobil, javaScriptEnabled: !nojs,
      });
      const p = await ctx.newPage();
      await p.route('**/*', async (route) => {
        const req = route.request();
        if (/\.woff2/.test(req.url())) {
          if (fontAbort) return route.abort();
          if (fontDelay) await new Promise((r) => setTimeout(r, fontDelay));
          return route.continue();
        }
        if (android && req.resourceType() === 'document') {
          const res = await route.fetch();
          const body = (await res.text()).replace(DESKTOP_LOCAL, "local('Nu Exista')");
          if (DESKTOP_LOCAL.test(body) || !body.includes('Nu Exista')) throw new Error(`--android: rezervele desktop n-au fost scoase din ${req.url()}`);
          return route.fulfill({ response: res, body });
        }
        return route.fallback();
      });
      await p.addInitScript(masoara);
      await p.goto(base + path, { waitUntil: 'networkidle' });
      await p.waitForTimeout(1500 + fontDelay);
      const r = await p.evaluate(() => ({ shifts: window.__shifts }));
      const rp = await p.evaluate(repere);
      if (flag('cauze') || arg('sel')) rp.cauze = await p.evaluate(cauze, arg('sel', ''));
      const cls = r.shifts.reduce((s, e) => s + e.value, 0);
      if (cls > 0) fail++;
      console.log(w, path, cls > 0 ? 'PICA' : 'OK', cls.toFixed(6), `| font ${rp.font} poza ${rp.poza} script ${rp.script} fontsDone ${rp.fontsDone} load ${rp.load}`);
      for (const s of r.shifts) {
        console.log(`   ${s.value.toFixed(6)} @${s.t}ms (${moment(s.t, rp)})`);
        for (const x of s.surse) console.log(`     ${x.el}: ${x.inainte} → ${x.dupa}`);
      }
      for (const c of rp.cauze ?? []) console.log(`   text schimbat la font: ${c}`);
      tot.push({ w, path, cls, repere: rp, shifts: r.shifts });
      await ctx.close();
    }
  }
} finally {
  await b.close();
}
if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ fontDelay, fontAbort, android, nojs, rezultate: tot }, null, 1));
console.log(`total: ${tot.length - fail}/${tot.length} OK`);
process.exit(fail ? 1 : 0);
