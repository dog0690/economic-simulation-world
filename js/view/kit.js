// The modelling kit. Every model in the game is a list of coloured triangles written in code; there are no image files.
// Units: one map cell is 1. A cottage is about 1 wide, a person about 0.27 tall. Models stand on y = 0 and face +z.

const T = globalThis.THREE;

export const hex = h => new T.Color(h);
const cache = new Map();
const lin = c => { if (typeof c !== 'string') return c; let v = cache.get(c); if (!v) { const k = new T.Color(c); v = [k.r, k.g, k.b]; cache.set(c, v); } return v; };

// Shared clock and weather for every material. View updates these once a frame.
const dark = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); dark.needsUpdate = true;
export const U = {
  uGlowMap: { value: dark }, // where lamps and windows light the ground at night
  uTime: { value: 0 }, uNight: { value: 0 }, uSnow: { value: 0 }, uWet: { value: 0 }, uWind: { value: new T.Vector2() }, uClouds: { value: 0.5 },
  uLeafA: { value: hex('#6f9b3c') }, uLeafB: { value: hex('#8fb04a') }, uBloom: { value: 0 }, uLeafSize: { value: 1 },
  uCropA: { value: hex('#7fa53b') }, uCropB: { value: hex('#e3b23c') }, uCropH: { value: 0.5 },
};

// aX packs four per-vertex switches: tint (takes the instance colour), glow (lit at night, or always when above 1),
// leaf (1 broadleaf, 2 crop) and sway (moves in the wind).
export class Model {
  constructor() { this.p = []; this.c = []; this.x = []; this.m = new T.Matrix4(); this.stack = []; }

  push(x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) {
    this.stack.push(this.m.clone());
    this.m.multiply(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')), new T.Vector3(s, s, s)));
    return this;
  }
  pop() { this.m = this.stack.pop(); return this; }
  at(x, y, z, ry, fn, s = 1) { this.push(x, y, z, ry, s); fn(this); return this.pop(); }

  tri(a, b, c, col, o = {}) {
    const k = lin(col), v = Model.v, e = this.m.elements;
    for (const q of [a, b, c]) {
      const [x, y, z] = q;
      v.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      this.c.push(k[0], k[1], k[2]); this.x.push(o.tint || 0, o.glow || 0, o.leaf || 0, o.sway ? (typeof o.sway === 'function' ? o.sway(q) : o.sway) : 0);
    }
    this.p.push(...v); v.length = 0;
    return this;
  }
  quad(a, b, c, d, col, o) { return this.tri(a, b, c, col, o).tri(a, c, d, col, o); }

  // A box standing on y, centred on x and z. taper shrinks the top. skip leaves faces out: any of 'b' (bottom) 't' (top).
  box(w, h, d, col, o = {}) {
    const { x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, taper = 1, top } = o;
    this.push(x, y, z, ry, 1, rx, rz);
    const a = w / 2, b = d / 2, A = a * taper, B = b * taper;
    this.quad([-a, 0, b], [a, 0, b], [A, h, B], [-A, h, B], col, o);
    this.quad([a, 0, -b], [-a, 0, -b], [-A, h, -B], [A, h, -B], col, o);
    this.quad([a, 0, b], [a, 0, -b], [A, h, -B], [A, h, B], col, o);
    this.quad([-a, 0, -b], [-a, 0, b], [-A, h, B], [-A, h, -B], col, o);
    if (!o.lid) this.quad([-A, h, B], [A, h, B], [A, h, -B], [-A, h, -B], top || col, o);
    if (o.under) this.quad([-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b], col, o);
    return this.pop();
  }

  // A pitched roof with its ridge along x. eave is the thickness you see at the edge.
  gable(w, h, d, col, o = {}) {
    const { x = 0, y = 0, z = 0, ry = 0, end = col, eave = 0.05, hip = 0 } = o;
    this.push(x, y, z, ry);
    const a = w / 2, b = d / 2, r = a - hip;
    this.quad([-a, eave, b], [a, eave, b], [r, h + eave, 0], [-r, h + eave, 0], col, o);
    this.quad([a, eave, -b], [-a, eave, -b], [-r, h + eave, 0], [r, h + eave, 0], col, o);
    const E = hip ? { ...o } : { ...o, tint: o.endTint || 0 };
    this.tri([a, eave, b], [a, eave, -b], [r, h + eave, 0], hip ? col : end, E);
    this.tri([-a, eave, -b], [-a, eave, b], [-r, h + eave, 0], hip ? col : end, E);
    if (eave) {
      const k = lin(col).map(v => v * 0.72);
      this.quad([-a, 0, b], [a, 0, b], [a, eave, b], [-a, eave, b], k, o); this.quad([a, 0, -b], [-a, 0, -b], [-a, eave, -b], [a, eave, -b], k, o);
      this.quad([a, 0, b], [a, 0, -b], [a, eave, -b], [a, eave, b], k, o); this.quad([-a, 0, -b], [-a, 0, b], [-a, eave, b], [-a, eave, -b], k, o);
      this.quad([-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b], k, o);
    }
    return this.pop();
  }

  // A roof with one slope, high at the back (-z).
  lean(w, h, d, col, o = {}) {
    const { x = 0, y = 0, z = 0, ry = 0 } = o, a = w / 2, b = d / 2, t = 0.04;
    this.push(x, y, z, ry);
    this.quad([-a, t, b], [a, t, b], [a, h + t, -b], [-a, h + t, -b], col, o);
    const k = lin(col).map(v => v * 0.72);
    this.quad([-a, 0, b], [a, 0, b], [a, t, b], [-a, t, b], k, o);
    this.quad([a, 0, b], [a, h, -b], [a, h + t, -b], [a, t, b], k, o); this.quad([-a, h, -b], [-a, 0, b], [-a, t, b], [-a, h + t, -b], k, o);
    this.quad([a, h, -b], [-a, h, -b], [-a, h + t, -b], [a, h + t, -b], k, o); this.quad([-a, h, -b], [a, h, -b], [a, 0, b], [-a, 0, b], k, o);
    return this.pop();
  }

  // A cone, cylinder or anything in between. Sides are flat.
  cyl(r0, r1, h, n, col, o = {}) {
    const { x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, top } = o;
    this.push(x, y, z, ry, 1, rx, rz);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const A = [ca * r0, 0, sa * r0], B = [cb * r0, 0, sb * r0], C = [cb * r1, h, sb * r1], D = [ca * r1, h, sa * r1];
      if (r1 > 1e-4) this.quad(B, A, D, C, col, o); else this.tri(B, A, D, col, o);
      if (r1 > 1e-4 && !o.lid) this.tri(C, D, [0, h, 0], top || col, o);
      if (o.under) this.tri(A, B, [0, 0, 0], col, o);
    }
    return this.pop();
  }

  // A lumpy ball: an icosahedron, squashed and nudged.
  ball(r, col, o = {}) {
    const { x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, lump = 0, seed = 1, cut } = o, f = (1 + Math.sqrt(5)) / 2, L = Math.hypot(1, f);
    const V = [[-1, f, 0], [1, f, 0], [-1, -f, 0], [1, -f, 0], [0, -1, f], [0, 1, f], [0, -1, -f], [0, 1, -f], [f, 0, -1], [f, 0, 1], [-f, 0, -1], [-f, 0, 1]].map((v, i) => {
      const k = (r / L) * (1 + lump * (((Math.sin(i * 91.7 + seed * 37.1) * 4371.3) % 1) - 0.5));
      return [v[0] * k * sx, cut === undefined ? v[1] * k * sy : Math.max(cut, v[1] * k * sy), v[2] * k * sz];
    });
    this.push(x, y, z, o.ry || 0);
    for (const [a, b, c] of Model.ico) this.tri(V[a], V[b], V[c], col, o);
    return this.pop();
  }

  // A window or door laid flat against a wall that faces +z. Glass is dark by day and lit at night.
  pane(w, h, o = {}) {
    const { x = 0, y = 0, z = 0, ry = 0, col = '#2f4650', glow = 1, frame = '#6b4a32' } = o;
    this.push(x, y, z, ry);
    const a = w / 2, f = 0.022;
    if (frame) this.quad([-a - f, -f, 0], [a + f, -f, 0], [a + f, h + f, 0], [-a - f, h + f, 0], frame, {});
    this.quad([-a, 0, 0.006], [a, 0, 0.006], [a, h, 0.006], [-a, h, 0.006], col, { glow });
    return this.pop();
  }

  build() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aX', new T.Float32BufferAttribute(this.x, 4));
    g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
}
Model.v = [];
Model.ico = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];

// Noise used on the GPU for cloud shadows, snow edges and water.
export const NOISE = /* glsl */`
float hash2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash2(i), hash2(i+vec2(1,0)), f.x), mix(hash2(i+vec2(0,1)), hash2(i+vec2(1,1)), f.x), f.y); }
float cloudShade(vec2 p, vec2 wind, float amount){ vec2 q = p*0.028 + wind; float n = vnoise(q)*0.62 + vnoise(q*2.3+7.7)*0.28 + vnoise(q*5.1+3.1)*0.1; return smoothstep(0.62 - amount*0.2, 0.78 - amount*0.12, n); }
`;

// Adds season, weather and night light to a standard material.
export function dress(mat, { head = '', color = '', vert = '', vhead = '', key = 'solid', uniforms = {} } = {}) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aX; varying vec4 vX; varying vec3 vW; varying float vUp; varying float vSeed;
uniform float uTime, uBloom, uLeafSize, uCropH; uniform vec3 uLeafA, uLeafB, uCropA, uCropB; ${vhead}`)
      .replace('#include <color_vertex>', `vX = aX; vColor = color; vSeed = 0.0;
#ifdef USE_INSTANCING
  vSeed = fract(instanceMatrix[3].x * 7.31 + instanceMatrix[3].z * 3.17);
#endif
#ifdef USE_INSTANCING_COLOR
  if (aX.z > 0.5 && aX.z < 1.5) { vec3 leaf = mix(uLeafA, uLeafB, instanceColor.r); leaf = mix(leaf, vec3(0.93, 0.55, 0.62), uBloom * step(0.78, instanceColor.b)); vColor = leaf * color * (0.82 + 0.36 * instanceColor.g); }
  else if (aX.z < 0.5) vColor = mix(color, color * instanceColor, min(aX.x, 1.0));
#endif
  if (aX.z > 1.5) vColor = mix(uCropA, uCropB, color.r) ;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  if (aX.z > 0.5 && aX.z < 1.5) transformed.xz *= uLeafSize;
  if (aX.z > 1.5) transformed.y *= uCropH;
  ${vert}
#ifdef USE_INSTANCING
  if (aX.w > 0.0) { float s = sin(uTime * 1.7 + instanceMatrix[3].x * 0.6 + instanceMatrix[3].z * 0.4) * 0.05 * aX.w; transformed.x += s; transformed.z += s * 0.6; }
#endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 q = vec4(transformed, 1.0); vec3 n = objectNormal;
#ifdef USE_INSTANCING
    q = instanceMatrix * q; n = mat3(instanceMatrix) * n;
#endif
    q = modelMatrix * q; vW = q.xyz; vUp = normalize(mat3(modelMatrix) * n).y; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec4 vX; varying vec3 vW; varying float vUp; varying float vSeed;
uniform float uTime, uNight, uSnow, uWet, uClouds; uniform vec2 uWind; uniform sampler2D uGlowMap; ${NOISE} ${head}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float snowAmt = 0.0;
  ${color || 'snowAmt = uSnow * smoothstep(0.25, 0.7, vUp) * smoothstep(0.15, 0.75, uSnow + vnoise(vW.xz * 3.0) * 0.45);'}
  if (vX.y > 0.0) snowAmt = 0.0;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.91, 0.97), snowAmt);
  diffuseColor.rgb *= 1.0 - 0.2 * uWet * (1.0 - snowAmt);
  diffuseColor.rgb *= 1.0 - 0.34 * cloudShade(vW.xz, uWind, uClouds) * (1.0 - uNight);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  if (uNight > 0.01) totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.56, 0.24) * texture2D(uGlowMap, vW.xz / 152.0).r * uNight * 2.1;
  if (vX.y > 0.0) { float lit = vX.y > 1.5 ? 0.75 + 0.25 * sin(uTime * 9.0 + vSeed * 40.0) * sin(uTime * 5.3 + vSeed * 9.0) : uNight * step(0.22, fract(vSeed * 13.7 + floor(vW.y * 2.4) * 0.37));
    totalEmissiveRadiance += vec3(1.0, 0.62, 0.24) * lit * 1.15 * min(vX.y, 1.0); }`);
  };
  mat.customProgramCacheKey = () => 'sf-' + key;
  return mat;
}

let solid = null;
export const solidMat = () => (solid ||= dress(new T.MeshLambertMaterial({ vertexColors: true })));

// A growing set of instances of one model.
export class Pool {
  constructor(scene, geo, { mat = solidMat(), shadow = true, receive = true, cap = 32, tint = true } = {}) {
    this.scene = scene; this.geo = geo; this.mat = mat; this.shadow = shadow; this.receive = receive; this.tint = tint; this.n = 0;
    this.make(cap);
  }
  make(cap) {
    const old = this.mesh, m = new T.InstancedMesh(this.geo, this.mat, cap);
    m.castShadow = this.shadow; m.receiveShadow = this.receive; m.frustumCulled = false; m.count = 0;
    if (this.tint) m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
    if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array); if (this.tint) m.instanceColor.array.set(old.instanceColor.array); this.scene.remove(old); old.dispose(); }
    this.cap = cap; this.mesh = m; this.scene.add(m);
  }
  begin() { this.n = 0; return this; }
  add(matrix, r = 1, g = 1, b = 1) {
    if (this.n >= this.cap) this.make(this.cap * 2);
    const i = this.n++;
    matrix.toArray(this.mesh.instanceMatrix.array, i * 16);
    if (this.tint) { const c = this.mesh.instanceColor.array; c[i * 3] = r; c[i * 3 + 1] = g; c[i * 3 + 2] = b; }
    return i;
  }
  end() {
    const m = this.mesh; m.count = this.n; m.visible = this.n > 0;
    m.instanceMatrix.needsUpdate = true; if (this.tint) m.instanceColor.needsUpdate = true;
  }
  dispose() { this.scene.remove(this.mesh); this.mesh.dispose(); }
}

const _p = new T.Vector3(), _q = new T.Quaternion(), _s = new T.Vector3(), _up = new T.Vector3(0, 1, 0), _e = new T.Euler();
// Position, turn about the vertical, and scale, packed into a matrix that is reused: copy it if you need to keep it.
const _m = new T.Matrix4();
export function place(x, y, z, ry = 0, s = 1, sy = s, rx = 0, rz = 0) {
  _p.set(x, y, z); if (rx || rz) _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')); else _q.setFromAxisAngle(_up, ry); _s.set(s, sy, s);
  return _m.compose(_p, _q, _s);
}
// Models face +z. This is the turn that makes them face along the map direction (cos a, sin a).
export const facing = a => Math.PI / 2 - a;
