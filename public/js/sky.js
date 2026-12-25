// Sky, atmosphere and light: art-directed presets, cloud dome, haze, sun shadow, environment map.
// Everything that changes with time and weather is one flat "look" (see lookFor) that blends over BLEND seconds.
import * as THREE from 'three';
import { lerp } from './core.js';
import { createWeather } from './weather.js';

const BLEND = 2;
const CLOUD_W = 2048, CLOUD_H = 512, SLICES = 32;
const col = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
/** Azimuth in degrees clockwise from north, elevation in degrees → unit vector to the light. */
const toLight = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };

// Golden sun at 256°, over the ocean. Sunrise at 84°, over the city.
const TIMES = {
  sunrise: { dir: toLight(84, 10), sun: col('#ffb07c', 6), sky: col('#a9b2dc', 0.35), ground: col('#a8806c', 0.25), zenith: col('#4a86c9', 0.85), mid: col('#b4bfe0', 1.0), haze: col('#ffd2b2', 1.0), glow: col('#ff8f4a', 1.1), cloudLit: col('#ffc4a2', 1.6), cloudShade: col('#97a0cc', 0.85),
    fog: 0.00036, fogH: 230, cover: 0.5, stars: 0, disc: 40, exposure: 0.88, bloom: 0.055, shafts: 0.5, sat: 1.12, warm: 0.5, night: 0.06, lamps: 0.25 },
  golden: { dir: toLight(256, 19), sun: col('#ffc685', 7.4), sky: col('#a8c8ee', 0.38), ground: col('#c09a6c', 0.32), zenith: col('#3f82cc', 0.95), mid: col('#93c1e6', 1.1), haze: col('#f8dcb0', 1.05), glow: col('#ffb04e', 1.35), cloudLit: col('#ffe6bf', 1.45), cloudShade: col('#9fb2d6', 0.8),
    fog: 0.00026, fogH: 240, cover: 0.47, stars: 0, disc: 60, exposure: 0.86, bloom: 0.045, shafts: 0.45, sat: 1.18, warm: 0.45, night: 0, lamps: 0 },
  noon: { dir: toLight(205, 56), sun: col('#fff0d8', 7.6), sky: col('#a9cdf2', 0.42), ground: col('#c4ab84', 0.32), zenith: col('#2a70c4', 0.95), mid: col('#7fb7e6', 1.1), haze: col('#d5e2ea', 1.0), glow: col('#fff0d0', 0.5), cloudLit: col('#fffaf0', 1.4), cloudShade: col('#a4b8d4', 0.85),
    fog: 0.00019, fogH: 240, cover: 0.42, stars: 0, disc: 70, exposure: 0.82, bloom: 0.03, shafts: 0.12, sat: 1.12, warm: 0.12, night: 0, lamps: 0 },
  night: { dir: toLight(72, 24), sun: col('#8ea6ff', 0.32), sky: col('#4c4590', 0.12), ground: col('#7a5a48', 0.07), zenith: col('#0a0d28', 0.8), mid: col('#25254f', 0.75), haze: col('#665072', 0.42), glow: col('#8090d0', 0.05), cloudLit: col('#7c7aa8', 0.3), cloudShade: col('#4a4066', 0.4),
    fog: 0.00026, fogH: 200, cover: 0.42, stars: 1, disc: 3, exposure: 1.25, bloom: 0.10, shafts: 0, sat: 1.15, warm: 0, night: 1, lamps: 1 },
};
const SCALARS = ['fog', 'fogH', 'cover', 'stars', 'disc', 'exposure', 'bloom', 'shafts', 'sat', 'warm', 'night', 'lamps', 'wet', 'rain', 'dust', 'grip'];
const VECS = ['dir', 'sun', 'sky', 'ground', 'zenith', 'mid', 'haze', 'glow', 'cloudLit', 'cloudShade'];

/** Pulls colours towards a tint of the same luminance (k), then scales them (m). */
const lum = (c) => 0.21 * c.r + 0.72 * c.g + 0.07 * c.b;
const tint = (l, keys, hex, k, m) => {
  const t = new THREE.Color(hex), tl = lum(t);
  for (const n of keys) { const c = l[n], y = lum(c) / tl; c.setRGB(lerp(c.r, t.r * y, k) * m, lerp(c.g, t.g * y, k) * m, lerp(c.b, t.b * y, k) * m); }
};
const SKY_KEYS = ['zenith', 'mid', 'haze', 'cloudLit', 'cloudShade'];
function lookFor(time, weather) {
  const l = { ...(TIMES[time] ?? TIMES.golden), wet: 0, rain: 0, dust: 0, grip: 1 };
  for (const k of VECS) l[k] = l[k].clone();
  const n = l.night > 0.5;
  if (weather === 'rain') {
    tint(l, SKY_KEYS, n ? '#4e4a74' : '#94a0ac', n ? 0.35 : 0.62, n ? 1.05 : 0.5);
    tint(l, ['sky', 'ground'], '#9aa8b8', 0.6, 0.95);
    l.sun.multiplyScalar(0.14); l.glow.multiplyScalar(0.18);
    Object.assign(l, { fog: l.fog * 3.4, fogH: 420, cover: 0.86, stars: 0, disc: 0, wet: 1, rain: 1, grip: 0.75, lamps: Math.max(l.lamps, 0.7), shafts: 0, exposure: l.exposure * (n ? 1 : 1.3), bloom: l.bloom * 1.25 });
  } else if (weather === 'wet') {
    l.glow.multiplyScalar(1.1); l.haze.multiplyScalar(1.06);
    Object.assign(l, { fog: l.fog * 1.35, cover: Math.min(0.62, l.cover + 0.08), wet: 1, grip: 0.86, bloom: l.bloom * 1.2, shafts: l.shafts * 1.1 });
  } else if (weather === 'dust') {
    tint(l, [...SKY_KEYS, 'sky', 'ground'], '#d2ad80', n ? 0.6 : 0.88, n ? 0.9 : 0.85);
    l.mid.lerp(l.haze, 0.7); l.zenith.lerp(l.haze, 0.45);
    tint(l, ['sun'], '#ffb574', 0.6, 0.4);
    Object.assign(l, { fog: 0.0062, fogH: 700, cover: 0.1, stars: 0, disc: l.disc * 0.12, dust: 1, grip: 0.9, lamps: Math.max(l.lamps, 0.45), shafts: 0.1, bloom: l.bloom * 1.2 });
  }
  const flat = new Float32Array(VECS.length * 3 + SCALARS.length);
  VECS.forEach((k, i) => l[k].toArray(flat, i * 3));
  SCALARS.forEach((k, i) => { flat[VECS.length * 3 + i] = l[k]; });
  return flat;
}

// ---------- fog, patched before any other module compiles ----------
// Plain typed arrays: three clones Vector uniforms per material but shares these by reference, so built-in materials follow without hooks.
const fogSun = new Float32Array([0, 0, 0, 1]);        // light scattered towards us near the sun
const fogDir = new Float32Array([0, 1, 0, 1 / 240]);  // sun direction, 1 / haze layer height
const HAZE_GLSL = /* glsl */`
vec3 hazeColor(vec3 base, vec4 sun, vec3 sunDir, vec3 rd) {
  float c = max(dot(rd, sunDir), 0.0);
  return base * mix(0.88, 1.0, c) + sun.rgb * (0.30 * c * c * c + 0.7 * pow(c, 24.0));
}`;
function patchFog() {
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth;\nvarying vec3 vFogView;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\nvFogDepth = - mvPosition.z;\nvFogView = mvPosition.xyz;\n#endif';
  C.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor;
uniform vec4 fogSun;
uniform vec4 fogDir;
varying float vFogDepth;
varying vec3 vFogView;
#ifdef FOG_EXP2
uniform float fogDensity;
#else
uniform float fogNear;
uniform float fogFar;
#endif
${HAZE_GLSL}
// rgb = haze colour, a = amount. Exponential haze whose density falls with height, integrated along the view ray.
vec4 fogAt(vec3 viewPos) {
  float dist = length(viewPos);
  vec3 rd = (viewPos * mat3(viewMatrix)) / max(dist, 1e-3);
  #ifdef FOG_EXP2
  float k = fogDir.w, dy = clamp(rd.y * dist * k, -30.0, 30.0);
  float layer = exp(-clamp(cameraPosition.y * k, 0.0, 30.0)) * (abs(dy) < 1e-3 ? 1.0 : (1.0 - exp(-dy)) / dy);
  float amount = 1.0 - exp(-fogDensity * dist * (0.15 + 0.85 * layer));
  #else
  float amount = smoothstep(fogNear, fogFar, -viewPos.z);
  #endif
  return vec4(hazeColor(fogColor, fogSun, fogDir.xyz, rd), amount);
}
#endif`;
  C.fog_fragment = '#ifdef USE_FOG\n{ vec4 haze = fogAt(vFogView); gl_FragColor.rgb = mix(gl_FragColor.rgb, haze.rgb, haze.a); }\n#endif';
  const extra = { fogSun: { value: fogSun }, fogDir: { value: fogDir } };
  Object.assign(THREE.UniformsLib.fog, extra);                       // ShaderMaterials that merge UniformsLib.fog
  for (const s of Object.values(THREE.ShaderLib)) if (s.uniforms.fogColor) Object.assign(s.uniforms, extra);
  // Sun shadow fades out at the border of its map instead of ending in a hard line.
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace('return mix( 1.0, shadow, shadowIntensity );',
    'vec2 rim = abs(shadowCoord.xy - 0.5) * 2.0;\nreturn mix(1.0, shadow, shadowIntensity * (1.0 - smoothstep(0.86, 0.99, max(rim.x, rim.y))));');
}
patchFog();

// ---------- sky shader ----------
/** Uniforms and GLSL of the sky. post.js uses them so that reflections that miss the screen see the same sky. */
export const skyUniforms = {
  uZenith: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() },
  uGlow: { value: fogSun }, uSkySun: { value: fogDir }, uCloudLit: { value: new THREE.Color() }, uCloudShade: { value: new THREE.Color() },
  uCloudMap: { value: null }, uHazeK: { value: 7 }, uFlash: { value: 0 }, uNightK: { value: 0 },
};
export const SKY_GLSL = /* glsl */`
uniform vec3 uZenith, uMid, uHaze, uCloudLit, uCloudShade;
uniform vec4 uGlow, uSkySun;
uniform sampler2D uCloudMap;
uniform float uHazeK, uFlash, uNightK;
${HAZE_GLSL}
// a = how much of the light behind (disc, stars, moon) gets through
vec4 skyColor(vec3 rd) {
  float y = max(rd.y, 0.0), c = max(dot(rd, uSkySun.xyz), 0.0), az = atan(rd.x, -rd.z);
  vec3 sky = mix(uMid, uZenith, smoothstep(0.0, 0.75, sqrt(y) * 0.92));
  sky += uGlow.rgb * (0.10 * pow(c, 6.0) + 0.55 * pow(c, 90.0));
  vec4 cl = textureLod(uCloudMap, vec2(az * 0.15915494, sqrt(y)), 0.0);
  float silver = 0.8 + 0.5 * pow(c, 5.0) + 1.1 * pow(c, 40.0);
  sky = sky * (1.0 - cl.a) + uCloudLit * cl.r * silver + (uCloudShade + uGlow.rgb * 0.35 * c * c * c + uFlash * vec3(1.6, 1.7, 2.4)) * cl.g;
  float haze = exp(-y * uHazeK);
  // City glow: at night the horizon is lit from below, patchy with the districts.
  vec3 city = vec3(0.95, 0.42, 0.20) * uNightK * exp(-y * 9.0) * (0.10 + 0.05 * sin(az * 3.0 + 1.0) + 0.03 * sin(az * 7.0));
  vec3 hz = hazeColor(uHaze, uGlow, uSkySun.xyz, rd);
  return vec4(mix(sky, hz, haze) + city, (1.0 - cl.a) * (1.0 - haze * 0.85));
}`;

const DOME_VERT = /* glsl */`
varying vec3 vDir;
void main() { vDir = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position * 100.0, 1.0); gl_Position.z = gl_Position.w; }`;
const DOME_FRAG = /* glsl */`
${SKY_GLSL}
varying vec3 vDir;
uniform float uDisc, uStars, uTime;
uniform vec3 uGroundCol;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec3 rd = normalize(vDir);
  vec4 s = skyColor(rd);
  vec3 c = s.rgb;
  #ifndef ENV
  float d = acos(clamp(dot(rd, uSkySun.xyz), -1.0, 1.0));
  // The sun: larger than life, as in a painting. At night the same spot holds the moon.
  float disc = smoothstep(0.021, 0.017, d);
  c += uGlow.rgb * uDisc * disc * s.a * s.a * (1.0 - uNightK);
  if (uNightK > 0.5) {
    vec3 u = normalize(cross(vec3(0, 1, 0), uSkySun.xyz)), v = cross(uSkySun.xyz, u);
    vec2 q = vec2(dot(rd, u), dot(rd, v)) / 0.019;
    float seas = 0.75 + 0.25 * sin(q.x * 3.1 + 1.0 + sin(q.y * 4.0)) * sin(q.y * 2.7 + 0.5);
    float lit = smoothstep(-0.25, 0.35, q.x * 0.8 + q.y * 0.4 + 0.45 * sqrt(max(0.0, 1.0 - dot(q, q))));
    c += vec3(0.95, 0.93, 0.85) * uDisc * disc * seas * lit * s.a + vec3(0.35, 0.38, 0.6) * 0.16 * exp(-d * 14.0) * min(uDisc, 1.0);
  }
  if (uStars > 0.01 && rd.y > 0.02) {
    vec2 g = vec2(atan(rd.x, rd.z) * 60.0 * sqrt(1.0 - rd.y * rd.y * 0.8), asin(rd.y) * 60.0), id = floor(g);
    float r = h21(id);
    vec2 o = fract(g) - 0.5 - (vec2(h21(id + 7.1), h21(id + 3.7)) - 0.5) * 0.7;
    c += mix(vec3(1.0, 0.8, 0.6), vec3(0.7, 0.8, 1.0), h21(id + 1.3)) * uStars * s.a * step(0.86, r) * smoothstep(0.075, 0.0, length(o)) * (0.4 + 5.0 * pow(fract(r * 97.0), 8.0)) * (0.75 + 0.25 * sin(uTime * 3.0 + r * 900.0));
  }
  #else
  // Surroundings for reflections: sunlit ground below, a dark band of city on the horizon, street lamps at night.
  float az = atan(rd.x, -rd.z), cell = floor(az * 9.0), up = max(rd.y, 0.05);
  float roof = 0.05 + 0.13 * h21(vec2(cell, 1.0)) * step(0.35, h21(vec2(cell, 5.0)));
  vec3 wall = mix(uHaze * 0.42, uMid * 0.2, 0.4);
  vec2 w = vec2(az * 90.0, rd.y * 150.0);
  wall += uNightK * vec3(1.0, 0.72, 0.4) * 1.4 * step(0.72, h21(floor(w))) * step(0.3, fract(w.x)) * step(0.4, fract(w.y));
  c = mix(c, wall, smoothstep(roof, roof - 0.012, rd.y));
  c = mix(uGroundCol, c, smoothstep(-0.03, 0.0, rd.y));
  vec2 lamp = vec2(fract((rd.x - rd.z) / up * 0.45) - 0.5, abs(rd.x + rd.z) * 0.707 / up - 0.8);
  c += uNightK * vec3(1.0, 0.82, 0.6) * 14.0 * smoothstep(0.14, 0.05, length(lamp * vec2(1.0, 1.4))) * step(0.12, rd.y);
  #endif
  gl_FragColor = vec4(c, 1.0);
}`;

// ---------- clouds ----------
// Ray marched into a dome map (azimuth, sqrt(sin elevation)), a slice per frame. Light and shade are stored apart, so colours can change without a new march.
const CLOUD_FRAG = /* glsl */`
uniform sampler2D uNoise;
uniform vec4 uSkySun;
uniform float uCover, uWind;
varying vec2 vUv;
float n3(vec3 x) {
  vec3 p = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  vec2 rg = textureLod(uNoise, (p.xy + vec2(37.0, 239.0) * p.z + f.xy + 0.5) / 256.0, 0.0).yx;
  return mix(rg.x, rg.y, f.z);
}
const float LOW = 1.0, HIGH = 2.7;     // km
float cover;
float density(vec3 p, bool fine) {
  float h = (p.y - LOW) / (HIGH - LOW);
  if (h < 0.0 || h > 1.0) return 0.0;
  p.xz += vec2(uWind, uWind * 0.35);
  float big = n3(p * vec3(0.42, 0.3, 0.42)) * 0.62 + n3(p * vec3(1.05, 0.9, 1.05) + 7.3) * 0.38;
  // flat bases, billowing tops; heavy cover fills the whole layer
  float shape = smoothstep(0.0, 0.08, h) * mix(smoothstep(1.0, 0.15, h), 1.0, smoothstep(0.7, 1.0, cover) * 0.6);
  float d = big - (1.0 - cover) - (1.0 - shape) * 0.42;
  if (d < -0.24) return 0.0;
  d += (n3(p * 2.7) - 0.5) * 0.34;
  if (fine) d += (n3(p * 6.1 + 3.0) - 0.5) * 0.20 + (n3(p * 13.0) - 0.5) * 0.10 + (n3(p * 27.0) - 0.5) * 0.05;
  return clamp(d * 7.0, 0.0, 1.0);
}
void main() {
  float az = vUv.x * 6.2831853, y = vUv.y * vUv.y, r = sqrt(max(0.0, 1.0 - y * y));
  vec3 rd = vec3(sin(az) * r, y + 0.035, -cos(az) * r);   // the lift bends the layer down to the horizon
  float t0 = LOW / rd.y, t1 = min(HIGH / rd.y, t0 + 9.0), dt = (t1 - t0) / 90.0, T = 1.0;
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));   // hides the steps; bilinear lookup smooths it
  vec3 L = normalize(vec3(uSkySun.x, max(uSkySun.y, 0.16), uSkySun.z));
  float s0 = max(dot(rd, uSkySun.xyz), 0.0);
  cover = uCover - (0.10 * pow(s0, 8.0) + 0.16 * pow(s0, 40.0)) * (1.0 - smoothstep(0.7, 0.9, uCover));      // the sky opens up around the sun
  vec2 lit = vec2(0.0);
  for (int i = 0; i < 90; i++) {
    vec3 p = rd * (t0 + (float(i) + 0.2 + 0.6 * jitter) * dt);
    float d = density(p, true);
    if (d > 0.0) {
      float s = 0.0;
      for (int j = 1; j < 5; j++) s += density(p + L * 0.1 * float(j * j), false) * float(j);
      float a = 1.0 - exp(-d * dt * 5.5), h = clamp((p.y - LOW) / (HIGH - LOW), 0.0, 1.0);
      lit += T * a * vec2(exp(-s * 0.6) + 0.12 * exp(-s * 0.12), 0.55 + 0.75 * h);
      T *= 1.0 - a;
      if (T < 0.01) break;
    }
  }
  float fade = smoothstep(26.0, 9.0, t0);
  gl_FragColor = vec4(lit, 0.0, 1.0 - T) * fade;
}`;

function createClouds(renderer) {
  const N = 256, a = new Uint8Array(N * N * 4), next31 = (s) => (s * 16807) % 2147483647;
  for (let i = 0, s = 7; i < N * N; i++) { s = next31(s); a[i * 4] = s >> 8; }
  // 3D noise from a 2D texture: G holds R shifted by one z slice (37, 239), so one bilinear fetch gives both slices.
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) a[(y * N + x) * 4 + 1] = a[(((y - 239) & 255) * N + ((x - 37) & 255)) * 4];
  const noise = new THREE.DataTexture(a, N, N, THREE.RGBAFormat);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping; noise.magFilter = noise.minFilter = THREE.LinearFilter; noise.needsUpdate = true;
  const rt = new THREE.WebGLRenderTarget(CLOUD_W, CLOUD_H, { type: THREE.HalfFloatType, depthBuffer: false });
  rt.texture.wrapS = THREE.RepeatWrapping; rt.scissorTest = true;
  const uniforms = { uNoise: { value: noise }, uSkySun: skyUniforms.uSkySun, uCover: { value: 0.5 }, uWind: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: CLOUD_FRAG, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), scene = new THREE.Scene(), cam = new THREE.Camera();
  quad.frustumCulled = false; scene.add(quad);
  skyUniforms.uCloudMap.value = rt.texture;
  let next = 0;
  return {
    noise, uniforms,
    /** Marches the next n of the 32 slices. */
    render(n) {
      const w = CLOUD_W / SLICES, count = Math.min(n, SLICES - next);
      rt.scissor.set(next * w, 0, count * w, CLOUD_H);
      const old = renderer.getRenderTarget();
      renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(old);
      next = (next + count) % SLICES;
    },
    all() { next = 0; this.render(SLICES); },
  };
}

export function create(ctx) {
  const { scene, renderer, uniforms: U, env, settings, bus } = ctx;
  const clouds = createClouds(renderer);
  ctx.noise = clouds.noise;

  const domeU = { ...skyUniforms, uDisc: { value: 0 }, uStars: { value: 0 }, uTime: U.uTime, uGroundCol: { value: new THREE.Color() } };
  const domeGeo = new THREE.IcosahedronGeometry(1, 4);
  const domeMat = (defines) => new THREE.ShaderMaterial({ uniforms: domeU, defines, vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, side: THREE.BackSide, depthWrite: false });
  const dome = new THREE.Mesh(domeGeo, domeMat({}));
  dome.frustumCulled = false; dome.renderOrder = 1000;      // after all opaque things: only visible sky is shaded
  dome.name = 'sky';
  scene.add(dome);
  scene.background = null;
  scene.fog = new THREE.FogExp2(0xffffff, 0.0002);

  // ---------- environment map ----------
  const envScene = new THREE.Scene(), envDome = new THREE.Mesh(domeGeo, domeMat({ ENV: 1 }));
  envDome.frustumCulled = false; envScene.add(envDome);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;
  function bakeEnv() {
    const old = envRT;
    envRT = pmrem.fromScene(envScene, 0, 0.1, 1000);
    scene.environment = envRT.texture;
    old?.dispose();
  }

  // ---------- lights ----------
  const sun = new THREE.DirectionalLight(0xffffff, 1), hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  sun.castShadow = true;
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.06; sun.shadow.radius = 1.6;
  scene.add(sun, sun.target, hemi);
  function shadowQuality() {
    const lv = ctx.quality.level, size = lv === 0 ? 1024 : 2048, half = lv === 0 ? 48 : 78, c = sun.shadow.camera;   // 78: a 156 m box, most of it in front of the car
    sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null;
    c.left = c.bottom = -half; c.right = c.top = half; c.near = 1; c.far = 760; c.updateProjectionMatrix();
  }
  shadowQuality();
  bus.on('quality', shadowQuality);
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3();
  function placeSun() {
    const p = ctx.player, half = sun.shadow.camera.right, texel = (2 * half) / sun.shadow.mapSize.x;
    if (!p) return;
    at.copy(p.pos);
    at.x += Math.sin(p.heading) * half * 0.72; at.z += Math.cos(p.heading) * half * 0.72;
    // Snap the centre to whole texels in the light's own axes, so that shadow edges do not crawl while driving.
    Z.fromArray(fogDir); X.crossVectors(UP, Z).normalize(); Y.crossVectors(Z, X);
    const x = Math.round(at.dot(X) / texel) * texel, y = Math.round(at.dot(Y) / texel) * texel, z = at.dot(Z);
    sun.target.position.set(0, 0, 0).addScaledVector(X, x).addScaledVector(Y, y).addScaledVector(Z, z);
    sun.position.copy(sun.target.position).addScaledVector(Z, 560);
  }

  // ---------- look blending ----------
  env.time = settings.get('time'); env.weather = settings.get('weather');
  const cur = lookFor(env.time, env.weather);
  let from = cur, to = cur, t = 1, sinceBake = 0, stale = 0;     // stale: cloud slices still marched with old light
  const look = ctx.look = { flash: 0 };                        // blended scalars: post.js and weather.js read exposure, bloom, sat …
  const read = (k, c) => c.fromArray(cur, VECS.indexOf(k) * 3);
  const tmp = new THREE.Color(), K = skyUniforms;
  function apply() {
    SCALARS.forEach((k, i) => { look[k] = cur[VECS.length * 3 + i]; });
    Z.fromArray(cur, 0).normalize().toArray(fogDir, 0); fogDir[3] = 1 / look.fogH;
    read('glow', tmp).toArray(fogSun, 0);
    read('sun', sun.color); read('sky', hemi.color); read('ground', hemi.groundColor);
    read('zenith', K.uZenith.value); read('mid', K.uMid.value); read('haze', K.uHaze.value);
    read('cloudLit', K.uCloudLit.value); read('cloudShade', K.uCloudShade.value);
    K.uNightK.value = look.night > 0.2 ? look.night : 0;
    K.uHazeK.value = lerp(8, 2.2, Math.max(look.dust, look.rain * 0.35));
    domeU.uDisc.value = look.disc; domeU.uStars.value = look.stars;
    // what a sand-coloured plain sends back up
    domeU.uGroundCol.value.copy(sun.color).multiplyScalar(0.10 * Math.max(0.25, fogDir[1])).add(tmp.copy(K.uHaze.value).multiplyScalar(0.16));
    clouds.uniforms.uCover.value = look.cover;
    scene.fog.color.copy(K.uHaze.value); scene.fog.density = look.fog;
    for (const k of ['night', 'wet', 'rain', 'dust', 'lamps', 'grip']) env[k] = look[k];
    U.uNight.value = look.night; U.uWet.value = look.wet; U.uRain.value = look.rain; U.uDust.value = look.dust;
    U.uSunDir.value.fromArray(fogDir); U.uSunColor.value.copy(sun.color);
    U.uSkyColor.value.copy(K.uMid.value).lerp(K.uZenith.value, 0.4); U.uFogColor.value.copy(K.uHaze.value);
  }
  function change() {
    env.time = settings.get('time'); env.weather = settings.get('weather');
    from = cur.slice(); to = lookFor(env.time, env.weather); t = 0;
  }
  bus.on('setting:time', change); bus.on('setting:weather', change);
  apply(); clouds.all(); bakeEnv();
  const weather = createWeather(ctx, look);

  return {
    update(dt) {
      if (t < 1) {
        t = Math.min(1, t + dt / BLEND);
        const e = t * t * (3 - 2 * t);
        for (let i = 0; i < cur.length; i++) cur[i] = lerp(from[i], to[i], e);
        apply();
        clouds.render(4); stale = SLICES;
        sinceBake += dt;
        if (t === 1 || sinceBake > 0.4) { bakeEnv(); sinceBake = 0; }
      } else if (stale > 0) { clouds.render(4); if ((stale -= 4) <= 0) bakeEnv();
      } else if (!['pause', 'photo'].includes(ctx.game.state)) { clouds.uniforms.uWind.value += dt * 0.006; clouds.render(1); }
      weather.update(dt);
      K.uFlash.value = look.flash;
      hemi.intensity = 1 + look.flash * 9;
      placeSun();
    },
  };
}
