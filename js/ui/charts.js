// Charts on canvas: lines, candles, supply and demand, and bars made of plain rows.
// One axis each, hairline grid, text in text colours, and a hover readout. Every chart can also be read as a table.

import { el, watch, price, whole } from './dom.js';

// Canvas cannot read light-dark(), so colours are resolved by an element that wears them. Kept until the theme changes.
const dark = matchMedia('(prefers-color-scheme: dark)'), probe = el('i', { hidden: true }), known = new Map(); let theme = null;
function css(_, k) { const now = `${document.documentElement.dataset.theme}${dark.matches}`; if (now !== theme) { theme = now; known.clear(); } let v = known.get(k); if (!v) { if (!probe.isConnected) document.body.append(probe); probe.style.color = `var(${k})`; v = getComputedStyle(probe).color; known.set(k, v); } return v; }
const FACE = '500 13px Asap, "Segoe UI", system-ui, sans-serif';
const nice = (lo, hi, n = 4) => { const raw = (hi - lo || 1) / n, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].find(k => k * p >= raw) * p, out = []; for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + s * 1e-6; v += s) out.push(+v.toPrecision(12)); return out; };

// A canvas with a hover readout. draw(ctx, w, h, colours, pointer) returns { x, rows: [[label, value, colour]] } for the readout, or nothing.
function board(height, label, draw) {
  const cv = el('canvas', { tabIndex: 0, role: 'img', 'aria-label': label }), tip = el('div.tip', { hidden: true, 'aria-live': 'polite' }), box = el('div.chart', { style: { height: `${height}px` } }, cv, tip);
  let at = null, w = 0, spots = 1;
  const paint = () => {
    w = box.clientWidth; if (!w) return; const r = Math.min(3, devicePixelRatio || 1), W = Math.round(w * r), H = Math.round(height * r); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const x = cv.getContext('2d'); x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, w, height); x.font = FACE; x.lineJoin = x.lineCap = 'round';
    const c = { ink: css(cv, '--ink'), soft: css(cv, '--soft'), line: css(cv, '--rule'), panel: css(cv, '--panel'), main: css(cv, '--mark'), warm: css(cv, '--warm'), cool: css(cv, '--cool') }, hit = draw(x, w, height, c, at); spots = hit?.n || spots;
    if (at !== null && hit && hit.rows) { tip.replaceChildren(...hit.rows.map(([a, b, col]) => el('div', col ? el('i', { style: { background: col } }) : '', el('b', b), ` ${a}`))); tip.hidden = false; const tw = tip.offsetWidth; tip.style.left = `${Math.max(0, Math.min(w - tw, hit.x > w / 2 ? hit.x - tw - 12 : hit.x + 12))}px`; } else tip.hidden = true;
  };
  cv.addEventListener('pointermove', e => { at = e.offsetX / w; paint(); }); cv.addEventListener('pointerdown', e => { at = e.offsetX / w; paint(); }); cv.addEventListener('pointerleave', () => { at = null; paint(); }); cv.addEventListener('blur', () => { at = null; paint(); });
  cv.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { at = Math.min(1, Math.max(0, (at ?? 1) + d / spots)); e.preventDefault(); paint(); } });
  box.watcher = new ResizeObserver(paint); box.watcher.observe(box); watch(paint); return Object.assign(box, { paint });
}
const tick = v => (v === 0 ? '0' : Number.isInteger(v) && v < 1000 ? String(v) : price(v));
function axes(x, w, h, c, lo, hi, fmt, foot = 20) {
  const ticks = nice(lo, hi), left = Math.max(...ticks.map(t => x.measureText(fmt(t)).width)) + 8, top = 10, bot = h - foot, Y = v => bot - ((v - lo) / (hi - lo || 1)) * (bot - top);
  x.strokeStyle = c.line; x.fillStyle = c.soft; x.lineWidth = 1; x.textAlign = 'right'; x.textBaseline = 'middle';
  for (const t of ticks) { const y = Math.round(Y(t)) + 0.5; x.beginPath(); x.moveTo(left, y); x.lineTo(w, y); x.stroke(); x.fillText(fmt(t), left - 7, y); } return { left, top, bot, Y };
}
const foot = (x, w, h, c, left, a, b) => { x.fillStyle = c.soft; x.textBaseline = 'alphabetic'; x.textAlign = 'left'; x.fillText(a, left, h - 3); x.textAlign = 'right'; x.fillText(b, w, h - 3); };
const table = (heads, rows) => el('details.numbers', el('summary', 'See the numbers'), el('table', el('thead', el('tr', heads.map(t => el('th', t)))), (() => { const b = el('tbody'); watch(() => { b.replaceChildren(...rows().map(r => el('tr', r.map(v => el('td', v))))); }); return b; })()));

// One measure over time. data() gives { x: [day...], y: [value...] }.
export function lineChart({ data, fmt, when, label, height = 176, zero = false, mark }) {
  const chart = board(height, label, (x, w, h, c, at) => {
    const { x: X, y: V } = data(), n = V.length; if (n < 2) { x.fillStyle = c.soft; x.textAlign = 'center'; x.fillText('The first readings are on their way', w / 2, h / 2); return null; }
    let lo = Math.min(...V), hi = Math.max(...V); const ref = mark?.(); if (ref !== undefined && ref !== null) { lo = Math.min(lo, ref); hi = Math.max(hi, ref); } const pad = (hi - lo) * 0.12 || Math.abs(hi) * 0.1 || 1; lo = zero ? 0 : Math.max(lo >= 0 ? 0 : -Infinity, lo - pad); hi += pad;
    const { left, bot, Y } = axes(x, w, h, c, lo, hi, fmt), right = w - 6, Q = i => left + 2 + ((X[i] - X[0]) / (X[n - 1] - X[0] || 1)) * (right - left - 2);
    x.beginPath(); for (let i = 0; i < n; i++) x.lineTo(Q(i), Y(V[i])); x.strokeStyle = c.main; x.lineWidth = 2; x.stroke(); x.lineTo(Q(n - 1), bot); x.lineTo(Q(0), bot); x.closePath(); x.globalAlpha = 0.1; x.fillStyle = c.main; x.fill(); x.globalAlpha = 1;
    if (ref !== undefined && ref !== null) { x.setLineDash([6, 4]); x.lineWidth = 1.5; x.strokeStyle = c.soft; x.beginPath(); x.moveTo(left, Y(ref)); x.lineTo(w, Y(ref)); x.stroke(); x.setLineDash([]); x.fillStyle = c.ink; x.textAlign = 'left'; x.textBaseline = 'bottom'; x.fillText(`Goal ${fmt(ref)}`, left + 6, Y(ref) - 4); }
    foot(x, w, h, c, left, when(X[0]), when(X[n - 1]));
    let k = n - 1; if (at !== null) { const px = at * w; for (let i = 0, d = Infinity; i < n; i++) { const e = Math.abs(Q(i) - px); if (e < d) { d = e; k = i; } } x.strokeStyle = c.soft; x.lineWidth = 1; x.beginPath(); x.moveTo(Q(k), 10); x.lineTo(Q(k), bot); x.stroke(); }
    x.beginPath(); x.arc(Q(k), Y(V[k]), 4.5, 0, 7); x.fillStyle = c.main; x.strokeStyle = c.panel; x.lineWidth = 2; x.fill(); x.stroke(); return { x: Q(k), n, rows: [[when(X[k]), fmt(V[k])]] };
  });
  return el('div', chart, table(['When', 'Value'], () => { const { x: X, y: V } = data(), s = Math.max(1, Math.ceil(V.length / 10)), out = []; for (let i = V.length - 1; i >= 0; i -= s) out.push([when(X[i]), fmt(V[i])]); return out; }));
}

// Prices as candles: each covers a few days, from the first price to the last, with a wick to the highest and lowest. Trade volume sits below.
export function candles({ data, when, label, height = 212 }) {
  const chart = board(height, label, (x, w, h, c, at) => {
    const K = data(); if (!K.length) return null; const n = K.length, room = 38, hiV = Math.max(...K.map(k => k.v), 1), lo0 = Math.min(...K.map(k => k.lo)), hi0 = Math.max(...K.map(k => k.hi)), pad = (hi0 - lo0) * 0.1 || hi0 * 0.1;
    const { left, bot, Y } = axes(x, w, h - room, c, Math.max(0, lo0 - pad), hi0 + pad, tick, 8), step = (w - left - 4) / n, bw = Math.max(2, Math.min(14, step - 2)), Q = i => left + 2 + step * (i + 0.5), base = h - 20;
    K.forEach((k, i) => { const up = k.c >= k.o, col = up ? c.warm : c.cool, y0 = Y(Math.max(k.o, k.c)), y1 = Y(Math.min(k.o, k.c)); x.strokeStyle = x.fillStyle = col; x.lineWidth = 1.5; x.beginPath(); x.moveTo(Q(i), Y(k.hi)); x.lineTo(Q(i), Y(k.lo)); x.stroke(); x.beginPath(); x.roundRect(Q(i) - bw / 2, y0, bw, Math.max(2, y1 - y0), Math.min(2, bw / 3)); x.fill(); x.fillStyle = c.soft; x.globalAlpha = 0.45; const vh = (k.v / hiV) * (room - 10); x.beginPath(); x.roundRect(Q(i) - bw / 2, base - vh, bw, vh, [Math.min(2, bw / 3), Math.min(2, bw / 3), 0, 0]); x.fill(); x.globalAlpha = 1; });
    foot(x, w, h, c, left, when(K[0].d), when(K[n - 1].d)); if (at === null) return { n }; const i = Math.max(0, Math.min(n - 1, Math.floor((at * w - left - 2) / step))), k = K[i]; x.strokeStyle = c.soft; x.lineWidth = 1; x.beginPath(); x.moveTo(Q(i), 6); x.lineTo(Q(i), base); x.stroke(); return { x: Q(i), n, rows: [[when(k.d), `${price(k.c)} f`], ['low to high', `${price(k.lo)} to ${price(k.hi)}`], ['traded a day', whole(k.v)]] };
  });
  return el('div', chart, table(['When', 'Price', 'Low', 'High', 'Traded'], () => data().filter((_, i, a) => (a.length - 1 - i) % 4 === 0).reverse().map(k => [when(k.d), price(k.c), price(k.lo), price(k.hi), whole(k.v)])));
}

// Today's sealed bids and offers for one good in one town, stacked up as curves. They cross at the price.
export function crossing({ book, unit, label, height = 210 }) {
  return board(height, label, (x, w, h, c, at) => {
    const b = book(), B = (b?.bids || []).filter(o => o.q > 0), A = (b?.asks || []).filter(o => o.q > 0); if (!B.length && !A.length) { x.fillStyle = c.soft; x.textAlign = 'center'; x.fillText('Nobody came to market today', w / 2, h / 2); return null; }
    const p = b.p, top = p * 2.4, end = l => l.reduce((s, o) => s + o.q, 0), see = B.reduce((s, o) => s + (o.p > p * 0.45 ? o.q : 0), 0), most = Math.max(4, b.q * 1.9, Math.min(end(A), Math.max(b.q * 2.6, see)), Math.min(see, b.q * 3)), { left, bot, top: t0, Y } = axes(x, w, h, c, 0, top, tick), X = q => left + (Math.min(q, most) / most) * (w - left - 8);
    const curve = (l, col) => { let q = 0; x.save(); x.beginPath(); x.rect(left, t0, w - left, bot - t0); x.clip(); x.beginPath(); l.forEach((o, i) => { if (!i) x.moveTo(X(0), Y(o.p)); x.lineTo(X(q), Y(o.p)); q += o.q; x.lineTo(X(q), Y(o.p)); }); x.strokeStyle = col; x.lineWidth = 2.5; x.stroke(); x.restore(); return q; };
    curve(B, c.warm); curve(A, c.cool); foot(x, w, h, c, left, '0', `${whole(most)} ${unit}s`);
    const name = (t, col, l, near) => { if (!l.length) return; let q = 0, o = l[0]; for (o of l) { q += o.q; if (q >= most * near) break; } const px = Math.max(left + 14, Math.min(X(Math.min(q, most * near)), w - x.measureText(t).width - 20)), py = Math.max(t0 + 16, Math.min(bot - 10, Y(Math.min(o.p, top)) - 12)); x.fillStyle = col; x.beginPath(); x.arc(px, py, 4, 0, 7); x.fill(); x.lineWidth = 4; x.strokeStyle = c.panel; x.textAlign = 'left'; x.textBaseline = 'middle'; x.strokeText(t, px + 8, py); x.fillStyle = c.ink; x.fillText(t, px + 8, py); };
    name('Buyers', c.warm, B, 0.1); name('Sellers', c.cool, A, 0.8);
    if (b.q > 0) { const cx = X(b.q), cy = Y(p); x.setLineDash([6, 4]); x.strokeStyle = c.soft; x.lineWidth = 1.5; x.beginPath(); x.moveTo(left, cy); x.lineTo(cx, cy); x.lineTo(cx, bot); x.stroke(); x.setLineDash([]); x.beginPath(); x.arc(cx, cy, 5.5, 0, 7); x.fillStyle = c.ink; x.strokeStyle = c.panel; x.lineWidth = 2; x.fill(); x.stroke(); }
    if (at === null) return null; const q = Math.max(0, ((at * w - left) / (w - left - 8)) * most), up = l => { let s = 0; for (const o of l) { s += o.q; if (s >= q) return o.p; } return null; }, d = up(B), s = up(A); x.strokeStyle = c.soft; x.lineWidth = 1; x.beginPath(); x.moveTo(X(q), t0); x.lineTo(X(q), bot); x.stroke();
    return { x: X(q), n: 30, rows: [[`the ${whole(Math.max(1, q))}${['th', 'st', 'nd', 'rd'][(v => (v % 100 > 10 && v % 100 < 14 ? 0 : v % 10 < 4 ? v % 10 : 0))(Math.round(Math.max(1, q)))]} ${unit}`, 'For'], ['a buyer would pay', d ? `${price(d)} f` : 'nothing', c.warm], ['a seller would take', s ? `${price(s)} f` : 'no offer', c.cool]] };
  });
}

// A tiny trend: a quiet line with the latest value marked.
export function spark(get, w = 56, h = 18) {
  const cv = el('canvas.spark', { 'aria-hidden': 'true', style: { width: `${w}px`, height: `${h}px` } });
  watch(() => { const v = get(); if (v.length < 2) return; const r = Math.min(3, devicePixelRatio || 1); if (cv.width !== w * r) { cv.width = w * r; cv.height = h * r; } const x = cv.getContext('2d'), lo = Math.min(...v), hi = Math.max(...v), Y = q => h - 4 - ((q - lo) / (hi - lo || 1)) * (h - 8), X = i => 1 + (i / (v.length - 1)) * (w - 6); x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, w, h); x.beginPath(); v.forEach((q, i) => x.lineTo(X(i), Y(q))); x.strokeStyle = css(cv, '--faint'); x.lineWidth = 1.5; x.lineJoin = 'round'; x.stroke(); x.beginPath(); x.arc(X(v.length - 1), Y(v[v.length - 1]), 2.5, 0, 7); x.fillStyle = css(cv, '--mark'); x.fill(); });
  return cv;
}

// Labelled bars. rows() gives [{ id, name, v, text, on, dot, sub }]; pick makes them buttons.
export function bars(rows, { pick, title } = {}) {
  const box = el('div.bars', title ? { role: 'group', 'aria-label': title } : null), made = new Map();
  watch(() => {
    const R = rows(), top = Math.max(1e-9, ...R.map(r => r.v));
    if (R.length !== box.children.length || R.some((r, i) => box.children[i].dataset.id !== String(r.id))) { made.clear(); box.replaceChildren(...R.map(r => { const m = { name: el('span.n'), sub: el('small'), fill: el('i'), val: el('b') }; m.row = el(pick ? 'button.bar' : 'div.bar', pick ? { type: 'button', onclick: () => pick(r.id) } : null, el('span.l', r.dot ? el('span.roof', { style: { background: r.dot } }) : '', m.name, m.sub), el('span.t', m.fill), m.val); m.row.dataset.id = r.id; made.set(r.id, m); return m.row; })); }
    for (const r of R) { const m = made.get(r.id); m.name.textContent = r.name; m.sub.textContent = r.sub || ''; m.fill.style.width = `${Math.max(1, (r.v / top) * 100)}%`; m.val.textContent = r.text; m.row.classList.toggle('on', !!r.on); if (pick) m.row.setAttribute('aria-pressed', !!r.on); }
  });
  return box;
}
