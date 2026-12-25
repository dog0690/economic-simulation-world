// Everything that moves: people, carts, ships, fishing boats, sheep, gulls, smoke and fire.
// Carts and ships are the real merchants, drawn where the simulation says they are. People follow a daily routine
// worked out from where they live and work. Their place is a function of the clock, so nothing drifts out of step.

import { SECTORS, NG } from '../sim/data.js';
import { JOB, age, ADULT, OLD } from '../sim/people.js';
import { active } from '../sim/events.js';
import { clamp, lerp, smooth } from '../sim/util.js';
import { V } from '../sim/worldgen.js';
import { Pool, place, hex, dress } from './kit.js';
import { model, GOOD_COLOR } from './models.js';
import { along } from './paths.js';
import { hash, doorOf, gate } from './land.js';

const PACE = 9.6; // map units walked per hour on the clock you see
const HOODS = ['#cf4a33', '#3f8fb8', '#e2a72e', '#6f9b3c', '#8a5a92', '#efe5cf'].map(hex);
const WORK = SECTORS.map(s => hex(s.color)), IDLE = hex('#8d8272'), KID = hex('#efc34f'), ELDER = hex('#a9a59c'), CREW = hex('#e0702e'), MAID = hex('#f2ece0'), CRAFT = hex('#a2549b');

export class Movers {
  constructor(scene, w, ground, towns, paths) {
    Object.assign(this, { w, ground, towns, paths });
    const pool = (n, o) => new Pool(scene, model(n), o), smoke = dress(new globalThis.THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false }));
    this.folk = pool('person', { cap: 700 }); this.carts = pool('cart', { cap: 40 }); this.loads = pool('load', { cap: 40 }); this.ships = pool('ship', { cap: 16 }); this.boats = pool('boat', { cap: 32 });
    this.sheep = pool('sheep', { cap: 128, tint: false }); this.gulls = pool('gull', { cap: 24, tint: false, shadow: false, receive: false }); this.puffs = pool('puff', { cap: 256, shadow: false, receive: false, mat: smoke }); this.flames = pool('flame', { cap: 24, shadow: false, tint: false });
    this.walk = new Map(); this.trade = new Map(); this.fires = []; this.p = [0, 0, 0]; this.goods = GOOD_COLOR.map(hex); this.water = new Map();
    this.edges = w.edges.map((e, k) => { const n = e.path.length, xz = new Float32Array(n * 2); e.path.forEach((p, i) => { xz[i * 2] = p[0]; xz[i * 2 + 1] = p[1]; }); return { xz, cum: Float32Array.from(e.cum), len: e.len, n, ys: towns.level[k], sea: e.kind === 'sea' }; });
    // Where carts wait in each town, clear of the big buildings
    this.stands = w.towns.map(t => { const q = towns.squares[t.id], out = []; for (let i = 0; i < 90 && out.length < 9; i++) { const a = i * 0.21; if (q.big.every(b => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) > 0.42) && out.every(o => Math.abs(Math.atan2(Math.sin(a - o), Math.cos(a - o))) > 0.34)) out.push(a); } return out; });
    this.tick(w); for (const o of this.trade.values()) o.jump = true;
  }

  // --- Merchants ---
  // Called after every simulated day. Works out the stretch of road each merchant covered, to be played back until the next.
  tick(w) {
    const parked = w.towns.map(() => [0, 0]);
    for (const m of w.M.values()) {
      let o = this.trade.get(m.id); if (!o) this.trade.set(m.id, (o = { id: m.id, was: null, sea: false, segs: [], total: 0, dx: 0, dz: 0, jump: true }));
      const now = m.st === 'go' && m.route ? { route: m.route, leg: m.leg, d: m.d } : null, was = o.was, segs = (o.segs = []);
      if (was) {
        const L = was.route[was.leg], len = this.edges[L.edge].len;
        if (now && now.route === was.route && now.leg === was.leg) segs.push({ edge: L.edge, rev: L.rev, a: was.d, b: now.d }); else { segs.push({ edge: L.edge, rev: L.rev, a: Math.min(was.d, len), b: len }); if (now) { const q = now.route[now.leg]; segs.push({ edge: q.edge, rev: q.rev, a: 0, b: Math.min(now.d, this.edges[q.edge].len) }); } }
      } else if (now) { const q = now.route[now.leg]; segs.push({ edge: q.edge, rev: q.rev, a: now.d, b: now.d }); }
      o.total = segs.reduce((s, q) => s + q.b - q.a, 0); o.was = now; if (segs.length) o.sea = this.edges[segs[segs.length - 1].edge].sea;
      const change = o.parked !== !segs.length; o.parked = !segs.length; if (change && !o.jump) o.slip = true;
      if (o.parked) { const t = w.towns[m.at], dock = this.towns.docks[m.at]; if (!dock) o.sea = false; o.slot = this.stand(t, dock, o.sea, parked[m.at][o.sea ? 1 : 0]++); }
      let v = 0, q = 0, best = -1; for (let g = 0; g < NG; g++) if (m.inv[g] > 0.5) { q += m.inv[g]; const x = m.basis[g] + m.inv[g] * 0.01; if (x > v) { v = x; best = g; } } o.good = best; o.fill = clamp(q / 60, 0, 1); o.col = m.col;
    }
    if (this.trade.size > w.M.size) for (const id of this.trade.keys()) if (!w.M.has(id)) this.trade.delete(id);
  }
  stand(t, d, sea, n) {
    if (sea) { for (let k = n; k < n + 8; k++) { const s = k % 2 ? 1 : -1, r = Math.floor(k / 2) * 2.2 - 0.5, x = d.x + d.ux * r - d.uz * s * 0.92, z = d.z + d.uz * r + d.ux * s * 0.92; if (this.ground.y(x, z) < -0.25) return [x, z, Math.atan2(-d.ux, -d.uz)]; } return [d.x, d.z, Math.atan2(-d.ux, -d.uz)]; }
    const a = this.stands[t.id], r = 2.38 + Math.floor(n / a.length) * 0.5, q = a[n % a.length]; return [t.x + Math.cos(q) * r, t.z + Math.sin(q) * r, Math.PI / 2 - q + 1.4];
  }

  merchants(dt, alpha, time, big) {
    const C = this.carts.begin(), L = this.loads.begin(), S = this.ships.begin(), p = this.p;
    for (const o of this.trade.values()) {
      let x, z, ry, y, sea = o.sea;
      if (o.segs.length) {
        let s = alpha * o.total, i = 0; while (i < o.segs.length - 1 && s > o.segs[i].b - o.segs[i].a) { s -= o.segs[i].b - o.segs[i].a; i++; }
        const q = o.segs[i], E = this.edges[q.edge], d = q.a + s, at = q.rev ? E.len - d : d; along(E, at, p); sea = E.sea; ry = p[2] + (q.rev ? Math.PI : 0);
        const lane = sea ? 0.5 : 0.15; x = p[0] - Math.cos(ry) * lane; z = p[1] + Math.sin(ry) * lane;
        if (sea) y = 0; else { let lo = 0, hi = E.n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (E.cum[m] <= at) lo = m; else hi = m; } y = lerp(E.ys[lo], E.ys[hi], clamp((at - E.cum[lo]) / (E.cum[hi] - E.cum[lo] || 1), 0, 1)); const w8 = clamp(Math.min(at, E.len - at) / 3, 0, 1); y = Math.max(y, lerp(this.towns.walkY(x, z), y, w8)); }
      } else { [x, z, ry] = o.slot; y = sea ? 0 : this.towns.walkY(x, z); }
      // Pulling in or out of a berth eases across instead of jumping.
      if (o.slip) { o.dx = o.x - x; o.dz = o.z - z; o.slip = false; if (Math.hypot(o.dx, o.dz) > 9) o.dx = o.dz = 0; } const k = Math.exp(-dt * 3.2); o.dx *= k; o.dz *= k; x += o.dx; z += o.dz;
      if (o.jump || o.ry === undefined) { o.ry = ry; o.jump = false; } else { const d = Math.atan2(Math.sin(ry - o.ry), Math.cos(ry - o.ry)); o.ry += d * (1 - Math.exp(-dt * 12)); }
      o.x = x; o.y = y; o.z = z; o.atSea = sea; const c = HOODS[o.col % 6], s = big;
      if (sea) { const r = time * 1.3 + o.id; S.add(place(x, y + 0.06 + Math.sin(r) * 0.03, z, o.ry, s * 1.1, s * 1.1, Math.sin(r * 0.8) * 0.03, Math.sin(r) * 0.05), c.r, c.g, c.b); if (o.good >= 0) { const g = this.goods[o.good]; L.add(place(x, y + 0.1 + Math.sin(r) * 0.03, z, o.ry, s * (0.8 + 0.35 * o.fill)), g.r, g.g, g.b); } } else { const bob = o.total ? Math.abs(Math.sin(time * 9 + o.id)) * 0.012 : 0; C.add(place(x, y + bob, z, o.ry, s), c.r, c.g, c.b); if (o.good >= 0) { const g = this.goods[o.good]; L.add(place(x, y + bob, z, o.ry, s, s * (0.75 + 0.6 * o.fill)), g.r, g.g, g.b); } }
    }
    C.end(); L.end(); S.end();
  }

  // --- People ---
  routine(w, p, h, day) {
    const t = w.towns[h.town], lot = h.lot >= 0 ? t.lots[h.lot] : null, r = k => hash(p.id, k, day), a = age(w, p), q = { seg: [], lot: h.lot, town: h.town, job: p.job, at: p.at, day, x: 0, y: 0, z: 0, out: false, col: IDLE, s: 1, id: p.id };
    if (!lot || a < 4) return q;
    const home = doorOf(lot), hk = 'L' + h.lot, seg = q.seg, P = this.paths, fair = active(w, 'fair')?.town === h.town;
    const walk = (t0, path, rev) => { const t1 = t0 + path.len / PACE; seg.push({ t0, t1, path, rev }); return t1; }, stay = (t0, t1, x, z, rad, sq) => { if (t1 > t0) seg.push({ t0, t1, x, z, rad, sq, n: seg.length + p.id }); return Math.max(t0, t1); };
    const toSq = () => P.toSquare(h.town, home[0], home[1], hk);
    q.s = a < ADULT ? 0.55 + a * 0.024 : 0.96 + hash(p.id, 77) * 0.14;
    let f = p.job === JOB.firm ? w.F.get(p.at) : !p.job && h.owns.length && a >= ADULT && h.mem[0] === p.id ? w.F.get(h.owns[0]) : null; if (f && f.town !== h.town) f = null;
    if (f) {
      const s = SECTORS[f.sec], town = s.site === 'town', site = town ? t.lots[f.site] : t.sites[f.sec][f.site], B = town ? doorOf(site) : gate(site, f.sec), kb = town ? 'L' + f.site : `S${f.sec}.${f.site}`; q.col = WORK[f.sec];
      let T = walk(5.4 + r(1) * 1.6, P.between(h.town, home, hk, B, kb), false); const end = 15.4 + r(2) * 1.8; if (!town) T = stay(T, Math.max(T + 1, end), site.x, site.z, s.id === 'farm' ? 1.7 : 1.3, false); else T = Math.max(T, end);
      if (r(3) < 0.55 || fair) { T = walk(T, P.toSquare(h.town, B[0], B[1], kb), false); T = stay(T, fair ? 22 + r(4) : T + 0.8 + r(4) * 2.2, t.x, t.z, 2.7, true); walk(T, toSq(), true); } else walk(T, P.between(h.town, home, hk, B, kb), true);
    } else if (p.job === JOB.works) {
      q.col = CREW; const g = w.gov.project; let spot = null;
      if (g && g.kind === 'road') { const e = w.edges[g.edge], near = e.a === t.id ? 1 : e.b === t.id ? -1 : 0; if (near) { const E = this.edges[g.edge], d = Math.min(22, 5 + clamp(g.done / g.need, 0, 1) * E.len * 0.5) + r(6) * 1.5; along(E, near > 0 ? d : E.len - d, this.p); spot = [this.p[0], this.p[1], 0.7]; } } else if (g && g.town === t.id) { const [a0, rr] = this.towns.slot(t, g.what); spot = [t.x + Math.cos(a0) * rr, t.z + Math.sin(a0) * rr, 0.6]; }
      if (spot) { let T = walk(6 + r(1), P.between(h.town, home, hk, spot, 'W' + Math.round(spot[0] * 2) + '.' + Math.round(spot[1] * 2)), false); T = stay(T, 16 + r(2), spot[0], spot[1], spot[2], false); walk(T, P.between(h.town, home, hk, spot, 'W' + Math.round(spot[0] * 2) + '.' + Math.round(spot[1] * 2)), true); }
    } else if (p.job === JOB.service) {
      q.col = MAID; const b = w.H.get(p.at), l = b && b.town === h.town && b.lot >= 0 ? t.lots[b.lot] : null; if (l) { const path = P.between(h.town, home, hk, doorOf(l), 'L' + b.lot); walk(6 + r(1), path, false); const T = walk(11 + r(2), P.toSquare(h.town, ...doorOf(l), 'L' + b.lot), false); stay(T, T + 1.2, t.x, t.z, 2.7, true); walk(T + 1.2, P.toSquare(h.town, ...doorOf(l), 'L' + b.lot), true); walk(18 + r(3), path, true); }
    } else if (p.job === JOB.trade) {
      q.col = CRAFT; const T = walk(7 + r(1) * 2, toSq(), false); stay(T, fair ? 22 : 16.5 + r(2) * 2, t.x, t.z, 2.7, true); walk(fair ? 22 : 16.5 + r(2) * 2, toSq(), true);
    } else {
      q.col = a < ADULT ? KID : a >= OLD ? ELDER : IDLE; const go = a < ADULT ? 0.75 : a >= OLD ? 0.6 : 0.85;
      if (r(1) < go || fair) { let T = walk((a < ADULT ? 8 : 7.5) + r(2) * 3, toSq(), false); T = stay(T, fair ? 21 + r(4) * 1.5 : T + 2 + r(3) * 4.5, t.x, t.z, 2.7, true); walk(T, toSq(), true); }
    }
    return q;
  }

  // Where someone is at this hour, or false when they are indoors.
  where(q, H, t) {
    const p = this.p;
    for (const s of q.seg) {
      if (H < s.t0 || H >= s.t1) continue;
      if (s.path) { const d = (H - s.t0) * PACE; along(s.path, s.rev ? s.path.len - d : d, p); if (s.rev) p[2] += Math.PI; const side = (hash(q.id, 9) - 0.3) * 0.22; p[0] -= Math.cos(p[2]) * side; p[1] += Math.sin(p[2]) * side; this.moving = true; return true; }
      // Standing about: mostly still, now and then a few steps to another spot.
      const f = (H - s.t0) * 1.1 + hash(s.n, 4) * 5, i = Math.floor(f), g = smooth(0, 0.3, f - i), at = (n, o) => { const a = hash(s.n, n, 5) * 6.2832, r = s.sq ? (hash(s.n, n, 6) < 0.4 ? 0.72 + hash(s.n, n, 7) * 0.4 : 1.95 + hash(s.n, n, 7) * 0.32) : Math.sqrt(hash(s.n, n, 6)) * s.rad; o[0] = s.x + Math.cos(a) * r; o[1] = s.z + Math.sin(a) * r; }, A = (this.a ||= [0, 0]), B = (this.b ||= [0, 0]);
      at(i, A); at(i + 1, B); p[0] = lerp(A[0], B[0], g); p[1] = lerp(A[1], B[1], g); p[2] = g > 0.98 ? hash(s.n, i, 8) * 6.28 : Math.atan2(B[0] - A[0], B[1] - A[1]); this.moving = g < 0.98; return true;
    }
    return false;
  }

  people(H, day, time, big, hide) {
    const F = this.folk.begin(), w = this.w, p = this.p; let budget = 40, out = 0;
    for (const o of w.P.values()) {
      if (o.job === JOB.merchant) continue;
      let q = this.walk.get(o.id); const on = q && this.where(q, H, time);
      if (!on) { const h = w.H.get(o.hh); if (h && budget > 0 && (!q || q.day !== day || q.lot !== h.lot || q.job !== o.job || q.at !== o.at)) { budget--; this.walk.set(o.id, (q = this.routine(w, o, h, day))); } if (q) q.out = false; continue; }
      if (hide > 0 && hash(o.id, 12) < hide) { q.out = false; continue; }
      const y = this.towns.walkY(p[0], p[1]), b = this.moving ? Math.abs(Math.sin(time * 9 + o.id)) * 0.022 : 0, s = q.s * big, v = 0.85 + hash(o.id, 31) * 0.3; F.add(place(p[0], y + b, p[1], p[2], s, s, 0, this.moving ? Math.sin(time * 9 + o.id) * 0.06 : 0), Math.min(1, q.col.r * v), Math.min(1, q.col.g * v), Math.min(1, q.col.b * v));
      q.x = p[0]; q.y = y; q.z = p[1]; q.out = true; out++;
    }
    F.end(); this.outside = out;
    if (this.walk.size > w.P.size + 200) for (const id of this.walk.keys()) if (!w.P.has(id)) this.walk.delete(id);
  }

  // --- Animals, boats and air ---
  nature(H, time, sky, big) {
    const s = this.sheep.begin(), day = H > 5.5 && H < 20;
    for (const f of this.towns.flocks) for (let i = 0; i < f.n; i++) { const u = time * 0.045 + hash(f.k, i) * 9, n = Math.floor(u), g = smooth(0, 0.35, u - n), at = q => { const a = hash(f.k, i, q) * 6.28, r = Math.sqrt(hash(f.k, i, q + 500)) * 2.0; return [f.x + Math.cos(a) * r, f.z + Math.sin(a) * r]; }, A = at(n), B = at(n + 1), x = lerp(A[0], B[0], day ? g : 1), z = lerp(A[1], B[1], day ? g : 1); s.add(place(x, this.ground.y(x, z), z, g > 0.98 ? hash(f.k, i, n) * 6 : Math.atan2(B[0] - A[0], B[1] - A[1]), big * (0.92 + hash(f.k, i, 2) * 0.3))); }
    s.end();
    const b = this.boats.begin(), land = this.w.land;
    for (const f of this.towns.nets) {
      let spots = this.water.get(f.k); if (!spots) { spots = []; for (let i = 0; i < 90 && spots.length < 9; i++) { const a = f.a + (hash(f.k, i) - 0.5) * 1.5, r = 4.5 + hash(f.k, i, 2) * 7, x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r, k = Math.round(z) * V + Math.round(x); if (x > 2 && z > 2 && x < V - 3 && z < V - 3 && land.h[k] < -0.7) spots.push([x, z]); } this.water.set(f.k, spots); }
      const mx = f.x + Math.cos(f.a) * 2.9, mz = f.z + Math.sin(f.a) * 2.9;
      for (let i = 0; i < f.n; i++) { const side = (i - 1) * 0.62, hx = mx - Math.sin(f.a) * side, hz = mz + Math.cos(f.a) * side; let x = hx, z = hz, ry = Math.PI / 2 - f.a; if (spots.length) { const t0 = 4.8 + hash(f.k, i, 3) * 1.5, t1 = 16.5 + hash(f.k, i, 4) * 2, go = smooth(t0, t0 + 1.6, H) * (1 - smooth(t1, t1 + 1.6, H)) * (1 - sky.wx.storm), u = H * 0.55 + i * 3.3, n = Math.floor(u), A = spots[(n * 3 + i) % spots.length], B = spots[(n * 3 + 3 + i) % spots.length], g = smooth(0.1, 0.8, u - n), tx = lerp(A[0], B[0], g), tz = lerp(A[1], B[1], g); x = lerp(hx, tx, go); z = lerp(hz, tz, go); if (go > 0.02) ry = Math.atan2(B[0] - A[0], B[1] - A[1]) + (H > t1 ? 3 : 0); } const c = HOODS[(f.k + i) % 6], r = time * 1.6 + i + f.k; b.add(place(x, 0.02 + Math.sin(r) * 0.025, z, ry, big * 1.25, big * 1.25, 0, Math.sin(r) * 0.07), c.r, c.g, c.b); }
    }
    b.end();
    const u = this.gulls.begin(); if (day && sky.wx.rain < 0.5) { const at = [...this.towns.docks.filter(Boolean), ...this.towns.nets]; at.slice(0, 9).forEach((d, i) => { for (let k = 0; k < 2; k++) { const a = time * (0.35 + 0.1 * k) + i * 2 + k * 3, r = 2.2 + Math.sin(time * 0.2 + i + k) * 1.1; u.add(place(d.x + Math.cos(a) * r + 1, 2.0 + Math.sin(time * 0.5 + i * 3 + k) * 0.5, d.z + Math.sin(a) * r, -a, big * 0.8, big * 0.8, 0, 0.35)); } }); } u.end();
    // Smoke: hearths in the cold and the evening, ovens and forges by day
    const P = this.puffs.begin(), cold = this.w.cold, wind = 0.35 + sky.wx.storm, eve = H > 16.5 || H < 8 ? 0.42 : 0.14;
    for (const c of this.towns.stacks) { if (c.home ? c.k > eve + cold * 0.5 : H < 4 || H > 18.5) continue; const n = c.big ? 4 : 3; for (let i = 0; i < n; i++) { const a = (time * 0.17 + c.k * 7 + i / n) % 1, z = (c.big ? 0.42 : 0.28) * smooth(0, 0.3, a) * (1 - smooth(0.55, 1, a)), g = c.dark ? 0.34 : 0.82; if (z > 0.01) P.add(place(c.x + a * a * wind * 1.5, c.y + a * 1.5, c.z + a * wind * 0.4, a * 3 + i, z), g, g, g); } }
    const fl = this.flames.begin(); this.fires = this.fires.filter(f => f.until > time); for (const f of this.fires) { const k = smooth(0, 1.5, f.until - time) * smooth(0, 1, time - f.from); for (let i = 0; i < 4; i++) fl.add(place(f.x + (hash(i, f.i) - 0.5) * 0.7, f.y + 0.2 + (i % 2) * 0.3, f.z + (hash(i, f.i, 2) - 0.5) * 0.6, time * 3 + i, k * 1.1, k * (1.1 + Math.sin(time * 11 + i * 2) * 0.35))); for (let i = 0; i < 5; i++) { const a = (time * 0.3 + i / 5 + f.i * 0.3) % 1; P.add(place(f.x + a * wind * 2, f.y + 0.8 + a * 3, f.z + a * 0.6, a * 4, k * 0.95 * smooth(0, 0.3, a) * (1 - smooth(0.6, 1, a))), 0.16, 0.15, 0.15); } }
    P.end(); fl.end();
  }

  burn(spots, time) { spots.forEach((s, i) => this.fires.push({ x: s[0], z: s[1], y: this.ground.y(s[0], s[1]), i, from: time + i * 0.7, until: time + 13 + i * 2 })); }

  frame(dt, alpha, time, sky, dist) {
    const big = 1 + smooth(55, 210, dist) * 0.9, H = sky.hour; this.merchants(dt, alpha, time, big * 1.05); this.people(H, sky.dayNo, time, big, sky.wx.rain > 0.55 ? 0.5 : sky.wx.freeze * 0.35); this.nature(H, time, sky, 1 + smooth(55, 210, dist) * 0.5);
  }
  dispose() { for (const k of ['folk', 'carts', 'loads', 'ships', 'boats', 'sheep', 'gulls', 'puffs', 'flames']) this[k].dispose(); }
}
