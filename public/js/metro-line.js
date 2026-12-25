// Metro alignments from the real OSM tracks: smooth centreline, rail height over flyovers, pier positions. Pure data, no three.js.
export const DU = 4;                 // sample spacing along a line, metres
export const TRACK = 2.35;           // track centre from the line centre
const GRADE = 0.045, CUT = 1100;     // steepest slope; lines are dropped where they are further than CUT from the Corniche
const DECK = 9.5;                    // normal rail deck height above ground
const OVER = 6.9;                    // track bed above a flyover's road: 5 m of clearance and the depth of the deck
const HALF_DECK = 4.8, HALF_STATION = 12.8;

// Track ids per line: [a, b] are the two directions, drawn separately in OSM.
const LINES = [
  { name: 'red', parts: [[1263171125, 1263171126], [1263171123, 1263171124], [206373167, 700726320]] },
  { name: 'red-north', parts: [[206379003, 700726318]] },
  { name: 'green-west', parts: [[172959501, 700729036]] },
  { name: 'green-east', parts: [[172959794, 700729034]] },
];

function nearestOn(p, x, z) {
  let bx = x, bz = z, bd = Infinity;
  for (let i = 2; i < p.length; i += 2) {
    const ax = p[i - 2], az = p[i - 1], dx = p[i] - ax, dz = p[i + 1] - az, l = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)), qx = ax + dx * t, qz = az + dz * t, q = (qx - x) ** 2 + (qz - z) ** 2;
    if (q < bd) { bd = q; bx = qx; bz = qz; }
  }
  return [bx, bz, Math.sqrt(bd)];
}
/** Points every `step` metres on a flat polyline. */
function resample(p, step) {
  const out = []; let carry = 0;
  for (let i = 2; i < p.length; i += 2) {
    const dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], l = Math.hypot(dx, dz);
    let t = carry; for (; t < l; t += step) out.push(p[i - 2] + (dx * t) / l, p[i - 1] + (dz * t) / l);
    carry = t - l;
  }
  return out;
}
function gauss(A, sigma) {
  const k = Math.ceil((sigma * 2.5) / DU), w = []; let sum = 0;
  for (let j = -k; j <= k; j++) { const v = Math.exp(-0.5 * ((j * DU) / sigma) ** 2); w.push(v); sum += v; }
  const n = A.length, out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let v = 0;
    // Mirror through the end points, so straight ends stay straight.
    for (let j = -k; j <= k; j++) { const q = i + j; v += w[j + k] * (q < 0 ? 2 * A[0] - A[Math.min(n - 1, -q)] : q >= n ? 2 * A[n - 1] - A[Math.max(0, 2 * n - 2 - q)] : A[q]); }
    out[i] = v / sum;
  }
  return out;
}

/** flyovers: [{hw, pts: [{x, z, top, g}]}] from signs-layout.js, the bridges as they are really built. paved(s, side): |d| where the drawn road ends, exit ramps included (ctx.road.paved). */
export function createLines(route, data, flyovers, paved = (s) => route.edges(s).wallOut + 0.6) {
  const byId = new Map(data.metro.tracks.map((t) => [t.id, t.pts]));
  const rev = (p) => { const o = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; };
  const side = roadIndex(data.env.roads);
  const lines = [];
  for (const def of LINES) {
    // Join the parts end to end, on the middle between the two directions.
    let mid = [];
    for (const [a, b] of def.parts) {
      const A = byId.get(a), B = byId.get(b);
      if (!A || !B) continue;
      let m = [];
      for (let i = 0; i < A.length; i += 2) { const [x, z, q] = nearestOn(B, A[i], A[i + 1]); m.push(...(q < 14 ? [(A[i] + x) / 2, (A[i + 1] + z) / 2] : [A[i], A[i + 1]])); }
      if (mid.length) {
        const d = (i, j) => Math.hypot(mid[i] - m[j], mid[i + 1] - m[j + 1]), e = mid.length - 2, f = m.length - 2;
        const best = Math.min(d(0, 0), d(0, f), d(e, 0), d(e, f));
        if (best === d(0, 0) || best === d(0, f)) mid = rev(mid);
        if (best === d(0, f) || best === d(e, f)) m = rev(m);
        m = m.slice(2);
      }
      mid.push(...m);
    }
    if (mid.length < 4) continue;
    if (route.project(mid[0], mid[1]).s > route.project(mid[mid.length - 2], mid[mid.length - 1]).s) mid = rev(mid);   // u grows with s
    let P = resample(mid, DU);
    // Keep the longest stretch that is close to the Corniche.
    let from = 0, best = [0, 0];
    const far = (i) => { const p = route.project(P[i], P[i + 1]), q = route.at(p.s); return Math.hypot(P[i] - q.x, P[i + 1] - q.z) > CUT; };
    for (let i = 0; i <= P.length; i += 2) if (i === P.length || far(i)) { if (i - from > best[1] - best[0]) best = [from, i]; from = i + 2; }
    P = P.slice(...best);
    lines.push(finish(def.name, P, route, side, flyovers, paved));
  }
  return lines;
}

function finish(name, P, route, side, flyovers, paved) {
  const n = P.length / 2;
  let X = gauss(Float64Array.from({ length: n }, (_, i) => P[i * 2]), 24), Z = gauss(Float64Array.from({ length: n }, (_, i) => P[i * 2 + 1]), 24);
  const S = new Float64Array(n), D = new Float64Array(n), f = {}, e = {};
  const project = () => { for (let i = 0; i < n; i++) { const p = route.project(X[i], Z[i], i ? S[i - 1] : undefined); S[i] = p.s; D[i] = p.d; } };
  project();
  const stations = [];
  for (const st of route.stations) {
    route.pos(st.s, st.d, 0, f); const x = f.x, z = f.z;
    let b = 0, bd = Infinity; for (let i = 0; i < n; i++) { const q = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (q < bd) { bd = q; b = i; } }
    if (bd < 40 * 40) stations.push({ ...st, i: b, u: b * DU });
  }
  stations.sort((a, b) => a.i - b.i);
  const nearStation = (i, r) => stations.some((q) => Math.abs(q.i - i) * DU < r);

  // Where the line runs beside the Corniche, push it out so nothing overhangs the road. Real crossings (steep change of d) stay as they are.
  const cross = new Uint8Array(n);
  for (let i = 1; i < n; i++) if (D[i] * D[i - 1] < 0) for (const k of [-1, 1]) for (let j = i; j > 0 && j < n - 1 && Math.abs(D[j]) < 60 && Math.abs(D[j + 1] - D[j - 1]) > 0.1 * 2 * DU; j += k) cross[j] = 1;
  const need = new Float64Array(n);
  for (let i = 0; i < n; i++) if (!cross[i]) {
    const st = nearStation(i, 68), beside = Math.abs(D[i]) < 80 ? paved(S[i], Math.sign(D[i])) + (st ? 11.4 : 2.6) : 0;      // room for the piers or the forecourt next to an exit ramp
    need[i] = Math.max(0, route.edges(S[i], e).wallOut + 3 + (st ? HALF_STATION : HALF_DECK) - Math.abs(D[i]), beside - Math.abs(D[i]));
  }
  const wide = new Float64Array(n), r = 15;
  for (let i = 0; i < n; i++) for (let j = Math.max(0, i - r); j <= Math.min(n - 1, i + r); j++) if (need[j] > wide[i]) wide[i] = need[j];
  const push = gauss(wide, 24);
  for (let i = 0; i < n; i++) if (push[i] > 0.01) { route.at(S[i], f); const k = Math.sign(D[i]) * push[i]; X[i] += f.nx * k; Z[i] += f.nz * k; }
  project();

  // Rail height: ground + DECK, higher over flyovers and beside the canal bridge, then limited to GRADE and rounded.
  const gap = new Float64Array(n).fill(Infinity), top = new Float64Array(n);      // metres to the edge of the nearest flyover (negative = above it), and its height
  for (const o of flyovers) {
    const pts = o.pts.filter((p) => p.top - p.g > 0.5), xs = pts.map((p) => p.x), zs = pts.map((p) => p.z), r = o.hw + 12;
    const x0 = Math.min(...xs) - r, x1 = Math.max(...xs) + r, z0 = Math.min(...zs) - r, z1 = Math.max(...zs) + r;
    for (let i = 0; i < n; i++) if (X[i] > x0 && X[i] < x1 && Z[i] > z0 && Z[i] < z1) for (const p of pts) {
      const q = Math.hypot(p.x - X[i], p.z - Z[i]) - o.hw;
      gap[i] = Math.min(gap[i], q); if (q < 10) top[i] = Math.max(top[i], p.top);
    }
  }
  let Y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    route.at(S[i], f); const d = Math.abs(D[i]);
    Y[i] = f.g + DECK;
    if (d < 80) Y[i] = Math.max(Y[i], f.y + 6.5);
    if (gap[i] < 10) Y[i] = Math.max(Y[i], top[i] + OVER);
  }
  const limit = () => { for (let i = 1; i < n; i++) Y[i] = Math.max(Y[i], Y[i - 1] - GRADE * DU); for (let i = n - 2; i >= 0; i--) Y[i] = Math.max(Y[i], Y[i + 1] - GRADE * DU); };
  limit();
  for (const st of stations) { const a = Math.max(0, st.i - 28), b = Math.min(n - 1, st.i + 28); let m = 0; for (let i = a; i <= b; i++) m = Math.max(m, Y[i]); for (let i = a; i <= b; i++) Y[i] = m; }
  limit();
  Y = gauss(Y, 16);

  const G = new Float64Array(n), TX = new Float64Array(n), TZ = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    G[i] = route.at(S[i], f).g;
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = X[b] - X[a], dz = Z[b] - Z[a], l = Math.hypot(dx, dz); TX[i] = dx / l; TZ[i] = dz / l;
  }

  // Piers about every 32 m, never on the Corniche, a flyover, a side road or inside a station (it has its own columns).
  const piers = [];
  const onRoad = (i) => { const d = Math.abs(D[i]); return d < 80 && [-4, 0, 4].some((k) => d < Math.max(route.edges(S[i], e).wallOut + 4.4, paved(S[i] + k, Math.sign(D[i]) || 1) + 2.3)); };   // the foot has a radius of 1.7 m
  const bad = (i, roads) => onRoad(i) || gap[i] < 1.6 || nearStation(i, 57) || (roads && side(X[i], Z[i]));
  for (let i = 2; i < n;) {
    let q = -1;
    for (let k = 0; k <= 4 && q < 0; k++) if (!bad(i - k, true)) q = i - k; else if (i + k < n && !bad(i + k, true)) q = i + k;
    if (q < 0) for (let k = 0; i + k < n && q < 0; k++) if (!bad(i + k, false)) q = i + k;    // a road runs along below: accept it, but leave the Corniche and flyovers free
    if (q < 0) break;
    piers.push(q); i = q + 8;
  }

  const L = (n - 1) * DU;
  return {
    name, n, length: L, X, Y, Z, S, D, G, TX, TZ, stations, piers,
    /** World point at u metres along the line, `lat` metres to the right of it. */
    at(u, lat, out) {
      const q = Math.max(0, Math.min(L - 0.001, u)) / DU, i = Math.floor(q), t = q - i, k = 1 - t;
      out.x = X[i] * k + X[i + 1] * t - (TZ[i] * k + TZ[i + 1] * t) * lat;
      out.z = Z[i] * k + Z[i + 1] * t + (TX[i] * k + TX[i + 1] * t) * lat;
      out.y = Y[i] * k + Y[i + 1] * t;
      return out;
    },
  };
}

/** Test for "is this point on a side road": segments in a 60 m grid. */
function roadIndex(roads) {
  const grid = new Map(), C = 60, key = (a, b) => a * 100003 + b;
  for (const r of roads) if (!(r.b < 0)) for (let i = 2; i < r.p.length; i += 2) {
    const [ax, az, bx, bz] = [r.p[i - 2], r.p[i - 1], r.p[i], r.p[i + 1]], half = (r.l || 1) * 1.8 + 1.4;
    for (let a = Math.floor((Math.min(ax, bx) - half) / C); a <= Math.floor((Math.max(ax, bx) + half) / C); a++) for (let b = Math.floor((Math.min(az, bz) - half) / C); b <= Math.floor((Math.max(az, bz) + half) / C); b++) {
      const k = key(a, b); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([ax, az, bx, bz, half]);
    }
  }
  return (x, z) => (grid.get(key(Math.floor(x / C), Math.floor(z / C))) || []).some(([ax, az, bx, bz, half]) => nearestOn([ax, az, bx, bz], x, z)[2] < half);
}
