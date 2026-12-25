// What sits over the map: the date, the key figures, speed, prices, names of towns, news as it breaks.

import { GOODS, EVENTS } from '../sim/data.js';
import { active } from '../sim/events.js';
import { $, el, live, list, scoped, price, coin, press } from './dom.js';
import { icon, goodIcon } from './icons.js';
import { spark } from './charts.js';
import { roof, day, left, eventLine, describe } from './words.js';
import { change, dot, talk } from './parts.js';
import { MEASURES, sign, target } from './pages.js';
import { settings } from '../store.js';

const TILES = ['pop', 'gdp', 'cpi', 'unemp', 'gini', 'treasury'], WIDE = { gdp: 1, gini: 1 }, SPEED = [['pause', 'Pause'], ['play', 'Normal speed'], ['fast', 'Three times as fast'], ['faster', 'Twelve times as fast']];

export class Hud {
  constructor(game, panel) {
    this.game = game; this.panel = panel; this.toasts = $('#toasts'); this.hover = $('#hover'); this.map = $('#map');
    $('#speed').replaceChildren(...SPEED.map(([ic, name], i) => el('button', { type: 'button', 'aria-label': name, title: `${name}${i ? ` (${i})` : ' (space)'}`, onclick: () => game.setSpeed(i) }, el('span', { svg: icon(ic) }))));
    $('#corner').replaceChildren(talk('comment', 'Comment', 'tab'), talk('share', 'Share', 'tab')); game.on('speed', () => this.speed()); this.speed();
    game.on('world', w => this.build(w)); game.on('news', n => this.tell(n)); let t = 0; game.on('day', () => { this.stale = true; }); game.on('act', () => this.page?.update()); game.on('frame', dt => { this.follow(); t += dt; if (this.stale && t > 0.25 && !press.down) { t = 0; this.stale = false; this.page.update(); } }); this.pointer();
    addEventListener('keydown', e => this.key(e));
  }
  speed() { [...$('#speed').children].forEach((b, i) => b.setAttribute('aria-pressed', this.game.speed === i)); }

  build(w) {
    const g = this.game, last = k => { const a = w.recent[k], n = a.length, out = []; for (let i = 11; i >= 0; i--) { const d = w.day - i * 8; if (d > 0 && d > w.day - n + 1) out.push(a[d % n]); } return out; };
    this.toasts.replaceChildren(); this.page = scoped(() => {
      $('#date').replaceChildren(el('span', live(() => day(w))));
      $('#stats').replaceChildren(...TILES.map(id => { const m = MEASURES.find(q => q.id === id); return el(WIDE[id] ? 'button.stat.wide' : 'button.stat', { type: 'button', title: m.text, onclick: () => { this.panel.state.measure = id; this.panel.open(id === 'treasury' ? 'treasury' : 'island'); } }, el('span', m.name), el('b', live(() => (id === 'treasury' || id === 'gdp' ? coin(w.stat[id]) : m.fmt(w.stat[id] ?? 0))), spark(() => last(id), 44))); }));
      $('#ticker').replaceChildren(...GOODS.map((q, i) => el('button', { type: 'button', title: q.name, onclick: () => { this.panel.state.good = i; this.panel.open('market'); } }, el('span', { svg: goodIcon(i, 22) }), el('b', live(() => price(w.avg[i]))), change(() => w, () => w.avgHist[i]))));
      list($('#chips'), () => [...w.events.map(e => [EVENTS[e.id].kind, eventLine(w, e), left(e.left), e.town]), ...(w.goal && w.goal.state === 'on' ? [['goal', g.scenario.name, '', -1]] : [])], ([kind, name, time, town]) => el(kind === 'bad' ? 'button.chip' : 'button.chip.good', { type: 'button', onclick: () => (kind === 'goal' ? this.panel.open('island') : town >= 0 ? this.panel.look({ type: 'town', id: town }, true) : this.panel.open('fate')) }, el('span', { svg: icon(kind === 'bad' ? 'warn' : 'star', 18) }), time ? `${name}, ${time}` : name));
      const bad = t => (active(w, 'plague')?.town === t.id ? 'warn' : t.hungry > 0.2 ? 'warn' : active(w, 'fair')?.town === t.id || active(w, 'gold')?.town === t.id ? 'star' : '');
      $('#labels').replaceChildren(...w.towns.map(t => { const s = el('span'); list(s, () => [bad(t)].filter(Boolean), k => el(k === 'star' ? 'span.good' : 'span', { svg: icon(k, 17) })); return el('button.label', { type: 'button', onclick: () => this.panel.look({ type: 'town', id: t.id }, true) }, dot(roof(t)), el('b', t.name), s); }));
    }); this.labels = [...$('#labels').children]; this.again = 0;
  }

  // Keeps the names over their towns. They step aside close in, under whatever sits at the edges, and for each other.
  follow() {
    if (!this.labels) return; const v = this.game.view, w = this.game.world, far = v.rig.dist, on = settings.names !== false && far > 27, pick = this.game.selected?.type === 'town' ? this.game.selected.id : -1, now = performance.now();
    if (now > this.again) { this.again = now + 500; this.wide = this.labels.map(n => n.offsetWidth / 2 + 3); this.edges = ['#plate', '#stats', '#speed', '#ticker'].map(q => $(q).getBoundingClientRect()).filter(r => r.width).map(r => [r.left, r.top, r.right, r.bottom]); this.order = w.towns.map(t => t.id).sort((a, b) => (b === pick) - (a === pick) || w.towns[b].pop - w.towns[a].pop); }
    const taken = this.edges.slice();
    for (const i of this.order) {
      const t = w.towns[i], n = this.labels[i], p = on && v.project(t.x, t.y + 2.6 + far * 0.014, t.z), b = p && [p.x - this.wide[i], p.y - 36, p.x + this.wide[i], p.y], vis = !!b && b[2] > 40 && b[0] < v.width - 40 && b[1] > 0 && b[3] < v.height && !taken.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
      if (vis) taken.push(b); if (p) n.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -100%)`;
      if (n.vis !== vis) { n.vis = vis; n.style.opacity = vis ? 1 : 0; n.style.pointerEvents = vis ? '' : 'none'; n.tabIndex = vis ? 0 : -1; } n.classList.toggle('on', i === pick);
    }
  }

  // News worth interrupting for.
  tell(items) {
    if (document.body.classList.contains('cover')) return; const w = this.game.world;
    for (const n of items.filter(q => q.s > 1).slice(-3)) {
      const to = target(w, n), t = el(n.s > 2 ? 'button.toast.loud' : 'button.toast', { type: 'button', onclick: () => { if (to) this.panel.look(to, true); else this.panel.open('news'); t.remove(); } }, el('span', { svg: icon(sign(n), 20) }), el('span', n.x)); this.toasts.append(t); setTimeout(() => t.remove(), n.s > 2 ? 9000 : 6000);
    }
    const most = innerWidth < 900 ? 1 : 3; while (this.toasts.children.length > most) this.toasts.firstChild.remove();
  }
  say(text) { const t = el('div.toast.loud', { role: 'status' }, el('span', { svg: icon('star', 20) }), el('span', text)); this.toasts.append(t); setTimeout(() => t.remove(), 6000); }

  // Pointing at and picking things on the map.
  pointer() {
    const rig = () => this.game.view.rig; let next = 0;
    this.map.addEventListener('pointerleave', () => { this.hover.hidden = true; });
    this.wire = () => {
      rig().onMove = (x, y, type) => { if (type === 'touch') return; const now = performance.now(); if (now < next) return; next = now + 70; const s = this.game.view.pick(x, y), d = s && describe(this.game.world, s); this.map.classList.toggle('hot', !!d); this.hover.hidden = !d; if (d) { this.hover.replaceChildren(d[0], d[1] ? el('small', d[1]) : ''); const b = this.hover.getBoundingClientRect(); this.hover.style.left = `${Math.min(x + 16, innerWidth - b.width - 8)}px`; this.hover.style.top = `${y + 20 + b.height > innerHeight ? y - b.height - 12 : y + 20}px`; } };
      rig().onTap = (x, y, type) => { if (document.body.classList.contains('cover')) return; const s = this.game.view.pick(x, y, type === 'touch'); this.hover.hidden = true; if (s) { this.panel.look(s, s.type !== 'town' && this.game.view.rig.dist > 60); if (s.type === 'person' || s.type === 'merchant') this.game.follow(null); } else if (this.game.selected) this.panel.close(); };
    };
  }
  key(e) {
    if (e.target.closest?.('input, textarea, select') || e.metaKey || e.ctrlKey || e.altKey || document.body.classList.contains('cover')) return;
    if (e.key === ' ' && !e.target.closest?.('button, summary')) { this.game.toggle(); e.preventDefault(); } else if (['1', '2', '3'].includes(e.key)) this.game.setSpeed(+e.key); else if (e.key === 'Escape' && this.panel.now) this.panel.close();
  }
}
