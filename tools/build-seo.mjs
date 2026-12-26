// Writes the text crawlers and AI answer engines can read without running JavaScript (run from the repo root;
// `npm run bj:build` also runs it):
//   node --experimental-sqlite --no-warnings tools/build-seo.mjs [--check]
// 1. index.html — a short block inside <div id="app"> (between the seo:start / seo:end markers): what BookJumpr is,
//    when the data was last updated, the most-mentioned books, and a few real connections with their quotes. The
//    app replaces #app's contents when it renders, and a class set before first paint hides the block, so visitors
//    never see it.
// 2. llms.txt — the same as plain text for AI crawlers, plus question-and-answer pairs drawn from the data.
// 3. llms-full.txt — every book that mentions another, with what it mentions and the quote.
// 4. sitemap.xml — the homepage, about/stats/new, the A–Z author index, and the book and author pages above the
//    quality bar (netlify/seo/quality.js), each with <lastmod> from bookjumpr.db.
// 5. netlify/seo/data.js — the data the edge function (netlify/edge-functions/seo.js) renders each page's head and
//    crawler text from, including which books have their own preview card in og/ (rendered by tools/render-og.mjs).
// 6. changelog-data.js — every book and mention by the day it was added, for the /new page (netlify/seo/data.js
//    carries a lighter version as W, for the server-rendered page).
// The social profiles below go into the site's JSON-LD (index.html) and llms.txt.
// Everything comes from bookjumpr-data.js / bookjumpr-notes.js; dates are book/mention timestamps in bookjumpr.db,
// so rebuilding unchanged data changes nothing.
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { open } from './db.mjs';
import { slug } from './slug.mjs';
import { authorIndex } from '../netlify/seo/authors.js';
import { indexableBook, indexableAuthor } from '../netlify/seo/quality.js';
import { ALIASES as AUTHOR_ALIASES } from './authors.mjs';

const SITE = 'https://bookjumpr.com';
export const PROFILES = [
  ['X', 'https://x.com/saturdaysonx'],
  ['Instagram', 'https://www.instagram.com/saturdaysinabook/'],
  ['TikTok', 'https://www.tiktok.com/@saturdaysinabook'],
];
// a few real connections to show (each must be a quoted forward mention in the data)
const EXAMPLES = [
  ['haruki-murakami/norwegian-wood', 'j-d-salinger/the-catcher-in-the-rye'],
  ['aldous-huxley/brave-new-world', 'william-shakespeare/romeo-and-juliet'],
  ['j-d-salinger/franny-and-zooey', 'j-m-barrie/peter-pan'],
  ['j-d-salinger/the-catcher-in-the-rye', 'charles-dickens/oliver-twist'],
  ['jeffrey-eugenides/the-marriage-plot', 'italo-calvino/invisible-cities'],
];
// books to answer "what books are mentioned in X?" for in llms.txt
const QA_SOURCES = ['haruki-murakami/kafka-on-the-shore', 'haruki-murakami/norwegian-wood', 'j-d-salinger/the-catcher-in-the-rye', 'james-joyce/ulysses'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// notes are stored with their own quote marks (straight or curly) — drop the outer pair; the renderers add theirs
// a trailing '*' marks an auto-translated quote (app.js shows a caption); static pages say so in words
const clean = q => {
  let t = q.trim(); const translated = /\*$/.test(t); if (translated) t = t.slice(0, -1).trim();
  t = t.replace(/^"([^"]*)"$/, '$1').replace(/^“([^“”]*)”$/, '$1');
  return translated ? t + ' [auto-translated]' : t;
};

// what clean() took off, so the page can hand the app the line exactly as stored (rawNote in netlify/seo/render.js):
// nothing, 1 for a straight pair of quotes, 2 for a curly one, or the whole line where it's anything else
const trimmed = (raw, c) => (raw === c ? [] : raw === `"${c}"` ? [1] : raw === `“${c}”` ? [2] : [raw]);

function load() {
  const ctx = { window: {} }; vm.createContext(ctx);
  for (const f of ['bookjumpr-data.js', 'bookjumpr-notes.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx);
  const { NODES, MENTIONS, ALIASES = {} } = ctx.window.BookJumprData, NOTES = {};
  ctx.window.BookJumprNotes.NOTES.forEach(([i, n]) => { NOTES[i] = n; });
  return { NODES, MENTIONS, NOTES, ALIASES };
}

// Timestamps are stored in UTC; date them in the builder's own time zone, so an evening's additions
// don't show up as tomorrow's.
const localDay = (t) => (t ? new Date(String(t).replace(' ', 'T') + 'Z').toLocaleDateString('en-CA') : '');

// newest book/mention timestamp in the DB, as YYYY-MM-DD
export function lastUpdated(db) {
  const r = db.prepare(`SELECT MAX(t) AS t FROM (SELECT MAX(COALESCE(updated_at, created_at)) AS t FROM books
                                               UNION ALL SELECT MAX(created_at) FROM mentions)`).get();
  return localDay(r.t);
}

const by = (NODES, k) => `${NODES[k][0]} by ${NODES[k][1] || 'an unknown author'}`;
const yearLabel = y => (!y ? '' : y < 0 ? 'c. ' + -y + ' BC' : String(y));
const authorSlug = a => slug(a || '') || 'anonymous';   // mirrors P.authorSlug in app.js
const listOf = (names, max) => names.length <= max ? names.join('; ') : names.slice(0, max).join('; ') + `; and ${names.length - max} more`;

export function seoContent(updated) {
  const { NODES, MENTIONS, NOTES, ALIASES } = load();
  const indeg = {}; MENTIONS.forEach(([a, b]) => { if (a !== b && NODES[b]) indeg[b] = (indeg[b] || 0) + 1; });
  const top = Object.keys(indeg).sort((x, y) => indeg[y] - indeg[x] || NODES[x][0].localeCompare(NODES[y][0])).slice(0, 30);
  const examples = EXAMPLES.map(([a, b]) => {
    const i = MENTIONS.findIndex(([x, y]) => x === a && y === b);
    if (i < 0 || !NOTES[i]) throw new Error('example is not a quoted mention: ' + a + ' → ' + b);
    return { a: NODES[a], b: NODES[b], q: clean(NOTES[i]) };
  });
  // every source book, with what it mentions (and the quote where there is one)
  const outs = {};
  MENTIONS.forEach(([a, b], i) => { if (a !== b && NODES[a] && NODES[b]) (outs[a] = outs[a] || []).push({ k: b, q: NOTES[i] ? clean(NOTES[i]) : '' }); });
  const mentioners = k => MENTIONS.filter(([a, b]) => b === k && a !== k && NODES[a]).map(([a]) => a);
  const qa = [
    { q: 'What is BookJumpr?', a: `BookJumpr (${SITE}) is a free database and knowledge graph of books mentioned in other books, tracking when a book explicitly names another through its characters or narration. It covers ${Object.keys(NODES).length.toLocaleString('en-US')} books and ${MENTIONS.length.toLocaleString('en-US')} mentions, most with the line where the mention happens.` },
    { q: 'What is the most mentioned book in other books?', a: `In BookJumpr's data, ${by(NODES, top[0])} is the book most often named inside other books (${indeg[top[0]]} books), followed by ${by(NODES, top[1])} (${indeg[top[1]]}) and ${by(NODES, top[2])} (${indeg[top[2]]}).` },
    ...top.slice(0, 3).map(k => ({ q: `Which books mention ${NODES[k][0]}?`, a: `${indeg[k]} books in BookJumpr mention ${by(NODES, k)}, including ${listOf(mentioners(k).map(m => by(NODES, m)), 8)}. Full list: ${SITE}/${k}` })),
    ...QA_SOURCES.filter(k => NODES[k] && outs[k]).map(k => ({ q: `What books are mentioned in ${NODES[k][0]}?`, a: `${by(NODES, k)} mentions ${outs[k].length} books: ${listOf(outs[k].map(o => by(NODES, o.k)), 12)}. With quotes: ${SITE}/${k}` })),
  ];
  const full = Object.keys(outs).sort((x, y) => NODES[x][0].localeCompare(NODES[y][0]) || x.localeCompare(y))
    .map(k => ({ k, head: by(NODES, k) + (NODES[k][2] ? ` (${yearLabel(NODES[k][2])})` : ''), outs: outs[k] }));
  // the edge function's data (see netlify/seo/render.js for the shape); G: books and authors with their own preview card, with a
  // short hash of the image so a re-rendered card gets a fresh URL (link previews are cached by URL)
  const edge = { B: {}, O: {}, I: {}, A: {}, G: {}, L: ALIASES };   // L: a book's other titles
  for (const k of Object.keys(NODES)) {
    const f = `og/${k}.jpg`;
    if (fs.existsSync(f)) edge.G[k] = crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0, 8);
  }
  for (const f of fs.readdirSync('og')) if (f.endsWith('.jpg')) edge.G[f.slice(0, -4)] = crypto.createHash('sha1').update(fs.readFileSync('og/' + f)).digest('hex').slice(0, 8);      // authors' cards
  // R: old book paths that now redirect, from each book's other titles (a merged-away duplicate's title is kept as one)
  edge.N = [Object.keys(NODES).length, MENTIONS.length];   // [books, mentions], for the About FAQ
  edge.R = {};
  for (const [k, alts] of Object.entries(ALIASES)) for (const alt of alts) {
    const p = `${k.split('/')[0]}/${slug(alt)}`;
    if (NODES[k] && !NODES[p] && p !== k) edge.R[p] = k;
  }
  for (const k of Object.keys(NODES)) {
    const [t, a, y, syn] = NODES[k], as = authorSlug(a);
    edge.B[k] = [t, a, y, syn, as];
    (edge.A[as] = edge.A[as] || [a || 'Anonymous', []])[1].push(k);
  }
  // …and from known author spellings (tools/authors.mjs): /<variant> → /<author>, /<variant>/<title> → their book
  for (const [variant, canon] of Object.entries(AUTHOR_ALIASES)) {
    const from = slug(variant), to = slug(canon);
    if (from === to || !edge.A[to] || edge.A[from]) continue;
    edge.R[from] = to;
    for (const k of edge.A[to][1]) { const p = `${from}/${k.split('/')[1]}`; if (!NODES[p]) edge.R[p] = k; }
  }
  // …and from every record that was folded into another (tools/old-paths.json, written when books are merged)
  for (const [old, now] of Object.entries(JSON.parse(fs.readFileSync('tools/old-paths.json', 'utf8')))) if (!NODES[old] && NODES[now]) edge.R[old] = now;
  MENTIONS.forEach(([a, b], i) => {
    if (a === b || !NODES[a] || !NODES[b]) return;
    if (!(edge.O[a] = edge.O[a] || []).some(([m]) => m === b)) edge.O[a].push([b, NOTES[i] ? clean(NOTES[i]) : '', ...(NOTES[i] ? trimmed(NOTES[i], clean(NOTES[i])) : [])]);
    if (!(edge.I[b] = edge.I[b] || []).includes(a)) edge.I[b].push(a);
  });
  // pages worth listing in the sitemap: the ones above the quality bar (netlify/seo/quality.js); the rest are
  // served with noindex
  const pages = Object.keys(NODES).filter(k => indexableBook(edge, k));
  return { updated, MENTIONS, books: Object.keys(NODES).length, mentions: MENTIONS.length, top: top.map(k => ({ k, t: NODES[k][0], a: NODES[k][1], n: indeg[k] })),
    examples: examples.map((e, i) => ({ ...e, ka: EXAMPLES[i][0], kb: EXAMPLES[i][1] })), qa, full, NODES, edge, pages };
}

export function renderHtml(s) {
  return [
    '<!-- seo:start — generated by tools/build-seo.mjs; hidden once the app runs -->',
    '<div class="bj-seo">',
    '<h1>BookJumpr: books mentioned inside other books</h1>',
    `<p><time datetime="${s.updated}">Updated ${prettyDate(s.updated)}</time> · ${s.books.toLocaleString('en-US')} books · ${s.mentions.toLocaleString('en-US')} mentions</p>`,
    `<p>BookJumpr is a database and knowledge graph of books mentioned in other books, tracking when a book explicitly names another through its characters or narration. It covers ${s.books.toLocaleString('en-US')} books and ${s.mentions.toLocaleString('en-US')} mentions, most with the line where it happens. Pick a book, see every book it mentions and every book that mentions it, and jump from one to the next.</p>`,
    '<h2>A few connections</h2>',
    '<ul>',
    ...s.examples.map(e => `<li><a href="/${e.ka}"><cite>${esc(e.a[0])}</cite></a> (${esc(e.a[1])}) mentions <a href="/${e.kb}"><cite>${esc(e.b[0])}</cite></a>: “${esc(e.q)}”</li>`),
    '</ul>',
    '<h2>The most-mentioned books</h2>',
    '<ol>',
    ...s.top.map(b => `<li><a href="/${b.k}"><cite>${esc(b.t)}</cite></a> by ${esc(b.a)}, mentioned in ${b.n} books</li>`),
    '</ol>',
    '<p><a href="/stats">All the most-mentioned books</a> · <a href="/about">About BookJumpr</a></p>',
    '</div>',
    '<!-- seo:end -->',
  ].join('\n');
}

const prettyDate = d => { const [y, m, day] = d.split('-').map(Number); return `${MONTHS[m - 1]} ${day}, ${y}`; };

export function renderLlms(s) {
  return [
    '# BookJumpr',
    '',
    `Last updated: ${s.updated}. Updated whenever books are added.`,
    '',
    `> BookJumpr (${SITE}) is a database and knowledge graph of books mentioned in other books, tracking when a book explicitly names another through its characters or narration. ${s.books.toLocaleString('en-US')} books, ${s.mentions.toLocaleString('en-US')} mentions.`,
    '',
    'Each mention links a book to a book it names, usually with the line from the text where it happens. On the site you pick a book, see every book it mentions and every book that mentions it, and jump between them.',
    '',
    `A book's page is at ${SITE}/<author-slug>/<title-slug>, e.g. ${SITE}/haruki-murakami/norwegian-wood. An author's page is at ${SITE}/<author-slug>. The most-mentioned books are at ${SITE}/stats.`,
    '',
    // links in the llms.txt convention: - [Title](url): description
    '## Key pages',
    '',
    `- [Home](${SITE}/): search for a book or author, or wander the wall of covers`,
    `- [The most-mentioned books](${SITE}/stats): the books named most often inside other books`,
    `- [Authors A–Z](${SITE}/authors): every author on BookJumpr`,
    `- [What's new](${SITE}/new): the latest books and mentions, by the day they were added`,
    `- [About](${SITE}/about): what BookJumpr is and what counts as a mention`,
    `- [Every book and what it mentions](${SITE}/llms-full.txt): the full list, with quotes`,
    '',
    '## Example connections',
    '',
    ...s.examples.map(e => `- [${e.a[0]}](${SITE}/${e.ka}) (${e.a[1]}) mentions [${e.b[0]}](${SITE}/${e.kb}): "${e.q}"`),
    '',
    '## The most-mentioned books',
    '',
    ...s.top.map(b => `- [${b.t}](${SITE}/${b.k}) by ${b.a}: mentioned in ${b.n} books`),
    '',
    '## Questions BookJumpr answers',
    '',
    ...s.qa.flatMap(x => [`Q: ${x.q}`, `A: ${x.a}`, '']),
    `For every book and what it mentions, with quotes, see ${SITE}/llms-full.txt`,
    '',
    '## Elsewhere',
    '',
    ...PROFILES.map(([name, url]) => `- [${name}](${url})`),
    '',
  ].join('\n');
}

export function renderLlmsFull(s) {
  return [
    '# BookJumpr: every book and the books it mentions',
    '',
    `> Generated from BookJumpr (${SITE}). Last updated: ${s.updated}. ${s.full.length.toLocaleString('en-US')} books that mention other books, ${s.mentions.toLocaleString('en-US')} mentions in all. Where a mention has a note, it is usually the line from the book where the mention happens.`,
    '',
    ...s.full.flatMap(b => [
      `## ${b.head}`,
      `${SITE}/${b.k}`,
      ...b.outs.map(o => `- ${by(s.NODES, o.k)}${o.q ? `: "${o.q}"` : ''}`),
      '',
    ]),
  ].join('\n');
}

// W: what's new — the latest import batches, by day. r: the newest RECENT days in full,
// [day, new books, mentions, [[sourceKey, [mentionedKey, …]], …]] (sources with the most mentions first); o: the
// days before them as [day, mentions, new books, [[sourceKey, mentions], …]]. Only books and mentions still in the
// data count.
const RECENT = 4;
export function recentChanges(db, NODES) {
  const day = localDay, days = {}, at = d => (days[d] = days[d] || { b: 0, m: 0, src: {} });
  for (const r of db.prepare('SELECT slug, created_at AS t FROM books').all()) if (NODES[r.slug] && day(r.t)) at(day(r.t)).b++;
  for (const r of db.prepare('SELECT source_slug AS a, mentioned_slug AS b, created_at AS t FROM mentions ORDER BY id').all()) {
    if (r.a === r.b || !NODES[r.a] || !NODES[r.b] || !day(r.t)) continue;
    const d = at(day(r.t)), l = (d.src[r.a] = d.src[r.a] || []);
    if (!l.includes(r.b)) { l.push(r.b); d.m++; }
  }
  const order = Object.keys(days).filter(d => days[d].m).sort().reverse();
  const title = k => NODES[k][0];
  const sources = d => Object.entries(days[d].src)
    .sort(([a, x], [b, y]) => y.length - x.length || title(a).localeCompare(title(b)) || (a < b ? -1 : 1));
  return {
    r: order.slice(0, RECENT).map(d => [d, days[d].b, days[d].m, sources(d)
      .map(([k, l]) => [k, l.slice().sort((a, b) => title(a).localeCompare(title(b)) || (a < b ? -1 : 1))])]),
    o: order.slice(RECENT).map(d => [d, days[d].m, days[d].b, sources(d).map(([k, l]) => [k, l.length])]),
  };
}

// The app's copy (changelog-data.js): every day, newest first, as [day, new books, mentions, [mention index, …]],
// the indexes pointing into bookjumpr-data.js's MENTIONS (M is its length, so the app can tell the two apart if
// they drift). The app groups each day by the book doing the mentioning, so the file stays small.
export function changesForApp(db, NODES, MENTIONS) {
  const day = localDay, when = {}, books = {};
  for (const r of db.prepare('SELECT source_slug AS a, mentioned_slug AS b, created_at AS t FROM mentions').all()) {
    const k = r.a + '|' + r.b, d = day(r.t);
    if (d && !(when[k] <= d)) when[k] = d;
  }
  for (const r of db.prepare('SELECT slug, created_at AS t FROM books').all()) if (NODES[r.slug] && day(r.t)) books[day(r.t)] = (books[day(r.t)] || 0) + 1;
  const days = {}, seen = {};
  MENTIONS.forEach(([a, b], i) => {
    const k = a + '|' + b, d = when[k];
    if (a === b || !NODES[a] || !NODES[b] || !d || seen[k]) return;
    seen[k] = 1; (days[d] = days[d] || []).push(i);
  });
  return { M: MENTIONS.length, d: Object.keys(days).sort().reverse().map(d => [d, books[d] || 0, days[d].length, days[d]]) };
}

export function renderChangesData(C) {
  return '// Generated by tools/build-seo.mjs from bookjumpr.db — do not edit. The /new page (app.js) loads it.\n' +
    'window.BookJumprChanges = ' + JSON.stringify(C) + ';\n';
}

// newest timestamp touching each book (the book row, or a mention from or to it), as YYYY-MM-DD
export function bookDates(db) {
  const d = {};
  const bump = (k, t) => { t = localDay(t); if (k && t && !(d[k] >= t)) d[k] = t; };
  for (const r of db.prepare('SELECT slug, COALESCE(updated_at, created_at) AS t FROM books').all()) bump(r.slug, r.t);
  for (const r of db.prepare('SELECT source_slug AS a, mentioned_slug AS b, created_at AS t FROM mentions').all()) { bump(r.a, r.t); bump(r.b, r.t); }
  return d;
}

export function renderSitemap(s, dates) {
  const url = (loc, lastmod) => `  <url><loc>${SITE}${loc}</loc><lastmod>${lastmod}</lastmod></url>`;
  // author pages above the bar, dated by their newest book
  const authors = {};
  for (const k of Object.keys(s.edge.B)) {
    const as = s.edge.B[k][4], t = dates[k] || s.updated;
    if (indexableAuthor(s.edge, as) && !(authors[as] >= t)) authors[as] = t;
  }
  return ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    url('/', s.updated), url('/about', s.updated), url('/stats', s.updated), url('/new', s.edge.W.r.length ? s.edge.W.r[0][0] : s.updated),
    url('/authors', s.updated), ...authorIndex(s.edge).letters.map(x => url('/authors/' + x.slug, s.updated)),
    ...s.pages.slice().sort().map(k => url('/' + k, dates[k] || s.updated)),
    ...Object.keys(authors).sort().map(a => url('/' + a, authors[a])),
    '</urlset>', ''].join('\n');
}

export function renderEdgeData(s) {
  return '// Generated by tools/build-seo.mjs from bookjumpr-data.js / bookjumpr-notes.js — do not edit.\n' +
    '// Shape: see netlify/seo/render.js. Used by the edge function netlify/edge-functions/seo.js.\n' +
    'export default ' + JSON.stringify(s.edge) + ';\n';
}

// returns true if anything changed (or, with check, would change)
export function writeSeo(db, { check = false } = {}) {
  const s = seoContent(lastUpdated(db));
  s.edge.W = recentChanges(db, s.NODES);
  const html = fs.readFileSync('index.html', 'utf8');
  const re = /<!-- seo:start[\s\S]*?<!-- seo:end -->/;
  if (!re.test(html)) throw new Error('index.html: no seo:start / seo:end markers');
  const files = { 'index.html': html.replace(re, renderHtml(s)), 'llms.txt': renderLlms(s), 'llms-full.txt': renderLlmsFull(s),
    'sitemap.xml': renderSitemap(s, bookDates(db)), 'netlify/seo/data.js': renderEdgeData(s),
    'changelog-data.js': renderChangesData(changesForApp(db, s.NODES, s.MENTIONS)) };
  const stale = Object.keys(files).filter(f => !fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== files[f]);
  if (!check) stale.forEach(f => fs.writeFileSync(f, files[f]));
  return stale.length > 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check'), db = open(), changed = writeSeo(db, { check });
  db.close();
  console.log(check ? (changed ? '! seo text WOULD change' : '✓ seo text up to date') : (changed ? '✓ wrote the seo block in index.html, llms.txt, llms-full.txt, sitemap.xml, netlify/seo/data.js, changelog-data.js' : '✓ seo text — no change'));
  if (check && changed) process.exitCode = 1;
}
