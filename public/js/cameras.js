// All cameras: chase, far chase, bonnet, cockpit, cinematic, plus the menu, finish, replay and photo cameras.
// Chase cameras hang on the car itself and only their angle and distance are sprung, so nothing jitters at 300 km/h.
import * as THREE from 'three';
import { clamp, damp, lerp, smooth, rng } from './core.js';
import { carById } from './cars.js';

const NAMES = ['Poursuite', 'Poursuite large', 'Capot', 'Cockpit', 'Cinéma'];
const ROOF = 4.1;                  // m above the road, under the roof of the tunnel
const CEILING = 4.3;               // m above the road: stays below bridges, gantries and signs
const TAU = Math.PI * 2;
const wrap = (a) => a - TAU * Math.round(a / TAU);

// Tracking shots: metres ahead of the car (+) or behind, metres to the side, height, field of view, aim point ahead of the car, seconds.
const SHOTS = [
  { x: -5.6, y: 3.3, h: 1.25, fov: 44, aim: 0.5, t: 5 },             // rear three-quarter
  { x: 0.4, y: 6.4, h: 1.0, fov: 40, aim: 0.2, t: 5 },               // side
  { roadside: true, h: 1.5, fov: 34, t: 5 },
  { x: 6.6, y: 3.1, h: 1.15, fov: 42, aim: -0.2, t: 5 },             // front three-quarter
  { x: -9.5, y: 2.2, h: 2.9, fov: 42, aim: 2.5, t: 5 },                 // high from behind
  { roadside: true, h: 3.6, fov: 30, t: 5 },
  { x: -3.4, y: 2.5, h: 0.6, fov: 54, aim: 1.2, t: 4 },               // low beside the rear wheel
];

export function create(ctx) {
  const { route, camera, bus, settings, canvas } = ctx;
  const f = {}, edge = {}, here = {};
  const pos = new THREE.Vector3(), aim = new THREE.Vector3(), tmp = new THREE.Vector3(), up = new THREE.Vector3(), fwd = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ'), local = new THREE.Quaternion();
  const random = rng(5);
  let snap = true, override = null, trauma = 0, clock = 0;
  let angle = 0, reach = 0, slope = 0, lean = 0, lift = 0, fov = 55, turn = 0, bend = 0, along = 1;
  // Taille de la voiture : celle du modèle, sinon celle de cars.js.
  const size = { len: 4.55, wid: 1.98, hgt: 1.18 };
  function measure() {
    const z = ctx.hero?.size, c = carById(settings.get('car')).size;
    size.len = z?.len ?? z?.[0] ?? c[0]; size.wid = z?.wid ?? z?.[1] ?? c[1]; size.hgt = z?.hgt ?? z?.[2] ?? c[2];
  }
  const shot = { i: -1, left: 0, age: 0, side: 1, at: new THREE.Vector3(), s: 0, cut: true, hidden: 0 };

  const api = {
    names: NAMES, mode: clamp(settings.get('camera') | 0, 0, NAMES.length - 1),
    next() { api.set((api.mode + 1) % NAMES.length); bus.emit('toast', { text: NAMES[api.mode], sub: 'Caméra', kind: 'camera' }); },
    set(i) { api.mode = i; settings.set('camera', i); snap = true; shot.i = -1; },
    /** Adds camera shake, 0..1. */
    shake(amount) { trauma = Math.min(1, trauma + amount); },
    /** fn(camera, dt) takes over the camera until override(null). */
    override(fn) { override = fn; snap = true; },
    /** Starts the next cinematic shot. */
    cut() { shot.left = 0; },
    /** Partie libre de l'image, donnée par ui.js : centre (-1..1) et taille (0..1). La voiture du menu et du garage s'y place. */
    free: { x: 0, y: 0, w: 1, h: 1 },
    /** Photo camera: {yaw, pitch, dist, roll, fov, target}. */
    get photo() { return photo; },
    update,
  };
  bus.on('setting:camera', (i) => { if (i !== api.mode) { api.mode = clamp(i | 0, 0, NAMES.length - 1); snap = true; } });
  bus.on('teleport', () => { snap = true; shot.i = -1; });
  bus.on('putback', () => { snap = true; });
  bus.on('arrival', ({ phase }) => { if (phase === 'garee') snap = true; });
  bus.on('crash', ({ force }) => api.shake(0.25 + force * 0.75));
  bus.on('scrape', () => { trauma = Math.max(trauma, 0.22); });
  bus.on('land', ({ force }) => api.shake(0.15 + force * 0.3));
  bus.on('state', ({ state, from }) => {
    if (state === 'photo') startPhoto();
    else if (!(from === 'pause' && state === 'drive') && !(from === 'drive' && (state === 'pause' || state === 'finish'))) { snap = true; shot.i = -1; }
  });

  // ---------- helpers ----------
  /** Keeps a camera position above the road (or the ground beside it). */
  function above(v, min) {
    const q = route.project(v.x, v.z, ctx.player.s);
    route.at(q.s, f);
    const floor = (Math.abs(q.d) < route.edges(q.s, edge).wallOut + 0.5 || f.kind === 1 ? f.y : Math.max(f.g, Math.min(f.y, f.g + 1))) + min;
    if (v.y < floor) v.y = floor;
    if (f.kind === 2 && route.at(ctx.player.s, here).kind === 2) { inside(v, q, 0.7); v.y = Math.min(v.y, f.y + ROOF); }
  }
  /** Ramène un point entre les deux murs. q : sa place sur la route. */
  function inside(v, q, gap) {
    const over = Math.abs(q.d) - (route.edges(q.s, edge).wallOut - gap); if (over <= 0) return;
    route.at(q.s, f); v.x -= f.nx * Math.sign(q.d) * over; v.z -= f.nz * Math.sign(q.d) * over;
  }
  /** Entre deux murs (tranchée, tunnel), une voiture en travers mettrait la caméra dans le mur : elle glisse le long. Rend l'angle à ajouter. */
  function slide(a, dist) {
    const p = ctx.player; route.at(p.s, here); route.edges(p.s, edge);
    if (here.kind !== 2 && here.y - here.g > -0.9) return null;
    const sx = Math.sin(a), sz = Math.cos(a), t = sx * here.tx + sz * here.tz, n = sx * here.nx + sz * here.nz, way = Math.sign(p.d) || 1;
    let lo = -edge.wallOut + 0.7, hi = -lo; if (here.kind === 2) { if (way > 0) lo = edge.wallIn + 0.3; else hi = -edge.wallIn - 0.3; }       // sous le toit, pas entre les poteaux
    const run = clamp(-n * dist, Math.min(0, lo - p.d), Math.max(0, hi - p.d)); if (Math.abs(t) > 0.35) along = Math.sign(t);
    if (Math.abs(run + n * dist) < 0.01) return 0;
    const N = -run / dist, K = along * Math.sqrt(Math.max(0, 1 - N * N));
    return wrap(Math.atan2(K * here.tx + N * here.nx, K * here.tz + N * here.nz) - a);
  }
  const lens = (deg, dt, k = 5) => { fov = snap ? deg : damp(fov, deg, k, dt); };
  function applyLens(nearPlane = 0.3) {
    // In a narrow window the sides matter: open the lens so the car keeps its size.
    const open = camera.aspect < 1.4 ? Math.min(1.5, 1.4 / camera.aspect) : 1;
    const deg = open > 1 ? Math.atan(Math.tan(fov * Math.PI / 360) * open) * 360 / Math.PI : fov;
    if (Math.abs(camera.fov - deg) > 0.005 || camera.near !== nearPlane) { camera.fov = deg; camera.near = nearPlane; camera.updateProjectionMatrix(); }
  }
  function shake(dt, amount) {
    const a = trauma * trauma;
    trauma = Math.max(0, trauma - dt * 1.7);
    const k = amount + a * 0.09, t = clock;
    camera.position.y += k * 0.5 * (Math.sin(t * 61) + Math.sin(t * 37.3 + 1));
    camera.position.addScaledVector(tmp.set(1, 0, 0).applyQuaternion(camera.quaternion), k * 0.45 * (Math.sin(t * 47.1 + 2) + Math.sin(t * 29.7)));
    camera.rotateZ(a * 0.045 * Math.sin(t * 41 + 1) + amount * 0.08 * Math.sin(t * 23));
    camera.rotateX(a * 0.025 * Math.sin(t * 53));
  }

  /** Vise `aim` en plaçant la cible au centre de la partie libre de l'écran. */
  function lookFree() {
    camera.up.set(0, 1, 0); camera.lookAt(aim);
    const t = Math.tan(camera.fov * Math.PI / 360);
    camera.rotateY(Math.atan(api.free.x * t * camera.aspect)); camera.rotateX(-Math.atan(api.free.y * t));
  }

  // ---------- regard du conducteur : souris ou doigt, stick droit, touches A et E (codes KeyQ et KeyE) ----------
  const gaze = { x: 0, want: 0, idle: 9, id: null, at: 0 };        // x : radians, + à droite
  function follow(dt, max) {
    const p = ctx.player, held = ctx.input?.held, stick = ctx.input?.look?.x || 0, fast = smooth(3, 40, Math.abs(p.speed));
    const key = (held?.has('KeyE') ? 1 : 0) - (held?.has('KeyQ') ? 1 : 0);
    gaze.idle += dt;
    if (stick) { gaze.want = stick * max; gaze.idle = 9; }
    else if (key) { gaze.want += key * 2.4 * dt; gaze.idle = 0; }
    else if (gaze.id !== null) gaze.idle = 0;
    else if (gaze.idle > 1.2 - 0.5 * fast) gaze.want = Math.abs(gaze.want) < 0.004 ? 0 : damp(gaze.want, 0, 2.2 + 3 * fast, dt);
    gaze.want = clamp(gaze.want, -max, max);
    gaze.x = snap ? gaze.want : damp(gaze.x, gaze.want, 11, dt);
    if (!gaze.want && Math.abs(gaze.x) < 0.002) gaze.x = 0;
    return gaze.x;
  }
  canvas.addEventListener('pointerdown', (e) => { if (ctx.game.state === 'drive' && gaze.id === null) { gaze.id = e.pointerId; gaze.at = e.clientX; try { canvas.setPointerCapture(e.pointerId); } catch {} } });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerId === gaze.id) { gaze.want += (e.clientX - gaze.at) * 3.6 / Math.min(innerWidth, 1100); gaze.at = e.clientX; } });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, (e) => { if (e.pointerId === gaze.id) gaze.id = null; });
  bus.on('state', ({ from }) => { if (from !== 'pause') gaze.x = gaze.want = 0; gaze.id = null; });

  // ---------- driving cameras ----------
  function chase(dt, far) {
    const p = ctx.player, v = Math.abs(p.speed), fast = smooth(15, 85, v), back = ctx.input?.lookBack;
    // The camera looks between where the nose points and where the car moves, so a drift shows the side of the car.
    const target = p.heading + (p.slipAngle || 0) * 0.6;
    angle = snap ? target : angle + wrap(target - angle) * (1 - Math.exp(-(6 + fast * 5) * dt));
    const pull = clamp((p.ax || 0) * 0.035, -0.45, 0.4) + (p.nitroOn ? 0.55 : 0);
    reach = snap ? pull : damp(reach, pull, 3.2, dt);
    slope = snap ? p.slope || 0 : damp(slope, p.slope || 0, 7, dt);
    lean = snap ? 0 : damp(lean, clamp((p.ay || 0) * 0.0032, -0.045, 0.045), 4, dt);
    // Une voiture haute ou longue demande plus de recul, et de passer au-dessus de son toit.
    const tall = Math.max(0, size.hgt - 1.18), long = Math.max(0, size.len - 4.55), g = back ? 0 : follow(dt, 2.62), side = Math.cos(g);
    let dist = (far ? 9.8 : 6.7) - fast * (far ? 0.6 : 0.85) + reach + long * 0.9 + tall * 1.5, h = (far ? 2.75 : 1.66) + tall * (far ? 0.95 : 0.98);
    let a = back ? angle + Math.PI : angle - g; const tilt = back ? -slope : slope * side, way = slide(a, dist), walls = way !== null;
    bend = snap ? way || 0 : damp(bend, way || 0, 9, dt); a += bend;
    fwd.set(Math.sin(a), 0, Math.cos(a));
    if (g && !walls) {
      // De côté, la caméra reste entre les deux murs de la route : ni immeuble, ni talus. Trop près, elle prend de la hauteur.
      pos.copy(p.pos).addScaledVector(fwd, -dist);
      const q = route.project(pos.x, pos.z, p.s), lim = route.edges(q.s, edge).wallOut - 0.4, over = Math.abs(q.d) - lim;
      if (over > 0) { const way = Math.sign(q.d), run = q.d * way - p.d * way, keep = run > 0.1 ? clamp((lim - p.d * way) / run, 0, 1) : 1, d = Math.max(size.wid + 1.2, dist * keep), k = smooth(0, 0.35, Math.abs(g)); h += (dist - d) * 0.22 * k; dist = lerp(dist, d, k); }
    }
    pos.copy(p.pos).addScaledVector(fwd, -dist);
    // Un véhicule à la place de la caméra : elle passe au-dessus.
    let roof = 0;
    if (g) { const q = route.project(pos.x, pos.z, p.s); for (const c of ctx.traffic?.cars ?? []) if (Math.abs(c.s - q.s) < c.len / 2 + 2.2 && Math.abs(c.d - q.d) < c.wid / 2 + 0.9) roof = Math.max(roof, c.hgt + 0.7 - h); }
    lift = snap ? roof : damp(lift, roof, roof > lift ? 9 : 2.5, dt); h += lift;
    pos.y += h - dist * tilt;
    if (walls) inside(pos, route.project(pos.x, pos.z, p.s), 0.7);
    above(pos, 0.7);
    camera.position.copy(pos);
    euler.set(Math.atan(tilt) - (far ? 0.075 : 0.03) - Math.min(0.5, Math.max(0, h - (far ? 2.75 : 1.66)) * 0.6 / dist), a + Math.PI, back ? 0 : -lean * side, 'YXZ');
    camera.quaternion.setFromEuler(euler);
    lens(54 + fast * 11 + (p.nitroOn ? 7 : 0), dt, 3.5); applyLens();
    shake(dt, 0.011 * smooth(35, 90, v) + (p.nitroOn ? 0.004 : 0));
  }

  function onCar(dt, cockpit) {
    const p = ctx.player, v = Math.abs(p.speed), fast = smooth(15, 85, v), eye = ctx.hero?.eye;
    if (cockpit) { if (eye) tmp.copy(eye); else tmp.set(0.36, 0.98, -0.15); } else if (ctx.hero?.bonnet) tmp.copy(ctx.hero.bonnet); else if (size.hgt < 1.25) tmp.set(0, 1.02, 0.62); else if (size.hgt < 2.2) tmp.set(0, size.hgt * 0.85, size.len * 0.2); else tmp.set(0, size.hgt * 0.62, size.len * 0.5 + 0.1);
    const g = ctx.input?.lookBack ? 0 : follow(dt, 1.92);
    camera.position.copy(tmp).applyQuaternion(p.quat).add(p.pos);
    turn = snap ? 0 : damp(turn, (p.steer || 0) * (cockpit ? 0.12 : 0.04), 5, dt);
    const back = ctx.input?.lookBack;
    local.setFromEuler(euler.set(cockpit ? -0.045 : -0.03, Math.PI - turn - g + (back ? Math.PI : 0), 0, 'YXZ'));
    // Take most of the body roll out, or the horizon swims.
    camera.quaternion.copy(p.quat).multiply(local);
    camera.rotateZ(back ? 0 : -(p.roll || 0) * 0.6 * Math.cos(g));
    if (back && !cockpit) camera.position.addScaledVector(tmp.set(0, 0.35, -size.len * 0.8).applyQuaternion(p.quat), 1);
    lens((cockpit ? 62 : 58) + fast * 10 + (p.nitroOn ? 6 : 0), dt, 3.5); applyLens(cockpit ? 0.08 : 0.15);
    shake(dt, 0.004 * smooth(30, 90, v));
  }

  // ---------- cinematic ----------
  /** World position from the car's place on the road: ahead metres in the travel direction, side metres to the right. Stays between the barriers. */
  function beside(ahead, side, h, out) {
    const p = ctx.player, s = clamp(p.s + ahead * p.dir, 0, route.length);
    route.edges(s, edge);
    const e = clamp(p.d * p.dir + side, edge.wallIn + 0.3, edge.wallOut - 0.3);
    return route.pos(s, e * p.dir, Math.min(h, CEILING), out);
  }
  function nextShot() {
    const p = ctx.player;
    shot.i = (shot.i + 1) % SHOTS.length;
    const S = SHOTS[shot.i];
    route.edges(p.s, edge);
    const e = p.d * p.dir, rightRoom = edge.wallOut - e, leftRoom = e - edge.wallIn;
    // Film from the side with the space; the sea or skyline side changes with the lane the player is in.
    shot.side = rightRoom > leftRoom ? 1 : -1;
    if (Math.min(rightRoom, leftRoom) > 7) shot.side = random() < 0.5 ? 1 : -1;
    shot.left = S.t * (0.85 + random() * 0.4); shot.age = 0; shot.cut = true; shot.hidden = 0;
    if (S.roadside) {
      const v = Math.abs(p.speed);
      if (v < 8) { nextShot(); return; }   // a car that stops never passes this camera
      const s = shot.s = p.s + p.dir * (v * shot.left * 0.55 + 12);
      route.edges(s, edge);
      const e2 = shot.side > 0 ? edge.wallOut - 0.25 : edge.wallIn + 0.25;
      route.pos(s, e2 * p.dir, S.h, shot.at);
    }
  }
  /** 2 = a vehicle drives through the camera, 1 = a vehicle hides the car, 0 = clear. */
  function blocked() {
    const cars = ctx.traffic?.cars; if (!cars) return 0;
    const p = ctx.player, q = route.project(camera.position.x, camera.position.z, p.s), h = camera.position.y - p.pos.y;
    let hidden = 0;
    for (const c of cars) {
      const ds = Math.abs(c.s - q.s) - c.len / 2, dd = Math.abs(c.d - q.d) - c.wid / 2;
      if (ds < 0.8 && dd < 0.6 && c.hgt > h - 0.4) return 2;
      const t = Math.abs(p.s - q.s) > 8 ? (c.s - q.s) / (p.s - q.s) : (c.d - q.d) / (p.d - q.d || 1);   // how far along the line of sight
      if (t < 0.02 || t > 0.98 || Math.abs(c.s - lerp(q.s, p.s, t)) > c.len / 2) continue;
      if (Math.abs(c.d - lerp(q.d, p.d, t)) < c.wid / 2 + 0.5 && c.hgt > lerp(h, 0.6, t)) hidden = 1;
    }
    return hidden;
  }
  function cinematic(dt) {
    const p = ctx.player;
    shot.left -= dt; shot.age += dt;
    if (shot.i < 0 || shot.left <= 0) nextShot();
    let S = SHOTS[shot.i];
    for (let tries = 0; tries < 3; tries++, S = SHOTS[shot.i]) {
      const drift = shot.age * 0.16;
      if (S.roadside) {
        camera.position.copy(shot.at);
        aim.copy(p.pos); aim.y += 0.6;
        const dist = camera.position.distanceTo(aim), passed = (p.s - shot.s) * p.dir;
        if ((passed > 30 && shot.age > 1) || dist > 420) { nextShot(); continue; }
        // The operator zooms: the car keeps its size until it rushes past.
        fov = clamp(2 * Math.atan(5.2 / dist) * 57.3, 9, 52);
      } else {
        { const k = Math.max(1, size.len / 4.55, size.hgt / 1.7); beside(S.x * k + (S.x > 0 ? -1 : 1) * drift, shot.side * S.y * k, S.h * k + drift * 0.12, camera.position); }
        above(camera.position, 0.4);
        tmp.set(0, size.hgt * 0.47, S.aim).applyQuaternion(p.quat); aim.copy(p.pos).add(tmp);
        fov = S.fov + 6 * smooth(30, 85, Math.abs(p.speed));
      }
      camera.up.set(0, 1, 0); camera.lookAt(aim);
      const block = blocked();
      shot.hidden = block ? shot.hidden + dt : 0;
      if (!block || (block === 1 && !shot.cut && shot.hidden < 0.5)) break;   // a truck passing in between is fine, but not for long
      nextShot();
    }
    shot.cut = false;
    applyLens(0.2);
    shake(dt, S.roadside ? 0.003 : 0.005 * smooth(20, 80, Math.abs(p.speed)));
  }

  /** Menu : lent aller-retour devant la voiture garée. La caméra reste sur l'accotement : à côté le trafic passe, et le mur cacherait la voiture. */
  function menu() {
    const p = ctx.player, sway = 0.5 - 0.5 * Math.cos(clock * 0.09), k = Math.max(1, size.len / 4.55, size.hgt / 1.6);
    fov = 44; applyLens();
    // Moins il reste de place entre les panneaux, plus on recule.
    const t = Math.tan(camera.fov * Math.PI / 360), room = Math.max(size.wid * 0.95 / (t * camera.aspect * api.free.w), size.hgt * 0.72 / (t * api.free.h));
    const ahead = size.len * 0.42 + Math.max(room, 3.4 * k) + sway * 0.8;
    route.edges(p.s, edge);
    route.pos(clamp(p.s + ahead * p.dir, 0, route.length), (edge.outer - lerp(0.6, -0.9, sway)) * p.dir, lerp(1.05, 1.45, sway) * Math.min(k, 1.4), camera.position);
    aim.copy(p.pos); aim.y += size.hgt * 0.5; lookFree();
  }

  // ---------- garage : la voiture est seule au milieu de la chaussée côté océan, la caméra tourne autour ----------
  const SPOT = 2700;                                               // la baie de Soumbédioune et ses pirogues
  const orbit = { yaw: -0.75, pitch: 0.13, zoom: 1, rest: 9, id: null, x: 0, y: 0 }, still = matchMedia('(prefers-reduced-motion: reduce)');
  const inGarage = () => ctx.game.state === 'garage';
  function park() { route.edges(ctx.player.s, edge); ctx.player.d = -(edge.inner + edge.outer) / 2; }
  bus.on('state', ({ state, from }) => {
    const fleet = ctx.scene.getObjectByName('fleet'); if (fleet && (state === 'garage' || from === 'garage')) fleet.visible = state !== 'garage';
    if (state === 'garage') { Object.assign(orbit, { yaw: -0.75, pitch: 0.13, zoom: 1, rest: 9, id: null }); ctx.game.place(SPOT); }
  });
  bus.on('teleport', () => { if (inGarage()) park(); });
  canvas.addEventListener('pointerdown', (e) => { if (inGarage() && orbit.id === null) { orbit.id = e.pointerId; orbit.x = e.clientX; orbit.y = e.clientY; try { canvas.setPointerCapture(e.pointerId); } catch {} } });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerId !== orbit.id) return; orbit.yaw -= (e.clientX - orbit.x) * 0.008; orbit.pitch = clamp(orbit.pitch + (e.clientY - orbit.y) * 0.005, 0.03, 1.1); orbit.x = e.clientX; orbit.y = e.clientY; orbit.rest = 0; });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, (e) => { if (e.pointerId === orbit.id) orbit.id = null; });
  canvas.addEventListener('wheel', (e) => { if (inGarage()) { e.preventDefault(); orbit.zoom = clamp(orbit.zoom * Math.exp(e.deltaY * 0.001), 0.7, 1.5); } }, { passive: false });
  function garage(dt) {
    const p = ctx.player, look = ctx.input?.look; orbit.rest += dt;
    if (look?.x || look?.y) { orbit.yaw += look.x * 2 * dt; orbit.pitch = clamp(orbit.pitch - look.y * dt, 0.03, 1.1); orbit.rest = 0; }
    else if (orbit.id === null && orbit.rest > 2 && !still.matches) orbit.yaw += 0.22 * dt;
    fov = 32; applyLens();
    const t = Math.tan(camera.fov * Math.PI / 360), a = p.heading + orbit.yaw, c = Math.cos(orbit.pitch);
    const dist = (Math.max(size.len * 0.56 / (t * camera.aspect * api.free.w), size.hgt * 0.8 / (t * api.free.h)) + size.wid * 0.6) * orbit.zoom;
    aim.copy(p.pos); aim.y += size.hgt * 0.46;
    camera.position.set(Math.sin(a) * c, Math.sin(orbit.pitch), Math.cos(a) * c).multiplyScalar(dist).add(aim);
    above(camera.position, 0.35); lookFree();
  }

  // ---------- photo mode ----------
  // Free orbit around the frozen car. Mouse: drag = orbit, right or shift drag = move, wheel = zoom. Touch: one finger orbits, two pinch and move.
  // Keys: arrows or WASD orbit, R/F or +/- zoom, Q/E roll, Z/X lens.
  const photo = { yaw: 0, pitch: 0.12, dist: 6, roll: 0, fov: 45, target: new THREE.Vector3() };
  const fingers = new Map();
  let pinch = 0;
  function startPhoto() {
    const p = ctx.player;
    photo.target.copy(p.pos); photo.target.y += 0.6;
    tmp.copy(camera.position).sub(photo.target);
    photo.dist = clamp(tmp.length(), 3, 14); photo.yaw = Math.atan2(tmp.x, tmp.z);
    photo.pitch = clamp(Math.asin(clamp(tmp.y / tmp.length(), -1, 1)), 0.05, 1.2); photo.roll = 0; photo.fov = clamp(camera.fov, 15, 100);
    fingers.clear();
  }
  function pan(dx, dy) {
    const k = photo.dist * Math.tan(photo.fov * Math.PI / 360) * 2 / innerHeight;
    photo.target.addScaledVector(tmp.set(1, 0, 0).applyQuaternion(camera.quaternion), -dx * k);
    photo.target.addScaledVector(tmp.set(0, 1, 0).applyQuaternion(camera.quaternion), dy * k);
    tmp.copy(photo.target).sub(ctx.player.pos); tmp.clampLength(0, 12); photo.target.copy(ctx.player.pos).add(tmp);
  }
  const inPhoto = () => ctx.game.state === 'photo';
  canvas.addEventListener('pointerdown', (e) => { if (inPhoto()) { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, move: e.button === 2 || e.shiftKey }); pinch = 0; } });
  canvas.addEventListener('pointermove', (e) => {
    const o = fingers.get(e.pointerId); if (!o || !inPhoto()) return;
    const dx = e.clientX - o.x, dy = e.clientY - o.y; o.x = e.clientX; o.y = e.clientY;
    if (fingers.size >= 2) {
      const [a, b] = [...fingers.values()], gap = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) photo.dist = clamp(photo.dist * pinch / Math.max(gap, 1), 1.8, 40);
      pinch = gap; pan(dx / 2, dy / 2);
    } else if (o.move) pan(dx, dy);
    else { photo.yaw -= dx * 0.006; photo.pitch = clamp(photo.pitch + dy * 0.005, -0.15, 1.5); }
  });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, (e) => { fingers.delete(e.pointerId); pinch = 0; });
  canvas.addEventListener('contextmenu', (e) => { if (inPhoto()) e.preventDefault(); });
  canvas.addEventListener('wheel', (e) => { if (inPhoto()) { e.preventDefault(); photo.dist = clamp(photo.dist * Math.exp(e.deltaY * 0.0012), 1.8, 40); } }, { passive: false });
  canvas.style.touchAction = 'none';

  function photoCamera(dt) {
    const held = ctx.input?.held, k = (...codes) => (codes.some((c) => held?.has(c)) ? 1 : 0), look = ctx.input?.look;
    photo.yaw += ((k('ArrowRight', 'KeyD') - k('ArrowLeft', 'KeyA')) * 1.1 + (look?.x || 0) * 1.8) * dt;
    photo.pitch = clamp(photo.pitch + ((k('ArrowUp', 'KeyW') - k('ArrowDown', 'KeyS')) * 0.7 - (look?.y || 0) * 1.2) * dt, -0.15, 1.5);
    photo.dist = clamp(photo.dist * Math.exp((k('KeyG', 'Minus') - k('KeyR', 'Equal')) * 1.2 * dt), 1.8, 40);
    photo.roll = clamp(photo.roll + (k('KeyE') - k('KeyQ')) * 0.6 * dt, -1.2, 1.2);
    photo.fov = clamp(photo.fov + (k('KeyX') - k('KeyZ')) * 28 * dt, 15, 100);
    const c = Math.cos(photo.pitch);
    camera.position.set(Math.sin(photo.yaw) * c, Math.sin(photo.pitch), Math.cos(photo.yaw) * c).multiplyScalar(photo.dist).add(photo.target);
    above(camera.position, 0.25);
    fov = photo.fov; applyLens(0.1);
    aim.copy(photo.target); lookFree(); camera.rotateZ(photo.roll);
  }

  // ---------- which camera ----------
  function update(dt) {
    const state = ctx.game.state;
    if (override) return override(camera, dt);
    if (state === 'pause') { if (!snap) return; dt = 0; }              // the picture stands still behind the pause screen
    clock += dt; measure();
    if (state === 'photo') photoCamera(dt);
    else if (state === 'menu' || (state === 'finish' && ctx.player.arrival === 'garee')) menu();   // avant : la caméra du joueur, jusqu'au noir
    else if (state === 'garage') garage(dt);
    else if (state === 'replay') cinematic(dt);
    else if (api.mode === 4) {
      // En mode cinéma, regarder autour de soi reprend la main le temps du geste.
      const own = gaze.id !== null || gaze.want || ctx.input?.look?.x || ctx.input?.held?.has('KeyQ') || ctx.input?.held?.has('KeyE');
      if (own) { if (shot.i >= 0) snap = true; shot.i = -1; chase(dt, true); } else cinematic(dt);
    }
    else if (api.mode >= 2) onCar(dt, api.mode === 3);
    else chase(dt, api.mode === 1);
    snap = false;
  }
  return api;
}
