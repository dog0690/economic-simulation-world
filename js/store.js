// Everything that outlives a visit: saves, settings, feedback and crash reports.
// Saves go to this browser first. When the page has a database they also go to a private corner of it, so an island
// follows its player to other devices. Feedback and crash reports are readable only by the artifact's owner.

import { VERSION } from './notes.js';

const KEY = 'small-fortunes/', PART = 180000;
const local = { get(k) { try { return JSON.parse(localStorage.getItem(KEY + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); return true; } catch { return false; } }, del(k) { try { localStorage.removeItem(KEY + k); } catch { /* nothing to clear */ } } };

let db = null, uid = null, writing = Promise.resolve();
// Resolves once we know whether the page has a database and who is looking. Never holds up the game.
export const online = (async () => { try { const c = window.claude; if (!c?.use) return false; const [d, u] = await Promise.all([c.use('db'), c.use('user')]); uid = u ? await u.id() : null; db = uid ? d : null; return !!db; } catch { return false; } })();
const queue = f => (writing = writing.then(f).catch(() => false));
const limit = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timed out')), ms))]);

// --- Settings ---
export const settings = { quality: 'auto', fate: 1, tips: true, seen: null, ...(local.get('settings') || {}) };
export const keepSettings = () => local.set('settings', settings);

// --- Saves. meta is what the list shows: { at, year, season, day, pop, seed, scenario } ---
// 'spare' holds an island set aside so that nothing overwrites it: one that would not open, or one that arrived late from the account.
export const SLOTS = ['auto', 'one', 'two', 'three', 'spare'];
export function slots() { return SLOTS.map(id => ({ id, meta: local.get(`save/${id}`)?.meta || null })); }
export function put(id, text, meta) { return local.set(`save/${id}`, { meta, text }); }
export const take = id => local.get(`save/${id}`);
export const drop = id => local.del(`save/${id}`);

const cloudDoc = (n = '') => db.doc(`data/users/${uid}/world${n}`);
let cloudAt = 0, seenAt = 0; // seenAt: the account's copy this session has loaded, set aside or written itself
export const cloud = { arrived: async () => true };
// Never writes over an island this session has not seen, such as one from another device: arrived() loads it or sets it aside first.
export function putCloud(text, meta) {
  if (!db) return Promise.resolve(false);
  return queue(async () => {
    const s = await limit(cloudDoc().get(), 30000), old = s.exists ? s.data() : null; if (!old && s.metadata?.fromCache) return false;
    if (old && old.at !== seenAt) { const c = await takeCloud(); if (!c || !(await cloud.arrived(c))) return false; seenAt = c.meta.at; }
    // One document holds up to 256 KB, so big islands go in parts. The first is written last and names the others, which take turns
    // between two sets, so a save cut off half way leaves the one before it whole.
    const parts = [], set = old?.set === 'a' ? 'b' : 'a'; for (let i = 0; i < text.length; i += PART) parts.push(text.slice(i, i + PART));
    for (let i = parts.length - 1; i > 0; i--) await cloudDoc(`-${set}${i}`).set({ at: meta.at, text: parts[i] });
    await cloudDoc().set({ meta, at: meta.at, set, parts: parts.length, text: parts[0] }); cloudAt = seenAt = meta.at; return true;
  });
}
export async function takeCloud() {
  if (!(await online)) return null;
  try {
    const s = await limit(cloudDoc().get(), 30000); if (!s.exists) return null; const d = s.data(); let text = d.text;
    for (let i = 1; i < d.parts; i++) { const p = await limit(cloudDoc(`-${d.set}${i}`).get(), 30000); if (!p.exists || p.data().at !== d.at) return null; text += p.data().text; }
    cloudAt = d.at; return { meta: d.meta, text };
  } catch { return null; }
}
export const cloudTime = () => cloudAt;

// --- Notes to the developer. One document per person and kind, holding the latest few entries. ---
async function append(kind, entry, most) {
  if (!(await online)) return false;
  return queue(async () => { const ref = db.doc(`${kind}/${uid}`), s = await limit(ref.get(), 30000), had = s.exists ? s.data().items || [] : []; if (!s.exists && s.metadata?.fromCache) return false; await ref.set({ items: [...had, { at: new Date().toISOString(), v: VERSION, ...entry }].slice(-most) }); return true; });
}
export const sendFeedback = (kind, text, where) => append('feedback', { kind, text: text.slice(0, 2000), where }, 40);

// Crash reports carry the error, the version and where the island had got to. Nothing about the person playing.
const seen = new Map();
export function report(error, where = {}) {
  const msg = String(error?.message || error).slice(0, 300), stack = String(error?.stack || '').split('\n').slice(0, 6).map(l => l.trim().replace(/https?:\/\/[^\s)]*\/(js|dev)\//g, '$1/')).join('\n').slice(0, 900), n = (seen.get(msg) || 0) + 1; seen.set(msg, n);
  if (n > 1 || seen.size > 12) return; const e = { msg, stack, ...where }; local.set('crash', { at: Date.now(), v: VERSION, ...e }); append('crashes', e, 25);
}
// Once per play session and island year: a few numbers on how the economy is doing, for balancing.
export const health = numbers => append('health', numbers, 60);
