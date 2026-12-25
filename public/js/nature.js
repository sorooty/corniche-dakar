// Everything on the ground beside the Corniche: terrain, side roads, water, plants, parked cars, people, boats, birds.
// nature-map.js knows where things are, nature-ground.js draws surfaces, nature-plants.js makes the models;
// this file decides what stands where and keeps the instanced pools filled around the camera.
import * as THREE from 'three';
import { clamp, createStreamer, lerp, rng } from './core.js';
import { CELL, CHUNK, HALF, createMap } from './nature-map.js';
import { createGround } from './nature-ground.js';
import { FRAME, PROTOS, TREES, createPlantMaterials } from './nature-plants.js';

/** Reach in metres of [near model, simple model, picture] at best quality; shadow = the near model casts one. */
const REACH = {
  date: [70, 300, 1700], coco: [70, 300, 1700], filao: [70, 260, 1700], baobab: [80, 300, 1700], shade: [65, 260, 1700], acacia: [65, 260, 1700], flamboyant: [70, 280, 1700], bougainvillea: [55, 240], shrub: [150], hedge: [210], rock: [420],
  lamp: [80, 600], sedan: [280], suv: [280], van: [280], bench: [140], planter: [160], shelter: [300], boubou: [260], femme: [260], walker: [260], sport: [260], mouton: [150], kiosk: [260], stall: [180], cafe: [150], gym: [170], pirogue: [500],
};
const NO_SHADOW = new Set(['boubou', 'femme', 'walker', 'sport', 'shrub', 'rock', 'mouton']);
/** Demi-encombrement (m) : rien de tout cela n'approche à moins de 1,5 m de la bordure de la chaussée. Les arbres comptent leur couronne. */
const RAD = { hedge: .7, bougainvillea: 1.2, shrub: .7, rock: 1.8, lamp: 2.5, sedan: 2.4, suv: 2.6, van: 2.8, bench: 1.8, planter: .8, shelter: 2.8, boubou: .4, femme: .4, walker: .4, sport: .4, mouton: .7, kiosk: 2.2, stall: 1.5, cafe: 1.6, gym: 3.2, pirogue: 6.8 };
const TYPES = Object.keys(REACH), STRIDE = 13, CAP = [420, 800], FAR_CAP = 5000;
const PAINT = ['#f4f4f2', '#f4f4f2', '#e8e6e0', '#c9ccce', '#9aa0a4', '#2a2c30', '#7a2028', '#22406a', '#b9a98a', '#e6b322', '#3f6f5a'];
const PAINTS = PAINT.map((hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; }), WHITE = [1, 1, 1];
/** Essences par quartier, jusqu'à s : arbres de rue, puis arbres des terrains. */
const ESSENCES = [
  [1100, ['shade', 'shade', 'flamboyant', 'date'], ['shade', 'shade', 'filao', 'flamboyant', 'date']],
  [3700, ['shade', 'shade', 'coco'], ['shade', 'filao', 'coco', 'acacia', 'baobab']],
  [5600, ['flamboyant', 'shade', 'filao', 'date'], ['shade', 'flamboyant', 'filao', 'baobab']],
  [8200, ['filao', 'shade', 'flamboyant', 'shade'], ['filao', 'shade', 'acacia', 'baobab', 'flamboyant']],
  [10100, ['baobab', 'acacia', 'shade'], ['acacia', 'acacia', 'baobab', 'filao', 'shade']],
  [1e9, ['acacia', 'baobab', 'filao'], ['acacia', 'baobab', 'filao', 'coco']],
];
const essences = (s) => ESSENCES.find((e) => s < e[0]);

export async function create(ctx) {
  const { route, scene, data, bus } = ctx, F = {}, Z = {}, P = new THREE.Vector3();
  const clear = (await Promise.all(['./landmarks-dakar.js'].map((f) => import(f).then((m) => m.CLEAR ?? [], () => [])))).flat();
  const map = createMap({ route, data, clear, paved: ctx.road?.paved, signs: ctx.signs?.layout });
  await new Promise((r) => setTimeout(r));
  const ground = createGround(ctx, map), plants = createPlantMaterials(ctx);
  await new Promise((r) => setTimeout(r));
  const protos = Object.fromEntries(Object.entries(PROTOS).map(([k, make]) => [k, make()]));
  scene.add(ground.far, ground.water);
  const originOf = (i) => route.groundPos(Math.min(i * CHUNK + 100, route.length), 0, 0, new THREE.Vector3());

  // ---------- what stands where ----------
  /** Fills lists {type: numbers} for chunk i, and returns the parking strips. An item: x y z cos sin height r g b phase glow cloth moves. */
  function furnish(i, o, lists) {
    const s0 = i * CHUNK, s1 = Math.min(s0 + CHUNK, route.length), g = map.grid(i).slice(), r = rng(7000 + i), parking = [], z = map.zone(s0 + 100, {});
    const pick = (a) => a[Math.floor(r() * a.length)], dir = (s) => route.at(s, F).heading, bord = (s) => route.edges(clamp(s, 0, route.length), Z).wallOut + 1.5;
    /** Places one thing when a square of half size r is free. yaw is in world space. */
    function put(type, s, d, { yaw = r() * 6.283, k = 1, h = k, tint = WHITE, free = .8, cloth = 0, move = 0, phase = r(), lift = 0, wet = false } = {}) {
      const tree = type in FRAME, R = tree ? (FRAME[type][0] / 2) * k : RAD[type] * k;
      if (s < s0 || s >= s1 || Math.abs(d) > HALF - 4 || Math.abs(d) - R < bord(s) || (free && !map.free(g, s0, s, d, free)) || (tree && map.hides(s, d))) return false;
      route.groundPos(s, d, 0, P); if (!wet && ctx.city?.blocked?.(P.x, P.z)) return false;
      if (!free && !wet) { const c = map.cellAt(g, s0, s, d); if (c === CELL.BUILDING || c === CELL.WATER || c === CELL.LANDMARK) return false; }
      if (tree) {
        if (map.crowds(g, s0, s, d, R)) return false;      // no crown touches a bridge or a landmark
        if (ctx.city?.blocked && [[1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].some(([a, b]) => ctx.city.blocked(P.x + a, P.z + b))) return false;
      }
      if (move >= 1) for (const q of [-8, -4, 4, 8]) {     // tout le trajet du marcheur doit être libre
        const x = P.x + Math.sin(yaw) * q, y = P.z + Math.cos(yaw) * q, e = route.project(x, y, s), c = e.s < s0 - 15 || e.s > s1 + 15 ? 0 : map.cellAt(g, s0, e.s, e.d);
        if (Math.abs(e.d) - .5 < bord(e.s) || c === CELL.BUILDING || c === CELL.WATER || c === CELL.LANDMARK || ctx.city?.blocked?.(x, y)) return false;
      }
      (lists[type] ??= []).push(P.x - o.x, (wet ? Math.max(-.7, map.groundY(s, d)) : map.groundY(s, d)) + lift - o.y, P.z - o.z, Math.cos(yaw) * k, Math.sin(yaw) * k, h, ...tint, phase, .12 + .88 * Math.exp(-Math.max(0, Math.abs(d) - 32) / 28), cloth, move);
      if (free) map.use(g, s0, s, d, free);
      return true;
    }
    const green = () => { const t = .82 + r() * .3; return [t * (.96 + r() * .16), t, t * (.82 + r() * .2)]; };
    /** Côté océan les arbres sont rares et loin de la route : la vue reste ouverte. */
    const inland = (s) => map.coastD(clamp(s, 0, route.length)) > 230;
    const tree = (type, s, d, free = 1.2) => {
      if (d < 0 && !inland(s) && (d > -46 || r() < .8)) return false; if (d < 0 && r() < .35) return false;
      const k = (type === 'baobab' ? .72 : .78) + r() * .36; return put(type, s, d, { k, h: k * (.9 + r() * .22), tint: green(), free: type === 'baobab' ? Math.max(free, 2) : free });
    };
    const mix = (s) => pick(essences(s)[2]);
    /** Une personne en chemin ou arrêtée. */
    const passant = (s, d, yaw, walks = r() < .7) => { const q = r(), t = q < .3 ? 'boubou' : q < .62 ? 'femme' : 'walker'; return put(t, s, d, { yaw: yaw + (r() < .5 ? Math.PI : 0), k: .94 + r() * .1, cloth: t === 'walker' ? 7 + Math.floor(r() * 5) : Math.floor(r() * 7), move: walks ? 1 : 0, free: .3 }); };

    // Côté ville : arbres d'alignement espacés, haies d'euphorbes, bougainvilliers, herbe sèche.
    const front = ground.frontage(i, g);
    {
      const F0 = (s) => front[0][clamp(Math.round((s - s0) / 2), 0, CHUNK / 2)], E = (s) => map.edge(s, 1);
      for (let s = Math.ceil(s0 / 13) * 13; s < s1; s += 13) {
        const w = F0(s) - E(s), type = rng(Math.floor(s / 260) * 7 + 3)() < .8 ? essences(s)[1][Math.floor(rng(Math.floor(s / 260) * 5)() * essences(s)[1].length)] : pick(essences(s)[1]);
        if (w > 4.5 && r() < (map.lush(s, 1) ? .85 : .3)) tree(type, s + r() * 3, E(s) + Math.min(w - 1.4, 4.6 + r() * 2), .9);
      }
      for (let s = Math.ceil(s0 / 3) * 3; s < s1; s += 3) {
        const w = F0(s) - E(s), q = rng(Math.floor(s / 60) * 2 + 40)(), yaw = dir(s), e = E(s);
        if (w > 1.8 && map.lush(s, 1) && q < .4) put('hedge', s, e + 1.1, { yaw, h: .8 + r() * .5, tint: green(), free: .4 });
        else if (w > 3 && map.lush(s, 1) && q < .55 && r() < .4) put('bougainvillea', s, e + 1.8, { k: .8 + r() * .6, tint: r() < .3 ? [1.25, .8, .55] : r() < .3 ? [1.2, 1.2, 1.2] : WHITE, free: .6 });
        else if (r() < .3 + z.sandy * .4) put('shrub', s + r() * 3, e + .8 + r() * Math.min(24, Math.max(0, w)), { k: .4 + r() * .6, tint: green(), free: .3 });
      }
      for (let s = s0 + 6; s < s1; s += 17) if (F0(s) - E(s) > 2.6 && r() < z.paved * .8) passant(s + r() * 8, E(s) + 1.2 + r(), dir(s));
    }

    // Côté océan : promenade, sportifs, agrès, kiosques, puis plage ou rochers.
    for (let s = s0 + 3; s < s1; s += 6) {
      const a = map.promenade(s, front[1][clamp(Math.round((s - s0) / 2), 0, CHUNK / 2)]), yaw = dir(s); if (!a) continue;
      if (r() < .3) { const run = r() < .6; if (run) put('sport', s, -a - 1 - r() * 3.4, { yaw: yaw + (r() < .5 ? Math.PI : 0), cloth: 7 + Math.floor(r() * 5), move: 2, free: .3 }); else passant(s, -a - 1 - r() * 3.4, yaw); }
      if (s % 48 < 6) put(r() < .7 ? 'bench' : 'planter', s, -a - 5.9, { yaw, free: .8 });
      if (s % 36 < 6 && r() < .6) put('shrub', s, -a - 8 - r() * 14, { k: .5 + r() * .7, tint: green(), free: .4 });
    }
    const spot = (tries, near, far, free) => { for (let n = 0; n < tries; n++) { const s = lerp(s0 + 8, s1 - 8, r()), a = map.promenade(s, front[1][clamp(Math.round((s - s0) / 2), 0, CHUNK / 2)]), d = -(a + lerp(near, far, r())); if (a && map.shore(s, d) > 7 && map.free(g, s0, s, d, free)) return [s, d]; } return null; };
    if (r() < .55) { const p = spot(8, 9, 24, 4); if (p) { const [s, d] = p, yaw = dir(s); put('gym', s, d, { yaw: yaw + Math.PI / 2, free: 2.4 }); for (let n = 0; n < 5; n++) put('sport', s + (r() - .5) * 9, d + 3.2 + r() * 2, { yaw: r() * 6.283, cloth: 7 + Math.floor(r() * 5), move: r() < .6 ? .5 : 0, free: .4 }); } }
    if (r() < .5) { const p = spot(8, 10, 22, 6); if (p) { const [s, d] = p, yaw = dir(s) + Math.PI / 2, team = 7 + Math.floor(r() * 5), ph = r(); for (let q = 0; q < 4; q++) for (let k = -2; k <= 2; k++) if (r() < .85) put('sport', s + k * 2.1 + (r() - .5) * .5, d - 2 + q * 1.9 + (r() - .5) * .4, { yaw, cloth: r() < .6 ? team : 7 + Math.floor(r() * 5), move: .5, phase: ph, free: .3 }); put('sport', s, d + 8.2, { yaw: yaw + Math.PI, cloth: 11, move: .5, phase: ph, free: .3 }); } }
    if (r() < .75) { const p = spot(8, 7.4, 12, 2.4); if (p) { const [s, d] = p, yaw = dir(s); put('kiosk', s, d, { yaw: yaw + Math.PI, cloth: 7 + Math.floor(r() * 5), free: 1.6 }); for (const [x, y] of [[4.4, 0], [-4.4, .6], [7.8, -1]]) if (r() < .8) put('cafe', s + x, d + y, { cloth: 7 + Math.floor(r() * 5), free: 1.3 }); passant(s + 2, d + 2.6, yaw, false); } }
    if (r() < .6) { const p = spot(6, 6.6, 9, 1.5); if (p) put('stall', ...p, { yaw: dir(p[0]) + Math.PI, cloth: Math.floor(r() * 12), free: 1.3 }); }

    // Le rivage : basalte au pied des falaises, cocotiers et pirogues sur les plages.
    for (let s = s0 + 2; s < s1; s += 4) {
      const c = map.coastD(s), b = map.beach(s); if (c > HALF - 12) continue;
      if (r() > b + .12) for (let n = 1 + Math.floor(r() * 2.6); n > 0; n--) put('rock', s + r() * 4, -c - 7 + r() * 12, { k: .6 + r() * r() * 1.9, h: .5 + r() * 1.3, tint: r() < .25 ? [1.7, 1.25, 1] : WHITE, free: 0, wet: true });
      if (b > .6) {
        const boats = s < 2500 || (s > 8400 && s < 9100); if (boats && s % 8 < 4 && r() < .72) put('pirogue', s, -c + 11 + r() * 5, { yaw: dir(s) - Math.PI / 2 + (r() - .5) * .35, cloth: Math.floor(r() * 12), lift: .22, free: 0 });
        if (r() < .1 && c > 70) put('coco', s, -c + 26 + r() * 12, { k: .8 + r() * .35, tint: green(), free: 1 });
        if (r() < .22) passant(s, -c + 6 + r() * 16, dir(s), r() < .5);
        if (r() < .06) put('cafe', s, -c + 18 + r() * 5, { cloth: Math.floor(r() * 12), free: 1.4 });
      }
    }

    // Along the side roads: lamps, parking, trees, people, furniture.
    for (const [road, k] of map.segs[i]) {
      const p = road.pts, a = k * 7, b = a + 7, a0 = p[a + 6], a1 = p[b + 6], link = road.k.endsWith('_link'), at = (t, e, out) => { const cs = lerp(p[a], p[b], t), cd = lerp(p[a + 1], p[b + 1], t), es = lerp(p[a + e], p[b + e], t), ed = lerp(p[a + e + 1], p[b + e + 1], t); return [es + ((es - cs) / road.half) * out, ed + ((ed - cd) / road.half) * out]; };
      const marks = (step, off, fn) => { for (let q = Math.ceil((a0 - off) / step) * step + off; q < a1; q += step) fn((q - a0) / (a1 - a0), Math.round(q / step)); };
      const h = dir(clamp(p[a], 0, route.length)), along = h + Math.atan2(p[b + 1] - p[a + 1], p[b] - p[a]) * -1;       // heading of the road piece; d grows to the right, which is clockwise
      marks(34, 17, (t) => put('lamp', ...at(t, 2, .7), { yaw: along + Math.PI, free: .3 }));
      const roll = rng(Math.floor(a0 / 70) * 13 + road.n)();
      if (!link && a1 - a0 > 4 && z.paved > .12 && roll < .4) for (const e of [4, 2]) {
        const mid = at(.5, e, 3); if (!map.free(g, s0, ...mid, 2) || !map.free(g, s0, ...at(.1, e, 3), 1.6) || !map.free(g, s0, ...at(.9, e, 3), 1.6)) continue;
        const Q = [at(0, e, .3), at(0, e, 5.2), at(1, e, .3), at(1, e, 5.2)]; if (Q.some(([s, d]) => Math.abs(d) < bord(s) + 1)) continue;
        marks(2.9, 1.35, (t) => { if (r() < .5) put(pick(['sedan', 'sedan', 'suv', 'suv', 'van']), ...at(t, e, 2.85), { yaw: along + (e === 4 ? -1 : 1) * Math.PI / 2 + (r() < .3 ? Math.PI : 0) + (r() - .5) * .1, tint: pick(PAINTS), free: 0 }); });
        for (const t of [.15, .5, .85]) map.use(g, s0, ...at(t, e, 2.8), 2.6);
      }
      for (const e of [2, 4]) {
        marks(14, e, (t) => { if (r() < z.green * .9) { const [s, d] = at(t, e, link ? 4 : 3); tree(mix(s), s, d, 1); } });
        if (link) continue;
        marks(17, e * 2, (t) => { if (r() < z.paved * .75) passant(...at(t, e, 1.5), along); });
        marks(37, 9, (t) => { const q = r(); if (q < .32) put('stall', ...at(t, e, 2.4), { yaw: along + (e === 2 ? 0 : Math.PI), cloth: Math.floor(r() * 12), free: 1.2 }); else if (q < .45) put('kiosk', ...at(t, e, 2.8), { yaw: along + (e === 2 ? 0 : Math.PI), cloth: 7 + Math.floor(r() * 5), free: 1.5 }); else if (q < .6) put('bench', ...at(t, e, 2.6), { yaw: along, free: .8 }); });
        if (e === 4) marks(420, 60, (t) => put('shelter', ...at(t, e, 2.4), { yaw: along + Math.PI, free: 1.5 }));
      }
    }

    for (const [s, d] of map.trees[i]) tree(mix(s), s, d, .6);

    // Parks and squares: trees inside.
    for (const q of map.greens[i]) {
      const [a, b, c, e] = q.box, pp = q.p, inside = (s, d) => { let y = false; for (let m = 0, n = pp.length - 2; m < pp.length; n = m, m += 2) if (pp[m + 1] > d !== pp[n + 1] > d && s < pp[m] + ((d - pp[m + 1]) / (pp[n + 1] - pp[m + 1])) * (pp[n] - pp[m])) y = !y; return y; };
      const sa = Math.max(a, s0), sb = Math.min(b, s1), da = Math.max(c, -HALF), db = Math.min(e, HALF), n = Math.min(60, ((sb - sa) * (db - da)) / 260);
      for (let m = 0; m < n; m++) { const s = lerp(sa, sb, r()), d = lerp(da, db, r()); if (!inside(s, d)) continue; if (r() < .7) tree(mix(s), s, d, 1.6); else put('shrub', s, d, { k: .6 + r() * .8, tint: green(), free: .4 }); }
    }

    // Car parks between the buildings: two rows of cars along an aisle, on bare ground.
    for (let n = Math.round(14 * z.paved); n > 0; n--) {
      const L = 16.2 + Math.floor(r() * 4) * 5.4, s = lerp(s0 + 2, s1 - L - 2, r()), sg = r() < .2 ? -1 : 1, d = sg * lerp(map.edge(s, sg) + 14, HALF - 20, r() ** 1.4), yaw = dir(s);
      let ok = s > s0 && (sg > 0 || inland(s)); for (let q = 0; q <= L && ok; q += 5.4) { route.groundPos(s + q, d, 0, P); ok = map.free(g, s0, s + q, d - 5.5, 2.7) && map.free(g, s0, s + q, d, 2.7) && map.free(g, s0, s + q, d + 5.5, 2.7) && !ctx.city?.blocked?.(P.x, P.z); }
      if (!ok) continue;
      for (const e of [-1, 1]) for (let q = 1.35; q < L; q += 2.9) if (r() < .6) put(pick(['sedan', 'sedan', 'suv', 'suv', 'van']), s + q, d + e * 5.5, { yaw: yaw + (r() < .5 ? 1 : -1) * Math.PI / 2 + (r() - .5) * .1, tint: pick(PAINTS), free: 0 });
      if (z.sandy < .4) parking.push([[s, d - 8], [s, d + 8], [s + L, d - 8], [s + L, d + 8], 0]);
      for (let q = 2.7; q < L; q += 2.7) for (const e of [-5.5, 0, 5.5]) map.use(g, s0, s + q, d + e, 2.8);
      for (const q of [-2.2, L + 2.2]) for (const e of [-5, 5]) tree('shade', s + q, d + e, .8);
    }

    // The open ground further out, with a few sheep.
    for (let n = Math.round(150 * (z.green * .75 + .25)); n > 0; n--) { const s = lerp(s0, s1, r()), sg = r() < .35 ? -1 : 1, e = map.edge(s, sg); tree(mix(s), s, sg * lerp(e + 7, HALF, r() ** 1.3), 1.8); }
    for (let n = Math.round(150 * z.sandy); n > 0; n--) { const s = lerp(s0, s1, r()), sg = r() < .5 ? -1 : 1, d = sg * lerp(map.edge(s, sg) + 1, 170, r() ** 1.5); if (map.shore(s, d) > 9) put('shrub', s, d, { k: .4 + r() * .9, tint: green(), free: .4 }); }
    if (r() < .25 + z.sandy * .6) for (let q = 0; q < 12; q++) { const s = lerp(s0 + 8, s1 - 8, r()), sg = r() < .4 ? -1 : 1, d = sg * lerp(map.edge(s, sg) + 6, 80, r()); if (map.shore(s, d) < 12 || !map.free(g, s0, s, d, 3)) continue; for (let n = 3 + Math.floor(r() * 5); n > 0; n--) put('mouton', s + (r() - .5) * 6, d + (r() - .5) * 6, { k: .85 + r() * .3, tint: r() < .25 ? [.32, .24, .2] : WHITE, free: .4 }); break; }
    return parking;
  }

  // ---------- streaming ----------
  const lists = new Map(); let dirty = true;                       // chunk → {o, items}
  const group = (o, ...m) => { const G = new THREE.Group(); G.position.copy(o); for (const q of m) if (q) G.add(q); return G; };
  const surfaces = createStreamer({ scene, route, size: CHUNK, ahead: 1700, behind: 330, build(i) { const o = originOf(i); return group(o, ground.buildGround(i, o, map.grid(i)), ground.buildFoam(i, o)); }, onDrop: (i, G) => ground.release(G.children[0].userData.mat) });
  const things = createStreamer({ scene, route, size: CHUNK, ahead: 1610, behind: 300, build(i) {
    const o = originOf(i), items = {}, parking = furnish(i, o, items); for (const k in items) items[k] = Float32Array.from(items[k]);
    lists.set(i, { o, items }); dirty = true; return group(o, ground.buildRoads(i, o, map.grid(i), parking));
  }, onDrop: (i) => { lists.delete(i); dirty = true; } });
  let rebuild = false; bus.on('ready', () => { rebuild = !!ctx.city; });      // the first chunks were built before city.js knew its buildings

  // ---------- instanced pools ----------
  const pools = new THREE.Group(); scene.add(pools);
  function pool(geo, material, cap, shadow) {
    const m = new THREE.InstancedMesh(geo, material, cap); m.count = 0; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = shadow;
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); geo.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
    for (const a of [m.instanceMatrix, m.instanceColor, geo.attributes.aI]) a.setUsage(THREE.DynamicDrawUsage);
    return m;
  }
  const near = Object.fromEntries(TYPES.map((t) => [t, protos[t].map((g, l) => { const m = pool(g, plants.material, CAP[l], l === 0 && !NO_SHADOW.has(t)); pools.add(m); return m; })]));
  const pictures = pool(new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), plants.impostor(protos), FAR_CAP, false); pools.add(pictures);

  const eye = new THREE.Vector3(1e9, 0, 0), look = new THREE.Vector3(), now = new THREE.Vector3(); let fov = 0;
  function write(m, A, k, x, y, z, w, h) {
    const n = m.count; if (n >= m.instanceMatrix.count) return; m.count = n + 1;
    const M = m.instanceMatrix.array, C = m.instanceColor.array, I = m.geometry.attributes.aI.array, j = n * 16, c = A[k + 3] * w, s = A[k + 4] * w;
    M[j] = c; M[j + 1] = 0; M[j + 2] = -s; M[j + 3] = 0; M[j + 4] = 0; M[j + 5] = A[k + 5] * h; M[j + 6] = M[j + 7] = 0; M[j + 8] = s; M[j + 9] = 0; M[j + 10] = c; M[j + 11] = 0; M[j + 12] = x; M[j + 13] = y; M[j + 14] = z; M[j + 15] = 1;
    C[n * 3] = A[k + 6]; C[n * 3 + 1] = A[k + 7]; C[n * 3 + 2] = A[k + 8]; I[n * 4] = A[k + 9]; I[n * 4 + 1] = A[k + 10]; I[n * 4 + 2] = A[k + 11]; I[n * 4 + 3] = A[k + 12];
  }
  const send = (m) => { if (!m.count) return; for (const a of [m.instanceMatrix, m.instanceColor, m.geometry.attributes.aI]) { a.clearUpdateRanges(); a.addUpdateRange(0, m.count * a.itemSize); a.needsUpdate = true; } };
  /** Refills all pools with what the camera can see. Positions are relative to the camera, so floats stay small. */
  function refill() {
    const cam = ctx.camera, base = [.55, .8, 1][ctx.quality.level], half = Math.atan(Math.tan((cam.fov * Math.PI) / 360) * Math.hypot(1, cam.aspect)) + .22, cone = Math.cos(Math.min(half, 3));
    eye.copy(cam.position); look.copy(now); fov = cam.fov; pools.position.copy(eye); pictures.count = 0;
    for (const t of TYPES) {
      const lods = near[t], R = REACH[t], q = NO_SHADOW.has(t) ? Math.max(.75, base) : base, tree = TREES.indexOf(t), r0 = (R[0] * q) ** 2, r1 = lods[1] ? (R[1] * q) ** 2 : r0, r2 = tree < 0 ? 0 : (R[2] * q) ** 2, max = Math.max(r1, r2);
      for (const m of lods) m.count = 0;
      for (const { o, items } of lists.values()) {
        const A = items[t]; if (!A) continue; const ox = o.x - eye.x, oy = o.y - eye.y, oz = o.z - eye.z;
        for (let k = 0; k < A.length; k += STRIDE) {
          const x = A[k] + ox, y = A[k + 1] + oy, z = A[k + 2] + oz, dd = x * x + z * z; if (dd > max) continue;
          if (dd > 2500 && x * look.x + z * look.z < cone * Math.sqrt(dd)) continue;       // the nearest stay for their shadows
          if (dd < r0) write(lods[0], A, k, x, y, z, 1, 1); else if (dd < r1) write(lods[1], A, k, x, y, z, 1, 1);
          else { const n = pictures.count; write(pictures, A, k, x, y, z, FRAME[t][0], FRAME[t][1]); if (pictures.count > n) pictures.geometry.attributes.aI.array[n * 4] = tree; }
        }
      }
      lods.forEach(send);
    }
    send(pictures); dirty = false;
  }

  // ---------- a few cars that move on the side roads ----------
  const movers = pool(protos.suv[0].clone(), plants.material, 22, false); movers.count = 22; scene.add(movers);
  const cars = Array.from({ length: 22 }, () => ({ road: null, x: 1e9, z: 1e9 })), M = new THREE.Matrix4(), dice = rng(99); cars.forEach((_, n) => movers.instanceColor.setXYZ(n, ...PAINTS[n % PAINTS.length]));
  /** Tronçon de rue où une voiture peut rouler : loin de la Corniche, au sec, hors des immeubles et des lieux. */
  const okAt = (r, k) => {
    const p = r.pts, w = r.oneway ? .45 : .5;
    for (const t of [0, .25, .5, .75]) { const a = k * 7, b = Math.min(k + 1, r.n - 1) * 7, S = clamp(lerp(lerp(p[a], p[b], t), lerp(p[a + 4], p[b + 4], t), w), 0, route.length), D = lerp(lerp(p[a + 1], p[b + 1], t), lerp(p[a + 5], p[b + 5], t), w);
      if (Math.abs(D) < route.edges(S, Z).wallOut + 5 || Math.abs(D) > HALF - 10 || map.shore(S, D) < 4 || clear.some((c) => Math.hypot(c.s - S, c.d - D) < c.r + 3)) return false;
      route.groundPos(S, D, 0, P); for (const e of [-2.4, 0, 2.4]) if (map.inBuilding(S, P.x + e, P.z) || map.inBuilding(S, P.x, P.z + e)) return false; }
    return true;
  };
  /** Morceaux de rue d'au moins 90 m d'un seul tenant : [rue, premier point, dernier point]. */
  const runs = []; for (const r of map.roads) { if (r.k.endsWith('_link')) continue; let from = -1; for (let k = 0; k < r.n; k++) { const ok = okAt(r, k); if (ok && from < 0) from = k; if (from >= 0 && (!ok || k === r.n - 1)) { const to = ok ? k : k - 1; if (r.pts[to * 7 + 6] - r.pts[from * 7 + 6] > 90) runs.push([r, from, to]); from = -1; } } }
  function drive(dt) {
    const s = ctx.player.s, A = movers.instanceMatrix.array; movers.position.copy(pools.position);
    cars.forEach((c, n) => {
      if (c.road) {                                                     // ralentit au bout de son morceau de rue, s'y gare, et repart ailleurs hors de vue
        const p = c.road.pts, left = p[c.to * 7 + 6] - 6 - c.at, away = Math.abs(p[c.k * 7] - s); let v = Math.min(c.v, Math.sqrt(Math.max(0, left) * 4));
        for (let q = 0; q < cars.length && v; q++) { const e = cars[q]; if (q === n || !e.road || (q > n && !e.still)) continue; const dx = e.x - c.x, dz = e.z - c.z; if (dx * dx + dz * dz < 81 && dx * c.fx + dz * c.fz > -1) v = 0; }
        c.still = v < .3; c.at += v * dt; while (c.k < c.to - 1 && p[(c.k + 1) * 7 + 6] < c.at) c.k++;
        if (away > 1100 || (c.still && away > 420)) c.road = null;
      }
      if (!c.road) {                                                    // a new one, never close to the player
        c.x = 1e9; M.makeScale(0, 0, 0).setPosition(0, -500, 0).toArray(A, n * 16); if (!runs.length) return;
        const run = runs[Math.floor(dice() * runs.length)], [r, from, to] = run, k = from + Math.floor(dice() * (to - from) * .6), q = r.pts[k * 7] - s;
        if (Math.abs(q) < 1000 && Math.abs(q) > 180 && !cars.some((e) => e.road && e.run === run)) Object.assign(c, { road: r, run, k, to, at: r.pts[k * 7 + 6], v: 8 + dice() * 6, still: false });
        if (!c.road) return; route.groundPos(clamp(lerp(r.pts[k * 7 + 0], r.pts[k * 7 + 4], .5), 0, route.length), lerp(r.pts[k * 7 + 1], r.pts[k * 7 + 5], .5), 0, P); if (cars.some((e) => e !== c && e.road && Math.hypot(e.x - P.x, e.z - P.z) < 16)) c.road = null;
        return;
      }
      const p = c.road.pts, a = c.k * 7, t = clamp((c.at - p[a + 6]) / (p[a + 13] - p[a + 6]), 0, 1), w = c.road.oneway ? .45 : .5, S = lerp(lerp(p[a], p[a + 7], t), lerp(p[a + 4], p[a + 11], t), w), D = lerp(lerp(p[a + 1], p[a + 8], t), lerp(p[a + 5], p[a + 12], t), w);
      route.groundPos(clamp(S, 0, route.length), D, 0, P); route.at(clamp(S, 0, route.length), F); const yaw = F.heading - Math.atan2(p[a + 8] - p[a + 1], p[a + 7] - p[a]);
      c.x = P.x; c.z = P.z; c.fx = Math.sin(yaw); c.fz = Math.cos(yaw);
      M.makeRotationY(yaw).setPosition(P.x - movers.position.x, map.groundY(clamp(S, 0, route.length), D) + .05 - movers.position.y, P.z - movers.position.z).toArray(A, n * 16);
    });
    movers.instanceMatrix.needsUpdate = true;
  }

  // ---------- boats ----------
  const boats = {}, fleet = [], hub = originOf(16); hub.y = 0; {
    const r = rng(55), add = (type, x, y, z, yaw, v) => fleet.push({ type, x: x - hub.x, y, z: z - hub.z, yaw, v, r: 90 + r() * 120, phase: r() * 500 }), W = {};
    const wet = (s, d, yaw, v, type, len) => { const f = route.at(s, {}), q = (k) => map.isSea(f.x + f.nx * d + Math.sin(yaw) * k, f.z + f.nz * d + Math.cos(yaw) * k); if ([-len, -len / 2, 0, len / 2, len].every(q)) add(type, f.x + f.nx * d, 0, f.z + f.nz * d, yaw, v); };
    // pirogues au large de la Corniche, plus nombreuses devant Soumbédioune et Ouakam
    for (let n = 0; n < 84; n++) { const near = n < 34 ? 1700 + r() * 1100 : n < 54 ? 8400 + r() * 800 : r() * route.length, d = -(70 + r() * r() * 900); wet(near, d, r() * 6.283, r() < .5 ? 0 : 1.5 + r() * 2, 'pecheurs', 20); }
    for (const t of ['pecheurs']) { const L = fleet, m = pool(protos[t][0], plants.material, Math.max(1, L.length), false); m.count = L.length; m.position.copy(hub); L.forEach((b, n) => { m.setColorAt(n, new THREE.Color(1, 1, 1)); m.geometry.attributes.aI.setXYZW(n, 0, .5, n % 12, 0); }); scene.add(m); boats[t] = { m, L }; }
  }
  const E = new THREE.Euler(0, 0, 0, 'YXZ');
  function sail(t, s) {
    for (const { m, L } of Object.values(boats)) { 
      L.forEach((b, n) => {                                             // cruising boats go to and fro on a slow ellipse-like path and turn at its ends
        const w = b.v / b.r, a = t * w + b.phase, u = b.v ? Math.sin(a) * Math.min(b.r, 60) : 0, back = b.v && Math.cos(a) < 0 ? Math.PI : 0, turn = b.v ? clamp(Math.abs(Math.cos(a)) * 5, 0, 1) : 1;
        E.set(Math.sin(t * .8 + b.phase) * .012, b.yaw + back + (1 - turn) * 1.57 * Math.sign(Math.sin(a) * Math.cos(a) || 1), Math.sin(t * .63 + b.phase * 2) * .025);
        M.makeRotationFromEuler(E).setPosition(b.x + Math.sin(b.yaw) * u, b.y + Math.sin(t * .9 + b.phase) * .06, b.z + Math.cos(b.yaw) * u).toArray(m.instanceMatrix.array, n * 16);
      });
      m.instanceMatrix.needsUpdate = true;
    }
  }

  // ---------- birds: milans noirs et goélands ----------
  const flocks = [0, 1, 2].map((n) => {
    const r = rng(200 + n), g = n ? protos.bird[0].clone() : protos.bird[0], m = pool(g, plants.material, 18, false); m.count = 18;
    for (let k = 0; k < 18; k++) { const row = Math.ceil(k / 2), sg = k & 1 ? 1 : -1; M.makeScale(1.5, 1.5, 1.5).setPosition(sg * row * 2.2 + r() * 1.5, r() * 2.5, -row * 2 + r() * 2); m.setMatrixAt(k, M); m.setColorAt(k, new THREE.Color(1, 1, 1).multiplyScalar(n ? .3 : 1)); g.attributes.aI.setXYZW(k, r(), 0, 0, 0); }
    scene.add(m); return { m, s: -1e9, n };
  });
  function fly(t, s, dir) {
    for (const f of flocks) {
      if (Math.abs(f.s - s) > 1300) f.s = s + dir * (350 + f.n * 260);
      const a = t * .11 + f.n * 2.1, R = 90 + f.n * 40; route.groundPos(clamp(f.s, 0, route.length), (f.n - 1) * 90, 34 + f.n * 13 + Math.sin(t * .3 + f.n) * 5, f.m.position); f.m.position.x += Math.cos(a) * R; f.m.position.z += Math.sin(a) * R; f.m.rotation.y = -a; f.m.visible = ctx.env.night < .5;
    }
  }

  const reach = () => { surfaces.ahead = [1100, 1400, 1700][ctx.quality.level]; things.ahead = surfaces.ahead - 90; dirty = true; };
  bus.on('quality', reach); reach();

  return {
    map, lists,
    update(dt) {
      const { s, dir } = ctx.player, flush = ctx.flushing() || rebuild, still = ['pause', 'photo'].includes(ctx.game?.state);
      if (rebuild) { things.reset(); rebuild = false; }
      if (!surfaces.update(s, dir, flush)) things.update(s, dir, flush);      // un seul des deux par image
      let a = Infinity, b = -Infinity; for (const i of surfaces.live.keys()) { a = Math.min(a, i); b = Math.max(b, i); }
      ground.update(a * CHUNK, (b + 1) * CHUNK); plants.uLamps.value = ctx.env.lamps;
      ctx.camera.getWorldDirection(now); now.y = 0; now.normalize();
      if (dirty || flush || eye.distanceToSquared(ctx.camera.position) > 100 || look.dot(now) < .985 || Math.abs(fov - ctx.camera.fov) > 6) refill();
      drive(still ? 0 : dt); sail(ctx.time, s); if (!still) fly(ctx.time, s, dir);
    },
  };
}
