// Particles and skid marks. Particles are written once into a ring buffer when they are born; the vertex shader moves them.
// One draw call for all particles (premultiplied: the same quads can cover or glow) and one for the skid marks.
import * as THREE from 'three';
import { clamp, damp, smooth } from './core.js';

const MAX = 3072, STRIDE = 20;       // pos+birth, vel+life, size0 size1 stretch drag, rgba, gravity ground glow shape
const SKIDS = 900, SKID_LIFE = 24;
const SMOKE = 0, DOT = 1, CHUNK = 2;

const vertexShader = /* glsl */`
  attribute vec4 iPos, iVel, iSize, iColor, iMisc;
  uniform float uNow; uniform vec3 uLit;
  varying vec2 vUv; varying vec4 vColor; varying float vH, vSoft, vGlow, vShape, vSeed;
  void main() {
    float t = uNow - iPos.w, life = iVel.w, k = t / life;
    if (t < 0.0 || k >= 1.0 || life <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    float drag = iSize.w, slow = exp(-drag * t);
    vec3 v = iVel.xyz * slow; v.y -= iMisc.x * t;
    vec3 p = iPos.xyz + iVel.xyz * (drag > 0.01 ? (1.0 - slow) / drag : t); p.y -= 0.5 * iMisc.x * t * t;
    p.y = max(p.y, iMisc.y + 0.03);
    float size = mix(iSize.x, iSize.y, sqrt(k));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vec3 off;
    if (iSize.z > 0.0) {                                   // streak: a quad from here back along the velocity
      vec3 tail = (viewMatrix * vec4(-v * iSize.z, 0.0)).xyz;
      off = tail * (position.x * 0.5 + 0.5) + normalize(cross(tail, mv.xyz) + 1e-5) * position.y * size;
    } else {
      float a = fract(iPos.w * 17.31 + iPos.x * 3.7) * 6.283 + (iMisc.w > 1.5 ? t * 14.0 : t * 0.5), c = cos(a), s = sin(a);
      off = vec3(position.x * c - position.y * s, position.x * s + position.y * c, 0.0) * size;
    }
    vH = p.y - iMisc.y + dot(viewMatrix[1].xyz, off);      // height above the road: fades out where the quad would cut into it
    mv.xyz += off;
    gl_Position = projectionMatrix * mv;
    vUv = position.xy; vSoft = min(size * 0.7, 0.7) + 0.02; vGlow = iMisc.z; vShape = iMisc.w; vSeed = fract(iPos.w * 7.7);
    float fade = iMisc.w < 0.5 ? smoothstep(0.0, 0.12, k) * (1.0 - k) * (1.0 - k * 0.4) : 1.0 - k * k;
    vColor = vec4(iColor.rgb * mix(uLit, vec3(1.0), iMisc.z), iColor.a * fade * smoothstep(0.5, 3.2, -mv.z));
  }`;
const fragmentShader = /* glsl */`
  varying vec2 vUv; varying vec4 vColor; varying float vH, vSoft, vGlow, vShape, vSeed;
  float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.0), f.x), f.y); }
  void main() {
    float r = dot(vUv, vUv); if (r > 1.0) discard;
    float a = (1.0 - r) * (1.0 - r);
    if (vShape < 0.5) { vec2 q = vUv * 1.7 + vSeed * 31.0; a *= 0.35 + 0.95 * (noise(q) * 0.65 + noise(q * 2.7) * 0.35); a *= smoothstep(0.0, vSoft, vH); }
    else if (vShape > 1.5) a = 1.0 - smoothstep(0.35, 0.6, r);
    a = clamp(a * vColor.a, 0.0, 1.0);
    gl_FragColor = vec4(vColor.rgb * a, a * (1.0 - vGlow));
  }`;

export function create(ctx) {
  const { scene, bus, route } = ctx;

  // ---------- particle ring ----------
  const data = new Float32Array(MAX * STRIDE), ib = new THREE.InstancedInterleavedBuffer(data, STRIDE, 1); ib.setUsage(THREE.DynamicDrawUsage);
  const geo = new THREE.InstancedBufferGeometry(); geo.instanceCount = MAX;
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  ['iPos', 'iVel', 'iSize', 'iColor', 'iMisc'].forEach((n, i) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(ib, 4, i * 4)));
  const premult = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };   // keeps the alpha channel for post.js
  const uNow = { value: 0 }, uLit = { value: new THREE.Color(1, 1, 1) };
  const puffs = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { uNow, uLit }, side: THREE.DoubleSide, ...premult }));
  puffs.frustumCulled = false; puffs.renderOrder = 20; scene.add(puffs);
  let head = 0, from = 0, fresh = 0, now = 1;

  /** Writes one particle. Position in world metres, colour linear; glow 0 = lit by the scene, 1 = emits light. */
  function spawn(x, y, z, vx, vy, vz, life, s0, s1, stretch, drag, r, g, b, a, gravity, ground, glow, shape) {
    const o = head * STRIDE, A = puffs.position;
    data[o] = x - A.x; data[o + 1] = y - A.y; data[o + 2] = z - A.z; data[o + 3] = now;
    data[o + 4] = vx; data[o + 5] = vy; data[o + 6] = vz; data[o + 7] = life;
    data[o + 8] = s0; data[o + 9] = s1; data[o + 10] = stretch; data[o + 11] = drag;
    data[o + 12] = r; data[o + 13] = g; data[o + 14] = b; data[o + 15] = a;
    data[o + 16] = gravity; data[o + 17] = ground - A.y; data[o + 18] = glow; data[o + 19] = shape;
    head = (head + 1) % MAX; fresh++;
  }

  // ---------- skid marks ----------
  const SV = 5, skid = new Float32Array(SKIDS * 4 * SV), sb = new THREE.InterleavedBuffer(skid, SV); sb.setUsage(THREE.DynamicDrawUsage);
  const sgeo = new THREE.BufferGeometry(), index = new Uint16Array(SKIDS * 6);
  for (let i = 0; i < SKIDS; i++) index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
  sgeo.setIndex(new THREE.BufferAttribute(index, 1)); sgeo.setAttribute('position', new THREE.InterleavedBufferAttribute(sb, 3, 0)); sgeo.setAttribute('info', new THREE.InterleavedBufferAttribute(sb, 2, 3));
  const marks = new THREE.Mesh(sgeo, new THREE.ShaderMaterial({
    uniforms: { uNow }, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, ...premult,
    vertexShader: `attribute vec2 info; uniform float uNow; varying float vA, vE; void main() { vE = float(gl_VertexID % 2) * 2.0 - 1.0; vA = info.x * (1.0 - smoothstep(${(SKID_LIFE * 0.6).toFixed(1)}, ${SKID_LIFE.toFixed(1)}, uNow - info.y)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: 'varying float vA, vE; void main() { float a = vA * (1.0 - vE * vE * vE * vE); gl_FragColor = vec4(vec3(0.012) * a, a); }',
  }));
  marks.frustumCulled = false; marks.renderOrder = 5; scene.add(marks);
  let sHead = 0; const trail = [0, 1].map(() => ({ on: false, x: 0, y: 0, z: 0, a: 0, lx: 0, ly: 0, lz: 0, rx: 0, ry: 0, rz: 0 }));
  /** Continues the mark of one wheel to world point P. */
  function mark(w, P, nx, nz, alpha) {
    const t = trail[w];
    if (alpha < 0.03) { t.on = false; return; }
    const half = 0.13, y = P.y + 0.015;
    if (t.on) {
      const far = Math.hypot(P.x - t.x, P.z - t.z);
      if (far < 0.35) return;
      if (far > 12) t.on = false;
    }
    const lx = P.x - nx * half, lz = P.z - nz * half, rx = P.x + nx * half, rz = P.z + nz * half;
    if (t.on) {
      const A = marks.position, o = sHead * 4 * SV;
      const v = (k, x, yy, z, a) => { const j = o + k * SV; skid[j] = x - A.x; skid[j + 1] = yy - A.y; skid[j + 2] = z - A.z; skid[j + 3] = a; skid[j + 4] = now; };
      v(0, t.lx, t.ly, t.lz, t.a); v(1, t.rx, t.ry, t.rz, t.a); v(2, lx, y, lz, alpha); v(3, rx, y, rz, alpha);
      sb.addUpdateRange(o, 4 * SV); sb.needsUpdate = true; sHead = (sHead + 1) % SKIDS;
    }
    t.on = true; t.x = P.x; t.z = P.z; t.lx = lx; t.ly = t.ry = y; t.lz = lz; t.rx = rx; t.rz = rz; t.a = alpha;
  }

  /** Both meshes stay near the car, so their vertices keep their precision: every 400 m the origin moves. */
  function anchor(P, force) {
    const A = puffs.position; if (!force && A.distanceToSquared(P) < 160000) return;
    const dx = P.x - A.x, dy = P.y - A.y, dz = P.z - A.z;
    for (let o = 0; o < data.length; o += STRIDE) { data[o] -= dx; data[o + 1] -= dy; data[o + 2] -= dz; data[o + 17] -= dy; }
    for (let o = 0; o < skid.length; o += SV) { skid[o] -= dx; skid[o + 1] -= dy; skid[o + 2] -= dz; }
    A.copy(P); marks.position.copy(P);
    ib.clearUpdateRanges(); sb.clearUpdateRanges(); ib.needsUpdate = sb.needsUpdate = true; fresh = 0; from = head;
  }

  // ---------- emitters ----------
  const R = Math.random, spread = (n) => (R() - 0.5) * 2 * n;
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), W = new THREE.Vector3(), P = new THREE.Vector3(), cam = new THREE.Vector3(), f = {}, edge = {};
  const carry = {};                       // fractional particles per emitter
  const count = (key, rate, dt) => { const n = (carry[key] || 0) + rate * dt, k = Math.floor(n); carry[key] = n - k; return Math.min(k, 40); };
  const local = (x, y, z) => W.set(x, y, z).applyQuaternion(ctx.player.quat).add(ctx.player.pos);
  let pop = 0, gas = 0, amount = 1;

  /** Sparks at a world point, thrown along the travel direction and away from the wall. */
  function sparks(x, y, z, n, v, out, ground) {
    for (let i = 0; i < n; i++) {
      const a = 0.35 + R() * 0.6, hot = R();
      spawn(x + spread(0.15), y + spread(0.15), z + spread(0.15), fwd.x * v * a + right.x * out * R() * 5 + spread(1.5), 1 + R() * 4.5, fwd.z * v * a + right.z * out * R() * 5 + spread(1.5),
        0.25 + R() * 0.55, 0.012 + R() * 0.014, 0.006, 0.02 + R() * 0.025, 0.9, 7, 2.6 + hot * 2, 0.6 + hot * 1.6, 1, 11, ground, 1, DOT);
    }
  }
  function debris(x, y, z, n, v, r, g, b) {
    for (let i = 0; i < n; i++) spawn(x + spread(0.5), y + R() * 0.4, z + spread(0.5), fwd.x * v * (0.3 + R() * 0.7) + spread(4), 1.5 + R() * 4, fwd.z * v * (0.3 + R() * 0.7) + spread(4), 0.9 + R() * 0.8, 0.02 + R() * 0.05, 0.03, 0, 0.8, r, g, b, 1, 9.8, y - 0.4, 0, CHUNK);
  }
  function smoke(Q, n, a, warm, ground) {
    const v = ctx.player.speed;
    for (let i = 0; i < n; i++) spawn(Q.x + spread(0.25), Q.y + 0.12, Q.z + spread(0.25), fwd.x * v * 0.35 + spread(1.2), 0.5 + R() * 1.1, fwd.z * v * 0.35 + spread(1.2), 0.9 + R() * 1.1, 0.35, 1.9 + R() * 1.6, 0, 1.6, warm ? 1 : 1.05, warm ? 0.78 : 1.05, warm ? 0.52 : 1.08, a, -0.5, ground, 0, SMOKE);
  }

  bus.on('scrape', ({ side = 1 } = {}) => { const p = ctx.player, v = Math.abs(p.speed); local(-side * p.wid / 2, 0.35, (R() - 0.4) * p.len * 0.8); sparks(W.x, W.y, W.z, Math.round((4 + v * 0.18) * amount), v, -side, p.pos.y); });
  bus.on('crash', ({ force = 0.5, with: other, side } = {}) => {
    const p = ctx.player, v = Math.abs(p.speed);
    if (other && other !== 'wall') { const k = Math.sign((other.s - p.s) * p.dir) || 1, lat = clamp((other.d - p.d) * p.dir, -p.wid / 2, p.wid / 2); local(-lat, 0.5, Math.abs(lat) > 0.8 ? 0 : k * p.len / 2); } else local(-(side ?? Math.sign(p.d * p.dir)) * p.wid / 2, 0.45, p.len * 0.35);
    sparks(W.x, W.y, W.z, Math.round((14 + 50 * force) * amount), v + 4, side ? -side : 0, p.pos.y);
    debris(W.x, W.y, W.z, Math.round(4 + 18 * force), v, 0.05, 0.05, 0.055); debris(W.x, W.y, W.z, Math.round(10 * force), v, 0.7, 0.75, 0.8);
    if (force > 0.35) smoke(W, 8, 0.25, false, p.pos.y);
  });
  bus.on('gear', ({ gear }) => { if (gear > 2 && ctx.player.throttle > 0.7) pop = 1; });
  bus.on('teleport', () => { data.fill(0); skid.fill(0); trail[0].on = trail[1].on = false; anchor(ctx.player.pos, true); });

  /** A camera flash at a world point. */
  function flash(Q) {
    spawn(Q.x, Q.y, Q.z, 0, 0, 0, 0.28, 2.2, 5, 0, 0, 5, 5.5, 6.5, 1, 0, Q.y - 50, 1, DOT);
    spawn(Q.x, Q.y, Q.z, 0, 0, 0, 0.16, 0.6, 0.4, 0, 0, 30, 32, 36, 1, 0, Q.y - 50, 1, DOT);
  }

  // Shared light on smoke and spray: sky and sun by day, warm street lamps at night, brighter against the sun.
  function light() {
    const u = ctx.uniforms, night = ctx.env.night, c = uLit.value, sky = u.uSkyColor.value, sun = u.uSunColor.value;
    const back = Math.max(0, ctx.camera.getWorldDirection(cam).dot(u.uSunDir.value)) ** 3, up = clamp(u.uSunDir.value.y * 2.5, 0.25, 1), day = 1 - night;
    const peak = Math.max(sun.r, sun.g, sun.b, 1), k = (0.6 * up + 0.7 * back) / peak * day, l = ctx.env.lamps * 0.3;
    c.setRGB(sky.r * 0.55 * (0.25 + 0.75 * day) + sun.r * k + l, sky.g * 0.55 * (0.25 + 0.75 * day) + sun.g * k + l * 0.86, sky.b * 0.55 * (0.25 + 0.75 * day) + sun.b * k + l * 0.7);
  }

  function hero(dt) {
    const p = ctx.player, v = Math.abs(p.speed), wet = ctx.env.wet, dry = 1 - wet, night = ctx.env.night, gy = p.pos.y - (p.h || 0), grounded = !(p.h > 0.05), dim = 1 - 0.68 * night;   // at night the reflections of the tail lights must show through the spray
    fwd.set(0, 0, 1).applyQuaternion(p.quat); right.set(-1, 0, 0).applyQuaternion(p.quat);
    route.edges(p.s, edge);
    const e = Math.abs(p.d), lock = p.brake > 0.92 && v > 12 ? 0.35 : 0, slide = grounded ? Math.max(p.slip, lock) : 0;
    for (let w = 0; w < 2; w++) {
      const side = w ? 1 : -1;
      const tyre = ctx.hero?.spray?.[w ? 2 : 3], tx = tyre ? tyre.x : side * p.wid * 0.41; local(tx, 0, tyre ? tyre.z + 0.3 : -p.len * 0.29); const x = W.x, y = W.y, z = W.z;
      const off = e + -p.dir * Math.sign(p.d) * tx;                 // |d| of this wheel
      const dusty = grounded && off > edge.outer + 0.5 ? 1 : 0;

      mark(w, W, right.x, right.z, smooth(0.22, 0.6, slide) * 0.75 * (1 - wet * 0.8));
      if (slide > 0.25 && v > 3) smoke(W, count('smoke' + w, 55 * slide * (0.25 + dry * 0.75) * amount, dt), 0.34 * slide * (0.35 + 0.65 * dry), dusty, gy);
      if (dusty && v > 8) smoke(W, count('dust' + w, clamp(v * 0.8, 0, 45) * dry * amount, dt), 0.2 * dry, true, gy);

      if (wet > 0.05 && v > 5 && grounded) {
        const n = count('spray' + w, clamp(v * 2.6, 0, 120) * wet * amount, dt), power = clamp(v / 45, 0.2, 1.4);
        const red = night * 0.55;                                                   // tail lights shine into the plume
        for (let i = 0; i < n; i++) {
          const b = R() * dt * v, keep = v * (0.62 + R() * 0.22), out = -side * (1.4 + R() * 2.6) * power;
          spawn(x - fwd.x * (b + 1.1) + spread(0.12), y + 0.08, z - fwd.z * (b + 1.1) + spread(0.12), fwd.x * keep + right.x * out, 0.8 + R() * 2.6 * power, fwd.z * keep + right.z * out,
            0.35 + R() * 0.5, 0.32, 0.8 + R() * 1.0 * power, 0, 0.9, 1.15 + red, 1.15 + red * 0.2, 1.2, 0.42 * wet * dim * (0.4 + 0.6 * power), 3.5, gy, 0, SMOKE);
          if (i % 3 === 0) spawn(x, y + 0.1, z, fwd.x * keep + right.x * out * 1.5, 1.5 + R() * 3 * power, fwd.z * keep + right.z * out * 1.5, 0.3 + R() * 0.25, 0.012, 0.01, 0.012, 0.6, 1.6, 1.6, 1.7, 0.55 * wet, 9.8, gy, 0, DOT);   // single drops
        }
      }
    }
    // the long mist that hangs behind a fast car on a wet road
    if (wet > 0.05 && v > 18) for (let n = count('mist', v * 0.28 * wet * amount, dt); n > 0; n--) {
      local(spread(1), 0.3, -p.len * 0.6 - 2.5);
      spawn(W.x, W.y, W.z, fwd.x * v * 0.45, 0.4 + R(), fwd.z * v * 0.45, 1.2 + R(), 0.9, 4 + R() * 2.5, 0, 0.9, 1, 1, 1, 0.055 * wet * dim, 0, gy, 0, SMOKE);
    }

    // exhausts: nitro flame, pops on a gear change or when the driver lifts
    const pipes = ctx.hero?.exhausts;
    if (gas > 0.8 && p.throttle < 0.2 && p.rpm > 0.6) pop = 1;
    gas = damp(gas, p.throttle, 12, dt);
    if (pipes?.length) {
      const flames = p.nitroOn ? count('nitro', 170 * amount, dt) : 0, vx = fwd.x * v, vz = fwd.z * v;
      for (let i = 0; i < flames; i++) {
        const q = pipes[i % pipes.length]; local(q.x, q.y, q.z - 0.05); const back = 3 + R() * 5;
        spawn(W.x, W.y, W.z, vx - fwd.x * back, spread(0.2), vz - fwd.z * back, 0.05 + R() * 0.08, 0.085, 0.03, 0, 0, 0.7 + R() * 0.8, 1.5 + R(), 6, 0.55, 0, gy - 5, 1, DOT);
      }
      if (pop) for (const q of pipes) {
        local(q.x, q.y, q.z - 0.1);
        for (let i = 0; i < 3; i++) spawn(W.x, W.y, W.z, vx - fwd.x * (2 + R() * 5), 0.2 + spread(0.4), vz - fwd.z * (2 + R() * 5), 0.06 + R() * 0.07, 0.07, 0.17, 0, 0, 7, 2.6 + R(), 0.6, 0.6, 0, gy - 5, 1, DOT);
      }
    }
    pop = 0;

    // very high speed: faint streaks of dust or rain at the edge of the view
    const rush = smooth(62, 88, v);
    if (rush > 0 && ctx.game.state === 'drive') for (let n = count('rush', 34 * rush * amount, dt); n > 0; n--) {
      const a = R() * Math.PI, r = 3.6 + R() * 4; P.copy(p.pos).addScaledVector(fwd, 32 + R() * 20).addScaledVector(right, Math.cos(a) * r); P.y += 0.6 + Math.sin(a) * r * 0.6;
      const l = 0.35 + 0.3 * (1 - night);
      spawn(P.x, P.y, P.z, -fwd.x * 12, 0, -fwd.z * 12, 0.75, 0.01, 0.014, 0.35, 0, l, l, l, 0.32 * rush, 0, gy - 50, 1, DOT);
    }
  }

  /** Spray behind the other cars, and smoke from spinning ones. */
  function others(dt) {
    const p = ctx.player, wet = ctx.env.wet, night = ctx.env.night, cars = ctx.traffic?.cars; if (!cars) return;
    for (const c of cars) {
      const rel = (c.s - p.s) * p.dir; if (rel < -25 || rel > 170) continue;
      const slide = c.mode === 'hit' && Math.abs(c.speed) > 3;
      if (!slide && (wet < 0.05 || c.speed < 8)) continue;
      const big = c.len > 6.8 ? 1.7 : 1, n = count('car', slide ? 40 * amount : c.speed * 0.75 * wet * big * amount * (rel > 90 ? 0.5 : 1), dt);
      if (!n) continue;
      route.at(c.s, f); const tx = f.tx * c.dir, tz = f.tz * c.dir;
      for (let i = 0; i < n; i++) {
        const back = c.len * 0.4, d = c.d + (R() < 0.5 ? 1 : -1) * c.wid * 0.42, x = f.x + f.nx * d - tx * back, z = f.z + f.nz * d - tz * back;
        if (slide) { spawn(x, f.y + 0.15, z, tx * c.speed * 0.3 + spread(1), 0.6 + R(), tz * c.speed * 0.3 + spread(1), 1 + R(), 0.4, 2.4 + R(), 0, 1.5, 0.8, 0.8, 0.82, 0.22 * (1 - wet * 0.5), -0.5, f.y, 0, SMOKE); continue; }
        const red = c.dir === p.dir ? night * (c.brake ? 1.6 : 0.4) : 0;
        spawn(x, f.y + 0.15, z, tx * c.speed * 0.6 + spread(0.8), 0.7 + R() * 1.6, tz * c.speed * 0.6 + spread(0.8), 0.6 + R() * 0.7, 0.3 * big, (1.5 + R() * 1.2) * big, 0, 1, 1 + red, 1, 1, 0.12 * wet * (1 - 0.5 * night), 1.2, f.y, 0, SMOKE);
      }
    }
  }

  const effects = {
    flash, spawn,
    update(dt) {
      const st = ctx.game.state; if (st === 'pause' || st === 'photo') return;
      now += dt; uNow.value = now; amount = [0.4, 0.7, 1][ctx.quality.level];
      anchor(ctx.player.pos); light(); hero(dt); others(dt);
      if (fresh) {
        if (fresh >= MAX) ib.clearUpdateRanges();
        else if (from + fresh <= MAX) ib.addUpdateRange(from * STRIDE, fresh * STRIDE);
        else { ib.addUpdateRange(from * STRIDE, (MAX - from) * STRIDE); ib.addUpdateRange(0, (from + fresh - MAX) * STRIDE); }
        ib.needsUpdate = true; from = head; fresh = 0;
      }
    },
  };
  return (ctx.effects = effects);
}
