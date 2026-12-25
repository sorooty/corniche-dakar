// The traffic of Dakar as models. Every type is a function (lod) → Builder; lod 0 is near (3–6k triangles), lod 1 is far (< 500).
// Side profiles are [z, y] polygons in metres, nose = +z, ground = 0. Cars are smooth implicit bodies, buses and trucks are cut boxes.
import { poly, smax, smin, ramp, iso, Skin, hem, push, split, join, mirror, facets, loft, lathe, tube, rbox, move, Builder } from './vehicles-geo.js';
import { LAMP, ART, lay } from './vehicles-mat.js';

const GLASS = { c: 0x4c5459, rough: 0.06, metal: 1 }, BLACK = { c: 0x0c0d0e, rough: 0.7 }, TRIM = { c: 0x1b1d1f, rough: 0.45, metal: 0.2 }, CHROME = { c: 0xc9ccd0, rough: 0.18, metal: 1 };
const GREY = { c: 0x6f7478, rough: 0.5, metal: 0.5 }, PAINT = { paint: 1, rough: 0.36, metal: 0.1 }, RUBBER = { c: 0x131314, rough: 0.88 };
const HEAD = { c: 0xf3f7ff, rough: 0.12, light: LAMP.head }, TAIL = { c: 0xe0120a, rough: 0.2, light: LAMP.tail }, STOP = { ...TAIL, light: LAMP.brake }, AMBER = { c: 0xff8412, rough: 0.25 }, LENS = { c: 0x7f868c, rough: 0.12, metal: 0.9 };
const OLD = { c: 0xf3ede1, paint: 0.88, rough: 0.6, metal: 0.05 };           // sun-bleached paint, half as shiny
const STEEL = { c: 0x8b8d8d, rough: 0.55, metal: 0.45 }, SKIN = { c: 0x4a2c1c, rough: 0.75 };
const fixed = (over) => ({ rough: 0.36, metal: 0.05, ...over });         // painted, but always the same colour
const blink = (g) => ({ ...AMBER, light: g > 0 ? LAMP.left : LAMP.right });

/** Half planes of a convex [u, v] polygon, moved inwards. */
function planes(pts, inset) {
  let area = 0; pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; });
  const w = Math.sign(area);
  return pts.map((a, i) => { const b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = ((b[1] - a[1]) / l) * w, ny = (-(b[0] - a[0]) / l) * w, d = nx * a[0] + ny * a[1] - inset; return (u, v) => nx * u + ny * v - d; });
}
const range = (get, a, b) => [(x, y, z) => a - get(x, y, z), (x, y, z) => get(x, y, z) - b];
const X = (x) => Math.abs(x), Y = (x, y) => y, Z = (x, y, z) => z;
/** Regions seen from one side: side(z0, z1, y0, y1, minX), front(x0, x1, y0, y1, minZ), back(x0, x1, y0, y1, maxZ). */
const side = (z0, z1, y0, y1, x0) => [(x) => x0 - X(x), ...range(Z, z0, z1), ...range(Y, y0, y1)];
const across = (x0, x1, y0, y1) => [...(x0 > 0 ? [(x) => x0 - X(x)] : []), (x) => X(x) - x1, ...range(Y, y0, y1)];
const front = (x0, x1, y0, y1, z) => [(a, b, c) => z - c, ...across(x0, x1, y0, y1)];
const back = (x0, x1, y0, y1, z) => [(a, b, c) => c - z, ...across(x0, x1, y0, y1)];

/** Pairs of wheels at the given axles; the shader spins them. */
function wheels(B, lod, axles, x, r, w, rim = { c: 0x9ea2a6, rough: 0.28, metal: 0.9 }, twin = false) {
  for (const z of axles) for (const g of [1, -1]) {
    const W = twin && z < 0 ? w * 2 : w, at = [g * (x - (W - w) / 2), r, z], h = W / 2, put = (m, l) => B.add(move(g > 0 ? m : mirror(m), at), { ...l, wheel: [r, z] });
    if (lod) { put(lathe([[-h, r], [h, r], [h, r * 0.7]], 7, 30), RUBBER); put(lathe([[h, r * 0.7], [h - 0.02, 0.001]], 7), rim); continue; }
    put(lathe([[-h * 0.9, r * 0.76], [-h, r * 0.88], [-h * 0.8, r], [h * 0.8, r], [h, r * 0.88], [h * 0.92, r * 0.75]], 18, 40), RUBBER);
    if (rim !== STEEL) put(lathe([[h * 0.92, r * 0.755], [h * 0.9, r * 0.71], [h * 0.35, r * 0.66], [h * 0.3, 0.001]], 20, 25), { ...TRIM, c: 0x0d0e0f });
    if (rim === STEEL) {      // plain pressed steel wheel
      put(lathe([[h * 0.92, r * 0.755], [h * 0.8, r * 0.7], [h * 0.5, r * 0.6], [h * 0.62, r * 0.36], [h * 0.9, r * 0.3], [h * 0.94, 0.001]], 16, 25), rim); continue;
    }
    const n = twin ? 8 : 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), ring = (R, k, X0) => [[X0 - 0.03, -k], [X0, -k * 0.6], [X0, k * 0.6], [X0 - 0.03, k]].map(([q, u]) => [q, c * R - s * u, s * R + c * u]);
      put(loft([ring(r * 0.12, r * 0.13, h * 0.78), ring(r * 0.71, r * (twin ? 0.12 : 0.15), h * 0.9)], { caps: false, deg: 20 }), rim);
    }
    put(lathe([[h * 0.72, r * 0.2], [h * 0.84, r * 0.16], [h * 0.86, 0.001]], 8), rim);
  }
}
const plateLook = { rough: 0.45, light: -1 };
function plates(B, zf, yf, zr, yr, w = 0.5) {
  const h = w * 0.21;
  if (yf) B.add(move(rbox(w, h, 0.012), [0, yf, zf]), { ...plateLook, uv: lay(ART.plate, 'front', [0, yf, 0], w, h) });
  B.add(move(rbox(w, h, 0.012), [0, yr, zr]), { ...plateLook, uv: lay(ART.plate, 'back', [0, yr, 0], w, h) });
}
/** Flat sign with a piece of the atlas. */
function sign(B, rect, facing, [x, y, z], w, h, look = {}) {
  const a = w / 2, b = h / 2, P = { left: [[0, -b, a], [0, -b, -a], [0, b, -a], [0, b, a]], right: [[0, -b, -a], [0, -b, a], [0, b, a], [0, b, -a]], front: [[-a, -b, 0], [a, -b, 0], [a, b, 0], [-a, b, 0]], back: [[a, -b, 0], [-a, -b, 0], [-a, b, 0], [a, b, 0]] }[facing];
  B.add(facets(P.map((p) => [p[0] + x, p[1] + y, p[2] + z]), [[0, 1, 2, 3]]), { rough: 0.45, uv: lay(rect, facing, [x, y, z], w, h), ...look });
}
const bothSides = (B, rect, [x, y, z], w, h) => { sign(B, rect, 'left', [x, y, z], w, h); sign(B, rect, 'right', [-x, y, z], w, h); };

/** A car: q.body and q.cab are side profiles, the rest are sizes and the position of lamps and doors. */
function car(q, lod) {
  const B = new Builder(), near = !lod, w = q.W / 2, zf = q.L / 2, r = q.r ?? 0.09, belt = q.belt;
  const bodyP = poly(q.body, r), cabP = poly(q.cab, q.rc ?? 0.12), roofTop = Math.max(...q.cab.map((p) => p[1])), tum = q.tumble ?? 0.42, bow = q.bow ?? 0.16;
  const wide = (y, z) => w - (q.taperF ?? 0.1) * ramp(zf - 1.1, zf, z) - (q.taperR ?? 0.07) * ramp(-zf + 0.9, -zf, z) - 0.5 * Math.max(0, 0.45 - y) ** 2 - 0.12 * Math.max(0, y - 0.7)
    - (q.crease ?? 0.03) * Math.exp(-(((y - 0.52) / 0.12) ** 2)) * ramp(q.ax[0] - 0.35, q.ax[0] - 0.6, z) * ramp(q.ax[1] + 0.35, q.ax[1] + 0.6, z);
  const cabW = (y) => (q.cabW ?? w - 0.09) - tum * (y - belt);
  const bodyF = (x, y, z) => smax(bodyP(z + Math.sign(z) * bow * (x / w) ** 2.5 * ramp(0.4, zf, Math.abs(z)), y + 0.05 * (x / w) ** 2), x - wide(y, z), r * 1.1);
  const cabF = (x, y, z) => smax(cabP(z + 0.14 * x * x * ramp(0, 0.6, z), y + 0.07 * x * x), x - Math.min(cabW(y), wide(y, z) - 0.015), q.rs ?? 0.09);
  const s = new Skin(iso((x, y, z) => smin(bodyF(x, y, z), cabF(x, y, z), 0.04), { x: w + 0.1, y0: 0.1, y1: q.H + 0.12, z0: -zf - 0.15, z1: zf + 0.15 }, near ? [0.15, 0.115, 0.21] : [0.42, 0.36, 0.7]));
  const add = (m, look) => B.add(m, { ...look, both: true }), paint = q.paint ?? PAINT, mid = (q.cab[1][0] + q.cab[q.cab.length - 2][0]) / 2, deck = Math.max(...q.body.filter((p) => p[0] < 0).map((p) => p[1]));
  /** Slightly sunk panel: glass, lamp or grille. */
  const pit = (m, look, d = 0.02) => { if (near) { add(hem(m, d), BLACK); m = push(m, -d * 0.7); } add(m, look); };

  if (near) for (const z of q.ax) {
    const R = q.rw + 0.055, hole = s.take((x, y, c) => Math.hypot(c - z, y - q.rw) - R, (x) => w - 0.2 - x, (x, y) => y - belt + 0.02);
    add(hem(hole, 0.2, [-1, 0, 0]), BLACK); add(move(rbox(0.02, R * 1.3, 2 * R), [w - 0.32, q.rw + 0.15, z]), BLACK);
  }
  if (near) for (const z of q.pillars ?? []) add(s.take(...side(z - 0.035, z + 0.035, belt + 0.03, roofTop - 0.1, 0.3)), TRIM);
  // Glass: side windows follow the roof line, windscreen and rear window lie between the pillars.
  const sp = (x, y) => x - cabW(y);
  pit(s.take((x, y) => -0.13 - sp(x, y), (x, y) => belt + 0.035 - y, ...planes(q.cab, q.inset ?? 0.085).map((f) => (x, y, z) => f(z, y))), GLASS, 0.012);
  const pane = (sg, y0) => pit(s.take((x, y, z) => sg * (mid - z), (x, y) => sp(x, y) + 0.085, (x, y) => y0 - y, (x, y) => y - (roofTop - 0.075 - 0.07 * x * x)), GLASS, 0.012);
  pane(1, belt + 0.03); pane(-1, deck + 0.035);

  const zl = zf - 0.55;
  for (const [x0, x1, y0, y1] of q.head) { if (near) { const h = (y1 - y0) * 0.45; pit(s.take(...front(x0 + 0.03, x1, y1 - h, y1, zl)), HEAD); pit(s.take(...front(x0, x1, y0, y1 - h, zl)), LENS); } else pit(s.take(...front(x0, x1, y0, y1, zl)), HEAD); }
  if (q.grille) pit(s.take(...front(0, ...q.grille, zl)), q.grilleLook ?? BLACK, 0.03);
  if (near && q.intake) pit(s.take(...front(0, ...q.intake, zl)), BLACK, 0.03);
  for (const t of q.tail) pit(s.take(...back(...t, -zl)), TAIL);
  if (near) { const lo = q.cladding ?? 0.27, seam = (q.plateR ?? 0.72) - 0.13; add(s.take(...back(0, w - 0.16, lo, lo + 0.15, -zl)), TRIM); add(s.take(...back(0, w - 0.1, seam - 0.007, seam + 0.007, -zl)), BLACK); }
  if (near) {
    const F = q.blinkF ?? [w - 0.34, w - 0.14, q.head[0][2] - 0.045, q.head[0][2] - 0.012];
    for (const m of [s.take(...front(...F, zl)), s.take(...back(w - 0.36, w - 0.12, q.tail[0][2] - 0.05, q.tail[0][2] - 0.012, -zl))]) { B.add(m, blink(1)); B.add(mirror(m), blink(-1)); }
    for (const z of q.doors) add(s.take(...side(z - 0.006, z + 0.006, 0.26, belt + 0.03, w - 0.25)), BLACK);
    for (const z of q.doors.slice(1)) add(move(rbox(0.02, 0.022, 0.15, 0.008), [wide(belt - 0.1, z + 0.14) - 0.002, belt - 0.1, z + 0.14]), q.handles ?? paint);
    add(move(rbox(0.17, 0.12, 0.09, 0.035), [w + 0.02, belt + 0.075, q.cab[0][0] - 0.42]), paint);
    B.add(move(rbox(q.W - 0.3, 0.14, q.L - 0.9), [0, (q.cladding ?? 0.27) + 0.02, 0]), BLACK);
    B.add(move(rbox(q.W * 0.35, 0.02, 0.03), [0, q.cab[q.cab.length - 3][1] - 0.035, q.cab[q.cab.length - 3][0] - 0.03]), STOP);
  }
  q.livery?.(s, B, { add, near, w });
  add(s.take((x, y) => y - (q.cladding ?? 0.27)), { ...BLACK, rough: 0.55 });
  add(s.m, paint);
  plates(B, zf + 0.012, q.plateF ?? 0.42, -zf - 0.012, q.plateR ?? 0.72);
  wheels(B, lod, q.ax, w - q.tw / 2 - 0.02, q.rw, q.tw, q.rim);
  q.extra?.(B, lod);
  return B;
}

/** Roof rack: rails, bars and feet. y = roof, w = width, h = height of the rails. */
function rack(B, lod, y, w, z1, z0, h) {
  if (lod) return;
  const x = w / 2, bar = (p) => B.add(tube(p, 0.016, 4), GREY), n = Math.max(1, Math.round((z1 - z0) / 0.8));
  bar([[-x, y + h, z1], [x, y + h, z1]]); bar([[-x, y + h, z0], [x, y + h, z0]]);
  for (const g of [1, -1]) { bar([[g * x, y + h, z1], [g * x, y + h, z0]]); if (h > 0.2) bar([[g * x, y + 0.06, z1], [g * x, y + 0.06, z0]]); for (let i = 0; i <= n; i++) bar([[g * x, y - 0.03, z1 + (z0 - z1) * i / n], [g * x, y + h, z1 + (z0 - z1) * i / n]]); }
  for (let i = 1; i < n; i++) bar([[-x, y + 0.06, z1 + (z0 - z1) * i / n], [x, y + 0.06, z1 + (z0 - z1) * i / n]]);
}
const CLOTH = [0xb9a27a, 0x2f5f94, 0xa6392c, 0xd8d2c0, 0x3f7350, 0xc98a2b, 0x6b5a78];
/** n bundles, sacks, basins and rolled mats between z1 and z0, standing on y. Always the same for the same n. */
function cargo(B, lod, y, w, z1, z0, n, h) {
  if (lod) { B.add(move(rbox(w * 0.9, h, (z1 - z0) * 0.55), [0, y + h / 2, z1 + (z0 - z1) * 0.35]), { c: CLOTH[n % 7], rough: 0.95 }); B.add(move(rbox(w * 0.8, h * 0.7, (z1 - z0) * 0.4), [0, y + h * 0.35, z1 + (z0 - z1) * 0.8]), { c: CLOTH[(n + 3) % 7], rough: 0.95 }); return; }
  const l = (z1 - z0) / n;
  for (let i = 0; i < n; i++) {
    const z = z1 - (i + 0.5) * l, c = { c: CLOTH[(i * 3 + n) % 7], rough: 0.95 }, a = ((i * 37) % 11) / 11 - 0.5, H = h * (0.72 + ((i * 29) % 7) / 16), g = i % 2 ? 1 : -1;
    if (i % 4 === 3) { for (const k of [0, 1, 2]) B.add(move(lathe([[0, l * 0.3], [0.13, l * 0.42], [0.15, l * 0.42], [0.02, l * 0.28]], 12, 40, true), [g * w * 0.2, y + 0.02 + k * 0.07, z], [0, 0, Math.PI / 2]), { c: [0x2a7f9e, 0xc23b2a, 0xd9b23a][k], rough: 0.4 }); B.add(move(rbox(w * 0.4, H * 0.8, l * 0.8, 0.07), [-g * w * 0.24, y + H * 0.4, z], [0, a * 0.5, 0]), c); continue; }
    if (i % 4 === 2) { for (const k of [0, 1, 2]) B.add(move(lathe([[-w * 0.44, 0.001], [-w * 0.44, 0.1], [w * 0.44, 0.1], [w * 0.44, 0.001]], 9, 40), [0, y + 0.1 + (k === 2 ? 0.16 : 0), z + (k === 2 ? 0 : k ? 0.11 : -0.11)], [0, a * 0.2, 0]), { c: CLOTH[(i + k * 2) % 7], rough: 0.95 }); continue; }
    B.add(move(rbox(w * 0.54, H, l * 0.92, 0.09), [g * w * 0.2, y + H / 2, z], [0, a * 0.5, a * 0.12]), c); B.add(move(rbox(w * 0.38, H * 0.62, l * 0.8, 0.08), [-g * w * 0.27, y + H * 0.31, z], [0, -a * 0.6, 0]), { ...c, c: CLOTH[(i * 5 + n + 2) % 7] });
  }
}
/** Apprentice on the rear step: a simple standing figure that looks ahead and holds the rack. h = height of the hand. */
function apprentice(B, lod, x, y, z, h, shirt) {
  const seg = lod ? 3 : 8, put = (pts, r, c) => B.add(tube(pts.map((p) => [p[0] + x, p[1] + y, p[2] + z]), r, seg), { c, rough: 0.9 }), pants = 0x2b3340;
  put([[0, 0.84, 0], [0, 1.1, 0], [0, 1.4, 0.03]], [0.14, 0.16, 0.13], shirt);
  if (lod) { put([[0, 0, 0], [0, 0.86, 0]], 0.12, pants); put([[0, 1.45, 0.04], [0, 1.7, 0.04]], 0.1, SKIN.c); return; }
  for (const g of [1, -1]) { put([[g * 0.08, 0.86, 0], [g * 0.1, 0.45, 0.04], [g * 0.1, 0.06, -0.02]], [0.085, 0.065, 0.05], pants); put([[g * 0.1, 0.03, -0.06], [g * 0.1, 0.03, 0.12]], 0.045, 0xd8d2c0); }
  put([[0, 1.38, 0.03], [0, 1.52, 0.04]], 0.055, SKIN.c); B.add(move(lathe([[-0.13, 0.001], [-0.11, 0.06], [-0.02, 0.098], [0.07, 0.092], [0.115, 0.001]], 10), [x, y + 1.6, z + 0.045], [0, 0, Math.PI / 2]), SKIN);
  B.add(move(lathe([[0.03, 0.102], [0.09, 0.09], [0.13, 0.001]], 10), [x, y + 1.6, z + 0.045], [0, 0, Math.PI / 2]), { c: 0xb23a28, rough: 0.9 });
  const q = Math.sign(x) || 1;      // the inner hand holds the rack, the outer one hangs in the air
  put([[-q * 0.15, 1.36, 0.03], [-q * 0.21, 1.5, 0.12]], [0.055, 0.05], shirt); put([[-q * 0.21, 1.5, 0.12], [-q * 0.17, h - y, 0.26]], [0.042, 0.034], SKIN.c);
  put([[q * 0.15, 1.36, 0.03], [q * 0.25, 1.14, -0.02]], [0.055, 0.05], shirt); put([[q * 0.25, 1.14, -0.02], [q * 0.42, 1.0, 0.1]], [0.042, 0.034], SKIN.c);
}

// ---------- cars ----------
const SEDAN = {
  L: 4.6, W: 1.78, H: 1.47, belt: 0.93, ax: [1.33, -1.33], rw: 0.325, tw: 0.21, doors: [0.98, 0.0, -0.98],
  body: [[2.3, 0.42], [2.27, 0.64], [2.05, 0.75], [1.05, 0.92], [-1.55, 1.0], [-2.2, 1.0], [-2.3, 0.86], [-2.27, 0.42], [-2.1, 0.2], [2.12, 0.2]],
  cab: [[1.3, 0.84], [0.32, 1.42], [-0.15, 1.47], [-0.75, 1.42], [-1.72, 0.96], [-1.6, 0.7], [1.2, 0.7]],
  head: [[0.48, 1.0, 0.62, 0.74]], tail: [[0.42, 1.0, 0.8, 0.93]], grille: [0.46, 0.5, 0.68], intake: [0.62, 0.26, 0.38], plateF: 0.44, plateR: 0.62,
};
const EXEC = {
  L: 5.1, W: 1.9, H: 1.48, belt: 0.95, ax: [1.55, -1.52], rw: 0.355, tw: 0.24, doors: [1.05, 0.02, -1.08], handles: CHROME,
  body: [[2.55, 0.42], [2.54, 0.74], [2.36, 0.84], [1.1, 0.97], [-1.7, 1.03], [-2.44, 1.02], [-2.55, 0.86], [-2.52, 0.42], [-2.35, 0.2], [2.36, 0.2]],
  cab: [[1.42, 0.88], [0.4, 1.43], [-0.2, 1.48], [-0.95, 1.42], [-2.0, 0.98], [-1.9, 0.7], [1.3, 0.7]],
  head: [[0.56, 1.0, 0.67, 0.8]], tail: [[0.3, 1.0, 0.82, 0.9]], grille: [0.44, 0.46, 0.78], grilleLook: { c: 0x3a3d40, rough: 0.25, metal: 1 }, intake: [0.7, 0.25, 0.36], plateF: 0.36, plateR: 0.6,
};
/** Bumpers of dark plastic or steel on the cars of the nineties. */
const bumpers = (B, lod, W, L, look = TRIM) => { for (const g of [1, -1]) B.add(move(rbox(W - 0.03, 0.17, 0.2, lod ? 0 : 0.04), [0, 0.44, g * (L / 2 - 0.09)]), look); };
const SALOON = {
  L: 4.45, W: 1.71, H: 1.41, belt: 0.92, ax: [1.32, -1.28], rw: 0.31, tw: 0.19, doors: [0.92, -0.05, -0.98], pillars: [-0.05], paint: OLD, rim: STEEL, handles: TRIM, r: 0.065, rc: 0.08, rs: 0.07, bow: 0.07, tumble: 0.36, taperF: 0.05, taperR: 0.04, crease: 0.015,
  body: [[2.2, 0.42], [2.21, 0.7], [2.12, 0.79], [1.05, 0.9], [-1.4, 0.95], [-2.13, 0.95], [-2.22, 0.84], [-2.2, 0.42], [-2.06, 0.2], [2.06, 0.2]],
  cab: [[1.16, 0.82], [0.4, 1.36], [0.05, 1.41], [-0.85, 1.38], [-1.5, 0.93], [-1.4, 0.7], [1.05, 0.7]],
  head: [[0.42, 0.76, 0.58, 0.72]], tail: [[0.46, 0.8, 0.66, 0.83]], grille: [0.38, 0.6, 0.72], plateF: 0.44, plateR: 0.62, blinkF: [0.78, 0.85, 0.6, 0.71],
  extra(B, lod) { bumpers(B, lod, 1.71, 4.45); },
};
/** Estate with a roof rack and a few bundles on it. */
const ESTATE = {
  ...SALOON, L: 4.6, H: 1.44, pillars: [-0.05, -1.02],
  body: [[2.27, 0.42], [2.28, 0.7], [2.19, 0.79], [1.05, 0.9], [-1.4, 0.95], [-2.22, 0.95], [-2.3, 0.86], [-2.28, 0.42], [-2.12, 0.2], [2.12, 0.2]],
  cab: [[1.16, 0.82], [0.4, 1.36], [0.05, 1.42], [-1.78, 1.4], [-2.2, 0.94], [-2.1, 0.7], [1.05, 0.7]], tail: [[0.62, 0.82, 0.62, 0.92]],
  extra(B, lod) { bumpers(B, lod, 1.71, 4.6); rack(B, lod, 1.45, 1.1, 0.1, -1.7, 0.1); cargo(B, lod, 1.5, 1.0, 0, -1.55, 3, 0.2); },
};
const COMPACT = {
  ...SALOON, L: 3.75, W: 1.6, H: 1.4, belt: 0.9, ax: [1.2, -1.2], rw: 0.29, tw: 0.17, doors: [0.82, -0.12, -0.92], pillars: [-0.12],
  body: [[1.85, 0.42], [1.86, 0.68], [1.77, 0.77], [1.0, 0.88], [-1.4, 0.94], [-1.8, 0.94], [-1.87, 0.84], [-1.85, 0.42], [-1.72, 0.2], [1.72, 0.2]],
  cab: [[1.14, 0.8], [0.45, 1.35], [0.1, 1.4], [-1.05, 1.37], [-1.72, 0.92], [-1.6, 0.68], [1.0, 0.68]],
  head: [[0.42, 0.72, 0.57, 0.71]], tail: [[0.56, 0.76, 0.6, 0.86]], grille: [0.36, 0.6, 0.7], plateR: 0.6, blinkF: [0.73, 0.79, 0.59, 0.7],
  extra(B, lod) { bumpers(B, lod, 1.6, 3.75); },
};
const SUV = {
  L: 5.15, W: 1.99, H: 1.93, belt: 1.2, ax: [1.5, -1.45], rw: 0.41, tw: 0.27, doors: [0.95, -0.08, -1.05], cladding: 0.42, tumble: 0.26, rc: 0.14, inset: 0.1, bow: 0.12, r: 0.11, handles: CHROME,
  body: [[2.55, 0.5], [2.57, 0.95], [2.42, 1.1], [1.15, 1.22], [-2.4, 1.26], [-2.56, 1.1], [-2.55, 0.5], [-2.35, 0.3], [2.3, 0.3]],
  cab: [[1.42, 1.12], [0.62, 1.84], [0.1, 1.92], [-1.9, 1.88], [-2.44, 1.2], [-2.35, 0.95], [1.3, 0.95]],
  head: [[0.6, 1.1, 0.88, 1.04]], tail: [[0.72, 1.1, 0.9, 1.24]], grille: [0.56, 0.72, 1.06], grilleLook: { c: 0x8e9296, rough: 0.2, metal: 1 }, intake: [0.75, 0.46, 0.6], plateF: 0.66, plateR: 0.86, blinkF: [0.68, 0.92, 0.66, 0.72],
  extra(B, lod) { if (!lod) for (const g of [1, -1]) B.add(tube([[g * 0.66, 1.9, 0.2], [g * 0.67, 1.975, 0.05], [g * 0.67, 1.975, -1.6], [g * 0.66, 1.9, -1.75]], 0.018, 5), CHROME); },
};
const BOXY = {
  L: 4.7, W: 1.93, H: 1.97, belt: 1.2, ax: [1.4, -1.4], rw: 0.41, tw: 0.27, doors: [0.78, -0.1, -0.95], cladding: 0.4, tumble: 0.08, rc: 0.07, rs: 0.07, inset: 0.12, bow: 0.03, r: 0.06, taperF: 0.03, taperR: 0.02, cabW: 0.86,
  body: [[2.3, 0.48], [2.32, 1.08], [2.24, 1.17], [0.95, 1.22], [-2.28, 1.22], [-2.32, 1.1], [-2.3, 0.45], [2.2, 0.42]],
  cab: [[1.0, 1.1], [0.72, 1.92], [0.55, 1.96], [-2.18, 1.96], [-2.28, 1.88], [-2.28, 0.95], [1.0, 0.95]],
  head: [[0.6, 0.84, 0.86, 1.08]], tail: [[0.76, 0.93, 0.62, 0.86]], grille: [0.54, 0.86, 1.08], intake: [0.6, 0.5, 0.62], plateF: 0.74, plateR: 0.6, handles: TRIM,
  extra(B, lod) {
    B.add(move(lathe([[-0.13, 0.33], [-0.11, 0.37], [0.09, 0.37], [0.12, 0.3], [0.12, 0.001]], lod ? 8 : 24, 40), [-0.05, 1.08, -2.44], [0, Math.PI / 2, 0]), { ...TRIM, c: 0x202224 });
    if (!lod) for (const g of [1, -1]) { B.add(move(rbox(0.13, 0.07, 0.24, 0.03), [g * 0.78, 1.215, 1.98]), blink(g)); B.add(move(rbox(0.13, 0.05, 1.7, 0.02), [g * 0.97, 0.45, 0]), TRIM); }
  },
};
const PICKUP = {
  L: 5.3, W: 1.87, H: 1.8, belt: 1.12, ax: [1.62, -1.5], rw: 0.39, tw: 0.26, doors: [1.02, 0.05, -0.75], cladding: 0.4, tumble: 0.26, inset: 0.09, bow: 0.1,
  body: [[2.63, 0.5], [2.64, 0.92], [2.5, 1.04], [1.25, 1.14], [-2.55, 1.14], [-2.65, 1.08], [-2.63, 0.5], [2.4, 0.4]],
  cab: [[1.45, 1.04], [0.66, 1.72], [0.3, 1.79], [-0.5, 1.77], [-0.86, 1.68], [-0.98, 0.9], [1.35, 0.9]],
  head: [[0.58, 1.0, 0.82, 0.98]], tail: [[0.74, 1.0, 0.72, 1.06]], grille: [0.52, 0.72, 0.98], intake: [0.65, 0.46, 0.58], plateF: 0.6, plateR: 0.62,
  livery(s, B, { add }) { const bed = s.take(...range(Z, -2.52, -1.06), (x) => X(x) - 0.76, (x, y) => 1.05 - y); add(hem(bed, 0.3, [0, -1, 0]), { ...PAINT, rough: 0.6 }); add(push(bed, 0.3, [0, -1, 0]), { ...TRIM, rough: 0.8 }); },
};
/** Pickup with rails around the bed and too much on it. */
const LOADED = {
  ...PICKUP, paint: OLD, rim: STEEL, handles: TRIM,
  extra(B, lod) {
    if (!lod) for (const g of [1, -1]) { for (const y of [1.36, 1.62]) B.add(tube([[g * 0.79, y, -1.02], [g * 0.79, y, -2.36]], 0.018, 5), GREY); for (const z of [-1.02, -1.7, -2.36]) B.add(tube([[g * 0.79, 1.05, z], [g * 0.79, 1.62, z]], 0.018, 5), GREY); }
    B.add(move(rbox(1.5, 0.4, 1.3, lod ? 0 : 0.05), [0, 1.08, -1.72]), { c: 0x9c8258, rough: 0.95 });
    cargo(B, lod, 1.27, 1.4, -1.08, -2.36, 5, 0.44);
  },
};
/** Angular family saloon of about 1980, and its estate. No real model: flat bonnet, upright grille, thin pillars. */
const RETRO = {
  L: 4.35, W: 1.66, H: 1.44, belt: 0.93, ax: [1.3, -1.26], rw: 0.31, tw: 0.165, doors: [0.88, -0.06, -0.95], pillars: [-0.06], paint: OLD, rim: STEEL, handles: TRIM, r: 0.04, rc: 0.05, rs: 0.05, bow: 0.03, tumble: 0.3, taperF: 0.03, taperR: 0.03, crease: 0, inset: 0.075, cabW: 0.77, cladding: 0.25,
  body: [[2.14, 0.42], [2.17, 0.76], [2.1, 0.86], [1.0, 0.92], [-1.4, 0.95], [-2.12, 0.93], [-2.17, 0.84], [-2.15, 0.42], [-2.03, 0.2], [2.03, 0.2]],
  cab: [[1.0, 0.84], [0.5, 1.38], [0.12, 1.44], [-0.96, 1.42], [-1.36, 0.94], [-1.26, 0.7], [0.9, 0.7]],
  head: [[0.44, 0.76, 0.6, 0.78]], tail: [[0.44, 0.77, 0.62, 0.82]], grille: [0.42, 0.6, 0.78], plateF: 0.44, plateR: 0.56, blinkF: [0.5, 0.72, 0.53, 0.575],
  extra(B, lod) { bumpers(B, lod, 1.66, 4.35, STEEL); },
};
const RETRO_ESTATE = {
  ...RETRO, L: 4.45, pillars: [-0.06, -1.02],
  body: [[2.19, 0.42], [2.22, 0.76], [2.15, 0.86], [1.0, 0.92], [-1.4, 0.95], [-2.17, 0.95], [-2.22, 0.88], [-2.2, 0.42], [-2.08, 0.2], [2.08, 0.2]],
  cab: [[1.0, 0.84], [0.5, 1.38], [0.12, 1.44], [-1.86, 1.43], [-2.15, 0.94], [-2.05, 0.7], [0.9, 0.7]], tail: [[0.63, 0.78, 0.6, 0.9]],
};
/** Turns a car into a Dakar taxi: yellow with black wings, a lit roof sign; old ones also get rust, stickers and a roof rack. */
const taxi = (q, { old = false, load = 0, sill = 0.42 } = {}) => {
  const w = q.W / 2, front = q.doors[0], rear = q.doors[q.doors.length - 1], roof = q.H, at = load ? 0.3 : 0.06;
  return {
    ...q, paint: { ...OLD, c: 0xffffff, paint: 0.97, rough: old ? 0.62 : 0.5 }, handles: BLACK,
    livery(s, B, { add, near }) {
      const black = fixed({ c: 0x191a1b, rough: old ? 0.72 : 0.5 }), RUST = { c: 0x7a4c2e, rough: 0.96 };
      if (near && old) {      // ragged edges, only along the sills and around the rear wheel
        add(s.take((x, y, z) => y - 0.33 - 0.022 * Math.sin(z * 5 + 1), ...range(Z, -1.02, front), (x) => w - 0.2 - x), RUST);
        add(s.take((x, y, z) => Math.hypot(z - rear + 0.02, y - 0.5) - 0.12 - 0.04 * Math.sin(z * 31 + y * 23), (x) => w - 0.2 - x), RUST);
      }
      add(s.take(...side(front, 2.6, 0.2, 0.83, w - 0.18)), black); add(s.take(...side(-2.6, rear, 0.2, 0.9, w - 0.18)), black);
      if (near && !old) add(s.take(...side(rear, front, 0.2, sill, w - 0.3)), black);
    },
    extra(B, lod) {
      bumpers(B, lod, q.W, q.L, old ? STEEL : TRIM);
      B.add(move(rbox(0.6, 0.17, 0.2, lod ? 0 : 0.03), [0, roof + 0.1, at]), { c: 0xfff0b8, rough: 0.4, light: LAMP.sign });
      if (load) { rack(B, lod, roof, 1.1, 0.12, load > 2 ? -1.7 : -0.85, 0.1); cargo(B, lod, roof + 0.07, 0.95, 0, load > 2 ? -1.6 : -0.8, load, 0.24); }
      if (lod) return;
      B.add(move(rbox(0.66, 0.03, 0.26), [0, roof + 0.01, at]), BLACK); for (const [f, g] of [['front', 1], ['back', -1]]) sign(B, ART.taxi, f, [0, roof + 0.1, at + g * 0.105], 0.54, 0.135, { light: LAMP.sign });
      bothSides(B, ART.number, [w + 0.006, 0.7, rear + 0.3], 0.26, 0.26);
      if (!old) return;
      const [z0, y0] = q.cab[3], [z1, y1] = q.cab[4], a = Math.atan2(z0 - z1, y0 - y1), k = 0.24, y = y0 + (y1 - y0) * k, z = z0 + (z1 - z0) * k - 0.03;
      B.add(move(rbox(0.86, 0.13, 0.008), [0, y - 0.03, z], [a, 0, 0]), { rough: 0.6, uv: lay(ART.bandeau, 'back', [0, y - 0.03, 0], 0.87, 0.14 * Math.cos(a)) });
    },
  };
};
/** White car with a night blue band that carries the word POLICE, and the word again on a blue bonnet. */
const policeLivery = (y0, y1, z0, z1, hoodAt) => (s, B, { near, w }) => {
  const band = s.take(...side(z0, z1, y0, y1, w - 0.35)), uv = (f) => lay(ART.police, f, [0, (y0 + y1) / 2, (z0 + z1) / 2], z1 - z0, y1 - y0);
  if (!near) { B.add(band, { c: 0x14264f, rough: 0.4 }); return; }
  const bonnet = s.take((x) => X(x) - 0.5, ...range(Z, hoodAt - 0.25, hoodAt + 0.25), (x, y) => 0.6 - y), top = fixed({ uv: lay(ART.policeUp, 'up', [0, 0, hoodAt], 1, 0.5) });
  B.add(band, fixed({ uv: uv('left') })); B.add(mirror(band), fixed({ uv: uv('right') })); B.add(bonnet, top); B.add(mirror(bonnet), top);
};
/** Roof light bar, red on the left and blue on the right. */
function lightBar(B, lod, y, z, w = 1.1) {
  if (!lod) B.add(move(rbox(w + 0.04, 0.04, 0.26, 0.01), [0, y, z]), BLACK);
  for (const g of [1, -1]) B.add(move(rbox(w / 2 - 0.08, 0.09, 0.22, lod ? 0 : 0.03), [g * (w / 4 + 0.03), y + 0.055, z]), { c: g > 0 ? 0xff1a14 : 0x1440ff, rough: 0.15, light: g > 0 ? LAMP.sirenA : LAMP.sirenB });
}

// ---------- buses, vans and trucks ----------
const box = (w, h, l, at, r) => new Skin(move(rbox(w, h, l, r, [2, 1, 1], 2), at));      // a row of points at x = 0, because the regions use |x|
/** Leans the front (z > z0) back above y0. */
function lean(s, y0, k, z0) {
  const [low, m] = split(s.m, (x, y) => y - y0);
  for (let i = 0; i < m.p.length; i += 3) if (m.p[i + 2] > z0) { m.p[i + 2] -= (m.p[i + 1] - y0) * k; if (m.n[i + 2] > 0.5) { const y = m.n[i + 1] + k * m.n[i + 2], l = Math.hypot(m.n[i], y, m.n[i + 2]); m.n[i] /= l; m.n[i + 1] = y / l; m.n[i + 2] /= l; } }
  s.m = join(low, m);
}
/** Joins points that lie on each other. Without it hem() also draws walls along the seams that earlier cuts left. */
function weld(m) {
  const at = new Map(), to = [], o = { p: [], n: [], a: [], k: [], i: [] };
  for (let v = 0; v < m.a.length; v++) {
    const q = m.p.slice(v * 3, v * 3 + 3), key = q.map((c) => Math.round(c * 2000)).join(); let r = at.get(key);
    if (r === undefined) { at.set(key, r = o.a.length); o.p.push(...q); o.n.push(...m.n.slice(v * 3, v * 3 + 3)); o.a.push(m.a[v]); o.k.push(m.k[v]); }
    to.push(r);
  }
  for (let t = 0; t < m.i.length; t += 3) { const [a, b, c] = [to[m.i[t]], to[m.i[t + 1]], to[m.i[t + 2]]]; if (a !== b && b !== c && a !== c) o.i.push(a, b, c); }
  return o;
}
/** Straight-sided wheel arches with a dark inside. */
function arches(s, B, axles, r, half) {
  for (const z of axles) {
    const hole = s.take((x) => half - 0.1 - X(x), ...planes([[z - r - 0.1, 0], [z - r - 0.1, r], [z - r * 0.62, r * 1.95], [z + r * 0.62, r * 1.95], [z + r + 0.1, r], [z + r + 0.1, 0]], 0).map((f) => (x, y, c) => f(c, y)));
    B.add(hem(weld(hole), 0.32), BLACK); B.add(move(rbox(half * 2 - 0.62, r * 1.6, 2 * r + 0.2), [0, r * 1.15, z]), BLACK);
  }
}
const van = (q) => (lod) => {
  const B = new Builder(), { L, W, H, lean: k = 0.62 } = q, zf = L / 2, zc = zf - 0.62, y0 = 0.3, s = box(W, H - y0, L, [0, (H + y0) / 2, 0], lod ? 0 : 0.13);
  lean(s, 1.05, k, 0.3);
  const glass = (m) => { if (!lod) { B.add(hem(weld(m), 0.02), BLACK); m = push(m, -0.012); } B.add(m, GLASS); };
  glass(s.take((x) => X(x) - (W / 2 - 0.17), ...range(Y, 1.12, H - 0.2), (x, y, z) => zf - 0.13 - (y - 1.05) * k - z));
  glass(s.take(...side(zc - 1.0, zc - 0.05, 1.18, H - 0.5, W / 2 - 0.12)));
  if (q.windows) for (let z = zc - 1.12; z > -zf + 0.9; z -= 1.02) glass(s.take(...side(z - 0.94, z, 1.18, H - 0.42, W / 2 - 0.12)));
  glass(s.take(...back(0.06, W / 2 - 0.2, 1.3, H - 0.4, -zf + 0.05)));
  B.add(s.take(...front(W / 2 - 0.5, W / 2 - 0.08, 0.78, 1.0, zf - 0.3)), HEAD); B.add(s.take(...front(0, 0.5, 0.7, 0.98, zf - 0.3)), BLACK);
  B.add(s.take(...back(W / 2 - 0.17, W / 2, 0.85, 1.35, -zf + 0.2)), TAIL);
  for (const g of [1, -1]) {
    B.add(move(rbox(0.1, 0.1, 0.03), [g * (W / 2 - 0.1), 1.42, -zf]), blink(g)); B.add(move(rbox(0.05, 0.05, 0.05), [g * (W / 2 - 0.12), 0.72, zf - 0.02]), blink(g));
    if (!lod) B.add(move(rbox(0.1, 0.26, 0.14, 0.03), [g * (W / 2 + 0.09), 1.32, zf - 0.72]), BLACK);
  }
  const ax = [zf - 0.95, -zf + 1.15];
  if (!lod) arches(s, B, ax, 0.36, W / 2);
  B.add(s.take((x, y) => y - 0.5), TRIM);      // after the arches, or the sill runs across the wheels
  if (!lod) { for (const z of [zc - 1.08, zc - 2.3]) B.add(s.take(...side(z - 0.007, z + 0.007, 0.5, H - 0.2, W / 2 - 0.1)), BLACK); }
  if (!lod) { B.add(s.take((x) => X(x) - 0.008, ...range(Y, 0.5, H - 0.12), (x, y, z) => z + zf - 0.2), BLACK); B.add(move(rbox(0.05, 0.22, 0.03, 0.01), [0.1, 1.0, -zf - 0.01]), BLACK); }
  B.add(s.m, q.paint ?? PAINT); plates(B, zf + 0.01, 0.6, -zf - 0.01, 0.62);
  wheels(B, lod, ax, W / 2 - 0.14, 0.35, 0.22, { c: 0xb9bcbf, rough: 0.4, metal: 0.6 });
  q.extra?.(B, lod, q);
  return B;
};
/** Minibus with a short bonnet, painted by hand: the sides, the doors and the band above the windscreen come from the atlas. N = length and h = height of the bonnet. */
const painted = (q) => (lod) => {
  const B = new Builder(), { L, W, H, N, h, y0 = 0.42 } = q, zf = L / 2, zb = zf - N, l = zb + zf, zm = (zb - zf) / 2, ym = (H + y0) / 2, R = (r) => (lod ? 0 : r), ax = [zf - 0.98, -zf + q.rear], y1 = 1.3, y2 = H - 0.42;
  const s = box(W, H - y0, l, [0, ym, zm], R(0.1)), nose = box(W - 0.22, h - y0, N + 0.3, [0, (h + y0) / 2, zf - (N + 0.3) / 2], R(0.13)); lean(s, y1, 0.2, 0.3);
  for (let i = 0; i < nose.m.p.length; i += 3) if (nose.m.p[i + 1] > 0.9 && nose.m.p[i + 2] > zb + 0.2) nose.m.p[i + 1] -= 0.13;      // the bonnet falls to the front
  const glass = (m) => { if (!lod) { B.add(hem(weld(m), 0.025), BLACK); m = push(m, -0.015); } B.add(m, { ...GLASS, light: 0 }); };
  for (const g of [1, -1]) glass(s.take((x) => 0.03 - g * x, (x) => g * x - (W / 2 - 0.16), ...range(Y, y1 + 0.04, H - 0.44), (x, y, z) => zb - 0.4 - z));
  glass(s.take(...side(zb - 0.98, zb - 0.3, y1 + 0.02, y2, W / 2 - 0.12)));
  const n = lod ? 2 : q.windows, st = (l - 1.3) / n; for (let i = 0; i < n; i++) glass(s.take(...side(-zf + 0.22 + i * st + 0.04, -zf + 0.22 + (i + 1) * st - 0.04, y1 + 0.02, y2, W / 2 - 0.12)));
  glass(s.take(...back(0.1, W / 2 - 0.2, y1 + 0.08, y2, -zf + 0.05)));
  if (!lod) { arches(s, B, ax, 0.36, W / 2); arches(nose, B, ax.slice(0, 1), 0.36, W / 2 - 0.11); }
  B.add(s.take(...front(0, W / 2 - 0.1, H - 0.38, H - 0.1, zb - 0.6)), fixed({ rough: 0.55, uv: lay(q.art[1], 'front', [0, H - 0.24, 0], W - 0.2, 0.28) }));
  for (const [f, g] of [['left', 1], ['right', -1]]) B.add(s.take((x) => W / 2 - 0.101 - g * x, (x, y) => y - H + 0.05), fixed({ rough: 0.55, uv: lay(q.art[0], f, [0, ym, zm], l, H - y0) }));
  B.add(s.take(...back(0, W / 2, y0, H - 0.05, -zf + 0.09)), fixed({ rough: 0.55, uv: lay(q.art[2], 'back', [0, ym, 0], W, H - y0) }));
  B.add(s.m, fixed({ c: q.roof, rough: 0.6 }));
  if (!lod) { B.add(nose.take(...front(0, 0.44, 0.7, 1.0, zf - 0.1)), BLACK); for (const y of [0.76, 0.85, 0.94]) B.add(move(rbox(0.84, 0.025, 0.03), [0, y, zf - 0.005]), CHROME); B.add(nose.take((x) => X(x) - 0.012, (x, y) => 0.98 - y), BLACK); }
  B.add(nose.take((x, y) => 1.06 - y), fixed({ c: q.hood, rough: 0.55 })); B.add(nose.m, fixed({ c: q.nose, rough: 0.55 }));
  for (const g of [1, -1]) {
    const at = [g * (W / 2 - 0.33), 0.86, zf - 0.01], disc = (r, d, look) => B.add(move(lathe([[0, r], [d, r * 0.85], [d + 0.01, 0.001]], lod ? 6 : 16, 40), at, [0, -Math.PI / 2, 0]), look);
    if (!lod) disc(0.135, 0.02, CHROME); disc(0.11, 0.04, HEAD);
    B.add(move(rbox(0.09, 0.06, 0.04), [g * (W / 2 - 0.33), 0.67, zf + 0.005]), blink(g)); B.add(move(rbox(0.1, 0.22, 0.03), [g * (W / 2 - 0.12), 0.78, -zf - 0.01]), TAIL); B.add(move(rbox(0.1, 0.09, 0.03), [g * (W / 2 - 0.12), 0.96, -zf - 0.01]), blink(g));
    if (lod) continue;
    B.add(tube([[g * (W / 2 - 0.02), 1.42, zb - 0.1], [g * (W / 2 + 0.16), 1.5, zb + 0.08], [g * (W / 2 + 0.16), 1.66, zb + 0.08]], 0.014, 4), BLACK); B.add(move(rbox(0.15, 0.24, 0.04, 0.015), [g * (W / 2 + 0.16), 1.66, zb + 0.09]), BLACK);
    B.add(move(rbox(0.03, 0.05, 0.12), [g * (W / 2), 1.18, zb - 0.9]), CHROME);
  }
  B.add(move(rbox(W - 0.1, 0.16, 0.12, R(0.03)), [0, 0.52, zf + 0.03]), fixed({ c: 0xe8e4d8 })); B.add(move(rbox(W - 0.3, 0.06, 0.4), [0, 0.45, -zf - 0.19]), GREY);
  if (!lod) {
    B.add(move(rbox(W - 0.36, 0.2, l - 0.5), [0, 0.42, zm]), BLACK); for (const g of [1, -1]) B.add(tube([[g * 0.62 + 0.0, 0.5, -zf - 0.05], [g * 0.62, H + 0.24, -zf - 0.05]], 0.014, 4), GREY);
    for (let i = 0; i < 6; i++) B.add(tube([[0.62, 0.9 + i * 0.27, -zf - 0.05], [0.3, 0.9 + i * 0.27, -zf - 0.05]], 0.012, 4), GREY); B.add(tube([[0.3, 0.8, -zf - 0.05], [0.3, H + 0.24, -zf - 0.05]], 0.012, 4), GREY);
  }
  rack(B, lod, H, W - 0.3, zb - 0.7, -zf + 0.1, 0.26); cargo(B, lod, H + 0.07, W - 0.45, zb - 0.95, -zf + 0.25, q.load, 0.44);
  if (q.boy) apprentice(B, lod, -0.72, 0.48, -zf - 0.24, H + 0.22, q.boy);
  plates(B, zf + 0.097, 0.52, -zf - 0.03, 0.62); wheels(B, lod, ax, W / 2 - 0.16, 0.36, 0.2, STEEL, true);
  for (let i = 2; i < B.pos.length; i += 3) { B.pos[i] += 0.15; if (B.whl[i]) B.whl[i - 1] += 0.15; }      // the rear step sticks out: put the middle of the whole length at z = 0
  return B;
};
/** City bus: coloured skirt with a name, white sides, dark glass band that is lit inside at night. */
const bus = ({ L, W, H, ax, r, skirt, line, art, artH, artW, artZ, dest, y2 = H - 0.65 }) => (lod) => {
  const B = new Builder(), zf = L / 2, s = box(W, H - 0.32, L, [0, (H + 0.32) / 2, 0], lod ? 0 : 0.16), axles = [zf - ax[0], -zf + ax[1]], a = 1.15, b = y2, top = H - 0.34;
  if (!lod) arches(s, B, axles, r, W / 2);
  B.add(s.take(...front(0, W / 2 - 0.12, a - 0.1, b, zf - 0.05)), GLASS); B.add(s.take(...side(-zf + 0.3, zf - 0.2, a - 0.06, b + 0.06, W / 2 - 0.05)), BLACK);
  const n = lod ? 1 : Math.round((L - 1.4) / 1.55), st = (L - 0.9) / n;
  for (let i = 0; i < n; i++) for (const g of [1, -1]) { const x = g * (W / 2 + 0.004), z0 = -zf + 0.5 + i * st, z1 = z0 + st - 0.05, q = [[x, a, z1], [x, a, z0], [x, b, z0], [x, b, z1]]; B.add(facets(g > 0 ? q : q.reverse(), [[0, 1, 2, 3]]), { ...GLASS, light: LAMP.inside }); }
  B.add(s.take(...back(0, W / 2 - 0.32, 1.45, b, -zf + 0.05)), GLASS);
  B.add(s.take(...front(W / 2 - 0.5, W / 2 - 0.14, 0.62, 0.8, zf - 0.05)), HEAD); B.add(s.take(...back(W / 2 - 0.3, W / 2 - 0.12, 0.8, 1.35, -zf + 0.05)), TAIL);
  B.add(s.take((x, y) => y - 0.92), fixed({ c: skirt })); B.add(s.take((x, y) => y - 1.0), fixed({ c: line })); B.add(s.m, fixed({ c: 0xf1f2f0 }));
  sign(B, dest, 'front', [0, top, zf + 0.012], W * 0.66, W * 0.1, { light: LAMP.gauge }); sign(B, dest, 'back', [0, top, -zf - 0.012], 1.2, 0.18, { light: LAMP.gauge });
  for (const g of [1, -1]) { B.add(move(rbox(0.16, 0.1, 0.03), [g * (W / 2 - 0.22), 1.45, -zf - 0.005]), blink(g)); B.add(move(rbox(0.1, 0.1, 0.03), [g * (W / 2 - 0.15), 0.71, zf]), blink(g)); }
  if (!lod) {
    bothSides(B, art, [W / 2 + 0.006, 0.66, artZ], artW, artH);
    B.add(move(rbox(W - 0.8, 0.2, L * 0.24, 0.07), [0, H + 0.06, -L * 0.05]), fixed({ c: 0xdfe1e0 }));
    for (const g of [1, -1]) { const x = g * W / 2, y = b + 0.05; B.add(tube([[x * 0.94, y, zf - 0.02], [x * 1.08, y, zf + 0.2], [x * 1.08, y - 0.2, zf + 0.24]], 0.02, 5), BLACK); B.add(move(rbox(0.2, 0.42, 0.1, 0.03), [x * 1.08, y - 0.44, zf + 0.24]), BLACK); }
    for (const z of [zf - (ax[0] > 2.5 ? 1.0 : 0.9), (axles[0] + axles[1]) / 2 - L * 0.08]) { B.add(move(rbox(0.05, b - 0.45, 1.1), [-W / 2 - 0.004, (b + 0.45) / 2, z]), GLASS); B.add(move(rbox(0.06, b - 0.45, 0.04), [-W / 2 - 0.006, (b + 0.45) / 2, z]), TRIM); }      // doors on the right
    B.add(move(rbox(1.1, 0.3, 0.02), [0, 1.0, -zf - 0.005]), TRIM);
  }
  plates(B, zf + 0.01, 0.5, -zf - 0.01, 0.62); wheels(B, lod, axles, W / 2 - 0.18, r - 0.02, W * 0.11, { c: 0xa9adb0, rough: 0.4, metal: 0.7 }, true);
  return B;
};
/** Flat-nosed lorry cab: zf = front, h = height. */
function lorryCab(B, lod, zf, h, len) {
  const W = 2.4, y0 = 0.55, wy = Math.min(1.7, h - 1.05), s = box(W, h - y0, len, [0, (h + y0) / 2, zf - len / 2], lod ? 0 : 0.13); lean(s, wy, 0.1, zf - 0.4);
  B.add(s.take(...front(0, W / 2 - 0.13, wy, wy + 0.8, zf - 0.35)), GLASS); B.add(s.take(...side(zf - 1.25, zf - 0.25, wy + 0.02, wy + 0.72, W / 2 - 0.05)), GLASS);
  B.add(s.take(...front(W / 2 - 0.5, W / 2 - 0.12, 0.72, 0.92, zf - 0.1)), HEAD); B.add(s.take(...front(0, 0.85, 1.0, wy - 0.12, zf - 0.1)), { ...TRIM, c: 0x26292b });
  if (!lod) arches(s, B, [zf - 1.35], 0.5, W / 2);
  B.add(s.take((x, y) => y - 0.98), TRIM);
  if (!lod) {
    B.add(s.take(...side(zf - 1.36, zf - 1.35, 0.98, h - 0.3, W / 2 - 0.05)), BLACK);
    for (const y of [1.12, 1.26, 1.4]) if (y < wy - 0.12) B.add(move(rbox(1.66, 0.03, 0.03), [0, y, zf]), GREY);
    for (const g of [1, -1]) { B.add(move(rbox(0.1, 0.62, 0.2, 0.04), [g * 1.36, wy + 0.36, zf - 0.1]), BLACK); B.add(move(rbox(0.12, 0.08, 0.04), [g * 1.05, 1.02, zf]), blink(g)); B.add(move(rbox(0.1, 0.06, 0.05), [g * 0.9, h + 0.01, zf - 0.5]), { ...AMBER, light: LAMP.sign }); }
  }
  B.add(s.m, PAINT);
}
/** Frame, rear lamps, guards and wheels of a lorry; zf = front, axles from front to back. */
function chassis(B, lod, zf, cabLen, axles) {
  const z0 = -zf, z1 = zf - cabLen + 0.2;
  B.add(move(rbox(0.9, 0.24, z1 - z0), [0, 0.82, (z0 + z1) / 2]), BLACK); B.add(move(rbox(2.3, 0.1, 0.1), [0, 0.6, z0 + 0.1]), GREY);
  for (const g of [1, -1]) {
    B.add(move(rbox(0.42, 0.13, 0.05), [g * 0.92, 0.88, z0 + 0.02]), TAIL); B.add(move(rbox(0.12, 0.13, 0.06), [g * 0.62, 0.88, z0 + 0.02]), blink(g));
    if (!lod) for (let i = 0; i < axles.length - 1; i++) { const a = axles[i] - 0.75, b = axles[i + 1] + 0.75; if (a - b > 0.6) B.add(move(rbox(0.05, 0.42, a - b), [g * 1.14, 0.72, (a + b) / 2]), GREY); }
  }
  plates(B, 0, 0, z0 - 0.01, 0.68); wheels(B, lod, axles, 1.02, 0.5, 0.26, { c: 0xb4b7ba, rough: 0.4, metal: 0.7 }, true);
}
const lorry = (L, cabH, cabLen, axles, load) => (lod) => { const B = new Builder(), zf = L / 2; lorryCab(B, lod, zf, cabH, cabLen); chassis(B, lod, zf, cabLen, axles.map((a) => (a > 0 ? zf - a : -zf - a))); load(B, lod, zf); return B; };
const LIE = [0, Math.PI / 2, 0];                                          // lathe axis along the vehicle
const boxTruck = lorry(7.8, 2.55, 1.9, [1.35, -1.5], (B, lod, zf) => {
  B.add(move(rbox(2.4, 2.35, 5.6, lod ? 0 : 0.04), [0, 2.2, -zf + 2.85]), fixed({ c: 0xf2f3f1, rough: 0.5 })); bothSides(B, ART.fresh, [1.206, 2.2, -zf + 2.85], 5.1, 2.0);
  if (!lod) { sign(B, ART.fresh, 'back', [0, 2.3, -zf + 0.04], 2.2, 1.1); B.add(move(rbox(1.9, 0.5, 0.5, 0.1), [0, 2.95, -zf + 5.9]), { c: 0xe6e8e8 }); }
});
const mixer = lorry(8.8, 2.85, 2.0, [1.35, -2.75, -1.4], (B, lod, zf) => {
  const at = [0, 2.35, -1.05], turn = (m) => move(move(m, [0, 0, 0], [0, Math.PI / 2, 0]), at, [-0.16, 0, 0]);
  B.add(turn(lathe([[-2.05, 0.001], [-2.05, 0.3], [-1.9, 0.72], [-0.5, 1.16], [0.9, 1.12], [2.3, 0.62], [2.5, 0.5]], lod ? 8 : 26, 30)), fixed({ c: 0xe8e6df }));
  if (lod) return;
  for (let k = 0; k < 3; k++) B.add(turn(tube(Array.from({ length: 22 }, (_, i) => { const t = i / 21, a = t * 3.6 + (k * Math.PI * 2) / 3, z = -0.7 + t * 1.6, r = z < -0.5 ? 1.16 - (-0.5 - z) * 0.31 : 1.16 - (z + 0.5) * 0.028; return [z, Math.cos(a) * r, Math.sin(a) * r]; }), 0.03, 4)), fixed({ c: 0x2a7a4b }));
  B.add(move(rbox(1.0, 0.8, 0.7, 0.05), [0, 3.0, -zf + 0.85]), GREY); B.add(move(rbox(0.5, 0.06, 1.3), [0, 1.75, -zf + 0.1], [-0.7, 0, 0]), GREY); B.add(move(rbox(1.6, 1.1, 0.4, 0.05), [0, 1.5, 1.75]), GREY);
  for (const g of [1, -1]) B.add(tube([[g * 0.95, 0.95, -zf + 0.5], [g * 0.95, 2.9, -zf + 0.6]], 0.05, 6), GREY);
});
const artic = lorry(15.6, 3.5, 2.3, [1.35, 4.6, -3.7, -2.4, -1.1], (B, lod, zf) => {
  const NAVY = fixed({ c: 0x17406f, rough: 0.5 }), zt = -zf + 6.3;
  B.add(move(rbox(2.5, 2.7, 12.6, lod ? 0 : 0.03), [0, 2.55, zt]), NAVY); bothSides(B, ART.cargo, [1.256, 2.6, zt], 8.4, 2.44);
  if (lod) return;
  const s = box(2.3, 0.7, 0.9, [0, 3.65, zf - 1.75], 0.12); lean(s, 3.31, 0.8, zf - 2); B.add(s.m, PAINT); sign(B, ART.cargo, 'back', [0, 2.7, -zf - 0.006], 2.3, 0.67);
  for (const g of [1, -1]) { B.add(tube([[g * 1.05, 1.0, zf - 2.55], [g * 1.05, 3.6, zf - 2.55]], 0.07, 8), CHROME); for (const i of [-5, -4, 4, 5]) B.add(move(rbox(0.03, 2.6, 0.06), [g * 1.255, 2.55, zt + i * 1.15]), NAVY); }
});
const tanker = lorry(8.6, 2.75, 2.0, [1.35, -2.7, -1.35], (B, lod) => {
  const end = [[3.0, 0.94], [3.1, 0.6], [3.12, 0.001]], body = lod ? [[-3.05, 0.001], [-3.0, 1], [3.0, 1], [3.05, 0.001]] : [...end.map(([z, r]) => [-z, r]).reverse(), [-2.92, 1], [2.92, 1], ...end], at = [0, 2.02, -0.95];
  B.add(move(move(lathe(body, lod ? 10 : 28, 35), [0, 0, 0], LIE), at, [0, 0, 0], [1.2, 0.95, 1]), fixed({ c: 0xdfeaf0, rough: 0.3 })); bothSides(B, ART.water, [1.206, 2.02, -0.95], 3.6, 0.6);
  if (lod) return;
  for (const z of [-3, -1, 1]) B.add(move(move(lathe([[-0.03, 1.012], [0.03, 1.012]], 28), [0, 0, 0], LIE), [0, 2.02, z], [0, 0, 0], [1.2, 0.95, 1]), { c: 0x2b7fb8, rough: 0.4 });
  B.add(move(lathe([[0, 0.3], [0.14, 0.3], [0.16, 0.001]], 14), [0, 2.95, -0.6], [0, 0, Math.PI / 2]), GREY); B.add(move(rbox(0.6, 0.03, 4.6), [0, 2.99, -0.95]), GREY);
});

/** Small motorbike with its rider. q: box (courier), pillion (passenger), load (loaded carrier), parasol, shirt, trousers, helmet (hex, or 0 = the colour of the bike). */
const bike = (q) => (lod) => {
  const B = new Builder(), seg = lod ? 3 : 8, R = (r) => (lod ? 0 : r), put = (m, look, at, rot) => B.add(at ? move(m, at, rot) : m, look), OWN = { c: 0xf6f1e8, paint: 1, rough: 0.4 };
  const cloth = (c) => ({ c, rough: 0.88 }), ORANGE = { c: 0xd9481c, rough: 0.6 };
  for (const z of [0.66, -0.62]) {
    put(move(lathe([[-0.05, 0.22], [-0.045, 0.29], [0, 0.3], [0.045, 0.29], [0.05, 0.22]], lod ? 8 : 20), [0, 0.3, z]), { ...RUBBER, wheel: [0.3, z] });
    put(move(lathe([[-0.03, 0.225], [-0.02, 0.001], [0.02, 0.0011], [0.03, 0.225]], lod ? 6 : 14), [0, 0.3, z]), { ...GREY, wheel: [0.3, z] });
  }
  put(rbox(0.24, 0.22, 0.46, R(0.07)), OWN, [0, 0.74, 0.18], [0.12, 0, 0]); put(rbox(0.22, 0.3, 0.36, R(0.05)), TRIM, [0, 0.44, 0.05]); put(rbox(0.25, 0.09, 0.82, R(0.04)), BLACK, [0, 0.79, -0.4]);
  put(rbox(0.15, 0.06, 0.4, R(0.03)), OWN, [0, 0.65, 0.68]); put(rbox(0.2, 0.17, 0.09, R(0.04)), OWN, [0, 0.92, 0.6]); put(rbox(0.15, 0.13, 0.04, R(0.02)), HEAD, [0, 0.92, 0.655]); put(rbox(0.16, 0.07, 0.04), TAIL, [0, 0.76, -0.95]);
  if (!lod) {
    put(rbox(0.21, 0.2, 0.28, 0.03), TRIM, [0, 0.6, -0.36]);
    for (const g of [1, -1]) {
      put(rbox(0.05, 0.05, 0.05), blink(g), [g * 0.17, 0.78, -0.94]); put(tube([[g * 0.09, 0.3, 0.66], [g * 0.08, 0.88, 0.48]], 0.022, 6), CHROME); put(tube([[g * 0.02, 1.0, 0.45], [g * 0.35, 1.06, 0.32]], 0.014, 5), BLACK);
      put(tube([[g * 0.08, 0.3, -0.62], [g * 0.1, 0.74, -0.7]], 0.026, 6), CHROME); put(tube([[g * 0.24, 1.05, 0.36], [g * 0.3, 1.24, 0.38]], 0.008, 4), BLACK); put(rbox(0.11, 0.07, 0.02, 0.01), BLACK, [g * 0.31, 1.27, 0.38]);
      put(rbox(0.03, 0.17, 0.3, 0.01), OWN, [g * 0.12, 0.6, -0.36]);
    }
    bothSides(B, ART.badge, [0.137, 0.6, -0.36], 0.24, 0.12); put(rbox(0.3, 0.063, 0.01), { ...plateLook, uv: lay(ART.plate, 'back', [0, 0.66, 0], 0.3, 0.063) }, [0, 0.66, -0.95]); put(tube([[-0.17, 0.32, 0.1], [-0.17, 0.33, -0.35], [-0.17, 0.4, -0.8]], [0.025, 0.045, 0.05], 7), CHROME);
  }
  /** Somebody astride, z = place on the seat. */
  const rider = (z, shirt, trousers, hat, reach) => {
    const limb = (pts, r, look) => { for (const g of [1, -1]) put(tube(pts.map(([x, y, w]) => [g * x, y, w + z]), r, seg), look); };
    put(tube([[0, 0.84, z - 0.02], [0, 1.1, z + 0.02], [0, 1.36, z + 0.1]], [0.16, 0.175, 0.14], seg), shirt);
    if (!lod) { put(tube([[0, 1.34, z + 0.1], [0, 1.47, z + 0.14]], 0.05, 6), SKIN); put(rbox(0.15, 0.17, 0.1, 0.045), SKIN, [0, 1.5, z + 0.235]); put(rbox(0.19, 0.075, 0.05, 0.02), GLASS, [0, 1.555, z + 0.27]); }
    put(lathe([[-0.1, 0.12], [-0.03, 0.142], [0.05, 0.135], [0.11, 0.09], [0.14, 0.001]], lod ? 6 : 12, 60, true), hat, [0, 1.555, z + 0.16], [0, 0, Math.PI / 2]);
    limb([[0.1, 0.86, 0], [0.2, 0.76, 0.42], [0.17, 0.36, 0.26]], [0.088, 0.072, 0.05], trousers); limb([[0.18, 1.3, 0.09], [0.26, 1.1, reach * 0.55]], [0.06, 0.048], shirt); limb([[0.26, 1.1, reach * 0.55], [reach > 0.5 ? 0.31 : 0.16, reach > 0.5 ? 1.07 : 1.02, reach]], [0.045, 0.036], SKIN);
    if (!lod) limb([[0.17, 0.32, 0.22], [0.17, 0.3, 0.38]], [0.05, 0.035], BLACK);
  };
  const hat = (c) => (c ? { c, rough: 0.3 } : OWN);
  rider(-0.26, cloth(q.shirt), cloth(q.trousers), hat(q.helmet), 0.58);
  if (q.pillion) rider(-0.66, cloth(q.pillion), cloth(0x6b5236), hat(0xe8e2d2), 0.34);
  if (q.box) { put(rbox(0.48, 0.48, 0.42, R(0.03)), ORANGE, [0, 1.1, -0.79]); if (!lod) { bothSides(B, ART.food, [0.243, 1.1, -0.79], 0.4, 0.4); sign(B, ART.food, 'back', [0, 1.1, -1.003], 0.42, 0.42); } }
  if (q.load) {
    put(rbox(0.6, 0.3, 0.42, R(0.08)), cloth(0xcbb98f), [0, 0.99, -0.77]); put(rbox(0.46, 0.24, 0.36, R(0.08)), cloth(0x2f5f94), [0.03, 1.25, -0.76], [0, 0.2, 0]);
    put(lathe([[-0.36, 0.001], [-0.36, 0.09], [0.36, 0.09], [0.36, 0.001]], lod ? 5 : 10), cloth(0xa6392c), [0, 1.46, -0.76], [0, 0.1, 0]); if (!lod) for (const g of [1, -1]) put(rbox(0.14, 0.32, 0.24, 0.04), { c: 0xe0b02c, rough: 0.5 }, [g * 0.24, 0.62, -0.74]);
  }
  if (q.parasol) {
    put(tube([[0, 0.8, -0.72], [0, 2.16, -0.3]], 0.014, lod ? 3 : 5), GREY); const n = 8, top = [0, 2.2, -0.29];
    for (let i = 0; i < n; i++) { const e = (k) => [Math.sin((k / n) * Math.PI * 2) * 0.45, 2.0, top[2] + Math.cos((k / n) * Math.PI * 2) * 0.45], a = e(i), b = e(i + 1), look = i % 2 ? cloth(0xf0e6cf) : { ...OWN, rough: 0.85 }; put(facets([top, a, b], [[0, 1, 2]]), look); put(facets([top, a, b], [[2, 1, 0]]), look); }
  }
  return B;
};

const stripes = (rows, B, q) => { for (const [y, h, c] of rows) for (const g of [1, -1]) B.add(move(rbox(0.01, h, q.L - 1.9), [g * (q.W / 2 + 0.002), y, -0.35]), { c, rough: 0.4 }); };

// Colours as [hex, weight]: white and silver, and paint that the sun has eaten.
const WHITE = 0xf4f5f2, COMMON = [[WHITE, 40], [0xc3c7ca, 18], [0x6e7378, 14], [0x15171a, 10], [0x7d1620, 5], [0x1d3a63, 6], [0xb9ab90, 7]];
const FADED = [[0xe4dfcf, 24], [0x9da2a4, 18], [0x6f8597, 12], [0x8d3f34, 11], [0xb7a585, 11], [0x55705f, 8], [0x3d4349, 9], [0x2f4a6b, 7]];
const BIKES = [[0xc8281e, 5], [0x1f4fa3, 5], [0x1c1e21, 3], [0x2a8a4c, 2], [0xe8a516, 2], [0x7a3f98, 1]];
// For a taxi the colours are its yellows. `siren`: [x, y, z] of the left lamp. two: two-wheeler, may filter between the lanes. dims: [length, width, height] of the body without mirrors, used for collisions. maxSpeed in m/s; the limit is 60 to 70 km/h (17 to 19 m/s).
// Lengths above 6.8 m count as heavy in traffic-sim.js: they stay slow, and share a fixed part of the traffic by their own weights.
export const TYPES = [
  { id: 'sedan', name: 'Berline des années 90', q: SALOON, weight: 20, maxSpeed: 19, colors: FADED },
  { id: 'estate', name: 'Break chargé', q: ESTATE, weight: 9, maxSpeed: 18, colors: FADED },
  { id: 'compact', name: 'Citadine d’occasion', q: COMPACT, weight: 13, maxSpeed: 18.5, colors: FADED },
  { id: 'sedan-new', name: 'Berline récente', q: SEDAN, weight: 9, maxSpeed: 21, colors: COMMON },
  { id: 'executive', name: 'Grande berline', q: EXEC, weight: 1.5, maxSpeed: 22, colors: [[0x15171a, 5], [WHITE, 3], [0x6e7378, 2]] },
  { id: 'suv', name: 'SUV', q: SUV, weight: 10, maxSpeed: 22, colors: COMMON },
  { id: 'offroader', name: 'Tout-terrain', q: BOXY, dims: [4.93, 1.95, 1.97], weight: 5, maxSpeed: 20, colors: [[WHITE, 60], [0xb9ab90, 20], [0x6a6a4c, 12], [0x141618, 8]] },
  { id: 'pickup', name: 'Pick-up', q: PICKUP, weight: 4, maxSpeed: 20, colors: [[WHITE, 75], [0xc3c7ca, 15], [0x6e7378, 10]] },
  { id: 'pickup-loaded', name: 'Camionnette chargée', q: LOADED, dims: [5.34, 1.88, 1.85], weight: 6, maxSpeed: 16, colors: FADED },
  { id: 'taxi', name: 'Vieux taxi', q: taxi(RETRO, { old: true }), weight: 22, maxSpeed: 17.5, colors: [[0xf7c400, 5], [0xf0b800, 4], [0xe6b32a, 2]] },
  { id: 'taxi-rack', name: 'Vieux taxi à galerie', q: taxi(RETRO, { old: true, load: 2 }), weight: 11, maxSpeed: 17, colors: [[0xf7c400, 5], [0xf0b800, 4], [0xe6b32a, 2]] },
  { id: 'taxi-estate', name: 'Vieux taxi break', dims: [4.49, 1.67, 1.85], q: taxi(RETRO_ESTATE, { old: true, load: 4 }), weight: 13, maxSpeed: 16.5, colors: [[0xf7c400, 5], [0xf0b800, 4], [0xe6b32a, 2]] },
  { id: 'taxi-new', name: 'Taxi', q: taxi(SALOON), weight: 9, maxSpeed: 18.5, colors: [[0xf7c400, 5], [0xf0b800, 4], [0xe6b32a, 2]] },
  { id: 'car-rapide', name: 'Car rapide', dims: [6.6, 2.1, 2.85], weight: 22, maxSpeed: 14.5, colors: [[WHITE, 1]],
    make: painted({ L: 6.1, W: 2.1, H: 2.35, N: 0.8, h: 1.28, rear: 1.35, windows: 4, load: 5, boy: 0xd9a21e, roof: 0xf0e7d0, nose: 0x1b56b0, hood: 0xf3bd1a, art: [ART.rapide, ART.rapideFront, ART.rapideBack] }) },
  { id: 'police-sedan', name: 'Police, berline', weight: 0, maxSpeed: 60, colors: [[WHITE, 1]], siren: [0.3, 1.6, -0.1],
    q: { ...EXEC, paint: fixed({ c: 0xf6f7f5 }), handles: undefined, livery: policeLivery(0.56, 0.8, -1.02, 1.0, 1.75), extra: (B, lod) => lightBar(B, lod, 1.485, -0.1) } },
  { id: 'police-super', name: 'Police, intervention', weight: 0, maxSpeed: 95, colors: [[WHITE, 1]], siren: [0.3, 2.04, -0.1],
    q: { ...SUV, paint: fixed({ c: 0xf6f7f5 }), handles: undefined, livery: policeLivery(0.74, 0.98, -0.92, 0.98, 1.86), extra(B, lod) { lightBar(B, lod, 1.925, -0.1, 1.2); if (!lod) for (const g of [1, -1]) B.add(tube([[g * 0.42, 0.5, 2.6], [g * 0.42, 1.0, 2.68], [g * 0.3, 1.06, 2.68]], 0.03, 6), TRIM); } } },
  { id: 'van', name: 'Fourgon de livraison', dims: [5.5, 2.0, 2.45], weight: 5, maxSpeed: 18, colors: [[WHITE, 1]], make: van({ L: 5.5, W: 2.0, H: 2.45, extra(B) { bothSides(B, ART.express, [1.007, 1.55, -1.1], 2.7, 0.62); } }) },
  { id: 'ambulance', name: 'Ambulance', dims: [5.9, 2.05, 2.65], weight: 0.6, maxSpeed: 26, colors: [[WHITE, 1]], siren: [0.45, 2.75, 1.0],
    make: van({ L: 5.9, W: 2.05, H: 2.65, paint: fixed({ c: 0xf6f7f5 }), extra(B, lod, q) {
      stripes([[0.98, 0.16, 0xc4161c], [1.14, 0.05, 0xf0b41c]], B, q); bothSides(B, ART.ambulance, [1.032, 1.72, -1.2], 2.5, 0.36); sign(B, ART.urgence, 'back', [0.5, 1.12, -2.957], 0.3, 0.3); lightBar(B, lod, 2.66, 1.0, 1.7);
      if (!lod) sign(B, ART.ambulanceRev, 'front', [0, 0.84, 2.957], 0.98, 0.2);
    } }) },
  { id: 'motorbike', name: 'Livreur à moto', two: true, dims: [2.0, 0.75, 1.75], weight: 4, maxSpeed: 17, colors: BIKES, make: bike({ box: true, shirt: 0xd9481c, trousers: 0x1d2430, helmet: 0xf2f2f0 }) },
  { id: 'jakarta', name: 'Moto Jakarta', two: true, dims: [2.0, 0.75, 1.75], weight: 9, maxSpeed: 17.5, colors: BIKES, make: bike({ shirt: 0xe6dfcc, trousers: 0x33415a }) },
  { id: 'jakarta-duo', name: 'Moto Jakarta avec passager', two: true, dims: [2.0, 0.75, 1.75], weight: 9, maxSpeed: 16.5, colors: BIKES, make: bike({ shirt: 0x2f6f5a, trousers: 0x2b2d33, pillion: 0xc98a2b, helmet: 0xd8342a }) },
  { id: 'jakarta-loaded', name: 'Moto Jakarta chargée', two: true, dims: [2.0, 0.75, 1.75], weight: 5, maxSpeed: 15, colors: BIKES, make: bike({ load: true, shirt: 0x3c5f96, trousers: 0x5a4a34, helmet: 0xe8b21e }) },
  { id: 'jakarta-parasol', name: 'Moto Jakarta à parasol', two: true, dims: [2.0, 0.9, 2.2], weight: 3, maxSpeed: 14, colors: BIKES, make: bike({ parasol: true, shirt: 0x9c3f6a, trousers: 0x2b2d33 }) },
  { id: 'ndiaga', name: 'Ndiaga Ndiaye', dims: [7.8, 2.15, 2.95], weight: 11, maxSpeed: 15.5, colors: [[WHITE, 1]],
    make: painted({ L: 7.3, W: 2.15, H: 2.42, N: 0.85, h: 1.3, rear: 1.8, windows: 6, load: 7, boy: 0x2f6f8f, roof: 0xf1efe6, nose: 0xf1efe6, hood: 0xf1efe6, art: [ART.ndiaga, ART.ndiagaFront, ART.ndiagaBack] }) },
  { id: 'bus', name: 'Bus urbain', dims: [11.8, 2.55, 3.2], weight: 8, maxSpeed: 15.5, colors: [[WHITE, 1]], make: bus({ L: 11.8, W: 2.55, H: 3.1, ax: [2.7, 3.3], r: 0.5, skirt: 0x1d4f9c, line: 0x7fa6d6, art: ART.bus, artW: 2.4, artH: 0.31, artZ: 1.2, dest: ART.dest }) },
  { id: 'minibus', name: 'Minibus urbain', dims: [7.6, 2.2, 2.85], weight: 10, maxSpeed: 16, colors: [[WHITE, 1]], make: bus({ L: 7.6, W: 2.2, H: 2.75, ax: [2.3, 2.0], r: 0.42, skirt: 0xf3f4f1, line: 0x2f8a57, art: ART.minibus, artW: 1.1, artH: 0.143, artZ: 0.4, dest: ART.destB }) },
  { id: 'box-truck', name: 'Camion de livraison', dims: [7.8, 2.45, 3.4], weight: 5, maxSpeed: 17, colors: [[WHITE, 7], [0x2f6fae, 2], [0xc2321f, 1]], make: boxTruck },
  { id: 'cement-mixer', name: 'Toupie à béton', dims: [9.2, 2.5, 3.6], weight: 0.8, maxSpeed: 15, colors: [[0xf0b418, 4], [WHITE, 4], [0x2a7a4b, 2]], make: mixer },
  { id: 'artic', name: 'Semi-remorque', dims: [15.6, 2.55, 4.0], weight: 0.6, maxSpeed: 15.5, colors: [[WHITE, 6], [0xc2321f, 2], [0x1f4e86, 2]], make: artic },
  { id: 'water-tanker', name: 'Camion-citerne d’eau', dims: [8.6, 2.45, 3.1], weight: 0.5, maxSpeed: 15, colors: [[0x2f8fd0, 5], [WHITE, 5]], make: tanker },
].map(({ q, dims, make = (lod) => car(q, lod), ...t }) => { const [len, wid, hgt] = dims ?? [q.L + 0.04, q.W + 0.01, q.H]; return { len, wid, hgt, make, ...t }; });
