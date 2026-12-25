// Takes screenshots of the game or of the model sheet.
//   node dev/tools/shot.mjs models out.png [hash] [width] [height]
//   node dev/tools/shot.mjs scene out.png "seed=3&dist=200&hour=16" [width] [height]
//   node dev/tools/shot.mjs game out.png "<javascript to run once ready>" [width] [height] [seconds to wait]

import { serve, browser } from './serve.mjs';

let [what, out, arg = '', w = 1280, h = 800, wait = 1.5] = process.argv.slice(2); const { server, url } = await serve();
const { b, page, log } = await browser({ width: +w, height: +h, touch: +w < 600 });
try {
  if (what === 'models') { await page.goto(`${url}/dev/tools/models.html#${arg}`); await page.waitForFunction(() => document.title.startsWith('ready'), null, { timeout: 60000 }); console.log(JSON.stringify(await page.evaluate(() => window.tris))); }
  else if (what === 'scene') { await page.goto(`${url}/dev/tools/scene.html#${arg}`); await page.waitForFunction(() => window.game?.ready, null, { timeout: 180000 }); console.log(JSON.stringify(await page.evaluate(() => window.game.info))); }
  else {
    await page.goto(`${url}/index.html`); for (let i = 0; i < 300 && !(await page.evaluate(() => !!window.sf?.ready)); i++) { if (log.some(l => l.startsWith('crash'))) throw new Error('crashed while starting'); await page.waitForTimeout(150); }
    if (!arg.startsWith('cover')) await page.click('#start .go'); else arg = arg.slice(5);
    if (arg) { const r = await page.evaluate(arg); if (r !== undefined && r !== null) console.log(typeof r === 'string' ? r : JSON.stringify(r)); }
    await page.waitForTimeout(wait * 1000);
  }
  await page.screenshot({ path: out });
} catch (e) { console.log('failed:', e.message.split('\n')[0]); } finally { if (log.length) console.log([...new Set(log)].slice(0, 12).join('\n')); await b.close(); server.close(); }
