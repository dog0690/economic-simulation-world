// Families: what they buy, eat, burn and wear, how they feel, and how they grow, move and end.

import { GOODS, G, NG, NS, SECTORS, PUB, FOODS, YEAR, FIRST, LAST } from './data.js';
import { clamp, smooth } from './util.js';
import { bid, bidCurve } from './market.js';

// trade: lives off town life, as a barber, a fiddler or the like. Saves store these numbers, so append only.
export const JOB = { none: 0, firm: 1, merchant: 2, works: 3, service: 4, trade: 5 };
export const ADULT = 15, OLD = 66;
export const age = (w, p) => (w.day - p.born) / YEAR;
export const isAdult = (w, p) => { const a = age(w, p); return a >= ADULT && a < OLD; };

export function newPerson(w, h, years) {
  const p = { id: w.nextId++, n: w.rng.pick(FIRST), hh: h.id, born: Math.round(w.day - years * YEAR), job: 0, at: 0, wage: 0, sk: new Float32Array(NS), idle: 0, res: 0 };
  w.P.set(p.id, p); h.mem.push(p.id);
  return p;
}

export function newHousehold(w, town, cash, name) {
  const h = {
    k: 'H', id: w.nextId++, name: name || w.rng.pick(LAST), town, lot: -1, cash, inv: new Float64Array(NG), inc: 12, earn: 0, spent: 0,
    home: 0, pileT: 0, pileS: 0, hunger: 0, cold: 0, mood: 60, mem: [], owns: [], log: [], since: w.day, thrift: w.rng.range(0.7, 1.35), drive: w.rng.next(), need: 0, grown: 0, sick: 0, goods: 8, treat: 0, odd: 0,
  };
  w.H.set(h.id, h);
  takeLot(w, h, town);
  return h;
}

export function takeLot(w, h, town) {
  const t = w.towns[town];
  h.town = town; h.lot = -1;
  const free = [];
  for (let i = 0; i < t.lots.length && free.length < 5; i++) if (!t.lotUse[i]) free.push(i);
  if (free.length) { h.lot = w.rng.pick(free); t.lotUse[h.lot] = h.id; }
}
export function freeLot(w, h) { if (h.lot >= 0) { w.towns[h.town].lotUse[h.lot] = 0; h.lot = -1; } }

export function note(w, h, text) { h.log.push([w.day, text]); if (h.log.length > 7) h.log.shift(); }

export function pay(w, from, h, amount, taxed = true) {
  const tax = taxed ? amount * w.policy.incomeTax : 0;
  from.cash -= amount; h.cash += amount - tax; w.gov.cash += tax; w.gov.inIncome += tax;
  h.earn += amount - tax;
}

// Counts used all day long. Called once each morning.
export function census(w) {
  for (const h of w.H.values()) {
    let need = 0, grown = 0;
    for (const id of h.mem) {
      const a = age(w, w.P.get(id));
      need += a < 4 ? 0.4 : a < ADULT ? 0.7 : a >= OLD ? 0.8 : 1;
      if (a >= ADULT) grown++;
    }
    h.need = need; h.grown = grown;
  }
}

export const foodDays = h => { let f = 0; for (const g of FOODS) f += h.inv[g] * GOODS[g].food; return f / Math.max(0.1, h.need); };

// Timber burned per day: a cooking fire all year, and heating on top when it is cold.
const fuel = (size, cold) => size * (0.045 + 0.095 * cold);

// Morning: work out what the family would pay for things, and post the bids.
// Every limit scales with income, wages or food costs, so doubling all the coin on the island changes no one's habits.
export function shop(w, h) {
  const t = w.towns[h.town], mk = t.mk, n = h.need, size = h.mem.length;
  if (!size) return;
  // A family spends most of what it earns plus a slice of what it has saved.
  const b = Math.max(h.cash * 0.02, h.inc * 0.76 + h.cash * 0.025 * (2 - h.thrift)) * t.spend;
  const ease = clamp(b / (n * t.foodCost * 1.55), 0.25, 6);
  // A farmer, fisher or baker with a bare table eats from the workshop's own stock.
  if (h.owns.length && foodDays(h) < 2) for (const id of h.owns) {
    const f = w.F.get(id), g = f ? SECTORS[f.sec].makes : -1;
    if (f && f.town === h.town && GOODS[g].food && f.inv[g] > 0) { const x = Math.min(f.inv[g] * 0.3, (n * 1.5) / GOODS[g].food); f.inv[g] -= x; h.inv[g] += x; }
  }
  h.treat = Math.min(h.cash * 0.1, Math.max(0, b - h.goods) * 0.55);
  let purse = h.cash * 0.92 - h.treat;
  const put = (g, want, money, steps, top) => { money = Math.min(money, purse); if (money <= 0 || want <= 0) return; purse -= money; bidCurve(w, mk[g], h, want, money, steps, top); };

  // Food first. The emptier the larder, the more of the purse is on the table.
  const days = foodDays(h), sacks = (h.inv[G.grain] * GOODS[G.grain].food) / n, gap = Math.min(2, 3.4 - (days - sacks) - Math.min(sacks, 1));
  if (gap > 0) {
    const urge = clamp((2.6 - days) / 2.6, 0, 1), want = n * gap;
    const money = Math.min(h.cash * 0.75, Math.max(b * 0.52 * gap * (1 + 2.4 * urge), h.cash * 0.25 * urge));
    let best = Infinity, tot = 0;
    const w8 = [0, 0, 0];
    for (const g of FOODS) best = Math.min(best, mk[g].e5 / GOODS[g].food);
    FOODS.forEach((g, i) => {
      const cost = mk[g].e5 / GOODS[g].food, seen = mk[g].dry > 6 ? 0.08 : 1;
      w8[i] = GOODS[g].taste * Math.pow(best / cost, 2.6) * seen * (g === G.grain && days > 1.5 && ease > 0.7 ? 0.25 : 1); tot += w8[i];
    });
    FOODS.forEach((g, i) => { const s = w8[i] / tot; if (s > 0.03) put(g, (want * s) / GOODS[g].food, money * s, 4, t.wage * 2.5); });
  }
  // Families who can afford it keep sacks of grain against a bad year, bought when it is not dear.
  const store = [3, 5, 9, 6][w.season], corn = mk[G.grain];
  if (ease > 0.75 && sacks < store && corn.e5 < corn.e120 * 1.04) {
    const q = Math.min(n * 0.9, ((store - sacks) * n) / GOODS[G.grain].food, (b * 0.14) / corn.e5), p = Math.min(corn.e5 * 1.06, corn.e120 * 1.04);
    if (q * p < purse) { purse -= q * p; bid(corn, h, q, p); }
  }
  // Fuel, stacked before the cold arrives, and stacked higher when it is going cheap.
  const burn = fuel(size, w.cold), ahead = fuel(size, w.coldSoon), stack = ahead * 9 * clamp(mk[G.timber].e120 / mk[G.timber].e5, 1, 3), logs = stack - h.inv[G.timber];
  if (logs > 0.01) {
    const urge = h.inv[G.timber] < burn * 2 ? 2 : 1, want = Math.min(logs, Math.max(burn, ahead) * 2.5);
    put(G.timber, want, b * 0.13 * urge * (want / (size * 0.12)), 3, t.wage * (urge > 1 ? 2 : 0.95));
  }
  // Clothes wear out. Better-off families keep more of them, and pay more to be seen in them.
  const closet = size * (0.75 + 0.4 * Math.min(ease, 4)), full = h.inv[G.cloth] / closet;
  if (full < 1) put(G.cloth, Math.min(1, closet - h.inv[G.cloth]), b * 1.3, 2, b * (0.55 + 1.9 * (1 - full)));
  // Ale is for the evenings, and for fairs.
  const thirst = h.grown * (0.35 + 0.16 * Math.min(ease, 5)) * t.fairMul;
  if (h.inv[G.ale] < thirst * 2) put(G.ale, thirst * 1.5, b * (0.1 + 0.022 * Math.min(ease, 4)) * t.fairMul, 3, t.wage * 1.5);
  // A little stone and timber for repairs, then the next room of the house, a few blocks at a time.
  if (h.home > 0 && h.inv[G.stone] < 0.5) put(G.stone, 0.5, b * 0.35, 1, t.wage);
  if (h.home < 5 && h.lot >= 0 && days > 2.4 && h.cash > b * 4) {
    const [tm, st] = homeCost(h), spare = Math.max(0, h.cash - b * 14), fund = b * 0.13 + spare * 0.05, keen = t.wage * (1.15 + Math.min(1, spare / (b * 40)));
    for (const [g, short, share] of [[G.stone, st - h.pileS, 0.55], [G.timber, w.season === 3 ? 0 : tm - h.pileT, 0.45]]) {
      const p = Math.min(keen, mk[g].e5 * 1.1), q = Math.min(short, (fund * share) / p, 4);
      if (q > 0.02 && q * p < purse) { purse -= q * p; bid(mk[g], h, q, p); }
    }
  }
}

// Whatever the day's budget does not spend on goods goes on town life: fiddlers, barbers, tinkers, a boy to mind the geese.
// It lands with whoever has no regular work. This is what ties the price level to the coin in people's pockets:
// when savings pile up, odd jobs pay better, workshops must match them, and prices follow.
// Where it has paid well for a while people settle into it and are no longer out of work. A grown-up island needs fewer hands
// to feed and house itself, and this is where the rest go. A workshop that pays better can still win them back.
export function oddJobs(w) {
  const pot = w.towns.map(() => 0), hands = w.towns.map(() => []);
  for (const h of w.H.values()) {
    pot[h.town] += h.treat;
    for (const id of h.mem) { const p = w.P.get(id); if ((!p.job || p.job === JOB.trade) && isAdult(w, p)) hands[h.town].push([p, h]); }
  }
  for (const t of w.towns) {
    const n = hands[t.id].length, sum = Math.min(pot[t.id], n * t.wage * 1.5), share = pot[t.id] > 0 ? sum / pot[t.id] : 0;
    // What a day of odd jobs is worth, or would be if anyone were free to do them.
    t.odd += (Math.min(t.wage * 1.5, pot[t.id] / Math.max(1.5, n)) - t.odd) * 0.1;
    t._share = share; t._each = n ? sum / n : 0;
  }
  for (const h of w.H.values()) { const x = h.treat * w.towns[h.town]._share; h.cash -= x; h.spent += x; h.treat = x; w.day_.service += x; }
  for (const t of w.towns) {
    // A living: food for the day and as much again for the rest of life, and not too far behind a workshop's pay.
    const living = Math.max(t.foodCost * 1.7, t.wage * 0.5);
    t._crafts = 0;
    for (const [p, h] of hands[t.id]) {
      h.cash += t._each; h.earn += t._each;
      if (p.job) { p.wage += (t._each - p.wage) * 0.1; if (t.odd < living * 0.7 && w.rng.chance(0.06)) quit(w, p); else t._crafts++; }
      else if (t.odd > living && p.idle > 12 && w.rng.chance(0.08)) { p.job = JOB.trade; p.at = 0; p.wage = t._each; p.idle = p.res = 0; t._crafts++; }
    }
  }
}

export const homeCost = h => [10 + h.home * 8, 9 + h.home * 11];

// Evening: eat, burn, wear, drink, and feel something about it.
export function live(w, h) {
  const t = w.towns[h.town], size = h.mem.length;
  if (!size) return;
  let left = h.need, eaten = 0, kinds = 0;
  for (const g of FOODS) {
    const have = h.inv[g] * GOODS[g].food;
    if (have <= 0 || left <= 0) continue;
    // Share the meal across what is in the larder, freshest first.
    const take = Math.min(have, g === G.grain ? left : g === G.bread && h.inv[G.fish] > 0.3 ? left * 0.62 : left);
    h.inv[g] -= take / GOODS[g].food; w.day_.used[g] += take / GOODS[g].food; left -= take; eaten += take;
    if (take > 0.1 && g !== G.grain) kinds++;
  }
  // Nothing left in the larder: the family gleans, forages and fishes off the rocks. The commons only stretch so far.
  if (left > 0.02) {
    let hands = 0;
    for (const id of h.mem) { const p = w.P.get(id); if (isAdult(w, p)) hands += p.job && p.job !== JOB.trade ? 0.35 : 1; }
    const got = Math.min(left, hands * 0.85 * t.wild); left -= got; eaten += got; t.gleaned += hands;
  }
  const fed = eaten / h.need;
  h.hunger = clamp(h.hunger + (fed < 0.98 ? (1 - fed) * 5.5 : -5), 0, 100);
  const burn = fuel(size, w.cold), got = Math.min(burn, h.inv[G.timber]);
  h.inv[G.timber] -= got; w.day_.used[G.timber] += got;
  h.cold = clamp(h.cold + (got < burn * 0.95 ? (1 - got / burn) * 6 * w.cold : -6), 0, 100);
  const wear = Math.min(h.inv[G.cloth], size * 0.017 + h.inv[G.cloth] * 0.004);
  h.inv[G.cloth] -= wear; w.day_.used[G.cloth] += wear;
  const sip = Math.min(h.inv[G.ale], h.grown * 0.8 * t.fairMul);
  h.inv[G.ale] -= sip; w.day_.used[G.ale] += sip;
  for (let g = 0; g < NG; g++) if (GOODS[g].spoil && h.inv[g] > 0) { const r = h.inv[g] * GOODS[g].spoil; h.inv[g] -= r; w.day_.used[g] += r; }
  // Bigger houses need more looking after.
  const rot = 0.006 * (1 + h.home), mend = Math.min(h.inv[G.timber], rot), slate = Math.min(h.inv[G.stone], rot);
  h.inv[G.timber] -= mend; h.inv[G.stone] -= slate; w.day_.used[G.timber] += mend; w.day_.used[G.stone] += slate;
  if (h.home < 5) {
    // Building materials go on their own pile, where nobody can burn them for heat.
    const [tm, st] = homeCost(h), a = clamp(h.inv[G.stone] - 0.5, 0, st - h.pileS), c = clamp(h.inv[G.timber] - fuel(size, w.coldSoon) * 9, 0, tm - h.pileT);
    h.inv[G.stone] -= a; h.pileS += a; h.inv[G.timber] -= c; h.pileT += c;
    if (h.pileS >= st - 0.01 && h.pileT >= tm - 0.01) {
      w.day_.used[G.stone] += h.pileS; w.day_.used[G.timber] += h.pileT; h.pileS = h.pileT = 0;
      h.home++; note(w, h, h.home > 3 ? 'Built a grand new wing' : 'Added a room to the house'); w.dirty.lots = true;
    }
  }
  let out = 0;
  for (const id of h.mem) { const p = w.P.get(id); if (!p.job && isAdult(w, p) && !h.owns.length) out++; }
  const clothed = clamp(h.inv[G.cloth] / size, 0, 1.6);
  const target = 47 + (kinds > 1 ? 8 : kinds ? 3 : -6) - h.hunger * 0.75 - h.cold * 0.3 + clothed * 7 + clamp(sip / Math.max(1, h.grown), 0, 1) * 9 + h.home * 3.5
    + clamp((h.cash / Math.max(20, h.inc * 20)) * 5, 0, 9) - out * 9 - w.policy.incomeTax * 45 - h.sick * 20 + t.moodAdd + (t.built > PUB.hall ? 2 : 0) + (t.built > PUB.tower ? 4 : 0);
  h.mood = clamp(h.mood + (clamp(target, 0, 100) - h.mood) * 0.07, 0, 100);
  h.inc += (h.earn - h.inc) * 0.07; h.earn = 0; h.exp = h.spent; h.goods += (h.spent - h.treat - h.goods) * 0.07; h.spent = 0;
}

// Leave whatever job a person has.
export function quit(w, p) {
  if (p.job === JOB.firm) { const f = w.F.get(p.at); if (f) { const i = f.crew.indexOf(p.id); if (i >= 0) f.crew.splice(i, 1); } }
  p.job = 0; p.at = 0; p.wage = 0; p.idle = 0;
}

function bury(w, h, p, why) {
  quit(w, p);
  h.mem.splice(h.mem.indexOf(p.id), 1); w.P.delete(p.id);
  w.day_.deaths++; w.tally.deaths++;
  if (why === 'hunger') { w.day_.starved++; w.tally.starved++; }
  const yrs = Math.floor(age(w, p));
  if (h.mem.length) note(w, h, `${p.n} died ${why === 'hunger' ? 'of hunger' : why === 'plague' ? 'of plague' : why === 'cold' ? 'in the cold' : ''} at ${yrs}`.replace('  ', ' '));
  return yrs;
}

// When a family line ends, its goods pass to another family in town and its firms to the best-placed neighbour.
export function dissolve(w, h, leaving = false) {
  freeLot(w, h); w.dirty.lots = true;
  const alive = [...w.H.values()].filter(o => o !== h && o.mem.length), local = alive.filter(o => o.town === h.town);
  const near = local.length ? local : alive;
  const kin = near.filter(o => o.name === h.name), heir = kin.length ? w.rng.pick(kin) : near.length ? w.rng.pick(near) : null;
  if (heir) {
    for (const id of h.owns) { const f = w.F.get(id); if (f) { f.owner = heir.id; heir.owns.push(id); note(w, heir, `Took over ${f.name}`); } }
    for (const m of w.M.values()) if (m.owner === h.id) m.owner = heir.id;
    for (let g = 0; g < NG; g++) heir.inv[g] += h.inv[g];
    if (!leaving) {
      // A fifth goes to the treasury, the rest is inherited.
      const due = h.cash * 0.2; w.gov.cash += due; heir.cash += h.cash - due;
      if (h.cash > w.wage * 6) note(w, heir, `Inherited ${Math.round(h.cash - due)} f from the ${h.name} family`);
    }
  } else { w.gov.cash += h.cash; for (let g = 0; g < NG; g++) w.day_.used[g] += h.inv[g]; }
  h.cash = 0; h.inv.fill(0);
  w.H.delete(h.id);
}

export function liveAndDie(w, h) {
  const t = w.towns[h.town], rng = w.rng, care = t.built > PUB.baths ? 0.6 : 1;
  for (const id of h.mem.slice()) {
    const p = w.P.get(id), a = age(w, p);
    let risk = a > 48 ? 0.000045 * Math.exp((a - 48) / 7.2) : 0.0000085;
    let why = 'age';
    if (h.hunger > 55) { const r = ((h.hunger - 55) / 45) * 0.012 * (a < 5 || a > 60 ? 1.8 : 1); if (r > risk) why = 'hunger'; risk += r; }
    if (h.cold > 60) { const r = ((h.cold - 60) / 40) * 0.0016 * care * (a < 5 || a > 60 ? 2 : 1); if (r > risk) why = 'cold'; risk += r; }
    if (h.sick) { const r = 0.0042 * care * (a < 5 || a > 55 ? 1.8 : 1) * (h.hunger > 30 ? 1.5 : 1); if (r > risk) why = 'plague'; risk += r; }
    if (rng.chance(risk)) bury(w, h, p, why);
    else if (p.job && a >= OLD && p.job !== JOB.merchant) { quit(w, p); note(w, h, `${p.n} stopped working at ${Math.floor(a)}`); }
  }
  if (!h.mem.length) { w.say('end', 1, `The last of the ${h.name} family of ${t.name} has died`, h.town); dissolve(w, h); return; }
  // Orphans are taken in by kin, or by whoever nearby has the most room at the table.
  if (!h.mem.some(id => age(w, w.P.get(id)) >= ADULT)) {
    const all = [...w.H.values()].filter(o => o !== h && o.town === h.town && o.grown > 0);
    if (all.length) {
      const o = all.find(x => x.name === h.name) || all.sort((x, y) => y.cash / y.mem.length - x.cash / x.mem.length)[0];
      for (const id of h.mem) { w.P.get(id).hh = o.id; o.mem.push(id); }
      note(w, o, `Took in the ${h.name} children`);
      h.mem.length = 0; o.cash += h.cash; h.cash = 0; dissolve(w, h);
      return;
    }
  }
  // Children, when there is food, room and good cheer.
  const adults = h.mem.map(id => w.P.get(id)).filter(p => { const a = age(w, p); return a >= 18 && a < 43; });
  const kids = h.mem.length - h.grown;
  if (adults.length >= 2 && kids < 5 && h.hunger < 15 && h.mem.length < 9 && h.lot >= 0) {
    // Couples think twice when the town is full or work is short. This is what levels the population off.
    const p = (1 / (YEAR * 2.7)) * smooth(25, 85, h.mood) * clamp(foodDays(h) / 3, 0.2, 1) * (kids > 2 ? 0.45 : 1) * t.room * clamp(1.15 - t.unemp * 4, 0.3, 1);
    if (rng.chance(p)) { const c = newPerson(w, h, 0); w.day_.births++; w.tally.births++; note(w, h, `${c.n} was born`); }
  }
}

// Grown children pair up and start a home of their own.
export function weddings(w) {
  const rng = w.rng;
  for (const t of w.towns) {
    const single = [];
    for (const h of w.H.values()) if (h.town === t.id && h.grown >= 3) {
      const g = h.mem.map(id => w.P.get(id)).filter(p => age(w, p) >= 19 && age(w, p) < 40).sort((a, b) => a.born - b.born);
      // The two eldest working-age adults run the household. Anyone younger is free to leave.
      const heads = h.mem.map(id => w.P.get(id)).filter(p => age(w, p) >= 19).sort((a, b) => a.born - b.born).slice(0, 2).map(p => p.id);
      for (const p of g) if (!heads.includes(p.id) && rng.chance(0.035)) single.push([p, h]);
    }
    rng.shuffle(single);
    while (single.length >= 2) {
      const [a, ha] = single.pop(), i = single.findIndex(([, o]) => o !== ha);
      if (i < 0) break;
      const [b, hb] = single.splice(i, 1)[0];
      if (!t.lotUse.includes(0)) break;
      const h = newHousehold(w, t.id, 0, rng.chance(0.5) ? ha.name : hb.name);
      for (const [p, o] of [[a, ha], [b, hb]]) {
        o.mem.splice(o.mem.indexOf(p.id), 1); h.mem.push(p.id); p.hh = h.id;
        const gift = o.cash * 0.18; o.cash -= gift; h.cash += gift;
        for (const g of [G.cloth, G.timber, ...FOODS]) { const s = o.inv[g] * 0.2; o.inv[g] -= s; h.inv[g] += s; }
        note(w, o, `${p.n} married and moved out`);
      }
      h.inc = (ha.inc + hb.inc) / 4; h.mood = 72;
      note(w, h, `${a.n} and ${b.n} set up home`);
      w.dirty.lots = true;
    }
  }
}

// Families with no work or not enough food look over the hill. A barber can set up in the next town as well as here,
// so a trade ties nobody down. Only being out of work for long makes a family give up on the island.
export function migrate(w) {
  const rng = w.rng, pull = w.towns.map(t => (t.wage * (1 - t.unemp * 1.6)) / Math.max(0.5, t.foodCost) + t.mood * 0.02);
  for (const h of w.H.values()) {
    if (h.owns.length || !h.mem.length || w.day - h.since < 25) continue;
    let idle = 0, busy = 0, long = 0;
    for (const id of h.mem) { const p = w.P.get(id); if (p.job === JOB.merchant) busy += 5; else if (p.job && p.job !== JOB.trade) busy++; else if (isAdult(w, p)) { idle++; long = Math.max(long, p.idle); } }
    const push = (idle > busy ? 0.012 : 0.0008) + (h.hunger > 20 ? 0.015 : 0);
    if (!rng.chance(push)) continue;
    let best = -1, bv = pull[h.town] * 1.12;
    for (const t of w.towns) if (t.id !== h.town && t.lotUse.includes(0)) { const v = pull[t.id] * rng.range(0.85, 1.15); if (v > bv) { bv = v; best = t.id; } }
    if (best >= 0) {
      const from = w.towns[h.town].name;
      for (const id of h.mem) quit(w, w.P.get(id));
      freeLot(w, h); takeLot(w, h, best); h.since = w.day; w.dirty.lots = true;
      note(w, h, `Moved from ${from} to ${w.towns[best].name} for work`); w.day_.moves++;
    } else if ((h.hunger > 45 && rng.chance(0.2)) || (idle > busy && long > 30 && w.stat.unemp > 0.08 && rng.chance(w.stat.unemp * 2))) {
      // Nowhere on the island is better. Some take ship for good, and their coin goes with them.
      w.say('leave', 1, `The ${h.name} family sails away for good`, h.town);
      for (const id of h.mem) { quit(w, w.P.get(id)); w.P.delete(id); }
      h.mem.length = 0; w.money.gone += h.cash; h.cash = 0; w.tally.left++; dissolve(w, h, true);
    }
  }
}
