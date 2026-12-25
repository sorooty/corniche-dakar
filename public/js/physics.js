// The player's car as pure numbers: no three.js scene, no DOM, so tools/test-drive.mjs can run it in node.
// The car lives in road coordinates. `yaw` is the nose angle against the road, so when the road bends and the driver
// does nothing, the car keeps going straight and drifts to the outside, as a real one does.
// Internally: S = metres in the travel direction, e = metres to the right of the travel direction (e = d * dir).
import { clamp, damp, lerp, smooth } from './core.js';

const HZ = 120;
const G = 9.81;
let GRIP = 13.5;                 // m/s² of tyre grip on dry asphalt
let TRACTION = 9.9;              // m/s² the driven wheels can put down
let POWER = 418;                 // W per kg
let DRAG = 0.00069, BRAKE = 1, LEAN = 1;
const ROLL = 0.12;
const NITRO_POWER = 1.62, NITRO_SECONDS = 5, NITRO_REFILL = 1 / 40;
const GEARS = [0, 20, 32, 45, 58, 71, 84, 101];
let GEAR_TOP = GEARS; // m/s at the red line, gears 1..7
const IDLE = 0.12;
const TYRE = 13;                   // 1/s: how fast the tyres remove sideways speed below their grip limit
const WHEELBASE = 2.65, LOCK = 0.55;
const CREST_G = 3.1;               // m/s²: lighter than real gravity, because the real bridges are too flat for any airtime
const MAX_REVERSE = 12;
const END_ROOM = 15;               // metres kept free at both ends of the road

const scratch = {}, scratch2 = {}, edge = {}, between = { lo: 0, hi: 0, turnLo: 0, turnHi: 0 };

export function createPhysics(route, emit = () => {}) {
  const c = {
    s: 100, d: 8, h: 0, dir: 1, yaw: 0, len: 4.55, wid: 1.98, hgt: 1.18,
    vx: 0, vy: 0, rate: 0,          // speed along the nose, sideways speed (+ right), yaw rate (+ right)
    vh: 0, air: false,              // vertical speed (world) and flag for no road contact
    steer: 0, throttle: 0, brake: 0, handbrake: 0,
    gear: 1, rpm: IDLE, shift: 0, nitro: 1, nitroOn: false,
    slip: 0, slipAngle: 0, drift: 0,
    pitch: 0, roll: 0, pitchV: 0, rollV: 0, heave: 0, heaveV: 0, slope: 0,
    ax: 0, ay: 0,                   // felt accelerations: weight transfer, cameras, audio
    ghost: 0,                       // seconds without traffic collisions after a reset
    get speed() { return c.vx; },
    set speed(v) { c.vx = v; c.vy = 0; },
    /** Applique la fiche d'une voiture de cars.js. */
    setSpec({ spec: q, size }) { GRIP = 13.5 * q.grip; TRACTION = 9.9 * q.traction; POWER = 418 * q.power; DRAG = 0.00069 * q.drag; BRAKE = q.brake; LEAN = q.lean; GEAR_TOP = GEARS.map((v) => v * q.gears); [c.len, c.wid, c.hgt] = size; },
    get topSpeed() { return Math.min(GEAR_TOP[7], Math.cbrt(POWER / DRAG)); },
    place, step, collide, reset, autoSteer, addNitro(n) { c.nitro = clamp(c.nitro + n, 0, 1); },
  };
  let pedal = 0;                    // gas as the gearbox sees it: a short lift must not cause an upshift
  let stuck = 0, wrongWay = 0, crashWait = 0, scrapeWait = 0, others = null;

  const roadY = (s) => route.at(s, scratch2).y;

  function place(s, dir, d = route.laneD(s, 1, dir)) {
    Object.assign(c, { s, dir, d, h: 0, yaw: 0, vx: 0, vy: 0, rate: 0, vh: 0, air: false, gear: 1, rpm: IDLE, shift: 0, nitroOn: false,
      steer: 0, throttle: 0, brake: 0, handbrake: 0, slip: 0, slipAngle: 0, drift: 0, pitch: 0, roll: 0, pitchV: 0, rollV: 0, heave: 0, heaveV: 0, ax: 0, ay: 0, ghost: 0 });
    c.slope = (roadY(s + 1.5) - roadY(s - 1.5)) / 3 * dir;
    stuck = wrongWay = crashWait = scrapeWait = pedal = 0;
  }

  /** Puts the car back in a lane, rolling, at the nearest place that no vehicle takes. */
  function reset() {
    const n = route.laneCount(c.s), e = c.d * c.dir;
    const mine = clamp(Math.round((e - route.median(c.s) - route.INNER) / route.LANE - 0.5), 0, n - 1);
    const nitro = c.nitro, s0 = clamp(c.s, 40, route.length - 40);
    let s = s0, lane = mine, found = false;
    for (let back = 0; back <= 160 && !found; back += 5) for (let k = 0; k < n && !found; k++) {
      const q = clamp(s0 - back * c.dir, 40, route.length - 40), L = (mine + k) % n;
      if (roomAt(q, L)) { s = q; lane = L; found = true; }
    }
    place(s, c.dir, route.laneD(s, lane, c.dir));
    c.nitro = nitro; c.vx = 10; c.gear = 1; c.ghost = found ? 0 : 2; c.yaw = laneTurn(c.s);
  }
  function roomAt(s, lane) {
    if (others) for (const o of others) {
      if (o.dir !== c.dir || Math.abs(Math.abs(o.d) - Math.abs(route.laneD(o.s, lane, c.dir))) > (o.wid + c.wid) / 2 + 0.5) continue;
      const gap = (o.s - s) * c.dir, len = (o.len + c.len) / 2;
      if (gap > -len - 4 - Math.max(0, o.speed - 10) * 1.6 && gap < len + 6) return false;
    }
    return true;
  }

  /** Largest sideways acceleration the steering asks for: a bit less than the grip, so normal steering never slides. */
  const steerLimit = (v, mu) => mu * lerp(0.95, 0.8, smooth(20, 75, v));

  /** Angle des voies contre l'axe de la route : elles s'écartent autour des îlots. */
  const laneTurn = (s) => Math.atan(route.bulgeSlope(s) * c.dir);

  /** Steering that keeps the car at lateral position d (d may follow route.laneD(s)). Used after the finish line and by tests. */
  function autoSteer(d, grip = 1) {
    const v = Math.max(5, Math.abs(c.vx)), ahead = c.s + c.vx * 0.08 * c.dir, k = route.at(c.s, scratch).curv * c.dir + route.bulgeBend(ahead);
    const yawWish = laneTurn(c.s) + clamp((d - c.d) * c.dir * 0.9 / v, -0.25, 0.25);
    return clamp((k * v + (yawWish - c.yaw) * 2.5) * v / steerLimit(v, GRIP * grip), -1, 1);
  }

  function step(dt, input, grip = 1) {
    if (!(dt > 0)) return;
    const n = Math.max(1, Math.ceil(dt * HZ - 1e-6));
    for (let i = 0; i < n; i++) sub(dt / n, input, grip);
  }

  function sub(dt, input, grip) {
    const f = route.at(c.s, scratch), k = f.curv * c.dir, mu = GRIP * grip;
    const v = Math.abs(c.vx), sgn = c.vx < 0 ? -1 : 1;
    c.steer = clamp(input.steer || 0, -1, 1);
    c.handbrake = input.handbrake ? 1 : 0;

    // ---- pedals: S brakes first, then reverses; W does the opposite when rolling backwards
    let gas = clamp(input.throttle || 0, 0, 1), brake = clamp(input.brake || 0, 0, 1), reverse = 0;
    if (c.vx < 0.4 && brake > 0.05 && gas < 0.05) { reverse = brake; brake = 0; } else if (c.vx < -0.4 && gas > 0.05) { brake = gas; gas = 0; }
    c.throttle = Math.max(gas, reverse); c.brake = brake;

    // ---- nitro
    const wasOn = c.nitroOn;
    c.nitroOn = !!input.nitro && gas > 0.05 && c.nitro > (wasOn ? 0 : 0.06) && c.vx > 3;
    c.nitro = clamp(c.nitro + (c.nitroOn ? -dt / NITRO_SECONDS : dt * NITRO_REFILL), 0, 1);
    if (c.nitroOn !== wasOn) emit('nitro', { on: c.nitroOn });

    // ---- gearbox
    const old = c.gear, kick = gas > 0.85 ? 0.86 : 0.66;
    pedal = Math.max(gas, pedal - dt / 4);
    if (c.vx < -0.3) c.gear = -1;
    else if (c.gear < 1) c.gear = 1;
    else if (c.shift <= 0 && !c.air) {
      if (c.gear < 7 && c.vx > GEAR_TOP[c.gear] * (0.72 + 0.25 * pedal)) c.gear++;
      else if (c.gear > 1 && c.vx < GEAR_TOP[c.gear - 1] * kick * (0.72 + 0.25 * gas)) c.gear--;
    }
    if (c.gear !== old) { c.shift = 0.11; emit('gear', { gear: c.gear }); }
    c.shift = Math.max(0, c.shift - dt);
    const free = c.gear < 0 ? v / MAX_REVERSE * 0.6 : v / GEAR_TOP[c.gear];
    // The clutch slips at the start, so the revs rise before the car is fast.
    const revs = clamp(Math.max(free, IDLE + (c.gear === 1 ? gas * 0.42 * (1 - smooth(0, 11, v)) : 0), c.air ? 0.6 * gas : 0), IDLE, 1);
    c.rpm = damp(c.rpm, revs, 16, dt);

    // ---- forces along the nose
    let ax = 0;
    if (!c.air) {
      const punch = 0.86 + 0.14 * smooth(0.25, 0.8, c.rpm);
      const engine = Math.min(TRACTION * (c.nitroOn ? 1.25 : 1) * Math.min(1, grip * 1.05), POWER * punch * (c.nitroOn ? NITRO_POWER : 1) / Math.max(v, 1));
      ax += gas * engine * (c.shift > 0 ? 0.35 : 1);
      if (reverse) ax -= reverse * 6 * (1 - smooth(MAX_REVERSE - 2, MAX_REVERSE, v));
      let stop = brake * Math.min(mu, 14) * BRAKE + c.handbrake * 4.5 * grip + ROLL;
      if (gas < 0.05 && !reverse) stop += 0.5 + 1.1 * c.rpm;                                   // engine braking
      ax -= sgn * Math.min(stop, v / dt);                                                      // never past standstill
      ax -= G * c.slope * 0.6;
      if (v < 0.3 && !gas && !reverse) ax = -c.vx / dt;                                        // parked cars do not creep on slopes
    }
    ax -= DRAG * c.vx * v;

    // ---- sideways: tyres push against the slide up to their grip
    const angle = v > 2 ? Math.atan2(-c.vy, v) : 0;                                            // nose right of the motion = +
    if (c.handbrake && Math.abs(c.steer) > 0.15 && c.vx > 9 && !c.air) c.drift = damp(c.drift, 1, 9, dt);
    else if (Math.abs(angle) < 0.09 || c.vx < 6) c.drift = damp(c.drift, 0, 6, dt);
    else if (gas < 0.3 && !c.handbrake) c.drift = damp(c.drift, 0, 2.5, dt);
    else c.drift = damp(c.drift, 0, 0.35, dt);
    const side = mu * lerp(1, 0.78, c.drift);
    const ay = c.air ? 0 : clamp(-c.vy * TYRE, -side, side);

    // ---- yaw
    let want;
    const limit = steerLimit(v, mu);
    const grab = Math.sign(c.vx) * c.steer * Math.min(v * Math.tan(LOCK) / WHEELBASE, limit / Math.max(v, 1));
    // With the wheel released the nose slowly lines up with the road. It is weak on purpose: bends still need steering.
    const line = c.vx > 4 && Math.abs(c.yaw) < 1.2 ? -Math.sin(c.yaw - laneTurn(c.s)) * 1.9 * (1 - Math.abs(c.steer)) ** 2 : 0;
    want = grab + line;
    if (c.drift > 0.02) {
      // In a drift the steering chooses the slide angle, not the yaw rate: opposite lock closes the slide and the car cannot spin.
      const wish = c.steer * lerp(0.72, 0.34, smooth(20, 75, v));
      want = lerp(want, ay / Math.max(v, 4) + (wish - angle) * 4.2, c.drift);
    }
    c.rate = damp(c.rate, want, c.air ? 0.6 : 11, dt);

    // ---- integrate in the car's own axes, then along the road
    const fx = c.vx, fy = c.vy;
    c.vx += (ax + c.rate * fy) * dt;
    c.vy += (ay - c.rate * fx) * dt;
    const cos = Math.cos(c.yaw), sin = Math.sin(c.yaw);
    let e = c.d * c.dir;
    const ds = (c.vx * cos - c.vy * sin) / Math.max(0.5, 1 - k * e);
    e += (c.vx * sin + c.vy * cos) * dt;
    c.yaw += (c.rate - k * ds) * dt;
    if (c.yaw > Math.PI) c.yaw -= 2 * Math.PI; else if (c.yaw < -Math.PI) c.yaw += 2 * Math.PI;
    const s0 = c.s, y0 = f.y + c.h;
    c.s += ds * c.dir * dt;

    // ---- soft block at both ends
    if ((c.s < END_ROOM && ds * c.dir < 0) || (c.s > route.length - END_ROOM && ds * c.dir > 0)) {
      c.vx = damp(c.vx, 0, 9, dt); c.vy = damp(c.vy, 0, 9, dt); c.s = clamp(c.s, 0, route.length);
    }

    // ---- barriers
    const { lo, hi } = room();
    crashWait -= dt; scrapeWait -= dt;
    if (e < lo || e > hi) { const right = e > hi; e = right ? hi : lo; wall(right ? 1 : -1, right ? between.turnHi : between.turnLo, dt); }
    c.d = e * c.dir;

    // ---- height: the road carries the car; over a crest at very high speed it can lose contact
    const y1 = roadY(c.s), rise = (y1 - f.y) / dt;
    if (Math.abs(c.s - s0) > 5) c.vh = rise;
    const fall = c.vh - CREST_G * dt, y = y0 + fall * dt;
    if (y > y1 + 1e-5 && v > 45) { c.h = y - y1; c.vh = fall; c.air = c.h > 0.02; }
    else {
      const hit = rise - fall;
      if (c.air && hit > 0.4) { c.heaveV -= Math.min(hit, 4) * 0.5; emit('land', { force: clamp(hit / 4, 0, 1) }); }
      c.h = 0; c.vh = rise; c.air = false;
    }
    if (!c.air) c.slope = damp(c.slope, (roadY(c.s + 1.5) - roadY(c.s - 1.5)) / 3 * c.dir, 20, dt);

    // ---- body on its springs: squat, dive, lean
    c.ax = damp(c.ax, ax, 12, dt); c.ay = damp(c.ay, ay, 12, dt);
    c.pitchV += ((-c.ax * 0.0033 * LEAN - c.pitch) * 130 - c.pitchV * 13) * dt; c.pitch += c.pitchV * dt;   // + = nose down
    c.rollV += ((c.ay * 0.0042 * LEAN - c.roll) * 130 - c.rollV * 13) * dt; c.roll += c.rollV * dt;         // + = leans left (to the outside of a right bend)
    c.heaveV += (-c.heave * 180 - c.heaveV * 14) * dt; c.heave = clamp(c.heave + c.heaveV * dt, -0.09, 0.12);

    c.slipAngle = angle;
    const spin = gas > 0.7 && v < 9 && c.gear === 1 ? 0.35 * (1 - v / 9) : 0;
    c.slip = c.air ? 0 : damp(c.slip, clamp(Math.max((Math.abs(angle) - 0.07) / 0.4, spin, c.handbrake && v > 6 ? 0.45 : 0), 0, 1), 12, dt);
    c.ghost = Math.max(0, c.ghost - dt);

    // ---- help when stuck against something, or turned around
    // The pedals as pressed: while the car bounces back from a barrier, the gas counts as a brake above.
    const push = Math.abs((input.throttle || 0) - (input.brake || 0)) > 0.3;
    stuck = push && v < 1 ? stuck + dt : 0;
    wrongWay = Math.abs(c.yaw) > 1.9 && c.vx > 3 ? wrongWay + dt : 0;
    if (stuck > 2.5 || wrongWay > 3) { reset(); emit('putback', {}); }
  }

  /** Range of e in which the car, as it is turned now, fits between the kerbs. turnLo, turnHi: angle of each kerb against the road. */
  function room() {
    route.edges(c.s + 1, edge); const lo = edge.wallIn, hi = edge.wallOut;
    route.edges(c.s - 1, edge);
    between.turnLo = Math.atan((lo - edge.wallIn) / 2 * c.dir); between.turnHi = Math.atan((hi - edge.wallOut) / 2 * c.dir);
    route.edges(c.s, edge);
    between.lo = edge.wallIn + half(between.turnLo); between.hi = edge.wallOut - half(between.turnHi);
    return between;
  }
  /** Half the width the car takes beside a kerb that stands at angle a, measured across the road. */
  const half = (a) => (c.wid / 2 * Math.abs(Math.cos(c.yaw - a)) + c.len / 2 * Math.abs(Math.sin(c.yaw - a))) / Math.cos(a);

  /** Contact with a kerb or wall. side: +1 = the one on the car's right, a = its angle against the road. */
  function wall(side, a, dt) {
    const cos = Math.cos(c.yaw - a), sin = Math.sin(c.yaw - a);
    let along = c.vx * cos - c.vy * sin, out = (c.vx * sin + c.vy * cos) * side;
    if (out <= 0) return;
    const speed = Math.abs(along);
    if (out > 5.5) {
      const force = clamp(out / 22, 0.2, 1);
      along *= 1 - 0.45 * force; out *= -0.32;
      c.yaw = lerp(c.yaw, a, 0.5); c.rate = -side * (0.5 + force) * 0.5; c.drift = 0;
      c.rollV += side * force * 1.2; c.heaveV += force * 0.5;
      if (crashWait <= 0) { crashWait = 0.45; emit('crash', { force, with: 'wall', side }); }
    } else {
      // Glancing: slide along the kerb, lose a little speed, point back along the road.
      along -= Math.sign(along) * Math.min(speed, out * 0.35 + 5 * dt);
      out = -Math.max(0.5, out * 0.15);                                                        // a small push off, so a released car does not stay on the kerb
      if ((c.yaw - a) * side > 0 && Math.abs(c.yaw - a) < 1.3) { c.yaw = damp(c.yaw, a, 10, dt); if (c.rate * side > 0) c.rate = 0; }
      if (scrapeWait <= 0 && speed > 3) { scrapeWait = 0.08; emit('scrape', { side, speed }); }
    }
    toCar(along, out * side, a);
  }
  function toCar(along, right, a = 0) {
    const cos = Math.cos(c.yaw - a), sin = Math.sin(c.yaw - a);
    c.vx = along * cos + right * sin; c.vy = right * cos - along * sin;
  }

  /** Oriented-box contacts with other vehicles, solved in the travel frame. Vehicles stay on their own controller: they get an impulse. */
  function collide(cars) {
    others = cars;
    if (c.ghost > 0) return null;
    let hitCar = null; const k = route.at(c.s, scratch).curv * c.dir;
    for (let i = 0; i < cars.length; i++) {
      const o = cars[i], ds = (o.s - c.s) * c.dir, m = 1 - k * (o.d + c.d) / 2 * c.dir, x = ds * m, reach = (o.len + c.len) / 2 + 1;
      if (!(Math.abs(x) <= reach)) continue;                                                   // also skips a broken (NaN) position
      if (c.h > (o.hgt || 1.5)) continue;
      const y = (o.d - c.d) * c.dir + 0.5 * k * ds * ds;                                        // the road bends between the two
      if (!(Math.abs(y) <= (o.wid + c.wid) / 2 + 4)) continue;
      const same = o.dir === c.dir ? 1 : -1, oyaw = (o.yaw || 0) + (same < 0 ? Math.PI : 0) + k * ds;
      const hit = boxes(x, y, c.yaw, c.len / 2, c.wid / 2, oyaw, o.len / 2, o.wid / 2);
      if (!hit) continue;
      const cos = Math.cos(c.yaw), sin = Math.sin(c.yaw);
      const px = c.vx * cos - c.vy * sin, py = c.vx * sin + c.vy * cos, ox = o.speed * same;
      // Move out of the contact, but not into a barrier.
      c.s += -hit.nx * hit.depth / m * c.dir;
      const { lo, hi } = room();
      c.d = clamp(c.d * c.dir - hit.ny * hit.depth, lo, hi) * c.dir;
      const into = (px - ox) * hit.nx + py * hit.ny;
      if (into <= 0) continue;
      const mo = 0.55 + (o.len * o.wid * (o.hgt || 1.5)) / 16, share = mo / (1 + mo);          // the other car's mass against ours (1)
      const j = into * 1.25;
      const force = clamp(into / 26, 0, 1);
      toCar(px - j * share * hit.nx, py - j * share * hit.ny);
      // The push acts between the two centres, off the line of motion: both cars turn a little.
      const twist = (x * hit.ny - y * hit.nx) * j * 0.05;
      c.rate -= clamp(twist * share, -1.2, 1.2);
      c.rollV += clamp(hit.ny * into * 0.08, -1, 1); c.drift = 0;
      const dv = j * (1 - share);
      if (o.hit) o.hit(dv * hit.nx * c.dir, dv * hit.ny * c.dir, clamp(-twist * (1 - share), -2, 2));
      else o.speed = Math.max(0, o.speed + dv * hit.nx * same);
      if (into < 2.5) { if (scrapeWait <= 0) { scrapeWait = 0.12; emit('scrape', { side: Math.sign(hit.ny) || 1, speed: Math.abs(c.vx) }); } }
      else if (crashWait <= 0) { crashWait = 0.35; emit('crash', { force: Math.max(0.12, force), with: o, side: Math.sign(hit.ny) }); hitCar = o; }
    }
    return hitCar;
  }

  place(c.s, c.dir);
  return c;
}

// Separating axis test for two boxes in a plane. Box A sits at the origin, box B at (x, y); angles turn from x towards y.
// Returns the normal from A to B and the overlap, or null.
const res = { nx: 0, ny: 0, depth: 0 };
export function boxes(x, y, a, la, wa, b, lb, wb) {
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  const cd = Math.abs(ca * cb + sa * sb), sd = Math.abs(ca * sb - sa * cb);
  res.depth = Infinity;
  for (let i = 0; i < 4; i++) {
    const ax = i === 0 ? ca : i === 1 ? -sa : i === 2 ? cb : -sb, ay = i === 0 ? sa : i === 1 ? ca : i === 2 ? sb : cb;
    const ra = i === 0 ? la : i === 1 ? wa : i === 2 ? la * cd + wa * sd : la * sd + wa * cd;
    const rb = i === 0 ? lb * cd + wb * sd : i === 1 ? lb * sd + wb * cd : i === 2 ? lb : wb;
    const p = x * ax + y * ay, depth = ra + rb - Math.abs(p);
    if (depth <= 0) return null;
    if (depth < res.depth) { res.depth = depth; const g = p < 0 ? -1 : 1; res.nx = ax * g; res.ny = ay * g; }
  }
  return res;
}
