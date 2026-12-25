// The menu: islands and saves, patch notes, feedback, settings and help.

import { SCENARIOS, SEASONS } from '../sim/data.js';
import { el, live, whole } from './dom.js';
import { seg, tags, goalCard, talk } from './parts.js';
import { VERSION, NOTES, PLANS } from '../notes.js';
import * as store from '../store.js';
import { Game } from '../game.js';

const NAME = { auto: 'Autosave', one: 'Slot one', two: 'Slot two', three: 'Slot three', spare: 'Set aside' };
export const metaLine = m => { const sc = SCENARIOS.find(s => s.id === m.scenario); return `${sc && sc.id !== 'free' ? `${sc.name}. ` : ''}${SEASONS[m.season]}, year ${m.year}, ${whole(m.pop)} people`; };
export const ago = at => { const m = (Date.now() - at) / 60000; return m < 1.5 ? 'just now' : m < 60 ? `${Math.round(m)} minutes ago` : m < 1440 ? `${Math.round(m / 60)} hour${Math.round(m / 60) === 1 ? '' : 's'} ago` : new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'long' }); };
const nice = iso => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
const KIND = { new: 'New', better: 'Better', fixed: 'Fixed' };

export function menu(game, ui, tab) {
  const st = ui.state; st.menu = tab || st.menu || 'islands'; const box = el('div'), PART = { islands, notes, feedback, settings };
  const draw = () => PART[st.menu](game, ui); ui.part(box, draw); if (st.menu === 'notes') { store.settings.seen = VERSION; store.keepSettings(); ui.badge(); }
  return [el('div.ours', talk('comment', 'Comment'), talk('share', 'Share')), seg('Menu', [['islands', 'Islands'], ['notes', 'Updates'], ['feedback', 'Feedback'], ['settings', 'Settings']], () => st.menu, v => { ui.open('menu', v); }), box];
}

function islands(game, ui) {
  const msg = el('p.hint', { role: 'status' }), say = t => { msg.textContent = t; }, seed = el('input#seed', { type: 'number', min: 1, max: 999999, step: 1, inputMode: 'numeric', placeholder: 'Any number', 'aria-label': 'Island number' }), code = el('textarea#code', { placeholder: 'Paste a save here', 'aria-label': 'Save text', spellcheck: false });
  const rows = el('div.rows'), fill = () => rows.replaceChildren(...store.slots().filter(s => s.id !== 'spare' || s.meta).map(({ id, meta }) => el('div.row', el('span.n', NAME[id], el('small', meta ? `${metaLine(meta)}. Saved ${ago(meta.at)}` : 'Empty')), meta ? el('button.btn', { type: 'button', onclick: async () => { say('Opening it'); try { const s = store.take(id); await ui.travel(() => Game.read(s.text), { keep: true }); if (id === 'spare') store.drop(id); } catch (e) { say(`That save would not open. ${e.message}`); } } }, 'Open') : '', id !== 'auto' && id !== 'spare' ? el('button.btn', { type: 'button', onclick: async () => { const ok = await game.save(id); fill(); say(ok ? `Saved to ${NAME[id].toLowerCase()}.` : 'This browser would not keep the save. Copy it as text instead.'); } }, 'Save') : ''))); fill();
  const start = (n, sc) => ui.travel(null, { seed: n, scenario: sc });
  return [
    goalCard(game), el('p.quiet', live(() => `Island number ${game.world.seed}`)), msg, rows,
    el('h3', 'A new island'), el('p', 'Every number makes a different one, with its own coast, towns and families. The autosave is replaced once you set off.'),
    el('div.act', el('div', { style: { flex: '1 1 130px' } }, seed), el('button.btn', { type: 'button', onclick: () => start(Math.max(1, Math.round(+seed.value) || 1 + Math.floor(Math.random() * 99999))) }, 'Set sail')),
    el('h3', 'Scenarios'), SCENARIOS.filter(s => s.goal).map(s => el('div.event', el('b', s.name), el('p', s.text), el('button.btn', { type: 'button', onclick: () => start(s.seed, s.id) }, 'Play'))),
    el('h3', 'Move a save by hand'), el('p.quiet', 'Copy this island as text to keep it somewhere safe or share it. Paste one below to open it.'), code,
    el('div.act', el('button.btn', { type: 'button', onclick: async () => { const text = await game.text(); code.value = text; try { await navigator.clipboard.writeText(text); say('Copied.'); } catch { code.select(); say('Select the text below and copy it.'); } } }, 'Copy this island'), el('button.btn', { type: 'button', onclick: async () => { try { const w = await Game.read(code.value); await ui.travel(async () => w, { keep: true }); } catch (e) { say(`That text is not a save this version can read. ${e.message || ''}`); } } }, 'Open pasted save')),
  ];
}

function notes() {
  return [
    el('p.lead', `You are playing version ${VERSION}. A new one comes out every week.`),
    NOTES.map(n => [el('h3', `${n.v} ${n.title}`), el('p.quiet', nice(n.date)), n.items.map(([k, t]) => el('div.note', el('b', KIND[k] || k), el('span', t)))]),
    el('h3', 'In the works'), PLANS.map(p => el('div.note', el('b', p.v), el('span', el('strong', p.title), `. ${p.text}`))),
  ];
}

function feedback(game, ui) {
  const st = ui.state, text = el('textarea#say', { placeholder: 'What broke, what felt off, or what you would like to see', 'aria-label': 'Your message', maxLength: 2000, value: st.draft || '', oninput: () => { st.draft = text.value; } }), msg = el('p.hint', { role: 'status' }); st.kind ||= 'idea';
  const w = game.world, send = el('button.go', { type: 'button', onclick: async () => { if (text.value.trim().length < 3) { msg.textContent = 'Write a few words first.'; return; } send.disabled = true; msg.textContent = 'Sending'; const ok = await store.sendFeedback(st.kind, text.value.trim(), { seed: w.seed, day: w.day, scenario: w.scenario }); send.disabled = false; if (ok) { text.value = st.draft = ''; msg.textContent = 'Got it. It will be read before the next update.'; } else msg.textContent = 'It could not be sent from here. Leave a comment on the page instead.'; } }, 'Send');
  return [el('p', 'Every message is read before the next weekly update. It goes in with the island number and the date on the island.'), seg('What is it about', [['bug', 'A bug'], ['idea', 'An idea'], ['other', 'Other']], () => st.kind, v => { st.kind = v; ui.update(); }), text, el('div.act', send), msg];
}

function settings(game, ui) {
  const S = store.settings, saved = el('p.quiet', live(() => { const a = store.slots()[0].meta, c = store.cloudTime(); return a ? `Last saved ${ago(a.at)} in this browser${c ? `, and ${ago(c)} to your account` : ''}.` : 'Not saved yet.'; }));
  return [
    el('h3', 'Picture'), seg('Picture quality', [['auto', 'Auto'], ['0', 'Light'], ['1', 'Normal'], ['2', 'Fine']], () => S.quality, v => { S.quality = v; store.keepSettings(); ui.update(); ui.redraw(); }), el('p.hint', 'Pick light if the island moves in jerks.'),
    el('h3', 'Time of day'), tags('Time of day', [['', 'Passing'], ['8.4', 'Morning'], ['14', 'Noon'], ['18.2', 'Dusk'], ['21.5', 'Night']], () => S.hour || '', v => { S.hour = v; store.keepSettings(); game.view.sky.hold = v ? +v : null; ui.update(); }),
    el('h3', 'Names on the map'), seg('Names on the map', [['on', 'Shown'], ['off', 'Hidden']], () => (S.names === false ? 'off' : 'on'), v => { S.names = v === 'on'; store.keepSettings(); ui.update(); }),
    el('h3', 'Saving'), saved, el('h3', 'Getting around'),
    el('div.keys', [['Drag', 'slide the map'], ['Scroll or pinch', 'zoom'], ['Right-drag or twist', 'turn'], ['Space', 'pause and carry on'], ['1, 2, 3', 'speed'], ['Arrows', 'slide the map'], ['Q, E', 'turn'], ['Esc', 'close the page']].map(([a, b]) => el('span', el('b', a), b))),
    el('p.hint', 'If the game breaks, a short report goes to its developer: the error, the version and the date on the island. Once per island year it also sends a few figures about the economy, for balancing. Neither says who you are beyond an account number.'),
  ];
}
