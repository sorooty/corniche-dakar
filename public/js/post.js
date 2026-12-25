// Post processing. HDR scene (MSAA) → ambient occlusion + screen-space reflections (half size) → composite → bloom and light shafts → final:
// motion blur, lens drops, grade, tone map.
// Alpha of the HDR target: 1 plain, 1 - r = reflectivity r, 1..2 = share of the pixel that moves with the camera (2 = hero car, no motion blur).
import * as THREE from 'three';
import { smooth } from './core.js';
import { SKY_GLSL, skyUniforms } from './sky.js';

const MAX_PIXELS = 3.4e6;              // the scene is rendered at most this large; the final pass scales up
const MIPS = 6;
const { HalfFloatType, UnsignedByteType } = THREE;

const COMMON = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D tDepth;
uniform vec2 uNF; uniform vec4 uProj;            // near/far, (P00, P11, P20, P21)
float viewZ(float d) { return uNF.x * uNF.y / (d * (uNF.y - uNF.x) - uNF.y); }     // negative in front
vec3 viewPos(vec2 uv, float d) { float z = viewZ(d); return vec3(((uv * 2.0 - 1.0) + uProj.zw) / uProj.xy * -z, z); }
vec2 toUv(vec3 p) { return (p.xy * uProj.xy / -p.z - uProj.zw) * 0.5 + 0.5; }
// NaN and Inf from any material end here (bit test: fast-math compilers drop isnan). One bad pixel would otherwise fill the bloom.
bool bad(vec4 c) { return any(equal(floatBitsToUint(c) & 0x7f800000u, uvec4(0x7f800000u))); }
vec4 clean(vec4 c) { return bad(c) ? vec4(0.0, 0.0, 0.0, 1.0) : clamp(c, 0.0, 400.0); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

// Reflections and occlusion. Out: rgb reflected light, a = occlusion.
const TRACE = /* glsl */`
${COMMON}
${SKY_GLSL}
uniform sampler2D tScene;
uniform mat3 uViewInv;                           // view → world rotation
uniform vec3 uRoadN;                             // road normal in view space
uniform vec2 uTexel;
vec3 normalAt(vec2 uv, vec3 p, float d) {
  // One-sided differences towards the neighbour that lies on the same surface.
  vec2 x = vec2(uTexel.x, 0.0), y = vec2(0.0, uTexel.y);
  float l = textureLod(tDepth, uv - x, 0.0).r, r = textureLod(tDepth, uv + x, 0.0).r, b = textureLod(tDepth, uv - y, 0.0).r, t = textureLod(tDepth, uv + y, 0.0).r;
  vec3 dx = abs(l - d) < abs(r - d) ? p - viewPos(uv - x, l) : viewPos(uv + x, r) - p;
  vec3 dy = abs(b - d) < abs(t - d) ? p - viewPos(uv - y, b) : viewPos(uv + y, t) - p;
  return normalize(cross(dx, dy));
}
void main() {
  float d = textureLod(tDepth, vUv, 0.0).r;
  if (d >= 1.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec3 p = viewPos(vUv, d);
  float a = textureLod(tScene, vUv, 0.0).a, noise = ign(gl_FragCoord.xy), ao = 1.0;
  vec3 n = normalAt(vUv, p, d);
  if (dot(n, uRoadN) > 0.93) n = uRoadN;         // the road and all flat ground: exact, no depth noise
  #ifdef AO
  if (-p.z < 90.0) {
    float occ = 0.0, R = 0.9 + -p.z * 0.012, px = R * uProj.y * 0.5 / -p.z;
    for (int i = 0; i < 8; i++) {
      float an = (float(i) + noise) * 2.39996, r = sqrt((float(i) + 0.5) / 8.0);
      vec2 uv = vUv + vec2(cos(an) * uProj.x / uProj.y, sin(an)) * r * min(px, 0.16);
      vec3 v = viewPos(uv, textureLod(tDepth, uv, 0.0).r) - p;
      float l2 = dot(v, v);
      occ += max(0.0, dot(v, n) / sqrt(l2 + 1e-4) - 0.12) * smoothstep(R * R * 2.0, 0.0, l2);
    }
    ao = 1.0 - clamp(occ / 8.0 * 2.1, 0.0, 0.85) * smoothstep(90.0, 50.0, -p.z);
  }
  #endif
  vec3 col = vec3(0.0);
  #ifdef STEPS
  if (a < 0.985) {
    vec3 v = normalize(p), rd = reflect(v, n);
    vec3 w = uViewInv * rd; w.y = max(w.y, 0.015);
    col = min(skyColor(normalize(w)).rgb, vec3(2.4));
    // March with equal steps on the screen: interpolate 1/z between start and end.
    float len = rd.z > 0.0 ? min(4000.0, (-p.z - 0.5) / rd.z) : 4000.0;
    vec3 e = p + rd * len;
    vec2 u0 = vUv, u1 = toUv(e), du = u1 - u0;
    // stop at the screen border
    vec2 lim = mix(u0, (step(0.0, du) - u0) / (abs(du) + 1e-6) * sign(du + 1e-9), 1.0);
    float cut = clamp(min(lim.x, lim.y), 0.0, 1.0);
    float i0 = 1.0 / p.z, i1 = 1.0 / e.z, prev = 0.0, hit = -1.0, zp = p.z;
    for (int i = 0; i < STEPS; i++) {
      float s = (float(i) + 0.35 + noise * 0.65) / float(STEPS); s = (i == STEPS - 1 ? 1.0 : s * s) * cut;     // the last step reaches the horizon
      float zr = 1.0 / mix(i0, i1, s), zs = viewZ(textureLod(tDepth, u0 + du * s, 0.0).r), gap = zs - zr;
      // a hit lies between the last ray depth and this one (plus some thickness), else the ray passes behind the object
      if (gap > 0.02 - zr * 0.0005 && gap < 0.8 - zr * 0.03 + abs(zp - zr) * 1.3) { hit = s; break; }
      prev = s; zp = zr;
    }
    if (hit > 0.0) {
      for (int i = 0; i < 5; i++) {
        float m = 0.5 * (prev + hit), zr = 1.0 / mix(i0, i1, m);
        if (viewZ(textureLod(tDepth, u0 + du * m, 0.0).r) > zr) hit = m; else prev = m;
      }
      vec2 uv = u0 + du * hit, edge = smoothstep(vec2(0.0), vec2(0.06, 0.03), uv) * smoothstep(vec2(1.0), vec2(0.94, 0.97), uv);
      col = mix(col, min(clean(textureLod(tScene, uv, 0.0)).rgb, vec3(12.0)), edge.x * edge.y);
    }
  }
  #endif
  gl_FragColor = clean(vec4(col, ao));
}`;

// Vertical smear of the reflections: rough wet asphalt stretches every light into a long streak.
const SMEAR = /* glsl */`
${COMMON}
uniform sampler2D tTrace, tScene;
uniform vec2 uTexel; uniform float uWet;
// Ordered 4x4 jitter: the 4x4 box in the composite pass averages it out exactly, where other noise leaves stripes.
float bayer(ivec2 q) { int e = q.x ^ q.y; return (float((e & 1) << 3 | (q.y & 1) << 2 | (e & 2) | (q.y >> 1 & 1)) + 0.5) / 16.0; }
void main() {
  float a = textureLod(tScene, vUv, 0.0).a, z = -viewZ(textureLod(tDepth, vUv, 0.0).r);
  vec4 here = textureLod(tTrace, vUv, 0.0);
  float ao = 0.0, aw = 0.0;
  for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {          // box over the noise pattern, only on the same surface
    vec2 uv = vUv + vec2(x, y) * uTexel;
    float w = step(abs(-viewZ(textureLod(tDepth, uv, 0.0).r) - z), 0.25 + z * 0.04);
    ao += textureLod(tTrace, uv, 0.0).a * w; aw += w;
  }
  vec3 sum = here.rgb; float ws = 1.0;
  if (a < 0.985) {
    float reach = mix(0.036, 0.14, uWet) * clamp(1.3 - z * 0.006, 0.35, 1.0), j = bayer(ivec2(gl_FragCoord.xy)) - 0.5;
    // Lights win over the dark around them, or a thin tail bar averages away. Weaker right in front of the lens, where water reflects least.
    float boost = 5.0 * uWet * smoothstep(0.0, 0.24, vUv.y);
    sum = vec3(0.0); ws = 0.0;
    for (int i = -16; i <= 16; i++) {
      float t = (float(i) + j) / 16.0;
      // gathers further from below: a streak then climbs from its mirror point to the foot of the lamp or bumper above it
      vec2 uv = vec2(vUv.x + (fract(float(i) * 0.618) - 0.5) * reach * 0.03, 1.0 - abs(1.0 - abs(vUv.y + t * reach * (t < 0.0 ? 1.7 : 0.8))));      // mirrored at the borders
      float w = exp(-t * t * 4.5) * step(textureLod(tScene, uv, 0.0).a, 0.99);
      vec3 l = textureLod(tTrace, uv, 0.0).rgb;
      w *= 1.0 + boost * min(max(l.r, max(l.g, l.b)), 5.0);
      sum += l * w; ws += w;
    }
    if (ws < 0.01) { sum = here.rgb; ws = 1.0; }
  }
  gl_FragColor = vec4(sum / ws, ao / max(aw, 1.0));
}`;

// Reflections, occlusion and blowing sand onto the scene. Alpha out: share that moves with the camera.
const COMPOSITE = /* glsl */`
${COMMON}
uniform sampler2D tScene, tTrace, tNoise; uniform vec2 uTexel;
uniform mat3 uViewInv;
uniform vec3 uRoadN, uSand, uDrift;              // uDrift: xz = offset of the noise in metres, y = road height below the camera
uniform float uDust;
void main() {
  vec4 c = textureLod(tScene, vUv, 0.0);
  for (int i = 0; i < 4 && bad(c); i++) c = textureLod(tScene, vUv + uTexel * vec2(i & 1, i >> 1) * 1.5 - uTexel * 0.75, 0.0);      // heal from a neighbour
  c = clean(c);
  #ifdef TRACED
  vec2 q = (floor(vUv / uTexel - 0.5) + 1.0) * uTexel;       // texel corner: four bilinear taps make an exact 4x4 box
  vec4 r = 0.25 * (textureLod(tTrace, q + uTexel * vec2(-1.0, -1.0), 0.0) + textureLod(tTrace, q + uTexel * vec2(1.0, -1.0), 0.0) + textureLod(tTrace, q + uTexel * vec2(1.0, 1.0), 0.0) + textureLod(tTrace, q + uTexel * vec2(-1.0, 1.0), 0.0));
  c.rgb *= mix(vec3(1.0), vec3(r.a), clamp(1.0 - dot(c.rgb, vec3(0.12)), 0.3, 1.0));       // less occlusion on bright, directly lit pixels
  c.rgb = mix(c.rgb, r.rgb, clamp(1.0 - c.a, 0.0, 1.0));
  #endif
  #ifdef DUST
  float d = textureLod(tDepth, vUv, 0.0).r;
  if (d < 1.0) {
    vec3 p = viewPos(vUv, d); float h = dot(p, uRoadN) + uDrift.y, dist = -p.z;
    vec2 g = (uViewInv * p).xz + uDrift.xz, along = vec2(dot(g, vec2(0.88, 0.47)), dot(g, vec2(-0.47, 0.88)));
    float n = textureLod(tNoise, along * vec2(0.0011, 0.0085), 0.0).r * 0.6 + textureLod(tNoise, along * vec2(0.0036, 0.024) + 0.3, 0.0).r * 0.4;
    float low = exp(-max(h, 0.0) * 1.6) * smoothstep(-1.5, -0.2, h);
    c.rgb = mix(c.rgb, uSand, uDust * low * smoothstep(0.3, 0.95, n) * 0.07 * smoothstep(180.0, 40.0, dist) * (c.a > 1.4 ? 0.3 : 1.0));
  }
  #endif
  gl_FragColor = vec4(c.rgb, clamp(c.a - 1.0, 0.0, 1.0));
}`;

const DOWN = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uFirst;
vec3 s(vec2 o) { vec3 c = textureLod(tSrc, vUv + o * uTexel, 0.0).rgb; return uFirst > 0.5 ? min(c, vec3(30.0)) / (1.0 + max(c.r, max(c.g, c.b)) * 0.15) : c; }
void main() { gl_FragColor = vec4(s(vec2(0.0)) * 0.5 + (s(vec2(-1, -1)) + s(vec2(1, -1)) + s(vec2(-1, 1)) + s(vec2(1, 1))) * 0.125, 1.0); }`;
const UP = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uGain;
vec3 s(float x, float y) { return textureLod(tSrc, vUv + vec2(x, y) * uTexel, 0.0).rgb; }
void main() { gl_FragColor = vec4(((s(-1., 0.) + s(1., 0.) + s(0., -1.) + s(0., 1.)) * 2.0 + s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.) + s(0., 0.) * 4.0) / 16.0 * uGain, 1.0); }`;
// Light shafts: how much open sky lies between a pixel and the sun on the screen.
const SHAFTS = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tDepth; uniform vec2 uSunUv; uniform vec3 uTint; uniform float uAspect;
void main() {
  vec2 to = uSunUv - vUv; float l = length(to * vec2(uAspect, 1.0)), sum = 0.0;
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec2 st = to * min(1.0, 0.75 / max(l, 1e-3)) / 20.0;
  for (int i = 0; i < 20; i++) {
    vec2 uv = vUv + st * (float(i) + j), sp = (uv - uSunUv) * vec2(uAspect, 1.0);
    sum += step(1.0, textureLod(tDepth, uv, 0.0).r) * exp(-dot(sp, sp) * 14.0) * step(abs(uv.y - 0.5), 0.5) * step(abs(uv.x - 0.5), 0.5);
  }
  gl_FragColor = vec4(uTint * sum / 20.0 * exp(-l * 1.5), 1.0);
}`;

const FINAL = /* glsl */`
${COMMON}
uniform sampler2D tColor, tBloom;
uniform mat4 uReproject;                         // view space now → clip space one shutter time ago
uniform vec2 uSize;
uniform float uExposure, uBloom, uSat, uWarm, uTime, uDrops, uRush, uNightK, uBlur;
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
// Rain on the lens: drops that land, sit, then run down (or are blown outwards at speed). xy = refraction offset, z = rim light.
vec3 drops(vec2 uv, float n, float rate) {
  vec2 q = uv * vec2(uSize.x / uSize.y, 1.0) * n, id = floor(q), f = fract(q) - 0.5;
  float r0 = hash(id + n), t = uTime * rate * (0.6 + 0.8 * hash(id + 9.7)) + r0 * 7.0, life = fract(t);
  vec2 key = id + floor(t) * 13.7;
  if (hash(key) > uDrops * 0.26) return vec3(0.0);
  vec2 away = normalize(mix(vec2(0.12 * sin(life * 9.0), -1.0), (uv - 0.5) * vec2(1.6, 1.0) + vec2(0.0, -0.02), uRush));
  vec2 c = (vec2(hash(key + 1.1), hash(key + 2.3)) - 0.5) * 0.42 + away * life * life * 0.26;
  float R = (0.07 + 0.13 * hash(key + 4.1)) * sqrt(1.0 - life) * smoothstep(0.0, 0.03, life);
  vec2 e = f - c; float along = dot(e, away);
  e -= away * min(0.0, along) * 0.55 * smoothstep(0.1, 0.8, life);      // a tail behind the running drop
  float l = length(e) / max(R, 1e-3);
  if (l > 1.0) return vec3(0.0);
  float dome = smoothstep(1.0, 0.75, l);
  return vec3(-e / n * (1.0 + 1.8 * l * l) * dome, smoothstep(0.62, 0.92, l) * dome * (0.5 + 0.5 * e.y / R));
}
// Filmic curve per channel (after Uchimura): bright and saturated, soft shoulder, gentle toe.
vec3 film(vec3 x) {
  const float P = 1.0, a = 1.02, m = 0.24, l = 0.38, c = 1.22, b = 0.0;
  float l0 = (P - m) * l / a, S0 = m + l0, S1 = m + a * l0, C2 = a * P / (P - S1);
  vec3 w0 = 1.0 - smoothstep(vec3(0.0), vec3(m), x), w2 = step(vec3(m + l0), x), w1 = 1.0 - w0 - w2;
  return (m * pow(x / m, vec3(c)) + b) * w0 + (m + a * (x - m)) * w1 + (P - (P - S1) * exp(-C2 * (x - S0) / P)) * w2;
}
void main() {
  vec2 uv = vUv; float rim = 0.0;
  if (uDrops > 0.01) {
    vec3 o = drops(uv, 9.0, 0.16) + 0.6 * drops(uv + 7.1, 19.0, 0.12);
    o *= mix(0.12, 1.0, smoothstep(0.13, 0.27, abs(uv.x - 0.5)));      // the middle third, where the traffic is, stays nearly clear
    uv = clamp(uv + o.xy, 0.0, 1.0); rim = o.z;
  }
  vec4 c = textureLod(tColor, uv, 0.0);
  vec3 col = c.rgb;
  #ifdef BLUR
  if (uBlur > 0.0 && c.a < 0.9) {
    float d = textureLod(tDepth, uv, 0.0).r;
    vec4 q = uReproject * vec4(viewPos(uv, min(d, 0.99999)), 1.0);
    vec2 v = q.w > 0.01 ? uv - (q.xy / q.w * 0.5 + 0.5) : vec2(0.0), m = (uv - vec2(0.5, 0.52)) * vec2(1.25, 1.1);
    // calm around the car and the vanishing point, full strength towards the borders
    v *= uBlur * (1.0 - c.a) * smoothstep(0.02, 0.45, length(m));
    float l = length(v); v *= min(1.0, 0.022 / max(l, 1e-5));
    if (l * uSize.x > 1.0) {
      float j = ign(gl_FragCoord.xy) - 0.5, w = 1.0;
      for (int i = 0; i < BLUR; i++) {
        float t = (float(i) + 0.5 + j) / float(BLUR) - 0.5;
        vec4 s = textureLod(tColor, uv + v * t, 0.0); float k = 1.0 - s.a;       // the hero car never smears onto the road
        s.rgb = min(s.rgb, vec3(12.0)); col += s.rgb * k; w += k;
      }
      col /= w;
    }
  }
  #endif
  col += textureLod(tBloom, uv, 0.0).rgb * uBloom;
  col += rim * (0.10 + textureLod(tBloom, vUv + vec2(0.0, 0.25), 0.0).rgb * 0.05);
  col *= uExposure;
  // Grade: warm light, cool shade, richer colour in the middle of the range.
  float y = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col *= mix(vec3(1.0), mix(vec3(0.95, 0.99, 1.07), vec3(1.05, 1.0, 0.92), smoothstep(0.02, 0.7, y)), uWarm);
  col = max(vec3(0.0), mix(vec3(y), col, uSat));
  vec2 g = vUv - 0.5; col *= 1.0 - dot(g, g) * mix(0.42, 0.7, uNightK);
  // Very bright colours lose some hue, as film does, so lamps have white cores.
  float peak = max(col.r, max(col.g, col.b)); col = mix(col, vec3(peak), smoothstep(1.5, 9.0, peak) * 0.6);
  col = film(col);
  col = mix(col * 12.92, 1.055 * pow(max(col, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
  float r1 = ign(gl_FragCoord.xy), r2 = ign(gl_FragCoord.yx + 47.0);
  gl_FragColor = vec4(col + (r1 + r2 - 1.0) / 255.0, 1.0);
}`;

export function create(ctx) {
  const { renderer, scene, camera, bus, uniforms: U, look, route } = ctx;
  const gl = renderer.getContext();
  // Additive sprites must not touch alpha, or every glow in front of the road would switch off its reflections.
  const blend = gl.blendFuncSeparate.bind(gl);
  gl.blendFuncSeparate = (a, b, c, d) => (b === gl.ONE && c === gl.ONE && d === gl.ONE ? blend(a, b, gl.ZERO, gl.ONE) : blend(a, b, c, d));

  const cam2 = new THREE.Camera(), geo = new THREE.BufferGeometry(), stage = new THREE.Scene();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const tri = new THREE.Mesh(geo); tri.frustumCulled = false; stage.add(tri);
  const pass = (fragmentShader, uniforms, defines = {}, blending = THREE.NoBlending) => new THREE.ShaderMaterial({
    uniforms, defines, fragmentShader, blending, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  });
  const V = (v) => ({ value: v });
  const shared = { tDepth: V(null), uNF: V(new THREE.Vector2()), uProj: V(new THREE.Vector4()), uViewInv: V(new THREE.Matrix3()), uRoadN: V(new THREE.Vector3(0, 1, 0)), uTexel: V(new THREE.Vector2()), uWet: U.uWet, uTime: U.uTime };
  const m = {
    trace: pass(TRACE, { ...shared, ...skyUniforms, tScene: V(null) }),
    smear: pass(SMEAR, { ...shared, tScene: V(null), tTrace: V(null) }),
    comp: pass(COMPOSITE, { ...shared, tScene: V(null), tTrace: V(null), tNoise: V(ctx.noise), uSand: V(new THREE.Color()), uDrift: V(new THREE.Vector3()), uDust: U.uDust }),
    down: pass(DOWN, { tSrc: V(null), uTexel: V(new THREE.Vector2()), uFirst: V(0) }),
    up: pass(UP, { tSrc: V(null), uTexel: V(new THREE.Vector2()), uGain: V(1) }, {}, THREE.CustomBlending),
    shafts: pass(SHAFTS, { tDepth: shared.tDepth, uSunUv: V(new THREE.Vector2()), uTint: V(new THREE.Color()), uAspect: V(1) }, {}, THREE.CustomBlending),
    final: pass(FINAL, { ...shared, tColor: V(null), tBloom: V(null), uReproject: V(new THREE.Matrix4()), uSize: V(new THREE.Vector2()), uExposure: V(1), uBloom: V(0.1), uSat: V(1), uWarm: V(0), uDrops: V(0), uRush: V(0), uNightK: skyUniforms.uNightK, uBlur: V(1) }),
  };
  for (const k of ['up', 'shafts']) { m[k].blendSrc = m[k].blendDst = THREE.OneFactor; }

  let rt = {}, bloom = [], level = -1;
  const target = (w, h, o) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type: HalfFloatType, depthBuffer: false, ...o });
  function resize() {
    const s = renderer.getDrawingBufferSize(new THREE.Vector2()), k = Math.min(1, Math.sqrt(MAX_PIXELS / (s.x * s.y)));
    const w = Math.round(s.x * k), h = Math.round(s.y * k);
    if (rt.scene && rt.scene.width === w && rt.scene.height === h && level === ctx.quality.level) return;
    for (const t of [...Object.values(rt), ...bloom]) { t.depthTexture?.dispose(); t.dispose(); }
    level = ctx.quality.level;
    const hw = w >> 1, hh = h >> 1;
    rt = { scene: target(w, h, { depthBuffer: true, samples: [0, 2, 4][level], depthTexture: new THREE.DepthTexture(w, h) }), comp: target(w, h) };
    if (level > 0) { rt.trace = target(hw, hh); rt.smear = target(hw, hh); }
    bloom = Array.from({ length: MIPS }, (_, i) => target(w >> (i + 1), h >> (i + 1)));
    shared.tDepth.value = rt.scene.depthTexture; shared.uTexel.value.set(1 / hw, 1 / hh);
    m.trace.uniforms.tScene.value = m.smear.uniforms.tScene.value = m.comp.uniforms.tScene.value = rt.scene.texture;
    m.smear.uniforms.tTrace.value = rt.trace?.texture ?? null; m.comp.uniforms.tTrace.value = rt.smear?.texture ?? null;
    m.final.uniforms.tColor.value = rt.comp.texture; m.final.uniforms.tBloom.value = bloom[0].texture; m.final.uniforms.uSize.value.set(s.x, s.y);
    m.trace.defines = level === 2 ? { AO: 1, STEPS: 28 } : { STEPS: 16 };
    m.final.defines = level === 0 ? {} : { BLUR: level === 2 ? 10 : 6 };
    for (const x of [m.trace, m.final]) x.needsUpdate = true;
  }
  /** Switches a shader feature; three compiles each variant once and keeps it. */
  const define = (mat, key, on) => { if (!!mat.defines[key] !== on) { if (on) mat.defines[key] = 1; else delete mat.defines[key]; mat.needsUpdate = true; } };

  const draw = (mat, to) => { tri.material = mat; renderer.setRenderTarget(to); renderer.render(stage, cam2); };
  const rot = new THREE.Matrix3(), prevRot = new THREE.Matrix4(), nowRot = new THREE.Matrix4(), move = new THREE.Matrix4(), v3 = new THREE.Vector3(), prevPos = new THREE.Vector3(), sunV = new THREE.Vector3(), camPos = new THREE.Vector3(), fr = {};
  let cut = true, lastT = 0;
  bus.on('teleport', () => { cut = true; });

  /** Where was the camera one shutter time ago? Relative to the camera now, so 35 km coordinates lose nothing. */
  function motion() {
    const f = m.final.uniforms, still = ctx.game.state === 'pause' || ctx.game.state === 'photo', p = ctx.player;
    nowRot.extractRotation(camera.matrixWorld); camPos.setFromMatrixPosition(camera.matrixWorld);
    const dt = Math.max(ctx.time - lastT, 1e-4);
    if (still) { prevRot.copy(nowRot); v3.set(Math.sin(p.heading), 0, Math.cos(p.heading)).multiplyScalar(p.speed / 60); }   // frozen picture: the car's own speed
    else {
      v3.subVectors(camPos, prevPos).multiplyScalar(Math.min(3, 1 / 60 / dt));
      if (cut || v3.lengthSq() > 9 || dt < 1e-3) { v3.set(0, 0, 0); prevRot.copy(nowRot); }      // teleport or camera change: no smear
    }
    // clip = P * prevRot⁻¹ * translate(move) * nowRot
    move.makeTranslation(v3.x, v3.y, v3.z).multiply(nowRot);
    f.uReproject.value.copy(prevRot).transpose().multiply(move).premultiply(camera.projectionMatrix);
    prevRot.copy(nowRot); prevPos.copy(camPos); lastT = ctx.time; cut = false;
    f.uBlur.value = ctx.game.state === 'photo' || ctx.settings.get('blur') === false ? 0 : 0.6 * smooth(12, 40, Math.abs(p.speed));   // rien en ville, léger à grande vitesse, jamais sur une photo
  }

  const post = ctx.post = {
    resize,
    render() {
      if (!rt.scene) resize();
      renderer.setRenderTarget(rt.scene); renderer.clear(); renderer.render(scene, camera);

      const P = camera.projectionMatrix.elements, p = ctx.player;
      shared.uNF.value.set(camera.near, camera.far); shared.uProj.value.set(P[0], P[5], P[8], P[9]);
      shared.uViewInv.value.setFromMatrix4(camera.matrixWorld); rot.setFromMatrix4(camera.matrixWorldInverse);
      route.at(p.s, fr);
      const n = shared.uRoadN.value.set(-fr.tx * fr.grade, 1, -fr.tz * fr.grade).normalize().applyMatrix3(rot);
      motion();

      if (level > 0) { draw(m.trace, rt.trace); draw(m.smear, rt.smear); }
      define(m.comp, 'TRACED', level > 0); define(m.comp, 'DUST', look.dust > 0.02);
      if (look.dust > 0.02) {
        const d = m.comp.uniforms.uDrift.value, h = v3.copy(p.pos).sub(camPos).applyMatrix3(rot).dot(n), wrap = 256 / 0.0011 / 256 * 10;
        d.set((camPos.x % wrap) - ctx.time * 19, -h, (camPos.z % wrap) - ctx.time * 10);
        m.comp.uniforms.uSand.value.copy(U.uFogColor.value).multiplyScalar(1.12);
      }
      draw(m.comp, rt.comp);

      // bloom
      let src = rt.comp;
      for (let i = 0; i < MIPS; i++) { const u = m.down.uniforms; u.tSrc.value = src.texture; u.uTexel.value.set(1 / src.width, 1 / src.height); u.uFirst.value = i ? 0 : 1; draw(m.down, bloom[i]); src = bloom[i]; }
      const auto = renderer.autoClear; renderer.autoClear = false;
      sunV.copy(U.uSunDir.value).applyMatrix3(rot);
      if (level > 0 && look.shafts > 0.01 && sunV.z < -0.15) {
        const u = m.shafts.uniforms, x = (sunV.x * P[0] / -sunV.z) * 0.5 + 0.5, y = (sunV.y * P[5] / -sunV.z) * 0.5 + 0.5;
        const off = Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)), k = Math.max(0, 1 - Math.max(0, off - 0.5) / 0.35);
        if (k > 0) { u.uSunUv.value.set(x, y); u.uAspect.value = camera.aspect; u.uTint.value.fromArray(skyUniforms.uGlow.value).multiplyScalar((look.shafts * k * 1.6) / Math.max(look.bloom, 0.01)); draw(m.shafts, bloom[1]); }
      }
      for (let i = MIPS - 1; i > 0; i--) { const u = m.up.uniforms; u.tSrc.value = bloom[i].texture; u.uTexel.value.set(1 / bloom[i].width, 1 / bloom[i].height); u.uGain.value = 0.85; draw(m.up, bloom[i - 1]); }
      renderer.autoClear = auto;

      const f = m.final.uniforms;
      f.uExposure.value = look.exposure; f.uBloom.value = look.bloom; f.uSat.value = look.sat; f.uWarm.value = look.warm;
      f.uDrops.value = look.rain * (1 - (ctx.env.cover ?? 0)) * (level > 0 ? 1 : 0.6); f.uRush.value = Math.min(1, Math.max(0, (Math.abs(p.speed) - 15) / 45));
      draw(m.final, null);
    },
    /** PNG data URL of the picture as it is now. */
    capture() { post.render(); return renderer.domElement.toDataURL('image/png'); },
  };
  return { resize };
}
