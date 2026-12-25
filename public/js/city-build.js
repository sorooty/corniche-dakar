// Turns building footprints into geometry: walls with bay-aligned coordinates for the facade shader, roofs, near details.
// Le style vient du quartier (s le long de la route) : Plateau moderniste, Médina serrée, villas de Fann, Ouakam bas, Mamelles neuf.
import * as THREE from 'three';
import { rng } from './core.js';
import { STYLE as S, FLAG, FLOOR0, balconyKind, floorHeight } from './city-material.js';

const pick = (r, a) => a[(r() * a.length) | 0];
const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const C = (list) => list.map(hex);
const PAL = {
  glass: C([0x6b9fb0, 0x5f93b8, 0x6fa39a, 0x8b98a4, 0x7c8791]),
  mur: C([0xf4f1e9, 0xf4f1e9, 0xf0ebdf, 0xefe6d2, 0xefe6d2, 0xe9d9b8, 0xe2c493, 0xd6a873, 0xebcdbf, 0xe3b7a4, 0xd9e0d8, 0xcddae0, 0xd8d3c9]),
  tiled: C([0xe8e4da, 0xa9c3cc, 0xb8c9b6, 0xc9a58a, 0xd9cdb4, 0x9fb0bd]),
  modern: C([0xeeeae0, 0xe2dccf, 0xf2efe8, 0xd3ccbe, 0xe6d9bf, 0xc9c5bb]),
  shed: C([0xcfd2d0, 0xb7c0c4, 0xe3e0d6, 0xc4b7a4]),
  roof: C([0xb9b2a6, 0xc8bfae, 0xa8a49c, 0xd8d3c8]),
  bloc: C([0xa9a49b, 0xb3aca0, 0x9d9a94]),
  store: C([0xb8382b, 0x1f6f5c, 0xe9dfc8, 0x23538a, 0xd9962b, 0x2f8a99, 0xc75a2a]),
  portail: C([0x23538a, 0x1f5f46, 0x6b2a22, 0xdedad0, 0x3a3f44, 0x8a5a2c]),
  linge: C([0xf2f0ea, 0xc8412f, 0x2f6fa8, 0xe3b03a, 0x3f8a5c, 0xe8e2d2, 0xc77f9a, 0x34507a]),
};
/** Par quartier jusqu'à s : part de façades modernistes, de chantiers, de carrelage, de verre (bureaux), de murs de clôture, d'escaliers extérieurs, de commerces. */
const QUARTIERS = [
  { to: 1100, modern: .5, brut: .04, tiled: .12, glass: .12, wall: .35, stair: .02, shop: .7 },
  { to: 3700, modern: .16, brut: .15, tiled: .16, glass: .02, wall: .08, stair: .1, shop: .8 },
  { to: 5600, modern: .22, brut: .06, tiled: .1, glass: .08, wall: .92, stair: .03, shop: .3 },
  { to: 8200, modern: .14, brut: .11, tiled: .14, glass: .05, wall: .85, stair: .05, shop: .45 },
  { to: 10100, modern: .05, brut: .24, tiled: .16, glass: .02, wall: .14, stair: .16, shop: .65 },
  { to: 1e9, modern: .16, brut: .16, tiled: .2, glass: .08, wall: .7, stair: .04, shop: .4 },
];
const quartier = (s) => QUARTIERS.find((q) => s < q.to);
const WHITE = [240, 238, 232], METAL = [150, 155, 158], FER = [96, 62, 44], NOIR = [38, 38, 40], VERT = [40, 122, 82];

// ---------- growable vertex buffers, reused for every chunk ----------
let cap = 1 << 16, nv = 0, ni = 0;
let P = new Float32Array(cap * 3), U = new Float32Array(cap * 3), N = new Int8Array(cap * 4), F = new Uint8Array(cap * 4), K = new Uint8Array(cap * 4), I = new Uint32Array(cap * 3);
function room(v) {
  if (nv + v <= cap && ni + v * 3 <= I.length) return;
  cap *= 2;
  const g = (A, T) => { const B = new T(A.length * 2); B.set(A); return B; };
  P = g(P, Float32Array); U = g(U, Float32Array); N = g(N, Int8Array); F = g(F, Uint8Array); K = g(K, Uint8Array); I = g(I, Uint32Array);
}
export const indexCount = () => ni;
export function finish() {
  if (!ni) return null;
  const g = new THREE.BufferGeometry(), a = (A, n, k, norm) => new THREE.BufferAttribute(A.slice(0, nv * k), n, norm);
  g.setAttribute('position', a(P, 3, 3)); g.setAttribute('aUv', a(U, 3, 3));
  g.setAttribute('normal', a(N, 4, 4, true)); g.setAttribute('aFac', a(F, 4, 4)); g.setAttribute('aCol', a(K, 4, 4, true));
  g.setIndex(new THREE.BufferAttribute(nv < 65536 ? Uint16Array.from(I.subarray(0, ni)) : I.slice(0, ni), 1));
  g.computeBoundingSphere();
  nv = ni = 0;
  return g;
}

// Current surface: set once per part, read by vert().
const m = { style: 0, seed: 0, bay: 60, flags: 0, col: WHITE };
function mat(style, col, bay = 3, flags = 0) { m.style = style; m.col = col; m.bay = Math.round(bay * 20); m.flags = flags; }
function vert(x, y, z, nx, ny, nz, u, v, top) {
  const a = nv * 3, b = nv * 4;
  P[a] = x; P[a + 1] = y; P[a + 2] = z; U[a] = u; U[a + 1] = v; U[a + 2] = top;
  N[b] = nx * 127; N[b + 1] = ny * 127; N[b + 2] = nz * 127;
  F[b] = m.style; F[b + 1] = m.seed; F[b + 2] = m.bay; F[b + 3] = m.flags;
  K[b] = m.col[0]; K[b + 1] = m.col[1]; K[b + 2] = m.col[2]; K[b + 3] = 255;
  return nv++;
}
const tri = (a, b, c) => { I[ni++] = a; I[ni++] = b; I[ni++] = c; };
const at = (y, i) => (typeof y === 'number' ? y : y[i]);

/** How many window bays fit on a wall. The balconies use the same rule, so they sit in front of the right windows. */
const bays = (len, bay) => (len < 1.5 ? 0 : Math.max(1, Math.round(len / bay)));

/**
 * Walls between ring A at y0 and ring B at y1 (flat [x,z,…], clockwise seen from above, y may be an array per point).
 * base = ground height: facade v is measured from it, so floors line up through setbacks. Gentle corners share a smooth
 * normal and one continuous run of bays, so round towers look round.
 */
function walls(A, y0, B, y1, base) {
  const n = A.length / 2, bay = m.bay / 20; room(n * 4);
  const ex = [], ez = [], len = [], hard = [];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = A[j * 2] - A[i * 2], dz = A[j * 2 + 1] - A[i * 2 + 1], l = Math.hypot(dx, dz) || 1e-3; ex[i] = dx / l; ez[i] = dz / l; len[i] = l; }
  let first = 0;
  for (let i = n - 1; i >= 0; i--) { const h = (i + n - 1) % n; hard[i] = ex[i] * ex[h] + ez[i] * ez[h] < 0.82; if (hard[i]) first = i; }
  for (let k = 0; k < n;) {
    let e = k, total = 0;
    do { total += len[(first + e) % n]; e++; } while (e < n && !hard[(first + e) % n]);
    const scale = bays(total, bay) / total; let u = 0;
    for (; k < e; k++) {
      const i = (first + k) % n, j = (i + 1) % n, h = (i + n - 1) % n;
      let ax = ez[i], az = -ex[i], bx = ax, bz = az;
      if (!hard[i]) { ax += ez[h]; az -= ex[h]; const l = Math.hypot(ax, az); ax /= l; az /= l; }
      if (!hard[j]) { bx += ez[j]; bz -= ex[j]; const l = Math.hypot(bx, bz); bx /= l; bz /= l; }
      const u1 = u + len[i] * scale, ya = at(y0, i), yb = at(y0, j), yc = at(y1, j), yd = at(y1, i);
      const a = vert(A[i * 2], ya, A[i * 2 + 1], ax, 0, az, u, ya - base, yd - base), b = vert(A[j * 2], yb, A[j * 2 + 1], bx, 0, bz, u1, yb - base, yc - base);
      const c = vert(B[j * 2], yc, B[j * 2 + 1], bx, 0, bz, u1, yc - base, yc - base), d = vert(B[i * 2], yd, B[i * 2 + 1], ax, 0, az, u, yd - base, yd - base);
      tri(a, c, b); tri(a, d, c);
      u = u1;
    }
  }
}
function lid(A, y, convex) {
  const n = A.length / 2; room(n + 2);
  const o = nv;
  for (let i = 0; i < n; i++) vert(A[i * 2], at(y, i), A[i * 2 + 1], 0, 1, 0, A[i * 2], A[i * 2 + 1], 0);
  if (convex) for (let i = 1; i < n - 1; i++) tri(o, o + i + 1, o + i);
  else {
    const c = []; for (let i = 0; i < n; i++) c.push(new THREE.Vector2(A[i * 2], A[i * 2 + 1]));
    // Earcut keeps the winding of the ring, which looks down here, so flip it.
    for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(c, [])) {
      const cr = (c[b].x - c[a].x) * (c[d].y - c[a].y) - (c[b].y - c[a].y) * (c[d].x - c[a].x);
      if (cr > 0) tri(o + a, o + d, o + b); else tri(o + a, o + b, o + d);
    }
  }
}
const scaled = (A, k, cx, cz) => { const B = new Array(A.length); for (let i = 0; i < A.length; i += 2) { B[i] = cx + (A[i] - cx) * k; B[i + 1] = cz + (A[i + 1] - cz) * k; } return B; };
const rect = (x, z, w, d, ux, uz) => { const a = w / 2, b = d / 2; return [x - ux * a + uz * b, z - uz * a - ux * b, x + ux * a + uz * b, z + uz * a - ux * b, x + ux * a - uz * b, z + uz * a + ux * b, x - ux * a - uz * b, z - uz * a + ux * b]; };
const ngon = (x, z, r, n) => { const A = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; A.push(x + Math.cos(a) * r, z + Math.sin(a) * r); } return A; };
function prism(A, y0, y1, style, col, bay, flags) { mat(style, col, bay, flags); walls(A, y0, A, y1, y0); mat(S.ROOF, col); lid(A, y1, true); }
function cone(x, z, r0, r1, y0, y1, n, col, style = S.PLAIN) { mat(style, col); walls(ngon(x, z, r0, n), y0, ngon(x, z, r1, n), y1, y0); }

/** Coupole ronde, avec un bulbe discret. */
function dome(x, z, r, y, col) {
  const pr = [[1, 0], [1.02, 0.25], [0.9, 0.58], [0.62, 0.86], [0.3, 1.02], [0.04, 1.1]];
  for (let i = 0; i < pr.length - 1; i++) cone(x, z, r * pr[i][0], r * pr[i + 1][0], y + r * pr[i][1], y + r * pr[i + 1][1], 12, col);
  cone(x, z, 0.1, 0.02, y + r * 1.08, y + r * 1.08 + 1.1, 4, [200, 165, 80]);
}

/** [style, couleur, travée, options] d'un bâtiment. */
function look(b, r, q) {
  const t = b.type, h = b.h, k = r();
  if (t === 'mosque') return [S.MOSQUE, WHITE, 2.6, 0];
  if (t === 'shed') return b.area > 4000 ? [S.RIBBON, pick(r, PAL.modern), 5, 0] : [S.SHED, pick(r, PAL.shed), 6, 0];
  if (t === 'villa' && b.area < 500) return [r() < .55 ? S.VILLA : S.STUCCO, pick(r, PAL.mur), 3.6, 0];
  const big = h > 24 ? 1.5 : h < 11 ? .4 : 1;
  if (h > 16 && k < q.glass * (t === 'office' || t === 'hotel' ? 4 : 1)) return [S.GLASS, pick(r, PAL.glass), 2, 0];
  if (r() < q.modern * big) { const f = r() < .6; return [f ? S.FINS : S.RIBBON, pick(r, PAL.modern), f ? pick(r, [1.8, 2.4]) : 3.6, r() < .5 ? FLAG.CLAUSTRA : 0]; }
  const tiled = r() < q.tiled;
  return [S.STUCCO, pick(r, tiled ? PAL.tiled : PAL.mur), pick(r, [2.9, 3.2, 3.6]), (tiled ? FLAG.TILED : 0) | (r() < .4 ? FLAG.CLAUSTRA : 0)];
}

/** Every building as one object {pts (relative to its centre), h, type, star, convex, area, seed}; ox, oz, g place it in the chunk. */
export function building(b, ox, oz, g) {
  const r = rng(b.seed), Q = quartier(b.s), n = b.pts.length / 2, A = new Array(n * 2);
  for (let i = 0; i < n; i++) { A[i * 2] = b.pts[i * 2] + ox; A[i * 2 + 1] = b.pts[i * 2 + 1] + oz; }
  m.seed = (r() * 255) | 0;
  const [style, col, bay, opts] = look(b, r, Q), near = Math.abs(b.d) < 320, y0 = g - 1, y1 = g + b.h, roof = pick(r, PAL.roof);
  const shop = near && b.area > 90 && style !== S.MOSQUE && style !== S.SHED && (b.type !== 'villa' || Q.wall < .5) && b.edge < 200 && r() < (b.type === 'villa' ? Q.shop * .5 : Q.shop) ? FLAG.SHOP : 0;
  // Étage en attente : le dernier niveau reste en parpaings, ou tout ce qui dépasse le rez-de-chaussée.
  const site = b.type !== 'mosque' && b.type !== 'shed' && style !== S.GLASS && style !== S.RIBBON && b.h > 6.5 && b.h < 26 && r() < Q.brut, h1 = site ? (r() < .25 ? 4.4 : b.h - 3.2) : b.h;
  b.look = { style, col, bay, shop, seed: m.seed, h: h1, site };
  if (style === S.SHED && n === 4) {                       // low gable roof along the long side
    const L0 = Math.hypot(A[2] - A[0], A[3] - A[1]), L1 = Math.hypot(A[4] - A[2], A[5] - A[3]), q = L0 > L1 ? 0 : 1, rise = Math.min(L0, L1) * 0.09;
    mat(style, col, bay); walls(A, y0, A, y1, g);
    const p = (i) => [A[((i + q) % 4) * 2], A[((i + q) % 4) * 2 + 1]], [a, c, d, e] = [p(0), p(1), p(2), p(3)];
    const R1 = [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2], R0 = [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2];
    room(12); mat(S.ROOF, col);
    const v = (pt, y) => vert(pt[0], y, pt[1], 0, 1, 0, pt[0], pt[1], 0);
    let i = nv; v(a, y1); v(c, y1); v(R1, y1 + rise); v(R0, y1 + rise); v(d, y1); v(e, y1);
    tri(i, i + 2, i + 1); tri(i, i + 3, i + 2); tri(i + 4, i + 2, i + 3); tri(i + 4, i + 3, i + 5);
    mat(S.PLAIN, col); room(6);
    for (const [q0, q1, R] of [[c, d, R1], [e, a, R0]]) {  // gable ends
      const dx = q1[0] - q0[0], dz = q1[1] - q0[1], l = Math.hypot(dx, dz) || 1, w = (pt, y) => vert(pt[0], y, pt[1], dz / l, 0, -dx / l, pt[0], b.h, 0);
      i = w(q0, y1); w(q1, y1); w(R, y1 + rise); tri(i, i + 2, i + 1);
    }
    return;
  }
  if (style === S.MOSQUE) {                                // mosquée de quartier : blanche et verte, un seul minaret
    const h = Math.min(b.h, 8), top = g + h, R = Math.min(Math.sqrt(b.area) * 0.2, 5);
    mat(style, col, bay); walls(A, y0, A, top, g); mat(S.ROOF, col); lid(A, top - 0.05, b.convex);
    if (b.star) { const e = scaled(A, 1.012, ox, oz); mat(S.PLAIN, VERT); walls(e, top - 0.7, e, top + 0.15, g); lid(e, top + 0.15, b.convex); }
    cone(ox, oz, R * 1.04, R * 1.04, top, top + 1.2, 12, WHITE); dome(ox, oz, R, top + 1.2, r() < 0.7 ? VERT : WHITE);
    const x = ox + (A[0] - ox) * 0.86, z = oz + (A[1] - oz) * 0.86, H = g + h + 9 + r() * 5, sq = (w) => rect(x, z, w, w, b.ux, b.uz);
    prism(sq(2.6), y0, H - 4.6, S.PLAIN, WHITE); prism(sq(3.5), H - 4.6, H - 4.1, S.PLAIN, VERT);
    prism(sq(1.8), H - 4.1, H - 1.2, S.PLAIN, WHITE); prism(sq(2.2), H - 1.2, H - 0.9, S.PLAIN, VERT); cone(x, z, 1.1, 0.04, H - 0.9, H + 2.1, 8, VERT);
    return;
  }
  const yt = g + h1;
  mat(style, col, bay, shop | opts); walls(A, y0, A, yt, g);
  if (site) { mat(S.BLOCK, pick(r, PAL.bloc), 3.4); walls(A, yt, A, y1, yt); if (b.star) { const e = scaled(A, 1.015, ox, oz); mat(S.PLAIN, [150, 146, 138]); walls(e, yt - 0.25, e, yt, yt); } }
  const par = b.h > 6 && near ? 0.9 : 0;                   // parapet: the roof lies below the wall top
  mat(S.ROOF, roof); lid(A, y1 - par, b.convex);
  if (par && b.star) { const q = scaled(A, 0.985, ox, oz), Q = new Array(q.length); for (let i = 0; i < n; i++) { Q[i * 2] = q[(n - 1 - i) * 2]; Q[i * 2 + 1] = q[(n - 1 - i) * 2 + 1]; } mat(S.PLAIN, col); walls(Q, y1 - par, Q, y1, g); }
  // cage d'escalier qui sort sur la terrasse
  if (b.h > 9 && b.star && !site && b.area > 80) { const w = Math.min(4.6, Math.sqrt(b.area) * 0.36); prism(rect(ox + b.ux * w * 0.5, oz + b.uz * w * 0.5, w, w * 0.75, b.ux, b.uz), y1 - 1, y1 + 2.1, S.PLAIN, col); }
}

/** Small things that only matter close by: balconies, awnings, roof life, garden walls. safe(x, z) : assez loin de la route, null si l'immeuble l'est entièrement. */
export function details(b, ox, oz, g, safe) {
  const r = rng(b.seed + 5), n = b.pts.length / 2, A = b.pts, L = b.look, side = Math.sign(b.d), y1 = g + b.h, Q = quartier(b.s);
  if (!L || b.type === 'mosque') return;
  /** Le segment (en trois points) laisse-t-il la route libre ? */
  const ok = (xa, za, xb, zb) => !safe || (safe(xa, za) && safe(xb, zb) && safe((xa + xb) / 2, (za + zb) / 2));
  m.seed = L.seed;
  if (b.h <= 60 && b.h > 3 && b.star && L.style !== S.SHED) roofLife(b, ox, oz, L.site ? y1 : y1 - (b.h > 6 ? 0.9 : 0), r, L);
  if (b.type === 'villa' && b.area < 600 && r() < Q.wall) {  // mur de clôture et portail peint
    const w = Math.sqrt(b.area) + 6.5, q = rect(ox, oz, w, w, b.ux, b.uz), gate = side > 0 ? 0 : 2, col = pick(r, PAL.mur), door = pick(r, PAL.portail);
    if ([0, 1, 2, 3].every((i) => ok(q[i * 2], q[i * 2 + 1], q[((i + 1) % 4) * 2], q[((i + 1) % 4) * 2 + 1]))) for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, x0 = q[i * 2], z0 = q[i * 2 + 1], dx = q[j * 2] - x0, dz = q[j * 2 + 1] - z0, f = i === gate ? 0.68 : 1, at = (a, c, wide, ya, yb, k) => prism(rect(x0 + dx * (a + c) / 2, z0 + dz * (a + c) / 2, w * (c - a), wide, dx / w, dz / w), ya, yb, S.PLAIN, k);
      at(0, f, 0.22, g - 1, g + 2.2, col); at(0, f, 0.34, g + 2.2, g + 2.32, WHITE); if (i === gate) at(f, 0.99, 0.1, g, g + 2.1, door);
    }
  }
  let stair = r() < Q.stair && b.h > 5.5 && b.h < 15 && Math.abs(b.d) < 160;
  if (!L.shop && L.style !== S.STUCCO && !stair) return;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, x0 = A[i * 2] + ox, z0 = A[i * 2 + 1] + oz, dx = A[j * 2] - A[i * 2], dz = A[j * 2 + 1] - A[i * 2 + 1], l = Math.hypot(dx, dz);
    if (l < 5) continue;
    const ex = dx / l, ez = dz / l, nx = ez, nz = -ex;
    if (nx * b.rx + nz * b.rz < -0.25 || !ok(x0 + nx * 1.75, z0 + nz * 1.75, x0 + dx + nx * 1.75, z0 + dz + nz * 1.75)) continue;      // tourne le dos à la route, ou trop près d'elle
    const box = (a, c, ya, yb, out, col) => { mat(S.PLAIN, col); const q = [x0 + ex * a, z0 + ez * a, x0 + ex * a + nx * out, z0 + ez * a + nz * out, x0 + ex * c + nx * out, z0 + ez * c + nz * out, x0 + ex * c, z0 + ez * c]; walls(q, ya, q, yb, ya); lid(q, yb, true); under(q, ya); };
    if (stair && l > 7) {                                  // escalier extérieur
      stair = false; const top = FLOOR0 + floorHeight(L.h), k = 9;
      for (let q = 0; q < k; q++) box(0.4 + q * 0.42, 0.4 + (q + 1) * 0.42, g + (q / k) * top - 0.3, g + ((q + 1) / k) * top, 1.05, L.col);
      box(0.4 + k * 0.42, 1.8 + k * 0.42, g + top - 0.2, g + top, 1.1, L.col); continue;
    }
    if (L.shop) {
      const units = Math.max(1, Math.round(l / 6)), uw = l / units;
      for (let k = 0; k < units; k++) if (r() < 0.55) awning(x0 + ex * (k + 0.06) * uw, z0 + ez * (k + 0.06) * uw, ex, ez, nx, nz, uw * 0.88, g + 3.25, pick(r, PAL.store));
    }
    if (L.style === S.STUCCO && L.h > 7 && b.h <= 60) {
      const kind = balconyKind(L.seed / 255), fh = floorHeight(L.h), floors = Math.round((L.h - 2) / fh); if (kind > 1) continue;
      const c = bays(l, L.bay), bw = l / c, off = Math.floor((L.seed / 255) * 3), y = (f) => g + FLOOR0 + f * fh, col = (f) => (f % 2 || L.seed < 128 ? L.col : WHITE);
      if (!kind) for (let f = 1; f < floors; f++) box(0.15, l - 0.15, y(f) - 0.18, y(f) + 0.95, 1.05, col(f));      // balcons filants
      else for (let k = 0; k < c; k++) if ((k + off) % 3 === 0) for (let f = 1; f < floors; f++) box(k * bw + 0.1, (k + 1) * bw - 0.1, y(f) - 0.15, y(f) + 1, 1.1, col(f));
    }
  }
}

/** Ce qui vit sur une terrasse : citernes, linge, parabole, fers en attente. y = niveau du toit. */
function roofLife(b, ox, oz, y, r, L) {
  const w = Math.sqrt(b.area), ux = b.ux, uz = b.uz, P = (a, c) => [ox + ux * a * w - uz * c * w, oz + uz * a * w + ux * c * w];
  if (L.site || r() < 0.14) {                              // fers en attente sur les poteaux
    const n = b.pts.length / 2, step = Math.max(1, Math.ceil(n / 8)), top = y + (L.site ? 0 : 0.9);
    for (let i = 0; i < n; i += step) {
      const x = ox + b.pts[i * 2] * 0.94, z = oz + b.pts[i * 2 + 1] * 0.94; if (L.site) prism(rect(x, z, 0.32, 0.32, ux, uz), top, top + 0.7, S.PLAIN, [160, 156, 148]);
      for (const [a, c] of [[-0.11, -0.11], [0.11, -0.11], [0.11, 0.11], [-0.11, 0.11]]) blade(x + ux * a - uz * c, z + uz * a + ux * c, ux, uz, 0.045, top, top + 1.3 + r() * 0.5, FER);
    }
  }
  if (r() < 0.55) {                                        // citerne
    const [x, z] = P(-0.24, 0.2), R = 0.65 + r() * 0.25, k = r(), t = L.site ? 0 : 0.8, col = k < 0.5 ? NOIR : k < 0.75 ? [48, 92, 140] : WHITE;
    if (t) prism(rect(x, z, 1.7, 1.7, ux, uz), y, y + t, S.PLAIN, [176, 170, 160]); cone(x, z, R, R, y + t, y + t + 1.35, 9, col); cone(x, z, R, 0.2, y + t + 1.35, y + t + 1.65, 9, col);
  }
  if (r() < 0.38 && w > 7) {                               // corde à linge
    const [x, z] = P(0, -0.22), len = Math.min(w * 0.6, 8), h = y + 1.75;
    for (const e of [-0.5, 0.5]) blade(x + ux * len * e, z + uz * len * e, ux, uz, 0.07, y, h + 0.1, METAL);
    for (let a = -len / 2 + 0.3; a < len / 2 - 0.8;) { const q = 0.5 + r() * 0.7; if (r() < 0.8) blade(x + ux * (a + q / 2), z + uz * (a + q / 2), ux, uz, q, h - 0.6 - r() * 0.7, h, pick(r, PAL.linge)); a += q + 0.12; }
  }
  if (r() < 0.4) {                                         // parabole
    const [x, z] = P(0.32, 0.3); blade(x, z, ux, uz, 0.08, y, y + 1.3, METAL); room(12); mat(S.PLAIN, [214, 214, 208]);
    for (const s of [1, -1]) { const o = nv; for (let i = 0; i < 6; i++) { const a = i * 1.047; vert(x + Math.cos(a) * 0.55, y + 1.6 + Math.sin(a) * 0.5, z + Math.sin(a) * 0.25, 0, 0.45 * s, -0.89 * s, 0, 0, 0); } for (let i = 1; i < 5; i++) s > 0 ? tri(o, o + i + 1, o + i) : tri(o, o + i, o + i + 1); }
  }
  if (b.area > 500) for (let k = Math.min(4, (b.area / 350) | 0); k > 0; k--) { const [x, z] = P((r() - 0.5) * 0.6, (r() - 0.5) * 0.6); prism(rect(x, z, 1.4, 1, ux, uz), y, y + 1.1, S.PLAIN, [205, 207, 204]); }
}
/** Lame verticale visible des deux côtés. */
function blade(x, z, ux, uz, w, y0, y1, col) {
  room(8); mat(S.PLAIN, col); const a = w / 2;
  for (const s of [1, -1]) { const o = nv; for (const [q, y] of [[-a, y0], [a, y0], [a, y1], [-a, y1]]) vert(x + ux * q, y, z + uz * q, uz * s, 0, -ux * s, 0, y - y0, 9); if (s > 0) { tri(o, o + 2, o + 1); tri(o, o + 3, o + 2); } else { tri(o, o + 1, o + 2); tri(o, o + 2, o + 3); } }
}
function under(R, y) { room(4); const o = nv; for (let i = 0; i < 4; i++) vert(R[i * 2], y, R[i * 2 + 1], 0, -1, 0, 0, 0, 0); tri(o, o + 1, o + 2); tri(o, o + 2, o + 3); }
function awning(x, z, ex, ez, nx, nz, w, y, col) {
  room(8); mat(S.PLAIN, col);
  for (const s of [1, -1]) {
    const o = nv, a = (q, out, yy) => vert(x + ex * q + nx * out, yy, z + ez * q + nz * out, nx * 0.4 * s, 0.9 * s, nz * 0.4 * s, 0, 0, 0);
    a(0, 0.05, y); a(w, 0.05, y); a(w, 1.7, y - 0.7); a(0, 1.7, y - 0.7);
    if (s > 0) { tri(o, o + 1, o + 2); tri(o, o + 2, o + 3); } else { tri(o, o + 2, o + 1); tri(o, o + 3, o + 2); }
  }
}
