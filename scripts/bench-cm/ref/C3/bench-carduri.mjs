// Usage: node bench-carduri.mjs <base-url> — see scripts/SCRIPTS.md «bench-cm/verify-<id>.sh»
import { createRequire } from 'node:module';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const { chromium } = createRequire('/home/vali/workflow/proiecte/site_ac/package.json')('playwright-core');
const cache = join(process.env.HOME, '.cache/ms-playwright');
const shell = readdirSync(cache).filter((d) => /^chromium_headless_shell-\d+$/.test(d)).sort().pop();
const exe = join(cache, shell, 'chrome-headless-shell-linux64/chrome-headless-shell');

const BASE = process.argv[2] || 'http://127.0.0.1:4331';
const browser = await chromium.launch({ executablePath: exe });
const out = {};
try {
  for (const w of [320, 390, 1280, 1440]) {
    const page = await browser.newPage({ viewport: { width: w, height: 900 } });
    await page.goto(`${BASE}/floors/`, { waitUntil: 'networkidle' });
    out[w] = await page.evaluate(() => {
      const mici = [];
      for (const el of document.querySelectorAll('main *')) {
        const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        if (!own || el.closest('.eyebrow')) continue;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        if (!r.width || !r.height || cs.visibility === 'hidden' || cs.display === 'none') continue;
        if (parseFloat(cs.fontSize) < 13.95) mici.push(`${el.tagName.toLowerCase()}.${el.className || ''}:${cs.fontSize}:${el.textContent.trim().slice(0, 20)}`);
      }
      const meta = [...document.querySelectorAll('.meta')].filter((m) => m.getBoundingClientRect().width);
      const metaOk = meta.length > 0 && meta.every((m) => {
        const cs = getComputedStyle(m);
        return cs.fontWeight === '450' && Math.abs(parseFloat(cs.lineHeight) / parseFloat(cs.fontSize) - 1.6) < 0.02;
      });
      const metaRand = meta.length > 0 && meta.every((m) => {
        const lh = parseFloat(getComputedStyle(m).lineHeight);
        return m.getBoundingClientRect().height <= lh * 1.5;
      });
      return { mici, metaOk, metaRand, nMeta: meta.length };
    });
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(out));
