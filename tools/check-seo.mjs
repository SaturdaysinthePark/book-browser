// Checks what search engines and link previews get from the server, with no browser and no JavaScript —
// status codes, titles, canonical URLs, descriptions, structured data and crawler text for each kind of page.
// Works against the local dev server or any deploy (a Netlify deploy preview, or the live site):
//   node tools/check-seo.mjs                                   (default http://localhost:8917 — run `npm run serve` first)
//   node tools/check-seo.mjs https://deploy-preview-8--<site>.netlify.app
// Exits non-zero if any check fails.
import fs from 'node:fs';
const BASE = (process.argv[2] || 'http://localhost:8917').replace(/\/+$/, '');
const SITE = 'https://bookjumpr.com';
let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? '  ✓' : '  ✗'} ${msg}`); if (!cond) failed++; };
const get = async (path) => {
  const r = await fetch(BASE + path, { redirect: 'manual' });
  return { status: r.status, location: r.headers.get('location'), html: await r.text() };
};
const tag = (html, re) => (html.match(re) || [])[1];
const title = (h) => tag(h, /<title>([^<]*)<\/title>/);
const canonical = (h) => tag(h, /<link rel="canonical" href="([^"]*)"/);
const desc = (h) => tag(h, /<meta name="description" content="([^"]*)"/);
const ogUrl = (h) => tag(h, /<meta property="og:url" content="([^"]*)"/);
const block = (h) => tag(h, /<!-- seo:start[\s\S]*?(<div class="bj-seo">[\s\S]*?)<!-- seo:end -->/) || '';
const ld = (h) => [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const robots = (h) => tag(h, /<meta name="robots" content="([^"]*)"/);
const ogImage = (h) => tag(h, /<meta property="og:image" content="([^"]*)"/);

console.log(`Checking ${BASE}\n`);

console.log('Homepage /');
{
  const { status, html } = await get('/');
  ok(status === 200, `status 200 (got ${status})`);
  ok(title(html) === 'BookJumpr: Books Mentioned Inside Other Books', `title: ${title(html)}`);
  ok(canonical(html) === `${SITE}/`, `canonical: ${canonical(html)}`);
  ok(/href="\/miguel-de-cervantes\/don-quixote"/.test(block(html)), 'crawler text links to book pages');
  const org = ld(html).flatMap((x) => x['@graph'] || [x]).find((x) => x['@type'] === 'Organization');
  ok(org && org.sameAs && org.sameAs.length === 3, `Organization lists its profiles: ${(org && org.sameAs || []).join(', ')}`);
  ok(ogImage(html) === `${SITE}/social-preview.png?v=5`, `share image: the site card`);
}

console.log('\nBook page /haruki-murakami/norwegian-wood');
{
  const { status, html } = await get('/haruki-murakami/norwegian-wood');
  ok(status === 200, `status 200 (got ${status})`);
  ok(/^Books mentioned in Norwegian Wood by Haruki Murakami \(9\) \| BookJumpr$/.test(title(html) || ''), `title: ${title(html)}`);
  ok(canonical(html) === `${SITE}/haruki-murakami/norwegian-wood`, `canonical: ${canonical(html)}`);
  ok(ogUrl(html) === `${SITE}/haruki-murakami/norwegian-wood`, `og:url: ${ogUrl(html)}`);
  ok(/mentions 9 books/.test(desc(html) || ''), `description: ${desc(html)}`);
  ok(/<h1>Norwegian Wood<\/h1>/.test(block(html)), 'crawler text has the book’s heading');
  ok(/href="\/j-d-salinger\/the-catcher-in-the-rye"/.test(block(html)), 'crawler text links to the books it mentions');
  ok(/No War and Peace, no Kenzaburo Oe/.test(block(html)), 'crawler text has the quotes');
  const book = ld(html).flatMap((x) => x['@graph'] || [x]).find((x) => x['@type'] === 'Book');
  ok(book && book.name === 'Norwegian Wood' && book.mentions && book.mentions.length === 9, 'JSON-LD Book with its 9 mentions');
  ok(/<h2>Norwegian Wood and other books<\/h2>/.test(block(html)) && /mentions 9 books/.test(block(html)), 'book pages carry the "… and other books" write-up');
  ok(!robots(html), 'indexable (no robots noindex)');
  const img = ogImage(html) || '';
  ok(/^https:\/\/bookjumpr\.com\/og\/haruki-murakami\/norwegian-wood\.jpg\?v=[0-9a-f]{8}$/.test(img), `share image is the book's own card: ${img}`);
  const pic = await fetch(BASE + new URL(img).pathname), bytes = Buffer.from(await pic.arrayBuffer());
  ok(pic.status === 200 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes.length < 300000, `and it's a real picture small enough to share (${Math.round(bytes.length / 1024)} KB)`);
  const r = await fetch(BASE + img.replace(SITE, ''));
  ok(r.status === 200 && /image\/jpeg/.test(r.headers.get('content-type') || ''), `…and it loads: ${r.status} ${r.headers.get('content-type')}`);
  await r.arrayBuffer();
}

console.log('\nAuthors have their own share picture');
{
  const img = ogImage((await get('/matt-dinniman')).html) || '', r = await fetch(BASE + img.replace(SITE, '')), bytes = Buffer.from(await r.arrayBuffer());
  ok(/^https:\/\/bookjumpr\.com\/og\/matt-dinniman\.jpg\?v=[0-9a-f]{8}$/.test(img) && r.status === 200 && bytes[0] === 0xff && bytes.length < 300000, `an author with several books: ${img} (${Math.round(bytes.length / 1024)} KB)`);
  ok(ogImage((await get('/adolf-hitler')).html) === `${SITE}/social-preview.png?v=5`, 'authors kept off the home page share the site card');
}

console.log('\nAuthor page /haruki-murakami');
{
  const { status, html } = await get('/haruki-murakami');
  ok(status === 200, `status 200 (got ${status})`);
  ok(/^Haruki Murakami/.test(title(html) || ''), `title: ${title(html)}`);
  ok(canonical(html) === `${SITE}/haruki-murakami`, `canonical: ${canonical(html)}`);
  ok(/href="\/haruki-murakami\/kafka-on-the-shore"/.test(block(html)), 'crawler text lists their books');
}

console.log('\nOther pages');
for (const [path, re] of [['/about', /^About BookJumpr/], ['/stats', /most name-dropped/], ['/new', /^What's new on BookJumpr/]]) {
  const { status, html } = await get(path);
  ok(status === 200 && re.test(title(html) || '') && canonical(html) === SITE + path, `${path}: ${status}, "${title(html)}", canonical ${canonical(html)}`);
}
{
  const { status, html } = await get('/search/kafka');
  ok(status === 200 && /noindex/.test(robots(html) || '') && !canonical(html), `/search/kafka: ${status}, noindex, no canonical`);
  for (const [p, want] of [['/compare', 200], ['/compare/leo-tolstoy/anna-karenina/vs/gustave-flaubert/madame-bovary', 200], ['/compare/homer/iliad/vs/nobody/nothing', 404], ['/compare/homer/iliad', 404]]) {
    const c = await get(p); ok(c.status === want && /noindex/.test(robots(c.html) || ''), `${p}: ${c.status}, noindex`);
  }
  const nw = await get('/network');
  ok(nw.status === 200 && /noindex/.test(robots(nw.html) || '') && canonical(nw.html) === `${SITE}/network`, `/network: ${nw.status}, noindex (a map, almost no text), canonical /network`);
  const n = await get('/network/haruki-murakami/norwegian-wood');
  ok(n.status === 200 && /noindex/.test(robots(n.html) || '') && canonical(n.html) === `${SITE}/network`, `/network/<book>: ${n.status}, noindex, canonical /network`);
}

{
  const { html } = await get('/new');
  const b = block(html);
  ok(/<h2>[A-Z][a-z]+ \d{1,2}, 20\d\d<\/h2>/.test(b) && (b.match(/<li><a href="\/[^"]+\/[^"]+">/g) || []).length >= 5 && !/noindex/.test(robots(html) || ''),
    '/new: indexable, dated sections listing new books and what they mention');
  ok(/href="\/new"/.test(block((await get('/authors')).html)) && /href="\/new"/.test(block((await get('/about')).html)), '/authors and /about link to /new');
}

console.log('\nAuthors A–Z');
{
  const o = await get('/authors');
  ok(o.status === 200 && /^Authors A–Z/.test(title(o.html) || '') && canonical(o.html) === `${SITE}/authors`, `/authors: ${o.status}, "${title(o.html)}", canonical ${canonical(o.html)}`);
  ok(/href="\/authors\/m"/.test(block(o.html)) && /href="\/william-shakespeare"/.test(block(o.html)), '/authors links to every letter and to the most-mentioned authors');
  const m = await get('/authors/m');
  ok(m.status === 200 && /^Authors starting with M/.test(title(m.html) || '') && canonical(m.html) === `${SITE}/authors/m`, `/authors/m: ${m.status}, "${title(m.html)}", canonical ${canonical(m.html)}`);
  ok((block(m.html).match(/<li><a href="\/[^"]+">/g) || []).length > 100 && /href="\/niccolo-machiavelli"/.test(block(m.html)), '/authors/m lists its authors as links');
  ok(ld(m.html).some((g) => (g['@graph'] || []).some((n) => n['@type'] === 'CollectionPage')), '/authors/m has CollectionPage JSON-LD');
  const a = await get('/haruki-murakami');
  ok(/href="\/authors"/.test(block(a.html)), 'author pages link back to /authors');
  const ws = await get('/william-shakespeare');
  ok(/<h2>Shakespeare and other books<\/h2>/.test(block(ws.html)) && /more than \d+ books/.test(block(ws.html)) && /<table>/.test(block(ws.html)), 'author pages carry the "… and other books" write-up (/william-shakespeare)');
  const bad = await get('/authors/zz');
  ok(bad.status === 404 && /noindex/.test(robots(bad.html) || ''), `/authors/zz: 404 + noindex (got ${bad.status})`);
}

console.log('\nThin pages (netlify/seo/quality.js)');
{
  const thin = await get('/spike-hawkins/the-lost-fire-brigade'), thinA = await get('/markus-zusak');
  ok(thin.status === 200 && /noindex, follow/.test(robots(thin.html) || '') && /The Lost Fire Brigade/.test(block(thin.html)),
    'a thin book page still works for visitors but is noindex, follow');
  ok(thinA.status === 200 && /noindex, follow/.test(robots(thinA.html) || ''), 'a thin author page is noindex, follow');
  const sm = await (await fetch(BASE + '/sitemap.xml')).text();
  ok(!sm.includes(`<loc>${SITE}/spike-hawkins/the-lost-fire-brigade</loc>`) && sm.includes(`<loc>${SITE}/voltaire/candide</loc>`),
    'the sitemap leaves thin pages out and keeps strong ones');
}

{
  const { html } = await get('/about');
  const faq = ld(html).flatMap((g) => g['@graph'] || []).find((n) => n['@type'] === 'FAQPage');
  ok(faq && faq.mainEntity.length === 3 && /knowledge graph of books mentioned in other books/.test(faq.mainEntity[0].acceptedAnswer.text) && /<h2>Questions<\/h2>/.test(block(html)),
    '/about: FAQ in the page and as FAQPage structured data');
}

console.log('\nMissing pages and old links');
{
  // every record that was folded into another forwards to the book it is now
  const old = Object.entries(JSON.parse(fs.readFileSync('tools/old-paths.json', 'utf8'))), bad = [];
  await Promise.all([0, 1, 2, 3].map(async (n) => { for (let i = n; i < old.length; i += 4) { const r = await fetch(BASE + '/' + old[i][0], { redirect: 'manual' }); if (r.status !== 301 || !(r.headers.get('location') || '').endsWith('/' + old[i][1])) bad.push(`${old[i][0]} ${r.status}`); } }));
  ok(old.length > 100 && !bad.length, `${old.length} merged books forward to the right page ${bad.slice(0, 5).join(', ')}`);
}
for (const path of ['/nobody/nothing-at-all', '/nobody-at-all']) {
  const { status, html } = await get(path);
  ok(status === 404 && /noindex/.test(robots(html) || ''), `${path}: 404 + noindex (got ${status})`);
}
{
  const { status, location } = await get('/book/haruki-murakami/norwegian-wood');
  ok(status === 301 && location === '/haruki-murakami/norwegian-wood', `/book/<key> → 301 to ${location}`);
}
{
  const a = await get('/adolph-hitler'), b = await get('/adolph-hitler/mein-kampf');
  ok(a.status === 301 && a.location === '/adolf-hitler' && b.status === 301 && b.location === '/adolf-hitler/mein-kampf',
    `old author spelling → 301 (/adolph-hitler → ${a.location}, its book → ${b.location})`);
}

console.log('\nFiles');
for (const path of ['/app.js?v=6', '/bookjumpr-core.js?v=2', '/bookjumpr-syn.js?v=1', '/bookjumpr-notes.js?v=3', '/vendor/react.production.min.js', '/llms.txt', '/llms-full.txt', '/robots.txt', '/sitemap.xml']) {
  const r = await fetch(BASE + path);
  const body = await r.text();
  ok(r.status === 200 && !/^<!DOCTYPE html>/i.test(body), `${path}: ${r.status}, ${body.length.toLocaleString('en-US')} bytes, not the HTML page`);
}
{
  const sm = await (await fetch(BASE + '/sitemap.xml')).text();
  const n = (sm.match(/<url>/g) || []).length;
  ok(n > 1000 && sm.includes(`<loc>${SITE}/haruki-murakami/norwegian-wood</loc>`), `sitemap lists ${n} pages, including book pages`);
  ok(sm.includes(`<loc>${SITE}/authors</loc>`) && sm.includes(`<loc>${SITE}/authors/m</loc>`), 'sitemap lists the A–Z author index');
  ok(sm.includes(`<loc>${SITE}/new</loc>`), 'sitemap lists /new');
}

console.log(failed ? `\n✗ ${failed} check(s) failed` : '\n✓ all checks passed');
process.exitCode = failed ? 1 : 0;
