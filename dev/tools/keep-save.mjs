// Stores a save made by this version in dev/tests/saves, where the tests open it for ever after.
// Run it for a release that changes what a save holds, before the version moves on.
//   node dev/tools/keep-save.mjs

import fs from 'node:fs';
import { World } from '../../js/sim/world.js';
import { trigger } from '../../js/sim/events.js';
import { mintNow, giveOut } from '../../js/sim/government.js';
import { pack, encode } from '../../js/sim/save.js';
import { VERSION } from '../../js/notes.js';

// A scenario in full swing: a goal, an event running, changed rules, a public work under way, and coin about so that town trades exist.
const w = new World({ seed: 4107, scenario: 'hungry' }); Object.assign(w.policy, { relief: 1, granary: true, works: 1, subsidy: 0 });
mintNow(w, 1.5); giveOut(w, 1); for (let i = 0; i < 130; i++) w.step(true); trigger(w, 'fair', 2); for (let i = 0; i < 3; i++) w.step(true);
const text = await encode(pack(w)), file = new URL(`../tests/saves/${VERSION}.txt`, import.meta.url); fs.mkdirSync(new URL('.', file), { recursive: true }); fs.writeFileSync(file, text);
console.log(`${VERSION}: ${Math.round(text.length / 1024)} KB, day ${w.day}, ${w.P.size} people, ${w.events.length} events, ${[...w.P.values()].filter(p => p.job === 5).length} in town trades, ${w.gov.project ? 'building' : 'nothing being built'}`);
