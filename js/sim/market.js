// One market per good per town. Each day everyone posts sealed bids and asks, and the market clears at a single
// price where the two curves cross. Nothing else in the game sets a price.
//
// Any trader is an object with { k, cash, inv }: households 'H', firms 'F', merchants 'M', granaries 'G'.

import { GOODS, G, SECTORS } from './data.js';
import { clamp } from './util.js';

export const DAYS_KEPT = 240;

export function newMarket(price) {
  return {
    p: price, e5: price, e30: price, e120: price,   // last price, then slower and slower averages
    q: 0, vol: 0, dem: 0, sup: 0, unmet: 0, dry: 0, // today's trade, averages of trade, demand and supply, days without a sale
    see: price, wt: 1,                              // for the island average only: a calmer price, and how much this town counts
    bids: [], asks: [], book: null,
    ph: new Float32Array(DAYS_KEPT).fill(price), vh: new Float32Array(DAYS_KEPT),
  };
}

export function bid(m, a, q, p) { if (q > 1e-3 && p > 1e-3) m.bids.push({ p, q, a }); }
export function ask(m, a, q, p) { if (q > 1e-3) m.asks.push({ p: Math.max(0.01, p), q, a }); }

// "I have this much money for up to this many units." Posted as a staircase, so a high price buys less.
export function bidCurve(w, m, a, want, money, steps, top = Infinity) {
  if (want <= 1e-3 || money <= 1e-3) return;
  const q = want / steps, tax = 1 + w.policy.salesTax;
  for (let k = 1; k <= steps; k++) bid(m, a, q, Math.min(top, money / (k * q)) / tax);
}

export function clearMarket(w, town, g) {
  const m = town.mk[g], bids = m.bids, asks = m.asks, day = w.day % DAYS_KEPT;
  bids.sort((x, y) => y.p - x.p); asks.sort((x, y) => x.p - y.p);
  let i = 0, j = 0, Q = 0, want = 0, have = 0, lastBid = 0, lastAsk = 0;
  let qi = bids.length ? bids[0].q : 0, qj = asks.length ? asks[0].q : 0;
  while (i < bids.length && j < asks.length && bids[i].p >= asks[j].p) {
    const q = Math.min(qi, qj);
    lastBid = bids[i].p; lastAsk = asks[j].p;
    Q += q; qi -= q; qj -= q;
    if (qi <= 1e-9 && ++i < bids.length) qi = bids[i].q;
    if (qj <= 1e-9 && ++j < asks.length) qj = asks[j].q;
  }
  for (const b of bids) if (b.p >= m.e5 * 0.92) want += b.q;
  for (const a of asks) have += a.q;
  let P = m.p, traded = 0, short = 0;
  const cap = g === G.bread && w.policy.breadCap > 0 ? w.policy.breadCap : 0;
  if (Q > 1e-6) {
    // One price for everyone. It must suit the last buyer and seller who traded, and be no use to the next pair waiting.
    const nextBid = i < bids.length ? Math.min(bids[i].p, lastBid) : 0, nextAsk = j < asks.length ? asks[j].p : Infinity;
    const lo = Math.max(lastAsk, nextBid), hi = Math.min(lastBid, nextAsk);
    P = (lo + Math.max(lo, hi)) / 2;
  }
  let order = bids;
  if (cap && (Q > 1e-6 ? P : m.p) > cap) {
    // Price ceiling: only sellers willing to take it sell, and buyers queue in no fair order.
    P = cap;
    let s = 0, d = 0;
    for (const a of asks) if (a.p <= cap) s += a.q;
    for (const b of bids) if (b.p >= cap) d += b.q;
    Q = Math.min(s, d);
    order = w.rng.shuffle(bids.filter(b => b.p >= cap));
  }
  if (Q > 1e-6) {
    const tax = w.policy.salesTax, sub = w.policy.subsidy >= 0 && SECTORS[w.policy.subsidy].makes === g ? w.policy.subsidyRate : 0;
    let left = Q;
    for (const b of order) {
      if (left <= 1e-9) break;
      const a = b.a, q = Math.min(b.q, left, a.cash / (P * (1 + tax)));
      if (q <= 1e-9) continue;
      a.cash -= q * P * (1 + tax); a.inv[g] += q; w.gov.cash += q * P * tax; w.gov.inSales += q * P * tax;
      if (a.k === 'H') a.spent += q * P * (1 + tax);
      if (a.basis) a.basis[g] += q * P * (1 + tax);
      left -= q; traded += q;
    }
    left = traded;
    for (const a of asks) {
      if (left <= 1e-9) break;
      if (cap && a.p > P + 1e-9) break;
      const s = a.a, q = Math.min(a.q, left);
      s.cash += q * P; s.inv[g] -= q; left -= q;
      if (s.k === 'F') {
        s.soldToday += q; s.rev += q * P;
        if (sub) { const pay = Math.min(w.gov.cash, q * P * sub); w.gov.cash -= pay; s.cash += pay; s.rev += pay; w.gov.outSubsidy += pay; }
      }
    }
    for (const b of bids) if (b.p >= P) short += b.q;
    short = Math.max(0, short - traded);
    m.dry = 0;
  } else {
    // No sale: the quote still drifts toward whoever is waiting, so merchants can see where goods are wanted.
    m.dry++;
    if (bids.length) {
      let s = 0, c = 0;
      for (const b of bids) { if (c > 3) break; s += b.p * b.q; c += b.q; }
      const keen = clamp(s / c, GOODS[g].base * 0.1, m.e120 * 4);
      // Nobody selling: the quote is whatever buyers would pay. Both sides waiting: it settles into the gap between them.
      if (!asks.length) P = m.p + (keen - m.p) * 0.08;
      else P = m.p + (clamp(m.p, Math.min(keen, asks[0].p), Math.max(keen, asks[0].p)) - m.p) * 0.12;
    } else if (asks.length && asks[0].p < m.p) P = m.p + (asks[0].p - m.p) * 0.1;
  }
  m.p = P; m.q = traded; m.unmet = short;
  // A handful of units at a freak price says little about what things cost, so on a thin day the island average hardly listens.
  // Buyers and sellers do: slow their prices down as well and a falling market gets stuck.
  m.see += (P - m.see) * 0.28 * (traded > 0 ? clamp(traded / (m.vol * 0.5 + 1e-9), 0.15, 1) : 1);
  m.e5 += (P - m.e5) * 0.28; m.e30 += (P - m.e30) * 0.05; m.e120 += (P - m.e120) * 0.0125;
  m.vol += (traded - m.vol) * 0.15; m.dem += (want - m.dem) * 0.15; m.sup += (have - m.sup) * 0.15;
  m.ph[day] = P; m.vh[day] = traded;
  m.book = { bids, asks, p: P, q: traded };
  m.bids = []; m.asks = [];
  w.day_.trade[g] += traded; w.day_.value += traded * P;
}
