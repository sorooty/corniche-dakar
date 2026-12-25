// What stands where: reads the footprints and marks taken ground.

const CHUNK = 200, CELL = 10;             // data chunk length along the road, grid cell (m)
const ROAD_W = { motorway: 16, trunk: 16, primary: 13, secondary: 11, tertiary: 9 };   // half width kept free

/**
 * Footprints from the data → building objects with points relative to their centre, clockwise from above.
 * Buildings that a landmark model replaces stay in the list with gone = true: their ground is still taken.
 */
export function prepare(route, city, clear, groundY = route.groundAt) {
  const out = [], f = {}, e = {}, byChunk = [];
  for (const [ci, type, h, , name, id, raw] of city.b) {
    const [X, Z] = city.origins[ci], n = raw.length / 2; let A = 0, cx = 0, cz = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, c = raw[i * 2] * raw[j * 2 + 1] - raw[j * 2] * raw[i * 2 + 1]; A += c; cx += (raw[i * 2] + raw[j * 2]) * c; cz += (raw[i * 2 + 1] + raw[j * 2 + 1]) * c; }
    const area = Math.abs(A) / 200; if (area < 12) continue;
    cx /= 3 * A; cz /= 3 * A;
    const pts = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const k = A > 0 ? i : n - 1 - i; pts[i * 2] = (raw[k * 2] - cx) / 10; pts[i * 2 + 1] = (raw[k * 2 + 1] - cz) / 10; }
    const b = shape({ x: X + cx / 10, z: Z + cz / 10, pts, h, type, area, seed: id % 1e6, name });
    Object.assign(b, route.project(b.x, b.z, ci * CHUNK + CHUNK / 2));
    // CLEAR circles may be centred on the area centroid or on the mean of the corners; big ragged plots differ by 80 m.
    let mx = 0, mz = 0; for (let i = 0; i < n; i++) { mx += pts[i * 2] / n; mz += pts[i * 2 + 1] / n; }
    const mean = route.project(b.x + mx, b.z + mz, b.s);
    b.gone = clear.some((c) => Math.hypot(b.s - c.s, b.d - c.d) < c.r || Math.hypot(mean.s - c.s, mean.d - c.d) < c.r);
    route.at(b.s, f); { let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) { const q = route.project(b.x + pts[i * 2], b.z + pts[i * 2 + 1], b.s), y = Math.abs(q.d) < 300 ? groundY(q.s, q.d) : Math.max(1.2, route.relief(b.x + pts[i * 2], b.z + pts[i * 2 + 1])); lo = Math.min(lo, y); hi = Math.max(hi, y); } b.g = lo - .3; b.h += Math.min(9, hi - lo); route.at(b.s, f); }
    let edge = 1e9, gap = 1e9;                             // gap : du mur du bâtiment à la barrière de la route, le long de chaque façade
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, dx = pts[j * 2] - pts[i * 2], dz = pts[j * 2 + 1] - pts[i * 2 + 1], m = Math.abs(b.d) - b.r < 60 ? Math.ceil(Math.hypot(dx, dz) / 6) || 1 : 1;
      for (let k = 0; k < m; k++) {
        const q = route.project(b.x + pts[i * 2] + (dx * k) / m, b.z + pts[i * 2 + 1] + (dz * k) / m, b.s), d = q.d * b.d < 0 ? 0 : Math.abs(q.d);
        edge = Math.min(edge, d); if (d < 60) { const R = route.at(q.s, f); gap = Math.min(gap, d - route.edges(q.s, e).wallOut - (R.kind || Math.abs(R.y - R.g) > .5 ? 5 : 0)); }
      }
    }
    route.at(b.s, f); if (gap < 2) continue;
    b.gap = gap;
    b.edge = edge; b.rx = -Math.sign(b.d) * f.nx; b.rz = -Math.sign(b.d) * f.nz;
    out.push(b); (byChunk[ci] ??= []).push(b);
  }
  // Some plots carry the height of the towers that stand on them: turn those into the podium.
  for (const l of byChunk) for (const b of l ?? []) {
    if (b.h <= 60 || b.area <= 2500) continue;
    const on = l.filter((o) => o !== b && o.h > 60 && o.area < b.area * 0.7 && inside(b.pts, o.x - b.x, o.z - b.z)); if (!on.length) continue;
    b.h = 20; for (const o of on) if (o.star) for (let i = 0; i < o.pts.length; i++) o.pts[i] *= 0.985;      // a little back, so shared walls do not flicker
  }
  return out;
}
/** Adds radius, main direction, and whether the ring is convex or at least star-shaped (then it can shrink towards its centre). */
function shape(b) {
  const p = b.pts, n = p.length / 2; let best = 0; b.r = 0; b.star = b.convex = true;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, k = (i + 2) % n, dx = p[j * 2] - p[i * 2], dz = p[j * 2 + 1] - p[i * 2 + 1], l = Math.hypot(dx, dz);
    if (l > best) { best = l; b.ux = dx / l; b.uz = dz / l; }
    b.r = Math.max(b.r, Math.hypot(p[i * 2], p[i * 2 + 1]));
    if (p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1] <= 0) b.star = false;
    if (dx * (p[k * 2 + 1] - p[j * 2 + 1]) - dz * (p[k * 2] - p[j * 2]) < -0.05) b.convex = false;
  }
  return b;
}
function inside(p, x, z) {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c;
  return c;
}

/** World grid of what is taken: 1 = green, water, road, track, bridge, billboard or landmark, 2 = building. bridges = the layout of signs.js. */
export function occupancy(route, data, list, clear, bridges) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < route.N; i++) { x0 = Math.min(x0, route.x[i]); x1 = Math.max(x1, route.x[i]); z0 = Math.min(z0, route.z[i]); z1 = Math.max(z1, route.z[i]); }
  x0 -= 1200; z0 -= 1200; const W = Math.ceil((x1 + 1200 - x0) / CELL), H = Math.ceil((z1 + 1200 - z0) / CELL), G = new Uint8Array(W * H);
  const disc = (x, z, r, v) => {
    const a = Math.max(0, Math.floor((x - r - x0) / CELL)), b = Math.min(W - 1, Math.floor((x + r - x0) / CELL)), c = Math.max(0, Math.floor((z - r - z0) / CELL)), d = Math.min(H - 1, Math.floor((z + r - z0) / CELL));
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) G[j * W + i] |= v;
  };
  const line = (p, r, v, ox = 0, oz = 0, closed = false) => {
    for (let i = 0; i < p.length - (closed ? 0 : 2); i += 2) {
      const j = (i + 2) % p.length, dx = p[j] - p[i], dz = p[j + 1] - p[i + 1], n = Math.ceil(Math.hypot(dx, dz) / 8) || 1;
      for (let k = 0; k <= n; k++) disc(ox + p[i] + (dx * k) / n, oz + p[i + 1] + (dz * k) / n, r, v);
    }
  };
  const xs = [];
  const area = (p, v, ox = 0, oz = 0) => {
    let a = 1e9, b = -1e9; for (let i = 1; i < p.length; i += 2) { a = Math.min(a, p[i] + oz); b = Math.max(b, p[i] + oz); }
    for (let j = Math.max(0, Math.floor((a - z0) / CELL)); j <= Math.min(H - 1, Math.floor((b - z0) / CELL)); j++) {
      const z = z0 + (j + 0.5) * CELL - oz; xs.length = 0;
      for (let i = 0, k = p.length - 2; i < p.length; k = i, i += 2) if (p[i + 1] > z !== p[k + 1] > z) xs.push(((p[k] - p[i]) * (z - p[i + 1])) / (p[k + 1] - p[i + 1]) + p[i] + ox);
      xs.sort((q, w) => q - w);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.round((xs[k] - x0) / CELL)); i < Math.min(W, Math.round((xs[k + 1] - x0) / CELL)); i++) G[j * W + i] |= v;
    }
  };
  const { env, map } = data, p = {};
  // Sea, Marina and creek: every cell outside the land polygons. The mainland chain is open and closes far in the south-east.
  const coast = map.coast[0];
  for (const land of [coast, ...map.islands]) area(land, 4);
  for (let i = 0; i < G.length; i++) G[i] = G[i] & 4 ? 0 : 1;
  for (const land of [map.coast[0], ...map.islands]) line(land, 5, 1);
  for (const o of [...env.waters, ...env.greens]) { area(o.p, 1); line(o.p, 2, 1, 0, 0, true); }
  for (const o of env.roads) if (o.b >= 0) line(o.p, ROAD_W[o.k] ?? 7, 1);
  for (const o of route.landmarks) disc(o.x, o.z, 90, 1);
  for (const o of clear) { route.groundPos(o.s, o.d, 0, p); disc(p.x, p.z, o.r, 1); }
  for (const o of [...bridges.flyovers, ...bridges.foot]) for (const q of o.pts) disc(q.x, q.z, o.hw + 5, 1);
  for (const o of bridges.boards) { route.groundPos(o.s, o.d, 0, p); disc(p.x, p.z, o.wide / 2 + 6, 1); }
  for (const b of list) { area(b.pts, 2, b.x, b.z); line(b.pts, 1, 2, b.x, b.z, true); }
  return { at: (x, z) => { const i = Math.floor((x - x0) / CELL), j = Math.floor((z - z0) / CELL); return i < 0 || j < 0 || i >= W || j >= H ? 1 : G[j * W + i]; } };
}

