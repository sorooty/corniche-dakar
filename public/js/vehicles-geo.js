// Small modelling kit for the vehicles. A part is plain arrays:
//   { p: positions, n: normals, a: ambient occlusion per vertex, k: 1 on vertices made by the last cut, i: triangle indices }
// Bodies are smooth implicit surfaces (f < 0 inside) meshed by surface nets on the x >= 0 half, with exact normals from the
// gradient. Windows, wheel arches, lamps and panel gaps are then cut out along exact lines, so the edges stay crisp.
import * as THREE from 'three';

export const mix = (a, b, t) => a + (b - a) * t;
export const sat = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const ramp = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Smooth maximum / minimum with a blend radius r. */
export const smax = (a, b, r) => { const h = r - Math.abs(a - b); return h > 0 ? Math.max(a, b) + (h * h) / (4 * r) : Math.max(a, b); };
export const smin = (a, b, r) => -smax(-a, -b, r);

/** Smooth curve through [x, y] points (monotone cubic, so it never overshoots), as a fast lookup. */
export function curve(pts) {
  const P = [...pts].sort((a, b) => a[0] - b[0]), n = P.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  const N = 1024, x0 = P[0][0], x1 = P[n - 1][0], T = new Float64Array(N + 2);
  for (let j = 0, i = 0; j <= N; j++) {
    const x = mix(x0, x1, j / N); while (i < n - 2 && x > P[i + 1][0]) i++;
    const h = P[i + 1][0] - P[i][0], t = (x - P[i][0]) / h, u = 1 - t;
    T[j] = (1 + 2 * t) * u * u * P[i][1] + t * u * u * h * m[i] + t * t * (3 - 2 * t) * P[i + 1][1] - t * t * u * h * m[i + 1];
  }
  T[N + 1] = T[N];
  const s = N / (x1 - x0);
  return (x) => { const f = sat((x - x0) / (x1 - x0)) * (x1 - x0) * s, i = f | 0; return T[i] + (T[i + 1] - T[i]) * (f - i); };
}

/** Signed distance to a polygon [[u, v], …] (negative inside), with corners rounded by r. */
export function poly(pts, r = 0) {
  let area = 0; const n = pts.length;
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const w = Math.sign(area);
  // Move each corner inwards by r, then grow the shape again: that rounds the convex corners.
  const Q = r === 0 ? pts : pts.map((q, i) => {
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], l1 = Math.hypot(q[0] - a[0], q[1] - a[1]), l2 = Math.hypot(b[0] - q[0], b[1] - q[1]);
    const n1 = [(-(q[1] - a[1]) / l1) * w, ((q[0] - a[0]) / l1) * w], n2 = [(-(b[1] - q[1]) / l2) * w, ((b[0] - q[0]) / l2) * w];
    const s = r / Math.max(0.35, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
    return [q[0] + (n1[0] + n2[0]) * s, q[1] + (n1[1] + n2[1]) * s];
  });
  const X = Q.map((q) => q[0]), Y = Q.map((q) => q[1]);
  return (u, v) => {
    let d = Infinity, inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ex = X[j] - X[i], ey = Y[j] - Y[i], px = u - X[i], py = v - Y[i], t = sat((px * ex + py * ey) / (ex * ex + ey * ey));
      const dx = px - ex * t, dy = py - ey * t, q = dx * dx + dy * dy; if (q < d) d = q;
      if ((Y[i] > v) !== (Y[j] > v) && u < X[i] + (ex * (v - Y[i])) / ey) inside = !inside;
    }
    return (inside ? -1 : 1) * Math.sqrt(d) - r;
  };
}

const part = () => ({ p: [], n: [], a: [], k: [], i: [] });

/** Meshes f(x,y,z) = 0 for x >= 0 (f must be symmetric in x). b = {x, y0, y1, z0, z1}, c = cell size [x, y, z]. */
export function iso(f, b, [cx, cy, cz]) {
  const nx = Math.ceil(b.x / cx + 0.5) + 1, ny = Math.ceil((b.y1 - b.y0) / cy) + 1, nz = Math.ceil((b.z1 - b.z0) / cz) + 1;
  const sx = nx + 1, sy = ny + 1, V = new Float32Array(sx * sy * (nz + 1)), at = (i, j, k) => i + sx * (j + sy * k);
  for (let k = 0; k <= nz; k++) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) V[at(i, j, k)] = f(Math.abs((i - 0.5) * cx), b.y0 + j * cy, b.z0 + k * cz);
  const id = new Int32Array(V.length).fill(-1), m = part(), e = 0.004, F = (x, y, z) => f(Math.abs(x), y, z);
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], v = new Float64Array(8);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    let neg = 0; for (let c = 0; c < 8; c++) { v[c] = V[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; if (v[c] < 0) neg++; }
    if (neg === 0 || neg === 8) continue;
    let x = 0, y = 0, z = 0, q = 0;
    for (const [a, c] of E) if ((v[a] < 0) !== (v[c] < 0)) { const t = v[a] / (v[a] - v[c]); x += mix(a & 1, c & 1, t); y += mix((a >> 1) & 1, (c >> 1) & 1, t); z += mix(a >> 2, c >> 2, t); q++; }
    x = (i - 0.5 + x / q) * cx; y = b.y0 + (j + y / q) * cy; z = b.z0 + (k + z / q) * cz;
    let gx, gy, gz;
    for (let s = 0; s < 4; s++) {
      if (i === 0) x = 0;
      gx = (F(x + e, y, z) - F(x - e, y, z)) / (2 * e); gy = (F(x, y + e, z) - F(x, y - e, z)) / (2 * e); gz = (F(x, y, z + e) - F(x, y, z - e)) / (2 * e);
      if (s === 3) break;
      const g2 = gx * gx + gy * gy + gz * gz + 1e-9, t = -F(x, y, z) / g2, lim = Math.min(1, (0.7 * Math.max(cx, cy, cz)) / (Math.abs(t) * Math.sqrt(g2) + 1e-9));
      x += gx * t * lim; y += gy * t * lim; z += gz * t * lim;
    }
    if (i === 0) gx = 0;
    const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
    let ao = 0; for (const d of [0.05, 0.12, 0.25]) ao += sat(1 - F(x + gx * d, y + gy * d, z + gz * d) / d);
    id[at(i, j, k)] = m.p.length / 3; m.p.push(x, y, z); m.n.push(gx, gy, gz); m.a.push(1 - 0.75 * sat(ao / 3)); m.k.push(0);
  }
  const quad = (a, b, c, d) => {
    a = id[a]; b = id[b]; c = id[c]; d = id[d]; if (a < 0 || b < 0 || c < 0 || d < 0) return;
    const D = (i, j) => (m.p[i * 3] - m.p[j * 3]) ** 2 + (m.p[i * 3 + 1] - m.p[j * 3 + 1]) ** 2 + (m.p[i * 3 + 2] - m.p[j * 3 + 2]) ** 2;
    if (D(a, c) < D(b, d)) m.i.push(a, b, c, a, c, d); else m.i.push(a, b, d, b, c, d);
  };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const o = at(i, j, k), s = V[o] < 0;
    if (j && k && s !== V[o + 1] < 0) quad(o, o - sx, o - sx - sx * sy, o - sx * sy);
    if (i && k && s !== V[o + sx] < 0) quad(o, o - sx * sy, o - 1 - sx * sy, o - 1);
    if (i && j && s !== V[o + sx * sy] < 0) quad(o, o - 1, o - 1 - sx, o - sx);
  }
  // Wind every triangle to match its normals.
  for (let t = 0; t < m.i.length; t += 3) { const [A, B, C] = [m.i[t], m.i[t + 1], m.i[t + 2]]; if (facing(m, A, B, C) < 0) { m.i[t + 1] = C; m.i[t + 2] = B; } }
  return m;
}
function facing(m, A, B, C) {
  const p = m.p, n = m.n, a = A * 3, b = B * 3, c = C * 3;
  const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
  return (uy * vz - uz * vy) * (n[a] + n[b] + n[c]) + (uz * vx - ux * vz) * (n[a + 1] + n[b + 1] + n[c + 1]) + (ux * vy - uy * vx) * (n[a + 2] + n[b + 2] + n[c + 2]);
}

/** Cuts a part along g(x,y,z) = 0. Returns [g < 0, g >= 0]. */
export function split(m, g) {
  const N = m.p.length / 3, G = new Float64Array(N);
  for (let i = 0; i < N; i++) { G[i] = g(m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2]); if (Math.abs(G[i]) < 1e-5) G[i] = 1e-5; }
  const out = [part(), part()], maps = [new Int32Array(N).fill(-1), new Int32Array(N).fill(-1)], cuts = [new Map(), new Map()];
  const old = (s, i) => { if (maps[s][i] < 0) { const o = out[s]; maps[s][i] = o.a.length; o.p.push(m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2]); o.n.push(m.n[i * 3], m.n[i * 3 + 1], m.n[i * 3 + 2]); o.a.push(m.a[i]); o.k.push(m.k[i]); } return maps[s][i]; };
  const cut = (s, i, j) => {
    if (i > j) [i, j] = [j, i];
    const key = i * N + j; let r = cuts[s].get(key);
    if (r === undefined) {
      const o = out[s], t = G[i] / (G[i] - G[j]), L = (A, c) => mix(A[i * 3 + c], A[j * 3 + c], t);
      const x = L(m.n, 0), y = L(m.n, 1), z = L(m.n, 2), l = Math.hypot(x, y, z) || 1;
      r = o.a.length; cuts[s].set(key, r); o.p.push(L(m.p, 0), L(m.p, 1), L(m.p, 2)); o.n.push(x / l, y / l, z / l); o.a.push(mix(m.a[i], m.a[j], t)); o.k.push(1);
    }
    return r;
  };
  for (let t = 0; t < m.i.length; t += 3) {
    const T = [m.i[t], m.i[t + 1], m.i[t + 2]], neg = (G[T[0]] < 0) + (G[T[1]] < 0) + (G[T[2]] < 0);
    if (neg === 0 || neg === 3) { const s = neg ? 0 : 1; out[s].i.push(old(s, T[0]), old(s, T[1]), old(s, T[2])); continue; }
    const s1 = neg === 1 ? 0 : 1; let q = 0; while ((G[T[q]] < 0) !== (s1 === 0)) q++;      // q = the corner that is alone on its side
    const a = T[q], b = T[(q + 1) % 3], c = T[(q + 2) % 3], s2 = 1 - s1;
    out[s1].i.push(old(s1, a), cut(s1, a, b), cut(s1, a, c));
    const u = cut(s2, a, b), v = cut(s2, a, c), B = old(s2, b), C = old(s2, c);
    out[s2].i.push(u, B, C, u, C, v);
  }
  return out;
}

export function join(...ms) {
  const o = part();
  for (const m of ms) { const b = o.a.length; for (const k of ['p', 'n', 'a', 'k']) for (const v of m[k]) o[k].push(v); for (const v of m.i) o.i.push(v + b); }
  return o;
}

/** Separates the triangles that may lie inside the region (every g < 0) from those that surely do not, so cuts stay local. */
function local(m, gs) {
  const N = m.a.length, out = new Uint32Array(N); gs.forEach((g, b) => { for (let i = 0; i < N; i++) if (g(m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2]) >= 0) out[i] |= 1 << b; });
  const res = [part(), part()], maps = [new Int32Array(N).fill(-1), new Int32Array(N).fill(-1)];
  for (let t = 0; t < m.i.length; t += 3) {
    const s = out[m.i[t]] & out[m.i[t + 1]] & out[m.i[t + 2]] ? 1 : 0, o = res[s];
    for (let c = 0; c < 3; c++) { const i = m.i[t + c]; if (maps[s][i] < 0) { maps[s][i] = o.a.length; o.p.push(m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2]); o.n.push(m.n[i * 3], m.n[i * 3 + 1], m.n[i * 3 + 2]); o.a.push(m.a[i]); o.k.push(0); } o.i.push(maps[s][i]); }
  }
  return res;
}

/** A body being cut: take() removes the region where every g < 0 and returns it. Straight limits give exact corners; a band thinner than a mesh cell needs two limits, not one with abs(). */
export class Skin {
  constructor(m) { this.m = m; }
  take(...gs) {
    let [inside, away] = local(this.m, gs); const rest = [away];
    for (const g of gs) { const [a, b] = split(inside, g); rest.push(b); inside = a; }
    this.m = join(...rest); return inside;
  }
  /** Leaves an open line of width w along g = 0 (panel gap), returns its dark walls. Only where `where` < 0. */
  gap(g, where, w = 0.0035, depth = 0.02) {
    const limits = [].concat(where); let [area, away] = local(this.m, [...limits, (x, y, z) => Math.abs(g(x, y, z)) - 0.1]); const rest = [away];      // 0.1: wider than a mesh cell, or thin gaps slip between the points
    for (const h of limits) { const [a, b] = split(area, h); area = a; rest.push(b); }
    area.k.fill(0);
    const [a, b] = split(area, (x, y, z) => g(x, y, z) + w), c = split(b, (x, y, z) => g(x, y, z) - w)[1];
    this.m = join(...rest, a, c);
    return join(hem(a, depth, null, true), hem(c, depth, null, true));
  }
}

/** Walls from the cut border of a part, going `depth` inwards (or along dir). outside = the wall is seen from beyond the border (false: from the inside of a hole). */
export function hem(m, depth, dir, outside = false) {
  const use = new Map(), N = m.a.length, o = part();
  for (let t = 0; t < m.i.length; t += 3) for (let e = 0; e < 3; e++) { const a = m.i[t + e], b = m.i[t + ((e + 1) % 3)], r = use.get(b * N + a); if (r) use.delete(b * N + a); else use.set(a * N + b, [a, b]); }
  for (const [a, b] of use.values()) {
    if (!m.k[a] || !m.k[b]) continue;
    const P = (i) => [m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2]], M = (i) => [m.n[i * 3], m.n[i * 3 + 1], m.n[i * 3 + 2]];
    const A = P(a), B = P(b), nA = M(a), nB = M(b), t = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], l = Math.hypot(...t); if (l < 1e-6) continue;
    const d1 = dir || nA.map((v) => -v), d2 = dir || nB.map((v) => -v);
    let w = [d1[1] * t[2] - d1[2] * t[1], d1[2] * t[0] - d1[0] * t[2], d1[0] * t[1] - d1[1] * t[0]]; const wl = Math.hypot(...w) || 1; w = w.map((v) => v / wl);
    // d × t points away from the part when d goes inwards: right for a gap seen from beyond the border. A hole shows the other side.
    if (!outside) w = w.map((v) => -v);
    const s = o.a.length, q = [A, B, B.map((v, c) => v + d2[c] * depth), A.map((v, c) => v + d1[c] * depth)];
    q.forEach((v, c) => { o.p.push(...v); o.n.push(...w); o.a.push(c < 2 ? 0.8 : 0.35); o.k.push(0); });
    const I = [s, s + 1, s + 2, s, s + 2, s + 3]; if (facing(o, s, s + 1, s + 2) < 0) I.reverse(); o.i.push(...I);
  }
  return o;
}
/** Moves a part along its normals (or dir) by d. */
export function push(m, d, dir) {
  const o = { ...m, p: m.p.slice() };
  for (let i = 0; i < o.p.length; i++) o.p[i] += (dir ? dir[i % 3] : m.n[i]) * d;
  return o;
}
export function flip(m) { const o = { ...m, n: m.n.map((v) => -v), i: m.i.slice() }; for (let t = 0; t < o.i.length; t += 3) [o.i[t], o.i[t + 1]] = [o.i[t + 1], o.i[t]]; return o; }
export function mirror(m) {
  const o = { ...m, p: m.p.map((v, i) => (i % 3 ? v : -v)), n: m.n.map((v, i) => (i % 3 ? v : -v)), i: m.i.slice() };
  for (let t = 0; t < o.i.length; t += 3) [o.i[t], o.i[t + 1]] = [o.i[t + 1], o.i[t]];
  return o;
}

/** Points + faces (any polygons) → part. Faces that meet at less than `deg` are shaded smooth. Winding: counter-clockwise from outside. */
export function facets(P, faces, deg = 35) {
  const o = part(), cos = Math.cos((deg * Math.PI) / 180), key = P.map((q) => q.map((v) => Math.round(v * 5e3)).join()), N = [], at = new Map();
  const F = faces.filter((f) => f.length > 2);
  F.forEach((f, k) => {
    let x = 0, y = 0, z = 0; for (let i = 0; i < f.length; i++) { const a = P[f[i]], b = P[f[(i + 1) % f.length]]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); }
    N.push([x, y, z]); for (const v of new Set(f.map((i) => key[i]))) { if (!at.has(v)) at.set(v, []); at.get(v).push(k); }
  });
  const L = N.map((n) => Math.hypot(...n) || 1);
  F.forEach((f, k) => {
    if (L[k] < 1e-9) return;
    const s = o.a.length;
    for (const v of f) {
      let n = [0, 0, 0]; for (const q of at.get(key[v])) if ((N[q][0] * N[k][0] + N[q][1] * N[k][1] + N[q][2] * N[k][2]) / (L[q] * L[k]) >= cos) n = n.map((c, i) => c + N[q][i]);
      const l = Math.hypot(...n) || 1; o.p.push(...P[v]); o.n.push(n[0] / l, n[1] / l, n[2] / l); o.a.push(1); o.k.push(0);
    }
    for (let i = 1; i < f.length - 1; i++) o.i.push(s, s + i, s + i + 1);
  });
  return o;
}
/** Skin over rings of points; every ring has the same count. closed = ring wraps around. */
export function loft(rings, { closed = true, caps = true, deg = 35 } = {}) {
  const n = rings[0].length, P = rings.flat(), F = [], m = closed ? n : n - 1;
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < m; i++) { const j = (i + 1) % n; F.push([r * n + i, r * n + j, (r + 1) * n + j, (r + 1) * n + i]); }
  if (caps && closed) { F.push([...Array(n).keys()].reverse()); F.push([...Array(n).keys()].map((i) => i + (rings.length - 1) * n)); }
  const o = facets(P, F, deg);
  // Callers give rings in any direction: turn the part inside out when its volume is negative.
  let vol = 0; for (let t = 0; t < o.i.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => o.p.slice(o.i[t + k] * 3, o.i[t + k] * 3 + 3)); vol += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); }
  return vol < 0 ? flip(o) : o;
}
/** Surface of revolution around the x axis. profile = [[x, radius], …] */
export const lathe = (profile, seg = 24, deg = 40, caps = false) => loft(profile.map(([x, r]) => Array.from({ length: seg }, (_, i) => { const a = (i / seg) * Math.PI * 2; return [x, Math.cos(a) * r, Math.sin(a) * r]; })), { deg, caps });
/** Tube of radius r (number or per point) along points. */
export function tube(pts, r, seg = 8, deg = 60) {
  const V = pts.map((p) => new THREE.Vector3(...p)), rings = [], u = new THREE.Vector3(), w = new THREE.Vector3(), t = new THREE.Vector3();
  V.forEach((p, k) => {
    t.copy(V[Math.min(k + 1, V.length - 1)]).sub(V[Math.max(k - 1, 0)]).normalize();
    if (!k) u.set(0, 1, 0); if (Math.abs(u.dot(t)) > 0.95) u.set(1, 0, 0);
    u.addScaledVector(t, -u.dot(t)).normalize(); w.crossVectors(t, u);
    const R = Array.isArray(r) ? r[k] : r;
    rings.push(Array.from({ length: seg }, (_, i) => { const a = (i / seg) * Math.PI * 2, c = Math.cos(a) * R, s = Math.sin(a) * R; return [p.x + u.x * c + w.x * s, p.y + u.y * c + w.y * s, p.z + u.z * c + w.z * s]; }));
  });
  return loft(rings, { deg });
}
/** Box w × h × l around the origin with edge radius r. div = inner divisions per axis (needed when it is cut later). */
export function rbox(w, h, l, r = 0, div = [1, 1, 1], seg = 1) {
  const H = [w / 2, h / 2, l / 2], o = part(), lines = H.map((v, a) => {
    const q = []; if (r) for (let i = 0; i < seg; i++) q.push(-v + r * (1 - Math.tan((Math.PI / 4) * (1 - i / seg))));
    for (let i = 0; i <= div[a]; i++) q.push(mix(-v + r, v - r, i / div[a]));
    if (r) for (let i = seg - 1; i >= 0; i--) q.push(v - r * (1 - Math.tan((Math.PI / 4) * (1 - i / seg))));
    return q;
  });
  for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
    const U = lines[(ax + 1) % 3], W = lines[(ax + 2) % 3], s = o.a.length;
    for (const a of U) for (const b of W) {
      const q = [0, 0, 0]; q[ax] = sg * H[ax]; q[(ax + 1) % 3] = a; q[(ax + 2) % 3] = b;
      let n = [0, 0, 0], c = q;
      if (r) { c = q.map((v, i) => Math.max(-H[i] + r, Math.min(H[i] - r, v))); n = q.map((v, i) => v - c[i]); } else n[ax] = sg;
      const L = Math.hypot(...n) || 1; n = n.map((v) => v / L);
      o.p.push(...(r ? c.map((v, i) => v + n[i] * r) : q)); o.n.push(...n); o.a.push(1); o.k.push(0);
    }
    const nb = W.length;
    for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < nb - 1; j++) { const a = s + i * nb + j, b = a + nb; if (sg > 0) o.i.push(a, b, b + 1, a, b + 1, a + 1); else o.i.push(a, b + 1, b, a, a + 1, b + 1); }
  }
  return o;
}

const M = new THREE.Matrix4(), M3 = new THREE.Matrix3(), Q = new THREE.Quaternion(), EU = new THREE.Euler(), v3 = new THREE.Vector3(), S3 = new THREE.Vector3();
export function move(m, at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  M.compose(new THREE.Vector3(...at), Q.setFromEuler(EU.set(...rot)), S3.set(...scale)); M3.getNormalMatrix(M);
  const o = { ...m, p: m.p.slice(), n: m.n.slice() };
  for (let i = 0; i < o.p.length; i += 3) {
    v3.set(o.p[i], o.p[i + 1], o.p[i + 2]).applyMatrix4(M).toArray(o.p, i);
    v3.set(o.n[i], o.n[i + 1], o.n[i + 2]).applyMatrix3(M3).normalize().toArray(o.n, i);
  }
  return o;
}

const col = new THREE.Color();
/** Collects parts with their look into one BufferGeometry, so a whole car needs one or two draw calls. */
export class Builder {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.mat = []; this.uv = []; this.whl = []; this.idx = []; }
  /** look: {c: hex, rough, metal, paint 0..1 (takes the car colour + clearcoat), light: lamp id, uv: (x,y,z) → [u,v], wheel: [y, z] spin centre, both: also the mirrored copy, ao} */
  add(m, { c = 0xffffff, rough = 0.5, metal = 0, paint = 0, light = 0, uv, wheel, both = false, ao = 1 } = {}) {
    if (both) { this.add(m, { c, rough, metal, paint, light, uv, wheel, ao }); m = mirror(m); }
    const b = this.pos.length / 3; col.set(c);
    for (let i = 0, k = 0; i < m.p.length; i += 3, k++) {
      this.pos.push(m.p[i], m.p[i + 1], m.p[i + 2]); this.nor.push(m.n[i], m.n[i + 1], m.n[i + 2]);
      this.col.push(col.r, col.g, col.b, m.a[k] * ao); this.mat.push(rough, metal, paint, light);
      const t = uv ? uv(m.p[i], m.p[i + 1], m.p[i + 2]) : [0.002, 0.998]; this.uv.push(t[0], t[1]);
      this.whl.push(wheel ? wheel[0] : 0, wheel ? wheel[1] : 0, wheel ? 1 : 0);
    }
    for (const i of m.i) this.idx.push(i + b);
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
    A('position', this.pos, 3); A('normal', this.nor, 3); A('aCol', this.col, 4); A('aMat', this.mat, 4); A('uv', this.uv, 2);
    if (this.whl.some((v) => v)) A('aWhl', this.whl, 3);
    g.setIndex(this.idx); g.computeBoundingSphere(); return g;
  }
}
