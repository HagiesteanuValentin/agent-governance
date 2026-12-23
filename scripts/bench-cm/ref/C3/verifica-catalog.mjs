import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { existsSync, readdirSync, statSync, readFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import { homedir } from 'node:os';
import { gzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { parse } from 'yaml';
import { allCombos, countText as countWith } from '../src/lib/filters.ts';

const WORDS = parse(readFileSync(new URL('../src/content/pages/floors.yaml', import.meta.url), 'utf8')).catalog;
const countText = (n) => countWith(n, WORDS);

const { chromium } = createRequire('/home/vali/workflow/proiecte/site_ac/package.json')('playwright-core');

const ROOT = new URL('..', import.meta.url).pathname;
const DIST = join(ROOT, 'dist');
const FLOORS_DIR = join(ROOT, 'src/content/floors');
const PROBE = join(FLOORS_DIR, 'zz-proba-catalog.md');
const args = process.argv.slice(2);
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const WIDTHS = opt('widths', '320,390,768,1200').split(',').map(Number);
const SHOTS = opt('shots', '1') !== '0';
const OUT = join(ROOT, opt('out', 'tmp/capturi'));
const PREFIX = opt('prefix', 'b4');
const PRODUS_NOU = args.includes('--produs-nou');

const build = () => execFileSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'ignore' });
if (existsSync(PROBE)) {
  console.log('INFO leftover probe product from an interrupted run: removed, rebuilding');
  await rm(PROBE);
  build();
}
if (!existsSync(join(DIST, 'floors/index.html'))) {
  console.error('dist/floors/index.html missing: run npm run build first');
  process.exit(1);
}

const readFloors = () =>
  readdirSync(FLOORS_DIR)
    .filter((f) => f.endsWith('.md'))
    .map((f) => {
      const d = parse(readFileSync(join(FLOORS_DIR, f), 'utf8').split(/^---$/m)[1]);
      return { slug: f.slice(0, -3), material: d.material, tone: d.tone, waterproof: d.waterproof, petFriendly: d.petFriendly };
    });

const cache = join(homedir(), '.cache/ms-playwright');
const chromeDir = readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().pop();
const executablePath = join(cache, chromeDir, 'chrome-linux64/chrome');

const TYPES = {
  '.html': 'text/html',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
};
const server = createServer(async (req, res) => {
  let p = join(DIST, decodeURIComponent(req.url.split(/[?#]/)[0]));
  if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
  if (!p.startsWith(DIST) || !existsSync(p)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }).end(await readFile(p));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const URL_ = `http://127.0.0.1:${server.address().port}/floors/`;

let fail = 0;
const line = (ok, name, info) => {
  if (!ok) fail++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' — ' + info : ''}`);
};

const ID = { wp: '#f-waterproof', pet: '#f-petFriendly' };
const label = (c) => `${c.material}/${c.tone}${c.waterproof ? '+wp' : ''}${c.petFriendly ? '+pet' : ''}`;

const INIT = () => {
  window.__vtCalls = 0;
  const orig = Document.prototype.startViewTransition;
  if (orig)
    Document.prototype.startViewTransition = function (...a) {
      window.__vtCalls++;
      return (window.__vt = orig.apply(this, a));
    };
  window.__cls = 0;
  window.__clsAll = 0;
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) {
      window.__clsAll += e.value;
      if (!e.hadRecentInput) window.__cls += e.value;
    }
  }).observe({ type: 'layout-shift', buffered: true });
};

const settle = (page) => page.evaluate(() => window.__vt?.finished.catch(() => {}));

const apply = async (page, c, js) => {
  const st = await page.evaluate(
    (ID) => ({
      material: document.querySelector('[name=material]:checked').value,
      tone: document.querySelector('[name=tone]:checked').value,
      waterproof: document.querySelector(ID.wp).checked,
      petFriendly: document.querySelector(ID.pet).checked,
    }),
    ID,
  );
  const clicks = [];
  if (st.material !== c.material) clicks.push(`#m-${c.material}`);
  if (st.tone !== c.tone) clicks.push(`#t-${c.tone}`);
  if (st.waterproof !== c.waterproof) clicks.push(ID.wp);
  if (st.petFriendly !== c.petFriendly) clicks.push(ID.pet);
  for (const s of clicks) {
    await page.click(s);
    if (js) await settle(page);
  }
};

const state = (page, c) =>
  page.evaluate((c) => {
    const cards = [...document.querySelectorAll('.grid .card')];
    const domExpected = cards.filter(
      (e) =>
        (!c.material || c.material === 'all' || e.dataset.material === c.material) &&
        (!c.tone || c.tone === 'all' || e.dataset.tone === c.tone) &&
        (!c.waterproof || e.dataset.waterproof === 'yes') &&
        (!c.petFriendly || e.dataset.pet === 'yes'),
    ).length;
    const shown = (s) => getComputedStyle(document.querySelector(s)).display !== 'none';
    return {
      total: cards.length,
      domExpected,
      visible: cards.filter((e) => getComputedStyle(e).display !== 'none').length,
      bar: getComputedStyle(document.querySelector('.count'), '::before').content,
      badge: getComputedStyle(document.querySelector('.fbtn'), '::after').content,
      status: document.getElementById('catalog-status').textContent.trim(),
      empty: shown('.empty'),
      grid: shown('.grid'),
    };
  }, c);

const comboRun = async (browser, js, floors) => {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, javaScriptEnabled: js });
  if (js) await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  await page.goto(URL_);
  const tag = js ? 'JS on ' : 'JS off';
  const combos = allCombos(floors);
  const bad = [];
  let total = 0;
  for (const c of combos) {
    await apply(page, c, js);
    const s = await state(page, c);
    total = s.total;
    const active = (c.material !== 'all') + (c.tone !== 'all') + c.waterproof + c.petFriendly;
    const badgeOk = active ? s.badge === `" (${active})"` : s.badge === 'none' || s.badge === 'normal';
    const ok =
      s.visible === s.domExpected &&
      s.visible === c.count &&
      s.bar === JSON.stringify(countText(c.count)) &&
      s.empty === (c.count === 0) &&
      s.grid === (c.count !== 0) &&
      badgeOk &&
      (!js || s.status === countText(c.count));
    if (!ok)
      bad.push(`${label(c)}: vizibile ${s.visible}, DOM ${s.domExpected}, countFor ${c.count}, bara ${s.bar}, insigna ${s.badge}, status «${s.status}», gol ${s.empty}, grilă ${s.grid}`);
  }
  line(total === floors.length, `${tag} carduri în DOM = produse în src/content`, `${total} / ${floors.length}`);
  line(
    bad.length === 0,
    `${tag} toate ${combos.length} combinațiile: vizibile = bara = countFor, gol exact la 0, insigna${js ? ', role=status' : ''}`,
    bad.length ? bad.slice(0, 4).join(' | ') : `${combos.filter((c) => !c.count).length} combinații goale`,
  );
  const zero = combos.find((c) => c.count === 0);
  if (zero) {
    await apply(page, zero, js);
    await page.click('.empty button[type=reset]');
    if (js) await settle(page);
    const s = await state(page, {});
    line(s.visible === floors.length && !s.empty, `${tag} Reset din gol → toate`, `vizibile ${s.visible}`);
  }
  await ctx.close();
};

const browser = await chromium.launch({ executablePath });

if (PRODUS_NOU) {
  const before = execFileSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' });
  const floors = readFloors();
  const target = allCombos(floors).find(
    (c) => c.count === 0 && c.material !== 'all' && c.tone !== 'all' && !(c.material === 'hardwood' && c.waterproof),
  );
  const wp = target && (target.waterproof || target.material === 'vinyl');
  line(!!target, 'proba produs nou: există o combinație concretă cu 0 rezultate', target && label(target));
  if (target) {
    const src = floors.find((f) => f.material === target.material);
    const text = readFileSync(join(FLOORS_DIR, `${src.slug}.md`), 'utf8')
      .replace(/^name: .*$/m, 'name: Probe Catalog Floor')
      .replace(/^tone: .*$/m, `tone: ${target.tone}`)
      .replace(/^waterproof: .*$/m, `waterproof: ${wp}`)
      .replace(/^petFriendly: .*$/m, `petFriendly: ${target.petFriendly}`)
      .replace(/^featured: .*$/m, 'featured: false')
      .replace(/^order: .*$/m, 'order: 999');
    try {
      await writeFile(PROBE, text);
      build();
      const now = readFloors();
      line(now.length === floors.length + 1, 'proba produs nou: fișier copiat sub alt slug', `${floors.length} → ${now.length}`);
      await comboRun(browser, false, now);
      const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, javaScriptEnabled: false });
      const page = await ctx.newPage();
      await page.goto(URL_);
      await apply(page, target, false);
      const s = await state(page, target);
      line(
        s.visible === 1 && !s.empty && s.bar === JSON.stringify(countText(1)),
        `proba produs nou: ${label(target)} arată 1 card, fără stare goală`,
        `vizibile ${s.visible}, bara ${s.bar}, gol ${s.empty}`,
      );
      await ctx.close();
    } finally {
      await rm(PROBE, { force: true });
      build();
    }
    const html = readFileSync(join(DIST, 'floors/index.html'), 'utf8');
    line(!html.includes('zz-proba-catalog'), 'proba produs nou: șters și reconstruit, dist fără el');
    const after = execFileSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' });
    line(before === after, 'proba produs nou: git status --porcelain identic înainte și după');
  }
  await browser.close();
  server.close();
  console.log(fail ? `${fail} FAIL` : 'ALL OK');
  process.exit(fail ? 1 : 0);
}

const floors = readFloors();
const html = await readFile(join(DIST, 'floors/index.html'), 'utf8');
{
  const css = html.match(/<style data-catalog>([\s\S]*?)<\/style>/)?.[1] ?? '';
  const gz = gzipSync(css, { level: 9 }).length;
  line(css.length > 0 && gz <= 3072, 'CSS generat (style[data-catalog]) gzip ≤ 3072', `${css.length} B brut, ${gz} B gzip`);
  const inline = [...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes('catalog-status'));
  let js = inline;
  if (!js)
    for (const m of html.matchAll(/<script type="module" src="([^"]+)"/g)) {
      const s = readFileSync(join(DIST, m[1]), 'utf8');
      if (s.includes('catalog-status')) js = s;
    }
  const jgz = js ? gzipSync(js, { level: 9 }).length : Infinity;
  line(jgz <= 1024, 'gzip catalog ≤ 1024', `${jgz} B (${inline ? 'inline' : 'fișier'})`);
  line(!/<script[^>]+src="https?:/.test(html), 'fără script extern pe /floors/');
}

await comboRun(browser, false, floors);
await comboRun(browser, true, floors);

{
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, reducedMotion: 'reduce' });
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  await page.goto(URL_);
  const zero = allCombos(floors).find((c) => c.count === 0);
  await apply(page, zero, false);
  const empty = (await state(page, {})).empty;
  await page.click('.empty button[type=reset]');
  const n = await page.evaluate(() => window.__vtCalls);
  const visible = (await state(page, {})).visible;
  line(n === 0 && empty && visible === floors.length, 'reduced motion: startViewTransition neapelat', `apeluri ${n}, gol ${empty}, vizibile după reset ${visible}`);
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  await page.goto(URL_);
  const before = (await state(page, {})).status;
  await page.click('#t-mid');
  await settle(page);
  const n = await page.evaluate(() => window.__vtCalls);
  const s = await state(page, {});
  line(n === 1, 'motion normal: startViewTransition apelat', `apeluri ${n}`);
  line(s.status !== before && JSON.stringify(s.status) === s.bar, 'role=status se schimbă după change și = bara', `«${before}» → «${s.status}», bara ${s.bar}`);
  const a11y = await page.evaluate(() => ({
    hidden: document.querySelector('.count').getAttribute('aria-hidden'),
    live: document.querySelectorAll('.cat [aria-live]').length,
    status: document.querySelectorAll('.cat [role=status]').length,
  }));
  line(a11y.hidden === 'true' && a11y.live === 0 && a11y.status === 1, 'bara aria-hidden, un singur role=status, fără aria-live', JSON.stringify(a11y));
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  await page.goto(URL_);
  await page.click('.fbtn');
  await page.waitForTimeout(450);
  const open = await page.evaluate(() => document.getElementById('filters').matches(':popover-open'));
  await page.click('#t-mid');
  const n = await page.evaluate(() => window.__vtCalls);
  const s = await state(page, { material: 'all', tone: 'mid' });
  line(open && n === 0 && s.visible === s.domExpected, '390 panou deschis: change fără startViewTransition', `deschis ${open}, apeluri ${n}, vizibile ${s.visible}/${s.domExpected}`);
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  await page.goto(URL_);
  await page.evaluate((ID) => {
    document.getElementById('m-vinyl').checked = true;
    document.querySelector(ID.wp).checked = true;
  }, ID);
  await page.click(ID.pet);
  await settle(page);
  let s = await state(page, { material: 'vinyl', tone: 'all', waterproof: true, petFriendly: true });
  line(s.visible === s.domExpected, 'formular restaurat: change păstrează celelalte filtre', `vizibile ${s.visible}, așteptat ${s.domExpected}`);
  await page.click('#m-tile');
  await page.click('#m-all');
  await page.click('#t-dark');
  await settle(page);
  await page.waitForTimeout(100);
  s = await state(page, { material: 'all', tone: 'dark', waterproof: true, petFriendly: true });
  const m = await page.evaluate(() => document.querySelector('[name=material]:checked').value);
  line(s.visible === s.domExpected && m === 'all', 'clicuri rapide: câștigă ultima stare (All)', `m=${m}, vizibile ${s.visible}, așteptat ${s.domExpected}`);
  await page.evaluate(() => {
    for (const id of ['t-light', 'm-tile']) {
      const e = document.getElementById(id);
      e.checked = true;
      e.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  await settle(page);
  await page.waitForTimeout(100);
  const st = await page.evaluate(() => [document.querySelector('[name=material]:checked').value, document.querySelector('[name=tone]:checked').value]);
  line(st.join() === 'tile,light', 'două change-uri în același task: ambele rămân', st.join());
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  await page.goto(URL_);
  await page.click('#m-vinyl');
  await settle(page);
  const want = (await state(page, { material: 'vinyl' })).domExpected;
  await Promise.all([page.waitForURL(/\/floors\/[^/]+\/$/), page.locator('.card a >> visible=true').first().click()]);
  await page.goBack();
  await page.waitForURL(/\/floors\/$/);
  const s = await state(page, { material: 'vinyl' });
  const m = await page.evaluate(() => document.querySelector('[name=material]:checked').value);
  await page.click('#t-dark');
  await settle(page);
  const s2 = await state(page, { material: 'vinyl', tone: 'dark' });
  line(
    m === 'vinyl' && s.visible === want && s2.visible === s2.domExpected,
    'revenire din produs: filtrul rămâne, change-ul următor pornește din el',
    `m=${m}, vizibile ${s.visible}/${want}, apoi vinyl/dark ${s2.visible}/${s2.domExpected}`,
  );
  await ctx.close();
}
for (const width of [390, 1200]) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 } });
  const page = await ctx.newPage();
  await page.goto(URL_);
  const seq = [];
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press('Tab');
    seq.push(
      await page.evaluate(() => {
        const a = document.activeElement;
        if (a.matches('.fbtn')) return 'fbtn';
        if (a.matches('#filters input')) return 'filter';
        if (a.matches('.card a')) return 'card';
        return a.tagName;
      }),
    );
    if (seq.at(-1) === 'card') break;
  }
  const first = seq.indexOf('card');
  const narrow = width < 768;
  const lead = seq.indexOf(narrow ? 'fbtn' : 'filter');
  line(first > 0 && lead >= 0 && lead < first, `ordinea de Tab ${width}: ${narrow ? 'Filters' : 'filtrele'} înaintea primului card`, `${narrow ? 'Filters' : 'filtru'} #${lead}, card #${first}`);
  await ctx.close();
}

await mkdir(OUT, { recursive: true });
const mic = (file, width) =>
  execFileSync('magick', [file, '-resize', width > 700 ? '700x' : `${width}x`, '-strip', '-colors', '128', `PNG8:${file.replace(/\.png$/, '-mic.png')}`]);
for (const width of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  await page.goto(URL_);
  await page.evaluate(() =>
    Promise.race([
      Promise.all([...document.images].filter((i) => i.loading !== 'lazy').map((i) => i.decode().catch(() => {}))),
      new Promise((r) => setTimeout(r, 1500)),
    ]),
  );
  await page.waitForTimeout(300);
  const cls = await page.evaluate(() => window.__cls);
  line(cls === 0, `CLS fără input ${width}`, cls.toFixed(4));

  const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  line(ov <= 0, `overflow ${width}`, `scrollWidth - innerWidth = ${ov}`);
  const small = await page.evaluate(() =>
    [...document.querySelectorAll('.cat .chip, .cat button, .card > a')]
      .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden')
      .map((e) => e.getBoundingClientRect())
      .filter((r) => r.width < 44 || r.height < 44).length,
  );
  line(small === 0, `ținte ≥44px ${width}`, `sub 44: ${small}`);

  const shot = async (st) => {
    if (!SHOTS) return;
    await page.evaluate(() => Promise.all([...document.images].map((i) => ((i.loading = 'eager'), i.decode().catch(() => {})))));
    await page.mouse.move(0, 0);
    await page.waitForTimeout(300);
    const file = join(OUT, `${PREFIX}-${st}-${width}.png`);
    await page.screenshot({ path: file, fullPage: st !== 'panou' });
    mic(file, width);
  };
  const narrow = width < 768;
  const open = async () => {
    if (narrow) {
      await page.click('.fbtn');
      await page.waitForTimeout(400);
    }
  };
  const close = async () => {
    if (narrow) {
      await page.click('#filters .done');
      await page.waitForTimeout(400);
    }
  };
  await shot('implicit');
  await open();
  await page.click('#m-vinyl');
  await page.click(ID.wp);
  if (narrow) {
    const t = await page.evaluate(() =>
      [...document.querySelectorAll('#filters .chip, #filters button')]
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.width < 44 || r.height < 44).length,
    );
    line(t === 0, `ținte ≥44px în panou ${width}`, `sub 44: ${t}`);
    await shot('panou');
  }
  await close();
  await shot('filtrat');
  const zero = allCombos(floors).find((c) => c.count === 0 && c.material !== 'all');
  await open();
  await apply(page, zero, false);
  await close();
  const gol = await state(page, zero);
  line(gol.empty && !gol.grid, `stare goală ${width} (${label(zero)})`, `gol ${gol.empty}, grilă ${gol.grid}`);
  await shot('gol');
  await ctx.close();
}

await browser.close();
server.close();
console.log(fail ? `${fail} FAIL` : 'ALL OK');
process.exit(fail ? 1 : 0);
