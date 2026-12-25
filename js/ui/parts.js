// Pieces shared by several pages.

import { el, live, list, watch, whole, pct } from './dom.js';
import { icon } from './icons.js';
import { roof, moving, drift } from './words.js';

export const dot = color => el('span.roof', { style: { background: color } });
// A button that opens whatever it names. kind is 'home', 'firm', 'merchant', 'town' or 'person'.
export const go = (ui, type, id, text) => el('button.link', { type: 'button', onclick: () => ui.look({ type, id }) }, text);
export const change = (w, arr) => { const n = el('span.move'); watch(() => { const p = drift(w(), arr()), k = moving(p); n.className = `move ${k}`; n.textContent = k === 'flat' ? 'steady' : `${Math.abs(Math.round(p))}%`; n.title = 'Against 30 days ago'; }); return n; };
const text = v => (typeof v === 'function' ? live(v) : v);
export const fact = (name, value) => el('div', el('span', text(name)), el('b', text(value)));
export const townRow = (ui, t, value, sub) => el('button.row', { type: 'button', onclick: () => ui.look({ type: 'town', id: t.id }, true) }, dot(roof(t)), el('span.n', t.name, sub ? el('small', sub) : ''), el('b', value));
export const seg = (label, options, get, set) => { const box = el('div.seg', { role: 'group', 'aria-label': label }, options.map(([v, name]) => el('button', { type: 'button', onclick: () => set(v), 'data-v': String(v) }, name))); watch(() => { for (const b of box.children) b.setAttribute('aria-pressed', b.dataset.v === String(get())); }); return box; };
export const tags = (label, options, get, set) => { const box = el('div.tags', { role: 'group', 'aria-label': label }, options.map(([v, name]) => el('button.tag', { type: 'button', onclick: () => set(v), 'data-v': String(v) }, name))); watch(() => { for (const b of box.children) b.setAttribute('aria-pressed', b.dataset.v === String(get())); }); return box; };
export const meter = (get, label) => { const i = el('i'), m = el('div.meter', { role: 'progressbar', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': 100 }, i); watch(() => { const v = Math.round(Math.max(0, Math.min(1, get())) * 100); i.style.width = `${v}%`; m.setAttribute('aria-valuenow', v); }); return m; };
export function goalCard(game) {
  const box = el('div.goal'); watch(() => { const g = game.world.goal; box.hidden = !g; });
  const sc = () => game.scenario, now = () => game.world.stat[sc().goal?.stat], g = () => game.world.goal;
  const fmt = v => (v === null || v === undefined ? 'too early to say' : sc().goal.stat === 'gini' ? Math.round(v * 100) : whole(v)), limit = () => fmt(sc().goal?.below ?? sc().goal?.above ?? 0);
  if (!game.world.goal || !sc().goal) return box;
  box.append(el('h3', sc().name), el('p', sc().text), el('p', live(() => (g()?.state === 'won' ? 'You did it. The island is yours to keep running.' : g()?.state === 'lost' ? 'Not this time. The island plays on, or you can start again from the menu.' : `Now ${fmt(now())}, needs to be under ${limit()}. ${sc().goal.hold ? `Held for ${g()?.held || 0} of ${sc().goal.hold} days. ` : ''}${Math.max(0, Math.ceil((g().ends - game.world.day) / 30))} seasons left.`))), meter(() => { const w = game.world, a = g(); return a ? (sc().goal.hold ? a.held / sc().goal.hold : (w.day - w.epoch) / (a.ends - w.epoch)) : 0; }, 'Progress')); return box;
}
// The page's own look for the platform's comment and share controls. They stay hidden wherever those are not on offer.
export const talk = (kind, name, look = 'btn') => el(`claude-${kind}`, { hidden: true }, el(`button.${look}`, { type: 'button' }, el('span', { svg: icon(kind, look === 'btn' ? 20 : 24) }), name));
export const pressed = (n, get) => { watch(() => n.setAttribute('aria-pressed', !!get())); return n; };
export { icon, list, pct };
