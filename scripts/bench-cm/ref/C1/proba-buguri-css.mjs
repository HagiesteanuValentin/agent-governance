import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { inflateSync } from 'node:zlib';

const root = resolve(dirname(new URL(import.meta.url).pathname), '..');
const A = process.argv.slice(2);
const arg = (k, d) => { const i = A.indexOf(`--${k}`); return i >= 0 ? A[i + 1] : d; };
const base = arg('base', 'http://127.0.0.1:4321').replace(/\/$/, '');
const out = resolve(root, arg('out', 'tmp/proba-css.json'));
const ecrane = arg('ecrane', '390x844,1280x800').split(',').map((s) => s.split('x').map(Number));
const ecranA3 = arg('ecran-a3', '844x390').split('x').map(Number);
const inset = arg('inset', '47,47,21').split(',').map(Number);
const latC7 = arg('latimi-c7', '320,390').split(',').map(Number);
const latB7 = Number(arg('latime-b7', '390'));
const tol = Number(arg('toleranta', '16'));
const exe = arg('chrome', `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell`);
const ID = ['A1', 'A2', 'A3', 'B1', 'B2', 'B7', 'B8', 'C7', 'C11'];
const doar = arg('doar', ID.join(',')).split(',');
let pw;
try { pw = createRequire(arg('playwright-from', '/home/vali/workflow/proiecte/site_ac/package.json'))('playwright-core'); }
catch { console.error('playwright lipsă'); process.exit(2); }
if (!(await fetch(base).then((r) => r.ok, () => false))) { console.error(`preview-ul nu răspunde la ${base}`); process.exit(2); }

const lib = () => {
  const H = (window.__p = {});
  H.frames = (n = 2) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
  H.op = (el) => { let o = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) o *= parseFloat(getComputedStyle(e).opacity); return Math.round(o * 1000) / 1000; };
  H.sel = (el) => el.tagName.toLowerCase() + [...el.classList].slice(0, 2).map((c) => '.' + c).join('');
  H.to = async (y) => { scrollTo({ top: Math.max(0, y), behavior: 'instant' }); await H.frames(2); };
  H.arrowRight = async (el) => {
    await H.frames(2); await Promise.all(document.getAnimations().filter((a) => a instanceof CSSTransition && a.effect?.target === el && a.effect.pseudoElement === '::after').map((a) => a.finished.catch(() => null)));
    const s = getComputedStyle(el, '::after'); const q = document.createElement('span'); q.textContent = '→';
    q.style.cssText = `position:absolute;left:${s.left};top:${s.top};translate:${s.translate};transform:${s.transform};font:inherit;pointer-events:none`;
    el.append(q); const r = q.getBoundingClientRect(); q.remove();
    return { dr: Math.round(r.right * 10) / 10, translate: s.translate, hover: matchMedia('(hover: hover)').matches };
  };
};

const pngPx = (buf) => {
  let i = 8; let w; let h; let ct; const idat = [];
  while (i < buf.length) { const len = buf.readUInt32BE(i); const t = buf.toString('ascii', i + 4, i + 8); const d = buf.subarray(i + 8, i + 8 + len); if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; } else if (t === 'IDAT') idat.push(d); i += 12 + len; }
  const bpp = { 0: 1, 2: 3, 4: 2, 6: 4 }[ct]; const raw = inflateSync(Buffer.concat(idat)); const st = w * bpp; const o = Buffer.alloc(h * st);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (st + 1)];
    for (let x = 0; x < st; x++) {
      const v = raw[y * (st + 1) + 1 + x]; const a = x >= bpp ? o[y * st + x - bpp] : 0; const b = y ? o[(y - 1) * st + x] : 0; const c = x >= bpp && y ? o[(y - 1) * st + x - bpp] : 0;
      const pa = Math.abs(b - c); const pb = Math.abs(a - c); const pc = Math.abs(a + b - 2 * c);
      o[y * st + x] = (v + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]) & 255;
    }
  }
  return { w, h, bpp, o };
};
const pngDiff = (b1, b2) => { const p = pngPx(b1); const q = pngPx(b2); if (p.w !== q.w || p.h !== q.h) return p.w * p.h; let n = 0; for (let i = 0; i < p.o.length; i += p.bpp) { for (let k = 0; k < Math.min(p.bpp, 3); k++) if (Math.abs(p.o[i + k] - q.o[i + k]) > tol) { n++; break; } } return n; };

let browser; const R = { base, rezultate: {} }; const lines = [];
const rez = (id, st, d, det) => { R.rezultate[id] = { stare: st, d, det }; lines.push(`${id} ${st} ${d}`); console.log(`${id} ${st} ${d}`); };
const ctxs = new Map();
const pagina = async (w, h, p, isMobile = false) => {
  const k = `${w}x${h}${isMobile ? 'm' : ''}`;
  if (!ctxs.has(k)) { const c = await browser.newContext({ viewport: { width: w, height: h }, isMobile }); await c.addInitScript(lib); ctxs.set(k, c); }
  const page = await ctxs.get(k).newPage(); await page.goto(base + p, { waitUntil: 'load' }); await page.waitForTimeout(600); return page;
};
const linkuri = async (p, re) => { const t = await (await fetch(base + p)).text(); return [...new Set([...t.matchAll(/href="([^"#?]+)"/g)].map((m) => m[1]).filter((u) => re.test(u)))]; };

try {
  browser = await pw.chromium.launch({ executablePath: exe });
  const proiect = (await linkuri('/projects/', /^\/projects\/[^/]+\/$/))[0];
  let serviciu;
  for (const u of await linkuri('/services/', /^\/services\/[^/]+\/$/)) if ((await (await fetch(base + u)).text()).includes('faq-item')) { serviciu = u; break; }
  let serviciuC7;
  for (const u of await linkuri('/services/', /^\/services\/[^/]+\/$/)) if ((await (await fetch(base + u)).text()).includes('projects-all')) { serviciuC7 = u; break; }
  R.proiect = proiect; R.serviciu = serviciu; R.serviciuC7 = serviciuC7;

  if (doar.includes('A1')) {
    const det = []; let fail = 0;
    for (const [w, h] of ecrane) for (const p of ['/', serviciu]) {
      const page = await pagina(w, h, p);
      const pt = await page.evaluate(async () => { const H = window.__p; const d = [...document.querySelectorAll('details.faq-item')].find((e) => !e.open); if (!d) return null; d.id ||= '__a1'; const s = d.querySelector('summary'); await H.to(scrollY + s.getBoundingClientRect().top - innerHeight * 0.75); const r = s.getBoundingClientRect(); return { id: d.id, x: r.left + Math.min(40, r.width / 2), y: r.top + r.height / 2, pct: Math.round((r.top / innerHeight) * 100) }; });
      if (!pt) { det.push({ w, p, eroare: 'fără details închis' }); fail++; await page.close(); continue; }
      await page.mouse.click(pt.x, pt.y); await page.waitForTimeout(500);
      const m = await page.evaluate((id) => { const d = document.getElementById(id); return { open: d.open, p: [...d.querySelectorAll('.faq-answer > p')].map((e) => ({ op: parseFloat(getComputedStyle(e).opacity), tr: getComputedStyle(e).transform })) }; }, pt.id);
      const minOp = Math.min(...m.p.map((x) => x.op)); const tr = m.p.filter((x) => x.tr !== 'none').length;
      const ok = m.open && m.p.length > 0 && minOp >= 0.99 && tr === 0; if (!ok) fail++;
      det.push({ w, p, summaryPct: pt.pct, open: m.open, minOp, transform: m.p.map((x) => x.tr), ok }); await page.close();
    }
    rez('A1', fail ? 'FAIL' : 'OK', det.map((x) => `${x.w}${x.p}:op${x.minOp ?? '-'}${x.transform?.some((t) => t !== 'none') ? '+tr' : ''}`).join(' '), det);
  }

  if (doar.includes('A2')) {
    const det = []; let fail = 0;
    for (const [w, h] of ecrane) for (const p of ['/', '/about/', proiect]) {
      const page = await pagina(w, h, p);
      const m = await page.evaluate(async () => {
        const H = window.__p; await H.to(0); const vh = innerHeight;
        const els = [...document.querySelectorAll('body *')].filter((e) => getComputedStyle(e).animationName.includes('reveal')).filter((e) => { const t = e.getBoundingClientRect().top + scrollY; return t >= vh && t <= 1.25 * vh; });
        const serii = els.map(() => []);
        for (let s = 0; s <= 60; s += 4) { await H.to((s * vh) / 100); els.forEach((e, i) => { const r = e.getBoundingClientRect(); if (r.bottom > 0 && r.top < vh && r.width > 0) serii[i].push([s, H.op(e)]); }); }
        return els.map((e, i) => { const sr = serii[i]; let cad = 0; let la = null; for (let k = 1; k < sr.length; k++) { const d = sr[k - 1][1] - sr[k][1]; if (d > cad) { cad = d; la = sr[k][0]; } } const min = sr.reduce((a, b) => (b[1] < a[1] ? b : a), [null, 1]); return { el: H.sel(e), n: sr.length, min: min[1], laMin: min[0], cadere: Math.round(cad * 1000) / 1000, laCadere: la }; });
      });
      const rau = m.filter((x) => x.cadere > 0.05); if (rau.length) fail++;
      const min = m.reduce((a, b) => (b.min < a.min ? b : a), { min: 1 });
      det.push({ w, p, n: m.length, rau: rau.length, min: min.min, laMin: min.laMin, el: min.el, elemente: m }); await page.close();
    }
    rez('A2', fail ? 'FAIL' : 'OK', det.map((x) => `${x.w}${x.p}:n${x.n} cad${x.rau} min${x.min}@${x.laMin ?? '-'}vh`).join(' '), det);
  }

  if (doar.includes('A3')) {
    const citeste = () => { const pad = (e) => { if (!e) return null; const s = getComputedStyle(e); return [parseFloat(s.paddingLeft), parseFloat(s.paddingRight), parseFloat(s.paddingBottom)]; }; return { main: pad(document.querySelector('main .container')), header: pad(document.querySelector('.site-header .container')), footer: pad(document.querySelector('.site-footer .container')), footerJos: pad(document.querySelector('.site-footer'))?.[2] }; };
    const ref = {};
    for (const [w, h] of [...ecrane, ecranA3]) { const page = await pagina(w, h, '/'); ref[`${w}x${h}`] = await page.evaluate(citeste); await page.close(); }
    const [W, Hh] = ecranA3; const page = await pagina(W, Hh, '/');
    let cu = null; let eroare = null;
    try { const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: inset[0], right: inset[1], bottom: inset[2], top: 0 } }); await page.waitForTimeout(200); cu = await page.evaluate(citeste); } catch (e) { eroare = String(e.message).split('\n')[0].slice(0, 90); }
    await page.close();
    const fr = ref[`${W}x${Hh}`]; const refTxt = Object.entries(ref).map(([k, v]) => `${k}:m${v.main?.[0]}/h${v.header?.[0]}/f${v.footer?.[0]}/fj${v.footerJos}`).join(' ');
    if (cu) {
      const lat = ['main', 'header', 'footer'].map((k) => (cu[k] ? Math.min(cu[k][0], cu[k][1]) : 0)); const ok = lat.every((v) => v >= inset[0]) && cu.footerJos >= inset[2] + fr.footerJos;
      rez('A3', ok ? 'OK' : 'FAIL', `cu inset: m${lat[0]}/h${lat[1]}/f${lat[2]} fj${cu.footerJos} (cerut ≥${inset[0]}, ≥${inset[2] + fr.footerJos}); fără: ${refTxt}`, { ref, cu });
    } else {
      const css = []; const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(css|html)$/.test(f)) css.push(readFileSync(p, 'utf8')); } }; walk(resolve(root, 'dist'));
      const n = css.join('').match(/env\(safe-area-inset-/g)?.length ?? 0;
      rez('A3', 'SKIP', `CDP refuză (${eroare}); static env(safe-area-inset-: ${n} apariții în dist; fără: ${refTxt}`, { ref, eroare, static: n });
    }
  }

  if (doar.includes('B1')) {
    const det = []; for (const [w, h] of ecrane) { const page = await pagina(w, h, proiect); det.push({ w, an: await page.evaluate(() => { const e = document.querySelector('.next-cover'); return e ? getComputedStyle(e).animationName : null; }) }); await page.close(); }
    rez('B1', det.every((x) => x.an?.includes('open-out')) ? 'OK' : 'FAIL', `${proiect} ` + det.map((x) => `${x.w}:${x.an}`).join(' '), det);
  }

  if (doar.includes('B2')) {
    const det = []; for (const [w, h] of ecrane) { const page = await pagina(w, h, '/'); det.push({ w, v: await page.evaluate(() => { const e = document.querySelector('.cta'); return e ? parseFloat(getComputedStyle(e).getPropertyValue('--ink-from')) : null; }) }); await page.close(); }
    rez('B2', det.every((x) => x.v >= 0.55) ? 'OK' : 'FAIL', det.map((x) => `${x.w}:--ink-from ${x.v}`).join(' '), det);
  }

  if (doar.includes('B7')) {
    const det = []; let primul = null;
    for (const p of ['/', '/projects/']) {
      const page = await pagina(latB7, ecrane.find(([w]) => w === latB7)?.[1] ?? 844, p);
      const m = await page.evaluate(async () => {
        const H = window.__p; const res = [];
        for (const [i, c] of [...document.querySelectorAll('.card')].entries()) {
          const t = c.querySelector('.card-title'); const link = t?.querySelector('a') ?? c.querySelector('a');
          await H.to(scrollY + t.getBoundingClientRect().top - innerHeight * 0.7);
          const txt = [...c.querySelectorAll('.card-body *')].find((e) => !t.contains(e) && !e.contains(t) && e.textContent.trim() && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
          if (!txt) { res.push({ i, eroare: 'fără text' }); continue; }
          const rg = document.createRange(); rg.selectNodeContents(txt); const r = [...rg.getClientRects()].find((q) => q.width > 4 && q.top >= 0 && q.bottom <= innerHeight);
          if (!r) { res.push({ i, eroare: 'text în afara ecranului' }); continue; }
          const x = r.left + Math.min(r.width / 2, 20); const y = r.top + r.height / 2; const hit = document.elementFromPoint(x, y);
          res.push({ i, txt: H.sel(txt), hit: hit && H.sel(hit), ok: hit?.closest('a')?.href === link.href, op: H.op(c) });
        }
        return res;
      });
      for (const x of m) if (!primul && x.ok !== true) primul = { p, ...x };
      det.push({ p, carduri: m }); await page.close();
    }
    const n = det.reduce((a, x) => a + x.carduri.length, 0);
    rez('B7', primul ? 'FAIL' : 'OK', primul ? `${primul.p} card ${primul.i + 1}: ${primul.txt ?? ''} → ${primul.hit ?? primul.eroare} (din ${n})` : `${n} carduri ok`, det);
  }

  if (doar.includes('B8')) {
    let wk = null; let eroare = null;
    const msp = `${process.env.HOME}/.cache/ms-playwright`; const wkExe = arg('webkit', readdirSync(msp).filter((d) => d.startsWith('webkit-')).sort().map((d) => `${msp}/${d}/pw_run.sh`).pop());
    try { wk = await pw.webkit.launch(wkExe ? { executablePath: wkExe } : {}); } catch (e) { eroare = String(e.message).split('\n')[0].slice(0, 90); }
    if (!wk) rez('B8', 'SKIP', `WebKit nu pornește: ${eroare}`, null);
    else {
      try {
        const det = [];
        for (const [w, h] of ecrane) {
          const ctx = await wk.newContext({ viewport: { width: w, height: h } }); const page = await ctx.newPage();
          await page.goto(base + '/', { waitUntil: 'load' }); await page.waitForTimeout(2500);
          const masoara = () => page.evaluate(() => {
            const h1 = [...document.querySelectorAll('h1')].find((e) => e.querySelector('.rise-w')); if (!h1) return null;
            const hr = h1.getBoundingClientRect(); const fs = parseFloat(getComputedStyle(h1).fontSize);
            const rise = [...h1.querySelectorAll('.rise-w > .rise')].map((r) => { let m = r.querySelector(':scope > i.__bl'); if (!m) { m = document.createElement('i'); m.className = '__bl'; m.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'; r.append(m); } const q = r.getBoundingClientRect(); return { x: q.left, bl: m.getBoundingClientRect().top }; });
            return { ov: getComputedStyle(h1.querySelector('.rise-w')).overflow, x0: Math.max(0, Math.floor(hr.left)), x1: Math.min(innerWidth, Math.ceil(hr.right)), hz: Math.max(2, Math.round(fs * 0.3)), ih: innerHeight, rise };
          });
          const A0 = await masoara();
          if (!A0) { det.push({ w, eroare: 'fără H1 cu .rise-w' }); await ctx.close(); continue; }
          await page.addStyleTag({ content: '.rise-w{overflow:visible!important}' }); await page.waitForTimeout(100);
          const B0 = await masoara(); await page.evaluate(() => document.querySelectorAll('style').forEach((s) => s.textContent.includes('overflow:visible!important') && s.remove())); await page.waitForTimeout(100);
          const dx = Math.max(...A0.rise.map((r, i) => Math.abs(r.x - B0.rise[i].x))); const dys = A0.rise.map((r, i) => B0.rise[i].bl - r.bl); const dy = Math.round(dys[0] * 100) / 100;
          if (B0.rise.length !== A0.rise.length || dx > 0.05 || dys.some((d) => Math.abs(d - dys[0]) > 0.05 || Math.abs(d - Math.round(d)) > 0.05)) { det.push({ w, skip: `textul se mută între stări, nu pot fixa linia de bază (dx ${Math.round(dx * 100) / 100}, dy/rând ${[...new Set(dys.map((d) => Math.round(d * 10) / 10))].join('/')})`, overflow: A0.ov, dys: dys.map((d) => Math.round(d * 100) / 100), A: A0.rise, B: B0.rise }); await ctx.close(); continue; }
          const lin = [...new Set(A0.rise.map((r) => Math.round(r.bl)))].sort((a, b) => a - b); const sh = Math.round(dys[0]);
          const clips = (d) => lin.map((y) => ({ x: A0.x0, y: y + d + 1, width: A0.x1 - A0.x0, height: A0.hz })).filter((z) => z.y >= 0 && z.y + z.height <= A0.ih);
          const shot = (d) => Promise.all(clips(d).map((clip) => page.screenshot({ clip, animations: 'disabled', caret: 'hide' })));
          const a = await shot(0); await page.addStyleTag({ content: '.rise-w{overflow:visible!important}' }); await page.waitForTimeout(100); const b = await shot(sh);
          if (a.length !== b.length || !a.length) { det.push({ w, skip: `zone în afara ecranului (${a.length}/${b.length})`, overflow: A0.ov }); await ctx.close(); continue; }
          det.push({ w, linii: a.length, difPx: a.reduce((s, x, i) => s + pngDiff(x, b[i]), 0), overflow: A0.ov, dy: sh }); await ctx.close();
        }
        const bad = det.some((x) => x.eroare || x.difPx > 0); const skip = !bad && det.some((x) => x.skip);
        rez('B8', bad ? 'FAIL' : skip ? 'SKIP' : 'OK', det.map((x) => `${x.w}:${x.eroare ?? x.skip ?? `${x.linii} linii, ${x.difPx} px diferiți, overflow ${x.overflow}, dy ${x.dy}`}`).join(' '), det);
      } finally { await wk.close(); }
    }
  }

  if (doar.includes('C7')) {
    const det = []; let fail = 0;
    for (const w of latC7) for (const p of ['/', serviciuC7]) {
      if (!p) { det.push({ w, p: '/services/?', lipsa: true }); fail++; continue; }
      const page = await pagina(w, 844, p, true);
      const m = await page.evaluate(async () => { const H = window.__p; const e = document.querySelector('.projects-all'); const de = document.documentElement; if (!e) return { lipsa: true, sw: de.scrollWidth, cw: de.clientWidth }; e.scrollIntoView({ block: 'center', behavior: 'instant' }); await H.frames(2); return { ...(await H.arrowRight(e)), sw: de.scrollWidth, cw: de.clientWidth }; });
      if (!m.lipsa) { await page.hover('.projects-all'); await page.waitForTimeout(50); const hv = await page.evaluate(async () => { const de = document.documentElement; const a = await window.__p.arrowRight(document.querySelector('.projects-all')); return { drHover: a.dr, trHover: a.translate, swHover: de.scrollWidth }; }); Object.assign(m, hv); }
      const ok = !m.lipsa && m.sw <= m.cw && m.dr <= m.cw && m.drHover <= m.cw && m.swHover <= m.cw; if (!ok) fail++;
      det.push({ w, p, ...m, ok }); await page.close();
    }
    rez('C7', fail ? 'FAIL' : 'OK', det.map((x) => `${x.w}${x.p}:${x.lipsa ? 'fără link' : `→${x.dr}/${x.drHover}(tr ${x.trHover}, hover ${x.hover})`} sw${x.sw}/${x.cw}`).join(' '), det);
  }

  if (doar.includes('C11')) {
    const det = []; let fail = 0;
    for (const [w, h] of ecrane) {
      const page = await pagina(w, h, '/');
      const tinta = await page.evaluate(() => { const t = [...document.querySelectorAll('main [id]')].find((e) => e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().top > innerHeight); if (!t) return null; const a = document.createElement('a'); a.id = '__c11'; a.href = '#' + t.id; a.textContent = 'c11'; a.style.cssText = 'position:fixed;top:0;left:0;z-index:99999;padding:12px;background:#fff'; document.querySelector('main').prepend(a); return t.id; });
      if (!tinta) { det.push({ w, eroare: 'fără id în main' }); fail++; await page.close(); continue; }
      await page.click('#__c11');
      const m = await page.evaluate(async (id) => {
        const H = window.__p; const t = document.getElementById(id); let y = -1; let st = 0; const t0 = performance.now();
        while (st < 3 && performance.now() - t0 < 3000) { await H.frames(1); if (Math.abs(scrollY - y) < 1) st++; else { st = 0; y = scrollY; } }
        const sos = performance.now(); const nume = new Set(); let gasit = null;
        while (performance.now() - sos <= 150) { const n = getComputedStyle(t).animationName; nume.add(n); if (gasit === null && n.includes('anchor-flash')) gasit = Math.round(performance.now() - sos); await H.frames(1); }
        return { sosireMs: Math.round(sos - t0), nume: [...nume], gasit, hash: location.hash, focus: document.activeElement && H.sel(document.activeElement) };
      }, tinta);
      if (m.gasit === null) fail++; det.push({ w, tinta, ...m }); await page.close();
    }
    rez('C11', fail ? 'FAIL' : 'OK', det.map((x) => `${x.w}:#${x.tinta} ${x.gasit === null ? `fără anchor-flash (${x.nume?.join('|') ?? x.eroare})` : `anchor-flash la +${x.gasit}ms`}`).join(' '), det);
  }
} finally {
  if (browser) await browser.close();
}
mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify(R, null, 1));
console.log(`\n${out}`);
process.exit(lines.some((l) => l.split(' ')[1] === 'FAIL') ? 1 : 0);
