// Lists detector candidates that a verify pass did not import and that still need a
// look-up: quoted/reads/byline signal, no dictionary author, not in the batch or the
// rejected list. Usage: node tools/unreviewed-candidates.mjs <slug.candidates.json> [slug.batch.json] [slug.rejected.json]
import { readFileSync, existsSync } from 'node:fs';

const [candPath, batchPath, rejPath] = process.argv.slice(2);
if (!candPath) { console.error('usage: unreviewed-candidates.mjs <candidates.json> [batch.json] [rejected.json]'); process.exit(1); }

const norm = s => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const load = p => (p && existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null);

const cands = load(candPath).candidates;
const done = new Set();
for (const m of load(batchPath)?.mentions ?? []) done.add(norm(m.mentioned));
for (const r of load(rejPath) ?? []) done.add(norm(r.surface ?? r.title ?? ''));

const STRONG = ['quoted', 'reads', 'byline'];
const todo = cands.filter(c => !c.dictAuthor && c.signals.some(s => STRONG.includes(s)) && !done.has(norm(c.surface)));

console.log(`${todo.length} unreviewed candidate(s) with no dictionary author. Web-search each; add real books to the batch, log the rest in <slug>.rejected.json.\n`);
for (const c of todo) console.log(`- ${c.surface}  [${c.signals.join(',')}]\n    ${c.context}`);
