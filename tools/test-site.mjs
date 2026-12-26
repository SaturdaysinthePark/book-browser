// Browser test of the app's routing on real URLs (/<author>/<title> instead of #/…): every kind of page loads
// without errors, clicks navigate in place (no reload), back/forward work, old #/ links are rewritten, and
// ⌘/Ctrl-click opens a new tab. Needs Playwright + Chromium (run from the repo root):
//   node tools/test-site.mjs [baseURL]      (default http://localhost:8917 — run `npm run serve` first)
import fs from 'node:fs';
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';

const BASE = (process.argv[2] || 'http://localhost:8917').replace(/\/+$/, '');
let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? '  ✓' : '  ✗'} ${msg}`); if (!cond) failed++; };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const errors = [];
const open = async (path) => {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${path}: ${e.message}`));
  page.on('response', (r) => { if (r.status() >= 400 && !/\/(nobody|favicon)/.test(r.url())) errors.push(`${path}: ${r.status()} ${r.url()}`); });
  await page.goto(BASE + path);
  await page.waitForTimeout(1500);
  return page;
};
const path = (page) => new URL(page.url()).pathname;
const h1 = (page) => page.evaluate(() => [...document.querySelectorAll('h1')].filter((e) => e.offsetParent).map((e) => e.innerText.replace(/\s+/g, ' ').trim()).join(' | '));
const seoHidden = (page) => page.evaluate(() => !document.querySelector('.bj-seo') || getComputedStyle(document.querySelector('.bj-seo')).display === 'none');
const mark = (page) => page.evaluate(() => { window.__noReload = 1; });
const noReload = (page) => page.evaluate(() => window.__noReload === 1);

console.log(`Testing ${BASE}\n\nEvery kind of page loads`);
for (const [p, want] of [
  ['/', /Every book is a door/], ['/haruki-murakami/norwegian-wood', /Norwegian Wood/], ['/haruki-murakami', /Haruki Murakami/],
  ['/about', /Books talk about books/], ['/authors', /Authors A–Z/], ['/authors/m', /Authors: M/], ['/stats', /most name-dropped/], ['/new', /What's new/], ['/search/kafka', /kafka/], ['/?home=a', /./],
]) {
  const page = await open(p);
  const t = await h1(page);
  ok(want.test(t) && (await seoHidden(page)), `${p} → "${t.slice(0, 60)}"${(await seoHidden(page)) ? '' : ' (crawler text VISIBLE)'}`);
  await page.close();
}
for (const p of ['/network', '/network/haruki-murakami/norwegian-wood', '/network?net=v2', '/network/haruki-murakami/norwegian-wood?net=v3', '/network?net=v4']) {
  const page = await open(p);
  await page.waitForTimeout(1500);
  const drawn = await page.evaluate(() => !!document.querySelector('canvas, .bjx-page, .bjx-entry, .atlas'));
  ok(drawn && path(page) === p.split('?')[0], `${p} draws the network`);
  await page.close();
}
{
  // the network page: six shapes of one graph
  const fresh = await browser.newContext({ viewport: { width: 1440, height: 900 } }), first = await fresh.newPage(); await first.goto(BASE + '/network'); await first.waitForSelector('.gr-cap.start');
  ok((await first.evaluate(() => window.__stars.shape + ' ' + (window.__stars.H > 20))) === 'rings true' && /Red lines go to the \d+ books/.test(await first.locator('.gr-cap').innerText()), 'the network opens around one book and says what its lines mean');
  await first.getByText('Find your own book').click(); await first.waitForTimeout(250);
  ok((await first.evaluate(() => document.activeElement.className)) === 'atlas-input' && (await first.locator('.atlas-sg button').count()) === 5, '"Find your own book" goes to the search box, with somewhere to start');
  await first.keyboard.press('Escape'); await first.keyboard.press('Control+k'); await first.keyboard.type('middlemarch'); await first.waitForTimeout(300); await first.keyboard.press('Enter'); await first.waitForTimeout(900);
  ok(/middlemarch$/.test(path(first)) && (await first.evaluate(() => { const g = window.__stars; return g.keys[g.root]; })) === path(first).slice(9), 'Ctrl + K, type, Enter: that book is in the middle');
  await first.locator('.gr-luck').click(); await first.waitForTimeout(700); const r1 = path(first); await first.locator('.gr-luck').click(); await first.waitForTimeout(700);
  ok(r1 !== '/network' && path(first) !== r1, `the dice show a book, then a different one: ${r1.slice(9)}, ${path(first).slice(9)}`);
  await first.locator('.gr-view').click(); const views = await first.locator('.gr-menu b').allInnerTexts(); await first.locator('[data-view=map]').click(); await first.waitForTimeout(1900); const g1 = await first.evaluate(() => window.__stars.shape);
  await first.locator('.gr-view').click(); await first.locator('[data-view=wheel]').click(); await first.waitForTimeout(1900);
  ok(views.join() === 'Around a book,Map,Genre wheel,Through time,Influence' && g1 + (await first.evaluate(() => window.__stars.shape)) === 'mapwheel' && (await first.locator('.gr-view').innerText()).trim() === 'Genre wheel', 'five views in one menu, and the button says which one is on');
  const k0 = await first.evaluate(() => window.__stars.v.k); await first.mouse.move(600, 500); await first.mouse.wheel(0, 90); await first.waitForTimeout(150); const k1 = await first.evaluate(() => window.__stars.v.k); await first.keyboard.down('Control'); await first.mouse.wheel(0, -90); await first.keyboard.up('Control'); await first.waitForTimeout(150);
  ok(k0 === k1 && (await first.evaluate(() => window.__stars.v.k)) > k1, 'scrolling moves the graph and Ctrl + scroll zooms'); await fresh.close();
  const page = await open('/network'); await page.waitForSelector('.gr-over'); await page.waitForTimeout(800); await mark(page);
  await page.addScriptTag({ url: BASE + '/bookjumpr-data.js' });   // the full list, to check the graph against; the page itself doesn't load it
  const G = (f, a) => page.evaluate(new Function('a', 'var g = window.__stars; return (' + f + ')(g, a);'), a), NAMES = ['map', 'whole', 'rings', 'wheel', 'time', 'influence'], tab = async (i) => { await G('(g, s) => g.setShape(s)', NAMES[i]); await page.waitForTimeout(1900); };
  ok((await G('(g) => g.N')) === (await page.evaluate(() => Object.keys(window.BookJumprData.NODES).length)), 'network: every book is on the graph');
  const seen = []; for (const i of [1, 2, 3, 4, 5, 0]) { await tab(i); seen.push(await G('(g) => g.shape + (g.x.every(isFinite) && g.y.every(isFinite) && !g.mor ? "" : "!")')); }
  ok(seen.join() === 'whole,rings,wheel,time,influence,map', `the six shapes: ${seen.join(', ')}`);
  const inView = 'function (g) { var n = 0; for (var i = 0; i < g.N; i++) { var x = g.sx(g._x(i)), y = g.sy(g._y(i)); if (x > 0 && x < g.W && y > 0 && y < g.H0) n++; } return n; }';
  const n0 = await G(inView); await G('(g) => { g.v = { k: g.v.k, x: g.v.x + 41000, y: g.v.y - 29000 }; g.draw(); }'); await page.waitForTimeout(300);
  ok((await G(inView)) > n0 * 0.5, 'the genre map never runs out, however far it is dragged');
  await page.locator('.gr-view').click(); await page.locator('[data-view=map]').click(); await page.waitForTimeout(1900);
  await page.locator('.atlas-input').fill('Don Quixote'); await page.waitForTimeout(400); await page.locator('.atlas-sg button').first().click(); await page.waitForTimeout(1500);
  const dq = path(page).slice('/network/'.length), B = await page.evaluate((k) => { const M = window.BookJumprData.MENTIONS; return [new Set(M.filter((m) => m[0] === k).map((m) => m[1])).size, new Set(M.filter((m) => m[1] === k).map((m) => m[0])).size]; }, dq);
  ok((await G('(g) => g.H')) === B[0] + B[1] && (await page.locator('.gr-card').innerText()).includes(`Mentions ${B[0]} books`), `choosing a book draws its ${B[0]} mentions out and ${B[1]} in`);
  const held = await page.evaluate(() => { const g = window.__stars, f = g.focus, H = g.H, far = g.rank.find((i) => i !== f && g.adj[f].indexOf(i) < 0), near = g.adj[f][0]; g.point(far); const a = g.lead === f && g.H === H && !g.strong; g.point(near); const b = g.lead === f && g.H === H && g.strong; g.point(-1); return a && b; });
  ok(held, 'pointing at other books leaves the chosen one lit');
  await tab(1); const lost = await page.evaluate(() => { const g = window.__stars; g.zoomBy(0.01, 5, 5, true); const k = g.v.k / g._home().k; g.v = g._hold({ k: g.v.k, x: 9e4, y: -9e4 }); let n = 0; for (let i = 0; i < g.N; i++) { const x = g.sx(g.x[i]), y = g.sy(g.y[i]); if (x > 0 && x < g.W && y > 0 && y < g.H0) n++; } g.fit(false); return [k > 0.7, n > 300]; });
  ok(lost.join() === 'true,true', 'the other shapes can’t be shrunk to a speck or lost off the edge'); await tab(0);
  await page.getByText('Path to another').click(); await page.locator('.atlas-input').fill('The Hobbit'); await page.waitForTimeout(400); await page.locator('.atlas-sg button').first().click(); await page.waitForTimeout(1200);
  const real = await page.evaluate(() => { const g = window.__stars, p = (g.path || []).map((i) => g.keys[i]), M = window.BookJumprData.MENTIONS; return p.length > 1 && p.every((k, i) => !i || M.some((m) => (m[0] === k && m[1] === p[i - 1]) || (m[1] === k && m[0] === p[i - 1]))); });
  ok(real && (await page.locator('.gr-card li').count()) > 1, 'the path between two books is made of real mentions');
  await page.keyboard.press('Escape'); await page.locator('.gr-map').click({ position: { x: 5, y: 5 }, trial: true }).catch(() => {}); await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  ok(path(page) === '/network' && (await page.locator('.gr-card').count()) === 0 && (await noReload(page)), 'Esc clears the path, then the book');
  await page.close();
  const old = await ctx.newPage(); await old.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, o) { return t === 'webgl2' ? null : g.call(this, t, o); }; });
  await old.goto(BASE + '/network'); await old.waitForTimeout(2500);
  ok((await old.locator('.lab-switch').count()) === 1 && (await old.locator('.bjx-full-map canvas').count()) > 0, 'a browser without WebGL2 still gets the older map'); await old.close();
}
{
  const page = await open('/nobody/nothing-at-all');
  ok(/isn.t in the network/i.test(await page.evaluate(() => document.body.innerText)) && /torn out/.test(await h1(page)), '/nobody/nothing-at-all shows the torn-out page');
  const trio = () => page.locator('.ms-books a').evaluateAll((a) => a.map((x) => x.getAttribute('href')).join(' '));
  const first = await trio();
  await page.locator('.ms button').click(); await page.waitForTimeout(300);
  ok(first.split(' ').length === 3 && (await trio()) !== first, '"Three others" swaps its three books');
  await page.locator('.ms input').fill('Moby-Dick'); await page.locator('.ms input').press('Enter'); await page.waitForTimeout(1200);
  ok(path(page) === '/herman-melville/moby-dick', `its search box finds a book → ${path(page)}`);
  await page.goto(BASE + '/nobody-at-all'); await page.waitForTimeout(1200);
  ok(/torn out/.test(await h1(page)), 'an unknown author shows it too');
  await page.close();
}

console.log('\nOld #/ links still work');
for (const [p, want, wantPath] of [['/#/haruki-murakami/norwegian-wood', /Norwegian Wood/, '/haruki-murakami/norwegian-wood'], ['/#/about', /Books talk/, '/about'], ['/#/', /Every book/, '/']]) {
  const page = await open(p);
  ok(want.test(await h1(page)) && path(page) === wantPath && !page.url().includes('#'), `${p} → ${page.url().replace(BASE, '')}`);
  await page.close();
}

console.log('\nClicking around a book page');
{
  const page = await open('/haruki-murakami/norwegian-wood');
  await mark(page);
  ok(/No War and Peace, no Kenzaburo Oe/.test(await page.evaluate(() => document.body.innerText)), 'the mention quotes load (lazy notes file)');
  const card = page.locator('a.bkn-t', { hasText: 'The Catcher in the Rye' }).first();
  ok((await card.getAttribute('href')) === '/j-d-salinger/the-catcher-in-the-rye', 'mention card is a real link: ' + (await card.getAttribute('href')));
  await card.click(); await page.waitForTimeout(1200);
  ok(path(page) === '/j-d-salinger/the-catcher-in-the-rye' && /Catcher in the Rye/.test(await h1(page)) && (await noReload(page)), `click → ${path(page)}, no reload`);
  await page.waitForTimeout(800);
  ok(await page.locator('section.bj-story h2:has-text("The Catcher in the Rye and other books")').count() === 1, 'book page shows the "… and other books" write-up');
  { const t = await page.evaluate(() => document.title); ok(/^Books (mentioned in|that mention) The Catcher in the Rye by J\. ?D\. Salinger \(\d+\) \| BookJumpr$/.test(t), 'tab title follows: ' + t); }
  ok((await page.evaluate(() => document.querySelector('link[rel=canonical]').href)) === 'https://bookjumpr.com/j-d-salinger/the-catcher-in-the-rye', 'canonical follows');
  await page.goBack(); await page.waitForTimeout(1000);
  ok(path(page) === '/haruki-murakami/norwegian-wood' && /Norwegian Wood/.test(await h1(page)) && (await noReload(page)), `back → ${path(page)}`);
  await page.goForward(); await page.waitForTimeout(1000);
  ok(path(page) === '/j-d-salinger/the-catcher-in-the-rye' && /Catcher/.test(await h1(page)), `forward → ${path(page)}`);
  const cover = page.locator('a.bkn-cv').first();
  const href = await cover.getAttribute('href');
  await cover.click(); await page.waitForTimeout(1200);
  ok(path(page) === href && (await noReload(page)), `cover click → ${href}`);
  await page.locator('.bjx-hmeta a.au-lnk, .bkp-meta a.au-lnk, .bjx-hmeta a.lnk, .bkp-meta a.lnk').first().click(); await page.waitForTimeout(1200);
  ok(/^\/[a-z0-9-]+$/.test(path(page)) && (await noReload(page)), `author link → ${path(page)} "${await h1(page)}"`);
  const authorBook = page.locator('a[data-tilt]').first();
  const ab = await authorBook.getAttribute('href');
  await authorBook.click(); await page.waitForTimeout(1200);
  ok(path(page) === ab && (await noReload(page)), `author page book → ${ab}`);
  // ⌘/Ctrl-click opens the book in a new tab and leaves this one where it is
  await page.goto(BASE + '/haruki-murakami/norwegian-wood'); await page.waitForTimeout(1500);
  const [tab] = await Promise.all([ctx.waitForEvent('page'), page.locator('a.bkn-t').first().click({ modifiers: ['ControlOrMeta'] })]);
  await tab.waitForLoadState(); await tab.waitForTimeout(1500);
  ok(path(page) === '/haruki-murakami/norwegian-wood' && path(tab) !== path(page) && (await h1(tab)).length > 0, `ctrl/⌘-click → new tab at ${path(tab)}`);
  await tab.close(); await page.close();
}

console.log('\nThe home wall on a phone');
{
  const c = await browser.newContext({ viewport: { width: 402, height: 660 }, isMobile: true, hasTouch: true }), p = await c.newPage(); p.on('pageerror', (e) => errors.push('phone wall: ' + e.message));
  await p.goto(BASE + '/'); await p.waitForSelector('.dw-bk'); await p.waitForTimeout(3000);
  const look = () => p.evaluate(() => {
    const on = [...document.querySelectorAll('.dw-bk')].filter((e) => e.style.visibility !== 'hidden').map((e) => ({ r: e.getBoundingClientRect(), o: +getComputedStyle(e).opacity, w: e.offsetWidth })).filter((b) => b.r.right > 0 && b.r.left < innerWidth && b.r.bottom > 0 && b.r.top < innerHeight);
    const words = ['.dw-h1', '.dw-search'].map((q) => document.querySelector(q).getBoundingClientRect());
    return { n: on.length, ghosts: on.filter((b) => b.o < 0.98 || b.r.width < b.w * 0.95).length, over: on.filter((b) => words.some((w) => b.r.right > w.left && b.r.left < w.right && b.r.bottom > w.top && b.r.top < w.bottom)).length };
  });
  const a = await look(); ok(a.n >= 24 && !a.ghosts && !a.over, `whole books only, none on the words (${JSON.stringify(a)})`);
  await p.mouse.move(200, 600); await p.mouse.down(); await p.mouse.move(150, 520, { steps: 6 }); await p.mouse.move(140, 470, { steps: 6 }); await p.waitForTimeout(150); await p.mouse.up(); await p.waitForTimeout(1500);
  const b = await look(); ok(b.n >= 20 && !b.ghosts && !b.over, `and the same after a drag (${JSON.stringify(b)})`);
  const sides = [];      // books stand on both sides of the words, wherever the wall is left and whatever the phone
  for (const [w, h] of [[402, 660], [360, 640], [430, 780]]) {
    await p.setViewportSize({ width: w, height: h }); await p.goto(BASE + '/'); await p.waitForSelector('.dw-bk'); await p.waitForTimeout(2600);
    for (const [dx, dy] of [[0, 0], [-47, -63], [90, 31]]) {
      if (dx) { await p.mouse.move(200, 560); await p.mouse.down(); await p.mouse.move(200 + dx / 2, 560 + dy / 2, { steps: 4 }); await p.mouse.move(200 + dx, 560 + dy, { steps: 4 }); await p.waitForTimeout(120); await p.mouse.up(); await p.waitForTimeout(1300); }
      sides.push(await p.evaluate(() => {
        const W = ['.dw-h1', '.dw-search'].map((q) => document.querySelector(q).getBoundingClientRect()), t = W[0].top, u = W[1].bottom, l = W[1].left, r = W[1].right;
        const B = [...document.querySelectorAll('.dw-bk')].filter((e) => e.style.visibility !== 'hidden' && +e.style.opacity > 0.9).map((e) => e.getBoundingClientRect()).filter((b) => b.bottom > t && b.top < u);
        const seen = (b) => (Math.min(innerWidth, b.right) - Math.max(0, b.left)) / b.width; return Math.min(B.filter((b) => b.right <= l + 2 && seen(b) > 0.7).length, B.filter((b) => b.left >= r - 2 && seen(b) > 0.7).length);
      }));
    }
  }
  ok(sides.every((n) => n >= 2), `books on both sides of the words, at rest and after drags (${sides.join(' ')})`);
  await p.setViewportSize({ width: 402, height: 660 }); await p.goto(BASE + '/'); await p.waitForTimeout(3500);
  ok(await p.evaluate(() => { const f = document.querySelector('.dw-fly'), l = [...document.querySelectorAll('.dw-bk')].find((e) => e._q.lit); return getComputedStyle(f).zIndex === '0' && (!l || +l.style.zIndex === 1); }), 'a jumping book starts out behind the one it leaves');
  await c.close();
}

console.log('\nA first visit downloads only what it needs');
{
  const c = await browser.newContext({ viewport: { width: 1280, height: 800 } }), got = [], big = () => got.filter((u) => /bookjumpr-(data|syn|notes)|graph-data/.test(u)).join(', ');
  const p = await c.newPage(); p.on('request', (r) => got.push(new URL(r.url()).pathname)); p.on('pageerror', (e) => errors.push('light load: ' + e.message));
  await p.goto(BASE + '/'); await p.waitForTimeout(1500);
  ok(got.includes('/bookjumpr-core.js') && !big(), `home loads the compact list and none of the big files ${big()}`);
  got.length = 0; await p.goto(BASE + '/miguel-de-cervantes/don-quixote'); await p.waitForTimeout(2000);
  const own = await p.evaluate(() => ({ syn: (document.querySelector('.sh-syn') || {}).textContent || '', line: (document.querySelector('.sh-hot .mc-q') || {}).textContent || '', wait: document.querySelectorAll('.mc-q.wait').length }));
  ok(!big() && own.syn.length > 40 && own.line.length > 20 && !own.wait, `a book page is complete without them ${big()}`);
  await p.mouse.move(300, 300); await p.mouse.move(320, 310); await p.waitForTimeout(1500);
  ok(got.includes('/bookjumpr-notes.js') && got.includes('/bookjumpr-syn.js'), 'they arrive after the first move');
  await p.evaluate(() => document.querySelector('.sh-b[data-id="herman-melville/moby-dick"], .sh-b').click()); await p.waitForTimeout(2500);
  ok(await p.evaluate(() => !/don-quixote/.test(location.pathname) && document.querySelectorAll('.sh-hot .mc-q:not(.wait)').length > 0), 'a jump to another book has its line');
  await p.goto(BASE + '/miguel-de-cervantes/don-quixote'); await p.waitForTimeout(1200); await p.locator('text=See it on the map').first().click(); await p.waitForTimeout(3000);
  ok(await p.evaluate(() => /^\/network/.test(location.pathname) && !!document.querySelector('canvas')), 'and the network still opens from a book');
  await c.close();
}

console.log('\nAuthor pages can be sorted');
{
  const p = await open('/matt-dinniman'); await p.waitForTimeout(800); const T = () => p.evaluate(() => [...document.querySelectorAll('.au-grid .au-t')].map((e) => e.textContent)), tap = async (t) => { await p.locator('.au-sort button', { hasText: t }).click(); await p.waitForTimeout(250); return T(); };
  const old = await T(), S = ['Dungeon Crawler Carl', "Carl's Doomsday Scenario", "The Dungeon Anarchist's Cookbook", 'The Gate of the Feral Gods', "The Butcher's Masquerade"];
  ok(S.every((t, i) => old[i] === t), `oldest first, by date within a year: ${old.slice(0, 5).join(', ')}`);
  const fresh = await tap('Oldest first'); ok(fresh.join() === [...old].reverse().join(), 'a second tap turns it round');
  const az = await tap('A to Z'); ok(az[0] === "The Butcher's Masquerade" && az.length === old.length, 'A to Z ignores "The"');
  await p.goto(BASE + '/charles-dickens'); await p.waitForTimeout(1500); const most = await tap('Most mentions'); ok(most[0] === 'David Copperfield', `most mentions first: ${most.slice(0, 3).join(', ')}`); await p.close();
}

console.log('\nThe book page: covers around the book');
{
  const w = {}; new Function('window', fs.readFileSync(new URL('../bookjumpr-data.js', import.meta.url), 'utf8'))(w);
  const { NODES, MENTIONS } = w.BookJumprData, DQ = 'miguel-de-cervantes/don-quixote', NON = /^(HISTORY|BIOGRAPHY|PHILOSOPHY|PSYCHOLOGY|POLITICS|BUSINESS|ESSAYS|FOOD)/;
  const into = new Set(MENTIONS.filter((m) => m[1] === DQ && m[0] !== DQ).map((m) => m[0]));
  const page = await open('/' + DQ); await page.waitForTimeout(1500); await mark(page);
  const ids = (sel = '.sh-b') => page.evaluate((q) => [...document.querySelectorAll(q)].map((e) => e.getAttribute('data-id')), sel);
  const trails = await page.locator('.sh-trails g').count();
  ok(trails > 4 && trails < 13, `a trail to each row, not to each book (${trails})`);
  ok((await page.locator('.sh-l').allInnerTexts()).join('|').includes(`Mentioned in ${into.size} books`), `says how many mention it (${into.size})`);
  const left = await ids('.sh-b[data-s="-1"]'), kind = left.map((id) => (NON.test(NODES[id][4] || '') ? 1 : 0));
  ok(kind.join('') === [...kind].sort().join('') && kind.includes(1) && kind.includes(0), 'fiction comes before nonfiction, and both are there');
  await page.locator('.sh-more').first().click(); await page.waitForTimeout(900);
  const wall = await ids();
  ok(wall.length === into.size && wall.every((id) => into.has(id)), `"See all" shows all ${wall.length}`);
  await page.locator('.sh-bt:has-text("Oldest")').click(); await page.waitForTimeout(800);
  const years = (await ids()).map((id) => NODES[id][2] || 9999);
  ok(years.every((y, i) => !i || years[i - 1] <= y), 'Oldest sorts by year');
  await page.locator('.sh-bt:has-text("Oldest")').click(); await page.waitForTimeout(800);
  ok((await ids()).join() === wall.join(), 'choosing it again goes back to the usual order');
  await page.locator('.sh-bt.back').click(); await page.waitForTimeout(900);
  const b = page.locator('.sh-b').nth(1), href = await b.getAttribute('href');
  await b.hover(); await page.waitForTimeout(300);
  ok((await page.locator('.sh-go').getAttribute('href')) === href && (await page.locator('.sh-hot .mc-q').count()) > 0, 'pointing at a cover shows its line in the panel');
  await b.click(); await page.waitForTimeout(1400);
  ok(path(page) === href && (await noReload(page)) && (await page.locator('.sh-fly').count()) === 0 && (await page.locator('.sh-c').evaluate((e) => getComputedStyle(e).visibility)) === 'visible', `a click hops to it → ${path(page)}`);
  await page.goBack(); await page.waitForTimeout(1200);
  ok(path(page) === '/' + DQ && (await ids('.sh-b[data-s="-1"]')).join() === left.join(), 'back returns to the same covers');
  await page.locator('.bkn-zoom').click(); await page.waitForTimeout(1800);
  ok(path(page) === '/network/' + DQ, 'the map button opens the network on this book');
  await page.close();
  // every trail beside a book reaches a cover, also when the last row is short
  const loose = []; for (const u of ['/italo-calvino/invisible-cities', '/herman-melville/moby-dick', '/donna-tartt/the-goldfinch', '/robert-keable/simon-called-peter', '/leo-tolstoy/anna-karenina']) {
    const q = await open(u); await q.waitForTimeout(1800);
    loose.push(...await q.evaluate(() => { const C = [...document.querySelectorAll('.sh-b, .sh-more')].map((e) => e.getBoundingClientRect()), out = []; document.querySelectorAll('.sh-trails g').forEach((g) => { const D = [...g.children].map((c) => c.getBoundingClientRect()); if (!D.length) return; const e = D[D.length - 1], x = e.left + e.width / 2, y = e.top + e.height / 2; const d = Math.min(...C.map((r) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)))); if (d > 16) out.push(location.pathname + ' ' + Math.round(d) + 'px'); }); return out; })); await q.close();
  }
  ok(!loose.length, `every trail on a book page reaches a book ${loose.join(', ')}`);
  const ph = await ctx.newPage(); await ph.setViewportSize({ width: 390, height: 844 }); await ph.goto(BASE + '/donna-tartt/the-goldfinch'); await ph.waitForTimeout(2200); await mark(ph);
  const c = ph.locator('.sh-b').nth(3), to = await c.getAttribute('href');
  await c.click(); await ph.waitForTimeout(500);
  ok(path(ph) === '/donna-tartt/the-goldfinch' && (await ph.locator('.sh-sheet').isVisible()), 'phone: the first tap shows the line');
  await ph.locator('.sh-sheet .sh-go').click(); await ph.waitForTimeout(1500);
  ok(path(ph) === to && (await noReload(ph)) && (await ph.locator('.sh-sheet').count()) === 0, `phone: its button jumps → ${path(ph)}`);
  ok((await ph.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, 'phone: nothing runs off the side');
  await ph.close();
}

console.log('\nThe classic book page (?v=classic)');
{
  const page = await open('/haruki-murakami/norwegian-wood?v=classic');
  await mark(page);
  const card = page.locator('a.mc-t').first();
  const href = await card.getAttribute('href');
  await card.click(); await page.waitForTimeout(1200);
  ok(path(page) === href && page.url().includes('v=classic') && (await noReload(page)), `classic mention card → ${href}, keeps ?v=classic`);
  await page.locator('.bk a.lnk').first().click(); await page.waitForTimeout(1200);
  ok(/^\/[a-z0-9-]+$/.test(path(page)) && (await noReload(page)), `classic author link → ${path(page)}`);
  await page.close();
}

console.log('\nHome wall');
{
  // every jump on the home wall is still a mention in the database, with its line
  const w = {}; for (const f of ['bookjumpr-notes.js', 'bookjumpr-data.js', 'wall.js']) new Function('window', 'document', fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'))(w, {});
  const M = w.BookJumprData.MENTIONS, notes = new Map(w.BookJumprNotes.NOTES), flat = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const bad = w.BJDoorWall.JUMPS.filter(([a, b, line, title]) => { const i = M.findIndex((m) => m[0] === a && m[1] === b); return i < 0 || !line.includes(title) || !flat(notes.get(i) || '').includes(flat(line)); });
  ok(bad.length === 0, `${w.BJDoorWall.JUMPS.length} home jumps match the database${bad.length ? ': not ' + bad.map((j) => j[0] + ' > ' + j[1]).join(', ') : ''}`);
  const papers = await Promise.all([['/', 'cream'], ['/?paper=light-chalkboard', 'light-chalkboard'], ['/?paper=pale-blue', 'pale-blue'], ['/?paper=chalkboard', 'chalkboard'], ['/?paper=duck-egg', 'duck-egg'], ['/?paper=slate-blue', 'slate-blue'], ['/?paper=nonsense', 'cream']].map(async ([u, want]) => {
    const p = await open(u), cls = await p.locator('.hx-d').getAttribute('class'); await p.close(); return cls.includes('paper-' + want + ' ') || cls.endsWith('paper-' + want) ? '' : `${u}: ${cls}`;
  }));
  // watch the wall for three jumps: no cover may fade to nothing or change in plain sight just before one lands on it,
  // and the book that lands must be the one that was flying
  const jw = await open('/'); await jw.waitForSelector('.dw-bk'); await jw.waitForTimeout(2600);
  const seen = await jw.evaluate(() => new Promise((done) => {
    const t0 = performance.now(), R = { jumps: 0, blinks: 0, wrong: [] }, txt = (e) => (e && e.querySelector('.cv') ? e.querySelector('.cv').textContent.trim() : ''); let name = '', at = null;
    const f = (t) => {
      const fly = document.querySelector('.dw-fly'), up = +fly.style.opacity > 0; document.querySelectorAll('.dw-bk .dw-in').forEach((e) => { if (+getComputedStyle(e).opacity < 0.9) R.blinks++; });
      if (up) { name = txt(fly); at = fly.getBoundingClientRect(); }
      else if (name) { R.jumps++; const x = at.left + at.width / 2, y = at.top + at.height / 2, c = [...document.querySelectorAll('.dw-bk')].find((q) => { const r = q.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - x) < 6 && Math.abs(r.top + r.height / 2 - y) < 6; }); if (!c || txt(c) !== name) R.wrong.push(name + ' → ' + txt(c)); name = ''; }
      if (R.jumps < 3 && t - t0 < 26000) requestAnimationFrame(f); else done(R);
    }; requestAnimationFrame(f);
  })); await jw.close();
  ok(seen.jumps >= 2 && !seen.blinks && !seen.wrong.length, `home: ${seen.jumps} jumps, no cover blinks and each lands as itself ${seen.wrong.join('; ')}`);
  const hp = await open('/'), ground = () => hp.evaluate(() => getComputedStyle(document.body).backgroundColor), g0 = await ground(); await hp.locator('[aria-label="Stats"]:visible').first().click(); await hp.waitForTimeout(900);
  ok(g0 === (await ground()) && path(hp) === '/stats', `the home page and the other pages share one background, ${g0}`); await hp.close();
  ok(!papers.some(Boolean), `?paper= picks the paper ${papers.filter(Boolean).join(' ')}`);
  const page = await open('/'); await page.waitForTimeout(6500); await mark(page);
  const titles = await page.evaluate(() => [...document.querySelectorAll('.dw-bk')].filter((e) => e.style.visibility !== 'hidden').map((e) => ({ id: e.getAttribute('href'), t: [...e.querySelectorAll('.cv-t')].some((t) => t.offsetHeight > 0) })));
  ok(titles.length > 20 && titles.every((x) => x.t) && new Set(titles.map((x) => x.id)).size === titles.length, `${titles.length} covers on the wall, each with its title, none twice`);
  ok(await page.evaluate(() => [...document.querySelectorAll('.dw-bk')].some((e) => e.style.getPropertyValue('--lit') === '1')), 'a jump has lit books on the wall');
  // what is painted, not only the links: while books trade places no title may show twice
  const twice = await page.evaluate(() => new Promise((done) => {
    const bad = new Set(), t0 = performance.now(); let most = 0;
    const look = () => {
      const seen = new Set(); let n = 0;
      document.querySelectorAll('.dw-bk').forEach((e) => {
        if (e.style.visibility === 'hidden') return;
        e.querySelectorAll('.dw-in').forEach((i) => { if (+getComputedStyle(i).opacity < 0.05) return; const k = i.querySelector('.cv').textContent; n++; if (seen.has(k)) bad.add(k); seen.add(k); });
      });
      most = Math.max(most, n); if (performance.now() - t0 < 12000) setTimeout(look, 60); else done({ bad: [...bad], most });
    }; look();
  }));
  ok(twice.most > 20 && !twice.bad.length, `no book is seen twice while jumps run${twice.bad.length ? ': ' + twice.bad.join(', ') : ''}`);
  await page.locator('input[aria-label="Search a book"]').focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
  ok(/^\/[^/]+\/[^/]+$/.test(path(page)) && (await noReload(page)), `Enter in the empty search opens the suggested book → ${path(page)}`);
  await page.goBack(); await page.waitForTimeout(2500);
  const spot = await page.evaluate(() => { const e = [...document.querySelectorAll('.dw-bk')].map((x) => [x.getAttribute('href'), x.getBoundingClientRect()]).find(([, r]) => r.top > 260 && r.bottom < innerHeight - 10 && r.left > 5 && r.left < 160 && r.width > 90); return { id: e[0], x: e[1].left + e[1].width / 2, y: e[1].top + e[1].height / 2 }; });
  await page.mouse.move(spot.x, spot.y); await page.waitForTimeout(700);
  ok(/mentioned/.test(await page.locator('.dw-f').innerText()), 'pointing at a book describes it in the middle');
  await page.mouse.down(); await page.mouse.move(spot.x + 120, spot.y + 60, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(300);
  ok(path(page) === '/', 'dragging the wall does not open a book');
  await page.waitForTimeout(1200);
  const now = await page.evaluate(() => { const e = [...document.querySelectorAll('.dw-bk')].map((x) => [x.getAttribute('href'), x.getBoundingClientRect()]).find(([, r]) => r.top > 200 && r.bottom < innerHeight - 10 && r.left > 5 && r.left < 200 && r.width > 90); return { id: e[0], x: e[1].left + e[1].width / 2, y: e[1].top + e[1].height / 2 }; });
  await page.mouse.click(now.x, now.y); await page.waitForTimeout(1200);
  ok(path(page) === now.id && (await noReload(page)), `a click opens the book → ${path(page)}`);
  await page.close();
}

console.log('\nHeader, search, stats and about');
{
  const page = await open('/haruki-murakami/norwegian-wood');
  await mark(page);
  for (const [label, want] of [['Stats', '/stats'], ['About', '/about'], ['Network', '/network']]) {
    // the header nav is real links (crawlable), not buttons
    const nav = page.locator(`.bj-hdr a[aria-label="${label}"], .bj-hdr a:has-text("${label}")`).first();
    ok(!!(await nav.getAttribute('href')), `header ${label} is a link (${await nav.getAttribute('href')})`);
    await nav.click(); await page.waitForTimeout(1200);
    ok(path(page) === want && (await noReload(page)), `header ${label} → ${path(page)}`);
  }
  await page.goto(BASE + '/stats'); await page.waitForTimeout(1200); await mark(page);
  const top = page.locator('a[href="/miguel-de-cervantes/don-quixote"]').first();
  await top.click(); await page.waitForTimeout(1200);
  ok(path(page) === '/miguel-de-cervantes/don-quixote' && (await noReload(page)), `stats row → ${path(page)}`);
  await page.goto(BASE + '/stats'); await page.waitForTimeout(1200);
  const first = () => page.locator('.st-top b').first().innerText(), rows = () => page.locator('.st-list li').count();
  ok((await first()) === 'Don Quixote' && (await rows()) === 25 && (await page.locator('.st-top li').count()) === 5, 'stats: a row of five covers, then 25 rows');
  await page.locator('.st-more').click(); await page.waitForTimeout(200);
  ok((await rows()) === 75, '"Show 50 more" adds 50 rows');
  await page.locator('[role=tab]:has-text("Authors")').click(); await page.waitForTimeout(200);
  ok((await first()) === 'William Shakespeare', 'Authors tab');
  await page.locator('[role=tab]:has-text("Biggest mentioners")').click(); await page.waitForTimeout(200);
  ok((await first()) === 'Why Read the Classics', 'Biggest mentioners tab');
  ok(/^\d{1,3},\d{3} mentions logged from \d{1,3},\d{3} books$/.test(await page.locator('.st-sum').innerText()), 'stats: the totals line');
  await page.goto(BASE + '/compare'); await page.waitForTimeout(1200); await mark(page);
  ok(/^Iliad or The Odyssey/.test(await h1(page)), '/compare opens on Iliad or The Odyssey');
  await page.locator('.cp-side.s0 input').fill('middlemarch'); await page.locator('.cp-sug button').first().click(); await page.waitForTimeout(800);
  ok(path(page) === '/compare/george-eliot/middlemarch/vs/homer/the-odyssey' && (await noReload(page)), `swap a book → ${path(page)}`);
  await page.locator('.cp .st-more').click(); await page.waitForTimeout(800);
  ok(/^\/compare\/.+\/vs\/.+/.test(path(page)) && !/middlemarch/.test(path(page)), `"Another pair" → ${path(page)}`);
  await page.goBack(); await page.waitForTimeout(800);
  ok(/^Middlemarch or/.test(await h1(page)), 'back returns to the last pair');
  await page.goto(BASE + '/compare/homer/iliad/vs/nobody/nothing'); await page.waitForTimeout(1200);
  ok(/torn out/.test(await h1(page)), 'a pair with an unknown book shows the torn-out page');
  await page.goto(BASE + '/about'); await page.waitForTimeout(1200); await mark(page);
  await page.locator('a[href="/authors"]').first().click(); await page.waitForTimeout(1200);
  ok(path(page) === '/authors' && (await noReload(page)), `about → Browse every author → ${path(page)}`);
  await page.locator('nav[aria-label="Authors by letter"] a[href="/authors/m"]').click(); await page.waitForTimeout(1000);
  ok(path(page) === '/authors/m' && (await noReload(page)) && /Authors: M/.test(await h1(page)), `letter M → ${path(page)}`);
  await page.locator('ul li a[href="/niccolo-machiavelli"]').click(); await page.waitForTimeout(1000);
  ok(path(page) === '/niccolo-machiavelli' && (await noReload(page)), `author row → ${path(page)}`);
  await page.waitForTimeout(800);
  ok(await page.locator('section h2:has-text("Machiavelli and other books")').count() === 1, 'author page shows the "… and other books" write-up');
  await page.locator('a[href="/authors"]').first().click(); await page.waitForTimeout(1000);
  ok(path(page) === '/authors' && (await noReload(page)), `author page "All authors A–Z" → ${path(page)}`);
  await page.goto(BASE + '/authors'); await page.waitForTimeout(1200); await mark(page);
  await page.locator('a[href="/new"]').first().click(); await page.waitForTimeout(1500);
  const newRows = await page.locator('.wn-src').count(), days = await page.locator('.wn-day').count();
  ok(path(page) === '/new' && (await noReload(page)) && newRows >= 5 && days > 5 && (await page.locator('.wn-day.is-open').count()) === 1,
    `A–Z "what's new" → ${path(page)}, ${days} days, the newest open with ${newRows} books`);
  await page.locator('.wn-day').nth(1).locator('.wn-sum').click(); await page.waitForTimeout(400);
  ok((await page.locator('.wn-day').nth(1).locator('.wn-src').count()) > 0, 'an earlier day opens to its books');
  await page.locator('.wn-pill').first().click(); await page.waitForTimeout(1200);
  ok(/^\/[^/]+\/[^/]+$/.test(path(page)) && (await noReload(page)), `what's new book link → ${path(page)}`);
  await page.goto(BASE + '/about'); await page.waitForTimeout(1200); await mark(page);
  ok((await page.locator('.ab-door .cv').count()) === 3 && (await page.locator('.ab-trail circle').count()) > 12 && !/###/.test(await page.locator('.ab').innerText()), 'about: the open book leads to three real covers');
  await page.locator('a.ab-door').first().click(); await page.waitForTimeout(1200);
  ok(path(page) === '/anonymous/a-thousand-and-one-nights' && (await noReload(page)), `about page book link → ${path(page)}`);
  await page.goto(BASE + '/'); await page.waitForTimeout(1500); await mark(page);
  const box = page.locator('input[aria-label="Search a book"]').first();
  await page.mouse.move(5, 5);   // a resting pointer over a suggestion would pick that row on Enter
  await box.fill('kafka'); await box.press('Enter'); await page.waitForTimeout(1200);
  ok(/^\/(search\/kafka|franz-kafka\/.+|haruki-murakami\/kafka-on-the-shore)$/.test(path(page)) && (await noReload(page)), `search "kafka" + Enter → ${path(page)}`);
  await page.goto(BASE + '/search/kafka'); await page.waitForTimeout(1500); await mark(page);
  const row = page.locator('a[href="/haruki-murakami/kafka-on-the-shore"]').first();
  await row.click(); await page.waitForTimeout(1200);
  ok(path(page) === '/haruki-murakami/kafka-on-the-shore' && (await noReload(page)), `search results row → ${path(page)}`);
  await page.goto(BASE + '/'); await page.waitForTimeout(1500); await mark(page);
  const chip = page.locator('button', { hasText: /^(Treasure Island|The Brothers Karamazov|Uncle Tom|Robinson Crusoe)/ }).first();
  if (await chip.count()) { await chip.click(); await page.waitForTimeout(1200); ok(path(page).split('/').length === 3 && (await noReload(page)), `home suggestion → ${path(page)}`); }
  await page.close();
}

console.log('\nNetwork views');
{
  const page = await open('/network?net=v2');
  await page.waitForTimeout(1500);
  await page.goto(BASE + '/network/haruki-murakami/norwegian-wood?net=v2'); await page.waitForTimeout(2000); await mark(page);
  const back = page.locator('.bjx-back');
  if (await back.count()) { await back.click(); await page.waitForTimeout(1000); ok(path(page) === '/network' && page.url().includes('net=v2') && (await noReload(page)), `explorer "All starting points" → ${page.url().replace(BASE, '')}`); }
  await page.close();
}

console.log(errors.length ? `\nPage errors / failed requests:\n  ${errors.join('\n  ')}` : '\nNo page errors or failed requests');
if (errors.length) failed++;
await browser.close();
console.log(failed ? `\n✗ ${failed} check(s) failed` : '\n✓ all checks passed');
process.exitCode = failed ? 1 : 0;
