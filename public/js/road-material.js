// Shaders of the road module: asphalt with markings, road furniture, lamp halos.
// All patterns use road coordinates (s, d), so they follow the curve and never jitter.
import * as THREE from 'three';
import { rng } from './core.js';
import { MURAL, muralTexture } from './road-mural.js';
import { INNER, LANE, MEDIAN } from './route.js';

export const LAMP_GAP = 36, LAMP_D = 3.5, LAMP_H = 9.4;       // lampadaires de ville, au milieu du terre-plein
const EDGE = (MEDIAN + INNER).toFixed(2), LW = LANE.toFixed(2);

/** Tileable noise: R,G = two smooth fbm fields, B = thin crack lines, A = blotches. */
function noiseTexture(aniso) {
  const S = 256, data = new Uint8Array(S * S * 4);
  const field = (seed, base, oct) => {
    const out = new Float32Array(S * S); let amp = 0.5, sum = 0;
    for (let o = 0, n = base; o < oct; o++, n *= 2, amp *= 0.5) {
      const r = rng(seed + o), g = Float32Array.from({ length: n * n }, r); sum += amp;
      for (let y = 0; y < S; y++) {
        const fy = (y / S) * n, iy = fy | 0, ty = fy - iy, uy = ty * ty * (3 - 2 * ty), y1 = ((iy + 1) % n) * n;
        for (let x = 0; x < S; x++) {
          const fx = (x / S) * n, ix = fx | 0, tx = fx - ix, ux = tx * tx * (3 - 2 * tx), x1 = (ix + 1) % n;
          const p = g[iy * n + ix], q = g[iy * n + x1], u = g[y1 + ix], w = g[y1 + x1];
          out[y * S + x] += amp * (p + (q - p) * ux + (u - p + (p - q - u + w) * ux) * uy);
        }
      }
    }
    for (let i = 0; i < out.length; i++) out[i] /= sum;
    return out;
  };
  const A = field(11, 4, 5), B = field(23, 5, 5), C = field(37, 3, 5), D = field(51, 24, 3);
  for (let i = 0; i < S * S; i++) {
    data[i * 4] = A[i] * 255; data[i * 4 + 1] = B[i] * 255;
    data[i * 4 + 2] = Math.max(0, 1 - Math.abs(C[i] - 0.5) * 55) * 255; data[i * 4 + 3] = D[i] * 255;
  }
  return finish(data, S, aniso);
}

/** Aggregate: RG = normal, B = stone brightness, A = height. */
function grainTexture(aniso) {
  const S = 512, H = new Float32Array(S * S), data = new Uint8Array(S * S * 4), r = rng(7);
  // Round stones of 5 to 25 mm, wrapped at the borders.
  for (let k = 0; k < 15000; k++) {
    const cx = r() * S, cy = r() * S, R = 1.6 + r() * r() * 3.6, top = 0.35 + r() * 0.65, e = Math.ceil(R);
    for (let y = -e; y <= e; y++) for (let x = -e; x <= e; x++) {
      const q = 1 - (x * x + y * y) / (R * R); if (q <= 0) continue;
      const i = (((cy + y) & (S - 1)) * S) + ((cx + x) & (S - 1)), h = top * Math.sqrt(q); if (h > H[i]) H[i] = h;
    }
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, dx = H[y * S + ((x + 1) & (S - 1))] - H[y * S + ((x - 1) & (S - 1))], dy = H[((y + 1) & (S - 1)) * S + x] - H[((y - 1) & (S - 1)) * S + x];
    data[i * 4] = 127.5 - dx * 90; data[i * 4 + 1] = 127.5 - dy * 90; data[i * 4 + 2] = Math.min(1, H[i] * 0.8 + r() * 0.25) * 255; data[i * 4 + 3] = H[i] * 255;
  }
  return finish(data, S, aniso);
}

function finish(data, S, aniso) {
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}

// Lighting that is computed, not lit by real lights: street lamp pools, tunnel lights and the player's headlights.
const LIGHTS = /* glsl */`
uniform float uTime, uNight, uWet, uRain, uLamps;
uniform vec4 uHero;   // s, d, cos yaw, sin yaw
uniform vec2 uHeroK;  // travel direction, beam strength
uniform sampler2D uNoise, uGrain;
uniform vec3 uPortals;   // tunnel : entrée, sortie, |d| du mur
const vec3 SODIUM = vec3(1.0, 0.74, 0.34);
const vec3 LAMP = vec3(1.0, 0.80, 0.55), BEAM = vec3(1.0, 0.93, 0.80);
// pow() of a negative number is undefined and one NaN pixel blacks out the bloom, so squares are written out.
float sq(float x) { return x * x; }
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float lampPool(float s, float d) {
  float x = mod(s, ${LAMP_GAP}.0) - ${LAMP_GAP / 2}.0; vec3 q = vec3(x - ${LAMP_GAP}.0, x, x + ${LAMP_GAP}.0) / 9.5; q = exp(-q * q);
  float e = (abs(d) - 7.0) / 10.0;
  return (q.x + q.y + q.z) * exp(-e * e);
}
float heroBeam(float s, float d, float h) {
  vec2 r = vec2(s - uHero.x, d - uHero.y) * uHeroK.x;
  float f = r.x * uHero.z + r.y * uHero.w, x = r.y * uHero.z - r.x * uHero.w;
  if (f < 0.5) return 0.0;
  float w = 0.75 + f * 0.13, l = (x + 0.62) / w, m = (x - 0.62) / w;
  float beam = exp(-l * l) + exp(-m * m), spill = 0.22 * exp(-sq(x / (1.6 + f * 0.45)));
  float cut = 1.0 - 0.8 * smoothstep(0.5, 1.5, h);
  return uHeroK.y * (beam * smoothstep(2.0, 11.0, f) * (h > 0.05 ? 0.4 : 1.0) + spill * smoothstep(1.5, 9.0, f)) * exp(-f / 34.0) * cut;
}
vec3 streetLight(float s, float flatD, float d, float h, float roof) {
  // Tunnel : une ligne de projecteurs à 4,1 m sur chaque mur extérieur, en éventails sur le béton.
  float r = length(vec2(uPortals.z - abs(d), h - 4.1)), tunnel = roof * (1.0 - 0.75 * exp(-r * 0.5) * (0.5 + 0.5 * cos(s * 1.5708))) / (0.75 + 0.42 * r);
  return LAMP * lampPool(s, flatD) * uLamps * (1.0 - roof) * 2.6 + SODIUM * tunnel * (2.9 - 1.1 * uNight) + BEAM * heroBeam(s, d, h) * 5.0;
}`;

const VERT_DECL = 'varying vec4 vRd;\n';

function patch(material, uniforms, { vertPars, vert, fragPars, map, rough, normal, emissive, ambient, end }) {
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERT_DECL}${vertPars}`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${vert}`);
    const F = [['#include <common>', LIGHTS + VERT_DECL + fragPars], ['#include <map_fragment>', map], ['#include <roughnessmap_fragment>', rough], ['#include <normal_fragment_maps>', normal],
      ['#include <emissivemap_fragment>', emissive], ['#include <lights_fragment_end>', ambient], ['#include <dithering_fragment>', end]];
    for (const [at, code] of F) sh.fragmentShader = sh.fragmentShader.replace(at, `${at}\n${code}`);
  };
  return material;
}

/** Asphalt and markings. aRd = (s, d on the plain cross section, lanes width, s inside the chunk), aEx = (metres to the next zebra, metres to the give-way line, bridge, roof), aB = metres by which the lanes move out around an island. */
function asphalt(uniforms) {
  return patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), uniforms, {
    vertPars: 'attribute vec4 aRd, aEx; attribute vec2 aT; attribute float aB; varying float vOut; varying vec4 vEx; varying vec3 vT, vB;',
    vert: 'vRd = aRd; vEx = aEx; vOut = aB; vT = (viewMatrix * vec4(aT.x, 0.0, aT.y, 0.0)).xyz; vB = (viewMatrix * vec4(-aT.y, 0.0, aT.x, 0.0)).xyz;',
    fragPars: /* glsl */`
varying vec4 vEx; varying vec3 vT, vB; varying float vOut;
// Box filtered shapes: exact coverage of a line inside the pixel footprint fw, so lines stay crisp and never flicker.
float band(float x, float hw, float fw) { fw = max(fw, 1e-4); return clamp((min(x + fw * 0.5, hw) - max(x - fw * 0.5, -hw)) / fw, 0.0, 1.0); }
float dashI(float x, float P, float L) { return floor(x / P) * L + min(mod(x, P), L); }
float dash(float x, float P, float L, float fw) { fw = max(fw, 1e-3); return clamp((dashI(x + fw * 0.5, P, L) - dashI(x - fw * 0.5, P, L)) / fw, 0.0, 1.0); }
vec2 ripples(vec2 p) {
  vec2 sum = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    vec2 q = p * (k == 0 ? 2.6 : 3.7) + float(k) * 17.3, c = floor(q); float h = hash(c + float(k) * 5.0), t = fract(uTime * 1.5 + h);
    vec2 r = fract(q) - 0.5 - (vec2(hash(c + 3.1), hash(c + 7.7)) - 0.5) * 0.4; float l = length(r) + 1e-4;
    sum += (r / l) * sin((l - t * 0.5) * 42.0) * smoothstep(0.09, 0.0, abs(l - t * 0.5)) * (1.0 - t);
  }
  return sum;
}`,
    map: /* glsl */`
float s = vRd.x, d = vRd.y, ad = abs(d), W = vRd.z, sl = vRd.w, real = d + sign(d) * vOut;
float ox = ad - ${EDGE};                                 // metres from the inner edge line
float fd = fwidth(ad), fs = fwidth(sl), view = length(vViewPosition);
float lane = clamp(floor(ox / ${LW}), -1.0, 9.0), lx = ox - (lane + 0.5) * ${LW};
float shoulder = max(step(ox, 0.0), step(W, ox));
vec4 nA = texture2D(uNoise, vec2(s / 31.0, d / 17.0)), nB = texture2D(uNoise, vec2(s / 7.3, d / 5.1)), nL = texture2D(uNoise, vec2(s / 410.0, d / 90.0));
vec4 grain = texture2D(uGrain, vec2(sl / 2.0, d / 2.0)), grain2 = texture2D(uGrain, vec2(sl / 0.8, d / 0.83 + 0.37));
float near = 1.0 - smoothstep(10.0, 45.0, view);

// Resurfaced sections, each with its own age, with a joint where they meet.
float carr = sign(d) + 2.0, sec = floor(s / 370.0 + 0.3 * carr), sx = fract(s / 370.0 + 0.3 * carr) * 370.0;
float age = hash(vec2(sec, carr));
vec3 base = mix(vec3(0.052, 0.054, 0.060), vec3(0.128, 0.122, 0.114), age * age * 0.75 + 0.1);
base *= 0.72 + 0.56 * nL.r; base *= 0.80 + 0.40 * nA.r; base *= 0.88 + 0.24 * nB.g;
base *= mix(1.0, 0.45 + 1.1 * mix(grain.b, grain2.b, 0.4 * near), 0.75);
// Lane-wide patches and tar-sealed cracks.
float cell = floor(s / 23.0), ch = hash(vec2(cell, lane + 13.0 * carr)), px = fract(s / 23.0) * 23.0;
float isPatch = step(0.90, ch) * (1.0 - shoulder), pl = 4.0 + 17.0 * fract(ch * 91.7);
float patchIn = band(px - pl * 0.5, pl * 0.5, fs) * band(lx, 1.62, fd) * isPatch;
float seal = (band(px - pl * 0.5, pl * 0.5 + 0.06, fs) * band(lx, 1.68, fd) * isPatch - patchIn);
base *= mix(1.0, 0.62 + 0.5 * fract(ch * 37.1), patchIn);
float crack = texture2D(uNoise, vec2(s / 13.0, d / 8.5)).b * smoothstep(0.58, 0.72, nL.g + 0.25 * age) * (1.0 - smoothstep(60.0, 160.0, view));
base *= 1.0 - 0.55 * max(seal, max(crack * 0.55, band(sx - 0.05, 0.05, fs)));
// Tyre tracks: two polished darker bands per lane, an oil line between them, a few skid marks.
float tr = exp(-sq((abs(lx) - 0.86) / 0.30)) * (1.0 - shoulder), oil = exp(-sq(lx / 0.24)) * (1.0 - shoulder);
base *= 1.0 - 0.24 * tr * (0.6 + 0.8 * nA.g) - 0.26 * oil * smoothstep(0.35, 0.75, nA.r + 0.2 * nB.r);
float spot = smoothstep(0.66, 0.74, nB.a) * smoothstep(0.55, 0.65, nA.g) * (1.0 - shoulder); base *= 1.0 - 0.35 * spot;
float skid = step(0.94, fract(ch * 53.3)) * exp(-sq((abs(lx + (ch - 0.96) * 9.0) - 0.80) / 0.10)) * smoothstep(0.0, 5.0, px) * smoothstep(20.0, 12.0, px);
base *= 1.0 - 0.55 * skid * (1.0 - shoulder);
// La bande de stationnement est en pavés de béton ; la poussière et le sable s'amassent le long des bordures.
float park = clamp((ox - W - 0.16) / max(fd, 1e-3) + 0.5, 0.0, 1.0) * step(vEx.z, 0.5) * step(vEx.w, 0.01);
vec2 pv = vec2(sl / 0.22, (ox - W) / 0.11); pv.x += 0.5 * mod(floor(pv.y), 2.0); vec2 pg = abs(fract(pv) - 0.5);
float pave = mix(0.92, 1.0 - 0.45 * step(0.44, max(pg.x, pg.y)), near) * (0.86 + 0.28 * mix(0.5, hash(floor(pv)), near));
base = mix(base, vec3(0.215, 0.195, 0.170) * pave * (0.72 + 0.5 * nA.r) * (0.85 + 0.3 * nB.g), park);
vec3 sand = vec3(0.33, 0.26, 0.17);
float drift = smoothstep(0.50, 0.85, nA.g + 0.50 * smoothstep(W + 0.9, W + 2.2, ox) + 0.40 * smoothstep(-0.1, -0.6, ox) - 0.22);
base = mix(base, sand * (0.6 + 0.5 * grain.b), 0.08 * shoulder + 0.55 * drift * shoulder);
// Expansion joints on bridges, drain grates along the pavement.
base *= 1.0 - 0.8 * step(0.5, vEx.z) * band(mod(sl, 40.0) - 20.0, 0.13, fs);

// ---- markings ----
// Tout est blanc : rives continues, axe en tirets de 3 m, passages piétons, cédez-le-passage en gros tirets.
float ring = step(2.8, vOut);
float white = max(band(ox - 0.02, 0.075, fd), band(ox - W, 0.075, fd));
float k = floor(ox / ${LW} + 0.5), left = W - k * ${LW}, line = step(0.5, k) * step(1.7, left);
float zu = abs(vEx.x), zone = 1.0 - smoothstep(2.4, 2.5, zu);
white = max(white, line * band(ox - k * ${LW}, 0.06, fd) * dash(sl, 12.5, 3.0, fs) * (1.0 - ring)) * (1.0 - zone);
float inLane = step(0.3, ox) * step(ox, W - 0.3);
white = max(white, band(vEx.x, 1.5, fs) * dash(ox - 0.3, 1.0, 0.5, fd) * inLane);
white = max(white, band(vEx.y, 0.25, fs) * dash(ox - 0.3, 1.0, 0.5, fd) * inLane);
// Worn paint: thinner in the tyre tracks and where the noise says so.
float wear = 0.90 - 0.55 * smoothstep(0.48, 0.80, nB.a * 0.6 + grain.b * 0.35 + 0.2 * age);
white *= wear;
base = mix(base, vec3(0.72, 0.71, 0.67), white);
float paint = white;

// ---- water ----
float roof = vEx.w, wet = uWet * (1.0 - 0.8 * roof);
float pud = nA.r * 0.62 + texture2D(uNoise, vec2(s / 88.0, d / 37.0)).g * 0.42 + 0.05 * tr + 0.05 * shoulder;
pud = smoothstep(0.545, 0.60, pud - (1.0 - wet) * 0.35) * wet;
base *= mix(1.0, 0.50, wet * (1.0 - 0.9 * paint)); base *= 1.0 - 0.25 * pud;
diffuseColor.rgb = base;`,
    rough: /* glsl */`
roughnessFactor = mix(0.90 - 0.14 * tr - 0.2 * max(seal, crack) - 0.25 * paint, 0.36, wet * 0.9);
roughnessFactor = mix(roughnessFactor, 0.10, pud);`,
    normal: /* glsl */`
vec2 bump = (grain.rg - 0.5) * 0.8 * near * mix(1.0, 0.25, wet) * (1.0 - pud) + (nB.rg - 0.5) * 0.02;
if (uRain > 0.01 && view < 45.0) bump += ripples(vec2(sl, d)) * 0.16 * uRain * (1.0 - roof) * (0.35 + 0.65 * pud) * (1.0 - smoothstep(15.0, 45.0, view));
vec3 T = normalize(vT), B = normalize(vB), flatN = normal;
normal = normalize(normal + T * bump.x + B * bump.y);`,
    emissive: /* glsl */`
vec3 V = normalize(vViewPosition);
totalEmissiveRadiance += diffuseColor.rgb * streetLight(s, d, real, 0.0, roof);
// Street lamps mirrored in the road: follow the reflected ray up to lamp height and look how near it passes a lamp.
if (uLamps > 0.01) {
  vec3 R = reflect(-V, normalize(flatN + T * bump.x * 0.3 + B * bump.y * 0.3)); float up = max(dot(R, flatN), 0.006), len = ${LAMP_H.toFixed(1)} / up;
  float hd = d + dot(R, B) * len, hs = s + dot(R, T) * len, soft = mix(0.20, 0.024, max(wet * 0.7, pud));
  float wd = 0.35 + len * soft * 0.10, ws = 1.5 + len * soft * 0.22 / up, x = mod(hs, ${LAMP_GAP}.0) - ${LAMP_GAP / 2}.0;
  float gs = mix(exp(-x * x / (ws * ws)), 0.55, smoothstep(12.0, 45.0, ws)), dd = (abs(hd) - ${LAMP_D}) / wd;
  float fres = 0.04 + 0.96 * pow(1.0 - clamp(dot(V, flatN), 0.0, 1.0), 5.0);
  totalEmissiveRadiance += LAMP * uLamps * (1.0 - roof) * gs * exp(-dd * dd) * fres * mix(0.12, 4.2, max(wet * 0.6, pud)) * exp(-len * 0.0012);
}`,
    ambient: 'reflectedLight.indirectDiffuse *= 1.0 - 0.72 * roof; reflectedLight.indirectSpecular *= 1.0 - 0.85 * roof;',
    end: /* glsl */`
float peak = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)); gl_FragColor.rgb *= peak > 0.9 ? (0.9 + 0.9 * (1.0 - exp(-(peak - 0.9) / 0.9))) / peak : 1.0;
float graze = pow(1.0 - clamp(dot(V, flatN), 0.0, 1.0), 3.0);
float refl = max(wet * (0.38 + 0.12 * tr) * (1.0 - 0.75 * paint), pud * 0.92 * (1.0 - 0.45 * paint)) * mix(0.30, 1.0, graze);
gl_FragColor.a = 1.0 - clamp(max(refl, (0.05 + 0.09 * uNight) * graze * (1.0 + tr)), 0.0, 0.95);`,
  });
}

/** Barriers, walls, masts, plants in the median. aSD = (s, d, h, roof), aM = surface code (MAT in road-build.js). */
function furniture(uniforms) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  m.shadowSide = THREE.DoubleSide;
  return patch(m, uniforms, {
    vertPars: 'attribute vec4 aSD; attribute float aM; varying float vM; varying vec3 vWN;',
    vert: 'vRd = aSD; vM = aM; vWN = normal;',
    fragPars: 'uniform sampler2D uMural;\nvarying float vM; varying vec3 vWN;\nbool is(float m) { return abs(vM - m) < 0.5; }\nfloat joint(float x, float P, float w, float fw) { float q = abs(mod(x + P * 0.5, P) - P * 0.5); return (1.0 - smoothstep(w, w + max(fw, 0.004), q)) * min(1.0, 2.0 * w / max(fw, 1e-4)); }',
    map: /* glsl */`
float s = vRd.x, d = vRd.y, h = vRd.z, roof = vRd.w, view = length(vViewPosition), fs = fwidth(s), fh = fwidth(h), shine = 0.0;
float across = abs(vWN.y) > 0.7 ? d : h;                // second pattern axis: along the face
vec4 nA = texture2D(uNoise, vec2(s / 9.0, across / 3.0 + d * 0.13)), nB = texture2D(uNoise, vec2(s / 1.7, across / 1.3)), nS = texture2D(uNoise, vec2(s / 2.2, across / 16.0));
vec3 c = diffuseColor.rgb, glow = vec3(0.0);
if (is(0.0)) {                                          // cast concrete: joints, rain streaks, dirt near the road
  c *= 0.72 + 0.40 * nA.r + 0.16 * nB.a; c *= 0.86 + 0.28 * nS.g;
  c *= 1.0 - 0.5 * joint(s, 6.25, 0.02, fs);
  c = mix(c, c * vec3(0.50, 0.46, 0.40), smoothstep(0.45, 0.0, h) * step(-0.05, h) * (0.45 + 0.5 * nA.g));
} else if (is(5.0)) {                                   // clipped hedge with flowers
  float leaf = texture2D(uNoise, vec2(s / 1.7, (h * 1.3 + abs(d) * 1.2) / 1.6)).a, deep = texture2D(uNoise, vec2(s / 4.1, (h + abs(d)) / 3.7)).a;
  c *= 0.30 + 1.3 * smoothstep(0.25, 0.75, leaf * 0.65 + deep * 0.35);
  float zone = smoothstep(0.47, 0.60, texture2D(uNoise, vec2(s / 120.0, 0.3)).r), fl = smoothstep(0.60, 0.66, texture2D(uNoise, vec2(s / 1.3, (h - d * 0.6) / 1.1)).a) * zone * step(0.3, vWN.y + 0.4);
  c = mix(c, mix(vec3(0.62, 0.04, 0.24), vec3(0.75, 0.70, 0.66), step(0.5, hash(vec2(floor(s / 60.0), 2.0)))), fl * 0.85);
} else if (is(3.0)) {                                   // béton projeté du tunnel : grain, coulures, taches noires
  float drip = texture2D(uNoise, vec2(s / 3.1, h / 38.0)).g, stain = texture2D(uNoise, vec2(s / 27.0, h / 11.0)).r;
  c *= 0.74 + 0.5 * nB.a; c *= 0.62 + 0.72 * drip;
  c *= 1.0 - 0.5 * smoothstep(0.42, 0.72, stain * 0.65 + drip * 0.4); c *= 1.0 - 0.45 * joint(s, 7.0, 0.03, fs);
  c = mix(c, c * 0.45, smoothstep(0.9, 0.0, h));
} else if (is(9.0)) {                                   // retaining wall panels with a ribbed frame
  float px = mod(s + floor(h / 1.5) * 0.75, 1.5);
  c *= 0.80 + 0.30 * nA.r; c *= 0.80 + 0.35 * nS.g; c *= 0.92 + 0.12 * hash(vec2(floor((s + floor(h / 1.5) * 0.75) / 1.5), floor(h / 1.5)));
  c *= 1.0 - 0.5 * max(joint(s + floor(h / 1.5) * 0.75, 1.5, 0.02, fs), joint(h, 1.5, 0.02, fh));
  c *= 1.0 - 0.14 * step(0.2, px) * step(px, 1.3) * step(0.5, fract(h * 4.0)) * (1.0 - smoothstep(20.0, 60.0, view));
} else if (is(11.0)) {                                  // dalles de trottoir, usées et ensablées
  vec2 g = vec2(s, d) / 0.5; float tone = hash(floor(g) + 3.0);
  c *= (0.80 + 0.22 * mix(0.5, tone, 1.0 - smoothstep(15.0, 60.0, view))) * (0.78 + 0.40 * nA.r) * (0.88 + 0.24 * nB.a);
  c *= 1.0 - 0.38 * max(joint(s, 0.5, 0.008, fs), joint(d, 0.5, 0.008, fwidth(d)));
  c = mix(c, vec3(0.42, 0.33, 0.21), smoothstep(0.50, 0.72, nA.g) * 0.5);
} else if (is(12.0)) {                                  // bordure peinte, noir et blanc, tous les mètres
  float sw = fract(s / 2.0), f2 = max(fs / 2.0, 1e-4), bw = clamp((0.25 - abs(sw - 0.5)) / f2 + 0.5, 0.0, 1.0);
  c = mix(vec3(0.030), vec3(0.70, 0.69, 0.65), mix(bw, 0.5, smoothstep(0.4, 1.2, f2))) * (0.80 + 0.3 * nB.a);
  c = mix(c, vec3(0.36, 0.30, 0.22), smoothstep(0.55, 0.75, nA.g) * 0.35);
} else if (is(14.0) || is(15.0)) {                      // fresque des murs, frise du fronton ; tesselles de 5 cm en bas du mur et sur la frise
  bool wall = is(14.0); float seen = s < 0.5 * (uPortals.x + uPortals.y) ? 1.0 : -1.0; vec2 p = wall ? vec2(s < 0.5 * (uPortals.x + uPortals.y) ? uPortals.x - s : s - uPortals.y, h - ${MURAL.BASE.toFixed(2)}) : vec2(d * seen, h - 4.4);
  vec2 size = wall ? vec2(${MURAL.L.toFixed(1)}, ${MURAL.H.toFixed(1)}) : vec2(${MURAL.TOUR.toFixed(1)}, ${MURAL.FRISE.toFixed(1)});
  float rowH = wall ? 0.390625 : 0.21875, row0 = wall ? (d < 0.0 ? 0.609375 : 0.21875) : 0.0;        // lignes de l'image, voir road-mural.js
  vec2 k = vec2(1.0, rowH) / size, gx = dFdx(p) * k, gy = dFdy(p) * k, id = floor(p / 0.05), q = abs(fract(p / 0.05) - 0.5);
  bool sign1 = wall && p.y < 0.6 && p.x > ${MURAL.SIGNE[0].toFixed(3)} && p.x < ${MURAL.SIGNE[1].toFixed(3)}; if (sign1 && d * seen < 0.0) p.x = ${(MURAL.SIGNE[0] + MURAL.SIGNE[1]).toFixed(3)} - p.x;      // la signature se lit à l'endroit sur les quatre murs
  float tess = (wall ? step(p.y, 0.65) * (sign1 ? 0.0 : 1.0) : 1.0) * (1.0 - smoothstep(0.012, 0.035, max(length(fwidth(p)), 0.0)));
  p = mix(p, (id + 0.5) * 0.05, step(0.01, tess)); p.y = clamp(p.y, 0.03, size.y - 0.03);
  c = textureGrad(uMural, vec2(p.x * k.x, row0 + p.y * k.y), gx, gy).rgb;
  c *= mix(1.0, (0.78 + 0.44 * hash(id)) * (1.0 - 0.6 * smoothstep(0.38, 0.47, max(q.x, q.y))), tess);
  c *= (0.80 + 0.26 * nA.r) * (0.90 + 0.2 * nS.g);
  if (wall) { c *= 1.0 - 0.22 * joint(s, 1.5, 0.012, fs); c = mix(c, vec3(0.30, 0.25, 0.19), smoothstep(0.60, 0.78, nB.a * 0.55 + nA.g * 0.5) * 0.30); }
} else if (is(10.0)) {
  c = mix(vec3(0.02), vec3(0.85, 0.52, 0.02), step(0.5, fract((abs(d) + h) * 2.2)));
} else if (is(1.0)) c *= 0.8 + 0.3 * nA.r;
c *= mix(1.0, 0.68, uWet * (1.0 - roof) * (is(1.0) || is(8.0) ? 0.3 : 1.0));
if (is(2.0)) glow = LAMP * uLamps * 9.0 * step(vWN.y, -0.5);
if (is(6.0)) glow = diffuseColor.rgb * 7.0;
if (is(7.0)) glow = vec3(0.04, 0.32, 1.0) * uLamps * (2.2 + 0.6 * sin(s * 0.09 - uTime * 0.7));
if (is(4.0)) glow = diffuseColor.rgb * (heroBeam(s, d, 0.3) * 14.0 + uNight * 0.35);
diffuseColor.rgb = c;`,
    rough: 'if (is(1.0)) { roughnessFactor = 0.48; } else if (is(3.0)) { roughnessFactor = 0.95; } else if (is(8.0)) roughnessFactor = 0.4;',
    normal: 'if (is(5.0)) normal = normalize(normal + (texture2D(uNoise, vec2(s / 0.8, (h + d) / 0.7)).rga - 0.5) * 1.6);',
    emissive: 'totalEmissiveRadiance += glow + diffuseColor.rgb * streetLight(s, d, d, h, roof) * 0.7 * (is(5.0) || is(13.0) ? 0.6 : 1.0) * step(-0.6, h) * (1.0 - 0.85 * smoothstep(3.0, 9.0, h));',
    ambient: 'reflectedLight.indirectDiffuse *= 1.0 - 0.72 * roof; reflectedLight.indirectSpecular *= 1.0 - 0.85 * roof;',
    end: 'gl_FragColor.a = 1.0 - max(shine, is(0.0) ? 0.10 * uWet : 0.0);',
  });
}

/** Soft additive glow around each lamp. Grows with distance so far lamps still read as lights. */
function halo(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
attribute vec2 aC; varying vec2 vC; varying float vK; uniform float uRain, uWet;
void main() {
  vec4 p = modelViewMatrix * vec4(position, 1.0); float z = length(p.xyz);
  p.xyz *= 1.0 - 0.8 / z;                                 // in front of the lamp head
  p.xy += aC * (1.1 + z * 0.0065) * (1.0 + 0.5 * uRain); vC = aC;
  vK = exp(-z * 0.00075) * (1.0 + 0.4 * uRain); gl_Position = projectionMatrix * p;
}`,
    fragmentShader: /* glsl */`
varying vec2 vC; varying float vK; uniform float uLamps;
void main() { float r = length(vC), g = max(0.0, 1.0 - r); gl_FragColor = vec4(vec3(1.0, 0.80, 0.55) * uLamps * vK * (0.45 * g * g * g + 6.0 * exp(-r * r * 90.0)), 1.0); }`,
  });
}

export function createMaterials(ctx) {
  const aniso = ctx.renderer.capabilities.getMaxAnisotropy(), U = ctx.uniforms;
  const uniforms = {
    uTime: U.uTime, uNight: U.uNight, uWet: U.uWet, uRain: U.uRain,
    uLamps: { value: 0 }, uHero: { value: new THREE.Vector4(0, 0, 1, 0) }, uHeroK: { value: new THREE.Vector2(1, 0) },
    uMural: { value: muralTexture(aniso) }, uPortals: { value: new THREE.Vector3(-1e4, -1e4, 13.3) },
    uNoise: { value: noiseTexture(aniso) }, uGrain: { value: grainTexture(aniso) },
  };
  return { uniforms, asphalt: asphalt(uniforms), furniture: furniture(uniforms), halo: halo(uniforms) };
}
