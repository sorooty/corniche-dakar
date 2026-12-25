// The player's car in the world: runs js/physics.js with the current input and turns road coordinates into a pose.
import * as THREE from 'three';
import { clamp } from './core.js';
import { createPhysics } from './physics.js';
import { carById } from './cars.js';

const UP_ORDER = 'YXZ';
// Arrivée : la voiture ralentit, l'image passe au noir, et la voiture reparaît garée devant la ville.
const ROLL = 270;                  // m pour s'arrêter après la ligne
const ROLL_TIME = 5;               // s avant le noir, même si elle roule encore
const BLACK = 0.45;                // s, comme le fondu de ui.css
const PARK = 320;                  // m avant le bout de la route

export function create(ctx) {
  const { route, bus, env } = ctx;
  const frame = {}, euler = new THREE.Euler(0, 0, 0, UP_ORDER), auto = { steer: 0, throttle: 0, brake: 0 }, still = { steer: 0, throttle: 0, brake: 0 };
  const p = ctx.player = createPhysics(route, (type, data) => bus.emit(type, data));
  Object.assign(p, { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), heading: 0, headlights: false, update });
  p.setSpec(carById(ctx.settings.get('car')));
  bus.on('setting:car', (id) => { p.setSpec(carById(id)); if (ctx.game.state !== 'drive') ctx.game.place(p.s); });
  let lightsWish = null, stopIn = 0, laneAtFinish = 0, phase = '', since = 0;

  const placeOnRoad = p.place, putBack = p.reset;
  /** Before a run the car waits on the parking strip, out of the way of the traffic. */
  p.place = (s, dir) => {
    const e = route.edges(s);
    placeOnRoad(s, dir, ctx.game.state === 'drive' ? undefined : dir * (e.outer + 1.12));
    p.nitro = 1;
    sync();
  };
  p.reset = () => { putBack(); sync(); bus.emit('putback', {}); };
  /** Headlights follow the light outside until the player switches them. */
  p.toggleLights = () => { lightsWish = !p.headlights; };

  bus.on('nearmiss', () => p.addNitro(0.1));
  bus.on('setting:time', () => { lightsWish = null; });
  bus.on('state', ({ state, from }) => {
    // Coming back from a replay the roll-out goes on; the pose at this moment is still the recorded one.
    if (state !== 'finish' || from !== 'drive') return;
    stopIn = ROLL; laneAtFinish = p.d; arrival('roule');
  });
  /** 'roule', puis 'noir', puis 'garee' : cameras.js et ui.js suivent. */
  function arrival(next) { phase = p.arrival = next; since = 0; bus.emit('arrival', { phase }); }
  function parkAtEnd() {
    const s = p.dir > 0 ? route.length - PARK : PARK;
    placeOnRoad(s, p.dir, p.dir * (route.edges(s).outer + 1.12));
    arrival('garee');
  }

  /** Avance par petits pas : à grande vitesse la voiture ne saute pas par-dessus une autre entre deux images. */
  function drive(dt, input, grip) {
    const n = Math.max(1, Math.min(8, Math.ceil(dt * Math.max(60, Math.abs(p.vx) * 1.6)))), cars = ctx.traffic?.cars;
    for (let i = 0; i < n; i++) { p.step(dt / n, input, grip); if (cars) p.collide(cars); }
  }

  function update(dt) {
    const state = ctx.game.state, grip = env.grip ?? 1;
    if (p.held) { /* contrôle de police : la voiture ne bouge pas */ }
    else if (state === 'drive') {
      drive(dt, ctx.input, grip);
    } else if (state === 'finish') {
      since += dt;
      if (phase === 'garee') drive(dt, still, grip);
      else if (phase === 'noir' && since > BLACK) parkAtEnd();
      else {
        const v = p.vx, lead = ctx.traffic?.sim?.carAhead(120), slower = lead ? Math.max(0, v - lead.speed) : 0;
        const gap = lead ? Math.max(1, Math.abs(lead.s - p.s) - (lead.len + p.len) / 2 - 3) : 1;
        auto.steer = p.autoSteer(laneAtFinish, grip);
        auto.brake = v > 0.5 ? clamp(Math.max(v * v / (2 * Math.max(3, stopIn)), slower * slower / (2 * gap), lead && gap < 5 ? 5 : 0) / 13, 0.04, 1) : 0;
        if (v < 0.5) p.vx = 0;
        stopIn -= v * dt;
        drive(dt, auto, grip);
        if (phase === 'roule' && (since > ROLL_TIME || p.vx < 0.5)) arrival('noir');
      }
    } else if (state === 'replay') ctx.replay?.apply?.(dt);
    p.headlights = lightsWish ?? (env.night > 0.25 || env.rain > 0.3 || env.dust > 0.5);
    sync();
  }

  function sync() {
    route.at(p.s, frame);
    p.heading = frame.heading + (p.dir < 0 ? Math.PI : 0) - p.yaw;
    p.pos.set(frame.x + frame.nx * p.d, frame.y + p.h + p.heave * 0.4, frame.z + frame.nz * p.d);
    euler.set(p.pitch - Math.atan(p.slope * Math.cos(p.yaw)), p.heading, -p.roll, UP_ORDER);
    p.quat.setFromEuler(euler);
    // vehicles.js runs before this module, so its copy of the pose is one frame old: at 300 km/h that is 1.4 m.
    ctx.hero?.group?.position.copy(p.pos); ctx.hero?.group?.quaternion.copy(p.quat);
  }

  sync();
  return p;
}
