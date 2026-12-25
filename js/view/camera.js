// The camera: drag to slide the island, right-drag or twist to turn it, wheel or pinch to zoom. Keys work too.

import { clamp, lerp, smooth } from '../sim/util.js';
import { N } from '../sim/worldgen.js';

const T = globalThis.THREE;
const FOV = 26, NEAR = 11, FAR = 300;

export class Rig {
  constructor(canvas, ground) {
    this.canvas = canvas; this.ground = ground; this.cam = new T.PerspectiveCamera(FOV, 1, 1, 2400);
    this.target = new T.Vector3(N / 2, 0, N / 2); this.goal = { x: N / 2, z: N / 2, dist: 210, yaw: 0.35, tilt: 0 };
    this.x = this.goal.x; this.z = this.goal.z; this.dist = 210; this.yaw = 0.35; this.tilt = 0; this.follow = null; this.drift = 0; this.pointers = new Map(); this.keys = new Set(); this.moved = 0; this.shift = { x: 0, y: 0 }; this.lean = { x: 0, y: 0, top: 0 }; this.whole = false; // lean is how much of the screen is covered at the right, bottom and top; shift eases toward it
    this.ray = new T.Raycaster(); this.onTap = null; this.onMove = null; this.touched = false; this.still = matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const on = (n, f, o) => { canvas.addEventListener(n, f, o); (this.offs ||= []).push(() => canvas.removeEventListener(n, f, o)); };
    on('pointerdown', e => this.down(e)); on('pointermove', e => this.move(e)); on('pointerup', e => this.up(e)); on('pointercancel', e => this.up(e, true));
    on('wheel', e => { e.preventDefault(); this.zoom(Math.exp(clamp(e.deltaY, -120, 120) * (e.ctrlKey ? 0.006 : 0.0016)), e.offsetX, e.offsetY); }, { passive: false }); on('contextmenu', e => e.preventDefault());
    // Keys steer the map unless something else on the page is using them.
    const win = (n, f) => { addEventListener(n, f); this.offs.push(() => removeEventListener(n, f)); }, free = e => !e.ctrlKey && !e.metaKey && !e.altKey && (e.target === canvas || e.target === document.body);
    win('keydown', e => { if (free(e) && this.key(e.key)) { this.keys.add(e.key.toLowerCase()); e.preventDefault(); } }); win('keyup', e => this.keys.delete(e.key.toLowerCase())); win('blur', () => this.keys.clear());
  }
  key(k) { return ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', 'q', 'e', '+', '-', '='].includes(k.toLowerCase()); }
  dispose() { this.offs.forEach(f => f()); }

  // Frames the whole island. box is { x, z, r }.
  frameAll(box) { this.home = box; this.whole = true; const g = this.goal; g.x = box.x; g.z = box.z; g.dist = this.all; }
  get all() { const b = this.home || { r: 66 }, w = Math.max(80, this.w - this.lean.x), h = Math.max(80, this.h - this.lean.y - this.lean.top); return (b.r / Math.tan((FOV * Math.PI) / 360)) * (this.h / h || 1) * Math.max(0.86, 1.02 / (w / h || 1)); }

  // After a change in what is covered: keeps the whole island in sight if it was, and skips the easing when asked to.
  settle(now) { if (this.whole) this.goal.dist = this.all; if (now) { this.shift.x = this.lean.x; this.shift.y = this.lean.y - this.lean.top; } }

  size(w, h) { this.w = w; this.h = h; this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  // How far out the camera may go: further on tall narrow screens, so the whole island still fits.
  get far() { return Math.max(FAR, this.all * 1.12); }

  // Where a screen point meets the ground.
  hit(px, py) {
    const r = this.ray; r.setFromCamera({ x: (px / this.w) * 2 - 1, y: -(py / this.h) * 2 + 1 }, this.cam); const o = r.ray.origin, d = r.ray.direction; if (d.y > -0.02) return null;
    let t = (14 - o.y) / d.y, last = t; const end = (-0.1 - o.y) / d.y, step = Math.max(0.4, (end - t) / 90);
    for (; t < end; t += step) { const x = o.x + d.x * t, z = o.z + d.z * t, y = o.y + d.y * t; if (y <= Math.max(0, this.ground.y(x, z))) { let a = last, b = t; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (o.y + d.y * m <= Math.max(0, this.ground.y(o.x + d.x * m, o.z + d.z * m))) b = m; else a = m; } t = b; break; } last = t; }
    return { x: o.x + d.x * t, z: o.z + d.z * t };
  }

  down(e) {
    this.canvas.focus({ preventScroll: true }); this.canvas.setPointerCapture?.(e.pointerId); this.pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY }); this.touched = true; this.drift = 0;
    if (this.pointers.size === 1) { this.moved = 0; this.turn = e.button === 2 || e.button === 1 || e.shiftKey || e.ctrlKey; this.grab = this.turn ? null : this.plane(e.offsetX, e.offsetY); this.flick = { x: 0, z: 0 }; } else { this.moved = 99; this.pinch = null; }
  }
  // Dragging works on a flat plane at the height of the camera's target, so the ground under the finger stays there.
  plane(px, py) { const r = this.ray; r.setFromCamera({ x: (px / this.w) * 2 - 1, y: -(py / this.h) * 2 + 1 }, this.cam); const o = r.ray.origin, d = r.ray.direction, t = (this.target.y - o.y) / Math.min(d.y, -0.05); return { x: o.x + d.x * t, z: o.z + d.z * t }; }
  move(e) {
    const p = this.pointers.get(e.pointerId); if (!p) { this.onMove?.(e.offsetX, e.offsetY, e.pointerType); return; }
    const dx = e.offsetX - p.x, dy = e.offsetY - p.y; p.x = e.offsetX; p.y = e.offsetY; this.moved += Math.abs(dx) + Math.abs(dy);
    if (this.pointers.size === 1) {
      if (this.moved < 5) return; this.whole = false;
      if (this.turn) { this.goal.yaw -= dx * 0.006; this.goal.tilt = clamp(this.goal.tilt + dy * 0.004, -0.45, 0.4); } else if (this.grab) { this.follow = null; const q = this.plane(p.x, p.y); this.goal.x += this.grab.x - q.x; this.goal.z += this.grab.z - q.z; this.x += this.grab.x - q.x; this.z += this.grab.z - q.z; this.rein(); this.apply(); }
    } else {
      const [a, b] = [...this.pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (this.pinch) { this.zoom(this.pinch.d / Math.max(20, d), mx, my, true); let t = ang - this.pinch.ang; if (t > Math.PI) t -= 2 * Math.PI; if (t < -Math.PI) t += 2 * Math.PI; this.goal.yaw += t; this.goal.tilt = clamp(this.goal.tilt + (my - this.pinch.my) * 0.002, -0.45, 0.4); this.yaw = this.goal.yaw; } this.pinch = { d, ang, my };
    }
  }
  up(e, cancel) {
    const p = this.pointers.get(e.pointerId); this.pointers.delete(e.pointerId); this.pinch = null;
    if (p && !cancel && this.moved < 6 && !this.turn && this.pointers.size === 0) this.onTap?.(p.x, p.y, e.pointerType);
    if (this.pointers.size === 1) { const q = [...this.pointers.values()][0]; this.grab = this.plane(q.x, q.y); this.turn = false; }
  }
  zoom(k, px = this.w / 2, py = this.h / 2, now = false) {
    this.touched = true; this.whole = false; this.drift = 0; const g = this.goal, d = clamp(g.dist * k, NEAR, this.far), r = 1 - d / g.dist, p = this.follow ? null : this.plane(px, py);
    if (p) { g.x += (p.x - g.x) * r * 0.9; g.z += (p.z - g.z) * r * 0.9; } g.dist = d; if (now) { this.dist = d; this.x = g.x; this.z = g.z; } this.rein();
  }
  rein() { const g = this.goal, m = 10; g.x = clamp(g.x, m, N - m); g.z = clamp(g.z, m, N - m); this.x = clamp(this.x, m, N - m); this.z = clamp(this.z, m, N - m); }
  turnBy(a) { this.goal.yaw += a; this.touched = true; }
  fly(x, z, dist = this.goal.dist, yaw) { this.follow = null; this.whole = false; Object.assign(this.goal, { x, z, dist: clamp(dist, NEAR, this.far) }); if (yaw !== undefined) this.goal.yaw = yaw; this.rein(); if (this.still) this.jump(); }
  jump() { const g = this.goal; this.x = g.x; this.z = g.z; this.dist = g.dist; this.yaw = g.yaw; this.tilt = g.tilt; this.apply(); }

  frame(dt) {
    const g = this.goal, k = this.keys, sp = g.dist * 0.55 * dt;
    if (k.size) { let f = 0, s = 0; if (k.has('w') || k.has('arrowup')) f++; if (k.has('s') || k.has('arrowdown')) f--; if (k.has('d') || k.has('arrowright')) s++; if (k.has('a') || k.has('arrowleft')) s--; if (f || s) { this.follow = null; this.whole = false; g.x += (-Math.sin(this.yaw) * f + Math.cos(this.yaw) * s) * sp; g.z += (-Math.cos(this.yaw) * f - Math.sin(this.yaw) * s) * sp; this.rein(); } if (k.has('q')) g.yaw -= dt * 1.3; if (k.has('e')) g.yaw += dt * 1.3; if (k.has('+') || k.has('=')) this.zoom(Math.exp(-dt * 1.6)); if (k.has('-')) this.zoom(Math.exp(dt * 1.6)); }
    if (this.follow) { this.whole = false; const p = this.follow(); if (p) { g.x = p[0]; g.z = p[1]; } else this.follow = null; }
    if (this.drift && !this.still) g.yaw += dt * this.drift;
    const e = 1 - Math.exp(-dt * 5.5), slow = 1 - Math.exp(-dt * 4); this.x += (g.x - this.x) * e; this.z += (g.z - this.z) * e; this.dist = Math.exp(lerp(Math.log(this.dist), Math.log(g.dist), slow)); this.yaw += (g.yaw - this.yaw) * e; this.tilt += (g.tilt - this.tilt) * e;
    const s = this.shift, l = this.lean, low = l.y - l.top, m = this.still ? 1 : e; s.x = Math.abs(l.x - s.x) < 0.5 ? l.x : s.x + (l.x - s.x) * m; s.y = Math.abs(low - s.y) < 0.5 ? low : s.y + (low - s.y) * m;
    this.apply();
  }
  apply() {
    // High up the camera looks down on a map; close in it drops toward street level.
    const n = smooth(Math.log(NEAR), Math.log(150), Math.log(this.dist)), pitch = clamp(lerp(0.5, 0.94, n) + this.tilt, 0.24, 1.42), y = Math.max(0, this.ground.y(this.x, this.z)); this.gy = this.gy === undefined ? y : this.gy + (y - this.gy) * 0.12;
    this.target.set(this.x, this.gy + 0.4, this.z);
    // A panel over part of the screen shifts the middle of the view, so what you picked stays in sight.
    const c = this.cam, sx = this.shift.x / (this.h || 1), sy = this.shift.y / (this.h || 1); c.position.set(this.x + Math.sin(this.yaw) * Math.cos(pitch) * this.dist, this.target.y + Math.sin(pitch) * this.dist, this.z + Math.cos(this.yaw) * Math.cos(pitch) * this.dist); c.lookAt(this.target);
    if (sx || sy) c.setViewOffset(this.w, this.h, this.shift.x / 2, this.shift.y / 2, this.w, this.h); else if (c.view) c.clearViewOffset();
    c.near = Math.max(0.5, this.dist * 0.08); c.far = this.dist * 6 + 300; c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
}
