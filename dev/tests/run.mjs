// Everything that must hold before a version ships. Runs in about a minute.
//   node dev/tests/run.mjs            all tests
//   node dev/tests/run.mjs save       only tests whose name contains "save"

import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import fs from 'node:fs';
import { World } from '../../js/sim/world.js';
import { generate } from '../../js/sim/worldgen.js';
import { pack, unpack, encode, decode } from '../../js/sim/save.js';
import { trigger } from '../../js/sim/events.js';
import { mintNow, giveOut } from '../../js/sim/government.js';
import { JOB, isAdult, quit, oddJobs } from '../../js/sim/people.js';
import { jobs, newFirm } from '../../js/sim/firms.js';
import { GOODS, G, SECTORS, S, EVENTS, SCENARIOS, MILESTONES, PUBLIC, IDEAS, TOWN_KINDS } from '../../js/sim/data.js';

const need = (ok, why) => { if (!ok) throw new Error(why); };
const run = (w, days, fate = false) => { for (let i = 0; i < days; i++) w.step(fate); return w; };
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
// A short summary of the whole world. Two worlds with the same print are the same world.
const print = w => { let a = 7; const mix = x => { a = (Math.imul(a ^ Math.round(x * 1000), 2654435761) >>> 0) ^ (a >>> 13); }; for (const h of w.H.values()) { mix(h.cash); mix(h.mood); for (const q of h.inv) mix(q); } for (const f of w.F.values()) { mix(f.cash); mix(f.wage); mix(f.crew.length); } for (const m of w.M.values()) { mix(m.cash); mix(m.at); } for (const t of w.towns) for (const m of t.mk) mix(m.p); return [w.day, w.P.size, w.H.size, w.F.size, w.M.size, a >>> 0].join('-'); };
// Same islands, same days, one difference. Returns the average of measure(world) with and without it.
const compare = (change, measure, { seeds = [3, 5, 8], lead = 120, days = 240, from = 60, base = () => {} } = {}) => {
  const out = [[], []];
  for (const seed of seeds) for (const k of [0, 1]) {
    const w = new World({ seed, warm: 240 }); run(w, lead); base(w); if (k) change(w);
    let s = 0, n = 0; for (let d = 0; d < days; d++) { w.step(false); if (d >= from) { s += measure(w); n++; } }
    out[k].push(s / n);
  }
  return { without: mean(out[0]), with: mean(out[1]) };
};
const say = r => `${r.without.toFixed(3)} without, ${r.with.toFixed(3)} with`;

const TESTS = {
  'content tables line up'() {
    for (const [name, list] of [['goods', GOODS], ['sectors', SECTORS], ['events', EVENTS], ['scenarios', SCENARIOS], ['milestones', MILESTONES], ['public', PUBLIC]]) {
      const ids = list.map(x => x.id); need(new Set(ids).size === ids.length, `${name} has a repeated id`);
      for (const x of list) for (const k of ['name', 'text', 'blurb']) if (x[k]) need(!/[\u2013\u2014]/.test(x[k]), `${name}.${x.id}.${k} has a long dash`);
    }
    need(TOWN_KINDS.length === 6, 'the world is built for six towns');
    for (const s of SECTORS) { need(IDEAS[s.id], `no idea text for ${s.id}`); for (const [g, n] of [...s.uses, ...s.build]) need(GOODS[g] && n > 0, `${s.id} uses a missing good`); }
    for (const e of EVENTS) for (const k in e.mul || {}) need(S[k] !== undefined, `${e.id} changes a missing sector`);
    return `${GOODS.length} goods, ${SECTORS.length} trades, ${EVENTS.length} events, ${SCENARIOS.length} scenarios`;
  },
  'islands generate'() {
    for (let seed = 101; seed < 113; seed++) {
      const l = generate(seed);
      need(l.towns.length === 6, `seed ${seed} has ${l.towns.length} towns`);
      need(l.towns.some(t => t.dock), `seed ${seed} has no harbour`);
      need(l.towns.reduce((n, t) => n + t.sites[S.farm].length, 0) >= 10, `seed ${seed} has too little farmland`);
      const seen = new Set([0]); for (let k = 0; k < 6; k++) for (const e of l.edges) { if (seen.has(e.a)) seen.add(e.b); if (seen.has(e.b)) seen.add(e.a); }
      need(seen.size === 6, `seed ${seed} has a town nobody can reach`);
      for (const t of l.towns) need(t.lots.length >= 40, `seed ${seed} ${t.name} has only ${t.lots.length} lots`);
    }
    return '12 islands';
  },
  'same seed, same history'() {
    const a = run(new World({ seed: 77, warm: 100 }), 200, true), b = run(new World({ seed: 77, warm: 100 }), 200, true);
    need(print(a) === print(b), 'two runs of one seed drifted apart'); return print(a);
  },
  async 'days in slices and slow starts change nothing'() {
    const o = { seed: 31, warm: 90 }, a = new World(o), b = await World.build(o, () => {}, () => Promise.resolve());
    need(print(a) === print(b), 'World.build and new World made different islands');
    for (let i = 0; i < 90; i++) { a.step(true); let n = 0; for (const _ of b.steps(true)) n++; need(n >= 2, 'the day no longer comes in slices'); need(print(a) === print(b), `sliced days drift apart after ${i + 1}`); }
    return print(a);
  },
  'no coin appears or vanishes'() {
    const w = new World({ seed: 21, warm: 120 });
    for (let i = 0; i < 480; i++) { if (i % 40 === 5) trigger(w, EVENTS[(i / 40 | 0) % EVENTS.length].id); if (i === 200) mintNow(w, 0.2); if (i === 210) giveOut(w, 0.5); if (i === 300) w.policy.breadCap = w.wage * 0.2; if (i === 360) w.policy.minWage = w.wage; w.step(true); }
    need(Math.abs(w.audit()) < 1e-5, `off by ${w.audit()}`);
    for (const h of w.H.values()) need(h.cash > -1e-6 && h.inv.every(x => x > -1e-6), `${h.name} went below zero`);
    for (const f of w.F.values()) need(f.cash > -1e-6 && f.inv.every(x => x > -1e-6), `${f.name} went below zero`);
    return `off by ${w.audit().toExponential(1)} of ${w.supply.toFixed(0)}`;
  },
  async 'save and load carry on identically'() {
    const w = run(new World({ seed: 12, warm: 240 }), 400, true), text = await encode(pack(w)), v = unpack(await decode(text));
    need(print(w) === print(v), 'the loaded world differs at once');
    for (let i = 0; i < 150; i++) { w.step(true); v.step(true); need(print(w) === print(v), `the loaded world drifts apart after ${i + 1} days`); }
    need(Math.abs(v.audit()) < 1e-5, `coin off by ${v.audit()} after loading`);
    need(text.length < 200 * 1024, `save is ${(text.length / 1024).toFixed(0)} KB`);
    return `${(text.length / 1024).toFixed(0)} KB for ${w.P.size} people`;
  },
  async 'saves from every release still open'() {
    const files = fs.readdirSync(new URL('./saves/', import.meta.url)).filter(f => f.endsWith('.txt')); need(files.length, 'no stored saves to open');
    for (const f of files) { const w = unpack(await decode(fs.readFileSync(new URL(`./saves/${f}`, import.meta.url), 'utf8'))), people = w.P.size; run(w, 90, true); need(people > 100 && w.P.size > 100, `${f} opens as an empty island`); need(Math.abs(w.audit()) < 1e-5, `${f} loses coin: ${w.audit()}`); need([w.stat.cpi, w.stat.mood, w.stat.gdp, w.supply].every(Number.isFinite), `${f} has numbers that make no sense`); }
    return files.map(f => f.replace('.txt', '')).join(', ');
  },
  'the price figure moves gently'() {
    // Prices in one town may leap. The figure for the whole island may not, unless something has really happened.
    let worst = 0, wild = 0, n = 0;
    for (const seed of [1, 3, 6]) { const w = new World({ seed, warm: 240 }); let last = 0; for (let i = 0; i < 480; i++) { w.step(true); const c = w.stat.cpi, j = last ? Math.abs(c / last - 1) : 0; last = c; n++; worst = Math.max(worst, j); if (j > 0.05) wild++; } }
    const r = `${(worst * 100).toFixed(1)}% at most in a day, ${wild} of ${n} days over 5%`; need(worst < 0.15 && wild / n < 0.015, r); return r;
  },
  'town trades come with money and go without it'() {
    // The same mornings over and over with nobody hiring. All that changes is how much the town spends on itself.
    const w = run(new World({ seed: 5, warm: 240 }), 30), some = [...w.P.values()].filter(p => isAdult(w, p) && p.job !== JOB.merchant && !w.H.get(p.hh).owns.length).slice(0, 60), count = () => some.filter(p => p.job === JOB.trade).length;
    for (const p of some) { quit(w, p); p.idle = 30; }
    const days = (n, share) => { for (let i = 0; i < n; i++) { for (const h of w.H.values()) h.treat = h.cash * share; oddJobs(w); } };
    days(60, 0.05); const rich = count(); jobs(w); const out = w.towns.reduce((n, t) => n + t.jobless, 0); days(60, 0.0002); const poor = count(), r = `${rich} of ${some.length} with coin to spare, ${poor} without`;
    need(rich > some.length * 0.8 && poor < some.length * 0.2, r); need(out < some.length * 0.5, `${out} still counted as out of work`); need(Math.abs(w.audit()) < 1e-5, `coin off by ${w.audit()}`);
    const p = some.find(p => w.P.has(p.id) && w.H.get(p.hh).mem.filter(id => isAdult(w, w.P.get(id))).length === 1), h = w.H.get(p.hh); quit(w, p); p.job = JOB.trade;
    need(SECTORS.some((_, s) => newFirm(w, s, h.town, h, 0)), 'nowhere to build'); jobs(w); need(!p.job, 'a barber who opened a workshop still cuts hair instead of running it'); return r;
  },
  'every event runs in every town'() {
    const w = new World({ seed: 9, warm: 240 });
    for (const e of EVENTS) for (let t = 0; t < (e.scope === 'town' ? 6 : 1); t++) { w.events.length = 0; need(trigger(w, e.id, e.scope === 'town' ? t : -1), `${e.id} refused`); run(w, 6); }
    need(w.P.size > 100, 'the island did not survive its events'); return `${EVENTS.length} events`;
  },
  'scenarios start and can end'() {
    for (const s of SCENARIOS) {
      const w = new World({ seed: s.seed || 5, scenario: s.id }); need(!!w.goal === !!s.goal, `${s.id} goal missing`);
      if (s.goal) { w.goal.ends = w.day + 3; run(w, 4); need(w.goal.state !== 'on', `${s.id} never ends`); }
    }
    return `${SCENARIOS.length} scenarios`;
  },
  'lever: minting raises prices'() { const r = compare(w => { mintNow(w, 0.6); giveOut(w, 1); }, w => w.basket()); need(r.with > r.without * 1.15, say(r)); return say(r); },
  'lever: drought makes grain dear'() { const r = compare(w => trigger(w, 'drought'), w => w.avg[G.grain], { days: 90, from: 15 }); need(r.with > r.without * 1.08, say(r)); return say(r); },
  'lever: tolls choke trade'() { const r = compare(w => { w.policy.toll = 0.3; }, w => w.stat.trade); need(r.with < r.without * 0.85, say(r)); return say(r); },
  'lever: a bread cap empties the shelves'() { const r = compare(w => { w.policy.breadCap = w.avg[G.bread] * 0.55; }, w => mean(w.towns.map(t => t.mk[G.bread].vol)), { days: 120, from: 30 }); need(r.with < r.without * 0.8, say(r)); return say(r); },
  'lever: relief feeds people in a drought'() { const r = compare(w => { w.policy.relief = 1; }, w => w.stat.hungry, { base: w => { w.policy.relief = 0; w.policy.granary = false; trigger(w, 'drought'); }, days: 150, from: 20, seeds: [3, 5, 8, 11] }); need(r.with <= r.without, say(r)); return say(r); },
  'lever: a high minimum wage costs jobs'() { const r = compare(w => { w.policy.minWage = w.wage * 1.6; }, w => w.stat.unemp, { days: 150, from: 20 }); need(r.with > r.without + 0.02, say(r)); return say(r); },
  'lever: a subsidy makes tools cheaper'() { const r = compare(w => { w.policy.subsidy = S.smithy; w.policy.subsidyRate = 0.5; }, w => w.avg[G.tools] / w.wage, { seeds: [3, 5, 8, 11], days: 300 }); need(r.with < r.without * 1.0, say(r)); return say(r); },
  'lever: income tax fills the treasury'() { const r = compare(w => { w.policy.incomeTax = 0.3; }, w => w.gov.inIncome); need(r.with > r.without * 2, say(r)); return say(r); },
};

if (!isMainThread) {
  const t0 = performance.now();
  try { const note = await TESTS[workerData](); parentPort.postMessage({ ok: true, note, ms: performance.now() - t0 }); } catch (e) { parentPort.postMessage({ ok: false, note: e.message, stack: e.stack, ms: performance.now() - t0 }); }
} else {
  const names = Object.keys(TESTS).filter(n => !process.argv[2] || n.includes(process.argv[2])), queue = names.slice();
  let bad = 0; const t0 = performance.now();
  const lane = async () => { for (let n; (n = queue.shift());) await new Promise(done => {
    const k = new Worker(new URL(import.meta.url), { workerData: n });
    k.on('message', r => { if (!r.ok) bad++; console.log(`${r.ok ? 'pass' : 'FAIL'}  ${n}  (${(r.ms / 1000).toFixed(1)}s)  ${r.note || ''}`); if (!r.ok && !/without/.test(r.note)) console.log(r.stack); });
    k.on('error', e => { bad++; console.log(`FAIL  ${n}  ${e.stack}`); }); k.on('exit', done);
  }); };
  await Promise.all(Array.from({ length: Math.max(1, os.cpus().length) }, lane));
  console.log(`${names.length - bad} of ${names.length} passed in ${((performance.now() - t0) / 1000).toFixed(0)}s`);
  process.exit(bad ? 1 : 0);
}
