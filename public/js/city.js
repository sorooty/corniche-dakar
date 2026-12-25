// All generic buildings. Three layers share one material:
//   tall  : every building over 40 m of the whole route, built once, always there over 10 km (so the skyline never pops or swaps)
//   low   : the rest, streamed in 200 m chunks; it sinks into the ground at the far edge instead of popping
//   near  : balconies, awnings, water tanks, laundry, bare rebars, garden walls, streamed close to the car
import * as THREE from 'three';
import { createStreamer } from './core.js';
import { prepare, occupancy } from './city-plots.js';
import { cityMaterial, signAtlas } from './city-material.js';
import { building, details, finish, indexCount } from './city-build.js';

const CHUNK = 200, BLOCK = 600, TALL = 40, SKYLINE = 9000;
const FAR = [1300, 2100, 2700];           // how far low buildings reach, per quality level

export async function create(ctx) {
  const { route, data, scene, uniforms, bus } = ctx;
  const clear = (await Promise.all(['./landmarks-dakar.js'].map((f) => import(f).then((m) => m.CLEAR ?? [], () => [])))).flat();
  const plots = prepare(route, data.city, clear, ctx.nature?.map?.groundY);
  await new Promise((r) => setTimeout(r));
  const grid = occupancy(route, data, plots, clear, ctx.signs?.layout ?? { flyovers: [], foot: [], boards: [] });
  await new Promise((r) => setTimeout(r));
  const list = plots.filter((b) => !b.gone);

  // ---------- bucket ----------
  const low = [], tall = [];
  for (const b of list) { const t = b.h > TALL ? tall : low, i = Math.floor(b.s / (b.h > TALL ? BLOCK : CHUNK)); (t[i] ??= []).push(b); }
  const byRoad = (a, b) => a.edge - b.edge;    // first row first: only that part of a mesh casts shadows
  low.forEach((l) => l.sort(byRoad)); tall.forEach((l) => l.sort(byRoad));

  const uLamps = { value: 0 }, uSigns = { value: signAtlas() }, uFar = { value: FAR[ctx.quality.level] };
  const matLow = cityMaterial(ctx, uLamps, uSigns, uFar), matTall = cityMaterial(ctx, uLamps, uSigns, { value: SKYLINE });

  // Rien de la ville à moins de 1,5 m de la barrière : balcons, auvents et clôtures demandent la permission.
  const E = {}, H = { s: 0, x: 0, z: 0 };
  const safe = (x, z) => { const q = route.project(x + H.x, z + H.z, H.s); return Math.abs(q.d) > route.edges(q.s, E).wallOut + 1.8; };
  /** One mesh from a list of buildings around road point s. */
  function mesh(items, s, material, make) {
    const o = route.at(s), ox = o.x, oz = o.z, oy = o.g; let row = 0;
    for (const b of items) { H.s = b.s; H.x = ox; H.z = oz; make(b, b.x - ox, b.z - oz, b.g - oy, b.gap < 12 ? safe : null); if (b.edge < 120) row = indexCount(); }
    const geo = finish(); if (!geo) return null;
    const m = new THREE.Mesh(geo, material); m.position.set(ox, oy, oz); m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix();
    if (row) { m.castShadow = true; m.onBeforeShadow = () => geo.setDrawRange(0, row); m.onAfterShadow = () => geo.setDrawRange(0, Infinity); }
    return m;
  }

  // ---------- skyline ----------
  const blocks = [];
  for (let i = 0; i < tall.length; i++) {
    if (!tall[i]) continue;
    const s = (i + 0.5) * BLOCK, m = mesh(tall[i], s, matTall, building);
    m.userData.s = s; scene.add(m); blocks.push(m);
    if (i % 12 === 11) await new Promise((r) => setTimeout(r));
  }

  // ---------- streamed layers ----------
  const lowStream = createStreamer({ scene, route, size: CHUNK, ahead: 0, behind: 800, build: (i) => low[i] && mesh(low[i], (i + 0.5) * CHUNK, matLow, building) });
  const nearStream = createStreamer({ scene, route, size: CHUNK, ahead: 900, behind: 200, build: (i) => {
    const s = (i + 0.5) * CHUNK, items = [...(low[i] ?? []), ...(tall[Math.floor(s / BLOCK)] ?? []).filter((b) => Math.floor(b.s / CHUNK) === i)].filter((b) => Math.abs(b.d) < 330);
    return items.length ? mesh(items, s, matLow, details) : null;
  } });
  const range = () => { uFar.value = FAR[ctx.quality.level]; lowStream.ahead = uFar.value * 1.1; nearStream.ahead = [500, 700, 900][ctx.quality.level]; };
  range(); bus.on('quality', range);
  bus.on('quality', () => { matLow.needsUpdate = matTall.needsUpdate = true; });      // ombres reçues ou non, voir cityMaterial

  return {
    /** True when a building stands on this world point (10 m cells), for example to keep trees out of walls. */
    blocked: (x, z) => (grid.at(x, z) & 2) > 0,
    update() {
      const { s, dir } = ctx.player, flush = ctx.flushing();
      uLamps.value = ctx.env.lamps ?? uniforms.uNight.value;
      if (!lowStream.update(s, dir, flush)) nearStream.update(s, dir, flush);
      for (const m of blocks) m.visible = Math.abs(m.userData.s - s) < SKYLINE + BLOCK;
    },
  };
}

