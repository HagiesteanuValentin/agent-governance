// Usage (heights are content-box, like contain-intrinsic-size): node scripts/masoara-cv-size.mjs --base URL --pagina /path/ --sel '.varianta' --latimi 320,390,1440 [--mobil]
import { createRequire } from 'node:module';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const { chromium } = createRequire('/home/vali/workflow/proiecte/site_ac/package.json')('playwright-core');
const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`);
  if (i >= 0 && args[i + 1] && !args[i + 1].startsWith('--')) return args[i + 1];
  const a = args.find((x) => x.startsWith(`--${k}=`));
  return a ? a.slice(k.length + 3) : d;
};
const BASE = opt('base', 'http://127.0.0.1:4331');
const PATH = opt('pagina', '/proba/camera/');
const SEL = opt('sel', '.section');
const LATIMI = opt('latimi', '320,390,1280,1440').split(',').map(Number);
const MOBIL = args.includes('--mobil');

const cache = join(homedir(), '.cache/ms-playwright');
const dir = readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().pop();
const browser = await chromium.launch({ executablePath: join(cache, dir, 'chrome-linux64/chrome') });
let fail = 0;
console.log('| width | page load | page after scroll | section: placeholder / real / slack |');
for (const w of LATIMI) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, isMobile: MOBIL, hasTouch: MOBIL });
  const page = await ctx.newPage();
  await page.goto(BASE + PATH, { waitUntil: 'networkidle' });
  const sec = () =>
    page.$$eval(SEL, (els) =>
      els.map((e) => {
        const cs = getComputedStyle(e);
        const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
        return { h: e.getBoundingClientRect().height - pad, cis: cs.containIntrinsicHeight };
      }),
    );
  const h0 = await page.evaluate(() => document.documentElement.scrollHeight);
  const before = await sec();
  for (let y = 0; y < (await page.evaluate(() => document.documentElement.scrollHeight)); y += 400) {
    await page.evaluate((y) => scrollTo(0, y), y);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(300);
  const h1 = await page.evaluate(() => document.documentElement.scrollHeight);
  const after = await sec();
  const cells = after.map((s, i) => {
    const ph = parseFloat(before[i].cis.replace('auto', '')) || 0;
    const slack = Math.round(ph - s.h);
    if (ph && (slack < 0 || slack > 120)) fail++;
    return `${Math.round(ph)}/${Math.round(before[i].h)}→${Math.round(s.h)}/${slack}`;
  });
  if (h1 > h0 || h0 - h1 > 120) fail++;
  console.log(`| ${w} | ${h0} | ${h1} | ${cells.join(' ; ')} |`);
  await ctx.close();
}
await browser.close();
process.exit(fail ? 1 : 0);
