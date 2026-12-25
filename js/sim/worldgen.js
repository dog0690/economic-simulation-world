// Builds the island from a seed: land, rivers, towns, roads, sea lanes, building lots, work sites and forest.
// The same seed always gives the same island, so saves store the seed and not the map.

import { Rng, makeNoise, Heap, clamp, lerp, smooth } from './util.js';
import { TOWN_KINDS, S, NS } from './data.js';

export const N = 152;        // cells per side
export const V = N + 1;      // heights live on vertices
const at = (i, j) => j * V + i;
const inside = (i, j) => i >= 0 && j >= 0 && i < V && j < V;
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function heightAt(h, x, z) {
  x = clamp(x, 0, N - 0.001); z = clamp(z, 0, N - 0.001);
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
  const a = h[at(i, j)], b = h[at(i + 1, j)], c = h[at(i, j + 1)], d = h[at(i + 1, j + 1)];
  return fx + fz < 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
}

function slopeAt(h, i, j, r = 1) {
  const i0 = Math.max(0, i - r), i1 = Math.min(N, i + r), j0 = Math.max(0, j - r), j1 = Math.min(N, j + r);
  return Math.hypot((h[at(i1, j)] - h[at(i0, j)]) / (i1 - i0), (h[at(i, j1)] - h[at(i, j0)]) / (j1 - j0));
}

function shapeLand(rng) {
  const h = new Float32Array(V * V), { noise, fbm } = makeNoise(rng);
  const ang = rng.range(0, Math.PI * 2), dx = Math.cos(ang), dz = Math.sin(ang), side = rng.chance(0.5) ? 1 : -1;
  const main = { x: N / 2 - dx * 15, z: N / 2 - dz * 15, ru: 39, rv: 55 };
  const isle = { x: N / 2 + dx * 49, z: N / 2 + dz * 49, r: 17 };
  // Mountain ridge in the main island's own axes (u toward the islet, v across), away from the strait.
  const ra = [-0.42, side * rng.range(0.42, 0.62)], rb = [-0.3, side * rng.range(-0.3, -0.05)];
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const wx = i + 7 * noise(i * 0.028 + 9, j * 0.028), wz = j + 7 * noise(i * 0.028, j * 0.028 + 31);
    const px = wx - main.x, pz = wz - main.z;
    const u = (px * dx + pz * dz) / main.ru, v = (-px * dz + pz * dx) / main.rv;
    const rough = fbm(i * 0.04 + 50, j * 0.04 + 50, 4);
    const em = 1 - Math.hypot(u, v) + 0.34 * rough;
    const ei = (1 - Math.hypot(wx - isle.x, wz - isle.z) / isle.r) + 0.3 * rough;
    let e = Math.max(em, ei * 0.8);
    // Keep a rim of open sea around the map.
    const rim = Math.min(i, j, N - i, N - j) / 12;
    if (rim < 1) e = Math.min(e, lerp(-0.5, e, clamp(rim, 0, 1)));
    let y;
    if (e < 0) y = Math.max(-5.5, e * 11);
    else {
      const roll = 0.5 + 0.5 * fbm(i * 0.055, j * 0.055 + 80, 3);
      y = 0.1 + 1.5 * smooth(0, 0.16, e) + 2.6 * smooth(0.1, 0.8, e) * roll;
      if (em > 0) {
        // Distance to the ridge line, in normalised island units.
        const abx = rb[0] - ra[0], aby = rb[1] - ra[1];
        const t = clamp(((u - ra[0]) * abx + (v - ra[1]) * aby) / (abx * abx + aby * aby), 0, 1);
        const d = Math.hypot((u - ra[0] - abx * t) * main.ru, (v - ra[1] - aby * t) * main.rv) / 19;
        if (d < 1) {
          const ridged = 1 - Math.abs(fbm(i * 0.075 + 7, j * 0.075 + 3, 4)) * 2.1;
          y += Math.pow(1 - d, 1.9) * (4 + 11 * clamp(ridged, 0, 1)) * smooth(0.02, 0.24, em);
        }
      }
    }
    h[at(i, j)] = y;
  }
  return { h, noise, fbm, dir: { x: dx, z: dz, a: ang }, main, isle };
}

// Drain the land to the sea, then keep the few longest channels as rivers.
function carveRivers(h, rng) {
  const M = V * V, fill = new Float32Array(M).fill(Infinity), to = new Int32Array(M).fill(-1), order = [];
  const heap = new Heap();
  for (let k = 0; k < M; k++) if (h[k] <= 0) { fill[k] = h[k]; heap.push(h[k], k); }
  while (heap.size) {
    const k = heap.pop(), i = k % V, j = (k / V) | 0;
    if (h[k] > 0) order.push(k);
    for (const [a, b] of D8) {
      if (!inside(i + a, j + b)) continue;
      const n = at(i + a, j + b);
      if (fill[n] !== Infinity) continue;
      fill[n] = Math.max(h[n], fill[k] + 0.0008 + rng.next() * 0.0004);
      to[n] = k; heap.push(fill[n], n);
    }
  }
  const acc = new Float32Array(M).fill(1);
  for (let q = order.length - 1; q >= 0; q--) if (to[order[q]] >= 0) acc[to[order[q]]] += acc[order[q]];
  const up = new Map();
  for (const k of order) { const t = to[k]; if (!up.has(t)) up.set(t, []); up.get(t).push(k); }
  const mouths = order.filter(k => h[to[k]] <= 0).sort((a, b) => acc[b] - acc[a]);
  const rivers = [], wet = new Uint8Array(M);
  for (const m of mouths) {
    if (rivers.length >= 3 || acc[m] < 260) break;
    const path = [to[m]];
    let k = m;
    while (k !== undefined && acc[k] > 42) {
      path.push(k);
      k = (up.get(k) || []).reduce((best, c) => (best === undefined || acc[c] > acc[best] ? c : best), undefined);
    }
    if (path.length < 16) continue;
    path.reverse();
    // Keep to a smooth line down the valley. The bed only ever runs downhill.
    const line = chaikin(path.filter((_, q) => q % 4 === 0 || q === path.length - 1).map(k => [k % V, (k / V) | 0]), 3);
    let bed = Infinity;
    const pts = line.map((p, q) => { const w = lerp(0.4, 1.15, q / line.length); bed = Math.min(bed, Math.max(heightAt(h, p[0], p[1]) - 0.34, -0.3)); return { x: p[0], z: p[1], w, bed, y: Math.max(bed + 0.2, 0.015) }; });
    // Cut the channel: flat across the bed, with firm banks.
    const near = new Map();
    for (const p of pts) for (let b = Math.floor(p.z) - 3; b <= p.z + 4; b++) for (let a = Math.floor(p.x) - 3; a <= p.x + 4; a++) {
      if (!inside(a, b)) continue;
      const n = at(a, b), d = Math.hypot(a - p.x, b - p.z), o = near.get(n);
      if (d < 3.4 && (!o || d < o.d)) near.set(n, { d, p });
    }
    for (const [n, { d, p }] of near) {
      const half = 1.02 + p.w * 0.42;
      h[n] = Math.min(h[n], p.bed + Math.max(0, d - half) * 0.85);
      if (d < half + 0.2) wet[n] = 2; else if (d < half + 1.15 && !wet[n]) wet[n] = 1;
    }
    rivers.push(pts.map(p => ({ x: p.x, z: p.z, w: p.w, y: p.y })));
  }
  return { rivers, wet };
}

function chaikin(pts, rounds) {
  for (let r = 0; r < rounds; r++) {
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    out.push(pts[pts.length - 1]);
    pts = out;
  }
  return pts;
}

function distanceField(test) {
  const d = new Int16Array(V * V).fill(-1), q = [];
  for (let k = 0; k < V * V; k++) if (test(k)) { d[k] = 0; q.push(k); }
  for (let s = 0; s < q.length; s++) {
    const k = q[s], i = k % V, j = (k / V) | 0;
    for (let n = 0; n < 4; n++) {
      const a = i + D8[n][0], b = j + D8[n][1];
      if (inside(a, b) && d[at(a, b)] < 0) { d[at(a, b)] = d[k] + 1; q.push(at(a, b)); }
    }
  }
  return d;
}

function findPath(from, to, cost, est = 0.4) {
  const M = V * V, g = new Float32Array(M).fill(Infinity), prev = new Int32Array(M).fill(-1), done = new Uint8Array(M);
  const ti = to % V, tj = (to / V) | 0, heap = new Heap();
  g[from] = 0; heap.push(0, from);
  while (heap.size) {
    const k = heap.pop();
    if (done[k]) continue;
    done[k] = 1;
    if (k === to) break;
    const i = k % V, j = (k / V) | 0;
    for (const [a, b] of D8) {
      if (!inside(i + a, j + b)) continue;
      const n = at(i + a, j + b);
      if (done[n]) continue;
      const c = cost(k, n);
      if (c === Infinity) continue;
      const t = g[k] + c * (a && b ? 1.414 : 1);
      if (t < g[n]) { g[n] = t; prev[n] = k; heap.push(t + est * Math.hypot(i + a - ti, j + b - tj), n); }
    }
  }
  if (g[to] === Infinity) return null;
  const path = [];
  for (let k = to; k >= 0; k = prev[k]) path.push(k);
  return { path: path.reverse(), cost: g[to] };
}

export function generate(seed) {
  const rng = new Rng(seed), land = shapeLand(rng), { h, noise, fbm } = land;
  const { rivers, wet } = carveRivers(h, rng);
  const M = V * V;
  const coast = distanceField(k => h[k] <= 0), sea = distanceField(k => h[k] > 0);
  // Split the land into connected pieces so roads never try to cross the strait.
  const piece = new Int16Array(M).fill(-1);
  let pieces = 0;
  for (let k = 0; k < M; k++) {
    if (h[k] <= 0.1 || piece[k] >= 0) continue;
    const q = [k]; piece[k] = pieces;
    for (let s = 0; s < q.length; s++) {
      const i = q[s] % V, j = (q[s] / V) | 0;
      for (const [a, b] of D8) if (inside(i + a, j + b)) { const n = at(i + a, j + b); if (h[n] > 0.1 && piece[n] < 0) { piece[n] = pieces; q.push(n); } }
    }
    pieces++;
  }
  const mainPiece = piece[at(Math.round(land.main.x + land.dir.x * 8), Math.round(land.main.z + land.dir.z * 8))];
  const islePiece = piece[at(Math.round(land.isle.x), Math.round(land.isle.z))];

  // Land quality.
  const fert = new Float32Array(M), forest = new Float32Array(M), rock = new Float32Array(M);
  const river = distanceField(k => wet[k] === 2);
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const k = at(i, j);
    if (h[k] <= 0.12) continue;
    const s = slopeAt(h, i, j), wetness = 0.5 + 0.5 * fbm(i * 0.03 + 200, j * 0.03 + 17, 3) + (river[k] >= 0 ? 0.35 * clamp(1 - river[k] / 9, 0, 1) : 0);
    rock[k] = clamp(smooth(3.6, 6.2, h[k]) + smooth(0.75, 1.5, s) * smooth(2.6, 4, h[k]), 0, 1);
    fert[k] = clamp((0.35 + 0.95 * wetness) * (1 - smooth(2.6, 5, h[k])) * (1 - smooth(0.25, 0.8, s)) * smooth(0, 4, coast[k]), 0, 1.3);
    const f = fbm(i * 0.05 + 90, j * 0.05 + 140, 4) + 0.35 * (wetness - 0.5) + 0.16 * smooth(1.6, 4, h[k]);
    forest[k] = coast[k] < 2 || h[k] > 9 || wet[k] === 2 ? 0 : smooth(-0.06, 0.16, f) * (1 - smooth(6.5, 9, h[k])) * (1 - 0.7 * smooth(1.1, 1.9, s));
  }

  // --- Towns ---
  const disc = (ci, cj, r, fn) => {
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (a * a + b * b <= r * r && inside(ci + a, cj + b)) fn(at(ci + a, cj + b), Math.hypot(a, b));
  };
  const spots = [];
  for (let j = 14; j < V - 14; j += 2) for (let i = 14; i < V - 14; i += 2) {
    const k = at(i, j);
    if (h[k] < 0.5 || h[k] > 3.8 || wet[k]) continue;
    let ground = 0, cells = 0, lo = 99, hi = -99, fe = 0, fo = 0, ro = 0, gr = 0, wt = 0;
    disc(i, j, 7, n => { cells++; if (h[n] > 0.3) { ground++; lo = Math.min(lo, h[n]); hi = Math.max(hi, h[n]); } if (wet[n] === 2) wt++; });
    if (ground / cells < 0.72 || hi - lo > 3.4 || wt > 12) continue;
    let c = 0;
    disc(i, j, 18, (n, d) => { if (d < 7 || h[n] <= 0.2) return; c++; fe += fert[n]; fo += forest[n]; ro += rock[n]; gr += fert[n] * (1 - forest[n]) * smooth(1, 3, h[n]); });
    spots.push({ i, j, k, coast: coast[k], flat: 1 - (hi - lo) / 3.4, fe: fe / (c || 1), fo: fo / (c || 1), ro: ro / (c || 1), gr: gr / (c || 1), piece: piece[k] });
  }
  const towns = [];
  const gap = s => towns.reduce((m, t) => Math.min(m, Math.hypot(t.x - s.i, t.z - s.j)), 99);
  const midx = land.main.x + land.dir.x * 14, midz = land.main.z + land.dir.z * 14;
  const wants = {
    port: s => (s.coast >= 4 && s.coast <= 7 ? 3 : -9) + s.flat - Math.hypot(s.i - midx, s.j - midz) * 0.045,
    mine: s => 6.5 * Math.min(s.ro, 0.45) + s.flat * 0.5 - (s.coast < 8 ? 0.4 : 0),
    farm: s => 3.2 * s.fe - s.fo * 1.2 + s.flat * 0.5,
    wood: s => 4 * s.fo + s.flat * 0.4,
    wool: s => 4 * s.gr + s.flat * 0.3 - s.fo,
    fish: s => (s.piece === islePiece && islePiece !== mainPiece ? 6 : 0) + (s.coast >= 4 && s.coast <= 7 ? 1.4 : s.coast < 9 ? 0 : -4) + s.flat,
  };
  for (const kind of TOWN_KINDS) {
    let best = null, bs = -1e9;
    for (let need = 27; need >= 15 && !best; need -= 4) {
      for (const s of spots) {
        if (kind.id !== 'fish' && s.piece !== mainPiece) continue;
        const g = gap(s);
        if (g < need) continue;
        const v = wants[kind.id](s) - Math.max(0, g - 42) * 0.03;
        if (v > bs) { bs = v; best = s; }
      }
    }
    if (!best) throw new Error('no room for town ' + kind.id);
    towns.push({ id: towns.length, kind: kind.id, label: kind.label, name: rng.pick(kind.names), x: best.i, z: best.j, y: 0, piece: best.piece, coast: best.coast });
  }

  // Level the ground under each town.
  for (const t of towns) {
    let s = 0, c = 0;
    disc(t.x, t.z, 6, n => { if (h[n] > 0.3) { s += h[n]; c++; } });
    const y = Math.max(0.75, s / c);
    disc(t.x, t.z, 15, (n, d) => {
      if (h[n] < 0.15 || wet[n]) return;
      const w = (1 - smooth(8.5, 15, d)) * (river[n] < 0 ? 1 : smooth(1, 5, river[n]));
      h[n] = lerp(h[n], y + (h[n] - y) * 0.1, w);
    });
    t.y = heightAt(h, t.x, t.z);
  }

  // --- Roads and sea lanes ---
  const isRoad = new Uint8Array(M);
  const roadCost = (a, b) => {
    if (h[b] < 0.18 && wet[b] !== 2) return Infinity;
    const s = Math.abs(h[b] - h[a]);
    return (1 + 9 * s * s + 2.2 * s + (wet[b] === 2 ? 5 : 0) + smooth(6, 9, h[b]) * 5) * (isRoad[b] ? 0.42 : 1);
  };
  const seaCost = (a, b) => (h[b] > -0.45 ? Infinity : 1 + (sea[b] < 5 ? (5 - sea[b]) * 0.5 : 0));
  const edges = [];
  const landTowns = towns.filter(t => t.piece === mainPiece);
  const pairs = [];
  for (let a = 0; a < landTowns.length; a++) for (let b = a + 1; b < landTowns.length; b++) {
    const A = landTowns[a], B = landTowns[b], p = findPath(at(A.x, A.z), at(B.x, B.z), roadCost);
    if (p) pairs.push({ a: A.id, b: B.id, cost: p.cost });
  }
  pairs.sort((p, q) => p.cost - q.cost);
  const group = towns.map((_, i) => i), root = i => (group[i] === i ? i : (group[i] = root(group[i])));
  const lay = (a, b, most = Infinity) => {
    const p = findPath(at(towns[a].x, towns[a].z), at(towns[b].x, towns[b].z), roadCost);
    if (!p || p.path.length > most) return false;
    for (const k of p.path) isRoad[k] = 1;
    // Ease the ground along the road so carts do not leap about.
    const ys = p.path.map(k => h[k]);
    p.path.forEach((k, q) => {
      if (wet[k]) return;
      let s = 0, c = 0;
      for (let o = -3; o <= 3; o++) if (ys[q + o] !== undefined) { s += ys[q + o]; c++; }
      h[k] = lerp(h[k], s / c, 0.75);
      const i = k % V, j = (k / V) | 0;
      for (let n = 0; n < 4; n++) { const m = at(i + D8[n][0], j + D8[n][1]); if (!isRoad[m] && !wet[m] && h[m] > 0.2) h[m] = lerp(h[m], h[k], 0.4); }
    });
    edges.push({ a, b, kind: 'road', cells: p.path });
    return true;
  };
  const reach = new Map();
  const linked = (a, b) => reach.get(a + '-' + b) ?? Infinity;
  const relink = () => {
    for (const s of towns) {
      const d = towns.map(() => Infinity); d[s.id] = 0;
      for (let r = 0; r < towns.length; r++) for (const e of edges) { const l = e.cells.length; d[e.b] = Math.min(d[e.b], d[e.a] + l); d[e.a] = Math.min(d[e.a], d[e.b] + l); }
      d.forEach((v, i) => reach.set(s.id + '-' + i, v));
    }
  };
  for (const p of pairs) if (root(p.a) !== root(p.b)) { group[root(p.a)] = root(p.b); lay(p.a, p.b); }
  relink();
  let extra = 0;
  for (const p of pairs) {
    if (extra >= 2) break;
    const direct = Math.hypot(towns[p.a].x - towns[p.b].x, towns[p.a].z - towns[p.b].z);
    // Only worth building if it is a real short cut.
    if (linked(p.a, p.b) > direct * 1.75 && lay(p.a, p.b, linked(p.a, p.b) * 0.8)) { relink(); extra++; }
  }

  // Harbours: the closest open water to each coastal town.
  const open = new Uint8Array(M); // water joined to the map edge
  { const q = [0]; open[0] = 1; for (let s = 0; s < q.length; s++) { const i = q[s] % V, j = (q[s] / V) | 0; for (let n = 0; n < 4; n++) { const a = i + D8[n][0], b = j + D8[n][1]; if (inside(a, b) && !open[at(a, b)] && h[at(a, b)] <= -0.45) { open[at(a, b)] = 1; q.push(at(a, b)); } } } }
  for (const t of towns) {
    t.dock = null;
    if (t.coast > 9) continue;
    let best = null, bd = 99;
    disc(t.x, t.z, 16, (n, d) => { if (open[n] && sea[n] >= 2 && d < bd) { bd = d; best = n; } });
    if (best === null) continue;
    const wx = best % V, wz = (best / V) | 0;
    let shore = null, sd = 99;
    disc(wx, wz, 7, (n, d) => { if (h[n] > 0.15 && piece[n] === t.piece && d < sd) { sd = d; shore = n; } });
    if (shore === null) continue;
    t.dock = { x: wx, z: wz, sx: shore % V, sz: (shore / V) | 0, k: best };
  }
  const ports = towns.filter(t => t.dock);
  const isle = towns[5];
  for (let a = 0; a < ports.length; a++) for (let b = a + 1; b < ports.length; b++) {
    const A = ports[a], B = ports[b];
    const p = findPath(A.dock.k, B.dock.k, seaCost, 0.9);
    if (!p) continue;
    // Skip lanes that duplicate a decent road.
    if (A.piece === B.piece && linked(A.id, B.id) < p.path.length * 1.35) continue;
    edges.push({ a: A.id, b: B.id, kind: 'sea', cells: p.path });
  }
  if (isle.piece !== mainPiece && !edges.some(e => e.kind === 'sea')) throw new Error('islet cut off');

  // Smooth edge paths into polylines with cumulative length.
  for (const e of edges) {
    let pts = e.cells.map(k => [k % V, (k / V) | 0]);
    pts = chaikin(pts.filter((_, i) => i === 0 || i === pts.length - 1 || i % (e.kind === 'sea' ? 4 : 2) === 0), e.kind === 'sea' ? 3 : 2);
    e.path = pts;
    e.cum = [0];
    for (let i = 1; i < pts.length; i++) e.cum.push(e.cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    e.len = e.cum[e.cum.length - 1];
    delete e.cells;
  }
  const roadD = distanceField(k => isRoad[k] === 1);

  // --- Building lots: rings of houses around each market square ---
  const used = new Uint8Array(M);
  const mark = (x, z, r) => disc(Math.round(x), Math.round(z), Math.ceil(r), (n, d) => { if (d <= r) used[n] = 1; });
  const roadPts = edges.filter(e => e.kind === 'road').flatMap(e => e.path);
  for (const t of towns) {
    const lots = [];
    const near = roadPts.filter(p => Math.abs(p[0] - t.x) < 16 && Math.abs(p[1] - t.z) < 16);
    for (let ring = 0; ring < 6; ring++) {
      const r = 3.7 + ring * 1.95, count = Math.floor((Math.PI * 2 * r) / (ring === 0 ? 2.3 : 1.85)), off = rng.next() * 6.28;
      for (let q = 0; q < count; q++) {
        const a = off + (q / count) * Math.PI * 2, rr = r + rng.range(-0.18, 0.18);
        const x = t.x + Math.cos(a) * rr, z = t.z + Math.sin(a) * rr, i = Math.round(x), j = Math.round(z);
        if (!inside(i, j) || x < 3 || z < 3 || x > N - 3 || z > N - 3) continue;
        const y = heightAt(h, x, z);
        if (y < 0.42 || wet[at(i, j)] || slopeAt(h, i, j) > 0.42) continue;
        if (near.some(p => Math.hypot(p[0] - x, p[1] - z) < 0.95)) continue;
        if (t.dock && Math.hypot(t.dock.sx - x, t.dock.sz - z) < 2.2) continue;
        lots.push({ x, z, a: a + Math.PI + (ring % 2 && ring > 1 ? Math.PI : 0), ring, d: rr + rng.range(0, 1.3) });
      }
    }
    lots.sort((p, q) => p.d - q.d);
    t.lots = lots.slice(0, 78);
    t.lots.forEach(l => mark(l.x, l.z, 1));
    mark(t.x, t.z, 3);
  }

  // --- Work sites for the trades that need land ---
  const mean = (arr, i, j, r) => { let s = 0, c = 0; disc(i, j, r, n => { s += arr[n]; c++; }); return s / c; };
  const LIMIT = { farm: 7, fishery: 4, lumber: 4, pasture: 4, mine: 4, quarry: 2 }, SIZE = { farm: 3.1, fishery: 2.2, lumber: 2.2, pasture: 3.1, mine: 2.5, quarry: 2.5 };
  const grade = {
    farm: (i, j, k) => (h[k] < 0.4 || slopeAt(h, i, j, 2) > 0.34 || coast[k] < 3 ? 0 : mean(fert, i, j, 2) * 1.12),
    fishery: (i, j, k) => (coast[k] >= 1 && coast[k] <= 2 && h[k] > 0.12 && slopeAt(h, i, j) < 0.9 ? 0.8 + 0.4 * noise(i * 0.09, j * 0.09 + 60) : 0),
    lumber: (i, j, k) => (slopeAt(h, i, j) > 0.7 || forest[k] < 0.2 ? 0 : 0.25 + 1.15 * mean(forest, i, j, 5)),
    pasture: (i, j, k) => (h[k] < 0.7 || h[k] > 4.6 || slopeAt(h, i, j, 2) > 0.6 || forest[k] > 0.45 ? 0 : 0.5 + 0.6 * smooth(0.8, 3.6, h[k]) * (1 - mean(forest, i, j, 3)) + 0.15 * mean(fert, i, j, 2)),
    mine: (i, j, k) => { const s = slopeAt(h, i, j, 2); return h[k] < 1.6 || h[k] > 7.5 || s < 0.28 || s > 1.7 ? 0 : 0.35 + 1.0 * mean(rock, i, j, 4) + 0.2 * noise(i * 0.1 + 5, j * 0.1); },
    quarry: (i, j, k) => { const s = slopeAt(h, i, j, 2); return h[k] < 1 || s < 0.16 || s > 1.4 ? 0 : 0.55 + 0.6 * mean(rock, i, j, 4) + 0.1 * noise(i * 0.1, j * 0.1 + 9); },
  };
  const land6 = ['farm', 'fishery', 'lumber', 'pasture', 'mine', 'quarry'];
  for (const t of towns) { t.sites = Array.from({ length: NS }, () => []); }
  for (let round = 0; round < 7; round++) for (const id of land6) for (const t of towns) {
    if (round >= LIMIT[id]) continue;
    let best = null, bs = 0.3;
    disc(t.x, t.z, 27, (n, d) => {
      if (d < 8.5 || used[n] || piece[n] !== t.piece || wet[n]) return;
      const i = n % V, j = (n / V) | 0;
      if (i < 4 || j < 4 || i > N - 4 || j > N - 4) return;
      if (roadD[n] < (id === 'farm' || id === 'pasture' ? 3 : 2)) return;
      for (const o of towns) if (o !== t && Math.hypot(o.x - i, o.z - j) < d * 1.05) return;
      const q = grade[id](i, j, n);
      if (q < 0.42) return;
      const v = q - d * 0.017;
      if (v > bs) {
        let clash = false;
        disc(i, j, Math.floor(SIZE[id]), m => { if (used[m] || wet[m]) clash = true; });
        if (!clash) { bs = v; best = { x: i, z: j, q: clamp(q, 0.45, 1.35), d }; }
      }
    });
    if (!best) continue;
    best.a = Math.atan2(t.z - best.z, t.x - best.x);
    if (id === 'fishery') { // face the water
      let wx = 0, wz = 0; disc(best.x, best.z, 4, n => { if (h[n] < 0) { wx += (n % V) - best.x; wz += ((n / V) | 0) - best.z; } }); best.a = Math.atan2(wz, wx);
    }
    t.sites[S[id]].push(best);
    mark(best.x, best.z, SIZE[id]);
    if (id === 'farm' || id === 'pasture') {
      const y = h[at(best.x, best.z)];
      disc(best.x, best.z, 4, (n, d) => { if (!wet[n] && h[n] > 0.2) h[n] = lerp(h[n], lerp(h[n], y, id === 'farm' ? 0.8 : 0.35), 1 - smooth(2.4, 4.2, d)); });
    }
  }

  // --- Forest: how thick the trees stand on each cell ---
  const trees = new Float32Array(M);
  for (let k = 0; k < M; k++) {
    if (forest[k] < 0.05 || h[k] < 0.35 || used[k] || roadD[k] < 1 || wet[k]) continue;
    const i = k % V, j = (k / V) | 0;
    let near = 99;
    for (const t of towns) near = Math.min(near, Math.hypot(t.x - i, t.z - j));
    trees[k] = clamp(forest[k] * smooth(11, 15, near), 0, 1);
    if (trees[k] < 0.08) trees[k] = 0;
  }

  for (const t of towns) {
    t.y = heightAt(h, t.x, t.z);
    const grounds = new Set();
    for (const q of t.sites[S.fishery]) disc(q.x, q.z, 13, n => { if (h[n] < -0.3) grounds.add(n); });
    t.fishK = grounds.size * 13;
    delete t.coast;
  }
  return { seed, h, coast, sea, wet, rivers, fert, forest, rock, trees, towns, edges, dir: land.dir, main: land.main, isle: land.isle };
}
