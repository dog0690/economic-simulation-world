// Workshops: producing, pricing, hiring, paying owners, opening and going under. Also the job market.

import { GOODS, G, SECTORS, NG, NS, PUB, MAKER } from './data.js';
import { clamp } from './util.js';
import { ask, bid, bidCurve } from './market.js';
import { JOB, isAdult, age, ADULT, OLD, quit, pay, note } from './people.js';

export const OPEN = 1, BUILDING = 0, CLOSING = 2;

export function newFirm(w, sec, town, owner, cash, state = BUILDING) {
  const t = w.towns[town], s = SECTORS[sec];
  const site = freeSite(w, t, sec);
  if (site < 0) return null;
  const f = {
    k: 'F', id: w.nextId++, sec, town, site, owner: owner ? owner.id : 0, name: `${owner ? owner.name : t.name}${owner ? "'s" : ''} ${s.name}`,
    cash, inv: new Float64Array(NG), crew: [], want: state === OPEN ? 3 : 2, wage: t.wage, state, day: w.day,
    unit: GOODS[s.makes].base * 0.8, made: 0, soldToday: 0, sales: 0, rev: 0, revE: 0, costE: 0, profit: 0, y: s.rate * 0.9, util: 1, margin: 0, stock: 0, owed: 0, broke: 0, idle: 0, lean: 0, loss: 0, top: 0,
  };
  w.F.set(f.id, f);
  if (owner) owner.owns.push(f.id);
  if (s.site === 'town') t.lotUse[site] = -f.id; else t.siteUse[sec][site] = f.id;
  w.dirty.lots = true;
  return f;
}

export function freeSite(w, t, sec) {
  if (SECTORS[sec].site === 'town') {
    for (let i = 0; i < Math.min(34, t.lots.length); i++) if (!t.lotUse[i]) return i;
    return t.lotUse.findIndex(x => !x);
  }
  return t.siteUse[sec].findIndex(x => !x);
}

export const siteOf = (w, f) => (SECTORS[f.sec].site === 'town' ? w.towns[f.town].lots[f.site] : w.towns[f.town].sites[f.sec][f.site]);

function resource(w, f, t, take) {
  const s = SECTORS[f.sec];
  if (s.id === 'lumber') {
    // Loggers clear the nearest trees first. The forest grows back, slowly.
    const patch = t.sites[f.sec][f.site].patch;
    let stock = 0, full = 0;
    for (const k of patch) { stock += w.trees[k]; full += w.trees0[k]; }
    if (take) { let need = take / 62; for (const k of patch) { if (need <= 0) break; const c = Math.min(need, w.trees[k] * 0.12); w.trees[k] -= c; need -= c; } w.dirty.trees = true; }
    return full > 0 ? 0.25 + 0.75 * Math.pow(stock / full, 0.6) : 0.3;
  }
  if (s.id === 'fishery') { if (take) t.fish = Math.max(0, t.fish - take); return 0.15 + 0.85 * Math.pow(t.fish / t.fishK, 0.7); }
  if (s.id === 'mine') { const q = t.ore[f.site]; if (take) q.left = Math.max(0, q.left - take); return 0.3 + 0.7 * Math.pow(q.left / q.full, 0.5); }
  return 1;
}

export function work(w, f) {
  const t = w.towns[f.town], s = SECTORS[f.sec], out = s.makes;
  f.made = 0; f.soldToday = 0; f.rev = 0;
  if (f.state !== OPEN) return;
  // Payroll comes first. Short of coin, the owner chips in; after that the crew waits for its money, but not for long.
  const bill = f.wage * f.crew.length + f.owed;
  if (f.cash < bill * 1.02) {
    const o = w.H.get(f.owner), need = Math.min(bill * 2 - f.cash, o ? o.cash * 0.35 : 0);
    if (o && o.cash > f.wage * 4 && need > 0 && f.inv[out] * t.mk[out].e30 > bill) { o.cash -= need; f.cash += need; }
  }
  while (f.crew.length && f.owed > f.wage * f.crew.length * 6) {
    const p = w.P.get(f.crew[f.crew.length - 1]);
    p.res = f.wage * 0.85; quit(w, p); f.want = Math.max(1, f.crew.length); f.broke += 2; f.owed *= f.crew.length / (f.crew.length + 1);
  }
  const L = f.crew.length;
  if (!L) { f.idle++; f.owed = 0; f.util += (0.8 - f.util) * 0.05; return; }
  f.idle = 0; if (f.broke > 0) f.broke -= 0.5;
  let eff = 0;
  for (const id of f.crew) {
    const p = w.P.get(id), h = w.H.get(p.hh);
    eff += (0.82 + 0.42 * p.sk[f.sec]) * (h.sick ? 0.35 : 1) * (h.hunger > 50 ? 0.75 : 1);
    p.sk[f.sec] += (1 - p.sk[f.sec]) * (t.built > PUB.school ? 0.0048 : 0.0032);
  }
  const kit = 0.7 + 0.3 * Math.min(1, f.inv[G.tools] / L);
  const quality = s.site === 'town' ? t.talent[f.sec] : t.sites[f.sec][f.site].q;
  const y = s.rate * kit * quality * w.tech[f.sec] * w.mul[f.sec] * s.season[w.season] * resource(w, f, t, 0), could = y * eff;
  f.y = f.y * 0.85 + (0.15 * could) / L / s.season[w.season];
  // Nobody works flat out to fill a full barn, and nobody works at all without materials.
  const room = Math.max(f.sales, f.y * 0.8) * coverDays(w, f.sec) * 2 - f.inv[out];
  let made = clamp(could, 0, Math.max(could * 0.2, room));
  for (const [g, n] of s.uses) made = Math.min(made, f.inv[g] / n);
  for (const [g, n] of s.uses) { f.inv[g] -= made * n; w.day_.used[g] += made * n; }
  f.inv[out] += made; f.made = made; w.day_.made[out] += made;
  // util: the share of a full day's work that actually gets done. Plans and pay are based on it.
  const busy = could > 0 ? made / could : 0;
  f.util += (busy - f.util) * 0.07;
  f.lean = f.util < 0.3 ? f.lean + 1 : Math.max(0, f.lean - 2);
  // Part of the pay is by the piece, so a workshop with no materials does not burn through its coin.
  const rate = f.wage * pieceRate(busy), due = rate * L + f.owed, paid = Math.min(due, Math.max(0, f.cash * 0.98)), each = paid / L;
  f.owed = due - paid;
  for (const id of f.crew) { const p = w.P.get(id); pay(w, f, w.H.get(p.hh), each); p.wage += (rate - p.wage) * 0.3; }
  w.day_.va += made * (t.mk[out].e5 - s.uses.reduce((c, [g, n]) => c + n * t.mk[g].e5, 0));
  const wear = Math.min(f.inv[G.tools], s.wear * L * (made > 0 ? 1 : 0.2)); f.inv[G.tools] -= wear; w.day_.used[G.tools] += wear;
  if (made > 0) resource(w, f, t, made);
}

const pieceRate = busy => 0.4 + 0.6 * busy;

// Grain is kept back after the harvest for the lean months. Other goods hold steady stock.
export function coverDays(w, sec) { return sec === 0 ? [14, 14, 34, 26][w.season] : SECTORS[sec].cover; }

export function trade(w, f) {
  const t = w.towns[f.town], s = SECTORS[f.sec], out = s.makes, m = t.mk[out];
  if (f.state === BUILDING) {
    for (const [g, n] of s.build) if (f.inv[g] < n) bidCurve(w, t.mk[g], f, Math.min(5, n - f.inv[g]), f.cash * 0.22, 2, t.wage * 1.7);
    if (f.inv[G.tools] < 2) bidCurve(w, t.mk[G.tools], f, 2 - f.inv[G.tools], f.cash * 0.3, 2, t.wage * 6);
    return;
  }
  // Asking price: near the going rate, firmer when stock is thin, softer when it piles up.
  const have = f.inv[out];
  if (have > 0.05) {
    const hold = Math.max(1, f.sales) * coverDays(w, f.sec), fill = have / hold;
    // Anyone whose goods keep well remembers the year's prices: grain is held at harvest and let go in spring.
    const mind = s.cover >= 20 ? m.e5 * 0.4 + m.e30 * 0.2 + m.e120 * 0.4 : m.e5 * 0.6 + m.e30 * 0.4;
    let r = mind * clamp(1.24 - 0.34 * fill, 0.5, 1.24);
    if (f.state === CLOSING) r = m.e5 * 0.6;
    else if (f.cash > f.wage * f.crew.length * 4) r = Math.max(r, f.unit * (fill > 2 ? 0.45 : 0.72));
    const lot = f.state === CLOSING ? have : Math.min(have, Math.max(f.made * 1.6, f.sales * 2, have * clamp(0.1 + 0.15 * fill, 0.15, 0.5)) + 1);
    ask(m, f, lot * 0.4, r * 0.94); ask(m, f, lot * 0.35, r * 1.02); ask(m, f, lot * 0.25, r * 1.13);
  }
  if (f.state === CLOSING) return;
  // Inputs: worth paying for only up to what the finished good will fetch.
  let purse = f.cash - f.wage * f.crew.length * 1.5;
  const labour = f.wage / Math.max(0.2, f.y);
  for (const [g, n] of s.uses) {
    const store = Math.max(1, f.y * Math.max(1, f.crew.length)) * n * 7, gap = store - f.inv[g];
    if (gap <= 0 || purse <= 0) continue;
    const others = s.uses.reduce((c, [o, k]) => c + (o === g ? 0 : k * t.mk[o].e5), 0);
    const worth = Math.max(m.e5 * 0.12, m.e5 - labour * 0.8 - others) / n, lean = 1 - f.inv[g] / store;
    // Buy what the purse can cover at about today's price. What is needed soonest gets the firmest bid.
    const I = t.mk[g], most = worth * (0.8 + 0.45 * lean), want = Math.min(gap, store / 3, (purse * 0.85) / (Math.min(I.e5, most) * 1.1)), sure = Math.max(Math.min(most, I.e5 * (1.05 + 0.5 * lean)), Math.min(most, I.e5));
    bid(I, f, want * 0.45, most); bid(I, f, want * 0.35, sure); bid(I, f, want * 0.2, Math.min(most, I.e5 * 0.97)); purse -= want * Math.min(I.e5, most);
  }
  const kit = f.want * 1.15 - f.inv[G.tools];
  if (kit > 0.05 && purse > 0) {
    // A set of tools earns back about a third of a worker's output for as long as it lasts.
    const top = Math.min(f.wage * 7, ((0.3 * f.y * Math.max(0, m.e30 - labour * 0.3)) / Math.max(0.01, s.wear)) * 0.55);
    bidCurve(w, t.mk[G.tools], f, Math.min(1.5, kit), purse * 0.4, 2, top);
  }
}

// After the market: remember how it went, and every fifth day change plans.
export function plan(w, f) {
  const t = w.towns[f.town], s = SECTORS[f.sec], out = s.makes, m = t.mk[out], L = f.crew.length;
  f.sales += (f.soldToday - f.sales) * 0.12;
  const inputs = s.uses.reduce((c, [g, n]) => c + n * t.mk[g].e5, 0), wearCost = s.wear * t.mk[G.tools].e30;
  f.revE += (f.rev - f.revE) * 0.08; f.costE += (f.wage * pieceRate(f.util) * L + f.made * inputs + wearCost * L - f.costE) * 0.08; f.profit = f.revE - f.costE;
  if (GOODS[out].spoil) { const r = f.inv[out] * GOODS[out].spoil; f.inv[out] -= r; w.day_.used[out] += r; }

  if (f.state === BUILDING) {
    if (s.build.every(([g, n]) => f.inv[g] >= n - 0.05)) {
      for (const [g, n] of s.build) { const u = Math.min(n, f.inv[g]); f.inv[g] -= u; w.day_.used[g] += u; }
      f.state = OPEN; f.day = w.day; f.want = 2; f.wage = t.wage * 1.04; f.sales = s.rate * 1.2; w.dirty.lots = true; w.tally.opened++;
      w.say('open', 1, `${f.name} opens in ${t.name}`, f.town, f.id);
    } else if (w.day - f.day > 70) close(w, f, 'never got its roof on');
    return;
  }
  if (f.state === CLOSING) { if (f.inv[out] < 0.6 || w.day - f.day > 25) finish(w, f); return; }
  f.unit += ((f.wage + wearCost) / Math.max(0.2, f.y) + inputs - f.unit) * 0.1; f.top = Math.max(f.top, L);
  if ((w.day + f.id) % 5) return;

  // Two questions. Is the trade worth it at today's prices? And how much can actually be sold?
  const price = s.cover >= 20 ? m.e5 * 0.25 + m.e30 * 0.4 + m.e120 * 0.35 : m.e5 * 0.6 + m.e30 * 0.4;
  const use = clamp(f.util * 1.08, 0.08, 1), y = f.y * use, worth = Math.max(0, y * (price - inputs) - wearCost), margin = worth / (f.wage * pieceRate(use)) - 1;
  const cover = coverDays(w, f.sec), flow = Math.max(f.sales, 0.25), goal = flow * cover, stock = f.inv[out] / goal;
  const target = (flow + (goal - f.inv[out]) / (cover * 0.6 + 6)) / Math.max(0.3, f.y);
  let want = target * (1 + clamp(margin * 0.6, 0, 0.45));
  if (stock < 0.4 && margin > 0.05) want = Math.max(want, L + 1);
  if (margin < 0.02) want = Math.min(want, L);
  want = Math.round(want);
  // Good crews are hard to replace, so let people go slowly unless the money is gone.
  if (want < L) want = stock > 1.7 || margin < -0.2 ? L - 1 : L;
  if (margin < -0.3) want = Math.min(want, L - 1);
  want = Math.min(want, L + (margin > 0.25 ? 2 : 1));
  // Growing takes coin for wages and materials. An owner with savings will back a workshop that pays.
  const owner = w.H.get(f.owner), days = f.sec === 0 ? 5 : 3, float = (f.wage + f.y * inputs) * (Math.min(want, s.cap) + 0.5) * days;
  if (owner && margin > 0.1 && f.cash < float && owner.cash > t.wage * 22) { const x = Math.min(owner.cash * 0.25, float * 1.3 - f.cash); owner.cash -= x; f.cash += x; }
  if (f.cash < f.wage * (L + 1) * 2.5) want = Math.min(want, L);
  if (f.cash < f.wage * L * 1.2) want = Math.min(want, L - 1);
  // No materials, no crew: a workshop waiting on its first load keeps its coin for buying, not for wages.
  let days0 = Infinity;
  for (const [g, n] of s.uses) days0 = Math.min(days0, f.inv[g] / (n * Math.max(0.3, f.y) * Math.max(1, L)));
  const waiting = days0 < (L ? 0.4 : 2) && (!L || f.util < 0.35);
  if (waiting) want = Math.min(want, L ? L - 1 : 0);
  f.want = clamp(want, waiting ? 0 : 1, s.cap); f.margin = margin; f.stock = stock;
  f.loss = margin < -0.35 && !waiting ? f.loss + 1 : Math.max(0, f.loss - 1);
  // Pay follows both the going rate in town and what the work here is worth. When hands are idle the going rate slips.
  const fair = 0.5 * Math.max(t.wage, t.odd * 0.95) * (1 + clamp((0.06 - t.slack) * 0.35, -0.1, 0.02)) + 0.5 * 0.87 * worth / pieceRate(use);
  let k = 1 + clamp(fair / f.wage - 1, -0.3, 0.3) * 0.22;
  if (f.want > L && margin > 0.08) k += 0.012;
  f.wage = clamp(f.wage * k, Math.max(0.2, t.wage * 0.5, w.policy.minWage), Math.max(t.wage * 1.8, w.policy.minWage));
  while (f.crew.length > f.want) { const p = w.P.get(f.crew[0]); p.res = f.wage * 0.9; quit(w, p); }

  // Profit goes home to the owner once the workshop has enough to see it through.
  const cushion = (f.wage * Math.max(2, L) + f.made * inputs) * (f.sec === 0 ? 11 : 6) + t.wage * 3;
  if (owner && f.cash > cushion) { const d = (f.cash - cushion) * 0.3; pay(w, f, owner, d); w.day_.profit += d; }
  if (f.lean > 45 || f.loss > 14) close(w, f, 'runs out of work and shuts');
  else if (f.broke > 14 || f.idle > (waiting ? 75 : 30) || (f.cash < f.wage * 1.5 && f.inv[out] * m.e5 + s.uses.reduce((c, [g]) => c + f.inv[g] * t.mk[g].e5, 0) < f.wage * 2 && f.idle > 6)) {
    // A solvent owner tops the workshop up once or twice before letting it go.
    if (owner && owner.cash > t.wage * 26 && f.idle < 20 && w.rng.chance(0.4)) { const x = owner.cash * 0.3; owner.cash -= x; f.cash += x; f.broke = 0; }
    else close(w, f, f.cash > f.wage * 5 ? 'finds no one to work there and shuts' : 'has gone under');
  }
}

export function close(w, f, how) {
  if (f.state === CLOSING) return;
  while (f.crew.length) { const p = w.P.get(f.crew[0]); p.res = f.wage * 0.8; quit(w, p); }
  // Small shops come and go. It is news when a big one falls, or when a town loses a trade altogether.
  const t = w.towns[f.town], built = f.state === OPEN, last = built && f.top > 1 && ![...w.F.values()].some(o => o !== f && o.town === f.town && o.sec === f.sec && o.state === OPEN);
  f.state = CLOSING; f.day = w.day; f.want = 0; w.tally.closed++;
  w.say('close', last || (built && f.top > 3) ? 2 : 1, last ? `${t.name} loses its last ${SECTORS[f.sec].name.toLowerCase()}. ${f.name} ${how}` : `${f.name} ${how} in ${t.name}`, f.town, f.id);
  const o = w.H.get(f.owner); if (o) note(w, o, `${f.name} closed`);
}

function finish(w, f) {
  const t = w.towns[f.town], s = SECTORS[f.sec], o = w.H.get(f.owner);
  if (o) { o.cash += f.cash; o.owns = o.owns.filter(i => i !== f.id); for (let g = 0; g < NG; g++) o.inv[g] += f.inv[g]; }
  else { w.gov.cash += f.cash; for (let g = 0; g < NG; g++) w.day_.used[g] += f.inv[g]; }
  f.cash = 0;
  if (s.site === 'town') t.lotUse[f.site] = 0; else t.siteUse[f.sec][f.site] = 0;
  w.F.delete(f.id); w.dirty.lots = true;
}

// What a load of goods costs a carter to move, per unit, per day of travel.
const haul = (w, days) => days * w.wage * 0.025;

// The best price a producer in this town could hope for, at home or by cart, and how much coin a day chases the good at that price.
export function outlet(w, t, g) {
  const m = t.mk[g];
  // A price spike does not outlast the building work, so nobody plans on one.
  const steady = q => Math.min(q.e5, q.e30 * 1.15, q.e120 * 1.3);
  let price = steady(m), spend = (Math.max(m.dem, m.vol) * 1.1 + m.unmet * 0.5) * m.e5;
  for (const o of w.towns) {
    const r = w.routes[t.id][o.id];
    if (!r) continue;
    const q = o.mk[g], net = steady(q) * (0.88 - w.policy.toll) - haul(w, r.days);
    if (net > price * 0.92) spend += (Math.max(q.dem, q.vol) * 0.6 + q.unmet * 0.3) * net;
    if (net > price) price = net * 0.6 + price * 0.4;
  }
  return { price, spend };
}

// What it costs to get hold of an input here: the local price, or the cheapest town's price plus the haul.
export function landed(w, t, g) {
  const m = t.mk[g];
  let best = m.dry < 6 && m.sup > 1.5 ? m.e30 : Infinity;
  for (const o of w.towns) {
    const r = w.routes[t.id][o.id], q = o.mk[g];
    if (r && q.dry < 6 && q.sup > 3) best = Math.min(best, (q.e30 * 1.12) / (1 - w.policy.toll) + haul(w, r.days));
  }
  // Nobody sells it at all? Then guess what it would cost if somebody started, and be ready to wait for them.
  if (best === Infinity) { const s = SECTORS[MAKER[g]]; if (w.towns.some(o => freeSite(w, o, MAKER[g]) >= 0)) best = (w.wage / (s.rate * 0.75)) * 1.35 + haul(w, 6); }
  return best;
}

// What a new workshop could expect to earn per day of wages paid. Drives who opens what, and where.
export function prospects(w, t, sec) {
  const s = SECTORS[sec], site = freeSite(w, t, sec);
  if (site < 0) return -1;
  let q = s.site === 'town' ? t.talent[sec] : t.sites[sec][site].q, crew = 0, n = 0, able = 0, gain = 0;
  for (const f of w.F.values()) if (f.town === t.id && f.sec === sec) {
    if (f.state === BUILDING) return -1;
    if (f.state === OPEN) { n++; crew += f.crew.length; gain += f.margin * (f.crew.length + 0.5); if (f.crew.length < s.cap * 0.7 && f.cash > f.wage * (f.crew.length + 1) * 3) able++; }
  }
  // While the workshops already here still have benches free and coin to fill them, there is no call for another.
  if (n && (able || crew < n * s.cap * 0.45 || gain / (crew + n * 0.5) < 0.02)) return -1;
  if (s.id === 'fishery') q *= 0.15 + 0.85 * Math.pow(t.fish / t.fishK, 0.7);
  if (s.id === 'mine') q *= 0.3 + 0.7 * Math.pow(t.ore[site].left / t.ore[site].full, 0.5);
  const inputs = s.uses.reduce((c, [g, k]) => c + k * landed(w, t, g), 0);
  if (inputs === Infinity) return -1;
  const { price, spend } = outlet(w, t, s.makes), y = s.rate * 0.88 * q * w.tech[sec], cost = t.wage / y + inputs;
  // Is there enough coin about to keep one or two people busy at a fair price?
  if (spend < cost * 1.15 * y * 1.4) return -1;
  return (y * (price - inputs) - s.wear * t.mk[G.tools].e30) / t.wage - 1;
}

export function found(w) {
  const rng = w.rng, vacant = w.towns.map(() => 0);
  for (const f of w.F.values()) if (f.state === BUILDING) vacant[f.town] += 2; else if (f.state === OPEN) vacant[f.town] += Math.max(0, f.want - f.crew.length);
  for (const t of w.towns) {
    if (w.day - t.lastFound < 5 || !rng.chance(0.3)) continue;
    const odds = [];
    // A founder asks around first. When workshops already outbid each other for hands, only an outstanding trade is worth starting.
    const bar = vacant[t.id] > t.spare + 1.5 ? 1.2 : t.slack < 0.03 ? 0.45 : 0.2;
    for (let s = 0; s < NS; s++) { const r = prospects(w, t, s); if (r > bar) odds.push([s, r]); }
    if (!odds.length) continue;
    odds.sort((a, b) => b[1] - a[1]);
    const [sec, r] = odds[Math.min(odds.length - 1, Math.floor(rng.next() * rng.next() * odds.length))];
    const stake = t.wage * 24 + Math.min(t.mk[G.tools].e30, t.wage * 5) * 2 + SECTORS[sec].build.reduce((c, [g, n]) => c + n * t.mk[g].e30, 0);
    const backers = [];
    for (const h of w.H.values()) if (h.town === t.id && h.grown && h.owns.length < 3 && h.cash > stake * 1.25) backers.push(h);
    if (!backers.length) { if (r > 0.35 && w.gov.cash > stake * 3) charter(w, t, sec, stake); continue; }
    backers.sort((a, b) => b.cash * (0.4 + b.drive) - a.cash * (0.4 + a.drive));
    const h = backers[Math.min(backers.length - 1, Math.floor(rng.next() * 3))];
    const put = clamp(h.cash * 0.55, stake, stake * 2.2);
    const f = newFirm(w, sec, t.id, h, 0);
    if (!f) continue;
    h.cash -= put; f.cash += put; t.lastFound = w.day; note(w, h, `Put ${Math.round(put)} f into ${f.name}`);
  }
}

// With no one rich enough to start a badly needed trade, the treasury backs a capable family.
function charter(w, t, sec, stake) {
  const poor = [...w.H.values()].filter(h => h.town === t.id && h.grown && !h.owns.length);
  if (!poor.length) return;
  const h = poor.sort((a, b) => b.drive - a.drive)[0], f = newFirm(w, sec, t.id, h, 0);
  if (!f) return;
  w.gov.cash -= stake; f.cash += stake; w.gov.outWorks += stake; t.lastFound = w.day;
  note(w, h, `Given a town charter to open ${f.name}`);
}

// --- Jobs ---
export function jobs(w) {
  const rng = w.rng, open = w.towns.map(() => []), idle = w.towns.map(() => []), own = w.towns.map(() => []), force = w.towns.map(() => 0);
  for (const f of w.F.values()) if (f.state === OPEN && f.crew.length < f.want) open[f.town].push(f);
  for (const h of w.H.values()) {
    let master = h.owns.length > 0; // running a workshop is a job in itself
    for (const id of h.mem) {
    const p = w.P.get(id), a = age(w, p);
    if (a < ADULT || a >= OLD) continue;
    force[h.town]++;
    if (master && (!p.job || p.job === JOB.trade)) { if (p.job) quit(w, p); master = false; continue; }
    if (!p.job) { p.idle++; idle[h.town].push(p); }
    else if (p.job === JOB.trade) own[h.town].push(p);
    else if (open[h.town].length && p.job !== JOB.merchant && rng.chance(p.job === JOB.firm ? 0.04 : 0.25)) look(w, p, open[h.town], 2);
    }
  }
  for (const t of w.towns) {
    rng.shuffle(idle[t.id]);
    for (const p of idle[t.id]) if (open[t.id].length) look(w, p, open[t.id], 4);
    // Barbers and fiddlers take a steady place on the same terms as anyone without one, so they count as hands to be had when pay is set (slack, spare).
    // Leave them out and workshops have to outbid them, and bread goes up with it.
    rng.shuffle(own[t.id]);
    for (const p of own[t.id]) if (open[t.id].length) look(w, p, open[t.id], 4);
    const left = idle[t.id].filter(p => !p.job).length, all = Math.max(1, force[t.id]);
    t.force = force[t.id]; t.jobless = left; t.spare = left + own[t.id].filter(p => p.job === JOB.trade).length;
    t.unemp += (left / all - t.unemp) * 0.15; t.slack += (t.spare / all - t.slack) * 0.15;
    let s = 0, c = 0;
    for (const f of w.F.values()) if (f.town === t.id && f.state === OPEN && f.crew.length) { s += f.wage * f.crew.length; c += f.crew.length; }
    if (c) t.wage += (s / c - t.wage) * 0.2;
    t.wage = Math.max(t.wage, w.policy.minWage, 0.3);
  }
}

function look(w, p, open, tries) {
  let best = null, bv = 0;
  for (let i = 0; i < tries; i++) {
    const f = w.rng.pick(open);
    if (f.crew.length >= f.want) continue;
    const v = f.wage * (1 + 0.12 * p.sk[f.sec]);
    if (v > bv) { bv = v; best = f; }
  }
  if (!best) return;
  const t = w.towns[best.town];
  if (!p.job || p.job === JOB.trade) { const floor = Math.max(t.foodCost * 0.7, t.odd * 0.85, p.res * Math.max(0, 1 - p.idle * 0.02)); if (best.wage < floor && (p.idle < 40 || best.wage < t.odd * 0.7)) return; }
  else if (best.wage < p.wage * 1.08) return;
  quit(w, p);
  p.job = JOB.firm; p.at = best.id; p.wage = best.wage; best.crew.push(p.id);
  if (best.crew.length >= best.want) open.splice(open.indexOf(best), 1);
}

// Wealthy homes take on help. It keeps savings moving through the town.
export function service(w) {
  const staff = new Map();
  for (const h of w.H.values()) for (const id of h.mem) { const p = w.P.get(id); if (p.job === JOB.service) { if (!staff.has(p.at)) staff.set(p.at, []); staff.get(p.at).push([p, h]); } }
  for (const boss of w.H.values()) {
    const t = w.towns[boss.town], wage = Math.max(w.policy.minWage, t.wage * 0.82);
    const crew = staff.get(boss.id) || [], want = Math.min(7, Math.floor((boss.cash - wage * 50) / (wage * 55)));
    let n = 0;
    for (const [p, h] of crew) {
      if (n >= want || boss.cash < wage * 3) { quit(w, p); p.res = wage * 0.8; continue; }
      pay(w, boss, h, wage); boss.spent += wage; p.wage = wage; n++; w.day_.service += wage;
    }
    staff.delete(boss.id);
    if (n < want && w.rng.chance(0.2)) {
      const idle = [];
      for (const h of w.H.values()) if (h.town === boss.town && h !== boss) for (const id of h.mem) { const p = w.P.get(id); if ((!p.job || (p.job === JOB.trade && t.odd < wage)) && isAdult(w, p) && !h.owns.length) idle.push(p); }
      if (idle.length) { const p = w.rng.pick(idle); p.job = JOB.service; p.at = boss.id; p.wage = wage; p.idle = 0; }
    }
  }
  for (const crew of staff.values()) for (const [p] of crew) quit(w, p);
}
