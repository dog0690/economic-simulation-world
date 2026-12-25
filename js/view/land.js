// The island itself: ground, painted roads and yards, sea, rivers and forest.

import { V, N, heightAt } from '../sim/worldgen.js';
import { SECTORS } from '../sim/data.js';
import { clamp, lerp, smooth } from '../sim/util.js';
import { dress, hex, NOISE, U, Pool, place } from './kit.js';
import { model } from './models.js';

const T = globalThis.THREE;
export const hash = (a, b = 0, c = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647 / 3); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// --- Ground ---
export class Ground {
  constructor(scene, land, { paint = 2048 } = {}) {
    this.land = land; this.h = land.h; this.size = paint;
    this.canvas = document.createElement('canvas'); this.canvas.width = this.canvas.height = paint;
    this.ctx = this.canvas.getContext('2d');
    const tex = (this.tex = new T.CanvasTexture(this.canvas)); tex.flipY = false; tex.premultiplyAlpha = true; tex.colorSpace = T.NoColorSpace; tex.anisotropy = 4; tex.minFilter = T.LinearMipmapLinearFilter;
    this.uniforms = { uPaint: { value: tex }, uGrassA: { value: hex('#7fa64a') }, uGrassB: { value: hex('#9cb657') }, uFloor: { value: hex('#5f7a3c') }, uFlowers: { value: 0 } };
    const mat = dress(new T.MeshLambertMaterial({ vertexColors: true }), {
      key: 'ground', uniforms: this.uniforms,
      head: 'uniform sampler2D uPaint; uniform vec3 uGrassA, uGrassB, uFloor; uniform float uFlowers;',
      color: /* glsl */`
        float big = vnoise(vW.xz * 0.07), fine = vnoise(vW.xz * 1.9);
        vec3 grass = mix(uGrassA, uGrassB, clamp(vX.w * 0.6 + big * 0.55 + (fine - 0.5) * 0.25, 0.0, 1.0));
        vec3 ground = mix(vColor, grass, vX.x);
        vec2 fp = vW.xz * 5.0, fc = floor(fp); float fr = hash2(fc);
        if (fr > 0.93 && length(fract(fp) - 0.5 - (vec2(hash2(fc + 3.1), hash2(fc + 9.7)) - 0.5) * 0.5) < 0.17) { float k = hash2(fc + 1.7); vec3 petal = k < 0.4 ? vec3(0.95, 0.75, 0.16) : k < 0.75 ? vec3(0.93, 0.9, 0.84) : vec3(0.78, 0.25, 0.4); ground = mix(ground, petal, uFlowers * vX.x * smoothstep(0.42, 0.62, big)); }
        vec4 p = texture2D(uPaint, vW.xz / ${N.toFixed(1)}); vec3 pc = pow(p.rgb / max(p.a, 0.004), vec3(2.2)); ground = mix(ground, pc, p.a);
        diffuseColor.rgb = ground;
        float n = vnoise(vW.xz * 0.9) * 0.6 + vnoise(vW.xz * 3.1) * 0.4;
        snowAmt = clamp(smoothstep(0.05, 0.4, uSnow * 1.35 - n * 0.42 + (vW.y - 2.0) * 0.045 * uSnow) * (1.0 - p.a * 0.5) + smoothstep(8.2, 10.4, vW.y + n * 1.6), 0.0, 1.0) * smoothstep(0.42, 0.72, vUp) * smoothstep(0.02, 0.3, vW.y);`,
    });
    this.lamps = document.createElement('canvas'); this.lamps.width = this.lamps.height = 1024; this.glow = new T.CanvasTexture(this.lamps); this.glow.flipY = false; this.glow.colorSpace = T.NoColorSpace; U.uGlowMap.value = this.glow;
    this.mesh = new T.Mesh(this.build(), mat); this.mesh.receiveShadow = true; this.mesh.castShadow = true; scene.add(this.mesh);
  }

  y(x, z) { return heightAt(this.h, x, z); }

  build() {
    const { h, forest, rock, wet, coast } = this.land, pos = [], col = [], ex = [], c = new T.Color(), k = { sand: hex('#e6d2a0'), wetsand: hex('#c9b07a'), rock: hex('#9a9186'), rock2: hex('#7f776d'), mud: hex('#8a7a55'), floor: hex('#5d7040') };
    const face = (a, b, d) => {
      const P = [a, b, d].map(n => [n % V, h[n], (n / V) | 0]), y = (h[a] + h[b] + h[d]) / 3;
      const ux = P[1][0] - P[0][0], uy = P[1][1] - P[0][1], uz = P[1][2] - P[0][2], vx = P[2][0] - P[0][0], vy = P[2][1] - P[0][1], vz = P[2][2] - P[0][2];
      const ny = uz * vx - ux * vz, up = ny / Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx), r = hash(a, b, d), near = Math.min(coast[a] < 0 ? 0 : coast[a], coast[b] < 0 ? 0 : coast[b], coast[d] < 0 ? 0 : coast[d]);
      const steep = 1 - smooth(0.62, 0.86, up), ro = clamp(Math.max((rock[a] + rock[b] + rock[d]) / 3, steep * smooth(0.8, 2.5, y)), 0, 1), fo = (forest[a] + forest[b] + forest[d]) / 3, w = Math.max(wet[a], wet[b], wet[d]);
      const beach = (1 - smooth(0.24, 0.62, y)) * (near < 3 ? 1 : 0);
      c.copy(k.floor); if (w === 2) c.lerp(k.mud, 0.7); c.lerp(r < 0.5 ? k.rock : k.rock2, ro); c.lerp(y < 0.12 ? k.wetsand : k.sand, beach); c.multiplyScalar(0.92 + r * 0.16);
      const g = clamp((1 - ro) * (1 - beach) * (1 - fo * 0.55) * (w === 2 ? 0.45 : 1), 0, 1);
      for (const p of P) { pos.push(p[0], p[1], p[2]); col.push(c.r, c.g, c.b); ex.push(g, 0, 0, r); }
    };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = j * V + i, b = a + 1, d = a + V, e = d + 1;
      if (Math.max(h[a], h[b], h[d], h[e]) < -0.3) continue;
      face(a, d, b); face(b, d, e);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setAttribute('aX', new T.Float32BufferAttribute(ex, 4)); g.computeVertexNormals();
    return g;
  }

  // Roads, squares, yards and fields are painted on one big picture laid over the ground.
  paint(w, paths) {
    const x = this.ctx, k = this.size / N, line = (pts, width, style, dash = []) => { x.strokeStyle = style; x.lineWidth = width; x.setLineDash(dash); x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.stroke(); }, blob = (cx, cz, r, style, seed, rough = 0.22) => { x.fillStyle = style; x.beginPath(); for (let i = 0; i <= 16; i++) { const a = (i / 16) * 6.2832, q = r * (1 + (hash(seed, i % 16) - 0.5) * rough); x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * q, cz + Math.sin(a) * q); } x.fill(); };
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, this.size, this.size); x.setTransform(k, 0, 0, k, 0, 0); x.lineCap = 'round'; x.lineJoin = 'round';
    // Work sites
    for (const f of w.F.values()) {
      if (SECTORS[f.sec].site === 'town') continue;
      const q = w.towns[f.town].sites[f.sec][f.site], id = SECTORS[f.sec].id;
      if (id === 'farm') {
        x.save(); x.translate(q.x, q.z); x.rotate(q.a - Math.PI / 2); // the model faces +z, which is q.a on the map
        x.fillStyle = 'rgba(126,92,60,.96)'; x.beginPath(); x.roundRect(-2.3, -2.2, 4.6, 3.95, 0.25); x.fill();
        for (let i = 0; i < 11; i++) line([[-2 + i * 0.4 + 0.2, -2.05], [-2 + i * 0.4 + 0.2, 1.6]], 0.07, 'rgba(92,64,42,.8)');
        blob(0, 2.5, 1.15, 'rgba(163,128,86,.8)', f.id); x.restore();
      } else if (id === 'pasture') blob(q.x, q.z, 2.45, 'rgba(176,190,104,.42)', f.id, 0.1);
      else if (id === 'mine' || id === 'quarry') { blob(q.x, q.z, 2.2, 'rgba(146,138,126,.75)', f.id, 0.4); blob(q.x, q.z, 1.5, 'rgba(120,112,102,.7)', f.id + 9, 0.5); } else if (id === 'lumber') { blob(q.x, q.z, 2.0, 'rgba(158,122,78,.7)', f.id, 0.4); blob(q.x + 0.4, q.z, 1.0, 'rgba(206,170,116,.7)', f.id + 5, 0.5); } else blob(q.x, q.z, 1.7, 'rgba(214,196,150,.75)', f.id, 0.3);
    }
    // Footpaths, darker where more people walk
    x.globalAlpha = 1;
    const track = (p, a) => { const pts = []; for (let i = 0; i < p.n; i++) pts.push([p.xz[i * 2], p.xz[i * 2 + 1]]); line(pts, 0.3, `rgba(150,116,76,${a})`); };
    for (const f of w.F.values()) if (SECTORS[f.sec].site !== 'town') { const q = w.towns[f.town].sites[f.sec][f.site]; track(paths.toSquare(f.town, ...gate(q, f.sec), `S${f.sec}.${f.site}`), 0.5); }
    for (const t of w.towns) t.lotUse.forEach((u, i) => { if (u) { const l = t.lots[i]; track(paths.toSquare(t.id, ...doorOf(l), 'L' + i), 0.13); } });
    // Yards
    for (const t of w.towns) t.lotUse.forEach((u, i) => {
      if (!u) return; const l = t.lots[i], r = hash(t.id, i), c = Math.cos(l.a), s = Math.sin(l.a);
      blob(l.x + c * 0.5, l.z + s * 0.5, 0.5, 'rgba(172,140,96,.55)', i); blob(l.x, l.z, 0.74, 'rgba(140,112,74,.4)', i + 50, 0.1);
      if (u > 0 && r > 0.45) for (let q = -1; q <= 1; q++) line([[l.x - c * 0.72 - s * 0.42 - c * q * 0.12, l.z - s * 0.72 + c * 0.42 - s * q * 0.12], [l.x - c * 0.72 + s * 0.42 - c * q * 0.12, l.z - s * 0.72 - c * 0.42 - s * q * 0.12]], 0.07, r > 0.72 ? 'rgba(88,118,52,.85)' : 'rgba(104,76,48,.8)');
    });
    // Roads
    for (const e of w.edges) if (e.kind === 'road') {
      if (e.level === 0) { line(e.path, 0.62, 'rgba(160,126,84,.78)'); const L = off(e.path, 0.14), R = off(e.path, -0.14); line(L, 0.085, 'rgba(112,82,52,.6)', [1.6, 0.22]); line(R, 0.085, 'rgba(112,82,52,.6)', [1.4, 0.3]); } else if (e.level === 1) { line(e.path, 0.84, 'rgba(140,116,82,.9)'); line(e.path, 0.68, 'rgba(198,172,128,.97)'); line(off(e.path, 0.15), 0.07, 'rgba(160,132,94,.6)', [0.9, 0.3]); line(off(e.path, -0.15), 0.07, 'rgba(160,132,94,.6)', [0.7, 0.3]); } else { line(e.path, 0.94, 'rgba(120,112,100,1)'); line(e.path, 0.8, 'rgba(204,196,180,1)'); x.lineCap = 'butt'; line(e.path, 0.8, 'rgba(150,142,128,.7)', [0.035, 0.2]); line(e.path, 0.03, 'rgba(150,142,128,.75)'); line(off(e.path, 0.24), 0.03, 'rgba(150,142,128,.6)'); line(off(e.path, -0.24), 0.03, 'rgba(150,142,128,.6)'); x.lineCap = 'round'; }
    }
    // Squares
    for (const t of w.towns) {
      blob(t.x, t.z, 3.05, 'rgba(150,132,104,.9)', t.id + 77, 0.06); x.setLineDash([]); x.fillStyle = 'rgba(206,190,160,1)'; x.beginPath(); x.arc(t.x, t.z, 2.85, 0, 7); x.fill(); x.lineCap = 'butt';
      for (let r = 0.3; r < 2.85; r += 0.2) { x.strokeStyle = `rgba(150,132,104,${0.5 + 0.2 * hash(r * 100)})`; x.lineWidth = 0.028; x.setLineDash([]); x.beginPath(); x.arc(t.x, t.z, r, 0, 7); x.stroke(); x.lineWidth = 0.19; x.setLineDash([0.026, 0.2]); x.strokeStyle = 'rgba(150,132,104,.55)'; x.beginPath(); x.arc(t.x, t.z, r + 0.1, r * 3, r * 3 + 6.28); x.stroke(); }
      x.lineCap = 'round'; x.setLineDash([]);
      if (t.dock) blob(t.dock.sx, t.dock.sz, 1.6, 'rgba(196,176,136,.85)', t.id + 31, 0.25);
    }
    this.tex.needsUpdate = true;
  }

  // Pools of light on the ground at night. spots is a list of [x, z, radius, strength].
  light(spots) {
    const x = this.lamps.getContext('2d'), k = this.lamps.width / N; x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.fillStyle = '#000'; x.fillRect(0, 0, this.lamps.width, this.lamps.width); x.setTransform(k, 0, 0, k, 0, 0); x.globalCompositeOperation = 'lighter';
    for (const [a, b, r, s] of spots) { const g = x.createRadialGradient(a, b, 0, a, b, r); g.addColorStop(0, `rgba(255,255,255,${s})`); g.addColorStop(0.35, `rgba(255,255,255,${s * 0.42})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(a - r, b - r, r * 2, r * 2); }
    this.glow.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.tex.dispose(); this.glow.dispose(); }
}

const off = (path, d) => path.map((p, i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - ((b[1] - a[1]) / L) * d, p[1] + ((b[0] - a[0]) / L) * d]; });
export const doorOf = l => [l.x + Math.cos(l.a) * 0.78, l.z + Math.sin(l.a) * 0.78];
const REACH = SECTORS.map(s => ({ field: 3.1, hill: 2.7, rock: 1.8, forest: 1.5, shore: -1.5 }[s.site] || 0));
// The side of a work site where people come and go. A fishery faces the water, so its door is at the back.
export const gate = (q, sec) => [q.x + Math.cos(q.a) * REACH[sec], q.z + Math.sin(q.a) * REACH[sec]];

// --- Sea ---
const WATER = /* glsl */`
uniform float uTime, uNight, uStorm, uClouds, uSnow, uSunUp; uniform vec2 uWind; uniform vec3 uLight, uHaze, uSunDir, uSkyCol; uniform float uFar;
varying vec3 vW; ${NOISE}
vec3 finish(vec3 c, float glint, float foam) {
  c *= uLight; c *= 1.0 - 0.22 * cloudShade(vW.xz, uWind, uClouds) * (1.0 - uNight);
  vec3 v = normalize(cameraPosition - vW); float w1 = vnoise(vW.xz * 1.7 + uTime * vec2(0.5, 0.3)) - 0.5, w2 = vnoise(vW.xz * 2.3 - uTime * vec2(0.3, 0.45)) - 0.5;
  vec3 n = normalize(vec3(w1 * 0.55, 1.0, w2 * 0.55)), hv = normalize(v + uSunDir); float spec = pow(max(dot(n, hv), 0.0), 90.0);
  c += uSkyCol * pow(1.0 - max(v.y, 0.0), 3.0) * 0.45; c += vec3(1.0, 0.93, 0.78) * smoothstep(0.35, 0.8, spec) * uSunUp * glint; c = mix(c, vec3(0.93, 0.98, 0.97) * mix(uLight, vec3(1.0), 0.25), foam);
  return mix(c, uHaze, smoothstep(uFar * 0.55, uFar * 1.7, distance(cameraPosition, vW)));
}`;

export class Sea {
  constructor(scene, land) {
    const half = new Uint16Array(V * V); for (let i = 0; i < V * V; i++) half[i] = T.DataUtils.toHalfFloat(land.h[i]);
    const tex = (this.tex = new T.DataTexture(half, V, V, T.RedFormat, T.HalfFloatType)); tex.minFilter = tex.magFilter = T.LinearFilter; tex.needsUpdate = true;
    this.u = { uTime: U.uTime, uNight: U.uNight, uWind: U.uWind, uClouds: U.uClouds, uSnow: U.uSnow, uStorm: { value: 0 }, uLight: { value: new T.Color(1, 1, 1) }, uHaze: { value: hex('#a8d5cf') }, uSkyCol: { value: hex('#bfe3e0') }, uSunDir: { value: new T.Vector3(0, 1, 0) }, uSunUp: { value: 1 }, uFar: { value: 200 }, uH: { value: tex }, uPorts: { value: land.towns.map(t => (t.dock ? new T.Vector3(t.dock.x, 0, t.dock.z) : new T.Vector3(-999, 0, -999))) } };
    const vs = 'varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vec4 q = modelMatrix * vec4(position, 1.0); vW = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }';
    this.mat = new T.ShaderMaterial({
      uniforms: this.u, vertexShader: vs,
      fragmentShader: `uniform sampler2D uH; uniform vec3 uPorts[6]; varying vec2 vUv; ${WATER}
float dash(vec2 p, float k, float n, float t){ p *= k; return smoothstep(0.80, 0.86, vnoise(vec2(p.x * 0.55 + p.y * 0.2 + n * 1.2, p.y * 2.6 - p.x * 0.5) + t * vec2(0.05, 0.32) * sqrt(k))); }
float crest(vec2 p, float k, float n, float t){ p *= k; return smoothstep(0.74, 0.84, vnoise(vec2(p.x * 0.34 + p.y * 0.12, p.y * 1.7 - p.x * 0.3) + t * vec2(0.25, 0.7) * sqrt(k)) * 0.8 + n * 0.25 - 0.02); }
void main(){
  float s = -texture2D(uH, (vW.xz + 0.5) / ${V.toFixed(1)}).r; vec2 p = vW.xz; float t = uTime;
  float n1 = vnoise(p * 0.32 + t * vec2(0.10, 0.07)), n2 = vnoise(p * 1.25 - t * vec2(0.22, 0.15)), n3 = vnoise(p * 0.05 + t * 0.012);
  float d = clamp(s / 5.5, 0.0, 1.0) + (n1 - 0.5) * 0.05 + (n3 - 0.5) * 0.16;
  vec3 c = mix(vec3(0.27, 0.72, 0.64), vec3(0.06, 0.46, 0.49), smoothstep(0.02, 0.24, d)); c = mix(c, vec3(0.022, 0.27, 0.34), smoothstep(0.2, 0.62, d)); c = mix(c, vec3(0.013, 0.185, 0.255), smoothstep(0.6, 1.02, d));
  c *= 0.94 + 0.12 * n2; c = mix(c, vec3(0.62, 0.8, 0.84), uSnow * smoothstep(0.9, 0.1, s + n2 * 0.6) * 0.5);
  // Little strokes of light on the swell, finer as you come closer
  float near = smoothstep(330.0, 70.0, uFar), stroke = mix(dash(p, 1.0, n1, t), dash(p, 3.4, n1, t) * 0.8, near) * smoothstep(0.42, 0.7, vnoise(p * 0.11 + 3.0)); c += vec3(0.10, 0.17, 0.16) * stroke;
  float lap = smoothstep(0.17, 0.05, s + (n2 - 0.5) * 0.16), ring = fract(s * 0.95 + t * 0.085 + n1 * 0.45), wave = smoothstep(0.0, 0.035, ring) * smoothstep(0.13, 0.05, ring) * smoothstep(1.5, 0.25, s) * smoothstep(0.3, 0.55, n2 + 0.12);
  // White water runs in gusts, not everywhere at once
  float gust = smoothstep(0.36, 0.74, vnoise(p * 0.045 + t * vec2(0.03, 0.09))), cap = uStorm * gust * mix(crest(p, 1.0, n1, t) * 0.7, crest(p, 2.7, n1, t), near);
  float foam = clamp(lap * 0.9 + wave * 0.62 + cap * 0.55, 0.0, 0.95);
  vec3 o = finish(c, 0.55, foam); float glow = 0.0; for (int i = 0; i < 6; i++) { float r = distance(p, uPorts[i].xz); glow += exp(-r * 0.32); }
  o += vec3(1.0, 0.55, 0.2) * glow * uNight * (0.1 + 0.4 * smoothstep(0.5, 0.75, n2));
  gl_FragColor = vec4(o, 1.0);
  #include <colorspace_fragment>
}`,
    });
    const g = new T.PlaneGeometry(1600, 1600); g.rotateX(-Math.PI / 2); g.translate(N / 2, 0, N / 2);
    this.mesh = new T.Mesh(g, this.mat); scene.add(this.mesh);
    this.riverMat = new T.ShaderMaterial({
      uniforms: this.u, vertexShader: vs, polygonOffset: true, polygonOffsetFactor: -1,
      fragmentShader: `varying vec2 vUv; ${WATER}
void main(){ float n = vnoise(vec2(vUv.x * 5.0, vUv.y * 1.6 - uTime * 0.9)), m = vnoise(vec2(vUv.x * 9.0 + 4.0, vUv.y * 3.4 - uTime * 1.5)); vec3 c = mix(vec3(0.05, 0.40, 0.45), vec3(0.20, 0.64, 0.62), n * 0.7 + 0.15); c = mix(c, vec3(0.72, 0.85, 0.88), uSnow * 0.55);
  gl_FragColor = vec4(finish(c, 0.3, smoothstep(0.72, 0.84, m) * 0.5), 1.0);
  #include <colorspace_fragment>
}`,
    });
    for (const r of land.rivers) scene.add(this.river(r));
  }
  river(pts) {
    const pos = [], uv = [], ix = []; let d = 0;
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L, w = 0.5 + p.w * 0.44;
      if (i) d += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
      pos.push(p.x + nx * w, p.y, p.z + nz * w, p.x - nx * w, p.y, p.z - nz * w); uv.push(0, d, 1, d); if (i) { const q = i * 2; ix.push(q - 2, q, q - 1, q - 1, q, q + 1); }
    });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    const m = new T.Mesh(g, this.riverMat); this.riverMat.side = T.DoubleSide; return m;
  }
}

// --- Forest ---
export class Forest {
  constructor(scene, w, { dense = 2 } = {}) {
    const { h, forest, wet } = w.land, C = 26, chunks = new Map(), used = new Uint8Array(V * V), mark = (x, z, r) => { for (let b = -Math.ceil(r); b <= r; b++) for (let a = -Math.ceil(r); a <= r; a++) if (a * a + b * b <= r * r) used[(Math.round(z) + b) * V + Math.round(x) + a] = 1; };
    for (const t of w.towns) { mark(t.x, t.z, 4); t.lots.forEach(l => mark(l.x, l.z, 1)); t.sites.forEach((q, s) => q.forEach(p => mark(p.x, p.z, SECTORS[s].site === 'field' || SECTORS[s].site === 'hill' ? 3.4 : 2.2))); if (t.dock) mark(t.dock.sx, t.dock.sz, 3); }
    for (const e of w.edges) if (e.kind === 'road') for (const p of e.path) mark(p[0], p[1], 1);
    this.cells = []; this.chunks = chunks; this.count = 0; this.deco = {};
    const add = (kind, x, z, s, k, i, n, r, g, b) => { const key = kind + ':' + ((x / C) | 0) + ':' + ((z / C) | 0); let c = chunks.get(key); if (!c) chunks.set(key, (c = { kind, list: [] })); c.list.push({ x, z, y: heightAt(h, x, z) - 0.03, s, k, i, n, r, g, b, ry: hash(k, i, 5) * 6.28, v: -1 }); this.count++; };
    for (let j = 2; j < V - 2; j++) for (let i = 2; i < V - 2; i++) {
      const k = j * V + i, d = w.trees0[k], a = hash(i, j), b = hash(i, j, 9);
      if (d > 0) {
        const n = d > 0.45 ? dense : 1;
        for (let q = 0; q < n; q++) { const x = i + (hash(i, j, 11 + q) - 0.5) * 0.95, z = j + (hash(i, j, 21 + q) - 0.5) * 0.95, pine = h[k] > 3.4 + (a - 0.5) * 3 || hash((i / 9) | 0, (j / 9) | 0, 3) + (b - 0.5) * 0.5 > 0.62; add(pine ? 'pine' : 'oak', x, z, (pine ? 0.95 : 0.88) + hash(i, j, 31 + q) * 0.55, k, q, n, hash(i, j, 41 + q), hash(i, j, 51 + q), hash(i, j, 61 + q)); }
      } else if (h[k] > 0.7 && !used[k] && !wet[k]) {
        if (h[k] < 7 && a < 0.022) add('oak', i, j, 0.8 + b * 0.5, k, 0, 0, b, hash(i, j, 4), hash(i, j, 6)); else if (h[k] < 6 && a > 0.955) add('bush', i + b - 0.5, j, 0.8 + b, k, 0, 0, b, a, 0); else if (a > 0.93 && (w.land.rock[k] > 0.3 || b > 0.9)) add('rock', i, j, 0.6 + b * 0.9, k, 0, 0, 1, 1, 1);
      }
    }
    
    for (const c of chunks.values()) { c.pool = new Pool(scene, model(c.kind), { cap: c.list.length }); const m = c.pool.mesh; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y1 = 0; for (const t of c.list) { x0 = Math.min(x0, t.x); x1 = Math.max(x1, t.x); z0 = Math.min(z0, t.z); z1 = Math.max(z1, t.z); y1 = Math.max(y1, t.y); } m.boundingSphere = new T.Sphere(new T.Vector3((x0 + x1) / 2, y1 / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, z1 - z0, y1) / 2 + 2); m.frustumCulled = true; }
    this.sync(w);
  }
  // A cell that has been logged loses its trees one by one. They come back small.
  sync(w) {
    for (const c of this.chunks.values()) {
      let hit = false; const p = c.pool;
      c.list.forEach((t, i) => {
        let v = 1; if (t.n) { const f = w.trees0[t.k] ? w.trees[t.k] / w.trees0[t.k] : 0; v = Math.round(clamp(f * 1.12 * t.n - t.i, 0, 1) * 12) / 12; }
        if (v === t.v) return; t.v = v; hit = true; const s = v < 0.08 ? 0.0001 : t.s * lerp(0.3, 1, v);
        place(t.x, t.y, t.z, t.ry, s).toArray(p.mesh.instanceMatrix.array, i * 16); const a = p.mesh.instanceColor.array; a[i * 3] = t.r; a[i * 3 + 1] = t.g; a[i * 3 + 2] = t.b;
      });
      if (hit) { p.mesh.count = c.list.length; p.mesh.instanceMatrix.needsUpdate = true; p.mesh.instanceColor.needsUpdate = true; }
    }
  }
}
