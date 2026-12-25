// Falling and flying things around the camera (rain streaks, sand grains), lightning, and the cover above us (bridges).
import * as THREE from 'three';
import { clamp, damp } from './core.js';

const BOX = [44, 16, 44];              // metres; the box wraps around the camera
const COUNT = [1100, 2600, 4200];      // streaks per quality level

const VERT = /* glsl */`
attribute vec4 seed;
uniform vec3 uOffset, uBox, uVel, uCamVel;
uniform float uShutter, uWidth;
uniform vec2 uPx;
varying float vA; varying float vSide;
void main() {
  vec3 p = (fract(seed.xyz + uOffset / uBox) - 0.5) * uBox;       // relative to the camera
  vec3 v = uVel * (0.8 + 0.4 * seed.w) - uCamVel;
  mat3 view = mat3(viewMatrix);
  vec3 a = view * p, b = view * (p + v * uShutter);
  // keep both ends in front of the lens, or the quad turns inside out
  a.z = min(a.z, -0.35); b.z = min(b.z, -0.35);
  vec4 ca = projectionMatrix * vec4(a, 1.0), cb = projectionMatrix * vec4(b, 1.0);
  float aspect = uPx.x / uPx.y;
  vec2 d = (cb.xy / cb.w - ca.xy / ca.w) * vec2(aspect, 1.0);
  float l = length(d); d = l > 1e-5 ? d / l : vec2(0.0, 1.0);
  vec4 c = mix(ca, cb, position.y);
  float want = uWidth / c.w, w = max(want, 1.1 / uPx.y);           // never thinner than about a pixel: fade instead of flicker
  c.xy += vec2(-d.y / aspect, d.x) * position.x * w * c.w;
  gl_Position = c;
  vSide = position.x;
  float dist = length(p);
  vA = smoothstep(22.0, 12.0, dist) * smoothstep(0.4, 1.8, -max(a.z, b.z)) * smoothstep(1.6, 4.0, dist) * clamp(want / w * 1.6, 0.25, 1.0) * (0.45 + 0.55 * seed.w) * clamp(0.22 / (l + 0.05), 0.25, 1.0);
}`;
const FRAG = /* glsl */`
uniform vec3 uColor; uniform float uAlpha;
varying float vA; varying float vSide;
void main() { gl_FragColor = vec4(uColor, uAlpha * vA * (1.0 - vSide * vSide)); }`;

export function createWeather(ctx, look) {
  const { scene, camera, bus, uniforms: U, env, route } = ctx;
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const seeds = new Float32Array(COUNT[2] * 4); for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
  const u = { uOffset: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(...BOX) }, uVel: { value: new THREE.Vector3() }, uCamVel: { value: new THREE.Vector3() }, uShutter: { value: 0.02 }, uWidth: { value: 0.004 }, uPx: { value: new THREE.Vector2(1600, 900) }, uColor: { value: new THREE.Color() }, uAlpha: { value: 0 } };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false; mesh.renderOrder = 900; mesh.visible = false; mesh.name = 'rain';
  scene.add(mesh);

  // What spans the road above us: [s, half width in metres].
  const roofs = route.crossings.filter((c) => c.over).map((c) => [c.s, c.foot ? 2.5 : 3 + c.lanes * 1.9]);
  const last = new THREE.Vector3(), vel = new THREE.Vector3(), step = new THREE.Vector3(), off = u.uOffset.value;
  let nextBolt = 6, bolt = -1;
  bus.on('teleport', () => last.set(0, 0, 0));

  return {
    update(dt) {
      const p = ctx.player, frozen = ctx.game.state === 'pause' || ctx.game.state === 'photo';
      let cover = 0; if (p) for (const r of roofs) cover = Math.max(cover, clamp((r[1] + 1.5 - Math.abs(r[0] - p.s)) / 3, 0, 1));
      env.cover = damp(env.cover ?? 0, cover, 14, dt);

      // Lightning: a double flicker now and then, only in rain.
      if (bolt >= 0) {
        bolt += dt;
        look.flash = 0.55 * (Math.exp(-bolt * 16) + (bolt > 0.13 ? 0.8 * Math.exp(-(bolt - 0.13) * 9) : 0));
        if (bolt > 0.9) { bolt = -1; look.flash = 0; }
      } else if (look.rain > 0.9 && !frozen && (nextBolt -= dt) < 0) { nextBolt = 7 + Math.random() * 16; bolt = 0; bus.emit('lightning', { delay: 0.6 + Math.random() * 2.5 }); }
      env.flash = look.flash;

      const amount = Math.max(look.rain, look.dust), dusty = look.dust > look.rain;
      mesh.visible = amount > 0.02;
      if (!mesh.visible) return;
      if (dusty) u.uVel.value.set(15, -0.5, 8); else u.uVel.value.set(1.6, -10.5, 0.8);
      if (!frozen && dt > 0) {
        if (last.lengthSq() > 0) vel.lerp(step.subVectors(camera.position, last).divideScalar(dt).clampLength(0, 110), 0.3);
        last.copy(camera.position);
        // Drops move with the wind and against the camera. Wrapped, so the numbers stay small.
        off.addScaledVector(u.uVel.value, dt).addScaledVector(vel, -dt);
        off.set(off.x % BOX[0], off.y % BOX[1], off.z % BOX[2]);
      }
      u.uCamVel.value.copy(vel);
      u.uShutter.value = dusty ? 0.008 : 0.02;
      u.uWidth.value = 0.006;
      u.uPx.value.set(innerWidth, innerHeight);
      u.uAlpha.value = amount * (dusty ? 0.09 : 0.8) * (1 - env.cover * 0.95);
      const h = U.uFogColor.value, lamp = look.lamps * look.night * 0.5;
      u.uColor.value.setRGB(h.r * 1.35 + lamp, h.g * 1.35 + lamp * 0.92, h.b * 1.35 + lamp * 0.85).addScalar(look.flash);
      geo.instanceCount = Math.round(COUNT[ctx.quality.level] * (dusty ? 0.6 : 1));
    },
  };
}
