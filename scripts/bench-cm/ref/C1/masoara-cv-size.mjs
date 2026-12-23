import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(new URL(import.meta.url).pathname), '..');
const A = process.argv.slice(2);
const arg = (k, d) => { const i = A.indexOf(`--${k}`); return i >= 0 ? A[i + 1] : d; };
const base = arg('base', 'http://127.0.0.1:4321').replace(/\/$/, '');
const out = arg('out') && resolve(root, arg('out'));
const pagini = arg('pagini', '/').split(',');
const latimi = arg('latimi', '320,360,390,430,560,768,1024,1280,1440').split(',').map(Number);
const min = Number(arg('min', '0'));
const max = Number(arg('max', '120'));
const exe = arg('chrome', `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell`);
let pw;
try { pw = createRequire(arg('playwright-from', '/home/vali/workflow/proiecte/site_ac/package.json'))('playwright-core'); }
catch { console.error('playwright lipsă'); process.exit(2); }

const browser = await pw.chromium.launch({ executablePath: exe });
const R = []; let fail = 0;
try {
  for (const p of pagini) for (const w of latimi) {
    const page = await browser.newPage({ viewport: { width: w, height: 844 }, isMobile: A.includes('--mobil'), hasTouch: A.includes('--mobil') });
    await page.goto(base + p, { waitUntil: 'load' }); await page.waitForTimeout(300);
    const s = await page.evaluate(() => [...document.querySelectorAll('main .section, main > article > .section')].map((el, i) => {
      const cs = getComputedStyle(el); if (cs.contentVisibility !== 'auto') return null;
      const cv = cs.getPropertyValue('--cv-size').trim() || '500px';
      const inainte = Math.round(el.getBoundingClientRect().height);
      el.style.contentVisibility = 'visible';
      const real = el.getBoundingClientRect().height; const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
      el.style.contentVisibility = '';
      const ph = parseFloat(cs.containIntrinsicHeight.replace(/^auto\s+/, '')) + pad;
      return { i, sel: el.className.split(' ').slice(0, 2).join('.'), cv, real: Math.round(real), placeholder: Math.round(ph), delta: Math.round(ph - real), inainte };
    }).filter(Boolean));
    for (const x of s) { x.ok = x.delta >= min && x.delta <= max; if (!x.ok) fail++; R.push({ p, w, ...x }); console.log(`${x.ok ? 'OK  ' : 'FAIL'} ${p} ${w} #${x.i} ${x.sel} real ${x.real} placeholder ${x.placeholder} (Δ ${x.delta}, cv ${x.cv}, la încărcare ${x.inainte})`); }
    await page.close();
  }
} finally { await browser.close(); }
if (out) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify({ base, min, max, R }, null, 1)); }
process.exit(fail ? 1 : 0);
