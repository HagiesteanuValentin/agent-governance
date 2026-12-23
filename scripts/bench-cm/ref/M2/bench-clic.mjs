// Usage: node bench-clic.mjs <base-url> [reps] — see scripts/SCRIPTS.md «bench-cm/verify-<id>.sh»
import { createRequire } from 'node:module';

const { chromium } = createRequire('/home/vali/workflow/proiecte/site_ac/package.json')('playwright-core');
const BASE = process.argv[2] || 'http://127.0.0.1:4331';
const REPS = +(process.argv[3] || 3);
const URL_ = `${BASE}/proba/camera/`;
const b = await chromium.launch({ executablePath: '/home/vali/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome' });
const out = {};

const svtHook = () => {
  window.__svt = 0;
  const o = Document.prototype.startViewTransition;
  if (o) Document.prototype.startViewTransition = function (cb) { window.__svt++; return o.call(this, cb); };
};

async function dublu(d, secv) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' });
  await p.goto(URL_, { waitUntil: 'load' });
  const m = p.locator('[data-varianta="P15A"] .montaj--lista[data-tranzitie="poza"]').first();
  const lab = (n) => m.locator(`label:has(input[data-m="${n}"])`);
  await lab(secv[0]).scrollIntoViewIfNeeded();
  await p.waitForTimeout(500);
  const c = async (l) => { const r = await l.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const [a, z] = [await c(lab(secv[0])), await c(lab(secv[1]))];
  await p.mouse.click(...a);
  await p.waitForTimeout(d);
  await p.mouse.click(...z);
  await p.waitForTimeout(1500 - d);
  const r = await m.evaluate((el) => ({ bifat: el.querySelector('input[data-m]:checked')?.dataset.m, nume: el.closest('.camera')?.style.viewTransitionName || '' }));
  await p.close();
  return r.bifat === secv[1] && !r.nume;
}

try {
  for (const secv of [['3', '2'], ['3', '1']]) {
    for (const d of [50, 100, 200, 300, 450]) {
      const rez = [];
      for (let k = 0; k < REPS; k++) rez.push(await dublu(d, secv));
      out[`dublu-${secv.join('')}-${d}`] = rez.every(Boolean);
      console.error(`dublu ${secv.join('->')} ${d}ms: ${rez.map((x) => (x ? 'T' : 'P')).join('')}`);
    }
  }

  {
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' });
    await p.addInitScript(svtHook);
    await p.goto(URL_, { waitUntil: 'load' });
    const m = p.locator('[data-varianta="P15A"] .montaj--lista[data-tranzitie="poza"]').first();
    const l = m.locator('label:has(input[data-m="3"])');
    await l.scrollIntoViewIfNeeded();
    await p.waitForTimeout(400);
    await l.click();
    await p.waitForTimeout(1500);
    const r = await m.evaluate((el) => ({ bifat: el.querySelector('input[data-m]:checked')?.dataset.m, nume: el.closest('.camera')?.style.viewTransitionName || '', svt: window.__svt }));
    out['simplu-trecere'] = r.bifat === '3' && !r.nume && r.svt === 1;
    console.error(`simplu ${JSON.stringify(r)}`);
    await p.close();
  }

  {
    const p = await b.newPage({ viewport: { width: 1280, height: 4000 }, reducedMotion: 'no-preference' });
    await p.addInitScript(svtHook);
    await p.goto(URL_, { waitUntil: 'load' });
    const z = p.locator('[data-varianta="P15B"] .montaj--lista').first();
    await p.waitForTimeout(400);
    const l = z.locator('label:has(input[data-m="2"])');
    await l.scrollIntoViewIfNeeded();
    await l.click();
    await p.waitForTimeout(60);
    const r = await z.evaluate((el) => ({ bifat: el.querySelector('input[data-m]:checked')?.dataset.m, nume: el.closest('.camera')?.style.viewTransitionName || '', svt: window.__svt, anim: el.getAnimations({ subtree: true }).filter((x) => x.playState === 'running').length }));
    out['p15b-desktop'] = r.bifat === '2' && r.svt === 0 && !r.nume && r.anim > 0;
    console.error(`p15b ${JSON.stringify(r)}`);
    await p.close();
  }

  {
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    await p.addInitScript(svtHook);
    await p.goto(URL_, { waitUntil: 'load' });
    const m = p.locator('[data-varianta="P15A"] .montaj--lista[data-tranzitie="poza"]').first();
    const l = m.locator('label:has(input[data-m="3"])');
    await l.scrollIntoViewIfNeeded();
    await l.click();
    const r = await m.evaluate((el) => ({ bifat: el.querySelector('input[data-m]:checked')?.dataset.m, svt: window.__svt }));
    out['miscare-redusa'] = r.bifat === '3' && r.svt === 0;
    console.error(`redus ${JSON.stringify(r)}`);
    await p.close();
  }
} finally {
  await b.close();
}
console.log(JSON.stringify(out));
