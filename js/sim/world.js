// The world object and the order in which a day happens. Start reading the simulation here.

import { Rng, clamp, gini, smooth } from './util.js';
import { GOODS, G, NG, SECTORS, NS, S, YEAR, SEASON_DAYS, POLICY, SCENARIOS, MILESTONES, FOODS } from './data.js';
import { generate, V } from './worldgen.js';
import { newMarket, clearMarket, DAYS_KEPT } from './market.js';
import { newHousehold, newPerson, census, shop, oddJobs, live, liveAndDie, weddings, migrate, pay } from './people.js';
import { newFirm, work, trade, plan, found, jobs, service, OPEN } from './firms.js';
import { newMerchant, merchants, merchantLives, plotRoutes } from './merchants.js';
import { newGovernment, govern, yards, settleYards } from './government.js';
import { fate, trigger } from './events.js';

const START = {
  port: { homes: 27, firms: ['fishery', 'fishery', 'bakery', 'bakery', 'smithy', 'brewery', 'weaver', 'lumber', 'farm'], carts: 5 },
  mine: { homes: 20, firms: ['mine', 'mine', 'quarry', 'smithy', 'bakery', 'farm', 'farm', 'lumber'], carts: 3 },
  farm: { homes: 22, firms: ['farm', 'farm', 'farm', 'farm', 'bakery', 'brewery', 'pasture', 'lumber'], carts: 3 },
  wood: { homes: 20, firms: ['lumber', 'lumber', 'farm', 'farm', 'bakery', 'weaver', 'pasture'], carts: 3 },
  wool: { homes: 20, firms: ['pasture', 'pasture', 'weaver', 'weaver', 'farm', 'farm', 'bakery'], carts: 3 },
  fish: { homes: 19, firms: ['fishery', 'fishery', 'farm', 'farm', 'bakery', 'lumber', 'brewery'], carts: 3 },
};

export const STATS = ['pop', 'gdp', 'cpi', 'unemp', 'wage', 'real', 'gini', 'treasury', 'trade', 'mood', 'hungry', 'supply'];
const BASKET = [[G.bread, 0.42], [G.fish, 0.33], [G.grain, 0.12], [G.timber, 0.09], [G.cloth, 0.024], [G.ale, 0.22]];

export class World {
  constructor(opts = {}) {
    this.seed = opts.seed ?? 1;
    this.scenario = opts.scenario || 'free';
    this.bare();
    if (opts.blank) return; // save.js fills the rest in
    this.populate();
    if (opts.wait) return; // build() runs the first days itself
    const warm = opts.warm ?? 240;
    for (let i = 0; i < warm; i++) this.step(false);
    this.opening(SCENARIOS.find(s => s.id === this.scenario));
  }

  // The same as new World(), a few days at a time, so the page can show how far along it is.
  static async build(opts, progress, breathe) {
    const w = new World({ ...opts, wait: true }), warm = opts.warm ?? 240;
    for (let i = 0; i < warm; i++) { w.step(false); if (i % 12 === 11) { progress(i / warm); await breathe(); } }
    w.opening(SCENARIOS.find(s => s.id === w.scenario)); return w;
  }

  // Everything that follows from the seed alone.
  bare() {
    const land = generate(this.seed);
    this.land = land; this.towns = land.towns; this.edges = land.edges;
    this.trees0 = land.trees; this.trees = land.trees.slice();
    this.day = 0; this.epoch = 0; this.nextId = 1; this.rng = new Rng((this.seed * 7919 + 13) >>> 0);
    this.P = new Map(); this.H = new Map(); this.F = new Map(); this.M = new Map();
    this.policy = { ...POLICY };
    this.tech = new Float64Array(NS).fill(1); this.mul = new Float64Array(NS).fill(1);
    this.events = []; this.news = []; this.fx = []; this.done = {}; this.fateRate = 1;
    this.seaMul = 1; this.roadMul = 1; this.rob = 0; this.coldMul = 1; this.ill = 0; this.worksCrew = 0;
    this.money = { start: 0, minted: 0, landed: 0, gone: 0 };
    this.tally = { births: 0, deaths: 0, starved: 0, opened: 0, closed: 0, landed: 0, left: 0 };
    this.dirty = { lots: true, trees: true, roads: true };
    this.cool = {}; this.fedDays = 0; this.stat = {}; this.wage = 10; this.supply = 0; this.cpiBase = 0;
    this.recent = Object.fromEntries(STATS.map(k => [k, new Float32Array(DAYS_KEPT)]));
    this.hist = { step: 2, day: [], ...Object.fromEntries(STATS.map(k => [k, []])) };
    this.avg = GOODS.map(g => g.base);
    this.avgHist = GOODS.map(() => new Float32Array(DAYS_KEPT));
    const r = new Rng(this.seed + 5);
    for (const t of this.towns) {
      t.mk = GOODS.map(g => newMarket(g.base * r.range(0.9, 1.1)));
      t.lotUse = t.lots.map(() => 0); t.siteUse = t.sites.map(s => s.map(() => 0));
      t.talent = SECTORS.map((s, i) => (s.site === 'town' ? r.range(0.92, 1.06) : 1));
      const gift = { port: S.smithy, mine: S.smithy, farm: S.brewery, wood: S.weaver, wool: S.weaver, fish: S.bakery }[t.kind];
      t.talent[gift] = 1.14; t.gift = gift;
      t.fish = t.fishK; t.ore = t.sites[S.mine].map(q => ({ left: 9000 + q.q * 9000, full: 9000 + q.q * 9000 }));
      for (const q of t.sites[S.lumber]) q.patch = this.patch(q.x, q.z);
      Object.assign(t, { wage: 10, unemp: 0.1, slack: 0.1, force: 0, jobless: 0, spare: 0, foodCost: 3.6, pop: 0, mood: 60, hungry: 0, lastFound: 0, spend: 1, fairMul: 1, moodAdd: 0, homes: 0, wild: 0.8, gleaned: 0, built: 0, odd: 0, room: 1 });
    }
    for (const e of this.edges) { e.level = 0; e.traffic = 0; }
    // Goods carried between towns lately, by good, from and to. Only for show.
    this.flow = new Float32Array(NG * this.towns.length ** 2);
    plotRoutes(this);
    this.inbound = this.towns.map(() => new Float64Array(NG)); this.claimed = this.towns.map(() => new Float64Array(NG));
    this.gov = newGovernment(this.towns, 0);
    this.freshDay();
    this.clock();
  }

  patch(x, z) {
    const out = [];
    for (let b = -8; b <= 8; b++) for (let a = -8; a <= 8; a++) {
      const i = x + a, j = z + b, d = Math.hypot(a, b);
      if (d <= 8 && i >= 0 && j >= 0 && i < V && j < V && this.trees0[j * V + i] > 0) out.push([d, j * V + i]);
    }
    return out.sort((p, q) => p[0] - q[0]).map(p => p[1]);
  }

  populate() {
    const rng = this.rng;
    for (const t of this.towns) {
      const plan0 = START[t.kind];
      for (let i = 0; i < plan0.homes; i++) {
        const h = newHousehold(this, t.id, rng.range(80, 300));
        const a = rng.range(20, 58);
        newPerson(this, h, a);
        if (rng.chance(0.88)) newPerson(this, h, clamp(a + rng.range(-7, 7), 18, 64));
        const kids = a > 46 ? rng.int(3) : rng.int(4);
        for (let k = 0; k < kids; k++) newPerson(this, h, clamp(rng.range(0, a - 18), 0, 24));
        if (rng.chance(0.1)) newPerson(this, h, rng.range(60, 74));
        const n = h.mem.length;
        h.inc = h.mem.filter(id => { const q = -this.P.get(id).born / YEAR; return q >= 15 && q < 66; }).length * 8.8;
        h.inv[G.bread] = n * 1.6; h.inv[G.fish] = n * 1.2; h.inv[G.grain] = n * 2; h.inv[G.timber] = n * 0.6; h.inv[G.cloth] = n * rng.range(0.6, 1.2);
      }
      const hs = [...this.H.values()].filter(h => h.town === t.id);
      for (const id of plan0.firms) {
        const f = newFirm(this, S[id], t.id, rng.pick(hs), rng.range(330, 460), OPEN);
        if (!f) continue;
        const s = SECTORS[f.sec];
        f.day = -rng.int(400); f.want = s.id === 'farm' ? 5 : 4; f.inv[G.tools] = f.want * rng.range(0.55, 1); f.wage = 10 * rng.range(0.95, 1.05);
        f.sales = s.rate * f.want * 0.8; f.inv[s.makes] = f.sales * Math.min(9, s.cover * 0.6);
        for (const [g, n] of s.uses) f.inv[g] = s.rate * f.want * n * 4;
      }
      for (let i = 0; i < plan0.carts; i++) { const h = rng.pick(hs.filter(h => !h.owns.length)); newMerchant(this, h, this.P.get(h.mem[0]), 420); }
    }
    this.gov.cash = 2400;
    this.count(); this.money.start = this.supply;
  }

  opening(sc) {
    this.epoch = this.day; this.news.length = 0; this.tally = { births: 0, deaths: 0, starved: 0, opened: 0, closed: 0, landed: 0, left: 0 };
    this.cpiBase = this.basket(); this.fedDays = 0; this.done = {};
    this.hist = { step: 2, day: [], ...Object.fromEntries(STATS.map(k => [k, []])) };
    this.goal = null;
    if (sc && sc.start) {
      const s = sc.start; Object.assign(this.policy, s.policy);
      if (s.grain !== undefined) { for (const f of this.F.values()) for (const g of [G.grain, G.bread]) { this.day_.used[g] += f.inv[g] * (1 - s.grain); f.inv[g] *= s.grain; } for (const y of this.gov.yards) { this.day_.used[G.grain] += y.inv[G.grain]; y.inv[G.grain] = 0; } }
      if (s.rich) {
        const top = [...this.H.values()].sort((a, b) => b.cash - a.cash).slice(0, s.rich);
        for (const h of this.H.values()) if (!top.includes(h)) { const x = h.cash * 0.55; h.cash -= x; top[Math.floor(this.rng.next() * top.length)].cash += x; }
      }
      if (s.mint) for (const h of this.H.values()) { const x = h.cash * s.mint; h.cash += x; this.money.minted += x; }
      if (s.event) trigger(this, s.event);
    }
    if (sc && sc.goal) this.goal = { id: sc.id, held: 0, state: 'on', ends: this.day + (sc.years || 5) * YEAR };
    this.count(); this.tallyUp(); this.say('start', 1, `${this.P.size} people live on the Isle of Farthing`, 0);
  }

  say(type, sev, text, town, ref) {
    this.news.push({ d: this.day, t: type, s: sev, x: text, town, ref });
    if (this.news.length > 160) this.news.splice(0, this.news.length - 160);
  }

  clock() {
    const d = this.day % YEAR;
    this.season = Math.floor(d / SEASON_DAYS); this.seasonDay = d % SEASON_DAYS;
    const chill = x => Math.pow(0.5 - 0.5 * Math.cos((2 * Math.PI * (x - 45)) / YEAR), 1.6);
    this.cold = chill(d) * this.coldMul; this.coldSoon = Math.max(chill(d + 16), this.cold * 0.8);
  }

  freshDay() {
    this.day_ = {
      made: new Float64Array(NG), used: new Float64Array(NG), trade: new Float64Array(NG), value: 0, landed: 0, va: 0, service: 0, profit: 0,
      births: 0, deaths: 0, starved: 0, moves: 0,
    };
  }

  // One day.
  step(roll = true) { for (const _ of this.steps(roll)); }

  // The same day in slices, so a slow phone can spread it over several frames. Nothing outside may change the world between slices.
  *steps(roll = true) {
    this.day++;
    this.freshDay();
    for (let i = 0; i < this.flow.length; i++) this.flow[i] *= 0.97;
    fate(this, roll);
    this.clock();
    if (this.replot || this.day % 30 === 0) { plotRoutes(this); this.replot = false; }
    census(this);
    for (const f of this.F.values()) work(this, f);
    service(this);
    govern(this);
    jobs(this);
    yield;
    for (const h of this.H.values()) shop(this, h);
    oddJobs(this);
    yield;
    for (const f of this.F.values()) trade(this, f);
    merchants(this);
    yield;
    yards(this);
    for (const t of this.towns) for (let g = 0; g < NG; g++) clearMarket(this, t, g);
    settleYards(this);
    yield;
    for (const f of [...this.F.values()]) plan(this, f);
    merchantLives(this);
    yield;
    for (const h of this.H.values()) live(this, h);
    for (const h of [...this.H.values()]) if (this.H.has(h.id)) liveAndDie(this, h);
    if (this.day % 2 === 0) weddings(this);
    migrate(this);
    yield;
    found(this);
    this.settle();
    if (this.day % 5 === 0) this.regrow(5);
    this.count();
    this.tallyUp();
  }

  // Newcomers arrive when the island is doing well enough to be talked about, and short of hands. Barbers do not count as a shortage.
  settle() {
    if (this.day % 10 || this.day < 200) return;
    const s = this.stat, slack = this.towns.reduce((n, t) => n + t.slack * t.force, 0) / Math.max(1, this.towns.reduce((n, t) => n + t.force, 0));
    if (s.mood > 58 && slack < 0.07 && s.hungry < 0.03 && this.rng.chance(0.07)) trigger(this, 'ship');
  }

  regrow(days) {
    const r = (1.3 * days) / YEAR, t = this.trees, t0 = this.trees0;
    let moved = false;
    for (let k = 0; k < t.length; k++) if (t0[k] > 0 && t[k] < t0[k]) { t[k] = Math.min(t0[k], t[k] + r * (0.05 * t0[k] + t[k] * (1 - t[k] / t0[k]))); moved = true; }
    if (moved) this.dirty.trees = true;
    for (const q of this.towns) if (q.fishK) q.fish = Math.min(q.fishK, q.fish + ((1.5 * days) / YEAR) * q.fish * (1 - q.fish / q.fishK) + q.fishK * 0.0006 * days);
    for (const e of this.edges) e.traffic *= 0.94;
  }

  count() {
    let c = this.gov.cash;
    for (const y of this.gov.yards) c += y.cash;
    for (const h of this.H.values()) c += h.cash;
    for (const f of this.F.values()) c += f.cash;
    for (const m of this.M.values()) c += m.cash;
    this.supply = c;
  }

  basket(town) {
    let s = 0;
    for (const [g, q] of BASKET) s += q * (town ? town.mk[g].e5 : this.avg[g]);
    return s;
  }

  wealth(h) {
    let v = h.cash;
    for (const id of h.owns) { const f = this.F.get(id); if (f) { v += f.cash; for (let g = 0; g < NG; g++) if (f.inv[g] > 0) v += f.inv[g] * this.towns[f.town].mk[g].e30 * 0.8; } }
    for (const m of this.M.values()) if (m.owner === h.id) { v += m.cash; for (let g = 0; g < NG; g++) v += m.basis[g]; }
    return v;
  }

  tallyUp() {
    const st = this.stat, i = this.day % DAYS_KEPT;
    let pop = 0, mood = 0, hungry = 0, force = 0, jobless = 0, wage = 0;
    for (const t of this.towns) { t.pop = 0; t.homes = 0; t._m = 0; t._h = 0; }
    for (const h of this.H.values()) { const t = this.towns[h.town], n = h.mem.length; t.pop += n; t.homes++; t._m += h.mood * n; if (h.hunger > 25) t._h += n; }
    for (const t of this.towns) {
      const mk = t.mk, n = Math.max(1, t.pop);
      let free = 0; for (const u of t.lotUse) if (!u) free++;
      t.mood = t._m / n; t.hungry = t._h / n; t.room = clamp(0.2 + (free / t.lots.length) * 2.6, 0.2, 1);
      // Wild food by season. Drought hurts it, and so does a crowd of gleaners.
      t.wild = ([0.8, 1, 1.05, 0.55][this.season] * Math.sqrt(this.mul[S.farm] < 1 ? this.mul[S.farm] : 1)) / (1 + t.gleaned / (10 + t.pop * 0.12)); t.gleaned = 0;
      t.foodCost = Math.min(mk[G.bread].e5, mk[G.fish].dry > 5 ? Infinity : mk[G.fish].e5, (mk[G.grain].e5 / GOODS[G.grain].food) * 1.4);
      pop += t.pop; mood += t._m; hungry += t._h; force += t.force; jobless += t.jobless; wage += t.wage * t.force;
    }
    for (let g = 0; g < NG; g++) {
      let s = 0, c = 0;
      // A price counts for as long as people can buy at it. A town that runs out fades from the average, and back in when it sells again.
      for (const t of this.towns) { const m = t.mk[g]; m.wt += ((m.dry > 4 ? 0.05 : 1) - m.wt) * 0.08; const q = (t.pop + 5) * m.wt; s += m.see * q; c += q; }
      this.avg[g] = s / c; this.avgHist[g][i] = this.avg[g];
    }
    this.wage = force ? wage / force : this.wage;
    st.day = this.day - this.epoch;
    st.pop = pop; st.mood = mood / Math.max(1, pop); st.hungry = hungry / Math.max(1, pop);
    st.unemp = st.unemp === undefined ? jobless / Math.max(1, force) : st.unemp + (jobless / Math.max(1, force) - st.unemp) * 0.2;
    st.wage = this.wage; st.treasury = this.gov.cash; st.supply = this.supply; st.trade = st.trade === undefined ? this.day_.landed : st.trade + (this.day_.landed - st.trade) * 0.08;
    const gdp = this.day_.va + this.day_.service + this.gov.outWorks;
    st.gdp = st.gdp === undefined ? gdp : st.gdp + (gdp - st.gdp) * 0.12;
    const basket = this.basket();
    st.cpi = this.cpiBase ? (basket / this.cpiBase) * 100 : 100; st.real = this.wage / basket;
    const ago = this.recent.cpi[(this.day + DAYS_KEPT - YEAR) % DAYS_KEPT];
    st.inflation = this.day - this.epoch > YEAR && ago ? st.cpi / ago - 1 : null;
    if (this.day % 5 === 0 || st.gini === undefined) {
      const rows = [...this.H.values()].map(h => [this.wealth(h), h]).sort((a, b) => b[0] - a[0]);
      st.gini = gini(rows.map(r => r[0])); st.topWealth = rows.length ? rows[0][0] : 0;
      if (rows.length && this.day > this.epoch + 20 && this.epoch) {
        const top = rows[0][1];
        if (this.topId !== top.id && this.cool.rich !== undefined && this.day > this.cool.rich) { this.say('rich', 2, `The ${top.name} family of ${this.towns[top.town].name} is now the richest on the island`, top.town, top.id); this.cool.rich = this.day + 90; }
        if (this.cool.rich === undefined) this.cool.rich = this.day;
        this.topId = top.id;
      }
    }
    st.roadMin = this.edges.reduce((m, e) => (e.kind === 'road' ? Math.min(m, e.level) : m), 9);
    st.starvedTotal = this.tally.starved;
    this.fedDays = this.day_.starved ? 0 : this.fedDays + 1; st.fedDays = this.fedDays;
    for (const k of STATS) this.recent[k][i] = st[k] ?? 0;
    const H = this.hist;
    if ((this.day - this.epoch) % H.step === 0) {
      H.day.push(this.day - this.epoch); for (const k of STATS) H[k].push(+(st[k] ?? 0).toPrecision(5));
      if (H.day.length > 600) { for (const k of ['day', ...STATS]) H[k] = H[k].filter((_, q) => q % 2 === 0); H.step *= 2; }
    }
    if (this.epoch) { this.reporters(); this.judge(); }
  }

  // Newsworthy things nobody announced.
  reporters() {
    const d = this.day, cool = (k, n) => { if (this.cool[k] > d) return false; this.cool[k] = d + n; return true; };
    if (d % 5 === 0) for (let g = 0; g < NG; g++) {
      const old = this.avgHist[g][(d + DAYS_KEPT - 30) % DAYS_KEPT], r = old ? this.avg[g] / old : 1;
      if (r > 1.5 && cool('up' + g, 70)) this.say('up', 2, `${GOODS[g].name} ${GOODS[g].id === 'tools' ? 'cost' : 'costs'} ${Math.round((r - 1) * 100)}% more than a month ago`, undefined, g);
      else if (r < 0.64 && cool('dn' + g, 70)) this.say('down', 1, `${GOODS[g].name} ${GOODS[g].id === 'tools' ? 'are' : 'is'} ${Math.round((1 - r) * 100)}% cheaper than a month ago`, undefined, g);
    }
    for (const t of this.towns) {
      if (t.hungry > 0.2 && cool('hu' + t.id, 45)) this.say('hunger', 3, `One in ${Math.max(2, Math.round(1 / t.hungry))} people in ${t.name} is going hungry`, t.id);
      if (t.unemp > 0.24 && t.force > 12 && cool('un' + t.id, 80)) this.say('idle', 2, `${Math.round(t.unemp * 100)}% of workers in ${t.name} have no job`, t.id);
      if (t._crafts > 5 && cool('cr' + t.id, 1e6)) this.say('craft', 2, `${t.name} can afford its own barbers, fiddlers and storytellers`, t.id);
      if (t.fishK && t.fish < t.fishK * 0.28 && cool('fi' + t.id, 160)) this.say('fish', 2, `Nets are coming up light off ${t.name}. The waters are overfished`, t.id);
    }
    if (this.day_.starved && cool('st', 20)) this.say('starve', 3, 'Hunger has claimed a life on the island');
    const hundred = Math.floor(this.stat.pop / 100);
    if (this.cool.pop === undefined) this.cool.pop = hundred;
    if (hundred > this.cool.pop) { this.cool.pop = hundred; this.say('pop', 2, `The island is now home to ${hundred * 100} people`); }
    for (const m of MILESTONES) if (!this.done[m.id] && m.test(this.stat)) { this.done[m.id] = this.day - this.epoch; this.say('mark', 3, `${m.name}. ${m.text}`); }
  }

  judge() {
    const g = this.goal;
    if (!g || g.state !== 'on') return;
    const sc = SCENARIOS.find(s => s.id === g.id);
    if (!sc) { this.goal = null; return; }
    const v = this.stat[sc.goal.stat], ok = v !== null && v !== undefined && (sc.goal.below !== undefined ? v < sc.goal.below : v > sc.goal.above);
    const end = this.day >= g.ends;
    if (sc.goal.at === 'end') { if (!ok) g.state = 'lost'; else if (end) g.state = 'won'; }
    else if (sc.goal.hold) { g.held = ok ? g.held + 1 : 0; if (g.held >= sc.goal.hold) g.state = 'won'; else if (end) g.state = 'lost'; }
    else if (ok) g.state = 'won'; else if (end) g.state = 'lost';
    if (g.state !== 'on') this.say('goal', 3, g.state === 'won' ? `${sc.name}: you did it` : `${sc.name}: not this time`);
  }

  date(d = this.day) {
    const n = d - this.epoch + (this.epoch % YEAR), y = Math.floor(n / YEAR) + 1, k = ((d % YEAR) + YEAR) % YEAR;
    return { year: y, season: Math.floor(k / SEASON_DAYS), day: (k % SEASON_DAYS) + 1 };
  }

  // Coin in the world must equal coin that ever entered it. Tests lean on this.
  audit() { const m = this.money; return this.supply - (m.start + m.minted + m.landed - m.gone); }
}

export { FOODS, pay, smooth };
