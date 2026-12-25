// The treasury: poor relief, public works, granaries, the mint and the reserve. The rates themselves live in w.policy.

import { GOODS, G, NG, YEAR, PUBLIC } from './data.js';
import { clamp } from './util.js';
import { bid, ask, bidCurve } from './market.js';
import { JOB, isAdult, quit, pay, foodDays } from './people.js';

export function newGovernment(towns, cash) {
  return {
    cash, inIncome: 0, inSales: 0, inToll: 0, minted: 0, outRelief: 0, outWorks: 0, outSubsidy: 0, outShare: 0,
    yards: towns.map(t => ({ k: 'G', town: t.id, cash: 0, inv: new Float64Array(NG) })), project: null,
  };
}

const move = (w, from, to, x) => { from.cash -= x; to.cash += x; };

// What the works crews should build next: the busiest rough road, or a public building for the town that has gone longest without.
function nextProject(w) {
  let best = null, bv = -1;
  w.edges.forEach((e, i) => { if (e.kind === 'road' && e.level < 2) { const v = (e.traffic + 4) / (1 + 3 * e.level) / Math.sqrt(e.len); if (v > bv) { bv = v; best = { kind: 'road', edge: i, done: 0, need: e.len * (e.level ? 26 : 15) }; } } });
  const roads = w.edges.reduce((n, e) => n + (e.kind === 'road' ? e.level : 0), 0), built = w.towns.reduce((n, t) => n + t.built, 0);
  const towns = w.towns.filter(t => t.built < PUBLIC.length && t.pop > 12).sort((a, b) => a.built - b.built || b.pop - a.pop);
  // Two or so public buildings go up for every stretch of road.
  if (towns.length && (!best || built < roads * 2 + 1)) { const t = towns[0], p = PUBLIC[t.built]; return { kind: 'town', town: t.id, what: t.built, done: 0, need: p.work, stone: p.stone, timber: p.timber }; }
  return best;
}

export function govern(w) {
  const { gov, policy } = w;
  gov.inIncome = gov.inSales = gov.inToll = gov.outRelief = gov.outWorks = gov.outSubsidy = gov.outShare = 0;

  // The mint. policy.mint is new coin per year as a share of all the coin there is.
  const coin = (w.supply * policy.mint) / YEAR;
  if (coin > 0) { gov.cash += coin; w.money.minted += coin; }
  gov.minted = coin;

  // Poor relief: enough for a day's food, scaled by how generous the policy is.
  if (policy.relief > 0) {
    const poor = [];
    let ask = 0;
    for (const h of w.H.values()) {
      const cost = w.towns[h.town].foodCost;
      if (foodDays(h) < 2 && h.cash < h.need * cost * 5) { const x = h.need * cost * 1.15 * policy.relief; poor.push([h, x]); ask += x; }
    }
    const share = Math.min(1, (gov.cash * 0.12) / Math.max(1, ask));
    for (const [h, x] of poor) { pay(w, gov, h, x * share, false); gov.outRelief += x * share; }
  }

  // Coin above the reserve is shared out per head, a little each day, so the treasury never drains the markets dry.
  const spare = gov.cash - w.supply * policy.reserve;
  if (spare > 0) {
    const each = (spare * 0.05) / Math.max(1, w.P.size);
    for (const h of w.H.values()) { const x = each * h.mem.length; pay(w, gov, h, x, false); gov.outShare += x; }
  }

  // Public works: the treasury hires idle hands to build.
  const wage = Math.max(policy.minWage, w.wage * 0.8), budget = gov.cash * (0.004 + 0.05 * policy.works), jobs = Math.floor(budget / wage);
  const crew = [];
  for (const h of w.H.values()) for (const id of h.mem) { const p = w.P.get(id); if (p.job === JOB.works) crew.push([p, h]); }
  let n = 0;
  for (const [p, h] of crew) {
    if (n >= jobs) { quit(w, p); p.res = wage * 0.7; continue; }
    pay(w, gov, h, wage); gov.outWorks += wage; p.wage = wage; n++;
  }
  if (n < jobs) {
    const idle = [];
    for (const h of w.H.values()) if (!h.owns.length) for (const id of h.mem) { const p = w.P.get(id); if (((!p.job && p.idle > 1) || (p.job === JOB.trade && w.towns[h.town].odd < wage)) && isAdult(w, p)) idle.push(p); }
    w.rng.shuffle(idle);
    for (const p of idle.slice(0, Math.min(jobs - n, 6))) { p.job = JOB.works; p.at = 0; p.wage = wage; p.idle = 0; }
  }
  w.worksCrew = n;
  if (!gov.project) gov.project = nextProject(w);
  const q = gov.project;
  if (!q) return;
  if (q.kind === 'road') {
    const e = w.edges[q.edge], y = [gov.yards[e.a], gov.yards[e.b]];
    let stone = 0;
    for (const s of y) { const u = Math.min(s.inv[G.stone], n * 0.16); s.inv[G.stone] -= u; w.day_.used[G.stone] += u; stone += u; }
    q.done += n * 0.45 + stone * 3.4;
    if (q.done >= q.need) {
      e.level++; w.dirty.roads = true; w.replot = true; gov.project = null;
      w.say('road', 2, `The ${w.towns[e.a].name} to ${w.towns[e.b].name} road is ${e.level > 1 ? 'paved with stone' : 'levelled and drained'}`, e.a);
    }
  } else {
    // Buildings need their stone and timber on site. Work can only run a little ahead of the deliveries.
    const t = w.towns[q.town], y = gov.yards[q.town], P = PUBLIC[q.what];
    for (const [g, k] of [[G.stone, 'stone'], [G.timber, 'timber']]) { const u = Math.min(y.inv[g], q[k], 6); y.inv[g] -= u; q[k] -= u; w.day_.used[g] += u; }
    const left = (q.stone + q.timber) / (P.stone + P.timber);
    q.done = Math.min(q.done + n * 0.8, q.need * (1.12 - left));
    if (left < 0.01 && q.done >= q.need) {
      t.built = q.what + 1; w.dirty.lots = true; gov.project = null;
      w.say('built', 3, `${t.name} finishes its ${P.name}. ${P.text}`, t.id);
    }
  }
}

// The treasury's yards buy grain when it is cheap and release it when it is dear, and buy materials for whatever is being built.
export function yards(w) {
  const { gov, policy } = w, seats = new Map(), q = gov.project;
  if (q && q.kind === 'road') { const e = w.edges[q.edge]; seats.set(e.a, [[G.stone, 18]]); seats.set(e.b, [[G.stone, 18]]); }
  else if (q) seats.set(q.town, [[G.stone, q.stone], [G.timber, q.timber]]);
  for (const y of gov.yards) {
    const t = w.towns[y.town], m = t.mk[G.grain], full = t.pop * 4, have = y.inv[G.grain];
    const purse = Math.min(15 * w.wage, gov.cash * 0.03);
    if (y.cash < purse) move(w, gov, y, purse - y.cash);
    if (policy.granary && have < full && m.e5 < m.e120 * 0.97) bid(m, y, Math.min(t.pop * 0.12, full - have), Math.min(m.e120 * 0.95, m.e5 * 1.03));
    const need = t.hungry > 0.12 || m.e5 > m.e120 * 1.35 || t.mk[G.bread].e5 > t.mk[G.bread].e120 * 1.5;
    if (have > 0.5 && (need || !policy.granary)) ask(m, y, Math.min(have, Math.max(6, have * 0.12)), m.e5 * 0.92);
    for (const [g, n] of seats.get(t.id) || []) if (y.inv[g] < n) bidCurve(w, t.mk[g], y, Math.min(6, n - y.inv[g]), y.cash * 0.4, 2, t.wage * 1.3);
    const r = have * GOODS[G.grain].spoil; y.inv[G.grain] -= r; w.day_.used[G.grain] += r;
  }
}
export function settleYards(w) { for (const y of w.gov.yards) if (y.cash > 16 * w.wage) move(w, y, w.gov, y.cash - 16 * w.wage); }

// Player actions.
export function mintNow(w, share) { const x = w.supply * share; w.gov.cash += x; w.money.minted += x; w.say('mint', 3, `The treasury strikes ${Math.round(x).toLocaleString('en-US')} new farthings`, 0); return x; }
export function giveOut(w, share) {
  const pot = w.gov.cash * clamp(share, 0, 1), n = w.P.size;
  if (pot < 1 || !n) return 0;
  for (const h of w.H.values()) { const x = (pot * h.mem.length) / n; w.gov.cash -= x; h.cash += x; }
  w.say('gift', 2, `Every islander is handed ${(pot / n).toFixed(1)} f from the treasury`, 0);
  return pot;
}
