// Browser test of the app's routing on real URLs (/<author>/<title> instead of #/…): every kind of page loads
// without errors, clicks navigate in place (no reload), back/forward work, old #/ links are rewritten, and
// ⌘/Ctrl-click opens a new tab. Needs Playwright + Chromium (run from the repo root):
//   node tools/test-site.mjs [baseURL]      (default http://localhost:8917 — run `npm run serve` first)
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

console.log('\nHeader, search, stats and about');
{
  const page = await open('/haruki-murakami/norwegian-wood');
  await mark(page);
  for (const [label, want] of [['Stats', '/stats'], ['About', '/about'], ['Network', '/network']]) {
    await page.locator(`.bj-hdr button[aria-label="${label}"], .bj-hdr button:has-text("${label}")`).first().click(); await page.waitForTimeout(1200);
    ok(path(page) === want && (await noReload(page)), `header ${label} → ${path(page)}`);
  }
  await page.goto(BASE + '/stats'); await page.waitForTimeout(1200); await mark(page);
  const top = page.locator('a[href="/miguel-de-cervantes/don-quixote"]').first();
  await top.click(); await page.waitForTimeout(1200);
  ok(path(page) === '/miguel-de-cervantes/don-quixote' && (await noReload(page)), `stats row → ${path(page)}`);
  await page.goto(BASE + '/stats'); await page.waitForTimeout(1200);
  const podium = () => page.locator('.st-pod .p1 b').innerText(), rows = () => page.locator('.st-list li').count();
  ok((await podium()) === 'Don Quixote' && (await rows()) === 27, 'stats: a podium of three, then 27 rows');
  await page.locator('.st-more').click(); await page.waitForTimeout(200);
  ok((await rows()) === 77, '"Show 50 more" adds 50 rows');
  await page.locator('[role=tab]:has-text("Authors")').click(); await page.waitForTimeout(200);
  ok((await podium()) === 'William Shakespeare', 'Authors tab');
  await page.locator('[role=tab]:has-text("Name-droppers")').click(); await page.waitForTimeout(200);
  ok((await podium()) === 'Why Read the Classics', 'Name-droppers tab');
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
  await page.locator('a.ob-door').first().click(); await page.waitForTimeout(1200);
  ok(path(page) === '/anonymous/a-thousand-and-one-nights' && (await noReload(page)), `about page book link → ${path(page)}`);
  await page.goto(BASE + '/'); await page.waitForTimeout(1500); await mark(page);
  const box = page.locator('input[placeholder^="Search"]').first();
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
