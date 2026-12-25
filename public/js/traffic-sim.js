// Traffic logic without any DOM or three.js scene, so tools/test-traffic.mjs can run it in node.
// Inside the simulation a car lives in lane coordinates of its own carriageway:
//   x = s * dir (always grows while driving), e = metres to the right of the median's axis on the plain cross section.
// Aux ronds-points tout s'écarte de route.bulge(s) : d = (e + bulge) * dir. Les voies restent donc droites en (x, e).
import { clamp, damp, rng } from './core.js';
import { boxes } from './physics.js';

const KMH = 1 / 3.6;
const AHEAD = 1000, BEHIND = 240, SPAWN = 780;       // live range around the player, and the nearest distance ahead where a car may appear
const COUNTS = { calm: [18, 14], normal: [44, 32], heavy: [66, 48] };   // cars [our direction, oncoming]
const MARGIN = 0.1;                                   // sideways clearance that still counts as "in my way"
const HEAVY_LEN = 6.8;


/** Acceleration of the intelligent driver model: v own speed, gap to the leader, dv closing speed. */
function idm(c, v, v0, gap, dv) {
  const want = (c.heavy ? 3 : 2.5) + Math.max(0, v * c.T + (v * dv) / (2 * Math.sqrt(c.a * c.b)));
  const q = want / Math.max(gap, 0.1);
  return clamp(c.a * Math.max(1 - (v / v0) ** 4, -1) - c.a * q * q, -8.5, c.a);
}

export function createSim({ route, types, random = rng(11) }) {
  const { N, STEP, length } = route;
  const maxLanes = Math.max(...route.lanes);
  const idx = (s) => clamp(Math.round(s / STEP), 0, N - 1);
  const rand = (a, b) => a + random() * (b - a);
  const center = (lane) => route.laneD(0, lane, 1);

  // ---------- road facts, precomputed ----------
  // Usable lanes: the edge line moves over 120 m around a change, so a lane counts only where it has its full width.
  const avail = new Uint8Array(N);
  for (let i = 0; i < N; i++) { let m = 99; for (let k = -7; k <= 7; k++) m = Math.min(m, route.lanes[clamp(i + k, 0, N - 1)]); avail[i] = m; }
  // laneEnd[dir][lane][i]: metres from sample i to the end of that lane in the travel direction.
  const laneEnd = {};
  for (const dir of [1, -1]) laneEnd[dir] = Array.from({ length: maxLanes }, (_, L) => {
    const a = new Float32Array(N); let run = 1e6;
    for (let k = 0; k < N; k++) { const i = dir > 0 ? N - 1 - k : k; run = avail[i] <= L ? 0 : run + STEP; a[i] = run; }
    return a;
  });
  // Speed factor: a little slower for gates, exits and side streets.
  const slowAll = { 1: new Float32Array(N).fill(1), '-1': new Float32Array(N).fill(1) }, slowOut = { 1: new Float32Array(N).fill(1), '-1': new Float32Array(N).fill(1) };
  const dip = (arr, dir, s, before, after, f) => { for (let r = -before; r <= after; r += STEP) { const i = idx(s + r * dir); arr[i] = Math.min(arr[i], 1 - (1 - f) * (r < 0 ? 1 + r / before : 1 - r / after)); } };
  for (const g of route.gates) dip(slowAll[g.dir], g.dir, g.s, 350, 150, 0.7);
  for (const x of route.exits) dip(slowOut[x.dir], x.dir, x.s, 300, 120, 0.75);
  for (const c of route.crossings) if (!c.foot) for (const dir of [1, -1]) dip(slowOut[dir], dir, c.s, 200, 200, 0.88);

  // Vitesse possible : les virages, puis 37 km/h le long des îlots ; on freine avant et on accélère après, dans les deux sens.
  const cap = new Float32Array(N);
  for (let i = 0; i < N; i++) cap[i] = Math.min(40, Math.sqrt(2.6 / Math.max(1e-4, Math.abs(route.curv?.[i] ?? 0))));
  for (const q of route.rounds) for (let i = idx(q.s - q.half + 6); i <= idx(q.s + q.half - 6); i++) cap[i] = Math.min(cap[i], 37 * KMH);
  for (const d of [1, -1]) for (let k = 1; k < N; k++) { const i = d > 0 ? k : N - 1 - k; cap[i] = Math.min(cap[i], Math.sqrt(cap[i - d] ** 2 + 2 * 1.1 * STEP)); }

  const kinds = types.filter((t) => !/police|patrol|hero/i.test(t.id));
  const pools = { heavy: kinds.filter((t) => t.len > HEAVY_LEN), light: kinds.filter((t) => t.len <= HEAVY_LEN), fast: kinds.filter((t) => /suv|4x4|offroad/i.test(t.id)) };
  const pick = (list, w) => { let sum = 0; for (const t of list) sum += w(t); let r = random() * sum; for (const t of list) if ((r -= w(t)) <= 0) return t; return list[list.length - 1]; };

  const lanesOf = { 1: [], '-1': [] };                // cars per carriageway, sorted by x
  const cars = [];
  const me = { me: true, x: 0, e: 0, lo: 0, hi: 0, speed: 0, len: 4.5, wid: 2, dir: 1, a: 2, b: 3, T: 0.8, v0: 60, mode: 'player', yaw: 0, lv: 0 };
  let nextId = 1, level = 'normal', flow = 1, spawnT = 0;
  const blocks = [];                                  // closed lanes: {dir, lane, x0, x1}
  const E = {};

  // ---------- helpers ----------
  function extent(c) {
    const w = c.wid / 2 + (c.mode === 'hit' ? Math.abs(Math.sin(c.yaw)) * (c.len - c.wid) / 2 : 0);
    c.lo = Math.min(c.e, c.te) - w; c.hi = Math.max(c.e, c.te) + w;
  }
  const sync = (c) => { c.s = c.x * c.dir; c.d = (c.e + route.bulge(c.s)) * c.dir; };
  /** Metres until this lane ends for a car, by the road itself or by roadworks. */
  function laneLeft(c, lane) {
    if (lane < 0 || lane >= maxLanes) return 0;
    let r = laneEnd[c.dir][lane][idx(c.s)];
    for (const b of blocks) if (b.dir === c.dir && b.lane === lane && c.x < b.x1 + c.len) r = Math.min(r, Math.max(0, b.x0 - c.x - 12));
    return r;
  }
  function neighbours(c, lo, hi, out) {
    const L = lanesOf[c.dir]; out.a = out.b = null;
    const i = L.indexOf(c);
    for (let j = i + 1; j < L.length && L[j].x - c.x < 260; j++) if (L[j].lo < hi + MARGIN && L[j].hi > lo - MARGIN) { out.a = L[j]; break; }
    for (let j = i - 1; j >= 0 && c.x - L[j].x < 260; j--) if (L[j].lo < hi + MARGIN && L[j].hi > lo - MARGIN) { out.b = L[j]; break; }
    return out;
  }
  const nb = {};
  /** Acceleration this car would have in a lane, or null when moving there is not safe. `limit` = the hardest braking it may cause. */
  function laneGain(c, lane, limit) {
    return gainAt(c, center(lane), limit);
  }
  /** Same for any place across the road. What is beside the car on the way there counts too, such as a motorbike between the lanes. */
  function gainAt(c, te, limit) {
    const w = c.wid / 2, right = te > c.e, { a, b } = neighbours(c, right ? Math.min(te - w, c.e + w + 0.4) : te - w, right ? te + w : Math.max(te + w, c.e - w - 0.4), nb);
    let mine = idm(c, c.speed, c.goal, 1e4, 0);
    if (a) {
      const gap = a.x - c.x - (a.len + c.len) / 2;
      if (gap < 2 + c.speed * 0.12) return null;
      mine = idm(c, c.speed, c.goal, gap, c.speed - a.speed);
      if (mine < -limit) return null;
    }
    if (b) {
      const gap = c.x - b.x - (b.len + c.len) / 2, dv = b.speed - c.speed;
      if (gap < 2 + b.speed * 0.12) return null;
      if (b.me ? gap < 8 + Math.max(0, dv) * 2.6 : idm(b, b.speed, b.goal, gap, dv) < -limit) return null;
    }
    return mine;
  }
  function moveTo(c, lane) { c.blink = Math.sign(lane - c.lane); c.lane = lane; c.te = center(lane) + c.bias; extent(c); }

  /** Vitesse choisie : un peu plus que la limite à gauche, un peu moins à droite. */
  const laneSpeed = (lane, n) => (74 - 12 * (lane / Math.max(1, n - 1))) * KMH;

  function make(type, dir, s, lane, extra = {}) {
    const c = {
      id: nextId++, type: type.id, len: type.len, wid: type.wid, hgt: type.hgt, slot: null, two: !!(type.two ?? type.wid < 1), color: type.colors ? pick(type.colors, (k) => k[1])[0] : 0xffffff, heavy: type.len > HEAVY_LEN,
      dir, x: s * dir, e: 0, te: 0, s, d: 0, lane, home: lane, bias: rand(-0.12, 0.12), lo: 0, hi: 0,
      speed: 0, v0: 30, goal: 30, a: 1.7, b: 2.5, T: rand(0.9, 1.5), acc: 0, lv: 0, yaw: 0, spin: 0,
      mode: 'drive', think: random(), signal: 0, next: 0, yieldT: 0, coop: null, brake: 0, blink: 0, hazard: false, flash: 0, shake: 0, wasHit: false, timer: 0, wheel: 0,
      hit, ...extra,
    };
    c.e = c.te = center(lane) + c.bias; extent(c); sync(c);
    return c;
  }
  function add(c) { cars.push(c); const L = lanesOf[c.dir]; let i = L.length; while (i > 0 && L[i - 1].x > c.x) i--; L.splice(i, 0, c); return c; }
  function remove(c) {
    c.gone = true;
    cars.splice(cars.indexOf(c), 1); const L = lanesOf[c.dir]; L.splice(L.indexOf(c), 1);
    sim.onRemove?.(c);
  }

  /** One attempt to place a new car with its position `rel` metres ahead of the player. */
  function trySpawn(dir, rel) {
    const s = me.x * me.dir + rel * me.dir;
    if (s < -100 || s > length + 100) return false;
    const n = avail[idx(s)], heavy = pools.heavy.length && random() < 0.17;
    const joker = !heavy && pools.fast.length && random() < 0.06;       // the impatient SUV in the fast lane
    const t = pick(heavy ? pools.heavy : joker ? pools.fast : pools.light, (k) => k.weight ?? 1);
    const slow = heavy || (t.maxSpeed ?? 99) < 30;                       // trucks, minibuses, delivery motorbikes
    const lane = joker ? 0 : slow ? n - 1 - (random() * 2 | 0) : Math.min(n - 1, random() * n | 0);
    const c = make(t, dir, s, lane);
    if (laneLeft(c, lane) < 200) return false;
    c.v0 = heavy ? rand(48, 60) * KMH : joker ? rand(92, 104) * KMH : laneSpeed(lane, n) * rand(0.93, 1.07);
    if (t.maxSpeed) c.v0 = Math.min(c.v0, t.maxSpeed);
    if (heavy) { c.a = 0.9; c.b = 2; c.T = 1.6; }
    if (joker) { c.joker = true; c.T = 0.4; c.a = 2.6; }
    c.speed = c.goal = Math.min(cap[idx(s)], c.v0 * flow * slowAll[dir][idx(s)]);
    for (const o of lanesOf[dir]) {
      const dx = o.x - c.x, gap = Math.abs(dx) - (o.len + c.len) / 2, dv = dx > 0 ? c.speed - o.speed : o.speed - c.speed;
      if (o.lo < c.hi + MARGIN && o.hi > c.lo - MARGIN && gap < 8 + c.speed * 0.8 + Math.max(0, dv) ** 2 / 3) return false;
      if (o.me && gap < 30) return false;
    }
    add(c); sim.onAdd?.(c);
    return true;
  }
  const counted = (dir) => { let k = 0; for (const c of lanesOf[dir]) if (!c.me && !c.extra) k++; return k; };

  /** Clears everything and fills the whole range at once (start, teleport). */
  function fill(p) {
    for (const c of [...cars]) remove(c);
    blocks.length = 0; setPlayer(p);
    for (const dir of [me.dir, -me.dir]) for (let t = 0, want = COUNTS[level][dir === me.dir ? 0 : 1]; t < 600 && counted(dir) < want; t++) trySpawn(dir, rand(-BEHIND, AHEAD));
  }
  function setPlayer(p) {
    const L = lanesOf[me.dir], i = L.indexOf(me);
    if (i >= 0 && me.dir !== p.dir) L.splice(i, 1);
    me.dir = p.dir; me.x = p.s * p.dir; me.e = me.te = p.d * p.dir - route.bulge(p.s); me.speed = Math.max(0, p.speed); me.len = p.len; me.wid = p.wid; me.yaw = p.yaw || 0; me.goal = Math.max(10, me.speed); extent(me);
    if (!lanesOf[me.dir].includes(me)) lanesOf[me.dir].push(me);
  }
  function recycle(dt) {
    for (let i = cars.length - 1; i >= 0; i--) {
      const c = cars[i], rel = (c.s - me.x * me.dir) * me.dir;
      if (c.keep) continue;
      if (rel < -BEHIND - 40 || rel > AHEAD + 60 || c.s < -150 || c.s > length + 150) remove(c);
    }
    spawnT -= dt; if (spawnT > 0) return;
    spawnT = 0.05;
    for (const dir of [me.dir, -me.dir]) {
      if (counted(dir) >= COUNTS[level][dir === me.dir ? 0 : 1]) continue;
      // Cars must flow in where the traffic comes from: ahead when we are faster than it, from behind when we are slower.
      const back = dir === me.dir && random() < clamp((18 - me.speed) / 10, 0.05, 0.95);
      trySpawn(dir, back ? rand(-BEHIND - 30, -BEHIND + 10) : rand(SPAWN, AHEAD));
    }
  }

  // ---------- being hit ----------
  /** impulseS, impulseD: change of this car's velocity in m/s along +s and +d (the caller accounts for the masses). yawImpulse: rad/s, + = nose to the right. */
  function hit(impulseS, impulseD, yawImpulse = 0) {
    const c = this;
    c.speed += impulseS * c.dir; c.lv += impulseD * c.dir; c.spin += yawImpulse;
    c.hurt = (c.mode === 'hit' ? c.hurt : 0) + Math.abs(impulseS) + Math.abs(impulseD) + Math.abs(yawImpulse);
    c.mode = 'hit'; c.timer = 0; c.hazard = true; c.wasHit = true; c.signal = 0; c.te = c.e;
  }
  function stepHit(c, dt) {
    route.edges(c.s, E);
    c.timer += dt;
    const side = Math.abs(Math.sin(c.yaw)), v = Math.sign(c.speed) * Math.max(0, Math.abs(c.speed) - (3 + side * 5) * dt);
    c.acc = -5; c.speed = v; c.x += v * dt;
    c.lv = damp(c.lv, 0, 1.6, dt); c.spin = damp(c.spin, 0, 1.4, dt); c.yaw += c.spin * dt;
    c.e += c.lv * dt;
    const w = c.wid / 2 + side * (c.len - c.wid) / 2, b = route.bulge(c.s), lo = E.wallIn - b + w, hi = E.wallOut - b - w;
    if (c.e < lo || c.e > hi) { c.e = clamp(c.e, lo, hi); c.lv *= -0.35; c.spin *= 0.6; c.speed *= 0.93; }
    c.te = c.e;
    if (c.timer > 1.2 && Math.abs(c.lv) < 0.6 && Math.abs(c.spin) < 0.4 && c.timer * 8 > c.hurt) {
      c.yaw = Math.atan2(Math.sin(c.yaw), Math.cos(c.yaw)); c.spin = 0; c.speed = Math.max(0, c.speed);
      if (c.wreck) { c.mode = 'parked'; c.speed = 0; return; }
      if (c.hurt < 7 || c.chase) { c.mode = 'drive'; c.hazard = false; c.lane = c.home = nearestLane(c); c.te = center(c.lane) + c.bias; } else c.mode = 'shoulder';
    }
  }
  /** c: a car of this simulation, or {s, e} with e = d * dir. */
  function nearestLane(c) { return clamp(Math.round((c.e - (c.x === undefined ? route.bulge(c.s) : 0) - center(0)) / route.LANE), 0, avail[idx(c.s)] - 1); }

  // ---------- contacts ----------
  const weight = (c) => (c.me ? 0 : c.mode === 'parked' ? 0.15 : c.heavy ? 0.4 : c.two ? 2 : 1);     // how easily it is pushed away
  /** Keeps a car between the kerbs. */
  function hold(c) {
    route.edges(c.x * c.dir, E); const w = c.wid / 2 + Math.abs(Math.sin(c.yaw)) * (c.len - c.wid) / 2, b = route.bulge(c.x * c.dir);
    c.e = clamp(c.e, E.wallIn - b + w, Math.max(E.wallIn - b + w, E.wallOut - b - w));
  }
  /**
   * No two vehicles share the same place: oriented boxes of close neighbours are pushed apart and lose the speed that brought them together.
   * The player is never moved here, js/physics.js does that. L is sorted by x.
   */
  function separate(L, dir) {
    for (const c of L) c.q = c.e + route.bulge(c.x * dir);
    for (let pass = 0; pass < 5; pass++) {
      let moved = false;
      for (let i = 0; i < L.length; i++) for (let a = L[i], j = i + 1; j < L.length; j++) {
        const b = L[j], ds = b.x - a.x;
        if (ds > a.len / 2 + 9) break;
        const k = route.curv[idx(a.x * dir)] * dir, x = ds * (1 - k * (a.q + b.q) / 2), y = b.q - a.q + 0.5 * k * ds * ds;       // the road bends between them
        if (Math.abs(x) > (a.len + b.len) / 2 + 0.6 || Math.abs(y) > (a.wid + b.wid + Math.abs(Math.sin(a.yaw)) * a.len + Math.abs(Math.sin(b.yaw)) * b.len) / 2 + 0.3) continue;
        const byaw = b.yaw + k * ds, h = boxes(x, y, a.yaw, a.len / 2, a.wid / 2, byaw, b.len / 2, b.wid / 2);
        if (!h || h.depth < 0.01) continue;
        const wa = weight(a), wb = weight(b), sum = wa + wb;
        if (!sum) continue;
        let nx = h.nx, ny = h.ny, depth = h.depth;
        // Last passes: a kerb is in the way, so they part along the road.
        if (pass > 2) { nx = x < 0 ? -1 : 1; ny = 0; depth = reach(a, a.yaw) + reach(b, byaw) - Math.abs(x); }
        depth += 0.02; moved = true;
        push(a, -nx * depth * wa / sum, -ny * depth * wa / sum, dir); push(b, nx * depth * wb / sum, ny * depth * wb / sum, dir);
        const into = (a.speed - b.speed) * nx + ((a.lv || 0) - (b.lv || 0)) * ny;
        if (into <= 0) continue;
        bump(a, b, -into * 1.15 * wa / sum, nx, ny, into); bump(b, a, into * 1.15 * wb / sum, nx, ny, into);
      }
      if (!moved) return;
    }
  }
  const reach = (c, r) => c.len / 2 * Math.abs(Math.cos(r)) + c.wid / 2 * Math.abs(Math.sin(r));
  function push(c, dx, de, dir) { if (c.me) return; c.x += dx; c.e = c.q + de - route.bulge(c.x * dir); hold(c); c.q = c.e + route.bulge(c.x * dir); if (c.mode !== 'drive') c.te = c.e; }
  /** Change of speed dv along the contact normal. A hard knock sends a normal driver sliding, a light one only slows him. */
  function bump(c, other, dv, nx, ny, into) {
    if (c.me || c.mode === 'parked') return;
    if (c.mode === 'drive' && !c.chase && into > 3 && (other.mode === 'hit' || other.mode === 'parked')) return c.hit(dv * nx * c.dir, dv * ny * c.dir, clamp(ny * dv * 0.15, -1, 1));
    if (c.mode === 'hit') { c.speed += dv * nx; c.lv += dv * ny; } else { c.speed = Math.max(0, c.speed + dv * nx); if (c.lv * ny * dv < 0) c.lv = 0; }
  }

  // ---------- drivers ----------
  /** Deux-roues : quand la file ralentit, ils remontent entre les deux voies, un peu plus vite que les voitures. Vrai tant qu'ils y sont. */
  function filter(c, dt) {
    const mid = center(0) + route.LANE / 2, shut = avail[idx(c.s)] < 2 || laneLeft(c, 0) < 200 || laneLeft(c, 1) < 200;
    c.splitT = (c.splitT || 0) + dt;
    if (!c.split) {
      if (shut || c.splitT < 0.6 || !c.lead || c.lead.me || c.gap > 12 + c.speed || c.lead.speed > c.v0 * 0.85 || Math.abs(c.te - c.e) > 0.3) return false;
      c.splitT = 0;
      if (gainAt(c, mid, 2.5) === null) return false;
      c.split = true; c.signal = 0; c.te = mid; return true;
    }
    let near = null; const L = lanesOf[c.dir];
    for (let j = L.indexOf(c) + 1; j < L.length && L[j].x - c.x < 22; j++) if (!L[j].two) { near = L[j]; break; }
    c.pace = near ? near.speed + 4.5 : 99;
    if (c.splitT > (shut ? 0.3 : 2.5) && (shut || !near)) for (const to of [c.lane, 1 - c.lane]) {
      if (to < 0 || laneGain(c, to, 2) === null) continue;
      c.split = false; c.splitT = -3; c.lane = to; c.te = center(to) + c.bias; return false;
    }
    return true;
  }
  function chooseLane(c, dt) {
    const n = avail[idx(c.s)], left = laneLeft(c, c.lane);
    c.yieldT = Math.max(0, c.yieldT - dt);
    if (c.signal > 0) {                                  // indicator on: wait, then go if the gap is still there
      c.signal -= dt;
      if (c.signal <= 0) {
        if (laneLeft(c, c.next) > 60 && laneGain(c, c.next, left < 400 ? 5 : 3) !== null) moveTo(c, c.next); else c.blink = 0;
        c.think = 0.4;
      }
      return;
    }
    if (Math.abs(c.te - c.e) > 0.3) return;              // still changing
    c.blink = 0;
    c.think -= dt; if (c.think > 0) return;
    c.think = 0.5 + random() * 0.5;

    const need = 350 + 250 * Math.max(0, c.lane - n + 1) + (c.lane > 0 ? 100 : 300);
    if (left < need) {
      const urgent = 1 - left / need, to = c.lane === 0 ? 1 : c.lane - 1;
      c.think = 0.15; c.blink = Math.sign(to - c.lane);
      if (laneGain(c, to, 2.5 + 3.5 * urgent) !== null) { if (urgent > 0.5) moveTo(c, to); else { c.next = to; c.signal = 0.6; } } else {
        // Ask the car behind in that lane to open a gap (zip merge).
        const te = center(to), b = neighbours(c, te - 1, te + 1, nb).b;
        if (b && !b.me && b.mode === 'drive') { b.coop = c; b.coopT = 0.5; }
      }
      return;
    }
    const home = c.heavy ? n - 1 - (c.id & 1) : Math.min(c.home, n - 1);      // trucks drift back to the slow lanes when the road widens
    let best = 0.35, pickLane = -1;
    for (const to of [c.lane + 1, c.lane - 1]) {
      if (to < 0 || to >= n || laneLeft(c, to) < 500 || (c.heavy && to < n - 2)) continue;
      const push = c.yieldT > 0 && to > c.lane;
      const g = laneGain(c, to, push ? 3.5 : 2);
      if (g === null) continue;
      const gain = g - c.acc + 0.3 * (Math.abs(c.lane - home) - Math.abs(to - home)) + (push ? 4 : 0);
      if (gain > best) { best = gain; pickLane = to; }
    }
    if (pickLane >= 0) { c.next = pickLane; c.blink = Math.sign(pickLane - c.lane); c.signal = c.yieldT > 0 ? 0.35 : rand(0.8, 1.5); }
  }
  /** Police on a call: takes the lane with the most room, near the lane police.js asks for. */
  function chooseChaseLane(c, dt) {
    c.think -= dt; if (c.think > 0 || Math.abs(c.te - c.e) > 1.2) return;
    c.think = 0.15; c.blink = 0;
    const n = avail[idx(c.s)];
    let best = -1e9, to = c.lane;
    for (let L = Math.max(0, c.lane - 1); L <= Math.min(n - 1, c.lane + 1); L++) {
      if (laneLeft(c, L) < 80 || (L !== c.lane && laneGain(c, L, 7) === null)) continue;
      const te = center(L), a = neighbours(c, te - c.wid / 2, te + c.wid / 2, nb).a;
      const room = a ? Math.min(140, a.x - c.x - 5 + (a.speed - c.speed) * 1.5) : 140;
      const v = Math.min(room, 60) - Math.abs(L - c.chase.lane) * 14 + (L === c.lane ? 3 : 0) + (a?.me ? 40 : 0);
      if (v > best) { best = v; to = L; }
    }
    if (to !== c.lane) moveTo(c, to);
  }

  function stepCar(c, i, dt) {
    const L = lanesOf[c.dir], k = idx(c.s), n = avail[k];
    if (c.mode === 'parked') { c.acc = c.speed = 0; return; }
    if (c.mode === 'hit') return stepHit(c, dt);
    // goal speed
    c.goal = c.chase ? Math.max(1, c.chase.v) : c.v0 * flow * slowAll[c.dir][k] * (c.lane >= n - 2 ? slowOut[c.dir][k] : 1);
    if (c.mode === 'shoulder') c.goal = 9;
    if (c.split) c.goal = Math.min(c.goal, c.pace ?? 99);
    c.goal = Math.min(c.goal, c.chase ? cap[k] * 1.9 : cap[k]);
    c.shake = Math.max(0, c.shake - dt);
    if (c.shake > 0) c.goal *= 0.85;

    let lead = null;
    for (let j = i + 1; j < L.length && L[j].x - c.x < 260; j++) if (L[j].lo < c.hi + MARGIN && L[j].hi > c.lo - MARGIN) { lead = L[j]; break; }
    let acc = idm(c, c.speed, c.goal, 1e4, 0), gap = 1e4;
    if (lead) { gap = lead.x - c.x - (lead.len + c.len) / 2; acc = idm(c, c.speed, c.goal, gap, c.speed - lead.speed); }
    c.lead = lead; c.gap = gap;
    if (c.mode === 'shoulder') {
      let clear = true;                                  // crosses to the kerb only when nobody is beside him
      for (let q = Math.max(0, i - 6); q < Math.min(L.length, i + 7); q++) { const o = L[q]; if (o !== c && o.e > c.e && o.mode !== 'parked' && c.x - o.x < (o.len + c.len) / 2 + 3 + Math.max(0, o.speed - c.speed) * 2 && o.x - c.x < (o.len + c.len) / 2 + 2) clear = false; }
      route.edges(c.s, E); c.te = !clear ? c.e : E.outer - route.bulge(c.s) + Math.min(1.6, E.wallOut - E.outer - c.wid / 2 - 0.1);
      if (clear && Math.abs(c.te - c.e) < 0.15) { acc = -3; if (c.speed < 0.3) { c.speed = 0; c.mode = 'parked'; } }
    } else {
      const left = laneLeft(c, c.lane);
      if (left < 300) acc = Math.min(acc, idm(c, c.speed, c.goal, left - 4, c.speed));
      if (c.coopT > 0) { c.coopT -= dt; const o = c.coop; if (!o.gone && o.x > c.x) acc = Math.min(acc, Math.max(-2.5, idm(c, c.speed, c.goal, o.x - c.x - (o.len + c.len) / 2, c.speed - o.speed))); }
      if (c.chase) chooseChaseLane(c, dt); else if (!c.two || !filter(c, dt)) chooseLane(c, dt);
    }
    c.acc = acc;
    c.speed = Math.max(0, c.speed + acc * dt);
    if (lead && gap < 0.8 && lead.mode !== 'hit') c.speed = Math.min(c.speed, Math.max(0, lead.speed));   // never push through
    c.x += c.speed * dt;

    // sideways: a car can only move over while it rolls
    const vl = Math.min(c.chase ? 4.5 : left4(c), c.speed * 0.13);
    c.lv = damp(c.lv, clamp((c.te - c.e) * (c.chase ? 2.5 : 1.3), -vl, vl), c.chase ? 7 : 4, dt);
    if (c.shake > 0) c.lv += c.shakeDir * Math.cos((1 - c.shake) * 7) * c.shakeAmp * dt * 9;
    c.e += c.lv * dt;
    c.yaw = damp(c.yaw, Math.atan2(c.lv, Math.max(c.speed, 4)) + Math.atan(route.bulgeSlope(c.x * c.dir) * c.dir), 9, dt);

    // courtesy to a faster car behind, and the impatient SUV
    if (c.chase && lead && !lead.me && gap < 160) { if (lead.yieldT === 0) lead.think = 0; lead.yieldT = 2; }     // sirens clear the lane early
    if (lead && !lead.me && gap < 22 + c.speed * 0.3 && lead.mode === 'drive' && c.joker) {
      c.annoyed = (c.annoyed || 0) + dt;
      if (c.annoyed > 1.2) lead.yieldT = 2;
    } else if (!(lead?.me && c.joker && gap < 25)) c.annoyed = 0; else c.annoyed += dt;
    c.flash = c.joker && c.annoyed > 0.8 && (c.annoyed % 2.2) < 0.7 && (c.annoyed * 7 | 0) % 2 === 0 ? 1 : 0;
  }
  const left4 = (c) => (c.mode === 'shoulder' ? 2 : c.heavy ? 1 : 1.5);

  const byX = (a, b) => a.x - b.x;
  let tailT = 0;
  const sim = {
    cars, me, blocks, avail, center, make, add, remove, fill, laneLeft, nearestLane, onAdd: null, onRemove: null,
    laneCars: lanesOf,
    /** env: {wet, dust}; p: the player ({s,d,dir,speed,len,wid}). */
    step(dt, p, env, density) {
      level = density in COUNTS ? density : 'normal';
      flow = 1 - 0.14 * (env.wet || 0) - 0.18 * (env.dust || 0);
      setPlayer(p); recycle(dt);
      for (const dir of [1, -1]) {
        const L = lanesOf[dir];
        L.sort(byX);
        for (let i = L.length - 1; i >= 0; i--) { const c = L[i]; if (!c.me) stepCar(c, i, dt); }
        L.sort(byX); separate(L, dir);
        for (const c of L) if (!c.me) {
          extent(c); sync(c);
          c.brake = c.mode === 'parked' ? 0 : c.acc < -1.1 ? 1 : c.acc > -0.5 ? 0 : c.brake;
          c.wheel += c.speed * dt;                                            // metres rolled
        }
      }
      // The player sits on somebody's bumper: after a moment they let him through.
      const f = sim.carAhead(20 + me.speed * 0.5);
      if (f && me.speed > f.speed - 1 && me.speed > 15) { tailT += dt; if (tailT > 1.6) { f.yieldT = 2; tailT = 0; } } else tailT = 0;
    },
    /** The nearest car in front of the player in his path. */
    carAhead(range) {
      const L = lanesOf[me.dir];
      for (let j = L.indexOf(me) + 1; j < L.length && L[j].x - me.x < range; j++) if (L[j].lo < me.hi && L[j].hi > me.lo) return L[j].mode === 'drive' ? L[j] : null;
      return null;
    },
    /** Horn or headlight flash: cars ahead move over. */
    warn() { const c = sim.carAhead(90); if (c && !c.chase) { c.yieldT = 3.5; c.think = rand(0.1, 0.5); } },
    /** A driver flinches away from the player. */
    startle(c) { if (c.mode !== 'drive' || c.chase) return; c.shake = 1; c.shakeDir = Math.sign(c.e - me.e) || 1; c.shakeAmp = Math.max(0, Math.min(0.4, (route.LANE - c.wid) / 2 * 0.45)); },
  };
  return sim;
}
