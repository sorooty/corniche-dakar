// Speed cameras, patrol cars in traffic, and the chase. The chasers are ordinary cars of the traffic simulation with a `chase`
// order {v, lane}; this file only decides what each of them wants.
import * as THREE from 'three';
import { clamp, rng } from './core.js';
import { createScene } from './police-scene.js';

const TOLERANCE = 20, CHASE_OVER = 60;             // km/h above the limit: camera flash, and police interest
const ESCAPE_M = 260, ESCAPE_S = 6, FINE = 1500;
const LAWFUL_S = 20;                                // seconds at or below the limit that lower the heat by one
const SLOW = 9;                                    // m/s: slower than this (or reversing) is stopping for the police
const FRESH_S = 24, FADE = 2;                      // units keep up for this long, then lose 2 m/s of top speed every second; nobody escapes before
const IDLE = { warn: 9, come: 11, stop: 19, fine: 500 };           // secondes à l'arrêt sur la route : avertissement, arrivée d'une patrouille, contrôle
const STOPS = 3;                                   // au troisième contrôle de la course, c'est perdu
const WHITE = 0xf5f6f4;

export function create(ctx) {
  const { route, bus, settings, fleet, traffic } = ctx;
  if (!traffic?.sim) throw new Error('police needs traffic.js');
  const sim = traffic.sim, random = rng(77);
  const types = fleet.types.filter((t) => /police/i.test(t.id));
  if (!types.length) types.push(fleet.types[0]);
  const sedan = types.find((t) => !/super|sport/i.test(t.id)) || types[0], supercar = types.find((t) => /super|sport/i.test(t.id)) || sedan;

  // The fixed cameras are the ones signs.js draws. It is created after this module.
  const cameras = [], V = new THREE.Vector3();
  bus.on('ready', () => { for (const g of ctx.signs?.layout?.signs ?? []) if (g.kind === 'camera') cameras.push({ s: g.s, dir: g.dir }); });

  let level = 0, top = 0, calm = 0, running = 0, slowT = 0, hold = 0, grace = 0, patrolT = 6, lastX = 0, callT = 0;
  let idle = 0, visit = null, stops = 0, scene = null; bus.on('ready', () => { scene = createScene(ctx); });     // après ui.js, qui remplit #ui
  let due = 0, race = 0, lawful = 0;                // units on their way, seconds of fast chase, seconds of lawful driving
  const chasers = [];
  const emit = (extra) => bus.emit('police', { level, ...extra });

  /** Heat goes up only until it first drops: from then on this chase is running out. `unit`: a car that is already here. */
  function raise(unit) {
    if (hold > 0 || grace > 0 || level >= 3 || level < top) return;
    level++; top = level; calm = lawful = 0; if (unit) join(unit); else due++; emit();
    if (level === 1) bus.emit('toast', { text: 'La police te suit', sub: 'Prends de la distance pour la semer', kind: 'police' });
  }
  function join(c) { c.chase = { v: c.speed, lane: c.lane }; c.siren = 1; c.keep = true; c.extra = true; c.hazard = false; c.a = 9; c.b = 20; c.T = 0.2; c.patrol = false; c.born = ctx.time; chasers.push(c); }
  function leave(c) { c.chase = null; c.siren = 0; c.keep = false; c.a = 3; c.b = 2.5; c.T = 1.2; c.v0 = 28; c.home = 1; const i = chasers.indexOf(c); if (i >= 0) chasers.splice(i, 1); }
  /** New units come from behind, out of sight, already fast. */
  function call() {
    const p = ctx.player, s = p.s - p.dir * 170; if (s < 0 || s > route.length) return;
    const t = chasers.length % 2 ? sedan : supercar, n = sim.avail[clamp(Math.round(s / route.STEP), 0, route.N - 1)];
    for (let k = 0; k < n; k++) {
      const lane = (k + (random() * n | 0)) % n, c = sim.make(t, p.dir, s, lane, { police: true, color: WHITE });
      if (sim.laneCars[p.dir].some((o) => Math.abs(o.x - c.x) < 18 && o.lo < c.hi && o.hi > c.lo)) continue;
      c.speed = Math.max(25, p.speed + 15); sim.add(c); sim.onAdd(c); join(c); due = Math.max(0, due - 1); return;
    }
  }
  function over() { while (chasers.length) leave(chasers[0]); level = top = due = 0; calm = running = race = lawful = slowT = callT = 0; }
  function clear() { if (scene?.on) scene.stop(); for (const c of [...chasers]) if (!c.gone) sim.remove(c); over(); hold = idle = 0; visit = null; }
  /** One level less. The points are for losing the police, not for slowing down. */
  function lower(lost) {
    level--; calm = lawful = due = 0;
    if (level > 0) { const c = chasers[chasers.length - 1]; if (c && chasers.length > level) leave(c); return emit(); }
    const points = lost ? top : 0; over(); grace = 20; emit({ escaped: true }); if (points) ctx.score?.add?.(1000 * points);
    bus.emit('toast', points ? { text: 'Tu l’as semée', sub: `+${points}\u202f000`, kind: 'good' } : { text: 'La police abandonne', sub: 'Reste près de la limite', kind: 'good' });
  }

  /** La police tient le joueur. Petit contrôle : fondu, amende, et on repart. `lost` : la scène se joue, puis retour à l'accueil. */
  function arrest(reason, points, lost) {
    for (const c of [...chasers]) { const x = c; leave(x); if (!x.gone) sim.remove(x); }
    if (visit && !visit.gone) sim.remove(visit); visit = null; idle = 0; over(); hold = 1; ctx.score?.add?.(-points); emit({ busted: true });
    if (lost) { bus.emit('lost', { reason }); return scene.start({ reason, points, chase: stops < STOPS }, () => { hold = 0; ctx.game.toMenu(); }); }
    scene.check({ reason, points, count: stops, of: STOPS }, () => { hold = 0; grace = 12; lastX = ctx.player.s * ctx.player.dir; });
  }
  /** À l'arrêt trop longtemps sur la route : un avertissement, une patrouille qui approche, puis le contrôle. Repartir annule tout. */
  function loiter(dt) {
    const p = ctx.player, was = idle; idle = Math.abs(p.speed) < 1.5 && grace === 0 ? idle + dt : Math.abs(p.speed) > 4 ? 0 : idle;
    if (!idle && was) { if (visit && !visit.gone) leave(visit); visit = null; return; }
    if (was < IDLE.warn && idle >= IDLE.warn) bus.emit('toast', { text: 'Ne reste pas là', sub: stops === STOPS - 1 ? 'Encore un contrôle et c’est perdu' : 'Une patrouille arrive', kind: 'police' });
    if (idle > IDLE.come && !visit && idle < IDLE.stop - 3) {
      const s = p.s - p.dir * 190; if (s > 20 && s < route.length - 20) { const c = sim.make(sedan, p.dir, s, sim.nearestLane({ s: p.s, e: p.d * p.dir }), { police: true, color: WHITE }); if (!sim.laneCars[p.dir].some((o) => Math.abs(o.x - c.x) < 14 && o.lo < c.hi && o.hi > c.lo)) { c.speed = 24; sim.add(c); sim.onAdd(c); join(c); chasers.pop(); visit = c; } }
    }
    if (visit) { if (visit.gone) visit = null; else visit.chase.v = clamp((p.s * p.dir - visit.x - p.len / 2 - visit.len / 2 - 5) * 0.55, 0.5, 26); }
    if (idle > IDLE.stop) { stops++; const lost = stops >= STOPS; arrest(lost ? `${STOPS}e contrôle` : 'Arrêt gênant', IDLE.fine, lost); }
  }

  /** Now and then a patrol car drives in normal traffic ahead. */
  function patrol() {
    const p = ctx.player, s = p.s + p.dir * (920 + random() * 150); if (s < 200 || s > route.length - 200) return false;
    const c = sim.make(sedan, p.dir, s, 1 + (random() * 2 | 0), { police: true, patrol: true, extra: true, color: WHITE });
    if (sim.laneLeft(c, c.lane) < 300 || sim.laneCars[p.dir].some((o) => Math.abs(o.x - c.x) < 45 && o.lo < c.hi && o.hi > c.lo)) return false;
    c.v0 = 26; c.speed = 25; sim.add(c); sim.onAdd(c); return true;
  }

  function orders(dt) {
    const p = ctx.player, e = p.d * p.dir, px = p.s * p.dir, pl = sim.nearestLane({ s: p.s, e }), v = Math.max(0, p.speed), kmh = v * 3.6, n = route.laneCount(p.s), limit = route.limit(p.s);
    const slow = p.speed < SLOW, reach = p.speed < -1 ? 120 : 40;
    race += kmh > limit + 3 ? dt * clamp((kmh - limit) / 100, 0.5, 1) : 0;
    const fade = Math.max(0, race - FRESH_S) * FADE;
    let near = 0, close = 0, behind = 0, closest = 1e9;
    for (let i = chasers.length - 1; i >= 0; i--) {
      const c = chasers[i], gap = c.x - px;                       // > 0: ahead of the player
      if (c.gone || c.dir !== p.dir || gap < -420 || gap > 500) { leave(c); if (!c.gone) sim.remove(c); continue; }
      closest = Math.min(closest, Math.abs(gap)); if (Math.abs(gap) < reach) near++; if (Math.abs(gap) < 20) close++; if (gap < 0) behind++;
      const max = Math.max(12, (c.type === supercar.id ? 88 : 72) - fade);
      // Roles: 0 sits behind the player. 1 comes beside him and 2 slows him from the front, each for 5 of 12 seconds.
      const turn = (ctx.time - c.born) % 12;
      let want = -9, lane = pl;
      if (i === 1) { want = turn < 5 ? 0 : -18; lane = pl > 0 ? pl - 1 : pl + 1; }
      else if (i === 2 && turn < 5) want = 11;
      else if (i === 2) { want = -26; lane = pl < n - 1 ? pl + 1 : pl - 1; }
      c.chase.lane = clamp(lane, 0, n - 1);
      c.chase.v = clamp(v + clamp((want - gap) * 0.45, -9, 28), v > 10 ? 9 : 0, max);
      if (i === 2 && turn < 5 && gap > 6 && Math.abs(c.e - e) < 2) c.chase.v = Math.max(14, v - 5);
    }
    // Racing on with the police close behind brings the next unit.
    running = closest < 200 && kmh > limit + CHASE_OVER ? running + dt : 0;
    if (running > 8) { running = 0; raise(); }
    // He stopped and they all shot past: one more comes from behind.
    if (slow && !near && !behind && !due) due = 1;

    // Caught: slow or reversing with police around for 3 seconds, or held for 6 between a car in front and two units.
    const boxed = !slow && v < 22 && close > 1 && sim.laneCars[p.dir].some((o) => !o.me && o.x > px && o.x - px < 25 && o.lo < e + 1 && o.hi > e - 1);
    slowT = slow && near ? slowT + dt : boxed ? slowT + dt / 2 : Math.max(0, slowT - dt * 2);
    if (slowT > 3) return arrest('Rattrapé en fuite', FINE, true);
    // The way out: distance for a while (standing still and reversing do not count), or driving within the limit.
    if (!slow && closest > ESCAPE_M && race > FRESH_S) calm += dt; else calm = Math.max(0, calm - dt * 2);
    lawful = kmh <= limit + 3 ? lawful + dt : Math.max(0, lawful - dt);
    if (calm > ESCAPE_S) lower(true); else if (lawful > LAWFUL_S) lower(false);
  }

  bus.on('teleport', clear);
  bus.on('run:start', () => { stops = 0; });
  bus.on('finish', () => { if (scene?.on) scene.stop(); over(); hold = idle = 0; emit(); });
  bus.on('state', ({ state }) => { if (state === 'menu' && scene?.on) { scene.stop(); hold = 0; } });
  bus.on('setting:police', (on) => { if (!on) { clear(); emit(); } });

  const police = {
    cameras, chasers,
    /** Speed limit in km/h at the player's position. */
    get limit() { return route.limit(ctx.player.s); },
    get level() { return level; },
    /** How close the player is to being caught, 0..1. For the HUD. */
    get catching() { return slowT / 3; },
    update(dt) {
      const p = ctx.player, x = p.s * p.dir, kmh = p.speed * 3.6;
      if (ctx.game.state !== 'drive') { lastX = x; return; }
      if (!settings.get('police')) { lastX = x; return; }

      grace = Math.max(0, grace - dt);
      const moved = x - lastX, limit = route.limit(p.s), racing = kmh > limit + CHASE_OVER;
      if (moved > 0 && moved < 60) for (const c of cameras) if (c.dir === p.dir && c.s * c.dir > lastX && c.s * c.dir <= x && kmh > route.limit(c.s) + TOLERANCE) {
        const zone = route.limit(c.s); route.pos(c.s, c.dir * (route.edges(c.s).wallOut + 2), 4.2, V); ctx.effects?.flash?.(V);
        bus.emit('flash', { speed: kmh, limit: zone });
        bus.emit('toast', { text: `${Math.round(kmh)} km/h au lieu de ${zone}`, sub: 'Radar, souriez', kind: 'flash' });
        if (kmh > zone + CHASE_OVER) raise();
      }
      lastX = x;

      if (level === 0 && (patrolT -= dt) < 0) patrolT = !sim.cars.some((c) => c.patrol) && patrol() ? 25 + random() * 35 : 2;
      for (const c of sim.cars) if (c.patrol && c.dir === p.dir && c.mode === 'drive' && racing && x > c.x && x - c.x < 40 && grace === 0) { c.patrol = false; raise(level < 3 && level >= top ? c : null); break; }

      if (hold > 0) {                                            // contrôle en cours
        scene.update(dt); return;
      }
      if (level === 0) loiter(dt); else idle = 0;
      if (level > 0) {
        callT -= dt; if (due && callT < 0) { call(); callT = 2.5; }
        orders(dt);
      }
    },
  };
  return (ctx.police = police);
}
