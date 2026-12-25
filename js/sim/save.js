// Saving and loading. A save holds the seed plus everything that has happened since.
//
// Rules that keep old saves working:
//  - Records are stored as columns by field name. A new field needs a default where the record is made (newHousehold and
//    friends); old saves then load with that default. Never reuse an old name for a new meaning.
//  - Append to GOODS, SECTORS, EVENTS and PUBLIC, never reorder.
//  - If a change needs more than that, bump SAVE_VERSION and add a step to MIGRATE.
//
// Numbers are rounded to keep saves small. snap() applies the same rounding to the running world at the moment of saving,
// so a loaded world and the one that kept running stay identical. The tests check this day by day.

import { GOODS, NG, NS, SECTORS, POLICY } from './data.js';
import { World, STATS } from './world.js';
import { newMarket } from './market.js';
import { plotRoutes, LOAD } from './merchants.js';

export const SAVE_VERSION = 1;
const MIGRATE = {
  // 1: save => ({ ...save, v: 2 }),
};

const r6 = x => (Number.isFinite(x) ? +x.toPrecision(6) : 0);
const r4 = x => Math.round(x * 1e4) / 1e4;

const P_COLS = ['id', 'n', 'hh', 'born', 'job', 'at', 'wage', 'idle', 'res'];
const H_COLS = ['id', 'name', 'town', 'lot', 'cash', 'inc', 'earn', 'spent', 'home', 'pileT', 'pileS', 'hunger', 'cold', 'mood', 'since', 'thrift', 'drive', 'need', 'grown', 'sick', 'ill', 'immune', 'goods', 'treat', 'exp', 'mem', 'owns', 'log'];
const F_COLS = ['id', 'sec', 'town', 'site', 'owner', 'name', 'cash', 'want', 'wage', 'state', 'day', 'unit', 'made', 'soldToday', 'sales', 'rev', 'revE', 'costE', 'profit', 'y', 'util', 'margin', 'stock', 'owed', 'broke', 'idle', 'lean', 'loss', 'top', 'crew'];
const M_COLS = ['id', 'owner', 'person', 'name', 'cash', 'cap', 'at', 'from', 'to', 'st', 'days', 'plan', 'aim', 'route', 'leg', 'd', 'gain', 'last', 'trips', 'col'];
const T_COLS = ['fish', 'wage', 'unemp', 'slack', 'force', 'jobless', 'spare', 'foodCost', 'pop', 'mood', 'hungry', 'lastFound', 'homes', 'wild', 'gleaned', 'built', 'odd', 'room'];
const K_COLS = ['p', 'e5', 'e30', 'e120', 'q', 'vol', 'dem', 'sup', 'unmet', 'dry', 'see', 'wt'];
const W_COLS = ['day', 'epoch', 'nextId', 'policy', 'events', 'news', 'done', 'fateRate', 'coldMul', 'money', 'tally', 'cool', 'fedDays', 'stat', 'cpiBase', 'goal', 'topId', 'replot', 'plotted', 'worksCrew', 'wage'];

// Round the running world to what the save will hold. Fractions of a coin shaved off along the way go to the treasury.
export function snap(w) {
  let dust = 0;
  const cash = o => { const c = r4(o.cash); dust += o.cash - c; o.cash = c; };
  const nums = (o, cols) => { for (const c of cols) if (c !== 'cash' && typeof o[c] === 'number' && !Number.isInteger(o[c])) o[c] = r6(o[c]); };
  const bag = a => { for (let i = 0; i < a.length; i++) a[i] = a[i] < 5e-5 ? 0 : r4(a[i]); };
  for (const p of w.P.values()) { nums(p, P_COLS); for (let i = 0; i < NS; i++) p.sk[i] = r4(p.sk[i]); }
  for (const h of w.H.values()) { cash(h); nums(h, H_COLS); bag(h.inv); }
  for (const f of w.F.values()) { cash(f); nums(f, F_COLS); bag(f.inv); }
  for (const m of w.M.values()) { cash(m); nums(m, M_COLS); bag(m.inv); bag(m.basis); if (m.prevQ) bag(m.prevQ); }
  for (const y of w.gov.yards) { cash(y); bag(y.inv); }
  for (const t of w.towns) { nums(t, T_COLS); for (const o of t.ore) o.left = r6(o.left); for (const m of t.mk) nums(m, K_COLS); }
  for (const e of w.edges) e.traffic = r6(e.traffic);
  nums(w, W_COLS); nums(w.stat, Object.keys(w.stat));
  for (let i = 0; i < NS; i++) w.tech[i] = r6(w.tech[i]);
  for (let g = 0; g < NG; g++) w.avg[g] = r6(w.avg[g]);
  for (let k = 0; k < w.trees.length; k++) if (w.trees0[k] > 0) w.trees[k] = Math.fround((Math.round((w.trees[k] / w.trees0[k]) * 250) / 250) * w.trees0[k]);
  w.gov.cash += dust;
  w.count();
}

const cols = (rows, names) => Object.fromEntries(names.map(n => [n, rows.map(r => r[n])]));
const flat = (rows, key, n) => { const out = []; for (const r of rows) for (let i = 0; i < n; i++) out.push(r[key][i] || 0); return out; };
// Price history as steps of one percent, volumes to the nearest half. It is only for charts.
const deltas = a => { let last = 0; return Array.from(a, x => { const v = Math.round(Math.log(Math.max(1e-4, x)) * 100), d = v - last; last = v; return d; }); };
const undelta = a => { let v = 0; return Float32Array.from(a, d => { v += d; return Math.exp(v / 100); }); };

export function pack(w) {
  snap(w);
  const P = [...w.P.values()], H = [...w.H.values()], F = [...w.F.values()], M = [...w.M.values()], mk = w.towns.flatMap(t => t.mk);
  const wooded = []; for (let k = 0; k < w.trees.length; k++) if (w.trees0[k] > 0) wooded.push(Math.round((w.trees[k] / w.trees0[k]) * 250));
  return {
    game: 'small-fortunes', v: SAVE_VERSION, seed: w.seed, scenario: w.scenario, ng: NG, ns: NS, towns: w.towns.length,
    rng: w.rng.state(), w: Object.fromEntries(W_COLS.map(c => [c, w[c]])), tech: [...w.tech], avg: [...w.avg],
    P: { ...cols(P, P_COLS), sk: flat(P, 'sk', NS) }, H: { ...cols(H, H_COLS), inv: flat(H, 'inv', NG) },
    F: { ...cols(F, F_COLS), inv: flat(F, 'inv', NG) }, M: { ...cols(M, M_COLS), inv: flat(M, 'inv', NG), basis: flat(M, 'basis', NG), prevQ: flat(M.map(m => ({ q: m.prevQ || m.inv })), 'q', NG) },
    gov: { ...w.gov, yards: w.gov.yards.map(y => ({ cash: y.cash, inv: [...y.inv] })) },
    T: { ...cols(w.towns, T_COLS), ore: w.towns.map(t => t.ore.map(o => o.left)) },
    K: { ...cols(mk, K_COLS), ph: mk.map(m => deltas(m.ph)), vh: mk.map(m => Array.from(m.vh, x => Math.round(x * 2))) },
    E: { level: w.edges.map(e => e.level), traffic: w.edges.map(e => e.traffic) }, trees: wooded,
    recent: Object.fromEntries(STATS.map(k => [k, Array.from(w.recent[k], r4)])), flow: Array.from(w.flow, x => Math.round(x * 10) / 10), hist: w.hist, avgHist: w.avgHist.map(a => Array.from(a, r4)),
  };
}

export function unpack(s) {
  if (!s || s.game !== 'small-fortunes') throw new Error('That is not a Small fortunes save');
  while (s.v < SAVE_VERSION) { if (!MIGRATE[s.v]) throw new Error(`No way to read save version ${s.v}`); s = MIGRATE[s.v](s); }
  if (s.v > SAVE_VERSION) throw new Error('This save comes from a newer version of the game');
  const w = new World({ seed: s.seed, scenario: s.scenario, blank: true });
  Object.assign(w, structuredClone(s.w));
  w.policy = { ...POLICY, ...s.w.policy };
  w.rng.s = s.rng.slice();
  s.tech.forEach((x, i) => { w.tech[i] = x; }); s.avg.forEach((x, i) => { w.avg[i] = x; });
  const rows = (o, make) => { const k = o.id.length, out = []; for (let i = 0; i < k; i++) { const r = make(); for (const c in o) if (o[c].length === k && !['inv', 'basis', 'prevQ', 'sk'].includes(c) && o[c][i] !== undefined) r[c] = structuredClone(o[c][i]); out.push(r); } return out; };
  const slice = (a, i, had, size, T = Float64Array) => { const out = new T(size); for (let g = 0; g < had; g++) out[g] = a[i * had + g] || 0; return out; };
  rows(s.P, () => ({ job: 0, at: 0, wage: 0, idle: 0, res: 0 })).forEach((p, i) => { p.sk = slice(s.P.sk, i, s.ns, NS, Float32Array); w.P.set(p.id, p); });
  rows(s.H, () => ({ k: 'H', inv: null, pileT: 0, pileS: 0, goods: 8, treat: 0, sick: 0, ill: 0, immune: 0 })).forEach((h, i) => { h.inv = slice(s.H.inv, i, s.ng, NG); w.H.set(h.id, h); if (h.lot >= 0) w.towns[h.town].lotUse[h.lot] = h.id; });
  rows(s.F, () => ({ k: 'F', inv: null, util: 1, lean: 0, loss: 0, top: 0 })).forEach((f, i) => { f.inv = slice(s.F.inv, i, s.ng, NG); w.F.set(f.id, f); const t = w.towns[f.town]; if (SECTORS[f.sec].site === 'town') t.lotUse[f.site] = -f.id; else t.siteUse[f.sec][f.site] = f.id; });
  rows(s.M, () => ({ k: 'M', inv: null, cap: LOAD, plan: null, aim: null, route: null })).forEach((m, i) => { m.inv = slice(s.M.inv, i, s.ng, NG); m.basis = slice(s.M.basis, i, s.ng, NG); m.prevQ = slice(s.M.prevQ, i, s.ng, NG); w.M.set(m.id, m); });
  const yards = w.gov.yards;
  w.gov = { ...w.gov, ...structuredClone(s.gov), yards }; s.gov.yards.forEach((y, i) => { yards[i].cash = y.cash; yards[i].inv = slice(y.inv, 0, s.ng, NG); });
  w.towns.forEach((t, i) => {
    for (const c of T_COLS) if (s.T[c]) t[c] = s.T[c][i];
    if (!s.T.slack) { t.slack = t.unemp; t.spare = t.jobless; }
    s.T.ore[i].forEach((x, j) => { if (t.ore[j]) t.ore[j].left = x; });
    t.mk = GOODS.map((g, j) => {
      const m = newMarket(g.base * (w.wage / 10));
      if (j < s.ng) { const n = i * s.ng + j; for (const c of K_COLS) if (s.K[c]) m[c] = s.K[c][n]; m.ph = undelta(s.K.ph[n]); m.vh = Float32Array.from(s.K.vh[n], x => x / 2); if (!s.K.wt) { m.see = m.e5; m.wt = m.dry > 10 ? 0.05 : 1; } }
      return m;
    });
  });
  w.edges.forEach((e, i) => { e.level = s.E.level[i]; e.traffic = s.E.traffic[i]; });
  let n = 0; for (let k = 0; k < w.trees.length; k++) if (w.trees0[k] > 0) w.trees[k] = Math.fround((s.trees[n++] / 250) * w.trees0[k]);
  for (const k of STATS) { if (s.recent[k]) w.recent[k] = Float32Array.from(s.recent[k]); if (s.hist[k]) w.hist[k] = s.hist[k].slice(); else w.hist[k] = s.hist.day.map(() => 0); }
  w.hist.day = s.hist.day.slice(); w.hist.step = s.hist.step;
  if (s.flow) s.flow.forEach((x, i) => { w.flow[i] = x; });
  s.avgHist.forEach((a, g) => { w.avgHist[g] = Float32Array.from(a); });
  // Routes depend on the weather when they were last worked out.
  const now = [w.seaMul, w.roadMul]; if (w.plotted) { w.seaMul = w.plotted.sea; w.roadMul = w.plotted.road; } plotRoutes(w); [w.seaMul, w.roadMul] = now;
  w.freshDay(); w.clock(); w.count();
  w.dirty = { lots: true, trees: true, roads: true };
  return w;
}

// Text form: gzip, then base64, so it fits in a database field or a text box.
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
export async function encode(obj) {
  const z = await through(new TextEncoder().encode(JSON.stringify(obj)), new CompressionStream('gzip'));
  let s = ''; for (let i = 0; i < z.length; i += 32768) s += String.fromCharCode.apply(null, z.subarray(i, i + 32768));
  return btoa(s);
}
export async function decode(text) {
  const raw = atob(text.trim()), z = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) z[i] = raw.charCodeAt(i);
  return JSON.parse(new TextDecoder().decode(await through(z, new DecompressionStream('gzip'))));
}
