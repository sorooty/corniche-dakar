// Ground, side roads, water: geometry per chunk and their shaders.
import * as THREE from 'three';
import { canvasTexture, clamp, rng } from './core.js';
import { CELL, CHUNK, HALF, WS, WW, WH } from './nature-map.js';

const PAD = 2, MW = CHUNK + 2 * PAD, MH = 2 * HALF;             // paint mask: 1 px per metre
const FAR = 17000, FX = -8100, FZ = -8600, FAR_PX = 2048;     // map of the whole city for the far ground

function dataTexture(S, data) {
  const t = new THREE.DataTexture(data, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

/** Tiling noise: R broad fbm, G fine grain, B pebbles, A second fbm. */
function noiseTexture() {
  const S = 256, data = new Uint8Array(S * S * 4), r = rng(5);
  const lattice = (n) => {
    const a = Float32Array.from({ length: n * n }, r), g = (i, j) => a[(((j % n) + n) % n) * n + (((i % n) + n) % n)];
    return (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y); let u = x - xi, v = y - yi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      return (g(xi, yi) * (1 - u) + g(xi + 1, yi) * u) * (1 - v) + (g(xi, yi + 1) * (1 - u) + g(xi + 1, yi + 1) * u) * v;
    };
  };
  const oct = (list) => { const L = list.map(([n, w]) => [n, w, lattice(n)]), t = list.reduce((a, b) => a + b[1], 0); return (x, y) => L.reduce((s, [n, w, f]) => s + f((x / S) * n, (y / S) * n) * w, 0) / t; };
  const a = oct([[4, 1], [8, .6], [16, .4], [32, .25], [64, .15]]), b = oct([[64, 1], [128, 1]]), c = oct([[5, 1], [11, .6], [23, .4], [47, .3]]);
  const n = 26, P = Array.from({ length: n * n }, () => [r(), r(), r()]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x / S) * n, v = (y / S) * n, xi = u | 0, yi = v | 0; let m = 9;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = P[((yi + j + n) % n) * n + ((xi + i + n) % n)]; m = Math.min(m, Math.hypot(xi + i + q[0] - u, yi + j + q[1] - v) / (.5 + q[2] * .6)); }
    const k = (y * S + x) * 4, e = (f) => clamp((f - .5) * 1.7 + .5, 0, 1) * 255;
    data[k] = e(a(x, y)); data[k + 1] = e(b(x, y)); data[k + 2] = clamp(1 - m, 0, 1) * 255; data[k + 3] = e(c(x, y));
  }
  return dataTexture(S, data);
}

/** Tiling water slopes from a sum of waves. */
function waveTexture() {
  const S = 256, d = new Uint8Array(S * S * 4), r = rng(9), W = [];
  for (let i = 0; i < 46; i++) { const k = 2 + Math.floor(r() * r() * 22), a = r() * 6.28, kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k), m = Math.hypot(kx, ky) || 1; W.push([kx, ky, r() * 6.28, 1 / m ** .9]); }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let gx = 0, gy = 0; for (const [kx, ky, p, A] of W) { const c = Math.cos(((kx * x + ky * y) / S) * 6.28318 + p) * A; gx += c * kx; gy += c * ky; }
    const k = (y * S + x) * 4; d[k] = clamp(128 + gx * 12, 0, 255); d[k + 1] = clamp(128 + gy * 12, 0, 255); d[k + 3] = 255;
  }
  return dataTexture(S, d);
}

const BUMP = /* glsl */`
vec3 bumpBy(vec3 n, float h, float k) {
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, n), r2 = cross(n, px);
  float det = dot(px, r1); vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * n - g * k);
}`;

// Natural ground. The near strip, the backbone and the far terrain share it, so no edge shows.
const EARTH = /* glsl */`
vec3 earth(vec2 p, float sandy, out float h, float far) {
  vec4 a = texture2D(uNoise, p / 47.0), b = texture2D(uNoise, p.yx / 311.0 + .37), c = texture2D(uNoise, p / 6.1);
  float grain = mix(texture2D(uNoise, p / 1.7).g, .5, far);
  vec3 sand = mix(vec3(.57, .425, .27), vec3(.47, .32, .185), a.r), hard = mix(vec3(.42, .325, .215), vec3(.32, .235, .15), a.a);
  float k = smoothstep(.30, .62, b.r * .6 + a.a * .4 + sandy * .34 - .16);
  vec3 col = mix(hard, sand, k) * (.86 + .28 * grain);
  float peb = texture2D(uNoise, p / 5.3).b * (1. - k);
  col = mix(col, col * mix(.7, 1.35, a.g), smoothstep(.25, .6, peb) * .6 * (1. - far));
  col = mix(col, vec3(.37, .185, .10) * (.8 + .4 * grain), smoothstep(.62, .86, texture2D(uNoise, p / 173. + .21).a * .75 + a.a * .3) * .6);      // latérite
  col *= .88 + .24 * b.a;
  h = peb * .05 + grain * .012 + k * .03 * sin(dot(p, vec2(1.1, 2.6)) * 2.2 + c.r * 9.0);
  return col;
}`;

export function createGround(ctx, map) {
  const { route, uniforms: U, data } = ctx, noise = noiseTexture(), waves = waveTexture(), F = {}, Z = {};
  const uLamps = { value: 0 }, uLive = { value: new THREE.Vector2() };

  /** Standard material with our own shader parts: g = {vPars, vMain, pars, color, rough, normal, glow, end}. */
  function material(params, uniforms, g) {
    const m = new THREE.MeshStandardMaterial({ roughness: .95, metalness: 0, ...params });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uNoise: { value: noise }, uNight: U.uNight, uWet: U.uWet, uTime: U.uTime, uLamps, uLive }, uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + g.vPars).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + g.vMain);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uNoise; uniform float uNight, uWet, uTime, uLamps; uniform vec2 uLive;\n' + EARTH + g.pars)
        .replace('#include <normal_pars_fragment>', '#include <normal_pars_fragment>\n' + BUMP)
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;')
        .replace('#include <map_fragment>', g.color)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (g.rough ?? ''))
        .replace('#include <normal_fragment_maps>', g.normal ?? '')
        .replace('#include <emissivemap_fragment>', g.glow ?? '')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n' + (g.end ?? 'gl_FragColor.a = 1.;'));
    };
    m.customProgramCacheKey = () => 'nature:' + g.name;
    return m;
  }

  // ---------- near ground ----------
  const GROUND = {
    name: 'ground', vPars: 'attribute vec4 aG; varying vec4 vG;', vMain: 'vG = aG;',      // s, d, sable, roche (> 0) ou plage (< 0)
    pars: /* glsl */`
      varying vec4 vG; uniform sampler2D uMask, uShore; uniform float uS0; float gRefl, gH, gPave, gFar;
      float line(float x, float w) { float f = fwidth(x); return 1. - smoothstep(w, w + f * 1.5 + .001, abs(fract(x - .5) - .5)); }`,
    color: /* glsl */`
      vec2 p = vG.xy; float px = length(fwidth(p)), far = smoothstep(.05, .5, px); gFar = far;
      #ifdef WET
        float shore = (texture2D(uShore, vec2((p.y + ${HALF}.) / ${WS}. + .5, (p.x - uS0) / ${WS}. + .5) / vec2(${WH}., ${WW}.)).r * 255. - 128.) / 4.;
        if (shore < -14.) discard;
      #endif
      vec4 m = texture2D(uMask, vec2((p.x - uS0 + ${PAD}.) / ${MW}., (p.y + ${HALF}.) / ${MH}.));
      vec4 e = texture2D(uNoise, p / 9.7);
      float asp = min(m.r, m.g), lawn = m.r - asp, pave = m.g - asp;
      lawn = smoothstep(.38, .62, lawn + (e.r - .5) * .35 * (1. - far)); pave = smoothstep(.45, .55, pave);
      #ifdef WET
        pave *= smoothstep(9., 12., shore); lawn *= smoothstep(8., 16., shore + e.r * 6.); asp *= smoothstep(3., 6., shore);
      #endif
      vec3 col = earth(p, vG.z, gH, far);
      // sand drifts creep over kerbs and paving in the sandy stretches
      float drift = vG.z * smoothstep(.55, .75, texture2D(uNoise, p / 63.).r * .7 + e.a * .3 + vG.z * .12);
      pave *= 1. - drift; asp *= 1. - drift * .5;
      vec4 g = texture2D(uNoise, p / 2.3), g2 = texture2D(uNoise, p / 31.);
      // herbe sèche par plaques sur la terre nue
      col = mix(col, mix(vec3(.30, .245, .10), vec3(.19, .185, .055), g2.r) * (.7 + .6 * mix(g.g, .5, far)), smoothstep(.5, .72, texture2D(uNoise, p.yx / 127. + .43).r * .6 + e.a * .22 + g2.g * .18) * .7 * (1. - pave) * (1. - asp));
      vec3 grass = mix(vec3(.12, .145, .03), vec3(.29, .235, .085), g.g * .4 + g2.r * .7) * (.75 + .5 * mix(texture2D(uNoise, p / .7).g, .5, far));
      grass = mix(grass, vec3(.42, .31, .15), smoothstep(.5, .8, g2.a * .7 + e.a * .4) * .75) * mix(.72, 1.18, texture2D(uNoise, p / 83.).r);
      col = mix(col, grass, lawn); gH = mix(gH, g.g * .05, lawn);
      gPave = pave;
      // interlocking brick in fields between lighter bands
      vec2 q = p * vec2(5., 10.); q.x += .5 * floor(q.y); float jb = max(line(q.x, .06), line(p.y * 10., .1)) * (1. - smoothstep(.02, .07, px));
      float tone = fract(sin(dot(floor(q), vec2(12.99, 78.2))) * 43758.5), band = max(line(p.x / 6., .05), line(p.y / 6., .05)), zone = step(.5, texture2D(uNoise, floor(p / 6.) / 37.).r);
      vec3 brick = mix(mix(vec3(.40, .35, .29), vec3(.35, .235, .175), zone), vec3(.50, .44, .36), band * mix(.75, .4, far));
      brick *= mix(.82 + .36 * tone, 1., smoothstep(.02, .09, px)) * (.86 + .28 * e.r); brick = mix(brick, brick * .45, jb);
      #ifdef WET
        // plage claire, mouillée au bord ; basalte noir sur les pentes et au pied des falaises
        float bs = clamp(-vG.w, 0., 1.) * smoothstep(-.1, .25, clamp(-vG.w, 0., 1.) + (e.r - .5) * .3); col = mix(col, mix(vec3(.66, .54, .38), vec3(.56, .44, .29), e.a) * (.9 + .2 * g.g), bs); col *= mix(1., .55, clamp(-vG.w * 4., 0., 1.) * smoothstep(4.5, .5, shore + e.r * 2.));
        vec4 r1 = texture2D(uNoise, p / 13.), r2 = texture2D(uNoise, p.yx / 3.7); float rk = smoothstep(.34, .52, vG.w + (r1.a - .5) * .7) ;
        vec3 basalt = mix(vec3(.020, .020, .021), vec3(.092, .087, .083), r1.r * .55 + r2.r * .55) * (.6 + .8 * smoothstep(.2, .7, r2.a)); basalt = mix(basalt, vec3(.20, .11, .065), smoothstep(.68, .86, r1.g * .3 + r1.a * .7) * smoothstep(5., 14., shore) * .7);
        col = mix(col, basalt * mix(.55, 1., smoothstep(-1., 4., shore)), rk); gH = mix(gH, r2.r * .5 + r1.r * .9, rk); lawn *= 1. - rk; pave *= 1. - rk;
      #endif
      col = mix(col, brick, pave); gH = mix(gH, -jb * .006, pave);
      asp = smoothstep(.4, .6, asp); col = mix(col, vec3(.062, .062, .066) * (.8 + .4 * e.g), asp);
      col *= mix(1., .52, uWet * (1. - lawn * .5));
      float puddle = smoothstep(.56, .7, texture2D(uNoise, p / 23.).a) * (1. - lawn);
      gRefl = uWet * (max(pave, asp) * .42 + puddle * .3);
      diffuseColor.rgb = col;`,
    rough: 'roughnessFactor = mix(mix(.95, .8, gPave), .25, clamp(gRefl * 1.8, 0., 1.));',
    normal: 'normal = bumpBy(normal, gH, (1. - gFar) * (1. - clamp(gRefl * 2., 0., .9)));',
    // street light that spills over the barrier
    glow: 'totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .72, .42) * uLamps * (.55 * exp(-max(0., abs(vG.y) - 28.) / 16.) + .07 * smoothstep(.35, .8, texture2D(uNoise, vG.xy / 120.).r + gPave * .2));',
    end: 'gl_FragColor.a = 1. - clamp(gRefl, 0., .7);',
  };
  // One material per live chunk, because each has its own mask. They share the program.
  const pool = [[], []];
  function takeMaterial(wet) {
    const e = pool[+wet].pop(); if (e) return e;
    const c = document.createElement('canvas'); c.width = MW; c.height = MH;
    const mask = new THREE.CanvasTexture(c); mask.flipY = false; mask.anisotropy = 8;
    const own = { uMask: { value: mask }, uS0: { value: 0 }, uShore: { value: null } };
    if (wet) { const t = new THREE.DataTexture(new Uint8Array(WW * WH), WH, WW, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; own.uShore.value = t; }
    return { own, wet, c2: c.getContext('2d'), m: material(wet ? { defines: { WET: 1 } } : {}, own, { ...GROUND, name: 'ground' + wet }) };
  }
  const release = (e) => pool[+e.wet].push(e);

  /** |d| where the frontage ends: the first road, building or water beside the Corniche, for each 2 m of s. Index 0 right, 1 left. */
  function frontage(i, grid) {
    const out = [new Float32Array(CHUNK / 2 + 1), new Float32Array(CHUNK / 2 + 1)];
    for (const side of [0, 1]) for (let k = 0; k <= CHUNK / 2; k++) {
      const s = i * CHUNK + k * 2, sg = side ? -1 : 1; let d = map.edge(Math.min(s, route.length), sg) + 1;
      while (d < 80) { const c = map.cellAt(grid, i * CHUNK, s, sg * d); if (c === CELL.ROAD || c === CELL.BUILDING || c === CELL.WATER || c === CELL.LANDMARK) break; d++; }
      out[side][k] = d;
    }
    return out;
  }

  /** Paints the surface mask: red lawn, green paving, both asphalt. */
  function paint(i, c, front) {
    const s0 = i * CHUNK, r = rng(300 + i), path = (p) => { c.beginPath(); for (let k = 0; k < p.length; k += 2) c.lineTo(p[k], p[k + 1]); c.closePath(); };
    c.setTransform(1, 0, 0, 1, PAD - s0, HALF); c.fillStyle = '#000'; c.fillRect(s0 - PAD, -HALF, MW, MH); c.lineJoin = c.lineCap = 'round'; map.zone(s0 + 100, Z);
    c.fillStyle = '#f00';
    for (let k = 0; k < 14; k++) if (r() < Z.green * .8 - .1) { c.beginPath(); c.ellipse(s0 + 30 + r() * 140, (r() * 2 - 1) * HALF, 12 + r() * 18, 10 + r() * 26, 0, 0, 7); c.fill(); }
    for (const q of map.greens[i]) { path(q.p); c.fill(); }
    c.strokeStyle = c.fillStyle = '#0f0';
    for (const b of map.buildings[i]) if (b.tall > 16 ? Z.paved > .3 : Z.paved > .55) { path(b.p); c.lineWidth = b.tall > 16 ? 12 : 7; c.stroke(); c.fill(); }
    // the verge between the barrier and the first road
    c.fillStyle = '#f00';
    for (const side of [0]) for (let k = 0; k <= 100; k++) {
      const s = s0 + k * 2, sg = side ? -1 : 1; if (!map.lush(s, sg)) continue;
      const a = 18, b = Math.min(front[side][k], map.edge(Math.min(s, route.length), sg) + 26) - .3; c.fillRect(s - 1, sg > 0 ? a : -b, 2.05, b - a);
    }
    // promenade dallée côté océan
    c.fillStyle = '#0f0'; for (let k = 0; k <= 100; k++) { const s = s0 + k * 2, a = map.promenade(s, front[1][k]); if (a) c.fillRect(s - 1, -a - 5.4, 2.05, 5.4); }
    // brick pavement beside the roads in town, then the asphalt
    const line = (extra, style, test) => { c.strokeStyle = style; for (const [q, k] of map.nearSegs[i]) { if (!test(q)) continue; const p = q.pts, a = k * 7; c.lineWidth = q.half * 2 + extra; c.beginPath(); c.moveTo(p[a], p[a + 1]); c.lineTo(p[a + 7], p[a + 8]); c.stroke(); } };
    line(Z.paved > .5 ? 9 : 5, '#0f0', (q) => Z.paved > .28 && !q.k.startsWith('motorway')); line(0, '#ff0', () => true);
  }

  function geometry(pos, extra, idx, nor) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (!nor) { nor = new Float32Array(pos.length); for (let k = 1; k < nor.length; k += 3) nor[k] = 1; }
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    for (const [k, [a, z]] of Object.entries(extra)) g.setAttribute(k, new THREE.Float32BufferAttribute(a, z));
    g.setIndex(idx); g.computeBoundingSphere(); return g;
  }

  const COLS = [37, 61].map((n) => Array.from({ length: n }, (_, k) => k / (n - 1)));      // colonnes du sol : à terre, au bord de l'eau
  /** Ground of chunk i, relative to o. userData.mat goes back through release(). */
  function buildGround(i, o, grid) {
    const w = map.wet[i], e = takeMaterial(!!w), s0 = i * CHUNK, front = frontage(i, grid), pos = [], nor = [], aG = [], idx = [];
    paint(i, e.c2, front); e.own.uS0.value = s0; e.own.uMask.value.needsUpdate = true;
    if (w) { const t = e.own.uShore.value, a = t.image.data; for (let k = 0; k < a.length; k++) a[k] = clamp(128 + w.sd[k] * 4, 0, 255); t.needsUpdate = true; }
    for (const sg of [1, -1]) {
      const wet = w && sg < 0, C = COLS[wet ? 1 : 0], n = C.length + 1, step = wet ? 5 : 10, base = pos.length / 3; let r = 0;
      for (let s = s0; s <= Math.min(s0 + CHUNK, route.length); s += step, r++) {
        const a = map.wo(s) - .35, sandy = map.zone(s, Z).sandy, f = route.at(s, {}), under = f.kind === 1, B = wet ? map.beach(s) : 0;       // under a bridge the ground goes on to the middle
        for (let k = 0; k < n; k++) { const d = sg * (k ? a + (HALF - a) * C[k - 1] : under ? 0 : a); 
          const y = map.groundY(s, d), hs = k ? (map.groundY(s + 3, d) - map.groundY(s - 3, d)) / 6 : 0, hd = k ? (map.groundY(s, d + 2) - map.groundY(s, d - 2)) / 4 : 0, l = Math.hypot(hs, hd, 1), v = wet ? map.shore(s, d) : 60;
          pos.push(f.x + f.nx * d - o.x, y - o.y, f.z + f.nz * d - o.z); nor.push(-(f.tx * hs + f.nx * hd) / l, 1 / l, -(f.tz * hs + f.nz * hd) / l);
          aG.push(s, d, sandy, v < 45 ? clamp((1 - B) * clamp(1.15 - Math.abs(v) / 13, 0, 1) + clamp((l - 1.12) * 2.2, 0, .8) * (1 - B * .7), 0, 1) - B * clamp((44 - v) / 14, 0, 1) * (l < 1.1 ? 1 : .3) : 0);
        }
        if (r) for (let k = 0; k < n - 1; k++) { const p = base + (r - 1) * n + k, q = p + n; if (sg > 0) idx.push(p, p + 1, q, p + 1, q + 1, q); else idx.push(p, q, p + 1, p + 1, q, q + 1); }
      }
    }
    const m = new THREE.Mesh(geometry(pos, { aG: [aG, 4] }, idx, nor), e.m); m.receiveShadow = true; m.renderOrder = -17; m.userData.mat = e; m.userData.front = front;
    return m;
  }

  // ---------- side roads ----------
  // Painted back to front without depth writes: pieces that overlap at junctions cannot fight.
  const roadMat = material({ depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, side: THREE.DoubleSide }, {}, {
    name: 'road', vPars: 'attribute vec4 aR; attribute vec3 aQ; varying vec4 vR; varying vec3 vQ;', vMain: 'vR = aR; vQ = aQ;',
    pars: 'varying vec4 vR; varying vec3 vQ; float gRefl;\nfloat mark(float x, float w, float f) { return 1. - smoothstep(w - f * .5, w + f, abs(x)); }\nfloat mark(float x, float w) { return mark(x, w, fwidth(x)); }',
    // vR: metres across, metres along, width, kind (0 road, 1 parking, 2 kerb). vQ: left edge open, right edge open, one-way (kerb: striped)
    color: /* glsl */`
      vec2 p = vR.xy; float px = length(fwidth(p)), k = vR.w; vec4 e = texture2D(uNoise, p / 7.3), e2 = texture2D(uNoise, p.yx / 41.);
      vec3 col = mix(vec3(.052, .052, .057), vec3(.088, .085, .083), e2.r) * (.72 + .56 * mix(texture2D(uNoise, p / 1.1).g, .5, smoothstep(.02, .2, px)));
      if (k < .5) {
        float W = vR.z, wear = .55 + .45 * smoothstep(.25, .5, e.a), n = max(1., floor(W / 3.3)), lane = W / n, x = p.x / lane, li = floor(x + .5), near = (x - li) * lane;
        col *= 1. - .16 * smoothstep(.55, .0, abs(abs(fract(x) - .5) * lane - .85));
        float inner = step(.5, li) * step(li, n - .5), white = inner * mark(near, .07, fwidth(p.x)) * step(fract(p.y / 9.), .36);
        white = mix(white, mark(abs(near) - .14, .06, fwidth(p.x)), (1. - vQ.z) * step(abs(li - n * .5), .1) * inner);
        float edge = max(mark(p.x - .35, .07) * vQ.x, mark(W - p.x - .35, .07) * vQ.y);
        col = mix(col, vec3(.72), white * wear); col = mix(col, vec3(.75, .46, .06), edge * wear);
      } else if (k < 1.5) {
        col = mix(vec3(.26, .19, .14), col, .35) * (.85 + .3 * e.r); float f = abs(fract(p.y / 2.7 + .5) - .5) * 2.7; col = mix(col, vec3(.7), mark(f, .055) * step(.4, p.x) * .85);
      } else {
        col = vec3(.44, .41, .35); if (vQ.z > .5) col = mix(vec3(.05), vec3(.72, .45, .05), step(.5, fract(p.y / 2.))); col *= .8 + .4 * e.g;
      }
      col = mix(col, vec3(.42, .32, .2), smoothstep(.9, .0, min(p.x, vR.z - p.x)) * .5 * step(k, .5) * e.a);
      col *= mix(1., .5, uWet); gRefl = uWet * (.4 + .25 * smoothstep(.45, .65, e2.a)) * step(k, 1.5); diffuseColor.rgb = col;`,
    rough: 'roughnessFactor = mix(.88, .2, clamp(gRefl * 1.7, 0., 1.));',
    // pools of light under the lamps, which stand every 34 m on the left
    glow: 'float lp = (fract(vR.y / 34.) - .5) * 34.; totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .76, .48) * uLamps * (.35 + 2.2 * exp(-(lp * lp + pow(vR.x - 1., 2.) * 1.6) / 70.));',
    end: 'gl_FragColor.a = 1. - gRefl;',
  });

  /** Asphalt ribbons, parking strips and kerbs of a chunk. parking: [[s,d] × 4 corners, length] */
  function buildRoads(i, o, grid, parking) {
    const pos = [], aR = [], aQ = [], idx = [], kerbs = [], s0 = i * CHUNK;
    const vert = (s, d, h, R, Q) => { route.at(s, F); const { x, z, nx, nz } = F; pos.push(x + nx * d - o.x, map.groundY(s, d) + h - o.y, z + nz * d - o.z); aR.push(...R); aQ.push(...Q); return pos.length / 3 - 1; };
    const quad = (a, b, c, d) => idx.push(a, b, c, b, d, c);
    /** An edge is open when no other road is just outside it. */
    const open = (p, a, side) => { const cs = p[a], cd = p[a + 1], es = p[a + side], ed = p[a + side + 1], l = Math.hypot(es - cs, ed - cd) || 1, c = map.cellAt(grid, s0, es + ((es - cs) / l) * 1.1, ed + ((ed - cd) / l) * 1.1); return c === CELL.ROAD || c === CELL.CORNICHE || c === CELL.WATER ? 0 : 1; };
    for (const [r, k] of map.segs[i]) {
      const p = r.pts, a = k * 7, b = a + 7, W = r.half * 2, one = r.oneway ? 1 : 0;
      if (map.shore(p[a], p[a + 1]) < 1 || map.shore(p[b], p[b + 1]) < 1) continue;
      const sg = Math.sign(p[a + 1] + p[b + 1]) || 1, cut = (s, d) => sg * Math.max(sg * d, map.edge(clamp(s, 0, route.length), sg) - .5);   // reaches under the asphalt of the Corniche and its ramps
      const V = [[a, 2], [a, 4], [b, 2], [b, 4]].map(([q, e]) => [p[q + e], cut(p[q + e], p[q + e + 1])]);
      // Where the Corniche cuts a road, its marks keep their place and are cut too. A leftover strip gets plain asphalt.
      const span = [0, 0, 1, 1].map((e, n) => Math.abs(p[(n > 1 ? b : a) + 5] - p[(n > 1 ? b : a) + 3])), off = V.map(([, d], n) => Math.min(W, Math.abs(d - p[(n > 1 ? b : a) + (n & 1 ? 5 : 3)]) / Math.max(.5, span[n]) * W));
      const left = [W - off[0] - off[1], W - off[2] - off[3]], plain = Math.min(...left) < Math.min(W - .8, 6);
      if (Math.max(...left) < .4) continue;
      const lane = plain ? Math.min(W, 6.59) : W, shift = off[0] + off[2] > off[1] + off[3] ? W - lane : 0;      // the shader draws no lane marks below 6.6 m; the uncut edge keeps its line
      const q = [open(p, a, 2), open(p, a, 4), open(p, b, 2), open(p, b, 4)], v = V.map(([s, d], n) => vert(s, d, .04, [(n & 1 ? W - off[n] : off[n]) - shift, p[(n > 1 ? b : a) + 6], lane, 0], [q[n & 2], q[(n & 2) + 1], one]));
      quad(...v);
      for (const n of [0, 1]) if (q[n] && q[n + 2]) kerbs.push([V[n], V[n + 2], p[a + 6], p[b + 6], p[a], p[a + 1], r.k === 'secondary' || r.k === 'primary' ? 1 : 0]);
    }
    for (const [A, B, C, D, len] of parking) { const Q = [0, 0, 1], y = len ? 0 : 1.35, e = len || y; quad(vert(...A, .045, [0, y, 5, 1], Q), vert(...B, .045, [5, y, 5, 1], Q), vert(...C, .045, [0, e, 5, 1], Q), vert(...D, .045, [5, e, 5, 1], Q)); }     // no length: an aisle without bay lines
    for (const [A, B, a0, a1, cs, cd, striped] of kerbs) {
      let ox = A[0] - cs, od = A[1] - cd; const l = Math.hypot(ox, od) || 1, Q = [0, 0, striped], R0 = [0, a0, 0, 2], R1 = [0, a1, 0, 2]; ox *= .28 / l; od *= .28 / l;
      const v = [vert(...A, .02, R0, Q), vert(...A, .17, R0, Q), vert(...B, .02, R1, Q), vert(...B, .17, R1, Q), vert(A[0] + ox, A[1] + od, .17, R0, Q), vert(B[0] + ox, B[1] + od, .17, R1, Q)];
      quad(v[0], v[1], v[2], v[3]); quad(v[1], v[4], v[3], v[5]);
    }
    if (!idx.length) return null;
    const m = new THREE.Mesh(geometry(pos, { aR: [aR, 4], aQ: [aQ, 3] }, idx), roadMat); m.receiveShadow = true; m.renderOrder = -15; return m;
  }

  // ---------- écume le long du rivage ----------
  const foamMat = material({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -10 }, {}, {
    name: 'foam', vPars: 'attribute vec3 aF; varying vec3 vF;', vMain: 'vF = aF;', pars: 'varying vec3 vF;',      // mètres depuis le rivage (négatif en mer), s, d
    color: /* glsl */`
      vec2 p = vF.yz; vec4 a = texture2D(uNoise, p / 58.), b = texture2D(uNoise, p / 9. + vec2(uTime * .012, 0.)); float px = length(fwidth(p));
      float v = vF.x + (a.r - .5) * 7., swash = 1.6 * sin(uTime * .55 + a.a * 9. + p.x * .02), crest = fract((v - uTime * 1.15) / 10.5 + a.g * .25);
      float f = smoothstep(.62, .97, crest) * smoothstep(1., .985, crest) * smoothstep(-26., -5., v) * smoothstep(.32, .6, a.a + smoothstep(-14., -2., v) * .35);
      f = max(f, smoothstep(-6.5, -.8, v - swash) * smoothstep(2.6, .6, vF.x - swash) * .95);
      float lace = mix(texture2D(uNoise, p / 3.1 - uTime * .01).r * .6 + b.a * .4, .5, smoothstep(.15, .9, px));
      if (f < .3 + lace * .55) discard;
      diffuseColor.rgb = vec3(.80, .83, .82) * mix(.8, 1.05, f);`,
    rough: 'roughnessFactor = .9;', glow: 'totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .8, .55) * uLamps * .03;',
  });
  /** Les mailles de 4 m autour du trait de côte. */
  function buildFoam(i, o) {
    const w = map.wet[i]; if (!w) return null;
    const pos = [], aF = [], idx = [], s0 = i * CHUNK, ids = new Int32Array(WW * WH).fill(-1);
    const vert = (a, b) => { const k = a * WH + b; if (ids[k] < 0) { const s = Math.min(s0 + a * WS, route.length), d = b * WS - HALF, v = w.sd[k]; route.at(s, F); ids[k] = pos.length / 3; pos.push(F.x + F.nx * d - o.x, (v < 0 ? .14 : Math.min(.14 + v * .13, .9)) - o.y, F.z + F.nz * d - o.z); aF.push(v, s, d); } return ids[k]; };
    for (let a = 0; a < WW - 1; a++) for (let b = 0; b < WH - 1; b++) {
      const v = [w.sd[a * WH + b], w.sd[a * WH + WH + b], w.sd[a * WH + b + 1], w.sd[a * WH + WH + b + 1]]; if (Math.min(...v) > 3 || Math.max(...v) < -26) continue;
      const A = vert(a, b), B = vert(a, b + 1), C = vert(a + 1, b), D = vert(a + 1, b + 1); idx.push(A, B, C, B, D, C);
    }
    if (!idx.length) return null;
    const m = new THREE.Mesh(geometry(pos, { aF: [aF, 3] }, idx), foamMat); m.receiveShadow = true; m.renderOrder = -14; return m;
  }

  // ---------- far ground: a map of the city, and a coarse strip along the whole road ----------
  const farMap = canvasTexture(FAR_PX, FAR_PX, (c, W) => {
    const k = W / FAR, path = (p) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo((p[i] - FX) * k, (p[i + 1] - FZ) * k); c.closePath(); };
    c.fillStyle = '#000'; c.fillRect(0, 0, W, W); c.fillStyle = c.strokeStyle = '#f00';          // R land, G greenery, B covered by the strip
    for (const p of map.land) { path(p); c.fill(); }
    c.globalCompositeOperation = 'lighter'; c.fillStyle = '#0f0'; for (const g of data.env.greens) { path(g.p); c.fill(); }
    c.strokeStyle = '#00f'; c.lineWidth = 2 * (HALF - 26) * k; c.lineJoin = 'round'; c.beginPath(); for (let i = 0; i < route.N; i += 4) c.lineTo((route.x[i] - FX) * k, (route.z[i] - FZ) * k); c.stroke();
  }, { srgb: false }); farMap.flipY = false;
  const farMat = (strip) => material(strip ? { defines: { STRIP: 1 } } : {}, { uFar: { value: farMap } }, {
    name: 'far' + strip, vPars: 'attribute vec3 aG; varying vec3 vG;', vMain: 'vG = aG;', pars: 'varying vec3 vG; uniform sampler2D uFar;',
    color: /* glsl */`
      vec4 f = texture2D(uFar, (vG.xy - vec2(${FX}., ${FZ}.)) / ${FAR}.);
      if (f.r < .5) discard;
      #ifdef STRIP
        if (vG.z > uLive.x && vG.z < uLive.y) discard;
      #else
        if (f.b > .5) discard;
      #endif
      float h; vec3 col = earth(vG.xy, .5, h, 1.);
      // hints of blocks, streets and gardens
      vec2 b = vG.xy / 90. + 1.6 * vec2(texture2D(uNoise, vG.xy / 2900.).r, texture2D(uNoise, vG.xy / 3100.).a); float r = fract(sin(dot(floor(b), vec2(41.3, 17.7))) * 4375.5); b = abs(fract(b) - .5);
      col = mix(col, mix(vec3(.40, .33, .25), vec3(.16, .17, .08), step(.7, r)), (.35 + .25 * r) * .7); col = mix(col, vec3(.16, .15, .14), smoothstep(.42, .47, max(b.x, b.y)) * .28);
      col = mix(col, vec3(.20, .195, .07), f.g * .75); diffuseColor.rgb = col * mix(1., .6, uWet);`,
    glow: 'totalEmissiveRadiance += vec3(1., .62, .3) * uLamps * (.035 + .5 * step(.985, fract(sin(dot(floor(vG.xy / 14.), vec2(7.13, 113.7))) * 917.3)));',
  });
  const far = new THREE.Group();
  {
    const n = 220, pos = [], aG = [], idx = [], stripMat = farMat(true);
    for (let j = 0; j <= n; j++) for (let k = 0; k <= n; k++) { const x = FX + (FAR * k) / n, z = FZ + (FAR * j) / n; const q = route.project(x, z); pos.push(x, Math.max(.4, route.relief(x, z) - 1.2) - (Math.abs(q.d) < 140 ? 7 : 0), z); aG.push(x, z, 0); }
    for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) { const a = j * (n + 1) + k, b = a + n + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const m = new THREE.Mesh(geometry(pos, { aG: [aG, 3] }, idx), farMat(false)); m.renderOrder = -19; m.frustumCulled = false; far.add(m);
    for (let a = 0; a < route.length; a += 5000) {
      const o = route.groundPos(Math.min(a + 2500, route.length), 0, 0, new THREE.Vector3()), P = [], G = [], I = []; let r = 0;
      for (let s = a; s <= Math.min(a + 5000, route.length); s += 50, r++) {
        const e = map.wo(s) - .35; route.at(s, F); const u = F.y - F.g > -.5 ? 0 : e;                    // also under the road, for views from above; open over the underpasses
        for (const d of [-HALF, -200, -130, -80, -45, -e, -u, u, e, 45, 80, 130, 200, HALF]) { const x = F.x + F.nx * d, z = F.z + F.nz * d; P.push(x - o.x, Math.max(.3, route.groundAt(s, d, F) - 1) - o.y, z - o.z); G.push(x, z, s); }
        if (r) for (const k of [0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12]) { const q = (r - 1) * 14 + k, t = q + 14; I.push(q, q + 1, t, q + 1, t + 1, t); }
      }
      const q = new THREE.Mesh(geometry(P, { aG: [G, 3] }, I), stripMat); q.position.copy(o); q.renderOrder = -18; far.add(q);
    }
  }

  // ---------- water ----------
  const waterMat = (params) => material(params, { uWaves: { value: waves }, uSunColor: U.uSunColor, uSunDir: U.uSunDir, uRain: U.uRain }, {
    name: 'water', vPars: 'varying vec2 vP;', vMain: 'vP = (modelMatrix * vec4(position, 0.)).xz;',
    pars: 'varying vec2 vP; uniform sampler2D uWaves; uniform vec3 uSunColor, uSunDir; uniform float uRain; float gF, gSeen;',
    color: /* glsl */`
      float n = texture2D(uNoise, vP / 512. + uTime * .0008).r; gSeen = length(vViewPosition);
      diffuseColor.rgb = mix(vec3(.010, .085, .095), vec3(.016, .15, .15), n) * mix(1., .55, uWet);
      #ifdef POOL
        diffuseColor.rgb = vec3(.06, .36, .42);
      #endif`,
    rough: 'roughnessFactor = mix(.10, .3, smoothstep(80., 1500., gSeen));',
    normal: /* glsl */`
      vec2 w = texture2D(uWaves, vP / 32. + uTime * vec2(.011, .007)).xy + texture2D(uWaves, vP.yx / 16. - uTime * vec2(.013, .017)).xy + (texture2D(uWaves, vP / 128. + uTime * vec2(-.004, .006)).xy - .502) * .6 - 1.004;
      w += (texture2D(uWaves, vP / 4. + uTime * vec2(.21, -.17)).xy - .5) * uRain;
      float amp = mix(.16, .035, smoothstep(40., 900., gSeen));
      normal = normalize((viewMatrix * vec4(normalize(vec3(-w.x * amp, 1., -w.y * amp)), 0.)).xyz); gF = pow(1. - max(dot(normal, normalize(vViewPosition)), 0.), 5.);`,
    // sun path: wide glitter that the narrow specular lobe alone would lose
    glow: /* glsl */`
      { vec3 hv = normalize(normalize(vViewPosition) + (viewMatrix * vec4(uSunDir, 0.)).xyz); float g = max(dot(normal, hv), 0.); totalEmissiveRadiance += uSunColor * (pow(g, 500.) * 2.5 + pow(g, 60.) * .05); }
      totalEmissiveRadiance += vec3(1., .6, .28) * uLamps * .035 * (1. + 2. * smoothstep(.6, 1., texture2D(uNoise, vP / 60.).r));`,
    end: 'gl_FragColor.a = 1. - clamp(.12 + gF * .6, 0., .7);',
  });
  const water = new THREE.Group();
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(24576, 24576, 24, 24).rotateX(-Math.PI / 2), waterMat({ polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 40 })); sea.renderOrder = -20; sea.frustumCulled = false; water.add(sea);
  {
    // Piscines, en trois groupes le long de la route.
    const poolMat = waterMat({ side: THREE.DoubleSide, defines: { POOL: 1 } }), groups = [[], [], []]; for (const w of map.pools) groups[w.s < 4000 ? 0 : w.s < 8000 ? 1 : 2].push(w);
    for (const list of groups) {
      if (!list.length) continue;
      const o = new THREE.Vector3(list[0].p[0], 0, list[0].p[1]), P = [], I = [];
      for (const w of list) { const c = [], b = P.length / 3; for (let k = 0; k < w.p.length; k += 2) { c.push(new THREE.Vector2(w.p[k] - o.x, w.p[k + 1] - o.z)); P.push(w.p[k] - o.x, w.level, w.p[k + 1] - o.z); } for (const t of THREE.ShapeUtils.triangulateShape(c, [])) I.push(...t.map((v) => b + v)); }
      const m = new THREE.Mesh(geometry(P, {}, I), poolMat); m.position.copy(o); m.renderOrder = -16; water.add(m);
    }
  }

  return {
    far, water, frontage, buildGround, buildRoads, buildFoam, release,
    /** range: [s0, s1] where near ground is live, so the backbone steps aside. */
    update(s0, s1) {
      uLive.value.set(s0, s1); uLamps.value = ctx.env.lamps;
      const c = ctx.camera.position; sea.position.set(Math.round(c.x / 512) * 512, 0, Math.round(c.z / 512) * 512);     // whole periods of the wave textures
    },
  };
}
