// Renders the link-preview pictures (1200×630) from the site itself, so they always show its real covers:
//   social-preview.png            the site's own card
//   og/<author>/<title>.jpg       one for every book that mentions another, or is mentioned in two books or more, drawn as a
//                                 path: the books that mention it → its cover → the books it mentions
// The drawing is tools/share-card.js. Run from the repo root after `npm run bj:build`, then re-run bj:build so the
// edge function's data picks up the new images:
//   node tools/render-og.mjs [--force] [--site] [key …]      (npm run bj:og)
// Only cards whose content changed are re-rendered (og/manifest.json records what each one shows).
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2), FORCE = args.includes('--force'), SITE = args.includes('--site'), ONLY = args.filter((a) => !a.startsWith('--'));
// bump when tools/share-card.js or the covers change, so every card is re-rendered
const CARD_VERSION = 5, PORT = 8931 + (process.pid % 900);
const root = path.resolve('.'), OUT = path.join(root, 'og'), MANIFEST = path.join(OUT, 'manifest.json');

const ctx = { window: {} }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync('bookjumpr-data.js', 'utf8'), ctx);
const { NODES, MENTIONS } = ctx.window.BookJumprData, outs = {}, named = {};
for (const [a, b] of MENTIONS) if (a !== b && NODES[a] && NODES[b]) { (outs[a] = outs[a] || new Set()).add(b); (named[b] = named[b] || new Set()).add(a); }
const face = (k) => [NODES[k][0], NODES[k][1], NODES[k][2], NODES[k][4]], pop = (k) => (named[k] ? named[k].size : 0);
const top8 = (set) => [...set].sort((x, y) => pop(y) - pop(x) || (x < y ? -1 : 1)).slice(0, 8).map(face);
// a book's card shows both sides of its path: the books that mention it and the books it mentions
const side = (k) => named[k] ? [named[k].size, top8(named[k])] : [0, []];
const jobs = Object.keys(outs).filter((k) => !ONLY.length || ONLY.includes(k)).sort().map((k) => ({
  k, sig: JSON.stringify([CARD_VERSION, 'path', face(k), outs[k].size, top8(outs[k]), ...side(k)]),
}));
// books that mention nothing but are mentioned in two books or more: the books that mention them ('by' keeps the old cards'
// signatures as they were). One mention would make a card of a single cover, for thousands of books.
const byOnly = new Set(Object.keys(named).filter((k) => !outs[k] && named[k].size >= 2));
for (const k of [...byOnly].filter((k) => !ONLY.length || ONLY.includes(k)).sort()) jobs.push({ k, sig: JSON.stringify([CARD_VERSION, 'path', face(k), 0, [], ...side(k)]) });
// authors with two books or more get one too, at og/<author>.jpg
const who = {}; for (const k in NODES) (who[k.split('/')[0]] = who[k.split('/')[0]] || []).push(k);
const authors = new Set(Object.keys(who).filter((a) => who[a].length > 1 && !/^(anonymous|unknown|various|traditional)$/.test(a)));
for (const a of [...authors].sort()) if (!ONLY.length || ONLY.includes(a)) jobs.push({ k: a, author: true, sig: JSON.stringify([CARD_VERSION, 'a1', who[a].sort().map((k) => [...face(k), pop(k), outs[k] ? outs[k].size : 0])]) });
const manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : {};
const file = (k) => path.join(OUT, k + '.jpg');
const todo = SITE ? [] : jobs.filter((j) => FORCE || manifest[j.k] !== j.sig || !fs.existsSync(file(j.k)));
// drop cards for books no longer in a mention, and authors down to one book
if (!ONLY.length) for (const k of Object.keys(manifest)) if (!outs[k] && !byOnly.has(k) && !authors.has(k)) { fs.rmSync(file(k), { force: true }); delete manifest[k]; }
console.log(`${jobs.length} cards, ${todo.length} to render`);

if (todo.length || SITE || FORCE) {
  const srv = spawn(process.execPath, ['tools/serve.mjs', String(PORT)], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 900));
  const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  let done = 0, next = 0; const failed = [];
  const worker = async (n) => {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    let errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto(`http://localhost:${PORT}/about`); await page.waitForSelector('.ab .cv');
    await page.addScriptTag({ path: path.join(root, 'tools/share-card.js') }); await page.waitForFunction(() => window.BJCardReady && window.BJCardReady());
    await page.evaluate(() => document.fonts.ready);
    if (n === 0 && (SITE || FORCE)) {
      await page.evaluate(() => window.BJCard.site()); await page.waitForTimeout(700); await page.screenshot({ path: 'social-preview.png' });
      // a 256-colour palette keeps it sharp at a fraction of the size
      execFileSync('python3', ['-c', "from PIL import Image\nImage.open('social-preview.png').convert('RGB').quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG).save('social-preview.png', optimize=True)"]);
      console.log('wrote social-preview.png');
    }
    while (next < todo.length) {
      const j = todo[next++]; errs = [];
      const bad = await page.evaluate(async ([k, author]) => { if (author) { if (window.BJCard.author(k) === false) return 'skip'; } else window.BJCard.book(k); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return window.BJCard.check(); }, [j.k, !!j.author]);
      if (bad === 'skip') continue;
      if (errs.length || bad) { failed.push(j.k + ' ' + (errs[0] || bad)); continue; }
      fs.mkdirSync(path.dirname(file(j.k)), { recursive: true });
      await page.screenshot({ path: file(j.k), type: 'jpeg', quality: 96 });
      manifest[j.k] = j.sig; if (++done % 200 === 0) console.log(`  ${done}/${todo.length}`);
    }
  };
  await Promise.all([0, 1, 2, 3].slice(0, Math.max(1, Math.min(4, todo.length))).map(worker));
  await browser.close(); srv.kill();
  // squeeze them with Pillow: progressive, optimised, about half the size with no visible difference
  if (done) execFileSync('python3', ['-c', `import sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
def go(f):
    i = Image.open(f).convert('RGB'); i.save(f, quality=72, optimize=True, progressive=True)
if __name__ == '__main__':
    with ThreadPoolExecutor(4) as p: list(p.map(go, sys.stdin.read().splitlines()))`], { input: todo.map((j) => file(j.k)).filter((f) => fs.existsSync(f)).join('\n') });
  console.log(`rendered ${done}${failed.length ? ', FAILED ' + failed.length + ': ' + failed.slice(0, 8).join(' | ') : ''}`);
  if (failed.length) process.exitCode = 1;
}
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(MANIFEST, JSON.stringify(Object.fromEntries(Object.entries(manifest).sort()), null, 0));
