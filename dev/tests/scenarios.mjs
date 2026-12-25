// Are the scenarios worth playing? Each one is played several ways, with four different runs of luck.
// Leaving things alone must lose and at least one sensible plan must win. Either may go the other way once in four games,
// because any change to the game deals new luck, and two games a plan once passed a plan that only won six times in ten.
//   node dev/tests/scenarios.mjs [id]

import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { World } from '../../js/sim/world.js';
import { giveOut } from '../../js/sim/government.js';
import { SCENARIOS, YEAR } from '../../js/sim/data.js';

const set = p => w => { Object.assign(w.policy, p); };
// The plans use only what a player can reach on the Treasury page.
export const PLANS = {
  hungry: {
    'nothing': null,
    'open the store': set({ relief: 1, granary: true, toll: 0, salesTax: 0, incomeTax: 0.1, works: 0.5, reserve: 0.1 }),
    'help the farms': set({ relief: 1, granary: true, toll: 0, salesTax: 0.03, incomeTax: 0.12, works: 0.3, reserve: 0.12, subsidy: 0, subsidyRate: 0.4 }),
  },
  gilded: {
    'nothing': null,
    'mild taxes': set({ incomeTax: 0.18, relief: 1, works: 0.8, reserve: 0.05 }),
    'tax and share a bit': w => { Object.assign(w.policy, { incomeTax: 0.35, relief: 1, works: 0.8, reserve: 0.04, salesTax: 0 }); if (w.day % 10 === 0) giveOut(w, 0.5); },
    'tax and share it all': w => { Object.assign(w.policy, { incomeTax: 0.5, relief: 1.5, works: 0.5, reserve: 0.02, salesTax: 0 }); if (w.day % 10 === 0) giveOut(w, 0.9); },
  },
  hollow: {
    'nothing': null,
    'hoard the coin': set({ mint: 0, incomeTax: 0.3, salesTax: 0.15, relief: 0.3, works: 0, reserve: 0.6 }),
  },
};

const GAMES = 4;

if (!isMainThread && Array.isArray(workerData)) {
  const [id, plan, luck] = workerData, s = SCENARIOS.find(x => x.id === id), w = new World({ seed: s.seed, scenario: id }), play = PLANS[id][plan]; for (let i = 0; i < luck * 7; i++) w.rng.next();
  for (let d = 0; d < s.years * YEAR + 5 && w.goal.state === 'on'; d++) { if (play && d >= 8) play(w); w.step(true); }
  parentPort.postMessage({ id, plan, luck, state: w.goal.state, day: w.day, starved: w.tally.starved, gini: +w.stat.gini.toFixed(2), cpi: Math.round(w.stat.cpi), pop: w.P.size });
} else if (isMainThread && process.argv[1]?.endsWith('scenarios.mjs')) {
  const jobs = Object.keys(PLANS).filter(k => !process.argv[2] || k === process.argv[2]).flatMap(k => Object.keys(PLANS[k]).flatMap(p => Array.from({ length: GAMES }, (_, l) => [k, p, l]))), out = [], t0 = performance.now();
  for (const s of SCENARIOS) if (s.goal && !PLANS[s.id]) { console.log(`FAIL  ${s.id} has no plans in this file`); process.exitCode = 1; }
  await Promise.all(Array.from({ length: Math.max(1, os.cpus().length) }, async () => { for (let j; (j = jobs.shift());) await new Promise(done => { const k = new Worker(new URL(import.meta.url), { workerData: j }); k.on('message', r => out.push(r)); k.on('error', e => { out.push({ id: j[0], plan: j[1], luck: j[2], state: 'crash', why: e.message }); }); k.on('exit', done); }); }));
  for (const id of [...new Set(out.map(r => r.id))]) {
    const mine = out.filter(r => r.id === id).sort((a, b) => a.luck - b.luck), plans = Object.keys(PLANS[id]), of = p => mine.filter(r => r.plan === p), won = p => of(p).filter(r => r.state === 'won').length;
    const best = plans.filter(p => p !== 'nothing' && won(p) >= GAMES - 1), crash = mine.filter(r => r.state === 'crash'), ok = !crash.length && won('nothing') <= 1 && best.length > 0; if (!ok) process.exitCode = 1;
    console.log(`${ok ? 'pass' : 'FAIL'}  ${id}: ${crash.length ? 'crashed' : best.length ? `can be won with "${best.join('" or "')}"${won('nothing') > 1 ? ', but also by doing nothing' : ''}` : 'no plan wins often enough'}`);
    for (const p of plans) console.log(`        ${p.padEnd(20)} won ${won(p)} of ${GAMES}  day ${of(p).map(r => r.day).join(' ')}  starved ${of(p).map(r => r.starved).join(' ')}  gap ${of(p).map(r => r.gini).join(' ')}  prices ${of(p).map(r => r.cpi).join(' ')}  people ${of(p).map(r => r.pop).join(' ')}`);
    for (const r of crash) console.log(`        ${r.plan}, game ${r.luck}: ${r.why}`);
  }
  console.log(`${((performance.now() - t0) / 1000).toFixed(0)}s`);
}
