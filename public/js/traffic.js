// Live traffic around the player: runs js/traffic-sim.js, hands the poses to the vehicle fleet, and places roadside events
// (a broken-down car, roadworks that close a lane).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, clamp, damp, rng } from './core.js';
import { createSim } from './traffic-sim.js';

const CONES = 48;

export function create(ctx) {
  const { route, scene, bus, settings, fleet } = ctx;
  if (!fleet) throw new Error('traffic needs ctx.fleet (vehicles.js)');
  const random = rng((Date.now() / 1000) | 0);
  const sim = createSim({ route, types: fleet.types, random });
  sim.onAdd = (c) => { c.slot = fleet.spawn(c.type, c.color); if (!c.police && !c.wreck) c.v0 *= 0.84 + random() * 0.2; };      // nobody drives at exactly the same speed
  sim.onRemove = (c) => { if (c.slot !== null) fleet.free(c.slot); c.slot = null; };

  const works = createWorks();
  const f = {}, e = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), m = new THREE.Matrix4();
  const lights = { brake: 0, blinkL: 0, blinkR: 0, head: 0, siren: 0, wheelSpin: 0 };

  function draw(c) {
    if (c.slot === null) return;
    route.at(c.s, f);
    pos.set(f.x + f.nx * c.d, f.y + (c.lift || 0), f.z + f.nz * c.d);
    // yaw is + to the right, rotation.y is + to the left
    e.set(-Math.atan(f.grade * c.dir), f.heading + (c.dir < 0 ? Math.PI : 0) - c.yaw, 0);
    c.dive = damp(c.dive || 0, clamp(c.acc, -8, 3) * -0.0025, 6, ctx.dt); e.x += c.dive;
    m.compose(pos, q.setFromEuler(e), one);
    lights.brake = c.brake; lights.blinkL = c.hazard || c.blink < 0 ? 1 : 0; lights.blinkR = c.hazard || c.blink > 0 ? 1 : 0;
    lights.head = c.flash ? 2 : ctx.env.lamps; lights.siren = c.siren || 0; lights.wheelSpin = c.wheel;
    fleet.set(c.slot, m, lights);
  }

  bus.on('teleport', () => { works.clear(); sim.fill(ctx.player); works.plan(); });
  bus.on('horn', sim.warn);
  bus.on('key', (k) => { if (k?.code === 'KeyL') sim.warn(); });
  bus.on('nearmiss', (n) => n?.car && sim.startle(n.car));

  // ---------- roadside events ----------
  function createWorks() {
    const group = new THREE.Group(); group.visible = false; scene.add(group);
    const paint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
    const box = (w, h, d, x, y, z, hex) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
    const ring = (r0, r1, y0, y1, hex) => paint(new THREE.CylinderGeometry(r1, r0, y1 - y0, 14, 1, true).translate(0, (y0 + y1) / 2, 0), hex);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 });
    const cone = mergeGeometries([box(0.46, 0.05, 0.46, 0, 0.025, 0, 0x1a1a1a), ring(0.17, 0.125, 0.05, 0.32, 0xff5a10), ring(0.125, 0.095, 0.32, 0.5, 0xf4f4f0), ring(0.095, 0.075, 0.5, 0.62, 0xff5a10), ring(0.075, 0.06, 0.62, 0.72, 0xf4f4f0), ring(0.06, 0.035, 0.72, 0.85, 0xff5a10)]);
    const cones = new THREE.InstancedMesh(cone, mat, CONES); cones.castShadow = true; cones.frustumCulled = false;
    const board = new THREE.Group();
    const trailer = new THREE.Mesh(mergeGeometries([box(1.9, 0.18, 2.2, 0, 0.55, 0, 0xf2a900), box(0.22, 0.6, 0.6, 1, 0.3, 0, 0x161616), box(0.22, 0.6, 0.6, -1, 0.3, 0, 0x161616), box(0.12, 1.5, 0.12, 0.6, 1.3, 0, 0x33373b), box(0.12, 1.5, 0.12, -0.6, 1.3, 0, 0x33373b), box(2.5, 1.4, 0.12, 0, 2.55, 0, 0x101214)]), mat);
    trailer.castShadow = true;
    const arrow = new THREE.MeshBasicMaterial({ map: canvasTexture(256, 144, (g, w, h) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 13; i++) for (let j = -3; j <= 3; j++) {
        const shaft = i > 3 && j === 0, head = i - Math.abs(j) === 0 || i - Math.abs(j) === 1;      // points left
        if (!shaft && !head) continue;
        const x = 22 + i * 17.5, y = h / 2 + j * 17.5, r = g.createRadialGradient(x, y, 1, x, y, 8); r.addColorStop(0, '#fff2c0'); r.addColorStop(0.6, '#ffb020'); r.addColorStop(1, '#000');
        g.fillStyle = r; g.fillRect(x - 8, y - 8, 16, 16);
      }
    }) });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.3).rotateY(Math.PI).translate(0, 2.55, -0.07), arrow);   // seen from behind the trailer's nose
    board.add(trailer, face);
    const signTex = canvasTexture(256, 256, (g) => {
      g.translate(128, 128); g.rotate(Math.PI / 4); g.fillStyle = '#ff8a00'; g.fillRect(-88, -88, 176, 176); g.strokeStyle = '#111'; g.lineWidth = 5; g.strokeRect(-80, -80, 160, 160); g.rotate(-Math.PI / 4);
      g.fillStyle = '#111'; g.textAlign = 'center'; g.font = '700 30px system-ui, sans-serif'; g.fillText('TRAVAUX', 0, 24);
    });
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, alphaTest: 0.5, roughness: 0.6, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0.12 });
    const sign = new THREE.Group();
    sign.add(new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9).rotateY(Math.PI).translate(0, 1.9, -0.04), signMat), new THREE.Mesh(mergeGeometries([box(0.08, 1.9, 0.08, 0, 0.95, 0, 0x55595d), box(1, 0.08, 0.5, 0, 0.04, 0, 0x22252a)]), mat));
    group.add(cones, board, sign);

    const list = Array.from({ length: CONES }, () => ({ x: 0, e: 0, h: 0, vx: 0, ve: 0, vh: 0, tilt: 0, spin: 0, moving: false }));
    let ev = null, nextAt = 0, travelled = 0, lastS = 0, used = 0;
    const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), ER = new THREE.Euler(), anchor = group.position, F = {};

    function setCone(i) {
      const c = list[i], d = ev.dir;
      route.pos(c.x * d, c.e * d, c.h, P).sub(anchor);
      ER.set(c.tilt, c.spin, c.tilt * 0.6); M.compose(P, Q.setFromEuler(ER), one); cones.setMatrixAt(i, M);
    }
    const put = (x, e) => { if (used < CONES) Object.assign(list[used++], { x, e, h: 0, vx: 0, ve: 0, vh: 0, tilt: 0, spin: 0, moving: false }); };
    function stand(obj, x, e, dir) { route.at(x * dir, F); route.pos(x * dir, e * dir, 0, obj.position).sub(anchor); obj.rotation.y = F.heading + (dir < 0 ? Math.PI : 0); }

    /** A place where nothing else happens: same lane count, no bridge, no gate, no roundabout. */
    function quiet(s, dir) {
      for (let r = -500; r <= 350; r += 50) {
        const x = s + r * dir; if (x < 300 || x > route.length - 300) return false;
        if (route.roundAt(x, 70)) return false;
        const a = route.at(x, F); if (a.kind || a.lanes !== route.laneCount(s)) return false;
      }
      return !route.gates.some((g) => Math.abs(g.s - s) < 600);
    }
    function start() {
      const p = ctx.player, dir = p.dir, s = p.s + dir * 1260;
      if (!quiet(s, dir)) return false;
      const x = s * dir, n = route.laneCount(s), edge = route.edges(s, {}), roadworks = random() < 0.5;
      ev = { dir, x, cars: [], block: null, board: null, roadworks }; used = 0; route.pos(s, 0, 0, anchor);
      board.visible = sign.visible = roadworks;
      const parked = (type, ce, dx, extra) => { const c = sim.make(type, dir, s + dx * dir, n - 1, { mode: 'parked', extra: true, keep: true, wreck: true, ...extra }); c.e = c.te = ce; c.d = ce * dir; c.lo = ce - c.wid / 2; c.hi = ce + c.wid / 2; sim.add(c); if (type.id !== 'arrow-board') sim.onAdd(c); ev.cars.push(c); return c; };
      if (roadworks) {
        const outer = random() < 0.65, lane = outer ? n - 1 : 0, mid = sim.center(lane), w = route.LANE;
        const from = outer ? mid + w / 2 : mid - w / 2, to = outer ? mid - w / 2 + 0.25 : mid + w / 2 - 0.25;
        for (let k = 0; k <= 9; k++) put(x + k * 7, from + (to - from) * (k / 9));
        for (let k = 1; k <= 15; k++) put(x + 63 + k * 9, to);
        ev.block = { dir, lane, x0: x - 5, x1: x + 205 }; sim.blocks.push(ev.block);
        ev.board = parked({ id: 'arrow-board', len: 2.4, wid: 2.3, hgt: 3.2 }, mid, 72, {});
        face.scale.x = outer ? 1 : -1; arrow.side = THREE.DoubleSide;
        const truck = fleet.types.find((t) => /truck|pickup|van/i.test(t.id)); if (truck) parked(truck, mid, 130, { hazard: true, color: 0xf2a900 });
        stand(sign, x - 260, edge.wallOut - 0.9, dir);
      } else {
        const kind = fleet.types.filter((t) => t.len < 5.6 && t.wid > 1 && !/police|taxi/i.test(t.id));
        parked(kind[(random() * kind.length) | 0], (edge.outer + edge.wallOut) / 2, 0, { hazard: true });
        for (let k = 0; k < 6; k++) put(x - 8 - k * 6, edge.outer + 0.45 + k * 0.32);
      }
      cones.count = used; for (let i = 0; i < used; i++) setCone(i);
      cones.instanceMatrix.needsUpdate = true; group.visible = true;
      return true;
    }
    function clear() {
      if (!ev) return;
      for (const c of ev.cars) if (!c.gone) sim.remove(c);
      const i = sim.blocks.indexOf(ev.block); if (i >= 0) sim.blocks.splice(i, 1);
      ev = null; group.visible = false;
    }
    return {
      clear, get active() { return ev; },
      plan(m = 600 + random() * 1200) { travelled = 0; nextAt = m; lastS = ctx.player.s; },
      update(dt) {
        const p = ctx.player;
        travelled += Math.abs(p.s - lastS); lastS = p.s;
        if (!ev) { if (travelled > nextAt && !start()) nextAt = travelled + 60; return; }
        if (p.s * ev.dir - ev.x > 460 || p.dir !== ev.dir) { clear(); this.plan(1800 + random() * 2500); return; }
        arrow.color.setScalar(ctx.time % 1 < 0.6 ? 3 + 2 * ctx.env.night : 0.12);
        if (ev.board) { stand(board, ev.board.x, ev.board.e, ev.dir); board.rotation.y -= ev.board.yaw; }
        // Cones the player drives through fly away.
        const px = p.s * p.dir, pe = p.d * p.dir; let dirty = false;
        for (let i = 0; i < used; i++) {
          const c = list[i], dx = c.x - px, de = c.e - pe;
          if (!c.moving && Math.abs(dx) < p.len / 2 + 0.2 && Math.abs(de) < p.wid / 2 + 0.15 && Math.abs(p.speed) > 2) {
            c.moving = true; c.vx = p.speed * (0.7 + random() * 0.5); c.ve = Math.sign(de) * (2 + random() * 5); c.vh = 2 + Math.abs(p.speed) * (0.04 + random() * 0.06);
            bus.emit('cone', { s: p.s });
          }
          if (!c.moving) continue;
          c.vh -= 9.8 * dt; c.x += c.vx * dt; c.e += c.ve * dt; c.h += c.vh * dt; c.tilt += dt * 9; c.spin += dt * 5;
          if (c.h < 0.12) { c.h = 0.12; c.vh = Math.abs(c.vh) * 0.35; c.vx *= 0.7; c.ve *= 0.7; if (Math.abs(c.vx) < 0.6) { c.moving = false; c.tilt = Math.PI / 2; } }
          setCone(i); dirty = true;
        }
        if (dirty) cones.instanceMatrix.needsUpdate = true;
      },
    };
  }

  const traffic = {
    cars: sim.cars, sim,
    /** The roadside event ahead, or null: {dir, x (= s*dir), roadworks}. */
    get event() { return works.active; },
    update(dt) {
      const st = ctx.game.state;
      if (st === 'drive' || st === 'menu' || st === 'finish') {
        sim.step(dt, ctx.player, ctx.env, settings.get('traffic'));
        if (st === 'drive') works.update(dt);
      }
      if (st !== 'replay') for (const c of sim.cars) draw(c);     // replay.js sets the poses itself
      fleet.flush();
    },
  };
  return (ctx.traffic = traffic);
}
