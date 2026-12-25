// The six pages behind the tabs. Each is a function that builds its content once; live parts refresh themselves.

import { GOODS, SECTORS, NS, MAKER, EVENTS, EV, SEASONS, MILESTONES, PUBLIC } from '../sim/data.js';
import { trigger } from '../sim/events.js';
import { mintNow, giveOut } from '../sim/government.js';
import { DAYS_KEPT } from '../sim/market.js';
import { el, live, watch, list, show, whole, price, coin, pct, plural, and } from './dom.js';
import { goodIcon, icon } from './icons.js';
import { lineChart, candles, crossing, bars } from './charts.js';
import { roof, day, month, left, moodWord, tradeName, headline, health } from './words.js';
import { dot, go, change, townRow, seg, tags, meter, goalCard, pressed } from './parts.js';
import { keepSettings, settings } from '../store.js';

export const MEASURES = [
  { id: 'pop', name: 'People', fmt: whole, text: 'Everyone living on the island.' },
  { id: 'gdp', name: 'Output', fmt: coin, text: 'The value everyone adds in a day: goods made, less what went into them, plus services and public works.' },
  { id: 'cpi', name: 'Prices', fmt: whole, text: 'What a typical basket of food, fuel, cloth and ale costs. 100 is the day you arrived.' },
  { id: 'wage', name: 'Pay', fmt: x => `${price(x)} f`, text: 'Average pay for a day of work.' },
  { id: 'real', name: 'Buying power', fmt: x => x.toFixed(1), text: 'How many of those baskets a day of work pays for. This is what being better off means.' },
  { id: 'unemp', name: 'Out of work', fmt: x => pct(x, x < 0.1 ? 1 : 0), text: 'Share of working-age adults looking for a job.' },
  { id: 'gini', name: 'Wealth gap', fmt: x => whole(x * 100), text: '0 means every family owns the same. 100 means one family owns it all.' },
  { id: 'mood', name: 'Mood', fmt: whole, text: 'How people feel, out of 100. Food, warmth, work and ale all count.' },
  { id: 'hungry', name: 'Going hungry', fmt: x => pct(x, x < 0.1 ? 1 : 0), text: 'Share of people who have missed enough meals to suffer for it.' },
  { id: 'trade', name: 'Trade', fmt: coin, text: 'Value of the goods merchants bring into towns in a day.' },
  { id: 'treasury', name: 'Treasury', fmt: coin, text: 'Coin the treasury holds.' },
  { id: 'supply', name: 'All coin', fmt: coin, text: 'Every farthing there is, in purses, tills, carts and the treasury.' },
];
const goalMark = (g, id) => (g.world.goal && g.scenario.goal?.stat === id ? g.scenario.goal.below : null);

export function island(game, ui) {
  const w = game.world, st = ui.state, m = () => MEASURES.find(q => q.id === st.measure) || MEASURES[0]; st.measure ||= 'pop';
  const swap = el('div'), draw = () => { const q = m(); return [el('div.line', el('span.big', live(() => q.fmt(w.stat[q.id] ?? 0))), el('span.quiet', live(() => day(w)))), lineChart({ label: `${q.name} over time`, fmt: q.fmt, when: d => month(w, w.epoch + d), data: () => ({ x: [...w.hist.day, w.day - w.epoch], y: [...w.hist[q.id], w.stat[q.id] ?? 0] }), zero: ['pop', 'gdp', 'treasury', 'supply', 'trade'].includes(q.id), mark: () => goalMark(game, q.id) }), el('p.hint', q.text)]; };
  ui.part(swap, draw);
  return [
    goalCard(game), el('p.lead', live(() => headline(w))),
    swap, tags('Measure', MEASURES.map(q => [q.id, q.name]), () => st.measure, v => { st.measure = v; ui.part(swap, draw); ui.update(); }),
    el('h3', 'Towns'), list(el('div.rows'), () => w.towns.map(t => [t.id, whole(t.pop), moodWord(t.mood), pct(t.unemp), Math.round(t.hungry * 20)]), ([id, pop, mood, idle, hungry]) => townRow(ui, w.towns[id], pop, `${mood}, ${idle} out of work${hungry > 1 ? ', going hungry' : ''}`)),
    el('h3', 'Who works where'), bars(() => trades(w), { title: 'Workers by trade', pick: s => { ui.state.good = SECTORS[s].makes; ui.open('market'); } }),
    el('h3', 'Milestones'), list(el('div.rows'), () => MILESTONES.map(q => [q.id, w.done[q.id] === undefined ? -1 : w.done[q.id]]), ([id, d]) => { const q = MILESTONES.find(x => x.id === id); return el(d < 0 ? 'div.row' : 'div.row.done', el('span', { svg: icon(d < 0 ? 'star' : 'check') }), el('span.n', q.name, el('small', d < 0 ? q.text : `Reached in ${month(w, w.epoch + d).toLowerCase()}`))); }),
  ];
}
function trades(w) { const n = Array(NS).fill(0), c = Array(NS).fill(0); for (const f of w.F.values()) if (f.state === 1) { n[f.sec] += f.crew.length; c[f.sec]++; } return n.map((v, s) => ({ id: s, name: tradeName(s), v, text: whole(v), n: c[s] })).sort((a, b) => b.v - a.v); }

// --- Market ---
export function priceDays(w, mk, group = 6) {
  const out = [], first = Math.max(1, w.day - DAYS_KEPT + 2);
  for (let a = Math.ceil(first / group) * group; a <= w.day; a += group) { let lo = Infinity, hi = 0, v = 0, n = 0, o = 0, c = 0; for (let d = a; d < a + group && d <= w.day; d++) { const p = mk.ph[d % DAYS_KEPT]; if (!n) o = d > first ? mk.ph[(d - 1) % DAYS_KEPT] : p; lo = Math.min(lo, p, o); hi = Math.max(hi, p, o); c = p; v += mk.vh[d % DAYS_KEPT]; n++; } out.push({ d: a, o, c, lo, hi, v: v / n }); }
  return out;
}
// What the arrows on the map show, in words. The flow of a good fades by 3% a day, so its sum is about a month's worth.
const lanes = (game, g) => {
  const w = game.world, n = w.towns.length, rows = el('div.rows'), box = el('div', el('p.hint', 'Carried from town to town in the past month'), rows);
  list(rows, () => { const out = []; if (game.lens === g()) for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const q = Math.round(w.flow[(g() * n + a) * n + b] * 0.9); if (q > 0) out.push([a, b, q]); } return out.sort((x, y) => y[2] - x[2]).slice(0, 8); }, ([a, b, q]) => el('div.row', dot(roof(w.towns[a])), el('span.n', `${w.towns[a].name} to ${w.towns[b].name}`), el('b', whole(q))), 'Nothing to speak of. Each town makes do with its own.');
  watch(() => show(box, game.lens === g())); return box;
};

export function market(game, ui) {
  const w = game.world, st = ui.state; st.good ??= 6; st.town ??= 0; const g = () => st.good, t = () => w.towns[st.town], mk = () => t().mk[g()], unit = () => GOODS[g()].unit, many = () => (unit() === 'loaf' ? 'loave' : unit());
  const part = el('div'), draw = () => {
    const G = GOODS[g()], M = mk(), s = SECTORS[MAKER[g()]], made = () => makers(w, g());
    return [
      el('h3', `${G.name} by town`), el('p.quiet', live(() => gapLine(w, g()))),
      bars(() => w.towns.map(q => ({ id: q.id, name: q.name, v: q.mk[g()].e5, text: price(q.mk[g()].e5), on: q.id === st.town, dot: roof(q), sub: q.mk[g()].dry > 6 ? 'none for sale' : '' })), { title: 'Price by town', pick: id => { st.town = id; ui.part(part, draw); ui.update(); } }),
      el('div.act', pressed(el('button.btn', { type: 'button', onclick: () => game.trade(game.lens === g() ? undefined : g()) }, el('span', { svg: icon('eye', 20) }), 'Show where it goes'), () => game.lens === g())), lanes(game, g),
      el('h3', `Price in ${t().name}`), el('div.line', el('span.big', live(() => price(M.p)), ' ', el('small', `f a ${unit()}`)), change(() => w, () => M.ph)),
      candles({ label: `${G.name} prices in ${t().name}`, data: () => priceDays(w, M), when: d => month(w, d) }), el('p.hint', 'Each candle covers six days. Red ones closed dearer, blue ones cheaper. The grey columns show how much was sold.'),
      el('h3', `Today at the stalls in ${t().name}`), crossing({ label: `Bids and offers for ${G.name.toLowerCase()}`, book: () => M.book, unit: many() }),
      el('p.hint', live(() => (M.q > 0.05 ? `${plural(M.q, unit(), `${many()}s`)} sold at ${price(M.p)} f, where the two lines cross.` : `No ${G.name.toLowerCase()} changed hands today.`), ''), ' These are the real bids and offers of the day, highest bidder and cheapest seller first.'),
      el('h3', 'Where it comes from'), el('p', live(() => `${plural(made().n, s.name.toLowerCase(), tradeName(MAKER[g()]).toLowerCase())} with ${plural(made().hands, 'worker')} ${made().n === 1 ? 'makes' : 'make'} it${s.uses.length ? ` from ${and(s.uses.map(([i]) => GOODS[i].name.toLowerCase()))}` : ''}.`)),
      list(el('div.rows'), () => made().rows, ([id, name, town, hands, how]) => el('button.row', { type: 'button', onclick: () => ui.look({ type: 'firm', id }, true) }, dot(roof(w.towns[town])), el('span.n', name, el('small', `${w.towns[town].name}. ${how}`)), el('span.v', plural(hands, 'worker'))), 'Nobody makes it at the moment.'),
    ];
  }; ui.part(part, draw);
  return [el('div.goods', GOODS.map((q, i) => pressed(el('button', { type: 'button', onclick: () => { st.good = i; if (game.lens !== undefined) game.trade(i); ui.part(part, draw); ui.update(); } }, el('span', { svg: goodIcon(i, 26) }), q.name, el('b', live(() => price(w.avg[i])))), () => g() === i))), part];
}
function makers(w, g) { let n = 0, hands = 0; const rows = []; for (const f of w.F.values()) if (f.sec === MAKER[g]) { if (f.state === 1) { n++; hands += f.crew.length; } rows.push([f.id, f.name, f.town, f.crew.length, health(w, f)]); } rows.sort((a, b) => b[3] - a[3]); return { n, hands, rows: rows.slice(0, 8) }; }
function gapLine(w, g) { const T = w.towns.filter(t => t.mk[g].dry <= 6).sort((a, b) => a.mk[g].e5 - b.mk[g].e5); if (T.length < 2) return 'Hardly anyone is selling it.'; const a = T[0], b = T[T.length - 1], r = b.mk[g].e5 / a.mk[g].e5 - 1; return r < 0.12 ? 'It costs about the same everywhere, so there is little point in carting it around.' : `Cheapest in ${a.name}. ${b.name} pays ${Math.round(r * 100)}% more, which is what sends merchants there.`; }

// --- People ---
export function people(game, ui) {
  const w = game.world, st = ui.state, rich = () => [...w.H.values()].map(h => [h, w.wealth(h)]).sort((a, b) => b[1] - a[1]);
  let R = rich(), at = w.day; const top = () => { if (at !== w.day) { R = rich(); at = w.day; } return R; };
  const share = () => { const r = top(), sum = r.reduce((s, x) => s + Math.max(0, x[1]), 0) || 1, n = r.length, cut = (a, b) => r.slice(Math.floor(n * a), Math.floor(n * b)).reduce((s, x) => s + Math.max(0, x[1]), 0) / sum; return [cut(0, 0.1), cut(0.1, 0.5), cut(0.5, 1)]; };
  const PART = [['Richest tenth', '#0b5472', '#fff'], ['Next four tenths', '#0f7aab', '#fff'], ['Poorer half', '#86cbe8', '#0f3340']], split = el('div.split', { role: 'img' }, PART.map(([, c, k]) => el('i', { style: { background: c, color: k } })));
  watch(() => { const s = share(); s.forEach((v, i) => { split.children[i].style.flex = `${Math.max(0.01, v)} 0 0`; split.children[i].textContent = v > 0.13 ? pct(v) : ''; split.children[i].title = `${PART[i][0]}: ${pct(v)}`; }); split.setAttribute('aria-label', PART.map(([n], i) => `${n} ${pct(s[i])}`).join(', ')); });
  const found = el('div.rows'), box = el('input#find', { type: 'search', placeholder: 'Find a family or a first name', 'aria-label': 'Find a family or a first name', value: st.find || '', autocomplete: 'off', oninput: () => { st.find = box.value; hunt(); } });
  const row = (h, v, sub) => el('button.row', { type: 'button', onclick: () => ui.look({ type: 'home', id: h.id }, true) }, dot(roof(w.towns[h.town])), el('span.n', `The ${h.name} family`, el('small', sub)), el('b', v));
  const hunt = () => { const q = box.value.trim().toLowerCase(), out = []; if (q.length > 1) for (const h of w.H.values()) { const p = h.mem.map(id => w.P.get(id)).find(x => x.n.toLowerCase().startsWith(q)); if (h.name.toLowerCase().startsWith(q) || p) out.push(row(h, coin(w.wealth(h)), p && !h.name.toLowerCase().startsWith(q) ? `${p.n} lives here, in ${w.towns[h.town].name}` : `${w.towns[h.town].name}, ${plural(h.mem.length, 'person', 'people')}`)); if (out.length > 9) break; } found.replaceChildren(...(q.length > 1 && !out.length ? [el('p.quiet', 'Nobody by that name lives here.')] : out)); }; hunt();
  const owns = h => { const f = h.owns.map(id => w.F.get(id)).filter(Boolean); return f.length ? `Owns ${and(f.map(x => SECTORS[x.sec].name.toLowerCase()).map(n => `a ${n}`))} in ${w.towns[h.town].name}` : `Lives in ${w.towns[h.town].name}`; };
  return [
    box, found, el('div.act', el('button.btn', { type: 'button', onclick: () => { const H = [...w.H.values()].filter(h => h.lot >= 0); ui.look({ type: 'home', id: H[Math.floor(Math.random() * H.length)].id }, true); } }, el('span', { svg: icon('dice', 20) }), 'Meet someone')),
    el('h3', 'Who owns the island'), split, el('div.keys', PART.map(([n, c], i) => el('span', el('i', { style: { background: c } }), n, el('span.quiet', live(() => pct(share()[i])))))), el('p.hint', live(() => `The richest tenth is ${plural(Math.floor(top().length * 0.1), 'family', 'families')}. Wealth counts coin, workshops and loaded carts.`)),
    el('h3', 'Richest families'), list(el('div.rows'), () => top().slice(0, 7).map(([h, v]) => [h.id, coin(v), owns(h)]), ([id, v, s]) => row(w.H.get(id), v, s)),
    el('h3', 'Having a hard time'), list(el('div.rows'), () => [...w.H.values()].filter(h => h.mood < 45).sort((a, b) => a.mood - b.mood).slice(0, 5).map(h => [h.id, coin(h.cash), h.sick ? 'Someone is ill' : h.hunger > 20 ? 'Going hungry' : h.cold > 20 ? 'Cold, and out of firewood' : h.lot < 0 ? 'No house to live in' : 'Low on money and cheer']), ([id, v, s]) => row(w.H.get(id), v, `${s}, ${w.towns[w.H.get(id).town].name}`), 'Nobody is in real trouble right now.'),
  ];
}

// --- Treasury ---
const none = (f, word) => x => (x > 0 ? f(x) : word), LEVERS = [
  { k: 'incomeTax', name: 'Income tax', max: 0.5, step: 0.01, fmt: pct, text: 'Taken from every wage and profit. Fills the treasury and sours the mood.' },
  { k: 'salesTax', name: 'Sales tax', max: 0.25, step: 0.01, fmt: pct, text: 'Added to every purchase. Buyers offer less, so part of it comes out of the sellers.' },
  { k: 'toll', name: 'Town gate toll', max: 0.3, step: 0.01, fmt: pct, text: 'A cut of every load that enters a town. High tolls keep merchants at home.' },
  { k: 'relief', name: 'Poor relief', max: 1.5, step: 0.05, fmt: pct, text: 'Coin for families who cannot pay for food. 100% covers a full day of meals.' },
  { k: 'works', name: 'Public works', max: 1, step: 0.05, fmt: pct, text: 'Hires idle hands to pave roads and put up wells, schools and bathhouses.' },
  { k: 'reserve', name: 'Reserve', max: 0.6, step: 0.01, fmt: pct, text: 'Share of all coin the treasury keeps. Whatever comes in above that is handed back to everyone.' },
  { k: 'mint', name: 'New coin each year', max: 0.5, step: 0.01, fmt: pct, text: 'More coin chasing the same goods means higher prices, once it has been spent a few times.' },
  { k: 'breadCap', name: 'Highest price for bread', max: 8, step: 0.1, fmt: none(x => `${x.toFixed(1)} f`, 'No limit'), text: 'Bakers may not charge more. Set it too low and the shelves go bare.' },
  { k: 'minWage', name: 'Lowest legal pay', max: 20, step: 0.5, fmt: none(x => `${x.toFixed(1)} f`, 'No limit'), text: 'Nobody may be paid less for a day. Set it too high and workshops let people go.' },
], BOOKS = [['inIncome', 'Income tax'], ['inSales', 'Sales tax'], ['inToll', 'Tolls'], ['minted', 'New coin'], ['outRelief', 'Poor relief'], ['outWorks', 'Public works'], ['outSubsidy', 'Subsidies'], ['outShare', 'Handed back']];
export function treasury(game, ui) {
  const w = game.world, P = w.policy, set = (k, v) => { game.act(() => { P[k] = v; }); ui.update(); };
  const slide = ({ k, name, min = 0, max, step, fmt, text }) => { const id = `lever-${k}`, out = el('output', { htmlFor: id }), r = el('input', { type: 'range', id, min, max, step, value: P[k], oninput: () => { set(k, +r.value); } }); watch(() => { if (document.activeElement !== r && +r.value !== P[k]) r.value = P[k]; r.style.setProperty('--at', `${((r.value - min) / (max - min)) * 100}%`); out.textContent = fmt(P[k]); r.setAttribute('aria-valuetext', out.textContent); }); return el('div.lever', el('label', { htmlFor: id }, name, out), r, el('p.hint', text)); };
  const flow = (from, to) => () => BOOKS.slice(from, to).map(([k, name]) => ({ id: k, name, v: game.books[k] || 0, text: coin(game.books[k] || 0) }));
  const site = () => w.gov.project, sum = (a, b) => BOOKS.slice(a, b).reduce((s, [k]) => s + (game.books[k] || 0), 0);
  const pick = el('select#lever-subsidy', { 'aria-label': 'Trade to subsidise', onchange: () => set('subsidy', +pick.value) }, el('option', { value: -1 }, 'No subsidy'), SECTORS.map((s, i) => el('option', { value: i }, tradeName(i)))); watch(() => { if (document.activeElement !== pick) pick.value = P.subsidy; });
  const extra = slide({ k: 'subsidyRate', name: 'Subsidy', max: 1, step: 0.05, fmt: pct, text: 'Paid by the treasury on top of what each sale brings in.' }); watch(() => show(extra, P.subsidy >= 0));
  return [
    el('div.line', el('span.big', live(() => coin(w.gov.cash))), el('span.quiet', live(() => `${pct(w.gov.cash / w.supply)} of all coin`))),
    el('p', live(() => { const a = sum(0, 4), b = sum(4, 8); return `Lately it takes in ${coin(a)} a day and pays out ${coin(b)}.`; })),
    el('h3', 'Coming in each day'), bars(flow(0, 4)), el('h3', 'Going out each day'), bars(flow(4, 8)),
    el('h3', 'Being built'), el('p', live(() => projectLine(w))), meter(() => (site() ? site().done / site().need : 0), 'Building progress'), el('p.hint', live(() => `${plural(w.worksCrew, 'person', 'people')} on the crew.`)),
    el('div.act', el('button.btn', { type: 'button', onclick: () => { game.act(q => mintNow(q, 0.05)); ui.update(); } }, 'Strike 5% more coin'), el('button.btn', { type: 'button', onclick: () => { game.act(q => giveOut(q, 0.25)); ui.update(); } }, 'Hand out a quarter')),
    el('h3', 'Rules of the island'), LEVERS.map(slide),
    el('div.lever', el('div.cap', 'Grain store', el('span.quiet', live(() => plural(w.gov.yards.reduce((s, y) => s + y.inv[0], 0), 'sack')))), el('div.act', pressed(el('button.btn', { type: 'button', onclick: () => set('granary', !P.granary) }, live(() => (P.granary ? 'Buying when cheap, selling when dear' : 'Closed'))), () => P.granary)), el('p.hint', 'Takes the edge off a bad harvest, as long as it was filled in a good one.')),
    el('div.lever', el('label', { htmlFor: 'lever-subsidy' }, 'Back a trade'), el('p'), pick, extra),
  ];
}
export function projectLine(w) { const q = w.gov.project; if (!q) return 'Nothing at the moment.'; if (q.kind === 'road') { const e = w.edges[q.edge]; return `${e.level ? 'Paving' : 'Levelling'} the road from ${w.towns[e.a].name} to ${w.towns[e.b].name}.`; } const wait = [q.stone > 0.5 ? `${whole(q.stone)} stone` : '', q.timber > 0.5 ? `${whole(q.timber)} timber` : ''].filter(Boolean); return `A ${PUBLIC[q.what].name} for ${w.towns[q.town].name}${wait.length ? `. Still needs ${and(wait)}` : ''}.`; }

// --- Fate ---
export function fate(game, ui) {
  const w = game.world, st = ui.state; st.fateTown ??= -1;
  const pick = el('select#fate-town', { onchange: () => { st.fateTown = +pick.value; } }, el('option', { value: -1 }, 'A town picked by chance'), w.towns.map(t => el('option', { value: t.id }, t.name))); pick.value = st.fateTown;
  const row = E => { const on = () => E.days && w.events.find(e => e.id === EV[E.id]), b = el('button.btn', { type: 'button', onclick: () => { const town = E.scope === 'town' ? st.fateTown : -1; game.act(q => trigger(q, E.id, town)); ui.update(); const e = w.events.find(x => x.id === EV[E.id]); if (e && e.town >= 0) game.view.look({ type: 'town', id: e.town }); } }, live(() => (on() ? left(on().left) : 'Make it so'))); watch(() => { b.disabled = !!on(); }); return el('div.event', el('b', E.name), el('p', E.blurb), b); };
  return [
    el('p.lead', 'Trouble and luck turn up on their own. You can also send them.'), el('h3', 'How often'), seg('How often fate strikes', [[0, 'Never'], [1, 'Sometimes'], [2.5, 'Often']], () => w.fateRate, v => { game.act(q => { q.fateRate = v; }); settings.fate = v; keepSettings(); ui.update(); }),
    el('label', { htmlFor: 'fate-town' }, 'Where to send plague, fire, gold and fairs'), pick,
    el('h3', 'Trouble'), EVENTS.filter(E => E.kind === 'bad').map(row), el('h3', 'Luck'), EVENTS.filter(E => E.kind === 'good').map(row),
  ];
}

// --- News ---
const SIGN = { drought: 'sun', bumper: 'sun', storms: 'rain', freeze: 'snow', plague: 'warn', fire: 'warn', bandits: 'warn', rob: 'warn', gold: 'star', fair: 'star', idea: 'star', ship: 'people', pop: 'people', craft: 'people', leave: 'people', end: 'people', open: 'market', close: 'market', up: 'market', down: 'market', rich: 'treasury', mint: 'treasury', gift: 'treasury', built: 'home', road: 'home', hunger: 'warn', starve: 'warn', idle: 'people', fish: 'warn', mark: 'star', goal: 'star', over: 'check', start: 'island' };
export const sign = n => SIGN[n.t] || 'news';
export const target = (w, n) => { if ((n.t === 'open' || n.t === 'close') && w.F.has(n.ref)) return { type: 'firm', id: n.ref }; if (n.t === 'rich' && w.H.has(n.ref)) return { type: 'home', id: n.ref }; return n.town !== undefined && n.town >= 0 ? { type: 'town', id: n.town } : null; };
export function news(game, ui) {
  const w = game.world, st = ui.state; st.all ??= false;
  const line = ([d, s, text, i]) => { const n = w.news[i], to = target(w, n), body = [el('span', { svg: icon(sign(n)) }), el('span', text, el('small', day(w, d)))]; return to ? el(`button.story.s${s}`, { type: 'button', onclick: () => ui.look(to, true) }, body) : el(`div.story.s${s}`, body); };
  return [
    el('div.paper', el('h2', 'The Farthing Chronicle'), el('div.fold', el('span', live(() => day(w))), el('span', live(() => `${SEASONS[w.season]} edition`)))),
    seg('Which stories', [[false, 'Headlines'], [true, 'Everything']], () => st.all, v => { st.all = v; ui.update(); }),
    list(el('div'), () => w.news.map((n, i) => [n.d, n.s, n.x, i]).filter(n => st.all || n[1] > 1).reverse().slice(0, 60), line, 'A quiet day. Nothing to report.'),
    el('h3', 'Since you arrived'), el('p', live(() => { const t = w.tally; return `${plural(t.births, 'birth')} and ${plural(t.deaths, 'death')}, ${whole(t.starved)} of them from hunger. ${plural(t.opened, 'workshop')} opened and ${whole(t.closed)} closed. ${plural(t.landed, 'family', 'families')} landed and ${whole(t.left)} sailed away.`; })),
  ];
}
