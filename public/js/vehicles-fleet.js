// Draws every vehicle except the player's: per type one InstancedMesh for near cars and one for far cars, one mesh for all
// contact shadows and light pools on the road, and one mesh for all lamp glows.
import * as THREE from 'three';
import { TYPES } from './vehicles-types.js';
import { dress, keepAlpha, LAMP } from './vehicles-mat.js';

const CAP = 48, NEAR = [30, 45, 60];             // instances per type and level of detail; near distance in metres per quality level
const PATCHES = 512, GLOWS = 640;
const upload = (a, n) => { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; };
const dynamic = (g, name, count, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };

/** Centre of the left lamp with this id: where the glow sprites go. */
function lampAt(g, id) {
  const M = g.attributes.aMat, P = g.attributes.position, s = [0, 0, 0]; let n = 0;
  for (let i = 0; i < M.count; i++) if (M.getW(i) === id && P.getX(i) >= 0) { s[0] += P.getX(i); s[1] += P.getY(i); s[2] += P.getZ(i); n++; }
  return s.map((v) => v / n);
}

export function createFleet(ctx, atlas) {
  const { scene, camera, env, uniforms } = ctx;
  const nearMat = dress(new THREE.MeshPhysicalMaterial({ map: atlas, clearcoat: 1, clearcoatRoughness: 0.05 }), ctx, 'fleet'), farMat = dress(new THREE.MeshStandardMaterial({ map: atlas }), ctx, 'fleet');
  const root = new THREE.Group(); root.name = 'fleet'; scene.add(root);      // moves with the player, so instance positions stay small numbers

  const models = TYPES.map((t) => {
    let lamps;
    const lods = [0, 1].map((lod) => {
      const g = t.make(lod).geometry(), mesh = new THREE.InstancedMesh(g, lod ? farMat : nearMat, CAP); if (!lod) lamps = { head: lampAt(g, LAMP.head), tail: lampAt(g, LAMP.tail), single: t.wid < 1 }; if (lamps.single) lamps.head[0] = lamps.tail[0] = 0;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = mesh.visible = false; mesh.castShadow = mesh.receiveShadow = !lod; root.add(mesh);
      return { mesh, color: dynamic(g, 'iCol', CAP, 3), state: dynamic(g, 'iState', CAP, 4), misc: dynamic(g, 'iMisc', CAP, 3), n: 0 };
    });
    return { t, lods, lamps, wheel: t.wid < 1 ? 0.3 : t.hgt > 3 ? 0.5 : 0.35, total: t.colors.reduce((a, c) => a + c[1], 0) };
  });
  const index = new Map(TYPES.map((t, i) => [t.id, i])), slots = [], unused = [];
  const patch = patches(), glow = glows(uniforms); root.add(patch.mesh, glow.mesh);
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), ball = new THREE.Sphere(), ahead = new THREE.Vector3();
  const pickColor = (M) => { let r = Math.random() * M.total; for (const [hex, w] of M.t.colors) if ((r -= w) <= 0) return hex; return M.t.colors[0][0]; };

  return {
    types: TYPES.map(({ make, ...t }) => t),
    /** New vehicle; returns its slot. It stays drawn at its last matrix until free(). Without a colour the type picks one of its own. */
    spawn(typeId, color) {
      const k = index.get(typeId); if (k === undefined) throw new Error(`fleet: unknown type ${typeId}`);
      const i = unused.pop() ?? slots.length, o = slots[i] ??= { m: new THREE.Matrix4(), color: new THREE.Color() };
      o.k = k; o.live = true; o.placed = o.moving = false; o.color.set(color ?? pickColor(models[k]));
      o.seed = Math.random(); o.spin = 0; o.roll = null; o.brake = o.blink = o.head = o.siren = 0;
      return i;
    },
    /** lights.wheelSpin = metres rolled so far. */
    set(i, matrix, lights) {
      const o = slots[i]; if (!o?.live) return;
      o.m.copy(matrix); o.placed = true; if (!lights) return;
      o.brake = +lights.brake || 0; o.blink = (lights.blinkL ? 1 : 0) + (lights.blinkR ? 2 : 0); o.head = +lights.head || 0; o.siren = +lights.siren || 0;
      // Limited turn per frame: faster wheels would seem to stand still or run backwards.
      const d = lights.wheelSpin || 0, step = o.roll === null ? 0 : d - o.roll; o.roll = d; o.moving = step > 0.02; o.v = step / Math.max(ctx.dt, 1e-3);
      o.spin = (o.spin + Math.max(-0.38, Math.min(0.38, step / models[o.k].wheel))) % (Math.PI * 2);
    },
    free(i) { const o = slots[i]; if (o?.live) { o.live = false; unused.push(i); } },
    /** Sorts the vehicles into the near and far meshes. Call once per frame after the last set(). */
    flush() {
      const at = ctx.player?.pos ?? camera.position, { x: ox, y: oy, z: oz } = at; root.position.copy(at);
      if (ctx.player) ahead.set(0, 0, 1).applyQuaternion(ctx.player.quat);
      camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const c = camera.position, near = NEAR[ctx.quality.level] ?? 60, night = env.night, dim = Math.max(night, env.rain * 0.5, env.dust * 0.5), t = ctx.time;
      patch.n = glow.n = 0; for (const M of models) M.lods[0].n = M.lods[1].n = 0;
      for (const o of slots) {
        if (!o.live || !o.placed) continue;
        const M = models[o.k], E = o.m.elements, x = E[12], y = E[13], z = E[14], dx = x - c.x, dy = y - c.y, dz = z - c.z, dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        // The camera moves after this call, so the test has some slack. Close vehicles stay for their shadows.
        ball.center.set(x, y + 1, z); ball.radius = M.t.len * 0.6 + 4; if (dist > 30 && !frustum.intersectsSphere(ball)) continue;
        const L = M.lods[dist - M.t.len * 1.2 < near ? 0 : 1]; if (L.n >= CAP) continue;
        const n = L.n++, A = L.mesh.instanceMatrix.array, p = n * 16, C = L.color.array, S = L.state.array, I = L.misc.array;
        for (let q = 0; q < 16; q++) A[p + q] = E[q];
        A[p + 12] -= ox; A[p + 13] -= oy; A[p + 14] -= oz;
        C[n * 3] = o.color.r; C[n * 3 + 1] = o.color.g; C[n * 3 + 2] = o.color.b;
        S[n * 4] = o.brake; S[n * 4 + 1] = o.blink; S[n * 4 + 2] = o.head; S[n * 4 + 3] = o.siren;
        // Alpha for post.js: traffic that goes our way half moves with the camera, so it gets half the motion blur.
        I[n * 3] = o.spin; I[n * 3 + 1] = o.seed; I[n * 3 + 2] = o.moving && E[8] * ahead.x + E[10] * ahead.z > 0.5 ? 1 + 0.9 * Math.min(1, o.v / Math.max(Math.abs(ctx.player.speed), 1)) : 1;

        const rx = x - ox, ry = y - oy, rz = z - oz, facing = -(dx * E[8] + dy * E[9] + dz * E[10]) / (dist || 1);     // > 0: we look at its front
        if (dist < 260) patch.add(E, rx, ry, rz, 0, M.t.wid + 0.9, M.t.len + 1.1, 0, 0, 0, 0.78);
        const H = M.lamps.head, T = M.lamps.tail, first = M.lamps.single ? 1 : -1, far = Math.min(1, 0.4 + dist / 70);
        if (o.head > 0.05) {
          const k = 0.5 * night * o.head; if (night > 0.2 && dist < 220) patch.add(E, rx, ry, rz, M.t.len / 2 + 8, 7.5, 17, k, k * 0.88, k * 0.68, 0);
          if (facing > 0.05) for (let g = first; g <= 1; g += 2) glow.add(E, rx, ry, rz, g * H[0], H[1], H[2] + 0.12, 1, 0.93, 0.8, o.head * dim * Math.min(1, facing * 1.6) * 1.5 * far, 0.85 + dist * 0.008);
        }
        const red = Math.max(o.head * dim * 0.28, o.brake * (0.3 + 0.9 * dim));
        if (red > 0.02 && facing < -0.05) for (let g = first; g <= 1; g += 2) glow.add(E, rx, ry, rz, g * T[0], T[1], T[2] - 0.12, 1, 0.07, 0.03, red * Math.min(1, -facing * 1.6), 0.6 + dist * 0.006);
        if (o.siren && M.t.siren) {
          const f = (t * 1.6 + o.seed) % 1, B = M.t.siren, left = f < 0.5, r = left ? 1 : 0.06, b = left ? 0.05 : 1;       // same rhythm as lampGlow() in the shader
          if ((f * 6) % 1 > 0.4) { glow.add(E, rx, ry, rz, left ? B[0] : -B[0], B[1], B[2], r, 0.08, b, o.siren * (0.9 + dim), 1.5 + dist * 0.012); patch.add(E, rx, ry, rz, 0, 11, 13, r * (0.05 + 0.22 * dim), 0.01, b * (0.05 + 0.28 * dim), 0); }
        }
      }
      for (const M of models) for (const L of M.lods) {
        L.mesh.count = L.n; L.mesh.visible = L.n > 0; if (!L.n) continue;
        upload(L.mesh.instanceMatrix, L.n); upload(L.color, L.n); upload(L.state, L.n); upload(L.misc, L.n);
      }
      patch.done(); glow.done();
    },
  };
}

const quads = (plane) => { const g = new THREE.InstancedBufferGeometry(); g.index = plane.index; g.setAttribute('position', plane.attributes.position); return g; };
/** Quads that lie on the road: dark contact shadows and coloured light pools in one draw call (premultiplied: rgb adds, alpha darkens). */
function patches() {
  const g = quads(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), A = ['iX', 'iZ', 'iC'].map((k) => dynamic(g, k, PATCHES, 4)), [aX, aZ, aC] = A.map((a) => a.array);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...keepAlpha, side: THREE.DoubleSide, forceSinglePass: true, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
    vertexShader: `attribute vec4 iX, iZ, iC; varying vec2 q, s; varying vec4 c;      // iX: centre, width. iZ: forward direction, length
void main() {
  vec3 f = iZ.xyz, r = normalize(cross(f, vec3(0.0, 1.0, 0.0))); q = position.xz * vec2(iX.w, iZ.w); s = vec2(iX.w, iZ.w); c = iC;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(iX.xyz + r * q.x + f * q.y, 1.0);
}`,
    fragmentShader: `varying vec2 q, s; varying vec4 c;
void main() {
  vec2 d = abs(q) - s * 0.5 + vec2(0.75, 0.85), p = q / s; float e = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.3;
  float pool = exp(-dot(p, p) * 14.0) * (1.0 - smoothstep(0.3, 0.5, max(abs(p.x), abs(p.y))));
  gl_FragColor = vec4(c.rgb * pool, c.a * (1.0 - smoothstep(-0.4, 0.4, e)));
}` }));
  mesh.frustumCulled = false; mesh.renderOrder = -1;
  return {
    mesh, n: 0,
    /** ahead = metres in front of the vehicle's centre. */
    add(E, x, y, z, ahead, w, l, r, gr, b, dark) {
      if (this.n >= PATCHES) return; const i = this.n++ * 4;
      aX[i] = x + E[8] * ahead + E[4] * 0.03; aX[i + 1] = y + E[9] * ahead + 0.03; aX[i + 2] = z + E[10] * ahead + E[6] * 0.03; aX[i + 3] = w;
      aZ[i] = E[8]; aZ[i + 1] = E[9]; aZ[i + 2] = E[10]; aZ[i + 3] = l; aC[i] = r; aC[i + 1] = gr; aC[i + 2] = b; aC[i + 3] = dark;
    },
    done() { g.instanceCount = this.n; mesh.visible = this.n > 0; for (const a of A) upload(a, this.n); },
  };
}
/** Soft light sprites in front of lamps. They grow a little with distance, so far traffic reads as strings of light. */
function glows(uniforms) {
  const g = quads(new THREE.PlaneGeometry(1, 1)), A = ['iP', 'iC'].map((k) => dynamic(g, k, GLOWS, 4)), [aP, aC] = A.map((a) => a.array);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...keepAlpha, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, uniforms: { uRain: uniforms.uRain, uDust: uniforms.uDust },
    vertexShader: `attribute vec4 iP, iC; varying vec2 q; varying vec4 c; uniform float uRain, uDust;
void main() { q = position.xy * 2.0; c = iC; vec4 p = modelViewMatrix * vec4(iP.xyz, 1.0); p.xyz *= 1.0 - 0.25 / max(length(p.xyz), 1.0); p.xy += position.xy * iP.w * (1.0 + 0.5 * max(uRain, uDust)); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying vec2 q; varying vec4 c;
void main() { float r = length(q), a = pow(max(1.0 - r, 0.0), 2.6) * 0.55 + exp(-r * r * 60.0) * 1.6; gl_FragColor = vec4(c.rgb * 2.2, a * c.a); }` }));
  mesh.frustumCulled = false; mesh.renderOrder = 4;
  return {
    mesh, n: 0,
    add(E, x, y, z, lx, ly, lz, r, gr, b, a, size) {
      if (this.n >= GLOWS || a < 0.01) return; const i = this.n++ * 4;
      aP[i] = x + E[0] * lx + E[4] * ly + E[8] * lz; aP[i + 1] = y + E[1] * lx + E[5] * ly + E[9] * lz; aP[i + 2] = z + E[2] * lx + E[6] * ly + E[10] * lz; aP[i + 3] = size;
      aC[i] = r; aC[i + 1] = gr; aC[i + 2] = b; aC[i + 3] = a;
    },
    done() { g.instanceCount = this.n; mesh.visible = this.n > 0; for (const a of A) upload(a, this.n); },
  };
}
