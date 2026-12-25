// The view: owns the scene and draws the world every frame. It reads the simulation and never changes it.

import { clamp } from '../sim/util.js';
import { N } from '../sim/worldgen.js';
import { U, hex } from './kit.js';
import { Ground, Sea, Forest } from './land.js';
import { Paths, along } from './paths.js';
import { Rig } from './camera.js';
import { Sky } from './sky.js';
import { Towns } from './towns.js';
import { Movers } from './movers.js';
import { GOOD_COLOR } from './models.js';

const T = globalThis.THREE;

export class View {
  // quality: 0 for phones and weak machines, 1 for normal, 2 for strong ones
  constructor(canvas, { quality = 1 } = {}) {
    this.canvas = canvas; this.quality = quality;
    this.gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = T.PCFSoftShadowMap; this.gl.toneMapping = T.NoToneMapping; this.time = 0; this.ribbons = []; this.slow = 0; this.ratio = Math.min(devicePixelRatio || 1, quality ? 2 : 1.6); this.gl.setPixelRatio(this.ratio);
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.onLost?.(); });
  }

  // Builds everything for a new or loaded world.
  load(w) {
    if (this.scene) this.unload();
    this.w = w; const q = this.quality, s = (this.scene = new T.Scene());
    this.ground = new Ground(s, w.land, { paint: q ? 2048 : 1024 }); this.sea = new Sea(s, w.land); this.paths = new Paths(w.land); this.forest = new Forest(s, w, { dense: q ? 2 : 1 });
    const old = this.rig; if (old) old.ground = this.ground; else this.rig = new Rig(this.canvas, this.ground);
    this.towns = new Towns(s, w, this.ground); const hour = this.sky?.hour; this.sky = new Sky(s, this.ground, this.sea, { shadow: q === 2 ? 4096 : q ? 2048 : 1024 }); if (hour !== undefined) this.sky.hour = hour;
    this.towns.sync(w); this.ground.paint(w, this.paths); this.movers = new Movers(s, w, this.ground, this.towns, this.paths);
    w.dirty = { lots: false, trees: false, roads: false }; w.fx.length = 0; this.stale = { lots: 0, paint: 0, trees: 0, market: 0 }; this.guests = ''; this.ring = this.marker(); this.sel = null; this.size();
    let x0 = N, x1 = 0, z0 = N, z1 = 0; for (let k = 0; k < w.land.h.length; k++) if (w.land.h[k] > 0) { const x = k % (N + 1), z = (k / (N + 1)) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } this.rig.frameAll({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: Math.hypot(x1 - x0, z1 - z0) * 0.44 });
  }
  unload() { this.towns.dispose(); this.movers.dispose(); this.ground.dispose(); this.scene.traverse(o => { if (o.isMesh || o.isPoints || o.isLine) { o.geometry?.dispose(); } }); this.scene = null; this.ribbons = []; }

  size() { const c = this.canvas, w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight; if (w === this.width && h === this.height) return; this.width = w; this.height = h; this.gl.setSize(w, h, false); this.rig?.size(w, h); }

  marker() {
    const g = new T.RingGeometry(0.86, 1, 40); g.rotateX(-Math.PI / 2); const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: '#fff6dd', transparent: true, opacity: 0.95, depthTest: false })); m.renderOrder = 4; m.visible = false; this.scene.add(m);
    const p = new T.ConeGeometry(0.2, 0.36, 4); p.rotateX(Math.PI); const a = new T.Mesh(p, new T.MeshBasicMaterial({ color: '#e8543a' })); a.visible = false; this.scene.add(a); this.arrow = a; return m;
  }

  tick() { this.movers.tick(this.w); }

  // --- Selecting ---
  // The nearest thing to a point on the screen: movers first, then buildings, then the town around it.
  pick(px, py, touch) {
    const slack = touch ? 26 : 14; let best = null, bd = Infinity; const try_ = (type, id, x, y, z, r, w8 = 1, town) => { const q = this.project(x, y, z); if (!q) return; const reach = Math.max(slack, r * q.k), d = Math.hypot(q.x - px, q.y - py); if (d < reach && d * w8 < bd) { bd = d * w8; best = { type, id, town }; } };
    for (const o of this.movers.trade.values()) if (o.x !== undefined) try_('merchant', o.id, o.x, o.y + 0.2, o.z, 0.5, 0.5);
    if (this.rig.dist < 90) for (const [id, q] of this.movers.walk) if (q.out) try_('person', id, q.x, q.y + 0.12, q.z, 0.14, 0.75);
    for (const s of this.towns.spots) if (s.type !== 'town') try_(s.type, s.id, s.x, s.y, s.z, s.r, this.rig.dist > 130 ? 3 : 1, s.town);
    if (best) return best;
    const g = this.rig.hit(px, py); if (!g) return null; let t0 = null, td = 15; for (const t of this.w.towns) { const d = Math.hypot(t.x - g.x, t.z - g.z); if (d < td) { td = d; t0 = t; } } return t0 ? { type: 'town', id: t0.id } : null;
  }
  // Screen position of a point on the map, with k the number of pixels per map unit there.
  project(x, y, z) { const v = (this.pv ||= new T.Vector3()).set(x, y, z).project(this.rig.cam); if (v.z > 1) return null; return { x: (v.x * 0.5 + 0.5) * this.width, y: (-v.y * 0.5 + 0.5) * this.height, k: this.height / (2 * Math.tan((13 * Math.PI) / 180) * this.rig.dist) }; }

  // Where a thing is right now: [x, y, z, radius], or null when it cannot be seen.
  find(sel) {
    if (!sel) return null; const w = this.w;
    if (sel.type === 'merchant') { const o = this.movers.trade.get(sel.id); return o && o.x !== undefined ? [o.x, o.y, o.z, 0.6] : null; }
    if (sel.type === 'person') { const q = this.movers.walk.get(sel.id); if (q && q.out) return [q.x, q.y, q.z, 0.26]; const p = w.P.get(sel.id); return p ? this.find({ type: 'home', id: p.hh }) : null; }
    if (sel.type === 'town') { const t = w.towns[sel.id]; return [t.x, t.y, t.z, 3.3]; }
    const s = this.towns.spots.find(q => q.type === sel.type && q.id === sel.id && (sel.town === undefined || q.town === sel.town)); return s ? [s.x, this.ground.y(s.x, s.z), s.z, s.r + 0.2] : null;
  }
  select(sel) { this.sel = sel; }
  look(sel, dist) { const p = this.find(sel); if (!p) return false; const far = dist ?? (sel.type === 'town' ? 46 : sel.type === 'person' ? 16 : sel.type === 'merchant' ? 30 : 24); this.rig.fly(p[0], p[2], Math.min(this.rig.goal.dist, far) < far * 0.5 ? far : Math.min(this.rig.goal.dist, far)); return true; }
  follow(sel) { this.rig.follow = sel ? () => { const p = this.find(sel); return p ? [p[0], p[2]] : null; } : null; }

  // --- Lines drawn over the map ---
  // Bands of dashes: a merchant's route on the ground, or trade between towns in an arc overhead.
  band(points, width, color, { speed = 1, dash = 1, up = 0, fade = 1 } = {}) {
    const pos = [], uv = [], ix = []; let d = 0;
    points.forEach((p, i) => { const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L; if (i) d += Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1], p[2] - points[i - 1][2]); pos.push(p[0] + nx * width, p[1] + up, p[2] + nz * width, p[0] - nx * width, p[1] + up, p[2] - nz * width); uv.push(0, d, 1, d); if (i) { const q = i * 2; ix.push(q - 2, q, q - 1, q - 1, q, q + 1); } });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide, uniforms: { uTime: U.uTime, uCol: { value: hex(color) }, uLen: { value: d }, uFade: { value: fade } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `uniform float uTime, uLen, uFade; uniform vec3 uCol; varying vec2 vUv; void main(){ float s = fract(vUv.y / ${dash.toFixed(2)} - uTime * ${speed.toFixed(2)}); float e = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x); float a = mix(0.32, 1.0, smoothstep(0.0, 0.08, s) * smoothstep(0.62, 0.54, s)) * e * smoothstep(0.0, 1.2, vUv.y) * smoothstep(uLen, uLen - 1.2, vUv.y); gl_FragColor = vec4(mix(uCol, vec3(1.0), 0.12), a * uFade);
#include <colorspace_fragment>
}` }));
    m.renderOrder = 3; m.frustumCulled = false; this.scene.add(m); this.ribbons.push(m); return m;
  }
  clearBands() { for (const m of this.ribbons) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); } this.ribbons = []; }

  // The road ahead of one merchant.
  showRoute(id) {
    this.clearBands(); const m = this.w.M.get(id); if (!m || !m.route) return;
    m.route.slice(m.leg).forEach((L, i) => { const E = this.movers.edges[L.edge], pts = [], from = i ? 0 : m.d; for (let d = from; d < E.len; d += 0.6) { along(E, L.rev ? E.len - d : d, this.movers.p); const [x, z] = this.movers.p; pts.push([x, E.sea ? 0.1 : this.towns.walkY(x, z) + 0.1, z]); } if (pts.length > 1) this.band(pts, E.sea ? 0.2 : 0.14, '#ffd24a', { speed: 0.9, dash: 1.1 }); });
  }
  // Who sends how much of a good to whom. flows is a list of { a, b, q }. The two directions between a pair of towns bow apart.
  showFlows(flows, good) {
    this.clearBands(); const top = Math.max(1, ...flows.map(f => f.q)), slim = this.width < 600 ? 0.75 : 1;
    for (const f of flows.slice().sort((x, y) => x.q - y.q)) {
      const A = this.w.towns[f.a], B = this.w.towns[f.b], L = Math.hypot(B.x - A.x, B.z - A.z), cx = (A.x + B.x) / 2 - ((B.z - A.z) / L) * L * 0.3, cz = (A.z + B.z) / 2 + ((B.x - A.x) / L) * L * 0.3, pts = [];
      for (let i = 0; i <= 60; i++) { const t = i / 60, u = 1 - t, x = u * u * A.x + 2 * u * t * cx + t * t * B.x, z = u * u * A.z + 2 * u * t * cz + t * t * B.z; if (Math.hypot(x - A.x, z - A.z) > 3.4 && Math.hypot(x - B.x, z - B.z) > 4.4) pts.push([x, A.y * u + B.y * t + 0.6, z]); }
      if (pts.length > 3) this.lane(pts, (2.4 + 4.6 * Math.sqrt(f.q / top)) * slim, good >= 0 ? GOOD_COLOR[good] : '#ffd24a');
    }
  }
  // An arrow that keeps its width on the screen however far away the camera is. half is half that width in pixels.
  lane(points, half, color) {
    const pos = [], dir = [], off = [], uv = [], ix = []; let d = 0; const push = (p, dx, dz, along, side, u, v) => { pos.push(...p); dir.push(dx, dz); off.push(along, side); uv.push(u, v); };
    points.forEach((p, i) => { const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, dx = (b[0] - a[0]) / L, dz = (b[2] - a[2]) / L; if (i) d += Math.hypot(p[0] - points[i - 1][0], p[2] - points[i - 1][2]); push(p, dx, dz, 0, 1, 1, d); push(p, dx, dz, 0, -1, -1, d); if (i) { const q = i * 2; ix.push(q - 2, q, q - 1, q - 1, q, q + 1); }
      if (i === points.length - 1) { const q = i * 2 + 2; push(p, dx, dz, 2.6, 0, 0, -1); push(p, dx, dz, -0.4, 2, 0, -1); push(p, dx, dz, -0.4, -2, 0, -1); ix.push(q, q + 1, q + 2); } });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aDir', new T.Float32BufferAttribute(dir, 2)); g.setAttribute('aOff', new T.Float32BufferAttribute(off, 2)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    // Once in white a little larger, then in the colour of the good, with pale chevrons running towards the buyer.
    for (const rim of [1, 0]) {
      const m = new T.Mesh(rim ? g : g.clone(), new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide, uniforms: { uTime: U.uTime, uCol: { value: hex(rim ? '#ffffff' : color) }, uHalf: { value: half }, uPx: { value: 0.1 } },
        vertexShader: `attribute vec2 aDir, aOff; uniform float uHalf, uPx; varying vec2 vUv; varying float vPx; void main(){ vUv = uv; vPx = uv.y / uPx; vec2 o = aOff * uHalf; o += ${rim ? 'uv.y < 0.0 ? (aOff.y == 0.0 ? vec2(3.6, 0.0) : vec2(-1.7, 3.6 * sign(aOff.y))) : vec2(0.0, 1.8 * sign(aOff.y))' : 'vec2(0.0)'}; vec3 p = position; p.xz += (aDir * o.x + vec2(-aDir.y, aDir.x) * o.y) * uPx; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
        fragmentShader: `uniform float uTime, uHalf; uniform vec3 uCol; varying vec2 vUv; varying float vPx; void main(){ vec3 c = uCol; ${rim ? '' : 'if (vUv.y >= 0.0) { float s = fract((vPx + abs(vUv.x) * uHalf) / 26.0 - uTime * 0.9); c = mix(c, vec3(1.0), 0.62 * smoothstep(0.0, 0.06, s) * smoothstep(0.34, 0.28, s)); }'} gl_FragColor = vec4(c, ${rim ? '0.92' : '1.0'});
#include <colorspace_fragment>
}` }));
      m.renderOrder = 3; m.frustumCulled = false; this.scene.add(m); this.ribbons.push(m);
    }
  }

  // --- Every frame ---
  // alpha runs 0..1 from the last simulated day to the next.
  frame(dt, alpha) {
    if (!this.scene) return; const w = this.w, d = w.dirty, st = this.stale; this.size(); this.time += dt; const now = this.time;
    // Redraw what changed, but not more often than anyone could notice.
    const guests = w.events.map(e => e.id + '.' + e.town).join(); if (guests !== this.guests) { this.guests = guests; d.lots = true; }
    if (w.gov.project !== this.site) { this.site = w.gov.project; if (w.gov.project?.kind === 'town') d.lots = true; }
    if (d.lots && now - st.lots > 0.45) { d.lots = false; st.lots = now; this.towns.sync(w); this.repaint = true; } if (d.roads) { d.roads = false; this.repaint = true; }
    if (this.repaint && now - st.paint > 3.5) { this.repaint = false; st.paint = now; this.ground.paint(w, this.paths); }
    if (d.trees && now - st.trees > 1.3) { d.trees = false; st.trees = now; this.forest.sync(w); } if (now - st.market > 1) { st.market = now; this.towns.market(w); }
    for (const f of w.fx.splice(0)) if (f.t === 'fire' && f.at) this.movers.burn(f.at, now);

    this.rig.frame(dt); this.sky.frame(dt, w, alpha, this.rig); this.towns.frame(dt, now, this.sky.wx.storm); this.movers.frame(dt, alpha, now, this.sky, this.rig.dist);
    const p = this.sel && this.find(this.sel), m = this.ring, a = this.arrow; m.visible = a.visible = !!p; if (p) { const s = p[3] * (1 + Math.sin(now * 4) * 0.05); m.position.set(p[0], Math.max(0.04, p[1]) + 0.07, p[2]); m.scale.set(s, 1, s); const k = clamp(this.rig.dist / 40, 0.35, 3.4), lift = this.sel.type === 'town' ? 3.6 : this.sel.type === 'person' ? 0.5 : this.sel.type === 'merchant' && this.movers.trade.get(this.sel.id)?.atSea ? 2.3 : 1.5; a.position.set(p[0], p[1] + lift + k * 0.35 + Math.sin(now * 3) * 0.1 * k, p[2]); a.scale.setScalar(k * 0.75); a.rotation.y = now; }
    const px = (2 * Math.tan((13 * Math.PI) / 180) * this.rig.dist) / this.height; for (const r of this.ribbons) if (r.material.uniforms.uPx) r.material.uniforms.uPx.value = px;
    this.gl.render(this.scene, this.rig.cam); this.pace(dt);
  }
  // If a machine cannot keep up, trade sharpness for smoothness.
  pace(dt) { if (this.fixed || dt > 0.4) return; this.slow += ((dt > 0.034 ? 1 : 0) - this.slow) * 0.03; if (this.slow > 0.7 && this.ratio > 0.8) { this.ratio = Math.max(0.8, this.ratio * 0.8); this.gl.setPixelRatio(this.ratio); this.width = 0; this.slow = 0; } }
  dispose() { this.unload(); this.rig.dispose(); this.gl.dispose(); }
}
