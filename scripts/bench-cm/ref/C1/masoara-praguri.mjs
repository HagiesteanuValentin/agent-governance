import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(new URL(import.meta.url).pathname), '..');
const A = process.argv.slice(2);
const arg = (k, d) => { const i = A.indexOf(`--${k}`); return i >= 0 ? A[i + 1] : d; };
const flag = (k) => A.includes(`--${k}`);
const exe = arg('chrome', `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell`);
let chromium;
try { ({ chromium } = createRequire(arg('playwright-from', '/home/vali/workflow/proiecte/site_ac/package.json'))('playwright-core')); }
catch { console.error('playwright lipsă'); process.exit(2); }

const pagini = arg('pagini', '/,/about/,/services/,/projects/,/projects/redland-family-home/,/contact/').split(',');
const ecrane = arg('ecrane', '390x844,1280x800,1280x1250').split(',').map((s) => s.split('x').map(Number));
const pas = Number(arg('pas', '8'));
const out = arg('out', 'tmp/praguri.json');
const porti = { intrare: { start: [75, 85], final: [52, 64] }, citat: { start: [60, 72], final: [32, 44] } };

const portLiber = () => new Promise((r) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });

const masoara = async (pas) => {
  const raf = () => new Promise((r) => requestAnimationFrame(() => r()));
  const vh = innerHeight;
  const sel = (el) => { let s = el.tagName.toLowerCase() + [...el.classList].map((c) => '.' + c).join(''); const p = el.parentElement; if (p) s += `:nth-child(${[...p.children].indexOf(el) + 1})`; const b = el.closest('section,figure,header,footer,main'); return (b && b !== el ? (b.tagName.toLowerCase() + (b.className ? '.' + String(b.className).trim().split(/\s+/)[0] : '') + ' ') : '') + s; };
  const vazute = new Set();
  const E = [];
  for (const el of document.querySelectorAll('*')) for (const a of el.getAnimations()) {
    if (vazute.has(el) || !(typeof ViewTimeline !== 'undefined' && a.timeline instanceof ViewTimeline)) continue;
    if (!el.getClientRects().length) continue;
    vazute.add(el);
    const citat = el.matches('.ink-w');
    const rs = String(a.rangeStart?.rangeName ?? getComputedStyle(el).animationRangeStart ?? '');
    E.push({ el, a, citat, tip: citat ? 'citat' : rs.includes('entry') ? 'intrare' : 'altele', bloc: citat ? (el.closest('blockquote') || el.parentElement) : null, sel: sel(el), start: null, final: null });
  }
  const prog = (a) => { const p = a.effect.getComputedTiming().progress; return p === null ? 0 : p; };
  const poz = (e) => { const r = (e.bloc || e.el).getBoundingClientRect(); return Math.round(((e.bloc ? r.top + r.height / 2 : r.top) / vh) * 1000) / 10; };
  scrollTo(0, 0); await raf(); await raf();
  for (const e of E) e.primulEcran = e.el.getBoundingClientRect().top < vh;
  const max = document.documentElement.scrollHeight - vh;
  for (let y = 0; y <= max + pas; y += pas) {
    scrollTo(0, Math.min(y, max)); await raf();
    for (const e of E) {
      if (e.start === null && prog(e.a) > 0.001) e.start = poz(e);
      if (e.final === null && prog(e.a) >= 0.999) e.final = poz(e);
    }
    if (y >= max) break;
  }
  scrollTo(0, max); await new Promise((r) => setTimeout(r, 500)); await raf();
  return { vh, max, el: E.map((e) => ({ sel: e.sel, tip: e.tip, bloc: e.bloc ? sel(e.bloc) : null, primulEcran: e.primulEcran, pozCapat: poz(e), start: e.start, final: e.final, blocat: prog(e.a) < 0.999 })) };
};

const stat = (v) => { if (!v.length) return null; const s = [...v].sort((a, b) => a - b); const m = s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; return { min: s[0], med: Math.round(m * 10) / 10, max: s[s.length - 1], n: s.length }; };
const mij = ([a, b]) => (a + b) / 2;
const inInterval =(x, [a, b]) => x !== null && x !== undefined && x >= a && x <= b;

let srv, br, pica = false;
const R = { pas, ecrane: {}, lipsa: [] };
const linii = [];
try {
  let base = arg('base');
  if (!base) {
    execFileSync('npm', ['run', 'build'], { cwd: root, stdio: 'ignore' });
    const port = await portLiber();
    base = `http://127.0.0.1:${port}`;
    srv = spawn('npm', ['run', 'preview', '--', '--port', String(port), '--host', '127.0.0.1'], { cwd: root, detached: true, stdio: 'ignore' });
    for (let i = 0; ; i++) { try { await fetch(base); break; } catch { if (i > 60) throw new Error('preview nu răspunde'); await new Promise((r) => setTimeout(r, 500)); } }
  }
  br = await chromium.launch({ executablePath: exe });
  for (const [w, h] of ecrane) {
    const k = `${w}x${h}`;
    R.ecrane[k] = {};
    const ctx = await br.newContext({ viewport: { width: w, height: h }, reducedMotion: 'no-preference' });
    await ctx.addInitScript(() => { try { sessionStorage.setItem('light', 'day'); } catch {} });
    const page = await ctx.newPage();
    const tot = { intrare: { start: [], final: [] }, altele: { start: [], final: [] }, citat: { start: [], final: [] } };
    const blocate = [];
    for (const p of pagini) {
      const res = await page.goto(base + p, { waitUntil: 'load' });
      if (!res || res.status() >= 400) { if (!R.lipsa.includes(p)) R.lipsa.push(p); continue; }
      await page.waitForTimeout(300);
      const m = await page.evaluate(masoara, pas);
      const blocuri = {};
      for (const e of m.el) {
        if (e.blocat) blocate.push(`${p} ${e.sel}`);
        if (e.tip === 'citat') { (blocuri[e.bloc] ||= []).push(e); continue; }
        const t = tot[e.tip], g = porti[e.tip] || porti.intrare;
        if (e.primulEcran) continue;
        if (e.start !== null && e.pozCapat <= mij(g.start)) t.start.push(e.start);
        if (e.final !== null && e.pozCapat <= mij(g.final)) t.final.push(e.final);
      }
      const citate = [];
      for (const [b, ws] of Object.entries(blocuri)) {
        const g = porti.citat, capat = ws[0].pozCapat;
        const okS = !ws[0].primulEcran && capat <= mij(g.start), okF = !ws[0].primulEcran && capat <= mij(g.final) && ws.every((x) => x.final !== null);
        const c = { bloc: b, cuvinte: ws.length, start: ws.find((x) => x.start !== null)?.start ?? null, final: ws.every((x) => x.final !== null) ? Math.min(...ws.map((x) => x.final)) : null, exclusStart: !okS, exclusFinal: !okF };
        citate.push(c);
        if (okS && c.start !== null) tot.citat.start.push(c.start);
        if (okF) tot.citat.final.push(c.final);
        const bun = (!okS || inInterval(c.start, g.start)) && (!okF || inInterval(c.final, g.final));
        if (!bun) pica = true;
        linii.push(`${k} ${p} — citat${citate.length}: start ${c.start}${okS ? '' : ' (exclus)'} · final ${c.final}${okF ? '' : ' (exclus)'} → ${bun ? 'OK' : 'PICĂ'} (țintă ${g.start.join('–')} / ${g.final.join('–')})`);
      }
      R.ecrane[k][p] = { vh: m.vh, scrollMax: m.max, elemente: m.el, citate };
    }
    const si = stat(tot.intrare.start), fi = stat(tot.intrare.final), g = porti.intrare;
    const bunI = si && fi ? inInterval(si.med, g.start) && inInterval(fi.med, g.final) : false;
    if (!bunI) pica = true;
    const f = (s) => (s ? `med ${s.med} (min ${s.min}, max ${s.max}, n ${s.n})` : '—');
    linii.push(`${k} toate — intrari: start ${f(si)} · final ${f(fi)} → ${bunI ? 'OK' : 'PICĂ'} (țintă ${g.start.join('–')} / ${g.final.join('–')})`);
    const sa = stat(tot.altele.start), fa = stat(tot.altele.final);
    linii.push(`${k} toate — altele (fără poartă): start ${f(sa)} · final ${f(fa)}`);
    const sc = stat(tot.citat.start), fc = stat(tot.citat.final);
    linii.push(`${k} toate — citate (centru): start ${f(sc)} · final ${f(fc)}`);
    linii.push(`${k} blocate_la_capat: ${blocate.length}${blocate.length ? ' — ' + blocate.slice(0, 6).join('; ') + (blocate.length > 6 ? ` … +${blocate.length - 6}` : '') : ''}`);
    if (blocate.length) pica = true;
    R.ecrane[k].rezumat = { intrare: { start: si, final: fi }, altele: { start: sa, final: fa }, citat: { start: sc, final: fc }, blocate_la_capat: blocate };
    await ctx.close();
  }
  if (R.lipsa.length) linii.push(`pagini lipsă (sărite): ${R.lipsa.join(', ')}`);
  mkdirSync(dirname(resolve(root, out)), { recursive: true });
  writeFileSync(resolve(root, out), JSON.stringify(R, null, 1));
  console.log(linii.join('\n'));
  console.log(`porți: ${pica ? 'PICĂ' : 'OK'}${flag('fara-porti') ? ' (ignorate)' : ''} · ${out}`);
} finally {
  if (br) await br.close();
  if (srv && srv.exitCode === null) { try { process.kill(-srv.pid, 'SIGTERM'); } catch {} }
}
process.exit(pica && !flag('fara-porti') ? 1 : 0);
