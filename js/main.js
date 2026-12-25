// Startup: fetch the 3D library, build or open an island, show the opening screen, hand over to the game.

import { World } from './sim/world.js';
import { SCENARIOS } from './sim/data.js';
import { Game } from './game.js';
import * as store from './store.js';
import { $, el } from './ui/dom.js';
import { metaLine, ago } from './ui/menu.js';
import { VERSION } from './notes.js';

const LIBS = ['https://cdnjs.cloudflare.com/ajax/libs/three.js/0.159.0/three.min.js', 'https://cdn.jsdelivr.net/npm/three@0.159.0/build/three.min.js', 'https://unpkg.com/three@0.159.0/build/three.min.js'];
const body = document.body, step = (text, share) => { $('#step').textContent = text; $('#bar i').style.width = `${Math.round(share * 100)}%`; }, breathe = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; requestAnimationFrame(() => c.port2.postMessage(0)); setTimeout(r, 60); });
const stop = (head, text) => { body.classList.add('cover', 'wait'); $('#loading').hidden = true; $('#start').hidden = false; $('#start').replaceChildren(el('p', el('strong', `${head}. `), text), el('button.go', { type: 'button', onclick: () => location.reload() }, 'Try again')); };

const script = src => new Promise((yes, no) => { const s = document.createElement('script'), t = setTimeout(() => no(new Error('slow')), 15000); s.src = src; s.onload = () => { clearTimeout(t); yes(); }; s.onerror = () => { clearTimeout(t); no(new Error('blocked')); }; document.head.append(s); });
async function library() { for (const src of LIBS) { try { await script(src); if (globalThis.THREE) return true; } catch { /* try the next one */ } } return false; }

// Phones and weak machines get a lighter picture unless the player says otherwise.
function quality() { const q = store.settings.quality; if (q !== 'auto') return +q; const small = Math.min(screen.width, screen.height) < 760, cores = navigator.hardwareConcurrency || 4; return small || cores < 4 ? 0 : cores >= 8 && (devicePixelRatio || 1) < 2.1 ? 2 : 1; }

async function boot(kept = {}) {
  addEventListener('error', e => { if (e.error) store.report(e.error, { doing: 'page' }); }); addEventListener('unhandledrejection', e => store.report(e.reason, { doing: 'promise' }));
  body.classList.add('wait'); step('Fetching the map', 0.06);
  if (!(await library())) { stop('The 3D library did not arrive', 'Check the connection and try again.'); return; }
  const [{ View }, { Panel }, { Hud }] = await Promise.all([import('./view/view.js'), import('./ui/panel.js'), import('./ui/hud.js')]);
  let view; try { view = new View($('#map'), { quality: quality() }); } catch (e) { store.report(e, { doing: 'webgl' }); stop('This browser cannot draw the island', 'It needs WebGL, which is switched off or missing here. Another browser or device should work.'); return; }
  const game = new Game(view), build = async (seed, scenario) => { const w = await World.build({ seed, scenario }, p => step('Settling the families', 0.2 + p * 0.65), breathe); step('Raising the hills', 0.9); await breathe(); return w; };

  const host = {
    // Leaves for another island: open() gives a world, or a seed and scenario build a new one.
    async travel(open, { seed, scenario = 'free', keep = false } = {}) {
      game.hold = true; const back = body.className; try { if (!open) { body.classList.add('cover', 'wait'); $('#start').hidden = true; $('#loading').hidden = false; step('Sailing out', 0.1); await breathe(); } const w = open ? await open() : await build(seed, scenario); game.begin(w, { keep }); play(!keep); game.save(); } catch (e) { body.className = back; throw e; } finally { game.hold = false; }
    },
    redraw() { const old = game.view, v = new View(fresh(), { quality: quality() }); old.gl.dispose(); game.view = v; hud.map = v.canvas; v.load(game.world); wire(); panel.lean(true); game.select(null); },
  };
  // A canvas keeps its first WebGL settings for good, so changing the picture quality takes a new one.
  const fresh = () => { const a = $('#map'), b = a.cloneNode(); a.replaceWith(b); return b; };
  const panel = new Panel(game, host), hud = new Hud(game, panel);
  const wire = () => { hud.wire(); game.view.onLost = () => stop('The picture was lost', 'The device ran short of graphics memory. The island was saved a moment ago.'); if (store.settings.hour) game.view.sky.hold = +store.settings.hour; };

  const play = arrive => {
    body.classList.remove('cover', 'wait'); game.view.rig.drift = 0; if (!panel.small && !panel.now) panel.open('island'); else if (panel.small && arrive && game.world.goal && !game.world.news.some(n => n.t === 'goal')) panel.open('island'); else if (panel.small && panel.now) panel.close(); panel.lean(true); game.setSpeed(game.speed || 1);
    if (arrive) { const rig = game.view.rig; rig.frameAll(rig.home); rig.goal.yaw = 0.35; }  };

  // Puts the whole island where the opening text leaves room for it.
  const besideCover = () => { const r = game.view.rig, slim = innerWidth < 900; Object.assign(r.lean, { x: slim ? 0 : -innerWidth * 0.3, y: slim ? innerHeight - $('#cover').getBoundingClientRect().top - 30 : 0, top: 0 }); r.frameAll(r.home); r.settle(true); };

  // The opening screen, with the island already turning behind it.
  const go = (text, f) => el('button.go', { type: 'button', onclick: f }, text), pick = s => el('button.pick', { type: 'button', onclick: () => host.travel(null, { seed: s.seed, scenario: s.id }) }, el('b', s.name), el('span', s.text));
  const opening = (meta, note) => {
    body.classList.remove('wait'); $('#loading').hidden = true; $('#start').hidden = false;
    $('#start').replaceChildren(note ? el('p', note) : '', ...(meta ? [go('Carry on', () => play(true)), el('p', `${metaLine(meta)}. Saved ${ago(meta.at)}.`)] : [go('Step ashore', () => { play(true); game.save(); })]), el('p.or', 'Or take on a scenario'), el('div.picks', SCENARIOS.filter(s => s.goal).map(pick)));
    besideCover(); game.view.rig.jump(); game.view.rig.drift = 0.02;
  };

  // What to open: the state carried over an update, then the newest save, then a first island.
  const mine = store.take('auto'), resumed = !!(kept.on && mine), late = store.takeCloud(), wait = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms, null))]);
  const read = async s => { try { return await Game.read(s.text); } catch (e) { store.report(e, { doing: 'opening a save' }); store.put('spare', s.text, s.meta); return null; } }, newer = c => !!c && (!mine || c.meta.at > mine.meta.at + 5000);
  step('Looking for your island', 0.14); let world = null, from = null, used = resumed ? null : await wait(late, mine ? 700 : 2500);
  for (const s of [newer(used) ? used : null, mine]) if (s && !world) { world = await read(s); if (world) from = s; }
  if (!world) world = await build(1, 'free'); else { step('Raising the hills', 0.9); await breathe(); }
  game.setSpeed(1); game.begin(world, { keep: !!from }); wire(); step('Ready', 1);
  window.sf = { game, panel, hud, host, ready: true, version: VERSION }; // for tests and for poking around in the console
  if (resumed && from) { play(false); hud.say(`Updated to version ${VERSION}`); if (kept.speed !== undefined) game.setSpeed(kept.speed); panel.restore(kept); } else opening(from?.meta, !from && mine && 'Your last island would not open. It is set aside in the menu under Islands, and a report is on its way.');

  // The account's copy can turn up after all that. If the opening screen is still there it takes over, otherwise it is set aside.
  // One at a time: saying yes here lets the next save replace that copy, so it must be in safe hands first.
  const settle = async c => {
    if (!newer(c) || c.meta.at <= (used?.meta.at || 0)) return true; const w = await read(c);
    if (w && body.classList.contains('cover') && !body.classList.contains('wait')) { used = c; game.begin(w, { keep: true }); opening(c.meta); return true; }
    if (w ? !store.put('spare', c.text, c.meta) : store.take('spare')?.meta.at !== c.meta.at) return false; used = c;
    hud.say(w ? 'Your island from another device is here. Open it from the menu, under Islands.' : 'An island from another device would not open here. It is set aside in the menu, under Islands.'); panel.update(); return true;
  };
  let turn = Promise.resolve(); store.cloud.arrived = c => (turn = turn.then(() => settle(c)).catch(() => false)); late.then(store.cloud.arrived);

  // Keep things: when the tab is hidden, when the page is replaced by a new version.
  document.addEventListener('visibilitychange', () => { if (document.hidden && !body.classList.contains('cover')) { game.cloud = 0; game.save(); } }); addEventListener('resize', () => (body.classList.contains('cover') ? besideCover() : panel.lean())); new ResizeObserver(() => { if (!body.classList.contains('cover')) panel.lean(); }).observe($('#panel'));
  game.on('broken', () => stop('The game hit a problem it could not get past', 'A report has been sent and the last autosave is safe.'));
  try { window.claude?.hot?.snapshot(() => { if (body.classList.contains('cover')) return {}; game.save(); return { on: true, speed: game.speed, ...panel.keep() }; }); } catch { /* not running inside the viewer */ }
}

try { const hot = window.claude?.hot; if (hot?.ready) hot.ready(d => boot(d || {})); else boot(hot?.data || {}); } catch { boot(); }
