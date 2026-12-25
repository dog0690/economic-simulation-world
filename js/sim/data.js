// Game content. Most weekly updates start here: add a good, a workshop, an event or a scenario as data,
// then teach the code about it only if it needs new behaviour.
// Rule for saves: append to GOODS and SECTORS, never reorder or remove. Saves store indexes.

export const SEASON_DAYS = 30;
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const YEAR = SEASON_DAYS * 4;

// food: nutrition per unit. base: rough opening price in farthings. spoil: share lost per day in store.
export const GOODS = [
  { id: 'grain', name: 'Grain', unit: 'sack', base: 2.1, food: 0.62, taste: 0.3, spoil: 0.0006, color: '#e0a92e' },
  { id: 'fish', name: 'Fish', unit: 'basket', base: 2.8, food: 1, taste: 0.9, spoil: 0.03, color: '#3f8fb8' },
  { id: 'timber', name: 'Timber', unit: 'load', base: 3.9, food: 0, taste: 0, spoil: 0, color: '#8c5a33' },
  { id: 'wool', name: 'Wool', unit: 'bale', base: 5, food: 0, taste: 0, spoil: 0, color: '#b9a7d6' },
  { id: 'ore', name: 'Ore', unit: 'cart', base: 5.2, food: 0, taste: 0, spoil: 0, color: '#6d7780' },
  { id: 'stone', name: 'Stone', unit: 'block', base: 5.2, food: 0, taste: 0, spoil: 0, color: '#a89f91' },
  { id: 'bread', name: 'Bread', unit: 'loaf', base: 3.1, food: 1, taste: 1, spoil: 0.03, color: '#c4702b' },
  { id: 'cloth', name: 'Cloth', unit: 'bolt', base: 19, food: 0, taste: 0, spoil: 0, color: '#d2436a' },
  { id: 'tools', name: 'Tools', unit: 'set', base: 24, food: 0, taste: 0, spoil: 0, color: '#3d5a80' },
  { id: 'ale', name: 'Ale', unit: 'keg', base: 3, food: 0, taste: 0, spoil: 0.004, color: '#a3631c' },
];
export const G = Object.fromEntries(GOODS.map((g, i) => [g.id, i]));
export const NG = GOODS.length;
export const FOODS = [G.bread, G.fish, G.grain];

// rate: units per worker per day at quality 1. uses: inputs per unit made. wear: tools worn out per worker per day.
// cover: days of sales a workshop likes to hold in stock. site: kind of land it needs ('town' = a lot in town).
export const SECTORS = [
  { id: 'farm', name: 'Farm', worker: 'farmhand', makes: G.grain, uses: [], rate: 7.4, cap: 8, site: 'field', cover: 26, wear: 0.036, season: [0.8, 1.05, 1.55, 0.6], build: [[G.timber, 10]], color: '#e0a92e' },
  { id: 'fishery', name: 'Fishery', worker: 'fisher', makes: G.fish, uses: [], rate: 5.8, cap: 7, site: 'shore', cover: 2.5, wear: 0.036, season: [1.0, 1.1, 1.05, 0.85], build: [[G.timber, 14]], color: '#3f8fb8' },
  { id: 'lumber', name: 'Lumber camp', worker: 'logger', makes: G.timber, uses: [], rate: 4.4, cap: 6, site: 'forest', cover: 24, wear: 0.05, season: [1, 1, 1, 1], build: [[G.timber, 6]], color: '#8c5a33' },
  { id: 'pasture', name: 'Sheep farm', worker: 'shepherd', makes: G.wool, uses: [], rate: 2.6, cap: 6, site: 'hill', cover: 20, wear: 0.015, season: [1.45, 1.05, 0.85, 0.65], build: [[G.timber, 8]], color: '#b9a7d6' },
  { id: 'mine', name: 'Mine', worker: 'miner', makes: G.ore, uses: [], rate: 2.7, cap: 8, site: 'rock', cover: 12, wear: 0.06, season: [1, 1, 1, 1], build: [[G.timber, 16]], color: '#6d7780' },
  { id: 'quarry', name: 'Quarry', worker: 'quarrier', makes: G.stone, uses: [], rate: 2.7, cap: 6, site: 'rock', cover: 14, wear: 0.055, season: [1.05, 1.05, 1.05, 0.85], build: [[G.timber, 8]], color: '#a89f91' },
  { id: 'bakery', name: 'Bakery', worker: 'baker', makes: G.bread, uses: [[G.grain, 0.92]], rate: 14, cap: 6, site: 'town', cover: 2, wear: 0.015, season: [1, 1, 1, 1], build: [[G.timber, 6], [G.stone, 8]], color: '#c4702b' },
  { id: 'weaver', name: 'Weaver', worker: 'weaver', makes: G.cloth, uses: [[G.wool, 1.5]], rate: 1.2, cap: 6, site: 'town', cover: 12, wear: 0.018, season: [1, 1, 1, 1], build: [[G.timber, 10], [G.stone, 4]], color: '#d2436a' },
  { id: 'smithy', name: 'Smithy', worker: 'smith', makes: G.tools, uses: [[G.ore, 1.7], [G.timber, 0.8]], rate: 1.05, cap: 6, site: 'town', cover: 12, wear: 0.022, season: [1, 1, 1, 1], build: [[G.timber, 6], [G.stone, 10]], color: '#3d5a80' },
  { id: 'brewery', name: 'Brewery', worker: 'brewer', makes: G.ale, uses: [[G.grain, 0.6]], rate: 8, cap: 6, site: 'town', cover: 8, wear: 0.015, season: [1, 1, 1, 1], build: [[G.timber, 10], [G.stone, 6]], color: '#a3631c' },
];
export const S = Object.fromEntries(SECTORS.map((s, i) => [s.id, i]));
export const NS = SECTORS.length;
// Which sector makes each good.
export const MAKER = GOODS.map((_, g) => SECTORS.findIndex(s => s.makes === g));

// Towns, in founding order. color: the roofs, on the map and in the interface.
export const TOWN_KINDS = [
  { id: 'port', label: 'Harbour town', color: '#cf4a33', names: ['Farthing', 'Kingsquay', 'Anchorhithe', 'Tidemarket'], talent: 'smithy' },
  { id: 'mine', label: 'Mining town', color: '#5c7486', names: ['Cinderpit', 'Orefell', 'Pickhollow', 'Copperdown'], talent: 'smithy' },
  { id: 'farm', label: 'Farming town', color: '#d99a2b', names: ['Barley Cross', 'Wheatstead', 'Mill End', 'Sheafham'], talent: 'brewery' },
  { id: 'wood', label: 'Forest town', color: '#7a5238', names: ['Alderholt', 'Timberley', 'Oakenshade', 'Birchwick'], talent: 'weaver' },
  { id: 'wool', label: 'Hill town', color: '#8a5a92', names: ['Fleecefold', 'Ramsdale', 'Shepley', 'Woolcombe'], talent: 'weaver' },
  { id: 'fish', label: 'Fishing town', color: '#2b8a94', names: ['Gullhaven', 'Herringway', 'Netherquay', 'Saltmouth'], talent: 'bakery' },
];

export const FIRST = 'Ada Alder Amos Anwen Asa Bess Bram Briony Cato Clem Cormac Della Dorrit Edda Elias Emrys Esme Fenn Flora Gideon Greta Hale Hester Ines Isolde Ivo Jasper Jory Juno Keziah Kit Lark Linnet Lorcan Lyra Maren Marlow Merle Nell Nestor Odo Orla Otis Perrin Piers Posy Quill Rhoda Robin Rowan Rufus Sable Silas Sorrel Tamsin Tansy Thea Tobias Ulla Una Verity Vesper Wilf Wren Xanthe Yara Yorick Zeb Zinnia'.split(' ');
export const LAST = 'Applegarth Ashdown Barrow Birdwhistle Bramble Brook Cobb Crabtree Dabney Dunmore Eastwick Elderkin Fairweather Flint Goodchild Gorse Hawke Hollis Inkpen Ivey Jessop Jolly Kettle Kestrel Larkin Lovelace Marsh Merriweather Moss Nettle Nightingale Oakes Orchard Peasgood Penhallow Pike Quince Reddaway Rooke Sallow Sparrow Swift Tanner Thornbury Tuck Underhill Upjohn Vane Vetch Whitlock Winterbourne Woodruff Yarrow Yewdale'.split(' ');

// Fate. scope: 'isle' or 'town'. mul: production multipliers by sector while it lasts. odds: chance per year on its own.
export const EVENTS = [
  { id: 'drought', name: 'Drought', kind: 'bad', scope: 'isle', days: 45, odds: 0.16, season: [0, 1], mul: { farm: 0.42, pasture: 0.7 }, blurb: 'Farms make less than half their usual grain for 45 days.' },
  { id: 'bumper', name: 'Bumper harvest', kind: 'good', scope: 'isle', days: 30, odds: 0.2, season: [1, 2], mul: { farm: 1.65 }, blurb: 'Farms make two thirds more grain for 30 days.' },
  { id: 'storms', name: 'Storm season', kind: 'bad', scope: 'isle', days: 24, odds: 0.22, season: [2, 3], mul: { fishery: 0.4 }, sea: 0.45, blurb: 'Boats stay in harbour and ships crawl for 24 days.' },
  { id: 'freeze', name: 'Deep freeze', kind: 'bad', scope: 'isle', days: 26, odds: 0.16, season: [3], cold: 1.9, road: 0.7, mul: { farm: 0.7, quarry: 0.6 }, blurb: 'Homes burn almost twice the timber and roads ice over.' },
  { id: 'plague', name: 'Plague', kind: 'bad', scope: 'town', days: 40, odds: 0.09, sick: 1, blurb: 'Sickness takes hold of one town, then follows the merchants.' },
  { id: 'fire', name: 'Town fire', kind: 'bad', scope: 'town', days: 0, odds: 0.12, season: [0, 1, 2], blurb: 'Fire takes a few homes and a workshop. Rebuilding eats timber and stone.' },
  { id: 'bandits', name: 'Bandits', kind: 'bad', scope: 'isle', days: 40, odds: 0.18, rob: 0.045, blurb: 'Carts on the road risk losing their cargo for 40 days.' },
  { id: 'gold', name: 'Gold strike', kind: 'good', scope: 'town', days: 60, odds: 0.05, gold: 1, blurb: 'A mining town digs up new coin every day. Watch prices follow.' },
  { id: 'ship', name: 'Settlers land', kind: 'good', scope: 'isle', days: 0, odds: 0.22, settlers: 5, blurb: 'Five families arrive by ship, each with a little money.' },
  { id: 'fair', name: 'Travelling fair', kind: 'good', scope: 'town', days: 12, odds: 0.35, season: [1, 2], fair: 1, blurb: 'One town drinks, dresses up and spends for 12 days.' },
  { id: 'idea', name: 'Bright idea', kind: 'good', scope: 'isle', days: 0, odds: 0.45, tech: 0.08, blurb: 'One trade learns a better way to work and makes 8% more for good.' },
];
export const EV = Object.fromEntries(EVENTS.map((e, i) => [e.id, i]));

export const IDEAS = {
  farm: 'the heavy plough', fishery: 'the drift net', lumber: 'the two-handed saw', pasture: 'winter fodder', mine: 'the pit pump',
  quarry: 'the splitting wedge', bakery: 'the double oven', weaver: 'the broad loom', smithy: 'the water hammer', brewery: 'the copper kettle',
};

// Public buildings. Each town works down this list with treasury coin, idle hands, stone and timber.
// Append only. A town stores how many it has finished.
export const PUBLIC = [
  { id: 'well', name: 'well', work: 60, stone: 14, timber: 4, text: 'Clean water. Sickness spreads more slowly.' },
  { id: 'hall', name: 'market hall', work: 130, stone: 30, timber: 34, text: 'A roof over the market. Everyone in town is a little happier.' },
  { id: 'school', name: 'school', work: 170, stone: 36, timber: 30, text: 'Workers learn their trades half again as fast.' },
  { id: 'baths', name: 'bathhouse', work: 220, stone: 70, timber: 24, text: 'Fewer deaths from sickness and cold.' },
  { id: 'tower', name: 'clock tower', work: 300, stone: 110, timber: 40, text: 'Pure pride. The town is noticeably happier.' },
];
export const PUB = Object.fromEntries(PUBLIC.map((p, i) => [p.id, i]));

// Opening rules for the treasury. Every lever the player can pull lives here.
export const POLICY = {
  incomeTax: 0.08, salesTax: 0.03, toll: 0.04, relief: 0.5, works: 0.5, reserve: 0.12,
  breadCap: 0, minWage: 0, mint: 0.02, granary: true, subsidy: -1, subsidyRate: 0.25,
};

// Scenarios: a seed, a starting twist and a goal. A new one ships most weeks.
export const SCENARIOS = [
  { id: 'free', name: 'Open island', seed: 0, text: 'No goal. Watch, poke, or leave the island alone and see what it does.' },
  { id: 'hungry', name: 'The hungry years', seed: 4107, years: 4, text: 'The last governor shut the grain store, stopped poor relief and put a steep toll on every gate. Now drought comes back each summer. Lose fewer than 25 people to hunger in four years.', start: { grain: 0.4, event: 'drought', policy: { granary: false, relief: 0, toll: 0.2, salesTax: 0.12 } }, every: { event: 'drought', season: 1 }, goal: { stat: 'starvedTotal', below: 25, at: 'end' } },
  { id: 'gilded', name: 'Gilded few', seed: 2231, years: 6, text: 'A handful of families own nearly everything. Bring the wealth gap under 42 and hold it there for 60 days. You have six years.', start: { rich: 6 }, goal: { stat: 'gini', below: 0.42, hold: 60 } },
  { id: 'hollow', name: 'Hollow coin', seed: 918, years: 5, text: 'The last governor more than doubled the coinage and prices are climbing. Bring them under 115 and hold them there for 120 days. You have five years.', start: { mint: 1.5 }, goal: { stat: 'cpi', below: 115, hold: 120 } },
];

// Milestones worth noting while playing.
export const MILESTONES = [
  { id: 'pop600', name: 'Six hundred souls', text: 'The island is home to 600 people.', test: s => s.pop >= 600 },
  { id: 'pop800', name: 'A crowded rock', text: 'The island is home to 800 people.', test: s => s.pop >= 800 },
  { id: 'pop1000', name: 'A thousand strong', text: 'The island is home to 1,000 people.', test: s => s.pop >= 1000 },
  { id: 'jobs', name: 'Everyone working', text: 'Fewer than 2% of adults are out of work.', test: s => s.unemp < 0.02 && s.day > 240 },
  { id: 'fortune', name: 'A small fortune', text: 'One family is worth 10,000 farthings.', test: s => s.topWealth >= 10000 },
  { id: 'even', name: 'Level table', text: 'The wealth gap falls below 40.', test: s => s.gini > 0 && s.gini < 0.4 && s.day > 240 },
  { id: 'fed', name: 'No one hungry', text: 'A full year passes without a hunger death.', test: s => s.fedDays >= YEAR },
  { id: 'paved', name: 'Paved with stone', text: 'Every road on the island is paved.', test: s => s.roadMin >= 2 },
  { id: 'decade', name: 'Ten good years', text: 'Your island has run for ten years.', test: s => s.day >= YEAR * 10 },
];
