// Long balance runs over many islands, several at a time.
//   node dev/tests/soak.mjs [--seeds 12] [--from 1] [--years 30] [--nofate] [--json]
// Prints one row per island and fails (exit 1) when an island breaks the limits in LIMITS.

import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { World } from '../../js/sim/world.js';
import { GOODS, SECTORS, YEAR, NG } from '../../js/sim/data.js';

// What a healthy build looks like. Loosen a number only when the change that moved it was on purpose.
export const LIMITS = { popMin: 220, popMax: 1300, unempAvg: 0.14, unempLate: 0.16, starvedPerYear: 7, priceSpread: 16, audit: 1e-6, msPerDay: 9, deadSectors: 2 };

export function soak(seed, years, fate) {
  const w = new World({ seed, warm: 240 }), t0 = performance.now(), days = years * YEAR;
  const base = w.avg.slice(), cpi0 = w.basket(), perHead0 = w.supply / w.P.size;
  const r = { seed, years, pop0: w.P.size, popMin: 1e9, popMax: 0, unemp: 0, late: 0, hungry: 0, real: 0, trade: 0, starved: 0, worst: 0, audit: 0, nan: 0, starvedYears: [] };
  // The average over a long run hides a slow climb, so the last ten years (or the last half of a short run) are judged on their own.
  const tail = Math.min(10, years / 2) * YEAR, track = GOODS.map(() => []);
  let last = w.tally.starved, crew = SECTORS.map(() => 0), empty = SECTORS.map(() => 0);
  for (let d = 0; d < days; d++) {
    w.step(fate);
    const s = w.stat;
    r.popMin = Math.min(r.popMin, s.pop); r.popMax = Math.max(r.popMax, s.pop);
    r.unemp += s.unemp / days; r.hungry += s.hungry / days; r.real += s.real / days; r.trade += s.trade / days;
    r.worst = Math.max(r.worst, s.unemp); if (d >= days - tail) r.late += s.unemp / tail;
    // Prices are judged against wages, so ordinary inflation is not a fault.
    if (d % 6 === 0) for (let g = 0; g < NG; g++) track[g].push(w.avg[g] / w.wage);
    if (!Number.isFinite(s.cpi + s.wage + s.pop + s.gdp + w.supply)) r.nan++;
    if (d % 10 === 0) { const c = SECTORS.map(() => 0); for (const f of w.F.values()) c[f.sec] += f.crew.length; c.forEach((n, i) => { crew[i] += n * 10 / days; if (!n) empty[i] += 10; }); }
    if (d % YEAR === YEAR - 1) { r.starvedYears.push(w.tally.starved - last); last = w.tally.starved; }
  }
  r.pop1 = w.P.size; r.starved = w.tally.starved; r.audit = Math.abs(w.audit()); r.ms = (performance.now() - t0) / days;
  // Spread: how many times dearer a good is on its dear days (95th percentile) than its cheap ones (5th).
  const wide = track.map(a => { a.sort((x, y) => x - y); return a[Math.floor(a.length * 0.95)] / a[Math.floor(a.length * 0.05)]; });
  r.spread = Math.max(...wide); r.spreadGood = GOODS[wide.indexOf(r.spread)].id; r.wide = wide.map(x => +x.toFixed(1));
  r.gini = w.stat.gini; r.top = w.stat.topWealth; r.infl = Math.pow(w.basket() / cpi0, 1 / years) - 1; r.money = Math.pow(w.supply / w.P.size / perHead0, 1 / years) - 1;
  r.crew = crew.map(n => +n.toFixed(1)); r.dead = empty.filter(n => n > days * 0.15).length; r.empty = empty.map(n => +(n / days).toFixed(2));
  r.mood = w.stat.mood; r.firms = w.F.size; r.carts = w.M.size; r.home = [...w.H.values()].reduce((a, h) => a + h.home, 0) / Math.max(1, w.H.size);
  r.bad = [];
  const L = LIMITS, check = (ok, why) => { if (!ok) r.bad.push(why); };
  check(r.popMin >= L.popMin, 'pop low'); check(r.popMax <= L.popMax, 'pop high'); check(r.unemp <= L.unempAvg, 'jobless'); check(r.late <= L.unempLate, 'jobless late on');
  check(r.starved / years <= L.starvedPerYear, 'starved'); check(r.spread <= L.priceSpread, `${r.spreadGood} price`); check(r.audit <= L.audit, 'coin leak');
  check(!r.nan, 'nan'); check(r.dead <= L.deadSectors, 'dead trades'); check(r.ms <= L.msPerDay, 'slow');
  return r;
}

if (!isMainThread) {
  const { seeds, years, fate } = workerData;
  for (const s of seeds) { try { parentPort.postMessage(soak(s, years, fate)); } catch (e) { parentPort.postMessage({ seed: s, crash: e.stack }); } }
} else if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
  const n = +arg('seeds', 12), from = +arg('from', 1), years = +arg('years', 30), fate = !process.argv.includes('--nofate'), json = process.argv.includes('--json');
  const jobs = Math.min(n, Math.max(1, os.cpus().length)), lanes = Array.from({ length: jobs }, () => []);
  for (let i = 0; i < n; i++) lanes[i % jobs].push(from + i);
  const rows = [], t0 = performance.now();
  await Promise.all(lanes.map(seeds => new Promise((ok, no) => {
    const k = new Worker(new URL(import.meta.url), { workerData: { seeds, years, fate } });
    k.on('message', r => rows.push(r)); k.on('error', no); k.on('exit', ok);
  })));
  rows.sort((a, b) => a.seed - b.seed);
  if (json) console.log(JSON.stringify(rows));
  else {
    const pc = x => (x * 100).toFixed(0) + '%';
    console.log('seed   pop start min max end | jobless avg late worst | hungry starved | real  gini  mood | infl coin/head | trade carts firms home | widest price | crew by trade | faults');
    for (const r of rows) {
      if (r.crash) { console.log(String(r.seed).padStart(4), 'CRASH', r.crash); continue; }
      console.log(String(r.seed).padStart(4), ' ', [r.pop0, r.popMin, r.popMax, r.pop1].map(x => String(x).padStart(4)).join(' '), '|', pc(r.unemp).padStart(4), pc(r.late).padStart(4), pc(r.worst).padStart(4), '|', pc(r.hungry).padStart(3), String(r.starved).padStart(4),
        '|', r.real.toFixed(2), r.gini.toFixed(2), r.mood.toFixed(0), '|', (r.infl * 100).toFixed(1) + '%', (r.money * 100).toFixed(1) + '%', '|', r.trade.toFixed(0).padStart(4), String(r.carts).padStart(2), String(r.firms).padStart(3), r.home.toFixed(1), '|', r.spread.toFixed(0) + 'x ' + r.spreadGood, '|', r.crew.map((c, i) => SECTORS[i].id.slice(0, 2) + c.toFixed(0)).join(' '), '|', r.bad.join(', ') || 'ok', r.starvedYears.some(x => x > 20) ? `(famine years ${r.starvedYears.map((x, i) => (x > 20 ? i + 1 : 0)).filter(Boolean).join(',')})` : '');
    }
    console.log(`${rows.filter(r => !r.crash && !r.bad.length).length} of ${rows.length} islands healthy, ${((performance.now() - t0) / 1000).toFixed(0)}s, ${(rows.reduce((a, r) => a + (r.ms || 0), 0) / rows.length).toFixed(2)} ms a day`);
  }
  process.exit(rows.some(r => r.crash || r.bad.length) ? 1 : 0);
}
