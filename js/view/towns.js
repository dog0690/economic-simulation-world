// Everything that stands still: homes, workshops, work sites, squares, harbours and bridges.
// sync() redraws it all from the world. It is cheap enough to call whenever a house or workshop changes.

import { SECTORS, PUBLIC, PUB, NG } from '../sim/data.js';
import { OPEN, BUILDING, CLOSING } from '../sim/firms.js';
import { active } from '../sim/events.js';
import { clamp } from '../sim/util.js';
import { V } from '../sim/worldgen.js';
import { Model, Pool, place, facing, hex } from './kit.js';
import { model, TOWN_COLOR, GOOD_COLOR } from './models.js';
import { hash } from './land.js';

const T = globalThis.THREE;
const post = () => { const m = new Model(); m.box(0.05, 0.27, 0.05, '#8a6340', { y: -0.03 }); return m.build(); };
const rail = () => { const m = new Model(); for (const y of [0.09, 0.18]) m.box(0.022, 0.028, 1, '#a97c50', { y, z: 0.5 }); return m.build(); };
const gap = (a, b) => { const d = Math.abs(a - b) % 6.2832; return d > 3.1416 ? 6.2832 - d : d; };

export class Towns {
  constructor(scene, w, ground) {
    this.scene = scene; this.ground = ground; this.pools = {}; this.roof = w.towns.map(t => hex(TOWN_COLOR[t.kind])); this.goods = GOOD_COLOR.map(hex); this.spots = []; this.stacks = []; this.mills = []; this.c = new T.Color();
    this.plan(w);
  }
  pool(name, opt) { return (this.pools[name] ||= new Pool(this.scene, name === 'post' ? post() : name === 'rail' ? rail() : model(name), { cap: 24, ...opt })); }

  // Fixed positions worked out once: squares, stalls, docks, lighthouse, bridges.
  plan(w) {
    const y = (x, z) => this.ground.y(x, z);
    this.squares = w.towns.map(t => {
      const roads = []; for (const e of w.edges) if (e.kind === 'road' && (e.a === t.id || e.b === t.id)) { const p = e.path.find ? (e.a === t.id ? e.path : e.path.slice().reverse()).find(q => Math.hypot(q[0] - t.x, q[1] - t.z) > 2.8) : null; if (p) roads.push(Math.atan2(p[1] - t.z, p[0] - t.x)); }
      if (t.dock) roads.push(Math.atan2(t.dock.sz - t.z, t.dock.sx - t.x));
      const taken = [], pick = (w8) => { let best = 0, bv = -1; for (let i = 0; i < 48; i++) { const a = (i / 48) * 6.2832; let v = 9; for (const r of roads) v = Math.min(v, gap(a, r)); for (const r of taken) v = Math.min(v, gap(a, r) * w8); if (v > bv) { bv = v; best = a; } } taken.push(best); return best; };
      const big = [pick(0.8), pick(0.8), pick(0.8)], stalls = [];
      for (let i = 0; i < 60 && stalls.length < NG; i++) { const a = (i / 60) * 6.2832 + 0.05; if (roads.every(r => gap(a, r) > 0.21) && stalls.every(s => gap(a, s) > 0.4)) stalls.push(a); } while (stalls.length < NG) stalls.push(stalls.length * 0.63);
      return { roads, big, stalls, lamps: roads.flatMap(r => [r + 0.24, r - 0.24]) };
    });
    // Bridges: wherever a road dips into a river
    this.bridges = []; this.level = [];
    w.edges.forEach((e, k) => {
      const ys = e.path.map(p => y(p[0], p[1])); this.level[k] = ys; if (e.kind !== 'road') return;
      const inWater = e.path.map(p => { let m = 9; for (const r of w.land.rivers) for (const q of r) m = Math.min(m, Math.hypot(q.x - p[0], q.z - p[1]) - q.w * 0.4); return m < 0.62; });
      for (let i = 0; i < inWater.length; i++) if (inWater[i]) {
        let j = i; while (j + 1 < inWater.length && inWater[j + 1]) j++; const a = Math.max(0, i - 1), b = Math.min(ys.length - 1, j + 1), top = Math.max(ys[a], ys[b], 0.3) + 0.06, A = e.path[a], B = e.path[b], len = Math.hypot(B[0] - A[0], B[1] - A[1]);
        if (len > 0.5 && len < 9) { const x = (A[0] + B[0]) / 2, z = (A[1] + B[1]) / 2; if (!this.bridges.some(q => Math.hypot(q.x - x, q.z - z) < 1.2)) this.bridges.push({ x, z, y: top, ry: Math.atan2(B[0] - A[0], B[1] - A[1]), r: len / 2 + 0.35 }); }
        for (let q = a; q <= b; q++) ys[q] = Math.max(ys[q], top); i = j;
      }
      for (let r = 0; r < 2; r++) for (let i = 1; i < ys.length - 1; i++) ys[i] = Math.max(y(e.path[i][0], e.path[i][1]), (ys[i - 1] + ys[i] * 2 + ys[i + 1]) / 4);
    });
    // Harbours
    this.docks = w.towns.map(t => { if (!t.dock) return null; const { x, z, sx, sz } = t.dock, a = Math.atan2(z - sz, x - sx), len = Math.max(1.5, Math.hypot(x - sx, z - sz)); return { a, len, sx, sz, x, z, ux: Math.cos(a), uz: Math.sin(a) }; });
    const port = w.towns.find(t => t.kind === 'port'), d = this.docks[port.id]; this.light = null;
    if (d) { let bv = -1; for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) { const x = d.sx + i, z = d.sz + j, r = Math.hypot(i, j), k = z * V + x; if (r < 3 || r > 9 || x < 4 || z < 4 || x > V - 5 || z > V - 5 || w.land.h[k] < 0.25 || w.land.coast[k] > 2 || w.land.wet[k]) continue; if (port.lots.some(l => Math.hypot(l.x - x, l.z - z) < 1.7) || w.towns.some(o => o.sites.some(s => s.some(q => Math.hypot(q.x - x, q.z - z) < 3)))) continue; let sea = 0; for (let b = -5; b <= 5; b++) for (let a = -5; a <= 5; a++) if (w.land.h[(z + b) * V + x + a] < 0) sea++; const v = sea + w.land.h[k] * 6; if (v > bv) { bv = v; this.light = { x, z, y: w.land.h[k] }; } } }
  }

  // Height for anything that walks or rolls, bridges included.
  walkY(x, z) { for (const b of this.bridges) { const dx = x - b.x, dz = z - b.z; if (dx * dx + dz * dz < b.r * b.r) return b.y; } return this.ground.y(x, z); }

  tint(town, seed, wild = 0.06) { const c = this.c.copy(this.roof[town]), k = 1 + (hash(seed, town, 3) - 0.5) * wild * 5, d = (hash(seed, town, 8) - 0.5) * wild; return [clamp(c.r * k + d, 0, 1), clamp(c.g * k + d, 0, 1), clamp(c.b * k + d, 0, 1)]; }

  sync(w) {
    const P = this.pools, y = (x, z) => this.ground.y(x, z), add = (name, m, c = [1, 1, 1]) => this.pool(name).add(m, c[0], c[1], c[2]);
    for (const k in P) if (!['sails', 'stall', 'crate'].includes(k)) P[k].begin();
    this.spots.length = 0; this.stacks.length = 0; this.mills.length = 0; this.flocks = []; this.nets = [];
    const spot = (type, id, x, h, z, r, town) => this.spots.push({ type, id, x, y: h, z, r, town });
    const lotY = l => { let m = -9, s = 0; for (const [a, b] of [[0.4, 0.4], [-0.4, 0.4], [0.4, -0.4], [-0.4, -0.4]]) { const v = y(l.x + a, l.z + b); m = Math.max(m, v); s += v / 4; } return (m + s) / 2 + 0.02; };
    for (const h of w.H.values()) {
      if (h.lot < 0) continue; const t = w.towns[h.town], l = t.lots[h.lot], Y = lotY(l), ry = facing(l.a) + (hash(t.id, h.lot, 2) - 0.5) * 0.16, s = 0.98 + hash(h.lot, t.id, 4) * 0.12;
      add('home' + clamp(h.home, 0, 5), place(l.x, Y, l.z, ry, s), this.tint(h.town, h.lot)); spot('home', h.id, l.x, Y + 0.45 + h.home * 0.14, l.z, 0.62, h.town);
      const cx = Math.sin(ry), cz = Math.cos(ry); if (h.pileT > 1) add('pileTimber', place(l.x + cz * 0.86, Y, l.z - cx * 0.86, ry + 1.4, 1)); if (h.pileS > 1) add('pileStone', place(l.x + cz * 0.8 + cx * 0.4, Y, l.z - cx * 0.8 + cz * 0.4, ry, 1.1));
      if (h.home) this.stacks.push({ x: l.x - cz * 0.28 - cx * 0.12, y: Y + [0, 1.0, 1.0, 1.5, 1.5, 2.0][h.home], z: l.z + cx * 0.28 - cz * 0.12, k: hash(h.id, 1), home: true });
    }
    const farms = {};
    for (const f of w.F.values()) {
      const s = SECTORS[f.sec], t = w.towns[f.town], tone = f.state === CLOSING ? [0.42, 0.42, 0.42] : this.tint(f.town, f.id);
      if (s.site === 'town') {
        const l = t.lots[f.site], Y = lotY(l), ry = facing(l.a); add(f.state === BUILDING ? 'scaffold' : s.id, place(l.x, Y, l.z, ry, 1.04), tone); spot('firm', f.id, l.x, Y + 0.5, l.z, 0.66, f.town);
        if (f.state === OPEN && f.crew.length && s.id !== 'weaver') { const c = Math.cos(ry), q = Math.sin(ry), o = { bakery: [0.62, 1.45, -0.18], smithy: [0.18, 1.3, -0.2], brewery: [0.7, 0.9, -0.14] }[s.id]; this.stacks.push({ x: l.x + o[0] * c + o[2] * q, y: Y + o[1], z: l.z - o[0] * q + o[2] * c, k: hash(f.id, 1), big: true, dark: s.id === 'smithy' }); }
        continue;
      }
      const q = t.sites[f.sec][f.site], ry = facing(q.a), c = Math.cos(q.a), n = Math.sin(q.a), R = 1.7, Y = y(q.x, q.z);
      // Lay the site along the slope of the ground.
      const fwd = (y(q.x + c * R, q.z + n * R) - y(q.x - c * R, q.z - n * R)) / (2 * R), side = (y(q.x + n * R, q.z - c * R) - y(q.x - n * R, q.z + c * R)) / (2 * R), flat = s.site === 'field' || s.id === 'pasture', rx = flat ? -Math.atan(fwd) : -Math.atan(fwd) * 0.25, rz = flat ? Math.atan(side) : 0;
      if (f.state === BUILDING) { add('scaffold', place(q.x, Y, q.z, ry, 1.15), tone); spot('firm', f.id, q.x, Y + 0.5, q.z, 1.0, f.town); continue; }
      add(s.id, place(q.x, flat ? Y : Math.min(Y, y(q.x + c, q.z + n)) + 0.02, q.z, ry, 1, 1, rx, rz), tone); spot('firm', f.id, q.x + (s.id === 'farm' ? c * 1.6 : 0), Y + 0.4, q.z + (s.id === 'farm' ? n * 1.6 : 0), s.id === 'farm' ? 1.9 : 1.5, f.town);
      if (s.id === 'farm') {
        const k = (farms[f.town] = (farms[f.town] || 0) + 1); if (k <= (t.kind === 'farm' ? 3 : 1)) { const mx = q.x + c * 2.5 + n * 1.95, mz = q.z + n * 2.5 - c * 1.95, my = y(mx, mz); if (my > 0.3) { add('mill', place(mx, my, mz, ry, 1.12), tone); this.mills.push({ x: mx + Math.sin(ry) * 0.5, y: my + 1.22, z: mz + Math.cos(ry) * 0.5, ry, busy: f.crew.length > 0, k: hash(f.id, 6) }); } }
      } else if (s.id === 'pasture') {
        const m = 18, r = 2.5; for (let i = 0; i < m; i++) { const a = (i / m) * 6.2832 + 0.17 + q.a, b = ((i + 1) / m) * 6.2832 + 0.17 + q.a, x0 = q.x + Math.cos(a) * r, z0 = q.z + Math.sin(a) * r, x1 = q.x + Math.cos(b) * r, z1 = q.z + Math.sin(b) * r, h0 = y(x0, z0), h1 = y(x1, z1), L = Math.hypot(x1 - x0, h1 - h0, z1 - z0); add('post', place(x0, h0, z0, a)); if (i === 0 || i === m - 1) continue; this.v ||= [new T.Vector3(), new T.Quaternion(), new T.Vector3(), new T.Euler(), new T.Matrix4()]; const [p, u, sc, eu, mt] = this.v; p.set(x0, h0, z0); u.setFromEuler(eu.set(-Math.asin(clamp((h1 - h0) / L, -1, 1)), Math.atan2(x1 - x0, z1 - z0), 0, 'YXZ')); sc.set(1, 1, L); add('rail', mt.compose(p, u, sc)); }
        this.flocks.push({ x: q.x, z: q.z, n: f.state === OPEN ? 4 + f.crew.length * 2 : 2, k: f.id });
      } else if (s.id === 'fishery') {
        for (let i = 0; i < 2; i++) add('pier', place(q.x + c * (0.95 + i), Math.max(0.2, y(q.x, q.z) * 0.6), q.z + n * (0.95 + i), ry, 1)); this.nets.push({ x: q.x, z: q.z, a: q.a, n: f.state === OPEN ? Math.min(3, Math.ceil(f.crew.length / 2)) : 0, k: f.id });
      }
    }
    // Squares and public buildings
    for (const t of w.towns) {
      const q = this.squares[t.id], Y = t.y, tone = this.roof[t.id].toArray(), at = (a, r) => [t.x + Math.cos(a) * r, t.z + Math.sin(a) * r], put = (what, a, r, s = 1) => { const [x, z] = at(a, r); add(what, place(x, y(x, z), z, facing(a + Math.PI), s), tone); return [x, z]; };
      for (let i = 0; i < t.built; i++) this.public(w, t, i, put, spot);
      if (t.built <= PUB.tower) add('cross', place(t.x, Y, t.z, 0.4, 0.95), tone);
      const g = w.gov.project; if (g && g.kind === 'town' && g.town === t.id) { const [a, r] = this.slot(t, g.what); const [x, z] = at(a, r); add('scaffold', place(x, y(x, z), z, facing(a + Math.PI), g.what === PUB.well ? 0.5 : 0.95, g.what === PUB.tower ? 1.8 : g.what === PUB.well ? 0.5 : 0.95), tone); spot('project', t.id, x, Y + 0.5, z, 0.7, t.id); }
      for (const a of q.lamps) put('lamp', a, 3.0, 1);
      if (t.dock) {
        const d = this.docks[t.id], n = Math.ceil(d.len), dy = 0.3; for (let i = 0; i < n; i++) add('pier', place(d.sx + d.ux * (i * d.len) / n, dy, d.sz + d.uz * (i * d.len) / n, facing(d.a), 1.25, 1.1)); add('harbour', place(d.sx - d.ux * 0.6, Math.max(0.3, y(d.sx - d.ux * 0.6, d.sz - d.uz * 0.6)), d.sz - d.uz * 0.6, facing(d.a), 1), tone); add('lamp', place(d.x - d.ux * 0.2 + d.uz * 0.32, dy, d.z - d.uz * 0.2 - d.ux * 0.32, 0, 1)); spot('town', t.id, d.sx, 0.5, d.sz, 1.4, t.id);
      }
      spot('town', t.id, t.x, Y + 0.4, t.z, 2.2, t.id);
    }
    if (this.light) add('lighthouse', place(this.light.x, this.light.y - 0.05, this.light.z, -0.6, 1.35), this.roof[0].toArray());
    for (const b of this.bridges) add('bridge', place(b.x, b.y, b.z, b.ry, 1, 1).scale(new T.Vector3(1, 1, b.r)));
    // Guests: the fair, and the bandits' camp
    const fair = active(w, 'fair'); this.tents = [];
    if (fair) { const t = w.towns[fair.town], free = t.lots.map((l, i) => [l, i]).filter(([, i]) => !t.lotUse[i]).slice(0, 4); free.forEach(([l], i) => { add('tent', place(l.x, lotY(l), l.z, i, i ? 0.85 : 1.15), [[0.8, 0.1, 0.08], [0.1, 0.45, 0.5], [0.85, 0.5, 0.05], [0.4, 0.12, 0.35]][i]); this.tents.push(l); }); }
    if (active(w, 'bandits')) { const e = w.edges.filter(q => q.kind === 'road').sort((a, b) => b.traffic - a.traffic)[0]; if (e) { const i = Math.floor(e.path.length / 2), p = e.path[i], q = e.path[i + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; for (const s of [1, -1]) { const x = p[0] - ((q[1] - p[1]) / L) * 1.9 * s, z = p[1] + ((q[0] - p[0]) / L) * 1.9 * s; if (y(x, z) > 0.4) { add('camp', place(x, y(x, z), z, 0.4, 1.1)); break; } } } }
    for (const k in P) if (!['sails', 'stall', 'crate'].includes(k)) P[k].end();
    this.market(w); this.lamps(w);
  }

  // Where light falls at night: lamps and squares, doorsteps, ovens and forges.
  lamps(w) {
    const L = [];
    for (const t of w.towns) { L.push([t.x, t.z, 5, 0.3]); for (const a of this.squares[t.id].lamps) L.push([t.x + Math.cos(a) * 3, t.z + Math.sin(a) * 3, 2.6, 0.75]); const d = this.docks[t.id]; if (d) L.push([d.x, d.z, 3, 0.7], [d.sx, d.sz, 3, 0.45]); }
    for (const h of w.H.values()) if (h.lot >= 0) { const l = w.towns[h.town].lots[h.lot], s = hash(h.id, 41); if (s > 0.25) L.push([l.x + Math.cos(l.a) * 0.62, l.z + Math.sin(l.a) * 0.62, 1.25 + h.home * 0.12, 0.34 + s * 0.3]); }
    for (const f of w.F.values()) { const s = SECTORS[f.sec], q = s.site === 'town' ? w.towns[f.town].lots[f.site] : w.towns[f.town].sites[f.sec][f.site], k = s.site === 'town' ? 0.7 : s.id === 'farm' ? 2.7 : 0.4; if (f.state === OPEN) L.push([q.x + Math.cos(q.a) * k, q.z + Math.sin(q.a) * k, s.id === 'smithy' || s.id === 'bakery' ? 2.3 : 1.6, s.id === 'smithy' ? 0.9 : 0.5]); }
    if (this.light) L.push([this.light.x, this.light.z, 4, 0.8]); this.ground.light(L);
  }

  slot(t, what) { const q = this.squares[t.id]; return what === PUB.well ? [q.big[0] + 0.62, 0.86] : what === PUB.tower ? [0, 0] : [q.big[what - PUB.hall] ?? 0, 2.5]; }
  public(w, t, i, put, spot) {
    const id = PUBLIC[i].id, [a, r] = this.slot(t, i); const [x, z] = put(id, a, r, { well: 0.8, hall: 0.98, school: 0.95, baths: 0.92, tower: 1.05 }[id] || 1); spot('public', i, x, t.y + (id === 'tower' ? 1.6 : 0.5), z, id === 'well' ? 0.3 : 0.6, t.id);
  }

  // One stall for each good on sale. Crates show how much is on offer, so an empty table is a real shortage.
  market(w) {
    const st = this.pool('stall').begin(), cr = this.pool('crate').begin();
    for (const t of w.towns) this.squares[t.id].stalls.forEach((a, g) => {
      const m = t.mk[g], live = m.sup > 0.4 || m.vol > 0.4; if (!live && t.pop < 20) return; const x = t.x + Math.cos(a) * 1.52, z = t.z + Math.sin(a) * 1.52, y = this.ground.y(x, z), c = this.goods[g], ry = facing(a + Math.PI);
      if (!live && m.dem < 0.5) return; st.add(place(x, y, z, ry, 1), c.r, c.g, c.b);
      const n = clamp(Math.round(Math.sqrt(m.sup) * 0.9), 0, 6), q = Math.cos(ry), s = Math.sin(ry); for (let i = 0; i < n; i++) { const u = (i % 3) * 0.13 - 0.13, front = i < 3; cr.add(place(x + u * q + (front ? 0.04 : 0.27) * s, y + (front ? 0.13 : 0), z - u * s + (front ? 0.04 : 0.27) * q, ry, 1), c.r, c.g, c.b); }
    });
    st.end(); cr.end();
  }

  frame(dt, time, wind) {
    const p = this.pool('sails').begin(); for (const m of this.mills) p.add(place(m.x, m.y, m.z, m.ry, 1, 1, 0, time * (m.busy ? 0.7 + wind : 0.12) + m.k * 6)); p.end();
  }
  dispose() { for (const k in this.pools) this.pools[k].dispose(); }
}
