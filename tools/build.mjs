// DB -> bookjumpr-data.js. Reproduces the site's output contract (NODES, MENTIONS, ALIASES).
import { slug } from './slug.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_JS, ROOT } from './db.mjs';

// Mention notes (quotes / context) ship in their own file so the home page doesn't pay for
// them — app.js lazy-loads it on the first book page. Indexed by MENTIONS position.
export const NOTES_JS = path.join(ROOT, 'bookjumpr-notes.js');
export const CORE_JS = path.join(ROOT, 'bookjumpr-core.js');
export const SYN_JS = path.join(ROOT, 'bookjumpr-syn.js');
const NOTE_MAX = 340;

// Pull the site-shaped structures out of the DB. Identity is the book KEY (books.slug),
// which is (title + author)-aware, so the data file carries explicit node keys and the
// site consumes them (no re-deriving identity from title).
//   NODES:    { key: [title, author, year, synopsis, genre] }  (every book)
//   MENTIONS: [[sourceKey, mentionedKey], ...]                 (row order = mentions.id)
//   ALIASES:  { key: [other titles] }                          (books that have any)
// NODES order: metadata books first (by sort_order), then the rest by key — deterministic.
export function computeData(db) {
  const nodeRows = db.prepare(`
    SELECT slug,
           title,
           COALESCE(author, '')   AS author,
           COALESCE(year, 0)      AS year,
           COALESCE(synopsis, '') AS synopsis,
           COALESCE(genre, '')    AS genre
    FROM books
    ORDER BY (sort_order IS NULL), sort_order, slug
  `).all();
  const nodes = {};
  for (const r of nodeRows) nodes[r.slug] = [r.title, r.author, r.year, r.synopsis, r.genre];

  const mentions = db.prepare(`
    SELECT source_slug AS s, mentioned_slug AS t FROM mentions ORDER BY id
  `).all().map((r) => [r.s, r.t]);

  // ALIASES: { key: [other titles] } — only books that have any
  const aliases = {};
  for (const r of db.prepare('SELECT book_slug AS k, alias FROM aliases ORDER BY book_slug, alias').all()) (aliases[r.k] = aliases[r.k] || []).push(r.alias);

  // dates: { key: 'MM' or 'MM-DD' }, only where the full date is known and agrees with the year
  const dates = {};
  for (const r of db.prepare("SELECT slug AS k, year AS y, published AS p FROM books WHERE published <> ''").all()) if (+r.p.slice(0, 4) === r.y) dates[r.k] = r.p.slice(5);

  return { nodes, mentions, aliases, dates };
}

// NOTES: [[mentionIndex, note], ...] — only rows that carry a note, trimmed on a word boundary.
export function computeNotes(db) {
  const rows = db.prepare(`SELECT note FROM mentions ORDER BY id`).all();
  const notes = [];
  rows.forEach((r, i) => {
    let n = (r.note || '').replace(/\s+/g, ' ').trim();
    if (!n) return;
    // A trailing '*' marks an auto-translated quote; keep it through truncation (the page footnotes it).
    const star = /\*$/.test(n);
    if (star) n = n.slice(0, -1).trimEnd();
    if (n.length > NOTE_MAX) n = n.slice(0, NOTE_MAX).replace(/\s+\S*$/, '') + '…';
    notes.push([i, star ? n + '*' : n]);
  });
  return { count: rows.length, notes };
}

export function renderNotesFile({ count, notes }) {
  return `// BookJumpr mention notes — generated from bookjumpr.db (lazy-loaded by app.js on book pages).
// NOTES: [mentionIndex, note] — index into MENTIONS in bookjumpr-data.js (COUNT guards drift).
window.BookJumprNotes = { COUNT: ${count}, NOTES: ${JSON.stringify(notes)} };
`;
}

// The bytes app.js expects. JSON.stringify (no spaces); unicode passes through unescaped.
export function renderFile({ nodes, mentions, aliases = {} }) {
  return `// BookJumpr data — generated from the book graph (bookjumpr.db).
// NODES: key -> [title, author, year, synopsis, genre]
const NODES = ${JSON.stringify(nodes)};
// MENTIONS: [sourceKey, mentionedKey]
const MENTIONS = ${JSON.stringify(mentions)};
// ALIASES: key -> [other titles the book is known by]
const ALIASES = ${JSON.stringify(aliases)};

window.BookJumprData = { NODES: NODES, MENTIONS: MENTIONS, ALIASES: ALIASES };
`;
}

// What the site itself loads, in place of bookjumpr-data.js (which the pipeline's tools read):
//  - bookjumpr-core.js: every book and mention, column by column, without the synopses. A quarter of the size over
//    the wire; app.js puts it back together (expandCore). A book's key is its slugged author and title, so keys are
//    only written out where that doesn't hold (X).
//  - bookjumpr-syn.js: the synopses, fetched once somebody needs one.
// Books and mentions keep their order, so the indexes in bookjumpr-notes.js still apply.
export function renderCoreFile({ nodes, mentions, aliases = {}, dates = {} }) {
  const K = Object.keys(nodes), at = new Map(K.map((k, i) => [k, i])), uniq = (f) => [...new Set(K.map(f))];
  const S = uniq((k) => nodes[k][1] || ''), G = uniq((k) => nodes[k][4] || ''), si = new Map(S.map((x, i) => [x, i])), X = {}, M = [];
  K.forEach((k, i) => { if (k !== `${slug(nodes[k][1] || '') || 'anonymous'}/${slug(nodes[k][0])}`) X[i] = k; });
  for (const [a, b] of mentions) { const s = at.get(a); if (!M.length || M[M.length - 1][0] !== s) M.push([s]); M[M.length - 1].push(at.get(b)); }
  const core = { T: K.map((k) => nodes[k][0]), S, W: K.map((k) => si.get(nodes[k][1] || '')), Y: K.map((k) => nodes[k][2] || 0), G,
    H: K.map((k) => G.indexOf(nodes[k][4] || '')), D: K.map((k) => (nodes[k][3] ? 1 : 0)).join(''), X, M, A: aliases,
    P: Object.fromEntries(K.map((k, i) => [i, dates[k]]).filter((x) => x[1])) };
  return `// BookJumpr core data — generated from bookjumpr.db by tools/build.mjs. Do not edit.
// By book: T title, W author (index into S), Y year, H genre (index into G), D has a synopsis; X: keys that don't follow from author and title. P: month or month-day it came out.
// M: [source, mentioned, mentioned, …] as book indexes. A: key -> [other titles].
window.BookJumprCore = ${JSON.stringify(core)};
`;
}
export function renderSynFile({ nodes }) {
  const S = []; let last = 0;
  Object.keys(nodes).forEach((k, i) => { if (nodes[k][3]) { S.push(i - last, nodes[k][3]); last = i; } });
  return `// BookJumpr synopses — generated from bookjumpr.db by tools/build.mjs (fetched by app.js when needed). Do not edit.
// S: steps from one book index to the next, each followed by that book's synopsis (COUNT guards drift).
window.BookJumprSyn = { COUNT: ${Object.keys(nodes).length}, S: ${JSON.stringify(S)} };
`;
}

// Build the file text from the DB.
export function buildText(db) {
  return renderFile(computeData(db));
}

// Write bookjumpr-data.js (or, with {check:true}, only report whether it would change).
export function writeBuild(db, { check = false, out = DATA_JS, notesOut = NOTES_JS, coreOut = CORE_JS, synOut = SYN_JS } = {}) {
  const data = computeData(db), next = renderFile(data), site = [[coreOut, renderCoreFile(data)], [synOut, renderSynFile(data)]];
  const prev = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : null;
  const nextNotes = renderNotesFile(computeNotes(db));
  const prevNotes = fs.existsSync(notesOut) ? fs.readFileSync(notesOut, 'utf8') : null;
  const changed = next !== prev || nextNotes !== prevNotes || site.some(([f, t]) => !fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== t);
  if (!check) { fs.writeFileSync(out, next); fs.writeFileSync(notesOut, nextNotes); site.forEach(([f, t]) => fs.writeFileSync(f, t)); }
  return { changed, bytes: Buffer.byteLength(next), notesBytes: Buffer.byteLength(nextNotes), identical: prev != null && prevNotes != null && !changed };
}
