// Merchants look for a good that is cheap here and dear there, buy it, carry it, and sell it.
// Their carts and ships are the only way goods move between towns.

import { GOODS, NG } from './data.js';
import { clamp } from './util.js';
import { bid, ask } from './market.js';
import { JOB, isAdult, quit, pay, note } from './people.js';

const CART = 9, SHIP = 13; // map units a day
export const LOAD = 90, BIG_LOAD = 150;

export function newMerchant(w, h, p, cash) {
  quit(w, p);
  const m = {
    k: 'M', id: w.nextId++, owner: h.id, person: p.id, name: `${p.n} ${h.name}`, cash, inv: new Float64Array(NG), basis: new Float64Array(NG),
    cap: LOAD, at: h.town, st: 'idle', days: 0, plan: null, aim: null, route: null, leg: 0, d: 0, gain: 0, last: cash, trips: 0, col: w.rng.int(6),
  };
  p.job = JOB.merchant; p.at = m.id;
  w.M.set(m.id, m);
  return m;
}

export const edgeSpeed = (w, e) => (e.kind === 'sea' ? SHIP * w.seaMul : CART * (1 + 0.28 * e.level) * w.roadMul);

// Fastest way between every pair of towns, by days on the road or at sea.
export function plotRoutes(w) {
  const n = w.towns.length;
  w.plotted = { sea: w.seaMul, road: w.roadMul };
  w.routes = w.towns.map((_, s) => {
    const days = Array(n).fill(Infinity), via = Array(n).fill(null), done = Array(n).fill(false);
    days[s] = 0;
    for (let r = 0; r < n; r++) {
      let u = -1;
      for (let i = 0; i < n; i++) if (!done[i] && (u < 0 || days[i] < days[u])) u = i;
      if (days[u] === Infinity) break;
      done[u] = true;
      w.edges.forEach((e, ei) => {
        if (e.a !== u && e.b !== u) return;
        const v = e.a === u ? e.b : e.a, d = days[u] + e.len / edgeSpeed(w, e) + 0.6;
        if (d < days[v]) { days[v] = d; via[v] = { from: u, edge: ei }; }
      });
    }
    return w.towns.map((_, t) => {
      if (t === s || days[t] === Infinity) return null;
      const legs = [];
      for (let c = t; c !== s; c = via[c].from) legs.unshift({ edge: via[c].edge, rev: w.edges[via[c].edge].b === via[c].from });
      return { days: days[t], legs };
    });
  });
}

// The best round of trade from one town: a destination, and a mixed load of whatever pays there.
export function bestPlan(w, m, from, wage) {
  let top = null;
  for (const to of w.towns) {
    const r = w.routes[from.id][to.id];
    if (!r) continue;
    const picks = [];
    for (let g = 0; g < NG; g++) {
      // What sellers here have on offer, less what other carts have already spoken for.
      const A = from.mk[g], avail = A.sup * 1.6 - w.claimed[from.id][g];
      if (avail < 0.6) continue;
      const B = to.mk[g], pa = A.e5 * 1.04, pb = Math.min(B.e5, B.p * 1.12) * 0.96 * (1 - w.policy.toll) * Math.pow(1 - GOODS[g].spoil, r.days);
      if (pb < pa * 1.07) continue;
      const q = Math.min(avail * 2.2, Math.max(B.dem, B.vol) * 4 + 3 - w.inbound[to.id][g]);
      if (q < 0.6) continue;
      const dip = 1 - 0.28 * Math.min(1, q / (Math.max(1, B.vol) * 6 + 5)), climb = 1 + 0.09 * Math.min(1, q / (avail * 2)), gain = pb * dip - pa * climb;
      if (gain > 0) picks.push({ g, q, gain, cost: pa, sell: pb * dip });
    }
    if (!picks.length) continue;
    // Whatever makes best use of a small purse and a small cart goes on first.
    picks.sort((x, y) => y.gain / (y.cost / m.cash + 1 / m.cap) - x.gain / (x.cost / m.cash + 1 / m.cap));
    let purse = m.cash * 0.85, room = m.cap, profit = 0, value = 0;
    const items = [];
    for (const k of picks) {
      const q = Math.min(k.q, purse / k.cost, room);
      if (q < 0.6) continue;
      items.push({ g: k.g, q, cost: k.cost, limit: Math.max(k.cost, k.cost + (k.sell - k.cost) * 0.75) });
      purse -= q * k.cost; room -= q; profit += q * k.gain; value += q * k.cost;
      if (items.length >= 4) break;
    }
    if (!items.length) continue;
    const rate = ((profit - r.days * wage) / (r.days + 4)) * w.rng.range(0.85, 1.15);
    if (!top || rate > top.rate) { items.sort((x, y) => y.q * y.cost - x.q * x.cost); top = { g: items[0].g, items, value, from: from.id, to: to.id, rate, days: r.days }; }
  }
  return top;
}

function depart(w, m, to) {
  const r = w.routes[m.at][to];
  if (!r) { m.st = 'idle'; return; }
  m.st = 'go'; m.route = r.legs; m.leg = 0; m.d = 0; m.days = 0; m.to = to; m.from = m.at;
}

const reserve = (w, p, k = 1) => { for (const i of p.items) { w.inbound[p.to][i.g] += i.q * k; w.claimed[p.from][i.g] += i.q * k; } };

export function merchants(w) {
  // Who is already bringing what, and who has already spoken for it. Word gets around at the inns.
  w.inbound = w.towns.map(() => new Float64Array(NG)); w.claimed = w.towns.map(() => new Float64Array(NG));
  for (const m of w.M.values()) {
    if (m.st === 'go' && m.aim) reserve(w, m.aim);
    else if (m.st === 'buy' && m.plan) for (const i of m.plan.items) { w.inbound[m.plan.to][i.g] += Math.max(i.q, m.inv[i.g]); w.claimed[m.at][i.g] += Math.max(0, i.q - m.inv[i.g]); }
    else { const at = m.st === 'go' ? m.to : m.at; for (let g = 0; g < NG; g++) if (m.inv[g] > 0) w.inbound[at][g] += m.inv[g]; }
  }

  for (const m of w.M.values()) {
    const h = w.H.get(m.owner), t = w.towns[m.at], wage = t.wage * 0.95;
    if (h) { const w1 = Math.min(wage * clamp(m.cash / (t.wage * 40), 0.15, 1), m.cash * 0.05); if (w1 > 0) pay(w, m, h, w1); }
    m.days++;
    // Spoilage comes off before anything is offered for sale, so nobody sells what has already rotted.
    for (let g = 0; g < NG; g++) if (GOODS[g].spoil && m.inv[g] > 0) { const r = m.inv[g] * GOODS[g].spoil; m.inv[g] -= r; w.day_.used[g] += r; }
    if (m.st === 'idle') {
      // Weigh the best load here against riding empty to a better one elsewhere, travel time included.
      const p = bestPlan(w, m, t, wage);
      let go = -1, aim = null, bv = p && p.rate > wage * 0.12 ? p.rate * 1.3 : wage * 0.25;
      for (const o of w.towns) if (o !== t && w.routes[t.id][o.id]) {
        const q = bestPlan(w, m, o, wage);
        if (q) { const d = w.routes[t.id][o.id].days, v = (q.rate * (q.days + 4) - d * wage) / (q.days + 4 + d); if (v > bv) { bv = v; go = o.id; aim = q; } }
      }
      m.plan = null;
      if (go >= 0) { m.aim = aim; reserve(w, aim); depart(w, m, go); }
      else if (p && p.rate > wage * 0.12) { m.plan = p; m.st = 'buy'; m.days = 0; reserve(w, p); }
    } else if (m.st === 'buy') {
      const p = m.plan;
      let got = 0;
      for (const i of p.items) got += Math.min(m.inv[i.g], i.q) * i.cost;
      if (got >= p.value * 0.85 || (m.days > 4 && got >= p.value * 0.3)) { m.trips++; depart(w, m, p.to); }
      else if (m.days > 6) { m.st = got > t.wage * 0.5 ? 'sell' : 'idle'; m.days = 0; m.plan = null; }
      else for (const i of p.items) {
        const A = t.mk[i.g], want = i.q - m.inv[i.g];
        if (want > 0.05) { bid(A, m, want * 0.6, Math.min(i.limit, A.e5 * 1.05)); bid(A, m, want * 0.4, Math.min(i.limit, A.e5 * 1.16)); }
      }
    } else if (m.st === 'go') travel(w, m);
    if (m.st === 'sell') {
      let load = 0;
      for (let g = 0; g < NG; g++) {
        const q = m.inv[g];
        if (q < 0.02) { if (q > 0) { m.inv[g] = 0; w.day_.used[g] += q; } m.basis[g] = 0; continue; }
        load += q;
        const M = t.mk[g], unit = m.basis[g] / q, lot = Math.max(Math.min(q, 2), q / Math.max(1.6, 5 - m.days * 0.5));
        const p = Math.max(M.e5 * (1.0 - 0.055 * m.days), Math.min(unit * (1.08 - 0.06 * m.days), M.e5 * 1.3), M.e120 * 0.12);
        ask(M, m, lot * 0.6, p * 0.97); ask(M, m, lot * 0.4, p * 1.05);
      }
      if (load < 0.02) { m.st = 'idle'; m.days = 0; m.plan = null; }
      else if (m.days > 12) reroute(w, m, t);
    }
  }
}

// Stuck with goods nobody here wants: look for a town that does.
function reroute(w, m, t) {
  let go = -1, bv = 0, bg = 0;
  for (const o of w.towns) {
    const r = w.routes[t.id][o.id];
    if (!r) continue;
    let gain = -r.days * t.wage, big = 0, bigG = 0;
    for (let g = 0; g < NG; g++) if (m.inv[g] > 0) { const x = m.inv[g] * (o.mk[g].e5 * 0.9 * (1 - w.policy.toll) - t.mk[g].p); if (x > 0) { gain += x; if (x > big) { big = x; bigG = g; } } }
    if (gain > bv) { bv = gain; go = o.id; bg = bigG; }
  }
  if (go >= 0 && bv > t.wage * 4) { m.plan = { g: bg, items: [], value: 0, from: t.id, to: go }; depart(w, m, go); } else m.days = 8;
}

function travel(w, m) {
  const leg = m.route[m.leg], e = w.edges[leg.edge];
  e.traffic += 1;
  m.d += edgeSpeed(w, e);
  let robbed = false;
  if (e.kind === 'road' && w.rob > 0 && w.rng.chance(w.rob)) {
    let v = 0;
    for (let g = 0; g < NG; g++) { const q = m.inv[g] * 0.7; if (q > 0) { v += q * GOODS[g].base; m.inv[g] -= q; m.basis[g] *= 0.3; w.day_.used[g] += q; } }
    const purse = m.cash * 0.3;
    if (v > 5) {
      // The stolen coin does not vanish: some poor family ends up with it.
      const near = [...w.H.values()].filter(h => h.town === e.a || h.town === e.b), l = near.length ? near.sort((a, b) => a.cash - b.cash)[w.rng.int(Math.min(8, near.length))] : null;
      if (l) { m.cash -= purse; l.cash += purse; note(w, l, `Found ${Math.round(purse)} f by the roadside and asked no questions`); }
      w.say('rob', 2, `Bandits stop ${m.name} between ${w.towns[e.a].name} and ${w.towns[e.b].name}`, e.a); robbed = true;
    }
  }
  if (m.d < e.len) return robbed;
  m.d -= e.len; m.at = leg.rev ? e.a : e.b; m.leg++;
  if (m.leg < m.route.length) return;
  // Arrived. The gate takes its toll.
  let worth = 0;
  const n = w.towns.length;
  for (let g = 0; g < NG; g++) { worth += m.inv[g] * w.towns[m.at].mk[g].e5; if (m.from !== undefined && m.from !== m.at) w.flow[(g * n + m.from) * n + m.at] += m.inv[g]; }
  const due = Math.min(m.cash * 0.9, worth * w.policy.toll);
  m.cash -= due; w.gov.cash += due; w.gov.inToll += due;
  w.day_.landed += worth;
  m.route = null; m.aim = null; m.leg = 0; m.d = 0; m.days = 0; m.st = worth > 0.5 ? 'sell' : 'idle';
}

// End of day bookkeeping, and the slow turnover of who is in the trade.
export function merchantLives(w) {
    for (const m of w.M.values()) {
    let hold = 0;
    for (let g = 0; g < NG; g++) if (m.inv[g] > 0) hold += Math.min(m.basis[g], m.inv[g] * GOODS[g].base * 6); else m.basis[g] = 0;
    // Cost basis shrinks with what was sold today.
    for (let g = 0; g < NG; g++) if (m.st === 'sell' && m.basis[g] > 0) { const q0 = m.prevQ?.[g] ?? m.inv[g]; if (q0 > m.inv[g] + 1e-6) m.basis[g] *= m.inv[g] / q0; }
    m.prevQ = m.inv.slice();
    const net = m.cash + hold; m.gain += (net - m.last - m.gain) * 0.02; m.last = net;
    const h = w.H.get(m.owner);
    const u = w.wage / 10;
    if (h && m.cash > 760 * u) { const d = (m.cash - 760 * u) * 0.06; pay(w, m, h, d); w.day_.profit += d; m.last -= d; }
    if (m.cash > 640 * u) m.cap = BIG_LOAD;
    const p = w.P.get(m.person);
    if (!p || !h || p.hh !== h.id || (m.st === 'idle' && m.days > 60) || (m.cash < 14 * u && hold < 10 * u) || (m.trips > 5 && m.gain < -0.4 * w.wage && m.st === 'idle')) retire(w, m, h, p);
  }
  // Someone buys a cart whenever a price gap is wide enough to make a living from.
  if (w.day % 3 === 0 && w.M.size < 26 + w.P.size / 40) {
    const t = w.rng.pick(w.towns), chance = bestPlan(w, { cap: LOAD, cash: w.wage * 40 }, t, t.wage * 0.95);
    if (!chance || chance.rate < w.wage * 0.75) return;
    const pool = [];
    for (const h of w.H.values()) if (h.cash > 18 * w.wage && !h.owns.length && ![...w.M.values()].some(m => m.owner === h.id)) for (const id of h.mem) { const p = w.P.get(id); if (isAdult(w, p) && p.job !== JOB.merchant) { pool.push([h, p]); break; } }
    if (pool.length) {
      const [h, p] = w.rng.pick(pool), stake = Math.min(42 * w.wage, h.cash * 0.6);
      h.cash -= stake; newMerchant(w, h, p, stake); note(w, h, `${p.n} bought a cart and took to the road`);
    }
  }
}

function retire(w, m, h, p) {
  if (m.st === 'go') { const e = w.edges[m.route[m.leg].edge]; m.at = e.a; }
  const home = h || [...w.H.values()][0];
  home.cash += m.cash; m.cash = 0;
  for (let g = 0; g < NG; g++) home.inv[g] += m.inv[g];
  if (p && p.job === JOB.merchant) quit(w, p);
  if (h) note(w, h, `${m.name} gave up the road`);
  w.M.delete(m.id);
}
