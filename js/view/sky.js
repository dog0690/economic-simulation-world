// Light, seasons and weather. The day and night you see run on their own clock, slower than the simulation's days,
// so there is time to watch a town wake up and light its windows.

import { clamp, lerp, smooth } from '../sim/util.js';
import { YEAR, SEASON_DAYS } from '../sim/data.js';
import { active } from '../sim/events.js';
import { U, hex } from './kit.js';

const T = globalThis.THREE;
const key = (h, sun, si, sky, ground, hi, sea, haze, skycol, night) => ({ h, sun: hex(sun), si, sky: hex(sky), ground: hex(ground), hi, sea: new T.Color(...sea), haze: hex(haze), skycol: hex(skycol), night });
const DAY = [
  key(0, '#9dbcf0', 0.75, '#4a6a9c', '#2b3040', 1.0, [0.2, 0.3, 0.42], '#12293a', '#2c4f6c', 1),
  key(4.6, '#9dbcf0', 0.75, '#4a6a9c', '#2b3040', 1.0, [0.2, 0.3, 0.42], '#12293a', '#2c4f6c', 1),
  key(6, '#ffb884', 1.5, '#c0bedc', '#7a6a5c', 1.35, [0.74, 0.68, 0.7], '#ddb9a6', '#f3c7a8', 0.3),
  key(7.6, '#ffe4bb', 2.5, '#d3e8f5', '#8f8462', 1.6, [0.97, 0.96, 0.94], '#b9ddd6', '#d9ece6', 0),
  key(12, '#fff4e0', 2.9, '#dcefff', '#978c66', 1.65, [1.02, 1.02, 1.0], '#a2d4cf', '#cdeae6', 0),
  key(16.2, '#ffe2ae', 2.8, '#d9e6ee', '#968058', 1.5, [1.02, 0.97, 0.9], '#b9d6c8', '#efe2c6', 0),
  key(18.6, '#ffa468', 1.9, '#bda5cc', '#75605a', 1.25, [0.8, 0.63, 0.64], '#d79e8c', '#f4b08e', 0.45),
  key(20, '#9dbcf0', 0.6, '#54709f', '#2f3344', 1.0, [0.23, 0.31, 0.43], '#1a3040', '#34566f', 1),
  key(24, '#9dbcf0', 0.75, '#4a6a9c', '#2b3040', 1.0, [0.2, 0.3, 0.42], '#12293a', '#2c4f6c', 1),
];
const S4 = [
  { grassA: '#7bab4c', grassB: '#a4c964', floor: '#5f7c3c', leafA: '#79ad48', leafB: '#a8c95c', cropA: '#6a8d3a', cropB: '#93b44c', cropH: 0.3, size: 0.95 },
  { grassA: '#76a045', grassB: '#a5b655', floor: '#577236', leafA: '#558a3a', leafB: '#7ca546', cropA: '#a8a63c', cropB: '#dcb94c', cropH: 1, size: 1 },
  { grassA: '#94994a', grassB: '#bcac5c', floor: '#7a6a36', leafA: '#c4622a', leafB: '#e2a83c', cropA: '#c7993a', cropB: '#ebc55e', cropH: 0.9, size: 0.96 },
  { grassA: '#8b9268', grassB: '#a5a27c', floor: '#6c6a52', leafA: '#7b6a58', leafB: '#927e68', cropA: '#84704a', cropB: '#998057', cropH: 0.12, size: 0.6 },
].map(s => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, typeof v === 'string' ? hex(v) : v])));
const straw = hex('#cdb56c'), wither = hex('#9c7c4a'), storm = hex('#5d7f86');

export class Sky {
  constructor(scene, ground, sea, { shadow = 2048 } = {}) {
    this.scene = scene; this.ground = ground; this.sea = sea; this.hour = 15.6; this.dayNo = 0; this.rate = 24 / 170; this.hold = null;
    const s = (this.sun = new T.DirectionalLight('#fff', 2)); s.castShadow = shadow > 0; s.shadow.mapSize.set(shadow || 1, shadow || 1); s.shadow.bias = -0.0005; s.shadow.normalBias = 0.035; s.shadow.radius = 2.5; scene.add(s, s.target);
    this.hemi = new T.HemisphereLight('#fff', '#888', 1); scene.add(this.hemi); scene.fog = new T.Fog('#a8d5cf', 100, 500); scene.background = new T.Color('#a8d5cf');
    this.dir = new T.Vector3(); this.wx = { storm: 0, rain: 0, snow: 0, dry: 0, freeze: 0 }; this.night = 0;
    this.rain = this.fall(700, true); this.snow = this.fall(900, false); scene.add(this.rain, this.snow);
    this.c = new T.Color();
  }

  fall(n, streak) {
    const g = new T.BufferGeometry(), p = [], e = [];
    for (let i = 0; i < n; i++) { const a = [Math.random(), Math.random(), Math.random()]; p.push(...a); e.push(0); if (streak) { p.push(...a); e.push(1); } }
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('aEnd', new T.Float32BufferAttribute(e, 1));
    const mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uAt: { value: new T.Vector3() }, uSize: { value: 40 }, uAmt: { value: 0 }, uCol: { value: hex(streak ? '#cfe4ea' : '#ffffff') } },
      vertexShader: `attribute float aEnd; uniform float uTime, uSize, uAmt; uniform vec3 uAt; varying float vA; void main(){ vec3 q = position; float sp = ${streak ? '1.5' : '0.16'} * (0.8 + 0.4 * fract(position.x * 91.7)); q.y = fract(q.y - uTime * sp); q.x += ${streak ? 'uTime * 0.12' : 'sin(uTime * 0.6 + position.z * 40.0) * 0.02 + uTime * 0.02'}; q.x = fract(q.x - uAt.x / uSize); q.z = fract(q.z - uAt.z / uSize); q -= 0.5; q.y += 0.32; vec3 w = uAt + q * uSize; ${streak ? 'w.y += aEnd * uSize * 0.028; w.x -= aEnd * uSize * 0.0025;' : ''}
        vA = step(fract(position.x * 53.1 + position.z * 17.3), uAmt); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); ${streak ? '' : 'gl_PointSize = 2.0 + 2.5 * fract(position.z * 31.0);'} }`,
      fragmentShader: `uniform vec3 uCol; varying float vA; void main(){ if (vA < 0.5) discard; ${streak ? '' : 'if (length(gl_PointCoord - 0.5) > 0.5) discard;'} gl_FragColor = vec4(uCol, ${streak ? '0.34' : '0.85'}); }`,
    });
    const o = streak ? new T.LineSegments(g, mat) : new T.Points(g, mat); o.frustumCulled = false; o.visible = false; o.renderOrder = 5; return o;
  }

  // t runs 0..1 between two simulated days, so seasons glide.
  frame(dt, w, t, cam) {
    if (this.hold !== null) { const d = ((this.hold - this.hour + 36) % 24) - 12; this.hour = (this.hour + clamp(d, -dt * 6, dt * 6) + 24) % 24; } else {
      // Nights pass quicker than days.
      const fast = this.hour > 20 || this.hour < 4.8 ? 2.1 : 1; this.hour += dt * this.rate * fast; if (this.hour >= 24) { this.hour -= 24; this.dayNo++; }
    }
    U.uTime.value += dt; const H = this.hour; let i = 0; while (DAY[i + 1].h <= H) i++;
    const a = DAY[i], b = DAY[i + 1], f = (H - a.h) / (b.h - a.h), wx = this.wx, ease = (k, to, s = 0.5) => { wx[k] += (to - wx[k]) * Math.min(1, dt * s); };
    ease('storm', active(w, 'storms') ? 1 : 0); ease('dry', active(w, 'drought') ? 1 : 0, 0.25); ease('freeze', active(w, 'freeze') ? 1 : 0, 0.3);

    const s = ((w.day + t) % YEAR) / SEASON_DAYS, q = (s + 3.5) % 4, j = Math.floor(q), g = smooth(0.12, 0.88, q - j), A = S4[j], B = S4[(j + 1) % 4], gu = this.ground.uniforms;
    gu.uGrassA.value.lerpColors(A.grassA, B.grassA, g).lerp(straw, wx.dry * 0.75); gu.uGrassB.value.lerpColors(A.grassB, B.grassB, g).lerp(straw, wx.dry * 0.8); gu.uFloor.value.lerpColors(A.floor, B.floor, g);
    U.uLeafA.value.lerpColors(A.leafA, B.leafA, g); U.uLeafB.value.lerpColors(A.leafB, B.leafB, g); U.uLeafSize.value = lerp(A.size, B.size, g);
    U.uCropA.value.lerpColors(A.cropA, B.cropA, g).lerp(wither, wx.dry * 0.8); U.uCropB.value.lerpColors(A.cropB, B.cropB, g).lerp(wither, wx.dry * 0.7);
    // Crops shoot up in spring, stand tall through summer and are cut late in autumn.
    U.uCropH.value = (s < 1.6 ? lerp(0.12, 1, smooth(0.1, 1.6, s)) : s < 2.3 ? 1 : lerp(1, 0.12, smooth(2.3, 2.8, s))) * (1 - wx.dry * 0.45);
    const winter = smooth(3.02, 3.25, s) * (1 - smooth(3.82, 4, s)); U.uSnow.value = clamp(Math.max(winter * 0.86, wx.freeze), 0, 1); U.uBloom.value = smooth(0.1, 0.35, s) * (1 - smooth(0.75, 1.05, s)); gu.uFlowers.value = smooth(0.15, 0.5, s) * (1 - smooth(1.7, 2.3, s)) * (1 - wx.dry);
    // Passing weather for its own sake: showers in spring and autumn, snowfall in winter.
    const mood = Math.sin(this.dayNo * 5.1 + H * 0.21) * 0.5 + Math.sin(this.dayNo * 2.3 + H * 0.09 + 1) * 0.5, icy = winter > 0.4 || wx.freeze > 0.25, shower = s > 3 || icy || wx.dry > 0.3 ? 0 : smooth(0.62, 0.85, mood) * (s > 1 && s < 2 ? 0.3 : 0.7);
    ease('rain', icy ? 0 : Math.max(wx.storm, shower), 0.4); ease('snow', icy ? Math.max(wx.freeze, wx.storm, smooth(0.1, 0.6, mood)) : 0, 0.4);
    U.uWet.value = wx.rain; U.uClouds.value = clamp(0.42 + mood * 0.4 + wx.rain * 0.5 - wx.dry * 1.4, -1.5, 1.1); U.uWind.value.x -= dt * (0.011 + wx.storm * 0.03); U.uWind.value.y += dt * (0.005 + wx.storm * 0.012);

    const grey = Math.max(wx.storm * 0.75, wx.rain * 0.5, wx.snow * 0.3), n = (this.night = lerp(a.night, b.night, f)); U.uNight.value = clamp(n + grey * 0.35, 0, 1);
    this.sun.color.lerpColors(a.sun, b.sun, f); this.sun.intensity = lerp(a.si, b.si, f) * (1 - grey * 0.62); this.hemi.color.lerpColors(a.sky, b.sky, f); this.hemi.groundColor.lerpColors(a.ground, b.ground, f); this.hemi.intensity = lerp(a.hi, b.hi, f) * (1 - grey * 0.12);
    const su = this.sea.u; su.uLight.value.lerpColors(a.sea, b.sea, f).multiplyScalar(1 - grey * 0.35); su.uHaze.value.lerpColors(a.haze, b.haze, f).lerp(this.c.copy(storm).multiplyScalar(1 - n * 0.8), grey * 0.7); su.uSkyCol.value.lerpColors(a.skycol, b.skycol, f).multiplyScalar(1 - grey * 0.5); su.uStorm.value = wx.storm * 0.9 + wx.rain * 0.1;
    this.scene.fog.color.copy(su.uHaze.value); this.scene.background.copy(su.uHaze.value);

    // Sun and moon swap places while the light is low.
    const up = clamp((H - 5) / 14.4, 0, 1), day = H > 5 && H < 19.4, az = day ? lerp(-1.3, 1.3, up) : -0.8, el = day ? 0.2 + 0.78 * Math.sin(Math.PI * up) : 0.95;
    this.dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), 0.7 * Math.cos(az) * Math.cos(el)).normalize(); const dip = Math.min(smooth(0, 0.7, Math.abs(H - 5)), smooth(0, 0.7, Math.abs(H - 19.4))); this.sun.intensity *= 0.25 + 0.75 * dip;
    su.uSunDir.value.copy(this.dir); su.uSunUp.value = (day ? 1 : 0.5) * dip * (1 - grey);

    // The shadow box follows the camera and moves in whole texels, so edges do not shimmer.
    const c = cam.target, half = clamp(cam.dist * 0.36, 11, 92), sc = this.sun.shadow.camera; if (Math.abs(sc.right - half) > half * 0.02) { sc.left = sc.bottom = -half; sc.right = sc.top = half; sc.near = 10; sc.far = 420; sc.updateProjectionMatrix(); }
    const px = (half * 2) / this.sun.shadow.mapSize.x, m = this.m || (this.m = new T.Matrix4()), v = this.v || (this.v = new T.Vector3()); m.lookAt(this.dir, v.set(0, 0, 0), T.Object3D.DEFAULT_UP); const inv = (this.im || (this.im = new T.Matrix4())).copy(m).invert(); v.copy(c).applyMatrix4(inv); v.x = Math.round(v.x / px) * px; v.y = Math.round(v.y / px) * px; v.applyMatrix4(m);
    this.sun.target.position.copy(v); this.sun.position.copy(v).addScaledVector(this.dir, 200); this.sun.target.updateMatrixWorld();
    this.scene.fog.near = cam.dist * 1.1; this.scene.fog.far = cam.dist * 3.4; su.uFar.value = cam.dist * 2.0;

    for (const [o, amt] of [[this.rain, wx.rain], [this.snow, wx.snow]]) { o.visible = amt > 0.03; o.material.uniforms.uAmt.value = amt; o.material.uniforms.uAt.value.copy(c); o.material.uniforms.uSize.value = clamp(cam.dist * 0.62, 14, 110); }
  }
}
