// Opens every page of the game and puts the screenshots side by side.
//   node dev/tools/tour.mjs out.png [wide|tall|phone] [light|dark] [days to run first] [page,page,...]
// tall shows whole pages instead of what fits on a screen.

import { serve, browser } from './serve.mjs';

const [out, size = 'wide', theme = 'light', days = 200, only = ''] = process.argv.slice(2), phone = size === 'phone', W = phone ? 390 : 1400, H = size === 'tall' ? 2100 : 844, { server, url } = await serve(), { b, page, log } = await browser({ width: W, height: H, touch: phone, theme });
const PAGES = { island: "sf.panel.open('island')", market: "sf.panel.open('market')", people: "sf.panel.open('people')", treasury: "sf.panel.open('treasury')", fate: "sf.panel.open('fate')", news: "sf.panel.open('news')", town: "sf.panel.look({ type: 'town', id: 0 }, true)", home: "sf.panel.look({ type: 'home', id: [...sf.game.world.H.values()].sort((a, b) => b.log.length + b.owns.length * 3 - a.log.length - a.owns.length * 3)[0].id }, true)", firm: "sf.panel.look({ type: 'firm', id: [...sf.game.world.F.values()].find(f => f.sec === 7 && f.crew.length).id }, true)", merchant: "sf.panel.look({ type: 'merchant', id: ([...sf.game.world.M.values()].find(m => m.st === 'go') || [...sf.game.world.M.values()][0]).id }, true)", menu: "sf.panel.open('menu', 'islands')", notes: "sf.panel.open('menu', 'notes')", feedback: "sf.panel.open('menu', 'feedback')", settings: "sf.panel.open('menu', 'settings')" };
try {
  await page.goto(`${url}/index.html`); for (let i = 0; i < 300 && !(await page.evaluate(() => !!window.sf?.ready)); i++) await page.waitForTimeout(100);
  await page.click('#start .go'); await page.evaluate(d => { sf.game.view.fixed = true; sf.game.skip(d); }, +days); await page.waitForTimeout(400);
  const shots = []; for (const k of only ? only.split(',') : Object.keys(PAGES)) { await page.evaluate(PAGES[k]); await page.waitForTimeout(phone ? 900 : 350); shots.push((await page.screenshot(phone ? {} : { clip: { x: W - 412, y: 0, width: 340, height: H } })).toString('base64')); }
  const cw = phone ? 390 : 340, cols = Math.min(shots.length, phone ? 5 : 7); await page.setViewportSize({ width: cols * (cw + 8), height: Math.ceil(shots.length / cols) * (H + 8) }); await page.goto('about:blank'); await page.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;gap:8px;background:#888">${shots.map(s => `<img width="${cw}" src="data:image/png;base64,${s}">`).join('')}`); await page.waitForTimeout(200); await page.screenshot({ path: out });
} catch (e) { console.log('failed:', e.message.split('\n')[0]); } finally { if (log.length) console.log([...new Set(log)].slice(0, 10).join('\n')); await b.close(); server.close(); }
