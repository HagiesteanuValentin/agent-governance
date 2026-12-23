// Usage and probes: scripts/SCRIPTS.md «verifica-montaj.mjs»
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile, stat } from 'node:fs/promises';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

const { chromium } = createRequire('/home/vali/workflow/proiecte/site_ac/package.json')('playwright-core');

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const args = process.argv.slice(2);
const opt = (k, d) => {
  const a = args.find((x) => x.startsWith(`--${k}=`));
  return a ? a.slice(k.length + 3) : d;
};
const WIDTHS = opt('widths', '320,390,1200').split(',').map(Number);
const FPS = opt('fps', '1') !== '0';
const EFFECTS = opt('efecte', '0') === '1';
const OUT = resolve(ROOT, opt('out', 'tmp/capturi'));
const PREFIX = opt('prefix', 'b3');
const PATH = opt('path', '');

const floors = readdirSync(join(ROOT, 'src/content/floors'))
  .filter((n) => n.endsWith('.md'))
  .map((n) => {
    const fm = readFileSync(join(ROOT, 'src/content/floors', n), 'utf8');
    const get = (k) => fm.match(new RegExp(`^${k}: (.+)$`, 'm'))?.[1].trim();
    return { slug: n.slice(0, -3), material: get('material'), order: +get('order') };
  })
  .sort((a, b) => a.order - b.order);
const firstOf = (m) => floors.find((f) => f.material === m).slug;
const SLUGS = opt('slugs', ['hardwood', 'vinyl', 'tile'].map(firstOf).join(',')).split(',');
const TARGETS = PATH
  ? [{ name: PATH.replace(/\W+/g, '-').replace(/^-|-$/g, '') || 'home', url: PATH }]
  : SLUGS.map((s) => ({ name: s, url: `/floors/${s}/` }));
const FPS_SLUG = SLUGS.find((s) => floors.find((f) => f.slug === s)?.material !== 'tile') ?? firstOf('hardwood');

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('dist/ missing: run npm run build first');
  process.exit(1);
}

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
const BASE = `http://127.0.0.1:${server.address().port}`;

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath });
let fail = 0;
const report = (ok, msg) => {
  if (!ok) fail++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${msg}`);
};
const idle = (page) =>
  page.waitForFunction(() => !document.getAnimations().some((a) => a.effect?.target?.closest?.('.montaj')));
const PROBE_CSS = 'html, body { background: #00ff00 !important; } .montaj .floor { background: #ff00ff !important; }';

const pixels = (page, buf, radius) =>
  page.evaluate(
    async ({ b64, radius }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = new OffscreenCanvas(img.width, img.height);
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, img.width, img.height).data;
      const W = img.width,
        H = img.height,
        r = Math.ceil(radius) + 1;
      let magenta = 0,
        bg = 0;
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4;
          if (d[i] > 200 && d[i + 1] < 90 && d[i + 2] > 200) magenta++;
          const corner = (x < r || x >= W - r) && (y < r || y >= H - r);
          if (!corner && d[i] < 90 && d[i + 1] > 200 && d[i + 2] < 90) bg++;
        }
      const lum = (y0, y1) => {
        let s = 0,
          n = 0;
        for (let y = Math.floor(y0 * H); y < Math.max(Math.floor(y0 * H) + 1, Math.floor(y1 * H)); y++)
          for (let x = 0; x < W; x++, n++) {
            const i = (y * W + x) * 4;
            s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
          }
        return s / n;
      };
      return { magenta, bg, top: lum(0, 0.05), mid: lum(0.45, 0.55) };
    },
    { b64: buf.toString('base64'), radius },
  );

const bgLum = (() => {
  const css = readFileSync(join(ROOT, 'src/styles/theme.css'), 'utf8');
  const hex = css.match(/--c-bg:\s*#([0-9a-f]{6})/i)[1];
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
})();

for (const width of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width, height: 1000 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  for (const t of TARGETS) {
    await page.goto(BASE + t.url, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    const roots = page.locator('.montaj:visible');
    const nRoots = await roots.count();
    report(nRoots > 0, `${t.url} @${width}: ${nRoots} montaj`);
    for (let n = 0; n < nRoots; n++) {
      const root = roots.nth(n);
      const floor = root.locator('.floor');
      const layouts = await root.locator('input[type=radio]').evaluateAll((els) => els.map((e) => e.value));
      for (const [j, layout] of layouts.entries()) {
        await root.locator(`label:has(input[data-m="${j + 1}"])`).click();
        await page.mouse.move(0, 0);
        await idle(page);
        await page.evaluate(() => document.activeElement?.blur());
        await floor.scrollIntoViewIfNeeded();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        const name = `${PREFIX}-${t.name}${nRoots > 1 ? `-${n + 1}` : ''}-${layout}-${width}`;
        const box = await floor.evaluate((e) => {
          const r = e.getBoundingClientRect();
          const x = Math.ceil(r.left), y = Math.ceil(r.top);
          return { x, y, width: Math.floor(r.right) - x, height: Math.floor(r.bottom) - y };
        });
        const shot = () => page.screenshot({ clip: box });
        const buf = await shot();
        await writeFile(join(OUT, `${name}.png`), buf);
        const mic = join(OUT, `${name}-mic.png`);
        execFileSync('magick', [
          join(OUT, `${name}.png`),
          ...(width > 700 ? ['-resize', '700x', '-blur', '0x0.6'] : []),
          '-strip',
          '-colors',
          width > 700 ? '128' : '256',
          `PNG8:${mic}`,
        ]);
        const micKB = Math.round((await stat(mic)).size / 1024);
        const radius = await floor.evaluate((e) => parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0);
        const band = await pixels(page, buf, radius);
        const style = await page.addStyleTag({ content: PROBE_CSS });
        const { magenta, bg } = await pixels(page, await shot(), radius);
        await style.evaluate((e) => e.remove());
        const filt = await root
          .locator('.p')
          .evaluateAll((els) => els.filter((e) => getComputedStyle(e).filter !== 'none').length);
        const noBand = band.top <= Math.max(band.mid, bgLum) + 8;
        report(
          magenta === 0 && bg === 0 && overflow <= 0 && filt === 0 && noBand && micKB < 150,
          `${name}.png magenta=${magenta} pageBg=${bg} overflow=${overflow} filter=${filt} haze top=${band.top.toFixed(0)} mid=${band.mid.toFixed(0)} bg=${bgLum.toFixed(0)} mic=${micKB}KB`,
        );
      }
    }
  }
  await ctx.close();
}

const src = readFileSync(join(ROOT, 'src/components/Montaj.astro'), 'utf8');
const scripts = (src.match(/<script\b/gi) || []).length;
const filters = (src.match(/[{;\s]filter\s*:/g) || []).length;
report(scripts === 0, `Montaj.astro script-tags=${scripts}`);
report(filters === 0, `Montaj.astro filter-rules=${filters}`);

const motion = {};
for (const rm of ['no-preference', 'reduce']) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 1000 }, reducedMotion: rm });
  const page = await ctx.newPage();
  await page.goto(BASE + TARGETS[0].url);
  motion[rm] = await page.evaluate(() => getComputedStyle(document.querySelector('.montaj .p')).transitionDuration);
  await ctx.close();
}
const zero = (s) => s.split(',').every((x) => parseFloat(x) <= 1e-5);
report(zero(motion.reduce) && !zero(motion['no-preference']), `reduced-motion .p duration="${motion.reduce}" normal="${motion['no-preference']}"`);

const OFF = {
  tone: '.montaj .p::before { background: none !important; }',
  light: '.montaj .floor::after { background: none !important; }',
  grout: '.montaj .p { --gq: var(--g) !important; --gcc: var(--gc) !important; }',
  bevel: '.montaj .p::after { background: none !important; }',
  photos: '.montaj .p[data-t] { --tex: inherit !important; }',
  persp: '.montaj .plane { transform: none !important; } .montaj .floor::before { background: none !important; }',
};
const measure = async (off) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}${PATH || `/floors/${FPS_SLUG}/`}`, { waitUntil: 'networkidle' });
  if (off) await page.addStyleTag({ content: OFF[off] });
  const cdp = await ctx.newCDPSession(page);
  const root = page.locator('.montaj:visible').first();
  await root.evaluate((e) => e.setAttribute('data-fps', ''));
  await root.locator('label:has(input[data-m="1"])').click();
  await idle(page);
  await root.locator('.floor').scrollIntoViewIfNeeded();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const fps = [];
  for (const m of ['2', '3'])
    fps.push(
      await page.evaluate(
        (m) =>
          new Promise((done) => {
            let frames = 0;
            const t0 = performance.now();
            document.querySelector(`.montaj[data-fps] input[data-m="${m}"]`).checked = true;
            const tick = (t) => {
              frames++;
              const busy = document.getAnimations().some((a) => a.effect?.target?.closest?.('.montaj'));
              if (frames > 2 && !busy) return done((frames / (t - t0)) * 1000);
              requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          }),
        m,
      ),
    );
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await ctx.close();
  return fps;
};
const avg = (a) => (a[0] + a[1]) / 2;
const fmt = (a) => `${a.map((x) => x.toFixed(1)).join(' / ')} avg=${avg(a).toFixed(1)}`;
if (FPS) {
  const all = await measure();
  report(avg(all) >= 45, `fps 390x844 cpu4x ${FPS_SLUG} straight->herringbone->chevron: ${fmt(all)}`);
}
if (EFFECTS) for (const k of Object.keys(OFF)) console.log(`INFO fps without ${k}: ${fmt(await measure(k))}`);

await browser.close();
server.close();
console.log(fail ? `FAIL total=${fail}` : 'ALL OK');
process.exit(fail ? 1 : 0);
