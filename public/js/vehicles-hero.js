// Les voitures du joueur : assemblage et animation. Modèles : vehicles-hero-gainde.js (supercar), vehicles-hero-cars.js, vehicles-hero-ville.js.
import * as THREE from 'three';
import { damp, clamp } from './core.js';
import { ramp, mix, sat } from './vehicles-geo.js';
import { CARS, carById } from './cars.js';
import { frein } from './vehicles-hero-kit.js';
import { peindre } from './vehicles-hero-art.js';
import { ndar, medina, teranga } from './vehicles-hero-cars.js';
import { taxi, rapide, pickup } from './vehicles-hero-ville.js';
import { gainde } from './vehicles-hero-gainde.js';
import { dress, ADD, OVER } from './vehicles-mat.js';

export const PAINTS = [['Bleu Atlantique', '#2f5ff5'], ['Turquoise', '#0fb5c9'], ['Rouge', '#d0121b'], ['Magenta', '#c3128f'], ['Orange', '#f26a0c'], ['Blanc nacré', '#eef0ea'], ['Noir', '#0c0e12']];
// ---------- effects that belong to the car ----------
const buffer = (pos, uv, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; };
/** Nitro flames: three crossed cards behind each exhaust. */
function flames(exhausts) {
  const pos = [], uv = [], idx = [];
  exhausts.forEach((e, k) => {
    for (let q = 0; q < 3; q++) {
      const a = (q / 3) * Math.PI, c = Math.cos(a) * 0.075, s = Math.sin(a) * 0.075, b = pos.length / 3;
      pos.push(e.x - c, e.y - s, e.z + 0.04, e.x + c, e.y + s, e.z + 0.04, e.x + c, e.y + s, e.z - 1.5, e.x - c, e.y - s, e.z - 1.5);
      uv.push(k, 0, k + 0.999, 0, k + 0.999, 1, k, 1); idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  });
  return buffer(pos, uv, idx);
}
function flameMesh(uniforms) {
  const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float uTime, uFlame;
void main() {
  float k = floor(vUv.x), x = abs(fract(vUv.x) - 0.5) * 2.0, y = vUv.y / max(uFlame * (0.8 + 0.2 * sin(uTime * 90.0 + k * 2.3)), 0.01);
  float w = mix(0.62, 0.05, y) * (1.0 + 0.15 * sin(uTime * 70.0 + y * 14.0 + k)), a = (1.0 - smoothstep(0.0, w, x)) * (1.0 - smoothstep(0.25, 1.0, y));
  vec3 c = mix(vec3(0.25, 0.55, 3.6), vec3(3.0, 0.75, 0.22), smoothstep(0.35, 0.95, y)) + vec3(2.4, 2.8, 4.0) * (1.0 - smoothstep(0.0, 0.35, x)) * max(1.0 - y, 0.0) * (0.65 + 0.35 * cos(y * 26.0 - uTime * 30.0));
  gl_FragColor = vec4(c * 1.8, a);
}` }));
  m.frustumCulled = false; m.visible = false; return m;
}
/** Light cones that show in dust, rain and night haze. */
function beams([bx, by, bz]) {
  const g = new THREE.CylinderGeometry(1, 0.05, 1, 28, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), q = g.attributes.position, pos = [], uv = [], idx = [];
  for (const x of [bx, -bx]) {
    const b = pos.length / 3;
    for (let i = 0; i < q.count; i++) { const z = q.getZ(i); pos.push(x + q.getX(i) * 1.9 + Math.sign(x) * z * 0.5, by + q.getY(i) * 0.75 - z * 0.3, bz + z * 13); uv.push(0, z); }
    for (const i of g.index.array) idx.push(i + b);
  }
  const geo = buffer(pos, uv, idx); geo.computeVertexNormals(); return geo;
}
function beamMesh(uniforms) {
  const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms,
    vertexShader: 'varying float vL; varying vec3 vN, vV; void main() { vL = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying float vL; varying vec3 vN, vV; uniform float uBeam;
void main() { float f = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(vec3(1.0, 0.94, 0.82), uBeam * pow(f, 1.6) * pow(max(0.0, 1.0 - vL), 2.2) * smoothstep(0.0, 0.12, vL) * smoothstep(0.3, 2.5, length(vV))); }` }));
  m.visible = false; m.renderOrder = 3; return m;
}
/** Soft contact shadow under the body and the tyres. */
function contact() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...OVER, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, uniforms: { uLift: { value: 0 }, uBox: { value: new THREE.Vector2(0.99, 2.19) }, uRoue: { value: new THREE.Vector4(0.84, 1.31, -1.33, 0.13) } },
    vertexShader: 'varying vec2 q; uniform vec2 uBox; void main() { vec3 p = position * vec3(uBox.x * 2.0 + 1.1, 1.0, uBox.y * 2.0 + 1.5); q = p.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
    fragmentShader: `varying vec2 q; uniform float uLift; uniform vec2 uBox; uniform vec4 uRoue;
float box(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
void main() {
  float a = 0.86 * (1.0 - smoothstep(-0.38, 0.34, box(q, uBox - 0.06, 0.35)));
  a = max(a, 0.95 * (1.0 - smoothstep(0.02, 0.24, box(vec2(abs(q.x) - uRoue.x, min(abs(q.y - uRoue.y), abs(q.y - uRoue.z))), vec2(uRoue.w, 0.15), 0.05))));
  gl_FragColor = vec4(vec3(0.0), a * (1.0 - uLift));
}` }));
  m.position.y = 0.022; m.renderOrder = -1; m.frustumCulled = false; return m;
}

function heroGlass() {
  const m = new THREE.MeshPhysicalMaterial({ ...OVER, side: THREE.DoubleSide, forceSinglePass: true, color: 0x040607, roughness: 0.03, specularIntensity: 1, ior: 1.6 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMat; varying float vDark;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDark = aMat.z;');
    // From outside: tinted, a mirror at flat angles. From the driver's seat: nearly clear.
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDark;').replace('#include <opaque_fragment>', `
float tint = vDark > 0.5 ? 0.86 : vDark > 0.3 ? 0.42 : vDark > 0.1 ? 0.12 : 0.72;
diffuseColor.a = gl_FrontFacing ? mix(tint, 1.0, pow(max(0.0, 1.0 - abs(dot(normalize(vViewPosition), normal))), 4.0)) : 0.05;
#include <opaque_fragment>`);
  };
  return m;
}
/** Disc that replaces the spokes at speed. */
function spinBlur(ctx) {
  const m = new THREE.InstancedMesh(new THREE.CircleGeometry(0.72, 40).rotateY(Math.PI / 2), new THREE.ShaderMaterial({ ...OVER, uniforms: { uK: { value: 0 }, uTon: { value: new THREE.Color(0.62, 0.38, 0.1) }, uNight: ctx.uniforms.uNight },
    vertexShader: 'varying vec2 q; void main() { q = position.yz; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 q; uniform float uK, uNight; uniform vec3 uTon;
void main() { float r = length(q), s = (0.62 + 0.12 * sin(r * 31.0) - 0.2 * smoothstep(0.2, 0.6, r)) * (0.7 + 0.5 * pow(abs(cos(atan(q.y, q.x) + 0.6)), 6.0));
  gl_FragColor = vec4(uTon * s * mix(1.1, 0.12, uNight), uK * 0.62 * smoothstep(0.12, 0.2, r) * (1.0 - smoothstep(0.68, 0.72, r))); }` }), 4);
  m.renderOrder = 1; return m;
}

const ATELIER = { gainde, ndar, medina, teranga, taxi, rapide, pickup };
/** Assemble une voiture : géométries, points d'ancrage et cotes. Les modèles sont recentrés, car la boîte de collision l'est aussi. */
function assembler(id) {
  const m = ATELIER[id](), body = m.B.geometry(), glass = m.G.geometry(); body.computeBoundingBox();
  const { min, max } = body.boundingBox, dz = -(min.z + max.z) / 2, tz = (v) => { v.z += dz; return v; };
  body.translate(0, 0, dz); glass.translate(0, 0, dz); body.computeBoundingSphere(); glass.computeBoundingSphere(); m.exhausts.forEach(tz);
  const [vx, vy, vz, vt] = m.volant, [px, py, pz] = m.phares;
  return { body, glass, wheel: m.wheel, brake: frein(), steering: m.steering, exhausts: m.exhausts, eye: tz(m.eye), capot: tz(m.capot), AX: { f: m.q.ax.f + dz, r: m.q.ax.r + dz }, WH: m.q.roue, volant: [vx, vy, vz + dz, vt], braquage: m.braquage, jante: m.jante, ton: new THREE.Color(m.flou),
    phares: beams([px, py, pz + dz]), flamme: flames(m.exhausts), peint: true };
}

/** Creates the player's car and adds it to the scene. */
export function createHero(ctx, atlas) {
  const { env } = ctx, own = { uCar: { value: new THREE.Vector4() }, uCar2: { value: new THREE.Vector4() }, uPaint: { value: new THREE.Color() } };
  const vernis = (map) => dress(new THREE.MeshPhysicalMaterial({ map, clearcoat: 1, clearcoatRoughness: 0.035 }), ctx, 'hero', own);
  const paintMat = vernis(atlas), metalMat = dress(new THREE.MeshStandardMaterial(), ctx, 'hero', own); let garageMat = null;
  const group = new THREE.Group(), body = new THREE.Group(), ground = new THREE.Group(); group.name = 'hero'; group.add(body, ground); ctx.scene.add(group);
  const vide = new THREE.BufferGeometry(), shellMesh = new THREE.Mesh(vide, paintMat), glass = new THREE.Mesh(vide, heroGlass()), steering = new THREE.Mesh(vide, metalMat);
  shellMesh.castShadow = shellMesh.receiveShadow = glass.castShadow = true; glass.renderOrder = 2;
  const wheels = new THREE.InstancedMesh(vide, metalMat, 4), brakes = new THREE.InstancedMesh(vide, metalMat, 4), blur = spinBlur(ctx);
  for (const m of [wheels, brakes, blur]) { m.frustumCulled = false; ground.add(m); }
  wheels.castShadow = wheels.receiveShadow = brakes.receiveShadow = true;
  const uF = { uTime: ctx.uniforms.uTime, uFlame: { value: 0 } }, uB = { uBeam: { value: 0 } }, flame = flameMesh(uF), beam = beamMesh(uB), shadow = contact();
  body.add(shellMesh, glass, steering, flame, beam); ground.add(shadow);

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const st = { spin: 0, brake: 0, heat: 0, flame: 0, steer: 0, head: 0 }, CORNERS = [[1, 'f'], [-1, 'f'], [1, 'r'], [-1, 'r']];
  const pret = new Map(); let M = null, teinte = '#ffffff';
  const hero = {
    group, body, paints: PAINTS, cars: CARS, headlights: { on: false },
    /** Fiche courante (cars.js) et cotes en mètres. */
    car: null, size: { len: 4.55, wid: 1.98, hgt: 1.18 },
    /** Renouvelés par setCar : sorties d'échappement, œil du conducteur, point de vue sur le capot, gerbes (avant gauche, avant droite, arrière gauche, arrière droite). */
    exhausts: [], eye: new THREE.Vector3(), bonnet: new THREE.Vector3(), spray: [],
    /** Peinture ; sans effet sur une voiture non repeignable, mais la teinte est gardée pour la suivante. */
    setPaint(hex) { teinte = hex; if (hero.car?.paintable !== false) own.uPaint.value.set(hex); },
    setCar(id) {
      const car = carById(id); if (hero.car === car) return;
      if (!pret.has(car.id)) pret.set(car.id, assembler(car.id));
      M = pret.get(car.id); hero.car = car; [hero.size.len, hero.size.wid, hero.size.hgt] = car.size;
      if (M.peint) garageMat ??= vernis(peindre());
      shellMesh.material = M.peint ? garageMat : paintMat; shellMesh.geometry = M.body; glass.geometry = M.glass; steering.geometry = M.steering; wheels.geometry = M.wheel; brakes.geometry = M.brake; flame.geometry = M.flamme; beam.geometry = M.phares;
      steering.position.set(M.volant[0], M.volant[1], M.volant[2]); steering.rotation.set(M.volant[3], Math.PI, 0);
      blur.material.uniforms.uTon.value.copy(M.ton); const S = shadow.material.uniforms; S.uBox.value.set(car.size[1] / 2, car.size[0] / 2 - 0.08); S.uRoue.value.set(M.WH.f.x, M.AX.f, M.AX.r, M.WH.r.w * 0.42);
      hero.exhausts = M.exhausts; hero.eye = M.eye; hero.bonnet = M.capot; hero.spray = CORNERS.map(([g, k]) => new THREE.Vector3(g * M.WH[k].x, 0.06, M.AX[k] - 0.3));
      own.uPaint.value.set(car.paintable ? teinte : car.paint); st.heat = 0;
    },
    update(dt) {
      const p = ctx.player; if (!p) return;
      const V = p.speed || 0, speed = Math.abs(V), t = ctx.time, bump = Math.min(1, speed / 55);
      group.position.copy(p.pos); group.quaternion.copy(p.quat);
      // player.quat has the dive and the roll of the body. The wheels and the contact shadow take them out again and stay on the road.
      ground.quaternion.setFromEuler(e.set(0, 0, p.roll || 0)).multiply(q.setFromEuler(e.set(-(p.pitch || 0), 0, 0)));
      ground.position.y = -(p.heave || 0) * 0.4;
      const { WH, AX } = M, tremble = hero.car.id === 'rapide' ? 0.0022 * (1 - bump) : 0;     // le vieux moteur secoue la caisse au ralenti
      body.position.y = bump * 0.003 * (Math.sin(t * 23) + Math.sin(t * 37.3)) + tremble * Math.sin(t * 41);
      // The drawn spin is limited, or five spokes would seem to turn backwards at speed; the blur disc takes over.
      st.spin = (st.spin + clamp(V / WH.r.r, -22, 22) * dt) % (Math.PI * 2); st.steer = damp(st.steer, p.steer || 0, 14, dt);
      const lock = -st.steer * mix(0.5, 0.1, Math.min(1, speed / 40));
      for (let i = 0; i < 4; i++) {
        const [g, k] = CORNERS[i], W = WH[k], yaw = (k === 'f' ? lock : 0) + (g < 0 ? Math.PI : 0);
        v.set(g * W.x, W.r + bump * 0.005 * Math.max(0, Math.sin(t * (29 + i * 5) + i * 2)), AX[k]); sc.set(W.w, W.r, W.r);
        wheels.setMatrixAt(i, m4.compose(v, q.setFromEuler(e.set(st.spin * g, yaw, 0)), sc));
        brakes.setMatrixAt(i, m4.compose(v, q.setFromEuler(e.set(k === 'f' ? -1.9 * g : 1.25 * g, yaw, 0)), sc));
        v.x += g * W.w * 0.4; sc.y = sc.z = W.r * M.jante / 0.735; blur.setMatrixAt(i, m4.compose(v, q.setFromEuler(e.set(0, yaw, 0)), sc));
      }
      wheels.instanceMatrix.needsUpdate = brakes.instanceMatrix.needsUpdate = blur.instanceMatrix.needsUpdate = true;
      const K = ramp(12, 32, speed); blur.material.uniforms.uK.value = K; blur.visible = K > 0.01;
      steering.rotation.z = -st.steer * M.braquage;   // the wheel faces the driver, so a right turn is negative
      // Lamps. The player module decides about the headlights; p.blink (-1 left, 1 right, 2 hazard) is optional.
      const braking = p.brake > 0.05 && V > -0.5 ? 1 : 0; st.brake = damp(st.brake, braking, 30, dt);
      hero.headlights.on = p.headlights ?? env.night > 0.3; st.head = damp(st.head, hero.headlights.on ? 1 : 0, 9, dt);
      own.uCar.value.set(st.brake, p.blink === -1 || p.blink === 2 ? 1 : 0, p.blink >= 1 ? 1 : 0, st.head);
      st.heat = clamp(st.heat + (braking * Math.min(1, speed / 45) * 0.6 - 0.14) * dt, 0, 1);
      own.uCar2.value.set(V < -0.3 ? 1 : 0, st.heat * st.heat, 0, 0);
      st.flame = damp(st.flame, p.nitroOn ? 1 : 0, p.nitroOn ? 18 : 9, dt); uF.uFlame.value = st.flame; flame.visible = st.flame > 0.03;
      uB.uBeam.value = Math.max(env.night * 0.05, env.dust * 0.12, env.rain * 0.07) * Math.max(env.night, 0.4) * st.head; beam.visible = uB.uBeam.value > 0.004;
      shadow.material.uniforms.uLift.value = sat((p.h || 0) * 1.2);
    },
  };
  hero.setPaint(ctx.settings.get('paint')); hero.setCar(ctx.settings.get('car')); ctx.bus.on('setting:paint', hero.setPaint); ctx.bus.on('setting:car', hero.setCar);
  return hero;
}
