// Records the last 40 seconds of driving into fixed buffers and plays them back with the cinematic cameras.
// player.js calls apply(dt) in its update during a replay, so cameras and effects see the recorded car like the live one.
import * as THREE from 'three';
import { clamp, lerp } from './core.js';

const SECONDS = 40, RATE = 30, N = SECONDS * RATE;
const POSE = ['s', 'd', 'h', 'yaw', 'vx', 'vy', 'pitch', 'roll', 'heave', 'slope', 'rpm', 'slip', 'slipAngle', 'steer', 'throttle', 'brake', 'ax', 'ay', 'nitro'];   // blended between samples
const FLAGS = ['gear', 'nitroOn', 'air', 'handbrake'];                                                                                                           // taken as they are
const PW = POSE.length + FLAGS.length + 2;                      // + time, cut marker
const CARS = 90, CW = 10;                                       // id s d yaw dir brake hazard blink siren wheel
const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

export function create(ctx) {
  const { route, bus, game } = ctx;
  const pose = new Float64Array(N * PW), cars = new Float64Array(N * CARS * CW), count = new Uint8Array(N);
  const looks = new Map();                                      // car id → {type, color, seen}
  let head = 0, size = 0, clock = 0, since = 0, cut = 1;
  let at = 0, from = null, saved = null, warm = 0;
  const actors = new Map();                                     // car id → fleet slot during the playback
  const f = {}, e = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), m = new THREE.Matrix4();
  const away = new THREE.Matrix4().makeScale(0, 0, 0), dark = { brake: 0, blinkL: 0, blinkR: 0, head: 0, siren: 0, wheelSpin: 0 }, lights = { ...dark };

  const replay = {
    rate: 1,
    get active() { return game.state === 'replay'; },
    /** Seconds that can be played. */
    get length() { return size > 1 ? pose[((head - 1 + N) % N) * PW] - pose[((head - size + N) % N) * PW] : 0; },
    get time() { return at; },
    start, stop, apply, update,
    /** 1 = real time, 0.5 = slow motion. */
    setRate(r) { replay.rate = r; },
  };

  bus.on('putback', () => { cut = 1; });
  // A new start: nothing to play, and nothing to go back to if it came during a replay.
  bus.on('teleport', () => { head = size = 0; looks.clear(); saved = null; });
  bus.on('key', ({ code }) => {
    if (code === 'KeyV') { if (replay.active) stop(); else if (['drive', 'pause', 'finish'].includes(game.state)) start(); } else if (!replay.active) return;
    else if (code === 'Escape' || code === 'Enter') stop();
    else if (code === 'Space') replay.setRate(replay.rate === 1 ? 0.5 : 1);
    else if (code === 'KeyC') ctx.cameras?.cut?.();
  });
  // Whoever ends the replay (this file, the menu, a restart), the live cars and the car's state come back.
  bus.on('state', ({ state, from: was }) => { if (was === 'replay' && state !== 'replay') finish(); });

  // ---------- recording ----------
  function record() {
    const p = ctx.player, o = head * PW;
    pose[o] = clock; pose[o + 1] = cut; cut = 0;
    for (let i = 0; i < POSE.length; i++) pose[o + 2 + i] = p[POSE[i]];
    for (let i = 0; i < FLAGS.length; i++) pose[o + 2 + POSE.length + i] = +p[FLAGS[i]];
    let n = 0;
    const list = ctx.traffic?.cars;
    if (list) for (let i = 0; i < list.length && n < CARS; i++) {
      const c = list[i];
      if (c.slot === null || c.slot === undefined || Math.abs(c.s - p.s) > 600) continue;
      let look = looks.get(c.id);
      if (!look) looks.set(c.id, look = { type: c.type, color: c.color, seen: 0 });
      look.seen = clock;
      const k = (head * CARS + n++) * CW;
      cars[k] = c.id; cars[k + 1] = c.s; cars[k + 2] = c.d; cars[k + 3] = c.yaw || 0; cars[k + 4] = c.dir; cars[k + 5] = +c.brake || 0;
      cars[k + 6] = c.hazard ? 1 : 0; cars[k + 7] = c.blink || 0; cars[k + 8] = +c.siren || 0; cars[k + 9] = c.wheel || 0;
    }
    count[head] = n;
    head = (head + 1) % N; size = Math.min(size + 1, N);
    if (head === 0) for (const [id, look] of looks) if (clock - look.seen > SECONDS + 1) looks.delete(id);
  }

  function update(dt) {
    // After the finish only the roll-out is worth keeping: a parked car would push the drive out of the buffer.
    if (game.state !== 'drive' && !(game.state === 'finish' && ctx.player.speed > 0.5)) return;
    clock += dt; since += dt;
    if (since >= 1 / RATE) { since = Math.min(since - 1 / RATE, 1 / RATE); record(); }
  }

  // ---------- playback ----------
  function start() {
    if (replay.active) return false;
    if (replay.length < 2) { bus.emit('toast', { text: 'Rien à revoir', sub: 'Roule d’abord quelques secondes' }); return false; }
    const p = ctx.player;
    from = game.state; at = 0; warm = 0.25; replay.rate = 1;
    saved = {}; for (const k of [...POSE, ...FLAGS]) saved[k] = p[k];
    for (const c of ctx.traffic?.cars || []) if (c.slot !== null && c.slot !== undefined) ctx.fleet?.set(c.slot, away, dark);
    apply(0);                                                     // the car is at its old place before the cameras cut
    game.set('replay');
    ctx.flush?.();
    return true;
  }
  function stop() { if (replay.active) game.set(from); }
  function finish() {
    for (const slot of actors.values()) ctx.fleet?.free(slot);
    actors.clear();
    if (saved) Object.assign(ctx.player, saved);
    saved = null;
    ctx.player.update(0);
    ctx.traffic?.update?.(0);                                     // draws the live cars again
    ctx.flush?.();
  }

  const row = (i) => ((head - size + i + N) % N);
  function apply(dt) {
    if (!saved) return;
    if (warm > 0) { warm -= dt; dt = 0; }                         // hold the first picture while the roadside streams in
    at += dt * replay.rate;
    const t0 = pose[row(0) * PW], T = t0 + at;
    // Samples are close to evenly spaced: guess the row, then walk to the exact one.
    let i = clamp(Math.floor(at * RATE), 0, size - 2);
    while (i > 0 && pose[row(i) * PW] > T) i--;
    while (i < size - 2 && pose[row(i + 1) * PW] <= T) i++;
    const A = row(i), B = row(i + 1), a = A * PW, b = B * PW;
    if (T > pose[row(size - 1) * PW]) { stop(); return; }
    const k = pose[b + 1] ? 0 : clamp((T - pose[a]) / Math.max(1e-6, pose[b] - pose[a]), 0, 1);
    const p = ctx.player;
    for (let j = 0; j < POSE.length; j++) {
      const x = pose[a + 2 + j], y = pose[b + 2 + j];
      p[POSE[j]] = POSE[j] === 'yaw' ? x + wrap(y - x) * k : lerp(x, y, k);
    }
    for (let j = 0; j < FLAGS.length; j++) { const x = pose[a + 2 + POSE.length + j]; p[FLAGS[j]] = FLAGS[j] === 'gear' ? x : !!x; }
    if (ctx.fleet) playCars(A, B, k);
  }

  function playCars(A, B, k) {
    for (const look of looks.values()) look.live = false;
    for (let i = 0; i < count[A]; i++) {
      const a = (A * CARS + i) * CW, id = cars[a], look = looks.get(id);
      if (!look) continue;
      let b = -1;
      for (let j = 0; j < count[B]; j++) if (cars[(B * CARS + j) * CW] === id) { b = (B * CARS + j) * CW; break; }
      const mix = (n) => (b < 0 ? cars[a + n] : lerp(cars[a + n], cars[b + n], k));
      let slot = actors.get(id);
      if (slot === undefined) { slot = ctx.fleet.spawn(look.type, look.color); if (slot === null || slot === undefined) continue; actors.set(id, slot); }
      look.live = true;
      const dir = cars[a + 4], yaw = b < 0 ? cars[a + 3] : cars[a + 3] + wrap(cars[b + 3] - cars[a + 3]) * k;
      route.at(mix(1), f);
      const d = mix(2);
      v.set(f.x + f.nx * d, f.y, f.z + f.nz * d);
      m.compose(v, q.setFromEuler(e.set(-Math.atan(f.grade * dir), f.heading + (dir < 0 ? Math.PI : 0) - yaw, 0)), one);
      lights.brake = cars[a + 5]; lights.blinkL = cars[a + 6] || cars[a + 7] < 0 ? 1 : 0; lights.blinkR = cars[a + 6] || cars[a + 7] > 0 ? 1 : 0;
      lights.head = ctx.env.lamps; lights.siren = cars[a + 8]; lights.wheelSpin = mix(9);
      ctx.fleet.set(slot, m, lights);
    }
    for (const [id, slot] of actors) if (!looks.get(id)?.live) { ctx.fleet.free(slot); actors.delete(id); }
  }
  return replay;
}
