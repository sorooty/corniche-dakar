// Where things are: side roads, water, buildings and free space beside the Corniche, in road coordinates. Pure logic without three.js objects.
import { clamp, lerp, smooth, rng } from './core.js';

export const CHUNK = 200, HALF = 300;              // the detailed ground is a strip of |d| < HALF
export const MARGIN = 20, GW = CHUNK + 2 * MARGIN, GH = 2 * HALF;
export const WS = 4, WW = CHUNK / WS + 1, WH = (2 * HALF) / WS + 1;   // water distance field: 4 m nodes
export const CELL = { FREE: 0, CORNICHE: 1, ROAD: 2, BUILDING: 3, WATER: 5, CROSSING: 6, LANDMARK: 7, USED: 8 };
// s, green (arbres, haies), paved (dallages, trottoirs), sandy (terre nue, latérite, sable)
const ZONES = [[0, .42, .65, .2], [1100, .3, .6, .35], [2000, .24, .55, .5], [2700, .3, .5, .4], [3700, .46, .55, .3], [5000, .44, .62, .3], [6700, .34, .5, .4], [8300, .28, .4, .55], [9600, .24, .35, .6], [11690, .34, .45, .45]];
/** Plages ; ailleurs, côté océan, falaise et rochers de basalte. */
const PLAGES = [[1880, 2430], [4480, 4680], [7250, 7560], [8460, 9020], [10250, 11300]];
export const beach = (s) => { let m = 0; for (const [a, b] of PLAGES) m = Math.max(m, smooth(a - 40, a + 30, s) * (1 - smooth(b - 30, b + 40, s))); return m; };
export function zone(s, o) {
  let i = 0; while (i < ZONES.length - 2 && ZONES[i + 1][0] < s) i++;
  const a = ZONES[i], b = ZONES[i + 1], t = clamp((s - a[0]) / (b[0] - a[0]), 0, 1);
  o.green = lerp(a[1], b[1], t); o.paved = lerp(a[2], b[2], t); o.sandy = lerp(a[3], b[3], t); return o;
}

/** Even-odd scanline fill of a flat polygon [s,d,…] into a chunk grid. Free cells only, unless force. */
function fill(grid, s0, p, code, force) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 1; i < p.length; i += 2) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); }
  const y0 = Math.max(0, Math.ceil(lo + HALF - .5)), y1 = Math.min(GH - 1, Math.floor(hi + HALF - .5)), xs = [];
  for (let y = y0; y <= y1; y++) {
    const d = y - HALF + .5; xs.length = 0;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const a = p[i + 1], b = p[j + 1];
      if (a > d !== b > d) xs.push(p[i] + ((d - a) / (b - a)) * (p[j] - p[i]) - s0 + MARGIN);
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.ceil(xs[k] - .5)), e = Math.min(GW - 1, xs[k + 1] - .5); x <= e; x++) if (force || !grid[y * GW + x]) grid[y * GW + x] = code;
  }
}

const inPoly = (E, x, z) => { let c = false; for (let i = 0; i < E.length; i += 4) if (E[i + 1] > z !== E[i + 3] > z && x < E[i] + ((z - E[i + 1]) / (E[i + 3] - E[i + 1])) * (E[i + 2] - E[i])) c = !c; return c; };
const edgesOf = (p) => { const E = new Float64Array(p.length * 2); for (let i = 0, j = p.length - 2, k = 0; i < p.length; j = i, i += 2, k += 4) { E[k] = p[j]; E[k + 1] = p[j + 1]; E[k + 2] = p[i]; E[k + 3] = p[i + 1]; } return E; };

/** paved(s, side): |d| of the outer end of what road.js paves. clear: [{s,d,r}] circles kept free for landmarks. signs: the layout of signs.js. */
export function createMap({ route, data, clear = [], paved, signs }) {
  const N = Math.ceil(route.length / CHUNK), F = {}, tmp = {};
  const G = {}, wo = (s) => { route.edges(s, G); return Math.max(G.paved ?? 0, G.wallOut + 1.6); };       // bord extérieur du trottoir
  const edge = (s, side) => Math.max(wo(s) + .4, paved?.(s, side) ?? 0);
  /** Exact inverse of route.groundPos: route.project alone jumps by metres far from the road in bends. */
  const project = (x, z, hint) => {
    const p = route.project(x, z, hint);
    for (let k = 0; k < 3; k++) { route.at(p.s, F); const dx = x - F.x, dz = z - F.z; p.d = dx * F.nx + dz * F.nz; p.s += clamp((dx * F.tx + dz * F.tz) / Math.max(.35, 1 - p.d * F.curv), -30, 30); }
    return p;
  };
  const toSD = (p, hint) => { const o = new Float32Array(p.length); for (let i = 0; i < p.length; i += 2) { const q = project(p[i], p[i + 1], hint); o[i] = q.s; o[i + 1] = q.d; } return o; };
  const range = (p, k = 0) => { let a = Infinity, b = -Infinity; for (let i = k; i < p.length; i += 2) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); } return [a, b]; };
  const buckets = () => Array.from({ length: N }, () => []);
  const each = (a, b, fn) => { for (let i = Math.max(0, Math.floor(a / CHUNK)); i <= Math.min(N - 1, Math.floor(b / CHUNK)); i++) fn(i); };

  // ---------- buildings ----------
  const buildings = buckets();
  for (const b of data.city.b) {
    const o = data.city.origins[b[0]], q = b[6], p = new Float32Array(q.length), w = new Float64Array(q.length); let r = 0;
    for (let i = 0; i < q.length; i += 2) { const c = project(w[i] = o[0] + q[i] / 10, w[i + 1] = o[1] + q[i + 1] / 10, b[0] * CHUNK + 100); p[i] = c.s; p[i + 1] = c.d; r = Math.max(r, Math.abs(w[i] - w[0]) + Math.abs(w[i + 1] - w[1])); }
    const [da, db] = range(p, 1); if (da > HALF || db < -HALF) continue;
    const [sa, sb] = range(p), rec = { p, tall: b[2], w, r };
    each(sa - MARGIN, sb + MARGIN, (i) => buildings[i].push(rec));
  }

  // ---------- side roads ----------
  const roads = [];
  const addRoad = (k, lanes, oneway, world, sd) => {                 // pts: centre s,d, left s,d, right s,d, arc length
    const half = Math.max(lanes, oneway ? 1 : 2) * 1.75 + .5, n = world.length / 2, pts = new Float32Array(n * 7);
    let arc = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); let tx = world[b * 2] - world[a * 2], tz = world[b * 2 + 1] - world[a * 2 + 1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      const x = world[i * 2], z = world[i * 2 + 1], h = sd ? sd[i * 2] : undefined, c = project(x, z, h), L = project(x + tz * half, z - tx * half, c.s), R = project(x - tz * half, z + tx * half, c.s);
      if (i) arc += Math.hypot(x - world[i * 2 - 2], z - world[i * 2 - 1]);
      pts.set([c.s, c.d, L.s, L.d, R.s, R.d, arc], i * 7);
    }
    roads.push({ k, half, oneway, pts, n });
  };
  for (const q of data.env.roads) {
    if (q.b < 0) continue;
    const w = [q.p[0], q.p[1]];
    for (let i = 2; i < q.p.length; i += 2) {
      const ax = q.p[i - 2], az = q.p[i - 1], dx = q.p[i] - ax, dz = q.p[i + 1] - az, n = Math.ceil(Math.hypot(dx, dz) / 10);
      for (let j = 1; j <= n; j++) w.push(ax + (dx * j) / n, az + (dz * j) / n);
    }
    if (w.length < 4) continue;
    if (q.b > 0) { let near = false; for (let i = 0; i < w.length && !near; i += 2) near = Math.abs(route.project(w[i], w[i + 1]).d) < 170; if (near) continue; }   // signs.js builds the bridges over the Corniche
    addRoad(q.k, q.l || 1, q.o, w);
  }
  const rank = (k) => (k.endsWith('_link') ? 0 : k === 'secondary' ? 2 : 3);
  roads.sort((a, b) => rank(a.k) - rank(b.k));                    // main roads are painted last, on top
  const segs = buckets(), nearSegs = buckets();                    // segs: owned by the chunk; nearSegs: touching its grid
  roads.forEach((r) => { for (let i = 0; i + 1 < r.n; i++) {
    const a = r.pts[i * 7], b = r.pts[i * 7 + 7]; if (Math.min(Math.abs(r.pts[i * 7 + 1]), Math.abs(r.pts[i * 7 + 8])) > HALF - 8 || Math.abs(a - b) > 60) continue;
    segs[clamp(Math.floor((a + b) / 2 / CHUNK), 0, N - 1)].push([r, i]);
    each(Math.min(a, b) - MARGIN - 8, Math.max(a, b) + MARGIN + 8, (c) => nearSegs[c].push([r, i]));
  } });

  // ---------- water ----------
  const coast = data.map.coast[0], polys = [coast, ...data.map.islands], land = polys.map(edgesOf);   // the open mainland chain closes in the south-east
  const isSea = (x, z) => { let c = false; for (const E of land) if (inPoly(E, x, z)) { c = true; break; } return !c; };
  const pools = data.env.waters.filter((w) => w.p.length >= 6).map((w) => { let y = 0; for (let k = 0; k < w.p.length; k += 2) { const c = project(w.p[k], w.p[k + 1]); y = Math.max(y, route.groundAt(clamp(c.s, 0, route.length), c.d)); } return { p: w.p, s: project(w.p[0], w.p[1]).s, level: y + .12 }; });      // piscines : posées à fleur du sol
  const wet = new Array(N).fill(null);
  for (let i = 0; i < N; i++) {
    route.at(i * CHUNK + 100, F); const cx = F.x, cz = F.z, R = HALF + 130;
    const near = (E) => { const o = []; for (let k = 0; k < E.length; k += 4) if (Math.min(E[k], E[k + 2]) < cx + R && Math.max(E[k], E[k + 2]) > cx - R && Math.min(E[k + 1], E[k + 3]) < cz + R && Math.max(E[k + 1], E[k + 3]) > cz - R) o.push(E[k], E[k + 1], E[k + 2], E[k + 3]); return o; };
    const sea = land.flatMap(near); if (!isSea(cx, cz) && !sea.length) continue;
    // Only edges that cross the z range of the chunk matter for the inside test.
    const band = (E) => { const o = []; for (let k = 0; k < E.length; k += 4) if (Math.min(E[k + 1], E[k + 3]) < cz + R && Math.max(E[k + 1], E[k + 3]) > cz - R) o.push(E[k], E[k + 1], E[k + 2], E[k + 3]); return o; };
    const landB = land.map(band).filter((E) => E.length);
    const sd = new Float32Array(WW * WH); let any = false;
    const dist = (E, x, z) => { let m = 1e9; for (let k = 0; k < E.length; k += 4) { const dx = E[k + 2] - E[k], dz = E[k + 3] - E[k + 1], t = clamp(((x - E[k]) * dx + (z - E[k + 1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); m = Math.min(m, (E[k] + dx * t - x) ** 2 + (E[k + 1] + dz * t - z) ** 2); } return Math.sqrt(m); };
    for (let a = 0; a < WW; a++) {
      route.at(i * CHUNK + a * WS, F); const { x, z, nx, nz } = F;
      for (let b = 0; b < WH; b++) {
        const d = b * WS - HALF, px = x + nx * d, pz = z + nz * d;
        const m = sea.length ? Math.min(60, dist(sea, px, pz)) : 60; let on = false; for (const E of landB) if (inPoly(E, px, pz)) { on = true; break; }
        const v = on ? m : -m;
        sd[a * WH + b] = v; if (v < 2) any = true;
      }
    }
    if (any) wet[i] = { sd };
  }
  /** Distance to the nearest shore in metres, negative in water. */
  const shore = (s, d) => {
    const i = clamp(Math.floor(s / CHUNK), 0, N - 1), w = wet[i]; if (!w) return 60;
    const a = clamp((s - i * CHUNK) / WS, 0, WW - 1.001), b = clamp((d + HALF) / WS, 0, WH - 1.001), ai = a | 0, bi = b | 0, k = ai * WH + bi;
    return lerp(lerp(w.sd[k], w.sd[k + 1], b - bi), lerp(w.sd[k + WH], w.sd[k + WH + 1], b - bi), a - ai);
  };
  /** Hauteur du sol : celle de la route, puis le relief, qui descend en plage douce ou en falaise rocheuse jusqu'à l'eau. */
  const groundY = (s, d) => {
    const g = route.groundAt(s, d, route.at(s, F)); if (!wet[clamp(Math.floor(s / CHUNK), 0, N - 1)]) return g;
    const v = shore(s, d); if (v > 40) return g;
    const b = beach(s), near = smooth(2, 14, Math.abs(d) - wo(s)), rough = b < 1 ? (Math.sin(s * .37 + d * .11) * Math.sin(d * .43 - s * .13) + .5 * Math.sin(s * .91 + d * .7)) * 1.1 * smooth(16, 5, v) * smooth(-9, -2, v) : 0;
    const cliff = v < 0 ? lerp(.5, -3, smooth(0, -7, v)) : lerp(.5, g, smooth(0, 11, v)) , sand = v < 0 ? Math.max(-3, v * .13) : lerp(Math.min(g, v * .1), g, smooth(6, 38, v));
    return lerp(g, lerp(cliff + rough, sand, b), near);
  };
  /** Le rivage face à la route : |d| du premier point d'eau côté océan, ou Infinity. */
  const coast_ = new Map(), coastD = (s) => { const k = Math.round(s / 4); let v = coast_.get(k); if (v === undefined) { v = Infinity; for (let d = 18; d < HALF - 2; d += 2) if (shore(k * 4, -d) < 0) { v = d; break; } coast_.set(k, v); } return v; };

  // ---------- crossings, landmarks ----------
  const band = (a, b, c, d, w) => { const dx = c - a, dz = d - b, l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * w, nz = (dx / l) * w; return [a + nx, b + nz, c + nx, d + nz, c - nx, d - nz, a - nx, b - nz]; };
  const decks = buckets();                                       // flyovers and footbridges as pieces in road coordinates
  for (const o of [...(signs?.flyovers ?? []), ...(signs?.foot ?? [])]) for (let k = 1, prev = project(o.pts[0].x, o.pts[0].z); k < o.pts.length; k++) {
    const q = project(o.pts[k].x, o.pts[k].z, prev.s), len = Math.hypot(q.s - prev.s, q.d - prev.d) || 1, a = o.hw && k === 1 ? 16 / len : 0, b = o.hw && k === o.pts.length - 1 ? 16 / len : 0, ds = q.s - prev.s, dd = q.d - prev.d;   // 16 m stay open where a flyover comes down
    const l = band(prev.s - ds * a, prev.d - dd * a, q.s + ds * b, q.d + dd * b, (o.hw ?? 2) + 2); each(Math.min(prev.s, q.s) - 40, Math.max(prev.s, q.s) + 40, (c) => decks[c].push(l)); prev = q;
  }
  // 65 m before a sign or billboard the driver must see it: no trees there.
  const views = buckets(); for (const b of [...(signs?.signs ?? []), ...(signs?.boards ?? [])]) { const v = [Math.min(b.s - b.dir * 65, b.s + b.dir * 6), Math.max(b.s - b.dir * 65, b.s + b.dir * 6), b.dir, Math.abs(b.d ?? 0) + (b.wide ?? 0) / 2 + 2]; each(v[0], v[1], (i) => views[i].push(v)); }
  /** True where a tree would hide a sign from the driver. */
  const hides = (s, d) => views[clamp(Math.floor(s / CHUNK), 0, N - 1)].some((v) => s > v[0] && s < v[1] && d * v[2] > 0 && Math.abs(d) < Math.max(v[3], edge(s, v[2]) + 12));

  /** Début (|d|) de la promenade dallée côté océan, 0 s'il n'y a pas la place. front : |d| du premier obstacle. */
  const promenade = (s, front) => { const a = edge(clamp(s, 0, route.length), -1) + 3.4; return Math.min(front, coastD(s) - 9) > a + 6.5 && coastD(s) < 250 ? a : 0; };

  /** Point du monde dans l'emprise d'un immeuble ? s : repère proche. */
  const inBuilding = (s, x, z) => buildings[clamp(Math.floor(s / CHUNK), 0, N - 1)].some(({ w, r }) => Math.abs(w[0] - x) + Math.abs(w[1] - z) < r && inPoly(w.E ??= edgesOf(w), x, z));
  const cache = new Map();
  /** Occupancy grid of a chunk: 1 m cells, MARGIN metres of overlap on both ends. */
  function grid(i) {
    let g = cache.get(i); if (g) return g;
    const s0 = i * CHUNK; g = new Uint8Array(GW * GH);
    for (let x = 0; x < GW; x++) {
      const s = clamp(s0 + x - MARGIN, 0, route.length), more = route.at(s, F).kind === 1 ? 6 : F.kind === 2 ? 2 : .4;
      const L = Math.ceil(edge(s, -1) + more), R = Math.ceil(edge(s, 1) + more);
      for (let y = HALF - L; y < HALF + R; y++) g[y * GW + x] = CELL.CORNICHE;
    }
    const w = wet[i];
    if (w) for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (!g[y * GW + x] && shore(clamp(s0 + x - MARGIN, s0, s0 + CHUNK - .01), y - HALF + .5) < 1.6) g[y * GW + x] = CELL.WATER;
    for (const [r, k] of nearSegs[i]) { const p = r.pts, a = k * 7, b = a + 7; fill(g, s0, [p[a + 2], p[a + 3], p[b + 2], p[b + 3], p[b + 4], p[b + 5], p[a + 4], p[a + 5]], CELL.ROAD); }
    for (const b of buildings[i]) fill(g, s0, b.p, CELL.BUILDING, true);
    for (const q of decks[i]) fill(g, s0, q, CELL.CROSSING, true);
    for (const c of route.crossings) if (!(c.over && signs) && Math.abs(c.s - s0 - 100) < 330) { const a = (c.ang * Math.PI) / 180, k = -Math.cos(a) / Math.max(.3, Math.abs(Math.sin(a))), h = (c.lanes * 3.65) / 2 + 3; fill(g, s0, band(c.s - k * 180, -180, c.s + k * 180, 180, h), CELL.CROSSING, true); }
    for (const c of clear) if (Math.abs(c.s - s0 - 100) < 120 + c.r) { const p = []; for (let k = 0; k < 20; k++) p.push(c.s + Math.cos(k * .314159) * c.r, c.d + Math.sin(k * .314159) * c.r); fill(g, s0, p, CELL.LANDMARK, true); }
    cache.set(i, g); if (cache.size > 24) cache.delete(cache.keys().next().value);
    return g;
  }
  const cellAt = (g, s0, s, d) => { const x = Math.floor(s - s0 + MARGIN), y = Math.floor(d + HALF); return x < 0 || x >= GW || y < 0 || y >= GH ? CELL.CORNICHE : g[y * GW + x]; };
  /** True when a square of half size r around (s,d) is free. */
  const free = (g, s0, s, d, r) => {
    const x0 = Math.floor(s - r - s0 + MARGIN), x1 = Math.floor(s + r - s0 + MARGIN), y0 = Math.floor(d - r + HALF), y1 = Math.floor(d + r + HALF);
    if (x0 < 0 || x1 >= GW || y0 < 0 || y1 >= GH) return false;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (g[y * GW + x]) return false;
    return true;
  };
  /** True when a crown of radius r would reach into a bridge, a landmark or (by more than a third) a building. */
  const crowds = (g, s0, s, d, r) => { for (let k = 0; k < 16; k++) { const q = k < 8 ? r : r * .6, a = k * .7854, c = cellAt(g, s0, s + Math.cos(a) * q, d + Math.sin(a) * q); if (c === CELL.LANDMARK || c === CELL.CROSSING || (k > 7 && c === CELL.BUILDING)) return true; } return false; };
  const use = (g, s0, s, d, r) => { for (let y = Math.max(0, Math.floor(d - r + HALF)); y <= Math.min(GH - 1, Math.floor(d + r + HALF)); y++) for (let x = Math.max(0, Math.floor(s - r - s0 + MARGIN)); x <= Math.min(GW - 1, Math.floor(s + r - s0 + MARGIN)); x++) if (!g[y * GW + x]) g[y * GW + x] = CELL.USED; };

  /** Watered verge or not, in 120 m sections per side. */
  const lush = (s, sg) => rng(Math.floor(s / 120) * 2 + (sg > 0 ? 900 : 901))() < zone(s, tmp).green;

  const greens = buckets(), greenList = data.env.greens.map((q) => ({ k: q.k, p: toSD(q.p), q }));
  for (const q of greenList) { const [a, b] = range(q.p), [c, e] = range(q.p, 1); if (c > HALF || e < -HALF || b - a > 4000) continue; q.box = [a, b, c, e]; each(a - 5, b + 5, (i) => greens[i].push(q)); }
  const trees = buckets(); for (const [s, d] of data.env.trees) if (Math.abs(d) < HALF) trees[clamp(Math.floor(s / CHUNK), 0, N - 1)].push([s, d]);

  return { N, wo, edge, project, zone, buildings, roads, segs, nearSegs, pools, wet, shore, beach, coastD, promenade, groundY, grid, cellAt, free, crowds, use, inBuilding, greens, trees, isSea, land: polys, lush, hides };
}
