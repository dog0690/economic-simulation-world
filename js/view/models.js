// Every building, tree, cart, boat and person on the island. All of them face +z and stand on y = 0.
// tint: 1 marks parts that take the instance colour, usually the roof, so each town keeps its own look.

import { Model } from './kit.js';
import { GOODS, TOWN_KINDS } from '../sim/data.js';

const C = {
  plaster: '#f0e2c6', plaster2: '#e4cfa9', beam: '#6a4a33', plank: '#a97c50', plank2: '#8a6340', dark: '#4a3527', stone: '#b9ad9a', stone2: '#988d7c', pale: '#d8cfbf',
  thatch: '#cfa552', thatch2: '#b48a3e', roof: '#f4efe8', brick: '#b8573d', iron: '#4a5259', coal: '#2c2b2e', straw: '#e2bd5c', soil: '#7d5a3c', rope: '#d9c49a',
  trunk: '#6d4c35', white: '#f7f3ea', cream: '#efe5cf', red: '#c8402f', gold: '#e2a72e', water: '#3f9fa6', skin: '#d9a179',
};
const R = { tint: 1 };

const beams = (m, w, h, d, y = 0, mid = true) => {
  const t = 0.05, a = w / 2, b = d / 2;
  for (const [x, z] of [[-a, b], [a, b], [-a, -b], [a, -b]]) m.box(t, h, t, C.beam, { x: x * 0.985, y, z: z * 0.985, lid: 1 });
  m.box(w, 0.045, 0.03, C.beam, { y: y + h - 0.05, z: b, lid: 1 });
  if (mid) { m.box(0.035, h, 0.025, C.beam, { x: -w * 0.18, y, z: b, lid: 1 }); m.box(0.035, h, 0.025, C.beam, { x: w * 0.2, y, z: b, lid: 1 }); }
};
const chimney = (m, x, y, z, h = 0.34, s = 0.13) => { m.box(s, h, s, C.stone2, { x, y, z }); m.box(s * 1.25, 0.04, s * 1.25, C.stone, { x, y: y + h, z }); };
const door = (m, x, z, h = 0.27, w = 0.15, col = '#5b3a26') => { m.box(w + 0.05, h + 0.03, 0.03, C.beam, { x, z }); m.box(w, h, 0.035, col, { x, z: z + 0.004 }); };

// --- Homes, from one-room hut to grand house ---
function home0(m) {
  m.box(0.8, 0.34, 0.68, '#d3b98c');
  m.gable(0.98, 0.42, 0.88, C.thatch, { y: 0.32, end: '#c2a273', eave: 0.07 });
  door(m, -0.12, 0.34, 0.25); m.pane(0.12, 0.11, { x: 0.2, y: 0.14, z: 0.345 });
  m.box(0.24, 0.12, 0.2, C.plank2, { x: 0.5, z: 0.18, ry: 0.3 });
}
function home1(m, lean = false) {
  m.box(0.96, 0.44, 0.76, C.plaster); beams(m, 0.96, 0.44, 0.76);
  m.gable(1.14, 0.47, 0.96, C.roof, { y: 0.42, end: C.plaster2, ...R });
  door(m, 0.02, 0.38); m.pane(0.14, 0.14, { x: -0.31, y: 0.18, z: 0.385 }); m.pane(0.14, 0.14, { x: 0.33, y: 0.18, z: 0.385 });
  m.pane(0.12, 0.13, { x: 0.485, y: 0.18, z: 0, ry: Math.PI / 2 }); chimney(m, -0.28, 0.62, -0.12);
  if (lean) {
    m.box(0.36, 0.3, 0.6, C.plaster2, { x: 0.63, z: -0.03 }); m.lean(0.46, 0.2, 0.72, C.roof, { x: 0.65, y: 0.28, z: -0.03, ...R }); m.pane(0.12, 0.12, { x: 0.63, y: 0.1, z: 0.275 });
  }
}
function home3(m) {
  m.box(0.96, 0.42, 0.78, C.stone); door(m, -0.16, 0.39, 0.29); m.pane(0.17, 0.15, { x: 0.22, y: 0.16, z: 0.395 });
  m.box(1.06, 0.42, 0.88, C.plaster, { y: 0.42, under: 1 }); beams(m, 1.06, 0.42, 0.88, 0.42);
  for (const x of [-0.34, 0, 0.35]) m.pane(0.14, 0.17, { x, y: 0.55, z: 0.445 });
  m.pane(0.13, 0.15, { x: 0.535, y: 0.55, z: 0.1, ry: Math.PI / 2 });
  m.gable(1.24, 0.54, 1.06, C.roof, { y: 0.82, end: C.plaster2, ...R }); chimney(m, 0.3, 1.02, -0.14, 0.42); m.pane(0.12, 0.12, { x: 0.625, y: 0.98, z: 0, ry: Math.PI / 2 });
}
function home4(m) {
  m.box(1.1, 0.42, 0.74, C.stone); m.box(1.14, 0.4, 0.8, C.plaster, { y: 0.42, under: 1 }); beams(m, 1.14, 0.4, 0.8, 0.42, false);
  m.gable(1.32, 0.52, 0.98, C.roof, { y: 0.8, end: C.plaster2, ...R });
  // Cross wing
  m.box(0.5, 0.86, 0.3, C.plaster, { x: -0.26, z: 0.5 }); beams(m, 0.5, 0.86, 0.3, 0, false);
  m.at(-0.26, 0.84, 0.3, Math.PI / 2, () => m.gable(0.86, 0.42, 0.62, C.roof, { end: C.plaster2, ...R }));
  m.pane(0.18, 0.18, { x: -0.26, y: 0.54, z: 0.655 }); m.pane(0.12, 0.13, { x: -0.36, y: 0.16, z: 0.655 }); m.pane(0.12, 0.13, { x: -0.16, y: 0.16, z: 0.655 });
  door(m, 0.2, 0.37, 0.3); m.box(0.32, 0.04, 0.2, C.plank2, { x: 0.2, y: 0.33, z: 0.45 });
  for (const x of [0.16, 0.42]) m.pane(0.13, 0.17, { x, y: 0.55, z: 0.405 });
  chimney(m, 0.36, 1.02, -0.12, 0.42, 0.15); chimney(m, -0.4, 1.0, -0.2, 0.36, 0.12);
}
function home5(m) {
  m.box(1.24, 0.46, 0.92, C.stone); m.box(1.2, 0.42, 0.88, C.plaster, { y: 0.46 }); m.box(1.28, 0.4, 0.96, C.plaster2, { y: 0.88, under: 1 }); beams(m, 1.28, 0.4, 0.96, 0.88, false);
  m.gable(1.46, 0.6, 1.14, C.roof, { y: 1.26, hip: 0.3, ...R });
  door(m, 0.08, 0.46, 0.33, 0.2, '#7a2f26'); m.box(0.42, 0.05, 0.24, C.stone, { x: 0.08, z: 0.56 });
  for (const x of [-0.42, 0.42]) m.pane(0.16, 0.2, { x: x + 0.02, y: 0.16, z: 0.465 });
  for (const x of [-0.2, 0.12, 0.44]) { m.pane(0.14, 0.2, { x, y: 0.58, z: 0.445 }); m.pane(0.14, 0.17, { x, y: 0.99, z: 0.485 }); }
  m.pane(0.14, 0.2, { x: 0.605, y: 0.58, z: 0, ry: Math.PI / 2 });
  m.cyl(0.24, 0.24, 1.62, 8, C.stone, { x: -0.6, z: 0.36, lid: 1 }); m.cyl(0.33, 0, 0.62, 8, C.roof, { x: -0.6, y: 1.6, z: 0.36, ...R });
  m.pane(0.1, 0.16, { x: -0.6, y: 1.22, z: 0.6 }); m.pane(0.1, 0.16, { x: -0.6, y: 0.7, z: 0.6 });
  m.box(0.018, 0.34, 0.018, C.dark, { x: -0.6, y: 2.16, z: 0.36 }); m.tri([-0.6, 2.5, 0.36], [-0.6, 2.34, 0.36], [-0.32, 2.42, 0.36], C.gold, { sway: 0.6 }); m.tri([-0.6, 2.34, 0.36], [-0.6, 2.5, 0.36], [-0.32, 2.42, 0.36], C.gold, { sway: 0.6 });
  chimney(m, 0.4, 1.5, -0.2, 0.42, 0.16); chimney(m, -0.1, 1.6, -0.3, 0.36, 0.14);
}

// --- Workshops on town lots ---
function bakery(m) {
  m.box(1.0, 0.5, 0.8, '#f3dcb0'); beams(m, 1.0, 0.5, 0.8);
  m.gable(1.18, 0.48, 1.0, C.roof, { y: 0.48, end: C.plaster2, ...R });
  door(m, -0.3, 0.4); m.box(0.46, 0.2, 0.06, C.plank, { x: 0.2, y: 0.06, z: 0.43 }); m.pane(0.4, 0.2, { x: 0.2, y: 0.26, z: 0.405 });
  for (let i = 0; i < 4; i++) m.quad([-0.06 + i * 0.13, 0.42, 0.68], [0.07 + i * 0.13, 0.42, 0.68], [0.07 + i * 0.13, 0.52, 0.41], [-0.06 + i * 0.13, 0.52, 0.41], i % 2 ? C.white : '#d9772c', {});
  for (let i = 0; i < 3; i++) m.ball(0.055, '#d48a3f', { x: 0.06 + i * 0.13, y: 0.29, z: 0.45, sy: 0.7 });
  // The oven at the back, with its glowing mouth
  m.ball(0.34, C.brick, { x: 0.62, y: 0.02, z: -0.12, sy: 1.15, cut: 0 }); m.pane(0.18, 0.13, { x: 0.64, y: 0.08, z: 0.21, glow: 2, col: '#3a1d12', frame: C.stone2 });
  m.cyl(0.13, 0.09, 0.98, 6, C.brick, { x: 0.62, y: 0.2, z: -0.18 }); m.cyl(0.12, 0.12, 0.06, 6, C.stone, { x: 0.62, y: 1.16, z: -0.18 });
}
function weaver(m) {
  m.box(1.16, 0.56, 0.68, C.plaster, { z: -0.1 }); m.at(0, 0, -0.1, 0, () => beams(m, 1.16, 0.56, 0.68));
  m.gable(1.32, 0.42, 0.88, C.roof, { y: 0.54, z: -0.1, end: C.plaster2, ...R });
  for (const x of [-0.38, 0, 0.38]) m.pane(0.26, 0.26, { x, y: 0.2, z: 0.245 });
  // Dyed cloth drying out front
  const cols = ['#d2436a', '#f0b63a', '#2f8f9d', '#8a5ba8'];
  for (const x of [-0.56, 0.56]) m.box(0.035, 0.46, 0.035, C.beam, { x, z: 0.52 });
  m.box(1.14, 0.02, 0.02, C.rope, { y: 0.44, z: 0.52 });
  cols.forEach((c, i) => { const x = -0.42 + i * 0.28, a = [x - 0.11, 0.44, 0.52], b = [x + 0.11, 0.44, 0.52], d = [x - 0.11, 0.1, 0.56], e = [x + 0.11, 0.1, 0.56], o = { sway: q => (q[1] < 0.2 ? 0.9 : 0) }; m.quad(d, e, b, a, c, o); m.quad(e, d, a, b, c, o); });
}
function smithy(m) {
  m.box(1.06, 0.12, 0.86, C.stone2); m.box(1.02, 0.46, 0.3, C.stone, { y: 0.1, z: -0.26 }); m.box(0.26, 0.46, 0.8, C.stone, { x: -0.38, y: 0.1 });
  for (const x of [0.46, 0.02]) m.box(0.07, 0.46, 0.07, C.beam, { x, y: 0.1, z: 0.36 });
  m.gable(1.24, 0.44, 1.06, C.roof, { y: 0.54, end: C.plank2, ...R });
  m.box(0.4, 0.2, 0.26, C.stone2, { x: 0.18, y: 0.12, z: -0.02 }); m.quad([0, 0.325, 0.1], [0.36, 0.325, 0.1], [0.36, 0.325, -0.14], [0, 0.325, -0.14], '#7a2a12', { glow: 2 }); m.pane(0.2, 0.14, { x: 0.18, y: 0.14, z: 0.115, glow: 2, col: '#5a1d0c', frame: null });
  m.box(0.2, 0.62, 0.2, C.stone2, { x: 0.18, y: 0.6, z: -0.2 }); m.box(0.26, 0.05, 0.26, C.stone, { x: 0.18, y: 1.2, z: -0.2 });
  m.box(0.1, 0.12, 0.08, C.plank2, { x: 0.36, y: 0.12, z: 0.52 }); m.box(0.2, 0.06, 0.08, C.iron, { x: 0.36, y: 0.24, z: 0.52 });
  m.ball(0.17, C.coal, { x: -0.62, z: 0.36, cut: 0, lump: 0.4 }); m.box(0.24, 0.04, 0.06, C.iron, { x: -0.2, y: 0.34, z: 0.41 });
}
function brewery(m) {
  m.box(1.02, 0.6, 0.8, C.brick); m.box(1.06, 0.06, 0.84, C.stone, { y: 0.26 });
  m.gable(1.2, 0.5, 1.0, C.roof, { y: 0.6, end: C.brick, ...R });
  m.box(0.34, 0.42, 0.04, C.plank2, { x: -0.18, z: 0.4 }); m.box(0.03, 0.42, 0.05, C.dark, { x: -0.18, z: 0.4 }); m.pane(0.15, 0.15, { x: 0.28, y: 0.36, z: 0.405 });
  m.cyl(0.2, 0.2, 0.36, 8, '#c77b3b', { x: 0.7, z: -0.14 }); m.ball(0.2, '#d78c48', { x: 0.7, y: 0.36, z: -0.14, cut: 0 }); m.cyl(0.04, 0.03, 0.3, 5, '#c77b3b', { x: 0.7, y: 0.52, z: -0.14 });
  const keg = (x, y, z) => { m.cyl(0.09, 0.09, 0.22, 7, C.plank, { x, y: y + 0.09, z, rx: Math.PI / 2, under: 1 }); m.cyl(0.095, 0.095, 0.03, 7, C.iron, { x, y: y + 0.09, z: z + 0.05, rx: Math.PI / 2 }); };
  keg(0.16, 0, 0.5); keg(0.36, 0, 0.5); keg(0.26, 0.165, 0.5);
}

// --- Sites out in the country ---
function farm(m) {
  // Barn on the town side of the field, plus rows of crops that rise and ripen with the seasons
  m.at(0, 0, 2.35, 0, () => {
    m.box(1.3, 0.62, 0.84, '#b4543f'); m.gable(1.48, 0.56, 1.06, C.roof, { y: 0.6, end: '#b4543f', ...R });
    m.box(0.4, 0.46, 0.03, C.plank, { x: 0, z: 0.42 }); m.box(0.4, 0.03, 0.04, C.white, { x: 0, y: 0.22, z: 0.43 }); m.box(0.03, 0.46, 0.04, C.white, { x: 0, z: 0.43 }); m.pane(0.14, 0.14, { x: 0.45, y: 0.3, z: 0.425 });
    m.cyl(0.24, 0.24, 0.66, 7, C.plank, { x: -0.98, z: -0.05 }); m.cyl(0.29, 0, 0.3, 7, C.thatch, { x: -0.98, y: 0.66, z: -0.05 });
    m.box(0.2, 0.15, 0.15, C.straw, { x: 0.86, z: 0.24, ry: 0.4 }); m.box(0.2, 0.15, 0.15, C.straw, { x: 0.98, z: 0.04, ry: -0.2 });
  });
  for (let i = 0; i < 11; i++) {
    const x = -2.0 + i * 0.4, k = 0.35 + 0.65 * ((i * 37) % 10) / 10, L = 3.5;
    m.quad([x - 0.13, 0, 1.55], [x + 0.13, 0, 1.55], [x + 0.07, 0.32, 1.5], [x - 0.07, 0.32, 1.5], [k, k, k], { leaf: 2 });
    m.quad([x + 0.13, 0, 1.55], [x + 0.13, 0, 1.55 - L], [x + 0.07, 0.32, 1.55 - L], [x + 0.07, 0.32, 1.5], [k, k, k], { leaf: 2 });
    m.quad([x - 0.13, 0, 1.55 - L], [x - 0.13, 0, 1.55], [x - 0.07, 0.32, 1.5], [x - 0.07, 0.32, 1.55 - L], [k, k, k], { leaf: 2 });
    m.quad([x + 0.07, 0.32, 1.5], [x + 0.07, 0.32, 1.55 - L], [x - 0.07, 0.32, 1.55 - L], [x - 0.07, 0.32, 1.5], [k * 1.1, k * 1.1, k * 1.1], { leaf: 2 });
  }
  // Scarecrow
  m.box(0.03, 0.5, 0.03, C.beam, { x: 0.2, z: -0.4 }); m.box(0.36, 0.05, 0.05, '#7c6a9c', { x: 0.2, y: 0.34, z: -0.4 }); m.box(0.12, 0.2, 0.08, '#7c6a9c', { x: 0.2, y: 0.22, z: -0.4 }); m.ball(0.06, C.straw, { x: 0.2, y: 0.5, z: -0.4 }); m.cyl(0.1, 0.02, 0.08, 6, C.thatch2, { x: 0.2, y: 0.53, z: -0.4 });
}
function mill(m) {
  m.cyl(0.42, 0.28, 1.15, 8, C.plaster, {}); m.cyl(0.46, 0.46, 0.08, 8, C.stone, {}); m.cyl(0.36, 0, 0.36, 8, C.roof, { y: 1.13, ...R });
  door(m, 0, 0.38, 0.26); m.pane(0.12, 0.13, { x: 0, y: 0.68, z: 0.335 }); m.box(0.07, 0.07, 0.24, C.beam, { y: 1.05, z: 0.33 });
}
function sails(m) {
  for (let i = 0; i < 4; i++) m.push(0, 0, 0, 0, 1, 0, (i * Math.PI) / 2).box(0.035, 0.86, 0.03, C.beam, {}).quad([0.02, 0.2, 0.01], [0.2, 0.2, 0.01], [0.2, 0.84, 0.01], [0.02, 0.84, 0.01], C.cream, {}).quad([0.2, 0.2, 0.0], [0.02, 0.2, 0.0], [0.02, 0.84, 0.0], [0.2, 0.84, 0.0], C.cream, {}).pop();
  m.box(0.1, 0.1, 0.08, C.dark, { y: -0.05 });
}
function fishery(m) {
  m.at(0, 0, -0.75, Math.PI, () => {
    m.box(1.16, 0.46, 0.82, '#dfe6e2'); m.gable(1.34, 0.46, 1.04, C.roof, { y: 0.44, end: '#c9d4d0', ...R });
    door(m, -0.3, 0.41, 0.27, 0.15, '#2d6a7a'); m.pane(0.16, 0.15, { x: 0.14, y: 0.17, z: 0.415 }); m.pane(0.16, 0.15, { x: 0.4, y: 0.17, z: 0.415 });
  });
  // Racks of drying fish
  for (const z of [0.16, 0.5]) { for (const x of [0.42, 1.12]) m.box(0.035, 0.34, 0.035, C.beam, { x, z }); m.box(0.74, 0.02, 0.02, C.beam, { x: 0.77, y: 0.31, z }); for (let i = 0; i < 6; i++) m.box(0.05, 0.13, 0.015, '#9db7c1', { x: 0.48 + i * 0.115, y: 0.17, z }); }
  m.box(0.22, 0.16, 0.18, C.plank, { x: -0.62, z: 0.2, ry: 0.4 }); m.box(0.2, 0.14, 0.16, C.plank2, { x: -0.42, z: 0.42, ry: -0.2 });
}
// A jetty segment, 1 long, running from z = 0 to z = 1, with its deck at y = 0.
function pier(m) { for (let i = 0; i < 5; i++) m.box(0.62, 0.045, 0.17, i % 2 ? C.plank : '#9a7049', { y: -0.045, z: 0.1 + i * 0.2 }); for (const x of [-0.27, 0.27]) m.box(0.07, 1.0, 0.07, C.dark, { x, y: -0.92, z: 0.85 }); }
function lumber(m) {
  const log = (x, y, z, L = 1.1, r = 0.075, ry = 0) => m.push(x, y, z, ry).cyl(r, r, L, 6, C.trunk, { rz: Math.PI / 2, x: L / 2, top: '#d8b384', under: 0 }).cyl(r * 0.99, r * 0.99, 0.01, 6, '#d8b384', { rz: -Math.PI / 2, x: L / 2 }).pop();
  for (let i = 0; i < 4; i++) log(-0.5, 0.075, 0.5 + i * 0.155); for (let i = 0; i < 3; i++) log(-0.5, 0.21, 0.58 + i * 0.155); for (let i = 0; i < 2; i++) log(-0.5, 0.345, 0.66 + i * 0.155);
  for (const [x, z] of [[-0.62, -0.72], [0.62, -0.72], [-0.62, 0.02], [0.62, 0.02]]) m.box(0.07, 0.52, 0.07, C.beam, { x, z });
  m.gable(1.5, 0.34, 0.98, C.roof, { y: 0.5, z: -0.35, end: C.plank2, ...R });
  m.box(0.9, 0.16, 0.2, C.plank, { x: 0, y: 0.18, z: -0.35 }); for (const x of [-0.36, 0.36]) m.box(0.06, 0.2, 0.26, C.beam, { x, z: -0.35 }); m.cyl(0.18, 0.18, 0.02, 10, '#aab4ba', { x: 0.1, y: 0.36, z: -0.36, rx: Math.PI / 2, under: 1 });
  m.box(0.5, 0.05, 0.34, '#d8b384', { x: 0.95, z: 0.5 }); m.box(0.5, 0.05, 0.34, '#c99f6c', { x: 0.95, y: 0.05, z: 0.5, ry: 0.06 }); m.box(0.5, 0.05, 0.34, '#d8b384', { x: 0.95, y: 0.1, z: 0.5 });
  for (const [x, z] of [[-1.2, -0.5], [1.3, -0.7], [-1.35, 0.7], [0.4, 1.35], [1.5, 1.0]]) m.cyl(0.1, 0.085, 0.12, 6, C.trunk, { x, z, top: '#d8b384' });
}
function pasture(m) {
  m.at(-0.9, 0, 1.7, 0, () => { m.box(0.94, 0.42, 0.68, C.plank); m.gable(1.1, 0.4, 0.88, C.roof, { y: 0.4, end: C.plank2, ...R }); m.box(0.32, 0.34, 0.03, C.dark, { z: 0.34 }); });
  // Fence, with a gate gap toward town
  const n = 18, r = 2.5; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.17, b = ((i + 1) / n) * Math.PI * 2 + 0.17, x = Math.cos(a) * r, z = Math.sin(a) * r, X = Math.cos(b) * r, Z = Math.sin(b) * r; m.box(0.05, 0.24, 0.05, C.plank2, { x, z }); if (i === 3 || i === 4) continue; const L = Math.hypot(X - x, Z - z); for (const y of [0.09, 0.18]) m.box(L, 0.028, 0.02, C.plank, { x: (x + X) / 2, y, z: (z + Z) / 2, ry: -Math.atan2(Z - z, X - x) }); }
  m.box(0.5, 0.1, 0.18, C.plank2, { x: 0.6, z: 0.9, ry: 0.4 }); m.box(0.42, 0.02, 0.12, C.water, { x: 0.6, y: 0.095, z: 0.9, ry: 0.4 });
}
function mine(m) {
  m.ball(1.25, '#8f877c', { x: 0, y: -0.1, z: -1.05, sy: 0.95, sz: 0.8, lump: 0.35, seed: 3 }); m.ball(0.8, '#7f776d', { x: 0.95, y: -0.1, z: -0.75, sy: 0.9, lump: 0.4, seed: 5 }); m.ball(0.7, '#978f83', { x: -0.95, y: -0.1, z: -0.7, sy: 0.8, lump: 0.4, seed: 8 });
  m.box(0.62, 0.62, 0.3, '#1d1a1a', { z: -0.08 }); for (const x of [-0.34, 0.34]) m.box(0.1, 0.7, 0.12, C.beam, { x, z: 0.1 }); m.box(0.88, 0.11, 0.14, C.beam, { y: 0.68, z: 0.1 }); m.pane(0.1, 0.13, { x: 0.46, y: 0.42, z: 0.13, glow: 2, col: '#6a3a14', frame: C.dark });
  for (const x of [-0.11, 0.11]) m.box(0.025, 0.03, 1.7, C.iron, { x, z: 0.85 }); for (let i = 0; i < 7; i++) m.box(0.4, 0.02, 0.07, C.beam, { z: 0.2 + i * 0.24 });
  m.box(0.3, 0.2, 0.36, C.iron, { y: 0.07, z: 1.15, taper: 1.25 }); m.ball(0.16, '#7d8790', { y: 0.26, z: 1.15, sy: 0.6, lump: 0.5 });
  // Winding gear
  for (const s of [-1, 1]) { m.box(0.07, 1.3, 0.07, C.beam, { x: 1.0 + s * 0.24, z: 0.5, rz: s * 0.16 }); } m.box(0.5, 0.07, 0.07, C.beam, { x: 1.0, y: 1.2, z: 0.5 }); m.cyl(0.2, 0.2, 0.05, 10, C.iron, { x: 1.0, y: 1.32, z: 0.47, rx: Math.PI / 2, under: 1 });
  m.box(0.7, 0.4, 0.56, C.plank2, { x: 1.0, z: 0.55 }); m.lean(0.84, 0.2, 0.72, C.roof, { x: 1.0, y: 0.4, z: 0.55, ...R });
  m.ball(0.42, '#6f7982', { x: -0.95, z: 0.95, cut: 0, sy: 0.7, lump: 0.5, seed: 4 }); m.ball(0.3, '#818b93', { x: -0.6, z: 1.3, cut: 0, sy: 0.7, lump: 0.5, seed: 9 });
}
function quarry(m) {
  const s = ['#c9bfae', '#b7ac9a', '#d5ccbc'];
  m.box(3.0, 0.42, 0.9, s[1], { z: -1.35 }); m.box(2.4, 0.42, 0.7, s[0], { y: 0.42, z: -1.5 }); m.box(1.5, 0.4, 0.5, s[2], { x: -0.3, y: 0.84, z: -1.62 }); m.box(0.8, 0.42, 1.1, s[0], { x: -1.3, z: -0.5 });
  for (const [x, z, r] of [[0.3, 0.55, 0.2], [0.66, 0.5, -0.1], [0.46, 0.86, 0.5], [-0.4, 0.95, 0]]) m.box(0.3, 0.2, 0.22, s[2], { x, z, ry: r }); m.box(0.3, 0.2, 0.22, s[0], { x: 0.46, y: 0.2, z: 0.54, ry: 0.1 });
  // Treadwheel crane
  m.box(0.12, 1.15, 0.12, C.beam, { x: -0.5, z: 0.1 }); m.box(0.09, 1.2, 0.09, C.beam, { x: -0.5, y: 1.05, z: 0.1, rz: -0.95 }); m.box(0.015, 0.75, 0.015, C.rope, { x: 0.43, y: 0.98, z: 0.1 }); m.box(0.2, 0.14, 0.16, s[2], { x: 0.43, y: 0.84, z: 0.1 }); m.cyl(0.3, 0.3, 0.14, 10, C.plank2, { x: -0.5, y: 0.38, z: 0.16, rx: Math.PI / 2, under: 1 });
  m.box(0.6, 0.38, 0.5, C.plank2, { x: 1.2, z: 0.7 }); m.lean(0.74, 0.18, 0.64, C.roof, { x: 1.2, y: 0.38, z: 0.7, ...R });
}
function scaffold(m) {
  m.box(0.96, 0.24, 0.74, C.stone); for (const [x, z] of [[-0.56, 0.46], [0.56, 0.46], [-0.56, -0.46], [0.56, -0.46]]) m.box(0.05, 0.98, 0.05, C.plank, { x, z });
  for (const y of [0.42, 0.86]) { for (const z of [-0.46, 0.46]) m.box(1.2, 0.035, 0.05, C.plank, { y, z }); for (const x of [-0.56, 0.56]) m.box(0.05, 0.035, 0.96, C.plank2, { x, y, z: 0 }); }
  m.box(1.12, 0.03, 0.2, '#d8b384', { y: 0.45, z: 0.5 }); m.box(0.04, 0.62, 0.04, C.beam, { x: -0.42, y: 0.24, z: 0.3 }); m.box(0.04, 0.62, 0.04, C.beam, { x: 0.42, y: 0.24, z: 0.3 }); m.box(0.88, 0.04, 0.04, C.beam, { y: 0.84, z: 0.3 });
  m.box(0.26, 0.14, 0.2, C.stone2, { x: 0.82, z: 0.2, ry: 0.3 }); m.box(0.5, 0.05, 0.12, C.plank, { x: -0.8, z: 0.1, ry: 1.3 });
}
function pileTimber(m) { for (let i = 0; i < 3; i++) m.cyl(0.05, 0.05, 0.56, 5, C.trunk, { x: 0.28, y: 0.05, z: i * 0.105, rz: Math.PI / 2, top: '#d8b384' }); for (let i = 0; i < 2; i++) m.cyl(0.05, 0.05, 0.56, 5, C.trunk, { x: 0.28, y: 0.14, z: 0.05 + i * 0.105, rz: Math.PI / 2, top: '#d8b384' }); }
function pileStone(m) { m.box(0.16, 0.1, 0.12, C.stone, {}); m.box(0.15, 0.1, 0.12, C.pale, { x: 0.18, ry: 0.2 }); m.box(0.16, 0.1, 0.12, C.stone2, { x: 0.08, y: 0.1, ry: -0.1 }); }

// --- Town square ---
function cross(m) { m.cyl(0.42, 0.42, 0.08, 8, C.stone, {}); m.cyl(0.28, 0.28, 0.08, 8, C.pale, { y: 0.08 }); m.box(0.07, 1.5, 0.07, C.beam, { y: 0.14 }); for (const k of [0, 1]) { const o = { ...R, sway: q => (q[0] > 0.2 ? 1.6 : 0.2) }, a = [0.03, 1.58, 0], b = [0.03, 1.2, 0], c = [0.62, 1.26, 0], d = [0.62, 1.54, 0]; if (k) m.quad(b, c, d, a, C.roof, o); else m.quad(a, d, c, b, C.roof, o); } }
function well(m) { m.cyl(0.24, 0.22, 0.2, 8, C.stone, { top: '#2c5f6e' }); for (const x of [-0.22, 0.22]) m.box(0.045, 0.56, 0.045, C.beam, { x }); m.gable(0.62, 0.2, 0.46, C.roof, { y: 0.54, end: C.plank2, ...R }); m.cyl(0.035, 0.035, 0.4, 5, C.plank, { x: 0.2, y: 0.42, rz: Math.PI / 2 }); m.box(0.09, 0.08, 0.09, C.plank2, { x: 0, y: 0.24 }); }
function hall(m) {
  for (const x of [-0.52, -0.17, 0.17, 0.52]) for (const z of [-0.3, 0.3]) m.box(0.08, 0.5, 0.08, C.stone, { x, z });
  m.box(1.22, 0.06, 0.8, C.stone2, {}); m.box(1.2, 0.34, 0.76, C.plaster, { y: 0.5, under: 1 }); beams(m, 1.2, 0.34, 0.76, 0.5); for (const x of [-0.4, 0, 0.42]) m.pane(0.14, 0.17, { x, y: 0.58, z: 0.385 });
  m.gable(1.4, 0.5, 0.98, C.roof, { y: 0.83, end: C.plaster2, ...R }); m.box(0.2, 0.22, 0.2, C.plaster, { y: 1.26 }); m.cyl(0.18, 0, 0.26, 4, C.roof, { y: 1.48, ry: Math.PI / 4, ...R });
  for (const x of [-0.34, 0.05, 0.36]) m.box(0.16, 0.12, 0.14, C.plank, { x, y: 0.06, z: 0.02 });
}
function school(m) {
  m.box(0.94, 0.48, 0.68, '#e9ddc8'); for (const x of [-0.3, 0.3]) m.pane(0.16, 0.24, { x, y: 0.14, z: 0.345 }); door(m, 0, 0.34, 0.3, 0.16, '#2f6f63'); m.gable(1.1, 0.42, 0.86, C.roof, { y: 0.47, end: '#d9c9ac', ...R });
  m.box(0.22, 0.42, 0.22, '#e9ddc8', { x: 0, y: 0.72, z: 0.12 }); m.ball(0.06, C.gold, { x: 0, y: 1.0, z: 0.25 }); m.cyl(0.2, 0, 0.3, 4, C.roof, { x: 0, y: 1.14, z: 0.12, ry: Math.PI / 4, ...R });
}
function baths(m) {
  m.box(1.0, 0.36, 0.72, '#dfe3da'); m.box(1.06, 0.05, 0.78, C.stone, { y: 0.36 }); m.ball(0.34, C.roof, { y: 0.38, sy: 0.95, cut: 0, ...R }); m.ball(0.17, C.roof, { x: -0.36, y: 0.38, cut: 0, ...R }); m.ball(0.17, C.roof, { x: 0.36, y: 0.38, cut: 0, ...R });
  for (const x of [-0.18, 0.18]) m.cyl(0.05, 0.05, 0.36, 6, C.white, { x, z: 0.42 }); m.box(0.5, 0.06, 0.16, C.white, { y: 0.36, z: 0.42 }); m.pane(0.18, 0.26, { x: 0, z: 0.365, col: '#5b3a26', glow: 1 }); for (const x of [-0.36, 0.36]) m.pane(0.12, 0.12, { x, y: 0.16, z: 0.365 });
}
function tower(m) {
  m.cyl(0.5, 0.46, 0.12, 8, C.stone2, {}); m.box(0.56, 1.7, 0.56, C.pale, { y: 0.1, taper: 0.9 }); m.box(0.62, 0.08, 0.62, C.stone, { y: 1.78 }); m.box(0.5, 0.5, 0.5, C.plaster, { y: 1.86 }); m.box(0.62, 0.07, 0.62, C.stone, { y: 2.34 }); m.cyl(0.46, 0, 0.8, 4, C.roof, { y: 2.41, ry: Math.PI / 4, ...R }); m.ball(0.06, C.gold, { y: 3.22 });
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * Math.PI) / 2, () => { m.push(0, 2.1, 0.255, 0).cyl(0.18, 0.18, 0.02, 12, C.white, { rx: Math.PI / 2 }).pop(); m.quad([-0.13, 1.97, 0.28], [0.13, 1.97, 0.28], [0.13, 2.23, 0.28], [-0.13, 2.23, 0.28], C.white, { glow: 1 }); m.box(0.02, 0.12, 0.01, C.dark, { y: 2.1, z: 0.285 }); m.box(0.09, 0.02, 0.01, C.dark, { x: 0.04, y: 2.09, z: 0.285 }); m.pane(0.1, 0.2, { y: 1.2, z: 0.262 }); });
  door(m, 0, 0.28, 0.32, 0.18, '#7a2f26');
}
function lighthouse(m) {
  m.cyl(0.62, 0.55, 0.22, 8, C.stone2, {}); m.cyl(0.36, 0.3, 0.62, 8, C.white, { y: 0.22 }); m.cyl(0.3, 0.265, 0.5, 8, C.red, { y: 0.84 }); m.cyl(0.265, 0.23, 0.5, 8, C.white, { y: 1.34 }); m.cyl(0.36, 0.36, 0.06, 8, C.dark, { y: 1.84 });
  m.cyl(0.19, 0.19, 0.28, 8, '#ffe9b0', { y: 1.9, glow: 1, lid: 1 }); m.cyl(0.3, 0, 0.3, 8, C.red, { y: 2.18 }); m.ball(0.05, C.gold, { y: 2.5 }); door(m, 0, 0.33, 0.3, 0.16, '#2d6a7a');
  m.box(0.6, 0.36, 0.5, C.white, { x: -0.62, y: 0.02, z: 0.1 }); m.gable(0.72, 0.28, 0.64, C.roof, { x: -0.62, y: 0.38, z: 0.1, end: C.cream, ...R }); m.pane(0.12, 0.13, { x: -0.62, y: 0.14, z: 0.355 });
}
function harbour(m) { // stands on the shore beside the pier
  m.box(1.2, 0.5, 0.74, C.plank, { x: -1.15, z: -0.7 }); m.gable(1.36, 0.42, 0.94, C.roof, { x: -1.15, y: 0.49, z: -0.7, end: C.plank2, ...R }); m.box(0.42, 0.36, 0.03, C.dark, { x: -1.15, z: -0.32 });
  m.box(0.1, 1.05, 0.1, C.beam, { x: 0.72, z: 0.1 }); m.box(0.08, 0.95, 0.08, C.beam, { x: 0.72, y: 0.95, z: 0.1, rx: 1.05 }); m.box(0.014, 0.6, 0.014, C.rope, { x: 0.72, y: 0.82, z: 0.9 });
  for (const [x, z, s] of [[0.95, -0.5, 0.24], [1.2, -0.42, 0.2], [1.05, -0.72, 0.22], [-0.42, -0.62, 0.2]]) m.box(s, s * 0.8, s, C.plank2, { x, z, ry: x * 3 }); for (const [x, z] of [[1.3, -0.1], [1.12, 0.02]]) m.cyl(0.09, 0.09, 0.2, 7, C.plank, { x, z, top: C.plank2 });
}
function bridge(m) { // spans z from -1 to 1, deck at y = 0
  m.box(0.95, 0.09, 2.1, C.stone, { y: -0.09, under: 1 }); for (const x of [-0.46, 0.46]) { m.box(0.09, 0.15, 2.1, C.pale, { x, y: 0 }); for (const z of [-1, 1]) m.box(0.15, 0.26, 0.15, C.stone, { x, z }); }
  for (const z of [-0.62, 0.62]) m.box(0.9, 0.9, 0.24, C.stone2, { y: -0.98, z });
}
function camp(m) { for (const [x, z, r, c] of [[-0.4, 0, 0.3, '#4d4a45'], [0.42, 0.12, -0.5, '#5d5348']]) m.at(x, 0, z, r, () => m.gable(0.6, 0.4, 0.5, c, { eave: 0, end: C.dark })); m.box(0.035, 1.0, 0.035, C.dark, { x: 0, z: -0.3 }); m.quad([0, 0.98, -0.3], [0.4, 0.94, -0.3], [0.4, 0.7, -0.3], [0, 0.72, -0.3], '#232126', { sway: 1 }); m.quad([0, 0.72, -0.3], [0.4, 0.7, -0.3], [0.4, 0.94, -0.3], [0, 0.98, -0.3], '#232126', { sway: 1 }); m.cyl(0.1, 0, 0.16, 5, '#ff9a3c', { z: 0.5, glow: 2 }); }
function tent(m) { m.cyl(0.62, 0.6, 0.5, 8, C.white, { lid: 1 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832, b = ((i + 1) / 8) * 6.2832; m.tri([Math.cos(b) * 0.7, 0.48, Math.sin(b) * 0.7], [Math.cos(a) * 0.7, 0.48, Math.sin(a) * 0.7], [0, 1.15, 0], i % 2 ? C.white : C.roof, i % 2 ? {} : R); } m.box(0.03, 0.3, 0.03, C.dark, { y: 1.12 }); m.tri([0, 1.42, 0], [0, 1.28, 0], [0.24, 1.35, 0], C.gold, { sway: 0.8 }); m.tri([0, 1.28, 0], [0, 1.42, 0], [0.24, 1.35, 0], C.gold, { sway: 0.8 }); m.pane(0.3, 0.34, { z: 0.6, col: '#5a3a2a', frame: null }); }
function lamp(m) { m.box(0.035, 0.5, 0.035, C.iron, {}); m.box(0.09, 0.1, 0.09, '#ffe2a0', { y: 0.5, glow: 1 }); m.cyl(0.08, 0, 0.06, 4, C.iron, { y: 0.6, ry: Math.PI / 4 }); }

// A market stall. The awning takes the colour of the good on sale.
function stall(m) { for (const [x, z] of [[-0.2, -0.13], [0.2, -0.13], [-0.2, 0.15], [0.2, 0.15]]) m.box(0.025, z > 0 ? 0.3 : 0.38, 0.025, C.beam, { x, z }); for (let i = 0; i < 5; i++) m.quad([-0.24 + i * 0.096, 0.29, 0.24], [-0.144 + i * 0.096, 0.29, 0.24], [-0.144 + i * 0.096, 0.39, -0.17], [-0.24 + i * 0.096, 0.39, -0.17], i % 2 ? C.white : C.roof, i % 2 ? {} : R); m.box(0.42, 0.13, 0.15, C.plank2, { z: 0.04 }); }
function crate(m) { m.box(0.1, 0.07, 0.09, C.plank, {}); m.ball(0.045, C.roof, { y: 0.08, sx: 1.1, sy: 0.7, ...R }); }

// --- Trees and stones ---
function pine(m) { m.cyl(0.055, 0.045, 0.24, 5, C.trunk, { lid: 1 }); const g = ['#3e6b48', '#467551', '#4f805a']; m.cyl(0.34, 0.13, 0.36, 6, g[0], { y: 0.18, sway: 0.4, lid: 1 }); m.cyl(0.27, 0.08, 0.34, 6, g[1], { y: 0.44, ry: 0.4, sway: 0.8, lid: 1 }); m.cyl(0.19, 0, 0.38, 6, g[2], { y: 0.7, ry: 0.8, sway: 1.2 }); }
function oak(m) { m.cyl(0.06, 0.05, 0.36, 5, C.trunk, { lid: 1 }); const w = [1, 1, 1]; m.ball(0.34, w, { y: 0.62, sy: 0.92, lump: 0.35, seed: 2, leaf: 1, sway: 0.8 }); m.ball(0.21, [0.88, 0.88, 0.88], { x: 0.2, y: 0.48, z: 0.1, lump: 0.3, seed: 6, leaf: 1, sway: 0.6 }); }
function rock(m) { m.ball(0.3, '#a29a8d', { y: 0.04, sy: 0.7, lump: 0.6, seed: 3 }); m.ball(0.17, '#8e867a', { x: 0.28, y: 0.02, z: 0.1, sy: 0.7, lump: 0.6, seed: 7 }); }
function bush(m) { m.ball(0.15, [0.9, 0.9, 0.9], { y: 0.07, sy: 0.8, lump: 0.3, seed: 4, leaf: 1 }); m.ball(0.1, [0.8, 0.8, 0.8], { x: 0.13, y: 0.05, z: 0.04, lump: 0.3, seed: 5, leaf: 1 }); }

// --- Things that move ---
function person(m) { m.cyl(0.062, 0.038, 0.155, 6, C.roof, { ...R }); m.box(0.035, 0.03, 0.035, C.dark, { x: -0.022 }); m.ball(0.043, C.skin, { y: 0.19 }); m.cyl(0.05, 0.028, 0.03, 6, C.roof, { y: 0.215, ...R }); }
function cart(m) { // drawn by a pony; the load is a separate model
  m.box(0.34, 0.05, 0.56, C.plank, { y: 0.16, z: -0.12, under: 1 }); for (const x of [-0.17, 0.17]) m.box(0.025, 0.1, 0.56, C.plank2, { x, y: 0.2, z: -0.12 }); m.box(0.34, 0.1, 0.025, C.plank2, { y: 0.2, z: -0.4 });
  for (const x of [-0.2, 0.2]) m.push(x, 0.13, -0.14, 0, 1, 0, Math.PI / 2).cyl(0.13, 0.13, 0.035, 8, C.dark, { y: -0.017, under: 1, top: C.plank2 }).pop();
  for (const x of [-0.1, 0.1]) m.box(0.02, 0.02, 0.44, C.beam, { x, y: 0.18, z: 0.36 });
  m.box(0.13, 0.15, 0.34, '#8a5a3a', { y: 0.16, z: 0.48 }); m.box(0.085, 0.17, 0.1, '#8a5a3a', { y: 0.26, z: 0.64, rx: 0.45 }); m.box(0.075, 0.08, 0.16, '#7a4e32', { y: 0.38, z: 0.76 }); m.box(0.03, 0.12, 0.08, C.dark, { y: 0.32, z: 0.6 }); for (const [x, z] of [[-0.045, 0.36], [0.045, 0.36], [-0.045, 0.6], [0.045, 0.6]]) m.box(0.035, 0.17, 0.035, '#6d4630', { x, z, lid: 1 });
  m.cyl(0.055, 0.04, 0.13, 6, C.roof, { y: 0.21, z: 0.1, ...R }); m.ball(0.043, C.skin, { y: 0.37, z: 0.1 }); m.cyl(0.075, 0.03, 0.045, 6, C.thatch2, { y: 0.39, z: 0.1 });
}
function load(m) { m.box(0.27, 0.1, 0.4, C.plank2, { y: 0.21, z: -0.16 }); m.ball(0.15, C.roof, { y: 0.31, z: -0.05, sx: 0.85, sy: 0.75, ...R }); m.ball(0.15, C.roof, { y: 0.31, z: -0.27, sx: 0.85, sy: 0.7, seed: 4, lump: 0.2, ...R }); }
function ship(m) { // sails take the colour of the owner, the deck cargo is a separate model
  const h = [[0, 0.95], [0.26, 0.5], [0.33, 0], [0.3, -0.5], [0.22, -0.8]], lo = 0.62, hull = '#7a4f34', rim = '#e9dcc0';
  for (const s of [1, -1]) for (let i = 0; i < h.length - 1; i++) { const [x, z] = h[i], [X, Z] = h[i + 1], a = [x * s, 0.3 + (i === 0 ? 0.12 : 0), z], b = [X * s, 0.3 + (i >= 2 ? 0.05 * (i - 1) : 0), Z], c = [X * s * lo, -0.12, Z * 0.86], d = [x * s * lo, -0.12, z * 0.82]; if (s > 0) m.quad(a, b, c, d, hull, {}); else m.quad(b, a, d, c, hull, {}); const a2 = [a[0], a[1] + 0.045, a[2]], b2 = [b[0], b[1] + 0.045, b[2]]; if (s > 0) m.quad(a2, b2, b, a, rim, {}); else m.quad(b2, a2, a, b, rim, {}); }
  m.quad([-0.22, 0.4, -0.8], [0.22, 0.4, -0.8], [0.14, -0.12, -0.69], [-0.14, -0.12, -0.69], hull, {}); m.quad([0.22, 0.4, -0.8], [-0.22, 0.4, -0.8], [-0.14, -0.12, -0.69], [0.14, -0.12, -0.69], hull, {});
  m.quad([-0.3, 0.27, -0.75], [-0.3, 0.27, 0.35], [0.3, 0.27, 0.35], [0.3, 0.27, -0.75], '#b88d5e', {}); m.tri([-0.3, 0.27, 0.35], [0, 0.27, 0.86], [0.3, 0.27, 0.35], '#b88d5e', {});
  m.box(0.4, 0.2, 0.26, C.plank2, { y: 0.27, z: -0.62 }); m.pane(0.1, 0.07, { x: 0, y: 0.32, z: -0.755, ry: Math.PI });
  m.box(0.045, 1.5, 0.045, C.beam, { y: 0.25, z: 0.12 }); m.box(0.9, 0.03, 0.03, C.beam, { y: 1.52, z: 0.14 }); m.box(0.8, 0.03, 0.03, C.beam, { y: 0.66, z: 0.16 });
  const P = (u, v) => [(-0.42 + 0.84 * u) * (0.9 + 0.1 * v), 0.68 + 0.84 * v, 0.17 + 0.24 * Math.sin(Math.PI * u) * Math.sin(Math.PI * (0.15 + 0.75 * v))];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const a = P(i / 4, j / 3), b = P((i + 1) / 4, j / 3), c = P((i + 1) / 4, (j + 1) / 3), d = P(i / 4, (j + 1) / 3), o = i % 2 ? {} : R, k = i % 2 ? C.cream : C.roof; m.quad(a, b, c, d, k, o); m.quad(b, a, d, c, k, o); }
  m.tri([0, 1.5, 0.2], [0, 0.45, 0.92], [0, 0.5, 0.3], C.cream, {}); m.tri([0, 0.45, 0.92], [0, 1.5, 0.2], [0, 0.5, 0.3], C.cream, {}); m.tri([0, 1.86, 0.12], [0, 1.74, 0.12], [0, 1.8, -0.2], C.red, { sway: 1 }); m.tri([0, 1.74, 0.12], [0, 1.86, 0.12], [0, 1.8, -0.2], C.red, { sway: 1 });
}
function boat(m) { for (const s of [1, -1]) { const q = [[0, 0.36], [0.12, 0.1], [0.12, -0.2], [0.07, -0.34]]; for (let i = 0; i < 3; i++) { const [x, z] = q[i], [X, Z] = q[i + 1], a = [x * s, 0.13, z], b = [X * s, 0.13, Z], c = [X * s * 0.6, -0.05, Z * 0.85], d = [x * s * 0.6, -0.05, z * 0.85]; if (s > 0) m.quad(a, b, c, d, '#3a7f8c', {}); else m.quad(b, a, d, c, '#3a7f8c', {}); } } m.quad([-0.11, 0.1, -0.3], [-0.11, 0.1, 0.1], [0.11, 0.1, 0.1], [0.11, 0.1, -0.3], C.plank, {}); m.tri([-0.11, 0.1, 0.1], [0, 0.1, 0.32], [0.11, 0.1, 0.1], C.plank, {}); m.box(0.02, 0.46, 0.02, C.beam, { y: 0.08, z: 0.05 }); m.tri([0, 0.52, 0.05], [0, 0.16, 0.05], [0, 0.16, -0.3], C.cream, {}); m.tri([0, 0.16, 0.05], [0, 0.52, 0.05], [0, 0.16, -0.3], C.cream, {}); m.cyl(0.045, 0.03, 0.12, 5, C.roof, { y: 0.1, z: -0.16, ...R }); m.ball(0.036, C.skin, { y: 0.25, z: -0.16 }); }
function sheep(m) { m.ball(0.1, C.white, { y: 0.13, sz: 1.35, sy: 0.9, lump: 0.25 }); m.box(0.055, 0.07, 0.08, '#4b423d', { y: 0.12, z: 0.13 }); for (const [x, z] of [[-0.04, -0.06], [0.04, -0.06], [-0.04, 0.06], [0.04, 0.06]]) m.box(0.022, 0.08, 0.022, '#4b423d', { x, z, lid: 1 }); }
function gull(m) { m.tri([0, 0, 0.12], [0.03, 0.02, -0.1], [-0.03, 0.02, -0.1], C.white, {}); for (const s of [1, -1]) { const a = [0, 0.02, 0.05], b = [0.2 * s, 0.07, 0.0], c = [0.36 * s, 0.03, -0.08], d = [0, 0.02, -0.06]; m.tri(a, b, d, C.white, {}); m.tri(a, d, b, C.white, {}); m.tri(b, c, d, '#8d979c', {}); m.tri(b, d, c, '#8d979c', {}); } }
function puff(m) { m.ball(0.5, C.white, { lump: 0.3 }); }
function flame(m) { m.cyl(0.17, 0, 0.5, 5, '#ffb347', { glow: 2 }); m.cyl(0.09, 0, 0.34, 5, '#fff0b0', { x: 0.08, z: 0.06, glow: 2 }); }

// Buildings in town stand on a stone footing, so sloping ground never shows a gap underneath.
const on = (f, w = 1, d = 0.8, z = 0) => m => { f(m); m.box(w, 0.5, d, C.stone2, { y: -0.5, z, lid: 1 }); };
const LIST = { home0: on(home0, 0.82, 0.7), home1: on(m => home1(m)), home2: on(m => home1(m, true), 1.3, 0.78), home3: on(home3), home4: on(home4, 1.14, 1.1, 0.12), home5: on(home5, 1.26, 0.94), bakery: on(bakery, 1.04, 0.84), weaver: on(weaver, 1.18, 0.7, -0.1), smithy: on(smithy, 1.06, 0.86), brewery: on(brewery, 1.06, 0.84), farm, mill, sails, fishery, pier, lumber, pasture, mine, quarry, scaffold, pileTimber, pileStone, cross, well, hall, school, baths, tower, lighthouse, harbour, bridge, camp, tent, lamp, stall, crate, pine, oak, rock, bush, person, cart, load, ship, boat, sheep, gull, puff, flame };
export const MODEL_NAMES = Object.keys(LIST);
export function model(name) { const m = new Model(); LIST[name](m); return m.build(); }

// Each town keeps one roof colour. The interface uses the same colours for the same towns.
export const TOWN_COLOR = Object.fromEntries(TOWN_KINDS.map(k => [k.id, k.color]));
export const GOOD_COLOR = GOODS.map(g => g.color);
