// Plain words for what the simulation knows.

import { GOODS, SECTORS, SEASONS, NG, PUBLIC, EVENTS, SEASON_DAYS, TOWN_KINDS } from '../sim/data.js';
import { JOB, age, ADULT, OLD } from '../sim/people.js';
import { edgeSpeed } from '../sim/merchants.js';
import { and, whole, short, plural, pct } from './dom.js';

export const roof = t => TOWN_KINDS.find(k => k.id === t.kind).color;
export const day = (w, d = w.day) => { if (d < w.epoch) return 'Before you came'; const t = w.date(d); return `${SEASONS[t.season]} ${t.day}, year ${t.year}`; };
export const month = (w, d) => { const t = w.date(d); return d < w.epoch ? 'Before you came' : `${SEASONS[t.season]}, year ${t.year}`; };
export const left = n => (n >= SEASON_DAYS * 2 ? `${Math.round(n / SEASON_DAYS)} seasons left` : `${plural(n, 'day')} left`);
export const moodWord = m => (m >= 67 ? 'Cheerful' : m >= 56 ? 'Content' : m >= 45 ? 'Getting by' : m >= 33 ? 'Unhappy' : 'Miserable');
export const HOMES = ['One-room hut', 'Cottage', 'House', 'Good house', 'Large house', 'Manor'];
export const TRADES = ['Farms', 'Fisheries', 'Lumber camps', 'Sheep farms', 'Mines', 'Quarries', 'Bakeries', 'Weavers', 'Smithies', 'Breweries'];
export const tradeName = s => TRADES[s] || `${SECTORS[s].name}s`;

const CRAFTS = ['barber', 'fiddler', 'tinker', 'storyteller', 'midwife', 'knife grinder', 'gardener', 'chimney sweep', 'letter writer', 'launderer', 'dancing teacher', 'ratcatcher'];
export const crafts = (w, town) => { let n = 0; for (const p of w.P.values()) if (p.job === JOB.trade && w.H.get(p.hh)?.town === town) n++; return n; };

export const fullName = (w, p) => `${p.n} ${w.H.get(p.hh)?.name || ''}`.trim();
export function doing(w, p) {
  const h = w.H.get(p.hh), a = age(w, p), f = p.job === JOB.firm ? w.F.get(p.at) : null;
  if (f) return `${SECTORS[f.sec].worker} at ${f.name}`; if (p.job === JOB.merchant) return 'merchant'; if (p.job === JOB.works) return 'on the public works crew'; if (p.job === JOB.trade) return CRAFTS[p.id % CRAFTS.length];
  if (p.job === JOB.service) { const b = w.H.get(p.at); return b ? `keeps house for the ${b.name} family` : 'housekeeper'; }
  if (a < 4) return 'toddler'; if (a < ADULT) return 'child'; if (a >= OLD) return 'retired';
  const own = h && h.owns.length && h.mem.find(id => { const q = w.P.get(id), b = age(w, q); return !q.job && b >= ADULT && b < OLD; }) === p.id ? w.F.get(h.owns[0]) : null; return own ? `runs ${own.name}` : 'looking for work';
}
export const load = m => { const L = []; for (let g = 0; g < NG; g++) if (m.inv[g] >= 0.5) L.push([m.inv[g], g]); return L.sort((a, b) => b[0] - a[0]); };
export const cargo = m => { const L = load(m); return L.length ? and(L.map(([q, g]) => `${whole(q)} ${GOODS[g].name.toLowerCase()}`)) : 'nothing'; };
export function daysTo(w, m) { let n = 0; for (let i = m.leg; i < m.route.length; i++) { const e = w.edges[m.route[i].edge]; n += (e.len - (i === m.leg ? m.d : 0)) / edgeSpeed(w, e); } return Math.max(1, Math.ceil(n)); }
export function errand(w, m) {
  const t = w.towns[m.at];
  if (m.st === 'go') return `On the way to ${w.towns[m.to].name}${m.aim?.items?.length ? ` to buy ${and(m.aim.items.map(i => GOODS[i.g].name.toLowerCase()))}` : ''}, ${plural(daysTo(w, m), 'day')} to go`;
  if (m.st === 'buy' && m.plan) return `Buying ${and(m.plan.items.map(i => GOODS[i.g].name.toLowerCase()))} in ${t.name} to sell in ${w.towns[m.plan.to].name}`;
  return m.st === 'sell' ? `Selling in ${t.name}` : `Looking for a trade worth making in ${t.name}`;
}
export function health(w, f) {
  const s = SECTORS[f.sec], L = f.crew.length;
  if (f.state === 0) { const need = s.build.filter(([g, n]) => f.inv[g] < n - 0.05).map(([g]) => GOODS[g].name.toLowerCase()); return `Being built${need.length ? `, waiting for ${and(need)}` : ''}`; }
  if (f.state === 2) return 'Closed for good, selling what is left';
  const dry = s.uses.filter(([g, n]) => f.inv[g] < n * Math.max(0.3, f.y) * Math.max(1, L) * 0.5).map(([g]) => GOODS[g].name.toLowerCase());
  if (dry.length) return `Short of ${and(dry)}`; if (L < f.want) return 'Hiring'; if (f.margin < -0.1) return 'Losing money'; if (f.stock > 1.8) return 'Stock is piling up'; return f.margin > 0.15 ? 'Doing well' : 'Ticking over';
}
export const stars = n => PUBLIC.slice(0, n).map(p => p.name);

export function headline(w) {
  const s = w.stat, out = [`${whole(s.pop)} people share ${short(s.supply)} farthings.`], c = Math.round(s.cpi - 100), yr = s.inflation;
  out.push(yr !== null && yr !== undefined ? (Math.abs(yr) < 0.015 ? 'Prices have barely moved in a year.' : `Prices have ${yr > 0 ? 'risen' : 'fallen'} ${pct(Math.abs(yr))} in a year.`) : Math.abs(c) < 2 ? 'Prices are where they were when you arrived.' : `Prices are ${Math.abs(c)}% ${c > 0 ? 'higher' : 'lower'} than when you arrived.`);
  out.push(s.unemp < 0.02 ? 'Nearly everyone who wants work has it.' : `One worker in ${Math.round(1 / s.unemp)} has no job.`); if (s.hungry > 0.03) out.push(`One person in ${Math.max(2, Math.round(1 / s.hungry))} is going hungry.`); return out.join(' ');
}
export function eventLine(w, e) { const E = EVENTS[e.id]; return `${E.name}${e.town >= 0 ? ` in ${w.towns[e.town].name}` : ''}`; }

// What the pointer is over, in a few words: [title, detail].
export function describe(w, s) {
  if (s.type === 'person') { const p = w.P.get(s.id); return p ? [fullName(w, p), doing(w, p)] : null; }
  if (s.type === 'merchant') { const m = w.M.get(s.id); return m ? [m.name, m.st === 'go' ? `${errand(w, m)}, carrying ${cargo(m)}` : errand(w, m)] : null; }
  if (s.type === 'firm') { const f = w.F.get(s.id); return f ? [f.name, `${f.state === 1 ? `${plural(f.crew.length, 'worker')}. ` : ''}${health(w, f)}`] : null; }
  if (s.type === 'home') { const h = w.H.get(s.id); return h ? [`The ${h.name} family`, `${HOMES[h.home]}, ${plural(h.mem.length, 'person', 'people')}`] : null; }
  if (s.type === 'town') { const t = w.towns[s.id]; return [t.name, `${t.label}, ${whole(t.pop)} people`]; }
  if (s.type === 'public') { const p = PUBLIC[s.id], t = w.towns[s.town]; return p ? [`${t ? `${t.name} ` : ''}${p.name}`, p.text] : null; }
  if (s.type === 'project') return ['Building site', 'The public works crew is busy here']; return null;
}
// Change against 30 days ago, in percent.
export const drift = (w, a) => { const now = a[w.day % a.length], old = a[(w.day - 30 + a.length * 9) % a.length]; return old > 0 ? (now / old - 1) * 100 : 0; };
export const moving = p => (Math.abs(p) < 1.5 ? 'flat' : p > 0 ? 'up' : 'down');
