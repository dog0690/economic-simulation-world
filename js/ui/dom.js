// Small helpers for building the interface: elements, text that keeps itself up to date, and number formats.

export const $ = (s, r = document) => r.querySelector(s);

// el('button.big#go', { onclick, 'aria-label': 'Go' }, 'Go', icon). Strings become text, never markup.
export function el(tag, props, ...kids) {
  const [, name, rest] = /^([a-z0-9-]*)(.*)$/.exec(tag), n = document.createElement(name || 'div');
  for (const m of rest.matchAll(/([.#])([\w-]+)/g)) if (m[1] === '.') n.classList.add(m[2]); else n.id = m[2];
  if (props && (typeof props !== 'object' || props.nodeType || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const k in props || {}) {
    const v = props[k];
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'svg') n.innerHTML = v; else if (k === 'style' && typeof v === 'object') for (const s in v) n.style.setProperty(s, v[s]); else if (k in n && !k.includes('-') && k !== 'list' && k !== 'role') n[k] = v; else n.setAttribute(k, v === true ? '' : v);
  }
  add(n, kids); return n;
}
function add(n, kids) { for (const k of kids) if (Array.isArray(k)) add(n, k); else if (k !== null && k !== undefined && k !== false && k !== '') n.append(k.nodeType ? k : String(k)); }

// Parts of a page that follow the world. Whatever is made inside scoped() is refreshed by calling update().
let scope = null;
export function scoped(build) { const old = scope, jobs = (scope = []); let node; try { node = build(); } finally { scope = old; } return { node, update() { for (const f of jobs) f(); } }; }
export function watch(f) { f(); scope?.push(f); }
export function live(f) { const n = document.createTextNode(''); let last; watch(() => { const v = String(f() ?? ''); if (v !== last) n.data = last = v; }); return n; }
// Rebuilds a list only when something it shows has changed. Whoever had the keyboard focus gets it back.
export function list(box, rows, make, empty) {
  let last, inner;
  watch(() => {
    const r = rows(), key = JSON.stringify(r); if (key === last) { inner?.update(); return; } last = key;
    const a = document.activeElement, at = a && a !== document.body && box.contains(a) ? [...box.children].findIndex(c => c.contains(a)) : -1; let kids = [];
    inner = scoped(() => { kids = r.length ? r.map(make) : empty ? [el('p.quiet', empty)] : []; }); box.replaceChildren(...kids);
    if (at >= 0) box.children[Math.min(at, kids.length - 1)]?.focus({ preventScroll: true });
  });
  return box;
}
// True while a finger or button is down. Refreshing a list just then would swallow the click.
export const press = { down: false };
addEventListener('pointerdown', () => { press.down = true; }, true); for (const n of ['pointerup', 'pointercancel', 'blur']) addEventListener(n, () => { setTimeout(() => { press.down = false; }, 0); }, true);
export const show = (n, on) => { if (n.hidden === !!on) n.hidden = !on; };

// --- Numbers ---
export const whole = x => Math.round(x).toLocaleString('en-US');
export const short = x => { const a = Math.abs(x); return a < 9999.5 ? whole(x) : a < 999500 ? `${+(x / 1000).toFixed(a < 99950 ? 1 : 0)}K` : `${+(x / 1e6).toFixed(1)}M`; };
export const price = x => (x < 9.95 ? x.toFixed(1) : whole(x));
export const coin = x => `${Math.abs(x) < 9.95 && Math.abs(x) > 0.05 ? x.toFixed(1) : short(x)} f`;
export const pct = (x, d = 0) => `${(x * 100).toFixed(d)}%`;
export const signed = x => `${x >= 0.5 ? '+' : ''}${Math.round(x)}%`;
export const plural = (n, one, many = `${one}s`) => `${whole(n)} ${Math.round(n) === 1 ? one : many}`;
export const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
export const and = a => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
