// Usage and flags: scripts/SCRIPTS.md «verify.mjs»
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = new URL('..', import.meta.url).pathname;
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const ALL = 'date,montaj-date,montaj,catalog,produs,quote,tava,admin,editabil,tranzitii,stari,bfcache,js,img,extern,text,capture,lighthouse';
const only = arg('only', ALL).split(',');
const port = arg('port', '4331'), runs = +arg('runs', '3'), widths = arg('widths', '320,390,768,1200');
const out = join(root, arg('out', 'tmp/verify'));
const cache = join(process.env.HOME, '.cache/ms-playwright');
const chrome = arg('chrome', join(cache, readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().pop(), 'chrome-linux64/chrome'));
const npx = join(process.env.HOME, '.npm/_npx');
const lhLocal = existsSync(npx) ? readdirSync(npx).map((d) => join(npx, d, 'node_modules/lighthouse')).filter((d) => existsSync(join(d, 'cli/index.js')))
  .sort((a, b) => JSON.parse(readFileSync(join(b, 'package.json'))).version.localeCompare(JSON.parse(readFileSync(join(a, 'package.json'))).version, undefined, { numeric: true }))[0] : null;
const lhCli = arg('lh-cli', lhLocal ? join(lhLocal, 'cli/index.js') : null);

const rows = [];
const row = (ok, name, detail = '') => { rows.push({ ok, name, detail }); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} ${detail}`); };
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; }).sort();
const srcHash = () => { const h = createHash('sha256'); for (const f of walk(join(root, 'src'))) h.update(relative(root, f)).update(readFileSync(f)); return h.digest('hex').slice(0, 12); };
const htmlFiles = () => walk(join(root, 'dist')).filter((f) => f.endsWith('.html'));
const pageOf = (f) => '/' + relative(join(root, 'dist'), f).replace(/index\.html$/, '');
const floors = readdirSync(join(root, 'src/content/floors')).filter((f) => f.endsWith('.md')).map((f) => {
  const t = readFileSync(join(root, 'src/content/floors', f), 'utf8');
  return { slug: f.replace(/\.md$/, ''), material: t.match(/^material: (\w+)/m)[1], order: +(t.match(/^order: (\d+)/m)?.[1] ?? 999) };
}).sort((a, b) => a.order - b.order);
const products = ['hardwood', 'vinyl', 'tile'].map((m) => `/floors/${floors.find((f) => f.material === m).slug}/`);
const lhPages = arg('lh', ['/', '/floors/', ...products, '/services/', '/samples/', '/about/'].join(',')).split(',');
const shotPages = ['/', '/floors/', ...products, '/services/', '/samples/', '/samples/thanks/', '/samples/error/', '/about/', '/404.html'];

const covers = (txt) => {
  let j; try { j = JSON.parse(txt.trim().split('\n').filter((l) => l.startsWith('{')).pop()); } catch { return []; }
  return Object.entries(j).flatMap(([p, ws]) => Object.entries(ws ?? {}).filter(([, r]) => r && typeof r === 'object').flatMap(([w, r]) => [...(r.coverTop ?? []), ...(r.coverBottom ?? []), ...(r.coverFull ?? []), ...(r.readout?.bad ?? []), ...(r.fullBar?.clipped ? ['bara tăiată'] : []), ...(r.shift > 0 ? [`shift ${r.shift}`] : [])].map((c) => `${p} ${w}: ${c}`)));
};
const sub = (name, script, args = [], timeout = 900000, summary = null) => {
  const t0 = Date.now();
  const r = spawnSync('node', [join(root, 'scripts', script), ...args], { cwd: root, encoding: 'utf8', timeout, maxBuffer: 1 << 26 });
  const txt = `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
  const bad = summary ? summary(r.stdout ?? '') : txt.split('\n').filter((l) => /^\s*FAIL\b/.test(l)).map((l) => l.replace(/^\s*FAIL\s*/, '').slice(0, 110));
  const ok = r.status === 0;
  row(ok, name, `exit ${r.status ?? 'timeout'}, ${Math.round((Date.now() - t0) / 1000)} s${bad.length ? `, FAIL ${bad.length}: ${bad.join(' ; ')}` : ''}${!ok && !bad.length ? ' ' + txt.trim().split('\n').slice(-2).join(' ').slice(0, 200) : ''}`);
};

for (const f of walk(join(root, 'src')).filter((f) => /\/zz-proba-[^/]*$/.test(f))) { rmSync(f); console.log(`rest de probă șters: ${relative(root, f)}`); }
mkdirSync(out, { recursive: true });
const before = srcHash();
let server;
const stop = () => { if (server && server.exitCode === null) try { process.kill(-server.pid, 'SIGTERM'); } catch {} };
process.on('SIGINT', () => { stop(); process.exit(130); });
try {
  const t0 = Date.now();
  let built = true;
  try { execFileSync('npm', ['run', 'build'], { cwd: root, stdio: 'pipe' }); } catch (e) { built = false; console.log(String(e.stdout).slice(-1500)); }
  row(built, 'build', `npm run build, ${Math.round((Date.now() - t0) / 1000)} s`);
  if (!built) throw new Error('build');

  if (only.includes('date')) sub('verifica-date', 'verifica-date.mjs');
  if (only.includes('montaj-date')) sub('verifica-montaj-date', 'verifica-montaj-date.mjs');
  if (only.includes('montaj')) sub('verifica-montaj --fps=1', 'verifica-montaj.mjs', ['--fps=1']);
  if (only.includes('catalog')) sub('verifica-catalog', 'verifica-catalog.mjs');
  if (only.includes('produs')) sub('verifica-produs', 'verifica-produs.mjs');
  if (only.includes('quote')) sub('verifica-quote', 'verifica-quote.mjs');
  if (only.includes('tava')) sub('verifica-tava', 'verifica-tava.mjs');
  if (only.includes('admin')) sub('verifica-admin', 'verifica-admin.mjs');
  if (only.includes('editabil')) sub('verifica-editabil', 'verifica-editabil.mjs', ['--port', '4393'], 900000, covers);
  if (only.includes('bfcache')) sub('verifica-bfcache', 'verifica-bfcache.mjs', ['--fara-build', '--port', '4397']);

  if (only.includes('js')) {
    const worst = [];
    for (const f of htmlFiles()) {
      const p = pageOf(f);
      if (p.startsWith('/admin')) continue;
      const seen = new Set();
      const add = (file) => { if (seen.has(file) || !existsSync(file)) return 0; seen.add(file); const s = readFileSync(file, 'utf8'); let n = gzipSync(s).length; for (const m of s.matchAll(/(?:import|from)\s*["'](\.\/[^"']+\.js)["']/g)) n += add(join(file, '..', m[1])); return n; };
      let bytes = 0;
      for (const m of readFileSync(f, 'utf8').matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
        if (/type="application\/(ld\+)?json"/.test(m[1])) continue;
        const s = m[1].match(/\bsrc="(\/[^"]+)"/);
        bytes += s ? add(join(root, 'dist', s[1])) : gzipSync(m[2]).length;
      }
      worst.push([p, bytes]);
    }
    worst.sort((a, b) => b[1] - a[1]);
    const over = worst.filter(([, b]) => b >= 10240);
    row(over.length === 0, 'js-gzip', `${worst.length} pagini, max ${worst[0][0]} ${worst[0][1]} B (< 10240)${over.length ? ', peste: ' + over.map(([p, b]) => `${p}=${b}`).join(' ') : ''}`);
  }
  if (only.includes('img')) {
    const imgs = walk(join(root, 'dist')).filter((f) => /\.(jpe?g|png|webp|avif|gif|svg)$/i.test(f)).map((f) => [relative(join(root, 'dist'), f), statSync(f).size]).sort((a, b) => b[1] - a[1]);
    const big = imgs.filter(([, s]) => s > 250 * 1024);
    row(big.length === 0, 'imagini ≤250 KB', `${imgs.length} fișiere, cea mai mare ${imgs[0][0]} ${(imgs[0][1] / 1024).toFixed(0)} KB${big.length ? ', peste: ' + big.map(([f]) => f).join(' ') : ''}`);
  }
  if (only.includes('extern')) {
    const ext = [];
    for (const f of htmlFiles()) { if (pageOf(f).startsWith('/admin')) continue; for (const m of readFileSync(f, 'utf8').matchAll(/<script\b[^>]*\bsrc="((?:https?:)?\/\/[^"]+)"/g)) ext.push(`${pageOf(f)} ${m[1]}`); }
    row(ext.length === 0, 'scripturi externe', `${ext.length} (în afară de /admin)${ext.length ? ': ' + ext.slice(0, 3).join(', ') : ''}`);
  }
  if (only.includes('text')) {
    const texts = walk(join(root, 'dist')).filter((f) => /\.(html|js|css|json|xml|txt|yml|svg|webmanifest)$/.test(f) || f.endsWith('_headers'));
    const dia = texts.filter((f) => /[ăâîșțşţĂÂÎȘȚŞŢ]/.test(readFileSync(f, 'utf8'))).map((f) => relative(root, f));
    row(dia.length === 0, 'diacritice românești în dist', `${dia.length} fișiere din ${texts.length}${dia.length ? ': ' + dia.slice(0, 4).join(' ') : ''}`);
    const lor = texts.filter((f) => /lorem|\bTODO\b/i.test(readFileSync(f, 'utf8'))).map((f) => relative(root, f));
    row(lor.length === 0, 'lorem/TODO în dist', `${lor.length} fișiere${lor.length ? ': ' + lor.slice(0, 4).join(' ') : ''}`);
  }

  if (['tranzitii', 'stari', 'capture', 'lighthouse'].some((k) => only.includes(k))) {
    server = spawn('npm', ['run', 'preview', '--', '--port', port, '--host', '127.0.0.1'], { cwd: root, detached: true, stdio: 'ignore' });
    let up = false;
    for (let i = 0; i < 60 && !up; i++) { up = await fetch(`http://127.0.0.1:${port}/`).then((r) => r.text()).then((t) => t.includes('Hollis'), () => false); if (!up) await new Promise((r) => setTimeout(r, 500)); }
    row(up, `preview :${port}`, up ? 'servește Hollis Plank & Tile' : 'nu răspunde');
  }
  if (only.includes('tranzitii')) sub('verifica-tranzitii', 'verifica-tranzitii.mjs', ['--port', port]);
  if (only.includes('stari')) sub('verifica-stari', 'verifica-stari.mjs', ['--port', port, '--out', relative(root, join(out, 'stari'))]);
  if (only.includes('capture')) {
    let txt = '';
    try { txt = execFileSync('node', [join(root, 'scripts/capture.mjs'), `http://127.0.0.1:${port}`, join(out, 'capturi'), widths, shotPages.join(',')], { maxBuffer: 1 << 24 }).toString(); }
    catch (e) { txt = String(e.stdout); }
    const lines = txt.trim().split('\n');
    const ov = lines.filter((l) => l.includes('scrollWidth=')), tg = lines.filter((l) => l.includes('targets<44'));
    const ovBad = ov.filter((l) => !l.endsWith(' OK')), tgBad = tg.filter((l) => !l.endsWith(' OK'));
    row(ov.length === shotPages.length * widths.split(',').length && ovBad.length === 0, 'capturi + overflow 0', `${ov.length} capturi (${shotPages.length} pagini × ${widths})${ovBad.length ? ', overflow: ' + ovBad.join(' ; ') : ''}`);
    row(tg.length > 0 && tgBad.length === 0, 'ținte ≥44 px', `${tg.length} pagini×lățimi${tgBad.length ? ', mici: ' + tgBad.map((l) => l.replace(/ SMALL$/, '')).join(' ; ').slice(0, 400) : ', 0 sub 44'}`);
  }
  if (only.includes('lighthouse')) {
    if (!lhCli) row(false, 'lighthouse', 'lighthouse lipsește din ~/.npm/_npx; dă --lh-cli');
    const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
    for (const p of lhCli ? lhPages : []) {
      const res = [];
      for (let i = 0; i < runs; i++) {
        const r = spawnSync('node', [lhCli, `http://127.0.0.1:${port}${p}`, '--only-categories=performance,accessibility', '--output=json', '--output-path=stdout', '--quiet', '--chrome-flags=--headless=new --no-sandbox'], { env: { ...process.env, CHROME_PATH: chrome }, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 180000 });
        try { const j = JSON.parse(r.stdout); res.push({ perf: Math.round(j.categories.performance.score * 100), a11y: Math.round(j.categories.accessibility.score * 100), lcp: j.audits['largest-contentful-paint'].numericValue, cls: j.audits['cumulative-layout-shift'].numericValue }); } catch { res.push({ perf: 0, a11y: 0, lcp: 99999, cls: 9 }); }
      }
      const m = { perf: med(res.map((r) => r.perf)), a11y: med(res.map((r) => r.a11y)), lcp: med(res.map((r) => r.lcp)), cls: med(res.map((r) => r.cls)) };
      row(m.perf >= 95 && m.a11y >= 95 && m.lcp < 2000 && m.cls <= 0.01, `lighthouse ${p}`, `perf ${m.perf} (${res.map((r) => r.perf)}) a11y ${m.a11y} LCP ${(m.lcp / 1000).toFixed(2)} s CLS ${m.cls.toFixed(3)}`);
    }
  }
} catch (e) { if (String(e.message) !== 'build') row(false, 'eroare', String(e).slice(0, 200)); }
finally {
  stop();
  const after = srcHash();
  row(after === before, 'src neschimbat', `sha256 ${before} → ${after}`);
}
console.log('\n| probă | rezultat | detaliu |\n|---|---|---|');
for (const r of rows) console.log(`| ${r.name} | ${r.ok ? 'OK' : 'FAIL'} | ${r.detail.replace(/\|/g, '/')} |`);
const fails = rows.filter((r) => !r.ok).length;
console.log(fails ? `\nFAIL ${fails}` : '\nALL OK');
process.exit(fails ? 1 : 0);
