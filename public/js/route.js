// La Corniche en une courbe. Tout le jeu est placé en coordonnées de route (s, d, h) :
//   s = mètres le long du terre-plein, du Plateau (0) aux Mamelles (route.length)
//   d = mètres à DROITE du sens des s croissants. d > 0 : chaussée vers les Mamelles, côté ville ; d < 0 : vers le Plateau, côté océan.
//   h = mètres au-dessus de la chaussée (pos) ou du sol naturel (groundPos)
// Monde : x est, y haut, z sud, en mètres. On roule à droite.
// Aux ronds-points le terre-plein s'élargit en îlot : median(s) varie, les deux chaussées contournent l'îlot.
import { clamp, lerp, smooth } from './core.js';

export const LANE = 3.65;        // lane width
export const MEDIAN = 3.2;       // demi-largeur courante du terre-plein (bordure) ; route.median(s) donne la vraie
export const INNER = 0.6;        // bordure du terre-plein -> ligne de rive
export const OUTER = 2.2;        // bande de stationnement, jusqu'à la bordure du trottoir
export const WALK = 2.0;         // trottoir
const TIGHT = 1.3;               // la bande de stationnement perd cette largeur aux ronds-points
export const STEP = 10;          // sample spacing
export const FINISH = 620;       // l'arrivée est jugée à cette distance du bout : au-delà il n'y a plus de décor, la voiture s'arrête avant de le voir

/** Grille de hauteur du terrain (relief.json), interpolée. */
function reliefOf(r) {
  if (!r) return () => 0;
  const { x0, z0, step, nx, nz, h } = r;
  return (x, z) => { const a = clamp((x - x0) / step, 0, nx - 1.001), b = clamp((z - z0) / step, 0, nz - 1.001), i = a | 0, j = b | 0, k = j * nx + i, u = a - i, v = b - j; return lerp(lerp(h[k], h[k + 1], u), lerp(h[k + nx], h[k + nx + 1], u), v) / 10; };
}

export function createRoute(json, reliefData) {
  const relief = reliefOf(reliefData);
  const { x, z, y, g, lanes, kind } = json;
  const N = x.length, length = (N - 1) * STEP;
  const hx = new Float64Array(N), hz = new Float64Array(N), curv = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1), dx = x[b] - x[a], dz = z[b] - z[a], l = Math.hypot(dx, dz);
    hx[i] = dx / l; hz[i] = dz / l;
  }
  for (let i = 1; i < N - 1; i++) curv[i] = (hx[i - 1] * hz[i + 1] - hz[i - 1] * hx[i + 1]) / (2 * STEP); // > 0 bends right (northbound)
  // Lane count changes over a 120 m taper, so the road edge never jumps.
  const width = new Float64Array(N);
  for (let i = 0; i < N; i++) { let sum = 0, c = 0; for (let k = -6; k <= 6; k++) { const j = i + k; if (j >= 0 && j < N) { sum += lanes[j]; c++; } } width[i] = (sum / c) * LANE; }

  // Catmull-Rom for x,z,y: smooth at 60 fps even at 300 km/h.
  const cr = (A, i, t) => {
    const p0 = A[Math.max(0, i - 1)], p1 = A[i], p2 = A[Math.min(N - 1, i + 1)], p3 = A[Math.min(N - 1, i + 2)];
    return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  };
  // Ronds-points : élargissement en cosinus, tabulé tous les mètres (valeur, pente, courbure, part 0..1).
  const rounds = (json.rounds ?? []).map((q) => { const add = q.r - MEDIAN; return { ...q, add, half: 26 + 1.6 * add }; }), M = Math.ceil(length) + 2;
  const wideT = new Float32Array(M), slopeT = new Float32Array(M), bendT = new Float32Array(M), tightT = new Float32Array(M);
  for (const q of rounds) for (let i = Math.max(0, Math.ceil(q.s - q.half)); i <= Math.min(M - 1, q.s + q.half); i++) {
    const w = Math.PI / q.half, a = (i - q.s) * w;
    wideT[i] = q.add * 0.5 * (1 + Math.cos(a)); slopeT[i] = -q.add * 0.5 * w * Math.sin(a); bendT[i] = -q.add * 0.5 * w * w * Math.cos(a); tightT[i] = smooth(0, 0.55, 0.5 * (1 + Math.cos(a)));
  }
  const tab = (T, s) => { const f = clamp(s, 0, length), i = f | 0; return T[i] + (T[i + 1] - T[i]) * (f - i); };
  // Zones à 40 : 90 m autour de chaque rond-point ; deux zones proches n'en font qu'une.
  const slow = [];
  for (const q of rounds) { const z = slow[slow.length - 1]; if (z && q.s - 90 - z.b < 120) z.b = q.s + 90; else slow.push({ a: q.s - 90, b: q.s + 90 }); }

  const loc = (s) => { const f = clamp(s, 0, length) / STEP, i = Math.min(N - 2, Math.floor(f)); return [i, f - i]; };
  const tmp = {}, tmp2 = {}, tmp3 = {};
  const R = {
    ...json, curv, length, N, LANE, MEDIAN, INNER, OUTER, WALK, STEP, FINISH, rounds, slowZones: slow,
    /** Frame at s: {wide (élargissement du terre-plein), x,y,z, g (ground y), tx,tz (northbound unit tangent), nx,nz (right unit), heading, curv, grade, lanes, w, kind}. kind: 0 road, 1 bridge, 2 underpass */
    at(s, o = {}) {
      const [i, t] = loc(s);
      o.s = s;
      const over = s < 0 ? s : s > length ? s - length : 0;
      let tx = lerp(hx[i], hx[i + 1], t), tz = lerp(hz[i], hz[i + 1], t); const l = Math.hypot(tx, tz); tx /= l; tz /= l;
      o.x = cr(x, i, t) + tx * over; o.z = cr(z, i, t) + tz * over; o.y = cr(y, i, t);
      o.tx = tx; o.tz = tz; o.nx = -tz; o.nz = tx;
      o.heading = Math.atan2(tx, tz);          // mesh.rotation.y for a model whose nose points to +z
      o.curv = lerp(curv[i], curv[i + 1], t);
      o.grade = (y[i + 1] - y[i]) / STEP;
      o.g = lerp(g[i], g[i + 1], t);
      o.lanes = lanes[t < 0.5 ? i : i + 1]; o.w = lerp(width[i], width[i + 1], t);
      o.kind = kind[t < 0.5 ? i : i + 1];
      o.wide = tab(wideT, s);
      return o;
    },
    /** World position on the road surface plane. out needs x,y,z (Vector3 is fine). */
    pos(s, d, h, out) { const f = R.at(s, tmp); out.x = f.x + f.nx * d; out.z = f.z + f.nz * d; out.y = f.y + h; return out; },
    /** World position above natural ground (ignores bridge ramps and underpasses). */
    groundPos(s, d, h, out) { const f = R.at(s, tmp); out.x = f.x + f.nx * d; out.z = f.z + f.nz * d; out.y = R.groundAt(s, d, f) + h; return out; },
    relief,
    /** Demi-largeur du terre-plein ou de l'îlot : la bordure que les voitures peuvent toucher. */
    median(s) { return MEDIAN + tab(wideT, s); },
    /** Écart des voies aux ronds-points par rapport à la section courante, sa pente et sa courbure par mètre de s. */
    bulge(s) { return tab(wideT, s); },
    bulgeSlope(s) { return tab(slopeT, s); },
    bulgeBend(s) { return tab(bendT, s); },
    /** Le rond-point à moins de `reach` mètres, ou null. */
    roundAt(s, reach = 40) { for (const q of rounds) if (Math.abs(s - q.s) < reach) return q; return null; },
    /** Hauteur du sol : celle de la route près d'elle, puis le vrai relief. f : résultat de at(s), facultatif. */
    groundAt(s, d, f = R.at(s, tmp3)) { const e = MEDIAN + f.wide + INNER + f.w + OUTER + WALK - 0.6, t = smooth(e + 3, e + 48, Math.abs(d)); return t ? lerp(f.g, Math.max(1.2, relief(f.x + f.nx * d, f.z + f.nz * d)), t) : f.g; },
    /** Nearest road coordinate of a world point. Pass a hint s for speed (searches ±400 m), or none for a full search. */
    project(px, pz, hint) {
      let a = 0, b = N - 1, st = hint === undefined ? 8 : 1;
      if (hint !== undefined) { a = clamp(Math.floor(hint / STEP) - 40, 0, N - 1); b = clamp(a + 80, 0, N - 1); }
      let best = 0, bd = Infinity;
      for (let i = a; i <= b; i += st) { const q = (x[i] - px) ** 2 + (z[i] - pz) ** 2; if (q < bd) { bd = q; best = i; } }
      if (st > 1) for (let i = Math.max(0, best - st); i <= Math.min(N - 1, best + st); i++) { const q = (x[i] - px) ** 2 + (z[i] - pz) ** 2; if (q < bd) { bd = q; best = i; } }
      const along = (px - x[best]) * hx[best] + (pz - z[best]) * hz[best];
      return { s: clamp(best * STEP + along, 0, length), d: (px - x[best]) * -hz[best] + (pz - z[best]) * hx[best] };
    },
    /** |d| des lignes de rive (inner, outer), des bordures que les voitures touchent (wallIn, wallOut) et du bord extérieur du trottoir (paved). */
    edges(s, o = {}) {
      const w = R.at(s, tmp2).w, m = MEDIAN + tmp2.wide;
      o.inner = m + INNER; o.outer = o.inner + w; o.wallIn = m; o.wallOut = o.outer + OUTER - TIGHT * tab(tightT, s); o.paved = o.wallOut + WALK; return o;
    },
    /** Centre d of a lane. lane 0 is the fast lane beside the median, dir +1 north / -1 south. */
    laneD(s, lane, dir) { return dir * (MEDIAN + tab(wideT, s) + INNER + (lane + 0.5) * LANE); },
    laneCount(s) { return lanes[clamp(Math.round(s / STEP), 0, N - 1)]; },
    /** Limite en km/h : 70 puis 60 (OpenStreetMap), 40 autour des ronds-points. */
    limit(s) { for (const z of slow) if (s > z.a && s < z.b) return 40; return s < 9600 ? 70 : 60; },
    /** Last passed district for a position (dir aware), and the next one. */
    district(s, dir = 1) {
      const D = json.districts; let i = 0;
      while (i < D.length - 1 && D[i + 1].s <= s) i++;
      const next = dir > 0 ? D[i + 1] : D[i].s < s ? D[i] : D[i - 1];
      return { index: i, here: D[i], next: next && next !== D[i] ? next : dir < 0 ? D[i - 1] : next };
    },
  };
  return R;
}
