// Version, patch notes and plans. The newest release goes first. This is what players see under "What's new".
// kind: 'new', 'better' or 'fixed'.

export const VERSION = '1.0.1';

export const NOTES = [
  {
    v: '1.0.1', date: '2026-12-25', title: 'Barbers and fiddlers',
    items: [
      ['new', 'Where people have coin to spare, others settle in as barbers, fiddlers and storytellers. Look for them on the market square'],
      ['fixed', 'Islands older than thirty years looked as if they were running out of work, because people living off odd jobs counted as jobless'],
      ['fixed', 'The Prices figure no longer leaps by a fifth in a day when one town runs out of bread or fish'],
    ],
  },
  {
    v: '1.0.0', date: '2026-12-24', title: 'The first boat lands',
    items: [
      ['new', 'An island with six towns, about 450 people and an economy nobody scripts'],
      ['new', 'Ten goods, ten trades and a market in every town where buyers and sellers set the price each day'],
      ['new', 'Merchants who carry goods by cart and ship to wherever they fetch more'],
      ['new', 'A treasury to run: taxes, tolls, poor relief, public works, a granary and a mint'],
      ['new', 'Fate: drought, plague, storms, bandits, gold strikes and more'],
      ['new', 'Three scenarios with goals, and any number of new islands'],
      ['new', 'Pick a good and see on the map who sends it to whom'],
      ['new', 'Follow any family and read what has happened to it'],
    ],
  },
];

export const PLANS = [
  { v: '1.1', title: 'Banks', text: 'Lenders, interest rates and the odd bank run.' },
  { v: '1.2', title: 'Shares', text: 'Families buy into workshops and live off the profits, or lose the lot.' },
  { v: '1.3', title: 'Sounds of the island', text: 'Surf, gulls, hammers and a market that hums when trade is good.' },
  { v: 'Later', title: 'More to make', text: 'Glass, paper and spice, tired soil and crop rotation, and riots when bread runs short.' },
];
