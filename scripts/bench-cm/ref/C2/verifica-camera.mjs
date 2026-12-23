// Usage and probes: scripts/SCRIPTS.md «verifica-camera.mjs»
import { createRequire } from 'node:module';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

const { chromium } = createRequire('/home/vali/workflow/proiecte/site_ac/package.json')('playwright-core');

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`);
  if (i >= 0 && args[i + 1] && !args[i + 1].startsWith('--')) return args[i + 1];
  const a = args.find((x) => x.startsWith(`--${k}=`));
  return a ? a.slice(k.length + 3) : d;
};
const list = (s) => (s ? s.split(',').filter(Boolean) : []);
const BASE = opt('base', 'http://127.0.0.1:4331');
const PATH = opt('pagina', '/proba/camera/');
const LATIMI = list(opt('latimi', '320,390,1280,1440')).map(Number);
const VARIANTE = list(opt('variante', ''));
const OUT = resolve(ROOT, opt('out', 'docs/dosar/camera'));
const PLINTA = list(opt('plinta', '0,4')).map(Number);
const FUGA = +opt('fuga', '1');
const SUS = Object.fromEntries(list(opt('sus', '390:280,320:300')).map((p) => p.split(':').map(Number)));
const LAT_MARGINE = list(opt('latimi-margine', '1440')).map(Number);
const MARGINE = +opt('margine', '48');
const LAT_TITLU_C = list(opt('latimi-titlu-c', '1440')).map(Number);
const TITLU_C = +opt('titlu-c', '16');
const MIC = +opt('mic', '720');
const ASTEPTAT = 4;

const cache = join(homedir(), '.cache/ms-playwright');
const chromeDir = readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().pop();
const executablePath = join(cache, chromeDir, 'chrome-linux64/chrome');

const r2 = (n) => Math.round(n * 100) / 100;
const virg = (n, d = 1) => n.toFixed(d).replace('.', ',');

const idle = (page) =>
  page.waitForFunction(() => !document.getAnimations().some((a) => a.effect?.target?.closest?.('.camera')));

const magenta = (page, buf) =>
  page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = new OffscreenCanvas(img.width, img.height);
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, img.width, img.height).data;
    let m = 0,
      lime = 0;
    const W = img.width,
      H = img.height;
    for (let i = 0; i < d.length; i += 4) {
      const x = (i / 4) % W,
        y = Math.floor(i / 4 / W);
      if (d[i] > 200 && d[i + 1] < 90 && d[i + 2] > 200) m++;
      if (x > 0 && y > 0 && x < W - 1 && y < H - 1 && d[i] < 90 && d[i + 1] > 200 && d[i + 2] < 90) lime++;
    }
    return { magenta: m, fundal: lime };
  }, buf.toString('base64'));

const PETICE = {
  'living-a': { lat: [[80.4, 77], [26.7, 94.8]], portret: [[2.4, 75.7], [4.5, 97]] },
  'living-b': { lat: [[97.1, 94.4], [55.4, 65]], portret: [[2.4, 97.8], [57.8, 63.4]] },
};

const luminanta = (page, buf, cam, cadru) =>
  page.evaluate(
    async ({ b64, pet }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = new OffscreenCanvas(img.width, img.height);
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      const s = Math.max(2, Math.round(img.width * 0.05));
      const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return pet.map(([px, py]) => {
        const x = Math.min(img.width - s, Math.max(0, Math.round((px / 100) * img.width - s / 2)));
        const y = Math.min(img.height - s, Math.max(0, Math.round((py / 100) * img.height - s / 2)));
        const d = g.getImageData(x, y, s, s).data;
        let t = 0;
        for (let i = 0; i < d.length; i += 4) t += 0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]);
        return (t / (d.length / 4)) * 100;
      });
    },
    { b64: buf.toString('base64'), pet: PETICE[cam][cadru] },
  );

const lumina = async (page, i, box) => {
  const info = await page.evaluate((i) => {
    const sc = document.querySelectorAll('[data-camera]')[i];
    const l = sc.closest('.camera').querySelector('[data-lumina]');
    return { cam: sc.dataset.camera, cadru: matchMedia(`(width < ${sc.dataset.prag})`).matches ? 'portret' : 'lat', are: !!l };
  }, i);
  if (!info.are || !PETICE[info.cam]) return null;
  const cu = await luminanta(page, await page.screenshot({ clip: box }), info.cam, info.cadru);
  await page.evaluate((i) => {
    document.querySelectorAll('[data-camera]')[i].closest('.camera').querySelector('[data-lumina]').style.setProperty('visibility', 'hidden');
  }, i);
  const fara = await luminanta(page, await page.screenshot({ clip: box }), info.cam, info.cadru);
  await page.evaluate((i) => {
    document.querySelectorAll('[data-camera]')[i].closest('.camera').querySelector('[data-lumina]').style.removeProperty('visibility');
  }, i);
  return { umbra: { cu: r2(cu[0]), fara: r2(fara[0]), dpp: r2(cu[0] - fara[0]) }, lumina: { cu: r2(cu[1]), fara: r2(fara[1]), dpp: r2(cu[1] - fara[1]) } };
};

const mic = (page, buf, w) =>
  page.evaluate(
    async ({ b64, w }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const k = Math.min(1, w / img.width);
      const c = new OffscreenCanvas(Math.round(img.width * k), Math.round(img.height * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const blob = await c.convertToBlob({ type: 'image/png' });
      const a = new Uint8Array(await blob.arrayBuffer());
      let s = '';
      for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000));
      return btoa(s);
    },
    { b64: buf.toString('base64'), w },
  );

const masoara = (page, i) =>
  page.evaluate((i) => {
    const sc = document.querySelectorAll('[data-camera]')[i];
    const cam = sc.closest('.camera');
    const floor = cam.querySelector('.floor');
    const plane = floor.querySelector('.plane');
    const portret = matchMedia(`(width < ${sc.dataset.prag})`).matches;
    const pts = (s) => s.split(';').map((p) => p.split(' ').map(Number));
    const S = sc.getBoundingClientRect();
    const F = floor.getBoundingClientRect();
    const plinta = pts(sc.dataset[portret ? 'plintaPortret' : 'plintaLat']).map(([x, y]) => S.top + (y / 100) * S.height - F.top);
    const [[fx, fy]] = pts(sc.dataset[portret ? 'fugaPortret' : 'fugaLat']);
    const cs = getComputedStyle(plane);
    const M = new DOMMatrix(cs.transform);
    const [ox, oy] = cs.transformOrigin.split(' ').map(parseFloat);
    const x0 = F.left + floor.clientLeft,
      y0 = F.top + floor.clientTop;
    const w = plane.offsetWidth,
      h = plane.offsetHeight;
    const pr = (x, y) => {
      const q = M.transformPoint(new DOMPoint(x - ox, y - oy, 0, 1));
      return [x0 + ox + q.x / q.w, y0 + oy + q.y / q.w];
    };
    const [a1, a2, b1, b2] = [pr(w * 0.25, 0), pr(w * 0.25, h), pr(w * 0.75, 0), pr(w * 0.75, h)];
    const den = (a1[0] - a2[0]) * (b1[1] - b2[1]) - (a1[1] - a2[1]) * (b1[0] - b2[0]);
    const t = ((a1[0] - b1[0]) * (b1[1] - b2[1]) - (a1[1] - b1[1]) * (b1[0] - b2[0])) / den;
    const vx = a1[0] + t * (a2[0] - a1[0]),
      vy = a1[1] + t * (a2[1] - a1[1]);
    const ax = S.left + (fx / 100) * S.width,
      ay = S.top + (fy / 100) * S.height;
    const bloc = sc.closest('[data-varianta]');
    const titlu = cam.querySelector('[data-titlu]') ?? cam.closest('.coloane')?.querySelector('[data-titlu]');
    const T = titlu?.getBoundingClientRect();
    return {
      podea: sc.dataset.podea,
      cadru: portret ? 'portret' : 'lat',
      scena: { top: S.top, left: S.left, w: S.width, h: S.height },
      floorTop: F.top,
      plinta,
      fuga: { proiectat: [vx, vy], adnotat: [ax, ay], dx: vx - ax, dy: vy - ay, pct: (Math.hypot(vx - ax, vy - ay) / S.width) * 100 },
      susBloc: S.top - bloc.getBoundingClientRect().top,
      titlu: T && {
        dSus: T.top - S.top,
        margine: Math.min(T.left - S.left, S.right - T.right, T.top - S.top, S.bottom - T.bottom),
      },
    };
  }, i);

let prev = null;
if (existsSync(join(OUT, 'camera.json'))) prev = JSON.parse(await readFile(join(OUT, 'camera.json'), 'utf8'));
await mkdir(OUT, { recursive: true });

const rez = [];
const browser = await chromium.launch({ executablePath });
try {
  for (const latime of LATIMI) {
    const ctx = await browser.newContext({ viewport: { width: latime, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(BASE + PATH, { waitUntil: 'networkidle' });
    await page.evaluate(async () => {
      await document.fonts.ready;
      for (const img of document.querySelectorAll('img')) img.loading = 'eager';
      await Promise.all([...document.querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
    });
    const blocuri = await page.$$eval('[data-varianta]', (els) =>
      els.map((b) => ({ v: b.dataset.varianta, n: b.querySelectorAll('[data-camera]').length })),
    );
    let idx = 0;
    for (const { v, n } of blocuri) {
      const scene = [];
      for (let k = 0; k < n; k++, idx++) {
        if (VARIANTE.length && !VARIANTE.includes(v)) continue;
        await page.evaluate((i) => {
          const cam = document.querySelectorAll('[data-camera]')[i].closest('.camera');
          const inp = cam.querySelector('input[value=straight]') ?? cam.querySelector('input[value=grid]');
          inp.click();
        }, idx);
        await page.mouse.move(0, 0);
        await idle(page);
        const m = await masoara(page, idx);
        const sc = page.locator('[data-camera]').nth(idx);
        await sc.scrollIntoViewIfNeeded();
        await page.waitForLoadState('networkidle');
        const box = await sc.boundingBox();
        m.lumina = await lumina(page, idx, box);
        await page.evaluate((i) => {
          const cam = document.querySelectorAll('[data-camera]')[i].closest('.camera');
          // 🔴 the light layer is hidden here or magenta under it drops below the threshold — PATTERNS «Camera»
          cam.querySelector('[data-lumina]')?.style.setProperty('visibility', 'hidden');
          cam.querySelector('.montaj').style.setProperty('--pb', '#ff00ff');
          document.documentElement.style.setProperty('background', '#00ff00', 'important');
          document.body.style.setProperty('background', '#00ff00', 'important');
        }, idx);
        m.acoperire = await magenta(page, await page.screenshot({ clip: box }));
        await page.evaluate((i) => {
          const cam = document.querySelectorAll('[data-camera]')[i].closest('.camera');
          cam.querySelector('[data-lumina]')?.style.removeProperty('visibility');
          cam.querySelector('.montaj').style.removeProperty('--pb');
          document.documentElement.style.removeProperty('background');
          document.body.style.removeProperty('background');
        }, idx);
        scene.push(m);
      }
      if (VARIANTE.length && !VARIANTE.includes(v)) continue;
      const bloc = page.locator(`[data-varianta="${v}"]`);
      const shot = await bloc.screenshot();
      await writeFile(join(OUT, `camera-${v}-${latime}-mic.png`), Buffer.from(await mic(page, shot, MIC), 'base64'));

      const [lo, hi] = PLINTA;
      const out = (d) => Math.max(lo - Math.round(d), Math.round(d) - hi, 0);
      const plinta = [0, 1, 2].map((p) => scene.map((s) => s.plinta[p]).sort((a, b) => out(b) - out(a) || b - a)[0]);
      const fuga = Math.max(...scene.map((s) => s.fuga.pct));
      const acoperire = scene.reduce((s, x) => s + x.acoperire.magenta + x.acoperire.fundal, 0);
      const integ = [];
      const susBloc = scene[0].susBloc;
      if (SUS[latime] !== undefined && susBloc > SUS[latime]) integ.push(`sus ${Math.round(susBloc)}>${SUS[latime]}`);
      if (v === 'C' && LAT_TITLU_C.includes(latime)) {
        const d = Math.max(...scene.map((s) => Math.abs(s.titlu?.dSus ?? Infinity)));
        if (d > TITLU_C) integ.push(`titlu Δ${Math.round(d)}>${TITLU_C}`);
      }
      if (v !== 'C' && LAT_MARGINE.includes(latime)) {
        const d = Math.min(...scene.map((s) => s.titlu?.margine ?? -Infinity));
        if (d < MARGINE) integ.push(`margine ${Math.round(d)}<${MARGINE}`);
      }
      const motive = [];
      if (scene.length !== n || n < 1) motive.push(`scene ${scene.length}`);
      if (plinta.some((d) => out(d) > 0)) motive.push('plintă');
      if (!(fuga <= FUGA)) motive.push('fugă');
      if (acoperire > 0) motive.push(`acoperire ${acoperire} px`);
      if (integ.length) motive.push('integrare');
      rez.push({
        varianta: v,
        latime,
        plinta: plinta.map(r2),
        fuga: r2(fuga),
        acoperire,
        susBloc: r2(susBloc),
        integrare: integ,
        trece: motive.length === 0,
        motive,
        scene: scene.map((s) => ({
          ...s,
          plinta: s.plinta.map(r2),
          fuga: { ...s.fuga, proiectat: s.fuga.proiectat.map(r2), adnotat: s.fuga.adnotat.map(r2), dx: r2(s.fuga.dx), dy: r2(s.fuga.dy), pct: r2(s.fuga.pct) },
        })),
      });
    }
    await ctx.close();
  }
} finally {
  await browser.close();
}

console.log('| variantă | lățime | plintă S/C/D | fugă % | integrare | verdict |');
console.log('|---|---|---|---|---|---|');
for (const r of rez)
  console.log(
    `| ${r.varianta} | ${r.latime} | ${r.plinta.map((d) => Math.round(d)).join('/')} px | ${virg(r.fuga)}% | ${r.integrare.length ? r.integrare.join(', ') : 'ok'} | ${r.trece ? 'TRECE' : `PICĂ (${r.motive.join(', ')})`} |`,
  );

const toate = [...new Set(rez.map((r) => r.varianta))].filter((v) => {
  const rs = rez.filter((r) => r.varianta === v);
  return LATIMI.every((l) => rs.some((r) => r.latime === l && r.trece));
});
const cuLumina = rez.flatMap((r) => r.scene.filter((s) => s.lumina).map((s) => ({ r, s })));
if (cuLumina.length) {
  console.log('\nluminanța petecelor de podea, cu strat / fără (Δ pp), fără prag:');
  console.log('| variantă | lățime | podea | colț umbrit | zonă luminată |');
  console.log('|---|---|---|---|---|');
  const f = (p) => `${virg(p.cu)} / ${virg(p.fara)} (${p.dpp > 0 ? '+' : ''}${virg(p.dpp)})`;
  for (const { r, s } of cuLumina) console.log(`| ${r.varianta} | ${r.latime} | ${s.podea} | ${f(s.lumina.umbra)} | ${f(s.lumina.lumina)} |`);
}

console.log(`trec la toate ${LATIMI.length} lățimile: ${toate.length ? toate.join(', ') : 'niciuna'}`);

if (prev?.rezultate) {
  let dp = 0,
    df = 0,
    n = 0;
  for (const r of rez) {
    const p = prev.rezultate.find((x) => x.varianta === r.varianta && x.latime === r.latime);
    if (!p) continue;
    n++;
    r.scene.forEach((s, k) => {
      const q = p.scene[k];
      if (!q) return;
      s.plinta.forEach((d, j) => (dp = Math.max(dp, Math.abs(d - q.plinta[j]))));
      df = Math.max(df, Math.abs(s.fuga.pct - q.fuga.pct));
    });
  }
  console.log(`stabilitate față de rularea anterioară (${n} rânduri): max Δ plintă ${virg(dp, 2)} px, max Δ fugă ${virg(df, 2)}% → ${dp <= 1 ? 'STABIL' : 'INSTABIL'}`);
}

const rezultate = prev?.rezultate && (VARIANTE.length || LATIMI.length < ASTEPTAT)
  ? [...prev.rezultate.filter((p) => !rez.some((r) => r.varianta === p.varianta && r.latime === p.latime)), ...rez]
  : rez;
await writeFile(join(OUT, 'camera.json'), JSON.stringify({ base: BASE, pagina: PATH, latimi: LATIMI, praguri: { PLINTA, FUGA, SUS, MARGINE, LAT_MARGINE, TITLU_C, LAT_TITLU_C }, trecLaToate: toate, rezultate }, null, 1));
console.log(`scris ${join(OUT, 'camera.json')} (${rezultate.length} rânduri), ${rez.length} capturi`);
process.exit(toate.length && LATIMI.length >= ASTEPTAT ? 0 : 1);
