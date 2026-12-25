// Where people walk. Each town gets a map of the cheapest way to its square from anywhere nearby, keeping to roads and
// around houses and water. Any walk in town is then two of those routes joined where they meet.

import { Heap } from '../sim/util.js';
import { V, N, heightAt } from '../sim/worldgen.js';
import { SECTORS } from '../sim/data.js';

const STEP = 0.5, R = 30, W = Math.round((R * 2) / STEP) + 1;

export class Paths {
  constructor(land) { this.land = land; this.town = land.towns.map(t => this.field(t)); this.cache = new Map(); }

  field(t) {
    const { h, wet, edges, towns } = this.land, x0 = t.x - R, z0 = t.z - R, cost = new Float32Array(W * W).fill(1);
    const paint = (x, z, r, fn) => {
      const a = Math.floor((x - r - x0) / STEP), b = Math.ceil((x + r - x0) / STEP), c = Math.floor((z - r - z0) / STEP), d = Math.ceil((z + r - z0) / STEP);
      for (let j = Math.max(0, c); j <= Math.min(W - 1, d); j++) for (let i = Math.max(0, a); i <= Math.min(W - 1, b); i++) if (Math.hypot(x0 + i * STEP - x, z0 + j * STEP - z) <= r) cost[j * W + i] = fn(cost[j * W + i]);
    };
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const x = x0 + i * STEP, z = z0 + j * STEP, k = j * W + i;
      if (x < 1 || z < 1 || x > N - 1 || z > N - 1) { cost[k] = Infinity; continue; }
      const y = heightAt(h, x, z), s = Math.hypot(heightAt(h, x + 0.5, z) - y, heightAt(h, x, z + 0.5) - y) * 2, n = Math.round(z) * V + Math.round(x);
      cost[k] = y < 0.12 || wet[n] === 2 ? Infinity : 1 + s * 2.2 + s * s * 5 + (this.land.trees[n] > 0 ? 0.5 : 0);
    }
    for (const o of towns) for (const l of o.lots) if (Math.abs(l.x - t.x) < R && Math.abs(l.z - t.z) < R) paint(l.x, l.z, 0.64, () => Infinity);
    for (const o of towns) o.sites.forEach((list, s) => { for (const q of list) if (SECTORS[s].site === 'field' || SECTORS[s].site === 'hill') paint(q.x, q.z, 2.0, c => c + 4); });
    for (const e of edges) if (e.kind === 'road') for (const p of e.path) if (Math.abs(p[0] - t.x) < R && Math.abs(p[1] - t.z) < R) paint(p[0], p[1], 0.42, () => 0.45);
    paint(t.x, t.z, 2.7, c => Math.min(c, 0.8));
    const dist = new Float32Array(W * W).fill(Infinity), next = new Int32Array(W * W).fill(-1), done = new Uint8Array(W * W), heap = new Heap(), mid = Math.round(R / STEP) * W + Math.round(R / STEP);
    dist[mid] = 0; heap.push(0, mid);
    while (heap.size) {
      const k = heap.pop(); if (done[k]) continue; done[k] = 1;
      const i = k % W, j = (k / W) | 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        if ((!a && !b) || i + a < 0 || j + b < 0 || i + a >= W || j + b >= W) continue;
        const n = (j + b) * W + i + a; if (done[n] || cost[n] === Infinity) continue;
        const d = dist[k] + cost[n] * (a && b ? 1.4142 : 1);
        if (d < dist[n]) { dist[n] = d; next[n] = k; heap.push(d, n); }
      }
    }
    return { x0, z0, next, dist, mid };
  }

  // Grid cells from a point down to the square.
  chain(town, x, z) {
    const f = this.town[town], i = Math.round((x - f.x0) / STEP), j = Math.round((z - f.z0) / STEP);
    let k = -1, best = Infinity;
    for (let r = 0; r < 5 && k < 0; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const c = i + a, d = j + b; if (c < 0 || d < 0 || c >= W || d >= W) continue; const n = d * W + c, v = f.dist[n] + (Math.abs(a) + Math.abs(b)) * 0.7; if (v < best) { best = v; k = n; } }
    const out = []; let guard = 0;
    while (k >= 0 && guard++ < 600) { out.push(k); k = f.next[k]; }
    return out;
  }
  point(town, k) { const f = this.town[town]; return [f.x0 + (k % W) * STEP, f.z0 + ((k / W) | 0) * STEP]; }

  finish(from, pts, to) {
    let p = [from, ...pts, to];
    for (let r = 0; r < 3; r++) p = p.map((q, i) => (i && i < p.length - 1 ? [(p[i - 1][0] + q[0] * 2 + p[i + 1][0]) / 4, (p[i - 1][1] + q[1] * 2 + p[i + 1][1]) / 4] : q));
    const xz = new Float32Array(p.length * 2), cum = new Float32Array(p.length);
    p.forEach((q, i) => { xz[i * 2] = q[0]; xz[i * 2 + 1] = q[1]; if (i) cum[i] = cum[i - 1] + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]); });
    return { xz, cum, len: cum[p.length - 1], n: p.length };
  }

  // From a doorstep to the edge of the square.
  toSquare(town, x, z, key) {
    const id = town + ':' + key; let r = this.cache.get(id);
    if (!r) {
      const t = this.land.towns[town], pts = this.chain(town, x, z).map(k => this.point(town, k)).filter(p => Math.hypot(p[0] - t.x, p[1] - t.z) > 2.1), last = pts[pts.length - 1] || [x, z], a = Math.atan2(last[1] - t.z, last[0] - t.x);
      r = this.finish([x, z], pts, [t.x + Math.cos(a) * 1.9, t.z + Math.sin(a) * 1.9]); this.cache.set(id, r);
    }
    return r;
  }

  // Between two places in the same town, turning off where the two ways to the square part.
  between(town, a, ka, b, kb) {
    const id = `${town}:${ka}>${kb}`; let r = this.cache.get(id);
    if (!r) {
      const A = this.chain(town, a[0], a[1]), B = this.chain(town, b[0], b[1]), at = new Map(A.map((k, i) => [k, i])); let j = B.findIndex(k => at.has(k)); if (j < 0) j = B.length;
      const cells = [...A.slice(0, j < B.length ? at.get(B[j]) + 1 : A.length), ...B.slice(0, j).reverse()];
      r = this.finish(a, cells.map(k => this.point(town, k)), b);
      if (this.cache.size > 6000) this.cache.clear();
      this.cache.set(id, r);
    }
    return r;
  }
}

// Position and heading a given distance along a path. out is [x, z, heading].
export function along(p, d, out) {
  const { xz, cum, n } = p;
  if (d <= 0) d = 0; else if (d >= p.len) d = p.len;
  let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= d) lo = m; else hi = m; }
  const s = cum[hi] - cum[lo] || 1, f = (d - cum[lo]) / s, x0 = xz[lo * 2], z0 = xz[lo * 2 + 1], x1 = xz[hi * 2], z1 = xz[hi * 2 + 1];
  out[0] = x0 + (x1 - x0) * f; out[1] = z0 + (z1 - z0) * f; out[2] = Math.atan2(x1 - x0, z1 - z0);
  return out;
}
