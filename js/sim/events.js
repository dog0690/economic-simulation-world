// Fate: weather, sickness, gold and good ideas. Each runs on its own odds, and the player can call any of them.

import { EVENTS, EV, SECTORS, SCENARIOS, SEASON_DAYS, NS, S, G, YEAR, IDEAS, PUB } from './data.js';
import { newHousehold, newPerson, freeLot, note, takeLot, quit } from './people.js';
import { close, OPEN } from './firms.js';

export const active = (w, id) => w.events.find(e => e.id === EV[id]);

export function trigger(w, id, town = -1) {
  const E = EVENTS[EV[id]], rng = w.rng;
  if (!E) return false;
  if (E.days && w.events.some(e => e.id === EV[id])) return false;
  if (E.scope === 'town' && town < 0) {
    const pool = id === 'gold' ? w.towns.filter(t => t.sites[S.mine].length) : w.towns;
    town = rng.pick(pool.length ? pool : w.towns).id;
  }
  const t = town >= 0 ? w.towns[town] : null, where = t ? ` in ${t.name}` : '';
  if (E.days) w.events.push({ id: EV[id], town, left: E.days, of: E.days });
  if (E.sea || E.road) w.replot = true;
  switch (id) {
    case 'drought': w.say(id, 3, 'No rain in weeks. Farms are failing across the island'); break;
    case 'bumper': w.say(id, 2, 'The fields are heavy. Farmers expect a bumper harvest'); break;
    case 'storms': w.say(id, 3, 'Storms close in. Boats stay tied up and ships run late'); break;
    case 'freeze': w.say(id, 3, 'A deep freeze grips the island. Timber sells fast'); break;
    case 'bandits': w.say(id, 3, 'Bandits are working the roads. Merchants travel at their own risk'); break;
    case 'fair': w.say(id, 2, `The travelling fair sets up${where}`, town); break;
    case 'gold': w.say(id, 3, `Gold${where}! New coin is pouring out of the hill`, town); break;
    case 'plague': {
      const hs = [...w.H.values()].filter(h => h.town === town);
      rng.shuffle(hs).slice(0, Math.ceil(hs.length * 0.18)).forEach(h => { h.sick = 1; h.ill = 14; });
      w.say(id, 3, `Sickness breaks out${where}`, town); break;
    }
    case 'fire': {
      const hs = [...w.H.values()].filter(h => h.town === town && h.lot >= 0), fs = [...w.F.values()].filter(f => f.town === town && f.state === OPEN && SECTORS[f.sec].site === 'town');
      const at = [];
      rng.shuffle(hs).slice(0, 3 + rng.int(3)).forEach(h => {
        at.push([t.lots[h.lot].x, t.lots[h.lot].z]);
        for (const g of [G.cloth, G.timber, G.stone]) { w.day_.used[g] += h.inv[g] * 0.7; h.inv[g] *= 0.3; }
        h.home = Math.max(0, h.home - 2); freeLot(w, h); takeLot(w, h, h.town); note(w, h, 'Lost the house to the fire');
      });
      if (fs.length > 1) close(w, rng.pick(fs), 'burned to the ground');
      w.dirty.lots = true; w.fx.push({ t: 'fire', town, at }); if (w.fx.length > 6) w.fx.shift();
      w.say(id, 3, `Fire sweeps through ${t.name}`, town); break;
    }
    case 'ship': settlers(w, E.settlers); break;
    case 'idea': {
      const s = rng.int(NS); w.tech[s] *= 1 + E.tech;
      w.say(id, 2, `${SECTORS[s].name.replace('Sheep farm', 'Sheep farmer')}s learn ${IDEAS[SECTORS[s].id]}. Output rises 8% for good`); break;
    }
  }
  return true;
}

export function settlers(w, n) {
  const rng = w.rng;
  const open = w.towns.filter(t => t.lotUse.includes(0)).sort((a, b) => (b.dock ? 1 : 0) - (a.dock ? 1 : 0) || a.unemp - b.unemp);
  if (!open.length) return 0;
  let landed = 0;
  for (let i = 0; i < n; i++) {
    const t = open[Math.min(open.length - 1, rng.int(3))], purse = w.wage * rng.range(9, 22), h = newHousehold(w, t.id, purse);
    w.money.landed += purse;
    newPerson(w, h, rng.range(20, 38)); newPerson(w, h, rng.range(20, 38));
    for (let k = rng.int(3); k > 0; k--) newPerson(w, h, rng.range(1, 13));
    h.inv[G.bread] = 0; h.inc = w.wage; note(w, h, 'Stepped off the boat'); landed++;
  }
  w.dirty.lots = true; w.tally.landed += landed;
  w.say('ship', 2, `${landed} new famil${landed > 1 ? 'ies step' : 'y steps'} off the boat`, open[0].id);
  return landed;
}

// Called each morning: count down, apply effects, and roll for something new.
export function fate(w, roll = true) {
  w.mul.fill(1); w.seaMul = 1; w.roadMul = w.season === 3 ? 0.9 : 1; w.rob = 0;
  for (const t of w.towns) { t.fairMul = 1; t.spend = 1; t.moodAdd = 0; }
  let cold = 1;
  for (const e of w.events) {
    const E = EVENTS[e.id];
    for (const k in E.mul || {}) w.mul[S[k]] *= E.mul[k];
    if (E.sea) w.seaMul *= E.sea;
    if (E.road) w.roadMul *= E.road;
    if (E.cold) cold = E.cold;
    if (E.rob) w.rob = E.rob;
    if (E.fair) { const t = w.towns[e.town]; t.fairMul = 2.6; t.spend = 1.22; t.moodAdd = 9; }
    if (E.gold) {
      // New coin goes to whoever digs it up, then spreads through whatever they buy.
      const t = w.towns[e.town], x = (w.supply * 0.1) / E.days, hs = [...w.H.values()].filter(h => h.town === t.id);
      if (hs.length) { const lucky = w.rng.shuffle(hs).slice(0, 5); for (const h of lucky) { h.cash += x / lucky.length; h.earn += x / lucky.length; } w.money.minted += x; }
    }
    e.left--;
  }
  const over = w.events.filter(e => e.left <= 0);
  if (over.length) {
    w.events = w.events.filter(e => e.left > 0);
    for (const e of over) { const E = EVENTS[e.id]; if (E.kind === 'bad') w.say('over', 1, `The ${E.name.toLowerCase()} is over`, e.town < 0 ? undefined : e.town); }
    w.replot = true;
  }
  w.coldMul = cold;
  // Sickness burns out house by house, and rides along with neighbours.
  const sick = active(w, 'plague');
  let ill = 0;
  for (const h of w.H.values()) if (h.sick) {
    ill++;
    if (--h.ill <= 0) { h.sick = 0; h.immune = w.day + YEAR; }
    else if (sick && w.rng.chance(w.towns[h.town].built > PUB.well ? 0.065 : 0.085)) {
      const near = [...w.H.values()].filter(o => o.town === h.town && !o.sick && !(o.immune > w.day));
      if (near.length) { const o = w.rng.pick(near); o.sick = 1; o.ill = 14; }
    }
  }
  if (sick && w.rng.chance(0.03)) {
    const m = [...w.M.values()].find(q => q.st === 'sell'), hs = m && [...w.H.values()].filter(h => h.town === m.at && !h.sick && !(h.immune > w.day));
    if (hs && hs.length && !hs.some(h => h.sick)) { const o = w.rng.pick(hs); o.sick = 1; o.ill = 14; }
  }
  w.ill = ill;
  if (!roll || w.day < 200) return;
  // Some scenarios bring the same trouble back every year.
  const again = w.goal && SCENARIOS.find(s => s.id === w.scenario)?.every;
  if (again && w.day > w.epoch + YEAR / 2 && w.day % YEAR === again.season * SEASON_DAYS + 5) trigger(w, again.event);
  for (const E of EVENTS) {
    if (E.season && !E.season.includes(w.season)) continue;
    const share = E.season ? E.season.length / 4 : 1;
    if (w.rng.chance((E.odds * w.fateRate) / (YEAR * share))) {
      if (E.kind === 'bad' && w.events.filter(e => EVENTS[e.id].kind === 'bad').length >= 2) continue;
      trigger(w, E.id);
    }
  }
}

export { quit };
