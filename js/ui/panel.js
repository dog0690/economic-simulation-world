// The panel at the side, or the sheet at the bottom on a phone. Knows which page is open and keeps it fresh.

import { $, el, scoped, press } from './dom.js';
import { icon } from './icons.js';
import { island, market, people, treasury, fate, news } from './pages.js';
import { LOOK } from './look.js';
import { menu } from './menu.js';
import { settings } from '../store.js';
import { VERSION } from '../notes.js';

const TABS = [['island', 'Island', '#1a8b9c', island], ['market', 'Market', '#e08f12', market], ['people', 'People', '#c43c66', people], ['treasury', 'Treasury', '#cc4224', treasury], ['fate', 'Fate', '#5b5aa6', fate], ['news', 'News', '#1f4c5b', news], ['menu', 'Menu', '#8a4b2a', menu]];

export class Panel {
  constructor(game, host) {
    this.game = game; this.host = host; this.state = {}; this.trail = []; this.parts = new Map(); this.root = $('#panel'); this.now = null;
    this.tabs = Object.fromEntries(TABS.map(([id, name]) => [id, el(id === 'menu' ? 'button.menu' : 'button', { type: 'button', onclick: () => (this.now?.name === id && document.body.classList.contains('open') ? this.close() : this.open(id)) }, el('span', { svg: icon(id) }), name)])); $('#tabs').replaceChildren(...Object.values(this.tabs)); this.badge();
    game.on('world', () => { this.trail = []; this.state = { measure: this.state.measure }; if (this.now) this.open(this.now.name === 'look' ? 'island' : this.now.name); });
    game.on('day', () => { this.stale = true; }); game.on('act', () => this.update()); game.on('follow', () => this.update()); game.on('lens', () => this.update()); let t = 0; game.on('frame', dt => { t += dt; if (this.stale && t > 0.28 && !press.down) { t = 0; this.stale = false; this.update(); } });
  }
  badge() { this.tabs.menu.classList.toggle('dot', settings.seen !== VERSION && settings.seen !== null); }

  open(name, arg) { if (name !== 'look') this.trail = []; this.show({ name, arg }); if (name !== 'look' && this.game.selected) this.game.select(null, { page: false }); }
  // Opens a page about one thing. fly also moves the camera to it.
  look(sel, fly = false) { if (sel.type === 'town' || LOOK[sel.type]) { if (this.now && !(this.now.name === 'look' && this.now.arg.type === sel.type && this.now.arg.id === sel.id)) this.trail.push({ ...this.now, top: this.body?.scrollTop }); if (this.trail.length > 20) this.trail.shift(); this.show({ name: 'look', arg: sel }); this.game.select(sel, { look: fly, page: false }); } }
  back() { const p = this.trail.pop(); if (!p) { this.open('island'); return; } this.show(p); this.game.select(p.name === 'look' ? p.arg : null, { page: false }); if (p.top) this.body.scrollTop = p.top; }
  close() { this.root.hidden = true; document.body.classList.remove('open', 'sheet'); this.now = null; this.game.trade(undefined); this.game.select(null, { page: false }); this.mark(); this.lean(); }

  show(page) {
    this.now = page; this.parts.clear(); const { name, arg } = page, T = TABS.find(t => t[0] === name); let color = T?.[2], title = T?.[1] || '', sub = null; if (name !== 'market') this.game.lens !== undefined && this.game.trade(undefined);
    const built = scoped(() => { let body; if (name === 'look') { const p = LOOK[arg.type]?.(this.game, this, arg); if (p) { ({ title, sub, color, body } = p); } else { title = 'Gone'; color = '#4d6a73'; body = [el('p', 'This one is no longer on the island.')]; } } else body = T[3](this.game, this, arg); return el('div.body', { tabIndex: -1 }, body); });
    this.page = built; this.body = built.node; this.root.style.setProperty('--awning', color); this.root.setAttribute('aria-label', title);
    this.root.replaceChildren(el('div.head', name === 'look' ? el('button.round', { type: 'button', 'aria-label': 'Back', onclick: () => this.back() }, el('span', { svg: icon('back') })) : '', el('h2', title, sub ? el('div.sub', sub) : ''), el('button.round', { type: 'button', 'aria-label': 'Close', onclick: () => this.close() }, el('span', { svg: icon('close') }))), this.body);
    this.root.hidden = false; document.body.classList.add('open', 'sheet'); this.mark(); this.lean(); this.update();
  }
  // A piece of a page that is rebuilt on its own, such as the chart under a row of choices.
  part(box, draw) { const s = scoped(() => { const f = document.createDocumentFragment(); for (const n of [draw()].flat(4)) if (n) f.append(n.nodeType ? n : String(n)); return f; }); box.replaceChildren(s.node); this.parts.set(box, s); }
  update() { if (this.root.hidden || !this.page) return; try { this.page.update(); for (const s of this.parts.values()) s.update(); } catch (e) { this.game.fail(e); this.close(); } }
  mark() { for (const id in this.tabs) { const on = this.now?.name === id || (this.now?.name === 'look' && this.trail[0]?.name === id); this.tabs[id].setAttribute('aria-current', on); } }

  get small() { return innerWidth < 900; }
  // Tells the camera how much of the map is covered.
  lean(now) {
    const r = this.game.view.rig; if (!r) return; const open = !this.root.hidden, l = r.lean;
    if (this.small) { l.x = 0; l.y = open ? $('#map').clientHeight - this.root.getBoundingClientRect().top : 50; l.top = Math.max($('#plate').getBoundingClientRect().bottom, $('#stats').getBoundingClientRect().bottom); } else { l.x = 72 + (open ? this.root.offsetWidth : 0); l.y = 70; l.top = 78; }
    r.settle(now);
  }
  // What a player would miss if the page were replaced by a new version: the open page, the choices on it, half-written words.
  keep() { const typed = {}; for (const n of this.root.querySelectorAll('input[id]:not([type=range]), textarea[id]')) if (n.value) typed[n.id] = n.value; return JSON.parse(JSON.stringify({ page: this.now && { name: this.now.name, arg: this.now.arg }, state: this.state, typed })); }
  restore({ page, state, typed = {} }) { Object.assign(this.state, state); if (page === null) this.close(); if (!page) return; if (page.name === 'look') this.look(page.arg); else this.open(page.name, page.arg); for (const id in typed) { const n = document.getElementById(id); if (n && !n.value) n.value = typed[id]; } }
  travel(...a) { return this.host.travel(...a); }
  redraw() { this.host.redraw(); }
}
