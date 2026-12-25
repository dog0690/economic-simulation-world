// A close look at one thing: a town, a family, a workshop, a merchant, a public building.
// Each function returns { title, sub, color, body }, or null when the thing is gone.

import { GOODS, SECTORS, NG, PUBLIC } from '../sim/data.js';
import { age, foodDays } from '../sim/people.js';
import { el, live, list, watch, whole, price, coin, pct, plural, cap, and } from './dom.js';
import { icon, goodIcon } from './icons.js';
import { bars } from './charts.js';
import { roof, day, moodWord, HOMES, fullName, doing, crafts, load, errand, health } from './words.js';
import { dot, go, fact, meter } from './parts.js';
import { projectLine } from './pages.js';

const followBtn = (game, sel, name) => { const b = el('button.btn', { type: 'button', onclick: () => { const on = game.following?.id === sel.id && game.following.type === sel.type; game.follow(on ? null : sel); if (!on) { game.view.select(sel); if (game.view.rig.goal.dist > 34) game.view.rig.goal.dist = 26; } } }, el('span', { svg: icon('follow', 20) }), live(() => (game.following?.id === sel.id ? 'Stop following' : `Follow ${name}`))); watch(() => b.setAttribute('aria-pressed', game.following?.id === sel.id)); return b; };
const place = (w, id) => [dot(roof(w.towns[id])), w.towns[id].name];
const workRow = (ui, w, f) => el('button.row', { type: 'button', onclick: () => ui.look({ type: 'firm', id: f.id }, true) }, el('span', { svg: goodIcon(SECTORS[f.sec].makes) }), el('span.n', f.name, el('small', live(() => health(w, f)))), el('span.v', live(() => plural(f.crew.length, 'worker'))));

export const LOOK = {
  town(game, ui, { id }) {
    const w = game.world, t = w.towns[id];
    const firms = () => [...w.F.values()].filter(f => f.town === id).sort((a, b) => b.crew.length - a.crew.length || a.id - b.id);
    // What leaves less what arrives, by good.
    const trade = out => { const n = w.towns.length, L = []; for (let g = 0; g < NG; g++) { let q = 0; for (let o = 0; o < n; o++) q += w.flow[(g * n + id) * n + o] - w.flow[(g * n + o) * n + id]; if (!out) q = -q; if (q > 6) L.push([g, q]); } return L.sort((a, b) => b[1] - a[1]).slice(0, 4); };
    return {
      title: t.name, sub: [dot(roof(t)), t.label], color: roof(t), body: [
        el('div.facts', fact('People', () => whole(t.pop)), fact('Mood', () => moodWord(t.mood)), fact('Out of work', () => pct(t.unemp)), fact('Pay', () => `${price(t.wage)} f a day`), fact('A day of food', () => `${price(t.foodCost)} f`), fact('Going hungry', () => pct(t.hungry))),
        el('p', live(() => { const a = trade(true).map(([g]) => GOODS[g].name.toLowerCase()), b = trade(false).map(([g]) => GOODS[g].name.toLowerCase()); return a.length && b.length ? `Sells ${and(a)} to other towns and buys in ${and(b)}.` : a.length ? `Sells ${and(a)} to other towns.` : b.length ? `Buys in ${and(b)}.` : 'Trades next to nothing with other towns.'; })),
        el('p.quiet', live(() => (t.built ? `Has a ${and(PUBLIC.slice(0, t.built).map(p => p.name))}. ` : 'No public buildings yet. ') + (t.built < PUBLIC.length ? `Next in line: a ${PUBLIC[t.built].name}.` : 'It has everything.') + (n => (n > 1 ? ` ${n} people live by a trade of their own, as barbers, fiddlers and the like.` : ''))(crafts(w, id)))),
        el('h3', 'Prices against the island'), bars(() => GOODS.map((g, i) => { const r = t.mk[i].e5 / w.avg[i]; return { id: i, name: g.name, v: Math.min(2.4, r), text: price(t.mk[i].e5), on: r > 1.25, sub: r > 1.25 ? `${Math.round(r * 100 - 100)}% dearer` : r < 0.8 ? `${Math.round(100 - r * 100)}% cheaper` : '' }; }), { title: 'Prices here', pick: g => { ui.state.good = g; ui.state.town = id; ui.open('market'); } }),
        el('h3', 'Workshops'), list(el('div.rows'), () => firms().map(f => f.id), fid => workRow(ui, w, w.F.get(fid)), 'No workshops at all.'),
      ],
    };
  },

  home(game, ui, { id }) {
    const w = game.world, h = w.H.get(id); if (!h) return null;
    const cash = () => w.wealth(h), carts = () => [...w.M.values()].filter(m => m.owner === id);
    return {
      title: `The ${h.name} family`, sub: place(w, h.town), color: roof(w.towns[h.town]), body: [
        el('div.facts', fact('In the purse', () => coin(h.cash)), fact('Worth in all', () => coin(cash())), fact('Mood', () => moodWord(h.mood)), fact('Larder', () => { const d = foodDays(h); return d < 0.5 ? 'Bare' : plural(d, 'day'); }), fact('Earns', () => `${price(h.inc)} f a day`), fact('Home', () => (h.lot < 0 ? 'Homeless' : HOMES[h.home]))),
        el('p.quiet', live(() => [h.sick ? 'Someone is ill.' : '', h.hunger > 20 ? 'They are not getting enough to eat.' : '', h.cold > 20 ? 'The house is cold.' : '', h.home < 5 && h.pileS + h.pileT > 1 ? 'They are saving stone and timber to build on.' : ''].filter(Boolean).join(' '))),
        list(el('div.rows'), () => h.mem.map(p => { const q = w.P.get(p); return q ? [p, q.n, Math.floor(age(w, q)), doing(w, q), q.job ? price(q.wage) : ''] : [p, '', 0, '', '']; }), ([p, n, a, what, pay]) => el('button.row', { type: 'button', onclick: () => { const q = w.P.get(p), sel = q?.job === 2 ? { type: 'merchant', id: q.at } : { type: 'person', id: p }; if (sel.type === 'merchant') ui.look(sel, true); else { game.view.select(sel); game.follow(sel); game.view.rig.goal.dist = Math.min(game.view.rig.goal.dist, 24); ui.update(); } }, title: `Follow ${n}` }, el('span', { svg: icon('follow', 20) }), el('span.n', `${n}, ${a}`, el('small', cap(what))), pay ? el('span.v', `${pay} f a day`) : '')),
        list(el('div.rows'), () => h.owns.filter(f => w.F.has(f)), f => workRow(ui, w, w.F.get(f))), list(el('div.rows'), () => carts().map(m => m.id), m => el('button.row', { type: 'button', onclick: () => ui.look({ type: 'merchant', id: m }, true) }, el('span.n', live(() => { const q = w.M.get(m); return q ? `${q.name}, on the road` : 'Gone'; })), el('b', live(() => coin(w.M.get(m)?.cash || 0))))),
        el('div.act', el('button.btn', { type: 'button', onclick: () => { game.act(q => { const x = Math.min(q.gov.cash, 5 * q.wage); q.gov.cash -= x; h.cash += x; h.log.push([q.day, `A gift of ${Math.round(x)} f from the treasury`]); if (h.log.length > 7) h.log.shift(); }); ui.update(); } }, 'Give them a week of pay')),
        el('h3', 'What has happened to them'), list(el('ul.log'), () => h.log.slice().reverse(), ([d, t]) => el('li', el('span', day(w, d)), t), 'Nothing worth telling yet.'),
      ],
    };
  },

  firm(game, ui, { id }) {
    const w = game.world, f = w.F.get(id); if (!f) return null; const s = SECTORS[f.sec], t = w.towns[f.town], g = s.makes;
    return {
      title: f.name, sub: place(w, f.town), color: roof(t), body: [
        el('p.lead', live(() => `${health(w, f)}.`)),
        el('div.facts', fact('Workers', () => `${f.crew.length} of ${s.cap}`), fact('Pay', () => `${price(f.wage)} f a day`), fact('In the till', () => coin(f.cash)), fact('Makes', () => `${whole(f.made)} a day`), fact('Sells', () => `${whole(f.sales)} a day`), fact(() => (f.profit < 0 ? 'Loses' : 'Earns'), () => `${coin(Math.abs(f.profit))} a day`)),
        el('p', 'Owned by ', w.H.has(f.owner) ? go(ui, 'home', f.owner, `the ${w.H.get(f.owner).name} family`) : 'the town', '.'),
        el('h3', 'In store'), bars(() => [[g, 'made here'], ...s.uses.map(([i]) => [i, 'used up'])].map(([i, sub]) => ({ id: i, name: GOODS[i].name, v: f.inv[i], text: whole(f.inv[i]), sub })), { title: 'Stock', pick: i => { ui.state.good = i; ui.state.town = f.town; ui.open('market'); } }),
        el('h3', 'On the crew'), list(el('div.rows'), () => f.crew.map(p => { const q = w.P.get(p); return q ? [p, fullName(w, q), Math.floor(age(w, q)), Math.round(q.sk[f.sec] * 10)] : [p, '', 0, 0]; }), ([p, n, a, k]) => el('button.row', { type: 'button', onclick: () => ui.look({ type: 'home', id: w.P.get(p)?.hh }, true) }, el('span.n', `${n}, ${a}`, el('small', k > 7 ? 'Master of the trade' : k > 4 ? 'Knows the trade' : k > 1 ? 'Learning' : 'New to it'))), 'Nobody works here right now.'),
      ],
    };
  },

  merchant(game, ui, { id }) {
    const w = game.world, m = w.M.get(id); if (!m) return null; const h = () => w.H.get(m.owner);
    return {
      title: m.name, sub: ['Merchant'], color: '#c9851a', body: [
        el('p.lead', live(() => `${errand(w, m)}.`)), el('div.act', followBtn(game, { type: 'merchant', id }, 'the cart')),
        el('div.facts', fact('Purse', () => coin(m.cash)), fact('Trips made', () => whole(m.trips)), fact('Cart holds', () => whole(m.cap))),
        el('h3', 'On board'), list(el('div.rows'), () => load(m).map(([q, g]) => [g, whole(q), coin(m.basis[g] / Math.max(0.01, q)), m.st === 'go' ? coin(w.towns[m.to].mk[g].e5) : coin(w.towns[m.at].mk[g].e5)]), ([g, q, cost, there]) => el('div.row', el('span', { svg: goodIcon(g) }), el('span.n', `${q} ${GOODS[g].name.toLowerCase()}`, el('small', `Bought at ${cost}, fetches ${there} ${m.st === 'go' ? 'there' : 'here'}`))), 'The cart is empty.'),
        el('p', 'Belongs to ', h() ? go(ui, 'home', m.owner, `the ${h().name} family`) : 'nobody', live(() => (h() ? ` of ${w.towns[h().town].name}.` : '.'))),
      ],
    };
  },

  public(game, ui, { id, town }) { const w = game.world, t = w.towns[town], p = PUBLIC[id]; if (!p || !t) return null; return { title: cap(p.name), sub: place(w, town), color: roof(t), body: [el('p.lead', p.text), el('p', `Put up by the public works crew with ${p.stone} stone and ${p.timber} timber.`), el('div.act', el('button.btn', { type: 'button', onclick: () => ui.look({ type: 'town', id: town }) }, `More about ${t.name}`))] }; },
  project(game, ui) { const w = game.world; if (!w.gov.project) return null; return { title: 'Building site', sub: ['Public works'], color: '#cc4224', body: [el('p.lead', live(() => projectLine(w))), meter(() => { const q = w.gov.project; return q ? q.done / q.need : 1; }, 'Building progress'), el('p', live(() => `${plural(w.worksCrew, 'person', 'people')} on the crew, paid by the treasury.`)), el('div.act', el('button.btn', { type: 'button', onclick: () => ui.open('treasury') }, 'Go to the treasury'))] }; },
};
LOOK.person = (game, ui, { id }) => { const p = game.world.P.get(id); if (!p) return null; const page = LOOK.home(game, ui, { id: p.hh }); if (!page) return null; page.body.unshift(el('p.lead', live(() => { const q = game.world.P.get(id); return q ? `${q.n}, ${Math.floor(age(game.world, q))}, ${doing(game.world, q)}.` : `${p.n} has died.`; })), el('div.act', followBtn(game, { type: 'person', id }, p.n))); return page; };
