// Are the scenarios worth playing? Each one is played several ways, with two different runs of luck.
// Leaving things alone must lose, and at least one sensible plan must win every time.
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
    'tax and share out': w => { Object.assign(w.policy, { incomeTax: 0.35, relief: 1, works: 0.8, reserve: 0.04, salesTax: 0 }); if (w.day % 10 === 0) giveOut(w, 0.5); },
  },
  hollow: {
    'nothing': null,
    'hoard the coin': set({ mint: 0, incomeTax: 0.3, salesTax: 0.15, relief: 0.3, works: 0, reserve: 0.6 }),
  },
};

if (!isMainThread) {
  const [id, plan, luck] = workerData, s = SCENARIOS.find(x => x.id === id), w = new World({ seed: s.seed, scenario: id }), play = PLANS[id][plan]; for (let i = 0; i < luck * 7; i++) w.rng.next();
  for (let d = 0; d < s.years * YEAR + 5 && w.goal.state === 'on'; d++) { if (play && d >= 8) play(w); w.step(true); }
  parentPort.postMessage({ id, plan, luck, state: w.goal.state, day: w.day, starved: w.tally.starved, gini: +w.stat.gini.toFixed(2), cpi: Math.round(w.stat.cpi), pop: w.P.size });
} else {
  const jobs = Object.keys(PLANS).filter(k => !process.argv[2] || k === process.argv[2]).flatMap(k => Object.keys(PLANS[k]).flatMap(p => [0, 1].map(l => [k, p, l]))), out = [], t0 = performance.now();
  for (const s of SCENARIOS) if (s.goal && !PLANS[s.id]) { console.log(`FAIL  ${s.id} has no plans in this file`); process.exitCode = 1; }
  await Promise.all(Array.from({ length: Math.max(1, os.cpus().length) }, async () => { for (let j; (j = jobs.shift());) await new Promise(done => { const k = new Worker(new URL(import.meta.url), { workerData: j }); k.on('message', r => out.push(r)); k.on('error', e => { out.push({ id: j[0], plan: j[1], luck: j[2], state: 'crash', why: e.message }); }); k.on('exit', done); }); }));
  for (const id of [...new Set(out.map(r => r.id))]) {
    const mine = out.filter(r => r.id === id).sort((a, b) => a.plan.localeCompare(b.plan) || a.luck - b.luck), idle = mine.filter(r => r.plan === 'nothing'), best = [...new Set(mine.map(r => r.plan))].filter(p => p !== 'nothing' && mine.filter(r => r.plan === p).every(r => r.state === 'won'));
    const ok = idle.every(r => r.state === 'lost') && best.length > 0; if (!ok) process.exitCode = 1;
    console.log(`${ok ? 'pass' : 'FAIL'}  ${id}: ${best.length ? `won every time by "${best.join('", "')}"` : 'no plan wins every time'}`);
    for (const r of mine) console.log(`        ${r.plan.padEnd(18)} ${r.state.padEnd(5)} day ${r.day}  starved ${r.starved}  gap ${r.gini}  prices ${r.cpi}  people ${r.pop}${r.why ? `  ${r.why}` : ''}`);
  }
  console.log(`${((performance.now() - t0) / 1000).toFixed(0)}s`);
}
