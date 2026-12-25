// The game loop. Runs the simulation at the chosen speed, keeps the view and the interface fed, and saves.

import { World } from './sim/world.js';
import { SCENARIOS } from './sim/data.js';
import { pack, unpack, encode, decode } from './sim/save.js';
import * as store from './store.js';

export const SPEEDS = [0, 1 / 3, 1, 4]; // simulated days per second
const SLICE = 5; // milliseconds a frame may spend on the next day

export class Game {
  constructor(view) { Object.assign(this, { view, world: null, speed: 1, alpha: 0, job: null, ready: false, handlers: {}, books: {}, last: 0, saved: 0, cloud: 0, errors: 0, busy: false }); this.loop = t => this.frame(t); }
  on(name, f) { (this.handlers[name] ||= []).push(f); return this; }
  emit(name, x) { for (const f of this.handlers[name] || []) f(x); }

  // --- Starting ---
  begin(world, { keep = false } = {}) {
    this.world = world; this.job = null; this.ready = false; this.alpha = 0; this.books = {}; world.fateRate = keep ? world.fateRate : store.settings.fate; this.count(1); this.heard = world.news.length ? world.news[world.news.length - 1] : null;
    this.view.load(world); this.selected = null; this.view.select(null); this.emit('world', world); this.saved = this.cloud = performance.now(); this.year = world.date().year; if (!this.running) { this.running = true; requestAnimationFrame(this.loop); }
  }
  fresh(seed, scenario = 'free') { this.begin(new World({ seed, scenario })); }
  static async read(text) { return unpack(await decode(text)); }
  get scenario() { return SCENARIOS.find(s => s.id === this.world.scenario) || SCENARIOS[0]; }

  // --- Time ---
  setSpeed(i) { if (i) this.was = i; this.speed = i; this.emit('speed', i); }
  toggle() { this.setSpeed(this.speed ? 0 : this.was || 1); }
  frame(t) {
    requestAnimationFrame(this.loop); const real = Math.min(0.25, (t - (this.last || t)) / 1000); this.last = t; if (!this.world || this.busy) return;
    try {
      const rate = this.hold ? 0 : SPEEDS[this.speed]; this.alpha += real * rate; if (rate) this.work(SLICE);
      if (this.alpha >= 1) { this.finish(); this.alpha = Math.min(0.999, this.alpha - 1); this.arrive(); this.work(0); }
      this.view.frame(real, this.alpha); this.emit('frame', real); if (real > 0) this.fps = (this.fps || 60) + (1 / real - (this.fps || 60)) * 0.02; if (t - this.saved > 60000) this.save();
    } catch (e) { this.fail(e); }
  }
  // The next day is worked out in slices while the current one plays.
  work(ms) { if (this.ready) return; const end = performance.now() + ms; this.job ||= this.world.steps(true); do { if (this.job.next().done) { this.job = null; this.ready = true; } } while (!this.ready && performance.now() < end); }
  finish() { while (!this.ready) this.work(50); }
  arrive() { this.ready = false; this.view.tick(); this.count(0.12); this.emit('day', this.world); this.tell(); const y = this.world.date().year; if (y !== this.year) { this.year = y; this.pulse(); } }
  // Runs a stretch of days at once. Used by the tests and the screenshot tools.
  skip(days) { if (this.job) this.finish(); if (this.ready) this.arrive(); for (let i = 0; i < days; i++) { this.world.step(true); this.count(0.12); } this.view.tick(); this.heard = this.world.news[this.world.news.length - 1]; this.emit('day', this.world); this.emit('act'); }
  // Player actions change the world only between days.
  act(f) { try { if (this.job) this.finish(); const r = f(this.world); this.emit('act'); return r; } catch (e) { this.fail(e); return null; } }

  tell() { const n = this.world.news, i = this.heard ? n.lastIndexOf(this.heard) : -1, late = n.slice(i + 1); if (late.length) { this.heard = late[late.length - 1]; this.emit('news', late); } }
  // Running averages of what the treasury takes in and pays out.
  count(k) { const g = this.world.gov, b = this.books; for (const n of ['inIncome', 'inSales', 'inToll', 'minted', 'outRelief', 'outWorks', 'outSubsidy', 'outShare']) b[n] = b[n] === undefined ? g[n] : b[n] + (g[n] - b[n]) * k; }

  // --- Looking at things ---
  select(sel, { look = false, page = true } = {}) { this.selected = sel; this.view.select(sel); if (sel && look) this.view.look(sel); if (!sel || !this.following || sel.id !== this.following.id) this.follow(null); this.route(); this.emit('select', { sel, page }); }
  follow(sel) { this.following = sel; this.view.follow(sel); this.emit('follow', sel); }
  route() { const s = this.selected; if (s?.type === 'merchant') this.view.showRoute(s.id); else if (this.lens === undefined) this.view.clearBands(); else this.flows(); }
  // Draws where a good has been going lately.
  trade(g) { this.lens = g; if (g === undefined) this.view.clearBands(); else this.flows(); this.emit('lens', g); }
  flows() { const w = this.world, n = w.towns.length, out = []; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const q = w.flow[(this.lens * n + a) * n + b]; if (q > 1) out.push({ a, b, q }); } this.view.showFlows(out, this.lens); }

  // --- Saving ---
  meta() { const w = this.world, d = w.date(); return { at: Date.now(), year: d.year, season: d.season, day: w.day, pop: w.P.size, seed: w.seed, scenario: w.scenario }; }
  async text() { if (this.job) this.finish(); return encode(pack(this.world)); }
  async save(slot = 'auto') {
    if (!this.world || this.saving) return false; this.saving = true; const now = (this.saved = performance.now());
    try { const text = await this.text(), meta = this.meta(), ok = store.put(slot, text, meta); if (slot === 'auto' && now - this.cloud > 170000) { this.cloud = now; store.putCloud(text, meta); } this.emit('saved', ok); return ok; } catch (e) { store.report(e, { doing: 'saving' }); return false; } finally { this.saving = false; }
  }
  pulse() { const s = this.world.stat, r = x => +(x ?? 0).toPrecision(3); store.health({ seed: this.world.seed, scenario: this.world.scenario, day: s.day, pop: s.pop, unemp: r(s.unemp), cpi: r(s.cpi), gini: r(s.gini), mood: r(s.mood), starved: this.world.tally.starved, firms: this.world.F.size, carts: this.world.M.size, fps: Math.round(this.fps || 0) }); }

  fail(e) { this.errors++; console.error(e); store.report(e, { day: this.world?.day, seed: this.world?.seed, scenario: this.world?.scenario }); if (this.errors > 4 && !this.busy) { this.busy = true; this.emit('broken', e); } }
}
