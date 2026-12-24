#!/usr/bin/env node
// build-graph.mjs — where every book sits on the network page's fixed shapes (graph.js draws them).
//
//   whole      the network's real shape. Books that mention each other pull together (Louvain groups first, then a
//              force layout); a book with a single link sits in a burst around the book it hangs from; books that
//              don't reach the main network drift around the edge.
//   map        the genre map, and
//   influence  the chart of "mentions more" against "mentioned by more": both taken from layouts-data.js.
// The other shapes (around a book, genre wheel, through time) are worked out in the browser.
//
// Output: graph-data.js → window.BookJumprGraph = { k: [keys], whole|map|influence: [x0, y0, …], regions, axes, bins }
// Run:  npm run bj:shapes   (after bj:build, bj:stars and bj:layouts; about 20 seconds)

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { loadData, mulberry32, buildLevel, louvain } from './cluster-communities.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const win = {};
new Function('window', readFileSync(join(ROOT, 'bookjumpr-data.js'), 'utf8'))(win);
new Function('window', readFileSync(join(ROOT, 'layouts-data.js'), 'utf8'))(win);
const { NODES, MENTIONS } = win.BookJumprData, LAY = win.BookJumprLayouts;
const keys = Object.keys(NODES), at = new Map(keys.map((k, i) => [k, i])), n = keys.length, rnd = mulberry32(11);
const adj = keys.map(() => new Set());
for (const [a, b] of MENTIONS) { const i = at.get(a), j = at.get(b); if (i != null && j != null && i !== j) { adj[i].add(j); adj[j].add(i); } }
const deg = adj.map((s) => s.size);

// ---- the parts: one mainland and many islands ----
const part = new Int32Array(n).fill(-1), parts = [];
for (let i = 0; i < n; i++) if (part[i] < 0) { const q = [i]; part[i] = parts.length; for (const a of q) for (const b of adj[a]) if (part[b] < 0) { part[b] = parts.length; q.push(b); } parts.push(q); }
const main = parts.reduce((a, b) => (b.length > a.length ? b : a)), islands = parts.filter((p) => p !== main);

// ---- the mainland's core (2+ links); single-link books hang from one of these ----
const core = main.filter((i) => deg[i] > 1), ci = new Map(core.map((v, i) => [v, i])), N = core.length;
const leaves = core.map((v) => [...adj[v]].filter((x) => deg[x] === 1).sort((a, b) => (NODES[keys[a]][4] < NODES[keys[b]][4] ? -1 : 1)));
const E = []; core.forEach((v, i) => { for (const b of adj[v]) { const j = ci.get(b); if (j > i) E.push([i, j]); } });
const group = groupsOf(N, E);
const SP = 5, own = core.map((v) => 1.6 + Math.sqrt(deg[v])), R = core.map((v, i) => own[i] + (leaves[i].length ? 3 + SP * 0.56 * Math.sqrt(leaves[i].length + 1) * 1.9 : 1.2));
const X = new Float64Array(N), Y = new Float64Array(N), FX = new Float64Array(N), FY = new Float64Array(N), G = Math.max(...group) + 1;
for (let i = 0; i < N; i++) { const g = group[i], r = Math.sqrt(g + 0.5) * 95, a = 6.283 * g * 0.618; X[i] = Math.cos(a) * r + (rnd() + rnd() + rnd() - 1.5) * 46; Y[i] = Math.sin(a) * r + (rnd() + rnd() + rnd() - 1.5) * 46; }
const W = E.map(([a, b]) => (group[a] === group[b] ? 1 : 0.13) / Math.min(deg[core[a]], deg[core[b]]) ** 0.37), sq = core.map((v) => Math.sqrt(1 + deg[v]));
const relax = (iters, o) => {
  for (let it = 0; it < iters; it++) {
    FX.fill(0); FY.fill(0);
    const solid = Math.min(1, it / (iters * 0.3)) * o.solid;
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      const dx = X[i] - X[j], dy = Y[i] - Y[j], q = dx * dx + dy * dy + 1e-3, need = R[i] + R[j] + 2.4;
      let f = o.push(q, i, j);
      if (q < need * need) { const d = Math.sqrt(q); f += ((need - d) * solid) / d; }
      if (f) { FX[i] += dx * f; FY[i] += dy * f; FX[j] -= dx * f; FY[j] -= dy * f; }
    }
    if (it < iters * o.pullFor) E.forEach(([a, b], k) => { const dx = X[b] - X[a], dy = Y[b] - Y[a], d = Math.sqrt(dx * dx + dy * dy) + 1e-3, f = (W[k] * Math.log1p(d / 11) * o.pull) / d; FX[a] += dx * f; FY[a] += dy * f; FX[b] -= dx * f; FY[b] -= dy * f; });
    for (let i = 0; i < N; i++) { const c = o.centre * (1 + deg[core[i]] * 0.03); FX[i] -= X[i] * c; FY[i] -= Y[i] * c; const m = Math.hypot(FX[i], FY[i]) + 1e-6, s = Math.min(m, o.step * (1 - it / (iters * 1.08))) / m; X[i] += FX[i] * s; Y[i] += FY[i] * s; }
  }
};
relax(300, { solid: 0, pull: 9, pullFor: 1, centre: 0.022, step: 16, push: (q, i, j) => (32 * sq[i] * sq[j]) / q });
{ const r = Array.from(X, (x, i) => Math.hypot(x, Y[i])).sort((a, b) => a - b)[Math.floor(N * 0.97)], z = 440 / r; for (let i = 0; i < N; i++) { X[i] *= z; Y[i] *= z; } }   // draw it in, then let the bursts find room
relax(240, { solid: 0.42, pull: 2.6, pullFor: 0.8, centre: 0.03, step: 9, push: (q) => (q < 14400 ? 26 / q ** 1.175 : 0) });

const whole = new Float64Array(2 * n), put = (i, x, y) => { whole[2 * i] = x; whole[2 * i + 1] = y; };
let mx = 0, my = 0; for (let i = 0; i < N; i++) { mx += X[i] / N; my += Y[i] / N; }
core.forEach((v, i) => { const x = X[i] - mx, y = Y[i] - my, a0 = rnd() * 6.28; put(v, x, y); leaves[i].forEach((l, j) => { const r = own[i] + 3 + SP * 0.56 * Math.sqrt(j + 0.6) * 1.75, a = a0 + j * 2.39996; put(l, x + r * Math.cos(a), y + r * Math.sin(a)); }); });
const far = main.map((i) => Math.hypot(whole[2 * i], whole[2 * i + 1])).sort((a, b) => a - b)[Math.floor(main.length * 0.996)];
for (let i = islands.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [islands[i], islands[j]] = [islands[j], islands[i]]; }
const per = Math.ceil(islands.length / 3);
islands.forEach((p, k) => { const ring = Math.floor(k / per), a = (((k % per) + ring * 0.33) / per) * 6.2832, r = far + 24 + ring * 17 + (rnd() - 0.5) * 6; p.slice().sort((x, y) => deg[y] - deg[x]).forEach((v, z) => put(v, Math.cos(a) * r + 3.6 * Math.sqrt(z) * Math.cos(z * 2.4), Math.sin(a) * r + 3.6 * Math.sqrt(z) * Math.sin(z * 2.4))); });
const scale = 1000 / (far + 72), ints = (a, s = 1) => Array.from(a, (v) => Math.round(v * s));

// ---- the two shapes that already had a layout; books with no links at all sit in a strip under them ----
const strip = (name, y, w) => {
  const L = LAY.layouts[name], xy = new Float64Array(2 * n), have = new Set(); let o = 0;
  LAY.keys.forEach((k, i) => { const j = at.get(k); if (j != null) { xy[2 * j] = L.xy[2 * i]; xy[2 * j + 1] = L.xy[2 * i + 1]; have.add(j); } });
  for (let i = 0; i < n; i++) if (!have.has(i)) { xy[2 * i] = -w / 2 + ((o % 142) / 141) * w; xy[2 * i + 1] = y + Math.floor(o / 142) * 12; o++; }
  return ints(xy);
};
// The genre map is a surface whose edges join, so it can be scrolled for ever. Books with no links tuck in beside a book of their genre.
function onMap() {
  const L = LAY.layouts.wrap, { P, PY } = L.guides.torus, xy = new Float64Array(2 * n), have = new Set(), by = {};
  LAY.keys.forEach((k, i) => { const j = at.get(k); if (j != null) { xy[2 * j] = L.xy[2 * i]; xy[2 * j + 1] = L.xy[2 * i + 1]; have.add(j); (by[NODES[k][4]] = by[NODES[k][4]] || []).push(j); } });
  const mod = (v, p) => ((((v + p / 2) % p) + p) % p) - p / 2;
  for (let i = 0; i < n; i++) if (!have.has(i)) { const g = by[NODES[keys[i]][4]] || [...have], j = g[Math.floor(rnd() * g.length)], a = rnd() * 6.283; xy[2 * i] = mod(xy[2 * j] + Math.cos(a) * 11, P); xy[2 * i + 1] = mod(xy[2 * j + 1] + Math.sin(a) * 11, PY); }
  return ints(xy);
}
const reg = LAY.layouts.wrap.regions.map((r) => [r.genre, r.name, Math.round(r.lx ?? r.x), Math.round(r.ly ?? r.y), Math.round(r.r)]);
const F = LAY.layouts.fame, axes = F.guides.axes, bins = F.regions.map((r) => [Math.round(r.x), Math.round(r.y), Math.round(r.r), r.size]);
const out = { k: keys, whole: ints(whole, scale), map: onMap(), period: [LAY.layouts.wrap.guides.torus.P, LAY.layouts.wrap.guides.torus.PY], influence: strip('fame', 1420, 2080), regions: reg, axes, bins };
writeFileSync(join(ROOT, 'graph-data.js'), '/* Generated by tools/build-graph.mjs (npm run bj:shapes) — where every book sits on the network page. */\nwindow.BookJumprGraph = ' + JSON.stringify(out) + ';\n');
console.log(`✓ wrote graph-data.js — ${n} books, ${main.length} connected, ${islands.length} islands, ${G} groups`);

function groupsOf(count, edges) {   // Louvain over the core, small groups kept as they fall
  const level = buildLevel(count, edges.map(([a, b]) => [a, b, 1]));
  const c = louvain(level, 1.25, mulberry32(7)), ids = new Map(), g = new Int32Array(count);
  for (let i = 0; i < count; i++) { if (!ids.has(c[i])) ids.set(c[i], ids.size); g[i] = ids.get(c[i]); }
  return g;
}
