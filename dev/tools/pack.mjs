// The published game carries its own source in one file, so a later session can fetch that file and have everything.
//   node dev/tools/pack.mjs                       writes dev/bundle.json. When the version has moved on, the old bundle becomes dev/previous.json
//   node dev/tools/pack.mjs --check               fails when the bundle, the version or the notes are out of step
//   node dev/tools/pack.mjs --open FILE FOLDER    unpacks a bundle, for example dev/previous.json to roll back
//   node dev/tools/pack.mjs --list                prints the files to publish, as publish_files wants them
//   node dev/tools/pack.mjs --sums                prints each file's sha256, to compare with list_files after publishing

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), BUNDLE = 'dev/bundle.json', PREVIOUS = 'dev/previous.json', at = f => path.join(ROOT, f);
const walk = d => fs.readdirSync(at(d), { withFileTypes: true }).filter(e => !e.name.startsWith('.') && e.name !== 'node_modules').flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const source = () => walk('').filter(f => /\.(html|js|mjs|css|md|json|txt)$/.test(f) && f !== BUNDLE && f !== PREVIOUS).sort(), read = f => fs.readFileSync(at(f), 'utf8'), json = f => (fs.existsSync(at(f)) ? JSON.parse(read(f)) : null);
const { VERSION, NOTES } = await import(at('js/notes.js')), arg = process.argv[2];

if (arg === '--open') {
  const [file, folder] = process.argv.slice(3), { files } = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const f in files) { const to = path.resolve(folder, f); if (!to.startsWith(path.resolve(folder) + path.sep)) throw new Error(`${f} points outside the folder`); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, files[f]); }
  console.log(`${Object.keys(files).length} files written to ${folder}`);
} else if (arg === '--check') {
  const b = json(BUNDLE), bad = [], now = source();
  if (!b) bad.push('there is no bundle'); else { if (b.version !== VERSION) bad.push(`the bundle says ${b.version}, the game says ${VERSION}`); for (const f of now) if (b.files[f] !== read(f)) bad.push(`${f} is not in step with the bundle`); for (const f in b.files) if (!now.includes(f)) bad.push(`${f} is only in the bundle`); }
  if (NOTES[0].v !== VERSION) bad.push('the newest patch notes are for another version'); if (!/^\d{4}-\d\d-\d\d$/.test(NOTES[0].date)) bad.push('the newest patch notes have no proper date');
  for (const f of now) if (/@(gmail|outlook|icloud|yahoo|hotmail)\./i.test(read(f)) && !f.endsWith('pack.mjs')) bad.push(`${f} holds an email address`);
  console.log(bad.length ? `FAIL\n${bad.join('\n')}` : `ok: ${now.length} files, version ${VERSION}`); process.exit(bad.length ? 1 : 0);
} else if (arg === '--list') {
  console.log(JSON.stringify([...source(), BUNDLE, ...(fs.existsSync(at(PREVIOUS)) ? [PREVIOUS] : [])].map(f => ({ as: f, path: at(f) }))));
} else if (arg === '--sums') {
  for (const f of [...source(), BUNDLE]) console.log(crypto.createHash('sha256').update(fs.readFileSync(at(f))).digest('hex'), f);
} else {
  const old = json(BUNDLE); if (old && old.version !== VERSION) fs.copyFileSync(at(BUNDLE), at(PREVIOUS));
  const files = Object.fromEntries(source().map(f => [f, read(f)])); fs.writeFileSync(at(BUNDLE), JSON.stringify({ name: 'small-fortunes', version: VERSION, files }));
  console.log(`${Object.keys(files).length} files, ${Math.round(fs.statSync(at(BUNDLE)).size / 1024)} KB, version ${VERSION}${old && old.version !== VERSION ? `, ${old.version} kept as ${PREVIOUS}` : ''}`);
}
