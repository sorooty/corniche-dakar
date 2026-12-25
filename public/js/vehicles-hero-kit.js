// Atelier du garage : coque de voiture (volumes lisses découpés), roues, volants, sièges et petites pièces communes aux voitures jouables.
// Même repère que vehicles-hero.js : nez = +z, haut = +y, gauche = +x, origine au sol entre les essieux.
import * as THREE from 'three';
import { mix, sat, ramp, smax, smin, poly, iso, split, Skin, join, hem, push, flip, mirror, loft, lathe, tube, rbox, move, Builder } from './vehicles-geo.js';
import { LAMP } from './vehicles-mat.js';

export const PEINT = { paint: 1, rough: 0.34, metal: 0.35 }, NOIR = { c: 0x0b0c0d, rough: 0.78 }, PLAST = { c: 0x1a1c1e, rough: 0.62 }, FOND = { c: 0x050506, rough: 0.95 };
export const CHROME = { c: 0xd6d9dc, rough: 0.12, metal: 1 }, ALU = { c: 0xb4b8bc, rough: 0.26, metal: 1 }, GOMME = { c: 0x141416, rough: 0.88 }, SKAI = { c: 0x1d1e22, rough: 0.6 }, VERRE = 0.4;
export const PHARE = { c: 0xf4f8ff, rough: 0.12, light: LAMP.head }, FEU = { c: 0xe8140a, rough: 0.16, light: LAMP.tail }, STOP = { c: 0xff1a0c, rough: 0.16, light: LAMP.brake }, RECUL = { c: 0xf2f4f6, rough: 0.2, light: LAMP.reverse };
export const fixe = (c, plus) => ({ c, rough: 0.36, metal: 0.05, ...plus });
export const cligno = (g) => ({ c: 0xff8a10, rough: 0.2, light: g > 0 ? LAMP.left : LAMP.right });
const LONG = [0, Math.PI / 2, 0];                         // axe d'un lathe mis dans la longueur, bout positif vers l'arrière
const AVANT = [0, -Math.PI / 2, 0];                       // idem, bout positif vers l'avant

/** Adoucit les points i0..i1 d'un profil (Catmull-Rom). */
export function lisse(P, i0, i1, k = 4) {
  const o = [];
  P.forEach((b, i) => {
    o.push(b); if (i < i0 || i >= i1) return;
    const a = P[Math.max(i - 1, i0)], c = P[i + 1], d = P[Math.min(i + 2, i1)];
    for (let j = 1; j < k; j++) { const t = j / k; o.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))); }
  });
  return o;
}

/**
 * Coque d'une voiture. q : W, L, body et cab (profils [z, y]), r, rc, rs (rayons), plan(z) = demi-largeur, sect(y, z) = retrait du flanc, cabX(y, z) = demi-largeur des vitres,
 * dlo (contour des vitres latérales), vitres (liste de contours), pare et lunette ({ y0, y1, w0, w1 }), axes, roue.
 */
export function coque(q) {
  const w = q.W / 2, zf = q.L / 2, bodyP = poly(q.body, q.r), cabP = poly(q.cab, q.rc), dlo = poly(q.dlo, q.rDlo ?? 0.03), vitres = q.vitres.map((v) => poly(v, q.rV ?? 0.025));
  const pare = poly([[-q.pare.w0, q.pare.y0], [q.pare.w0, q.pare.y0], [q.pare.w1, q.pare.y1], [-q.pare.w1, q.pare.y1]], q.rP ?? 0.05), lun = poly([[-q.lunette.w0, q.lunette.y0], [q.lunette.w0, q.lunette.y0], [q.lunette.w1, q.lunette.y1], [-q.lunette.w1, q.lunette.y1]], q.rP ?? 0.05);
  const bow = q.bow ?? 0.14, wrap = q.wrap ?? 0.16, crown = q.crown ?? 0.05, flare = q.flare ?? 0.018;
  const arc = (y, z) => { let f = 0; for (const k of ['f', 'r']) { const d = Math.hypot(z - q.ax[k], y - q.roue[k].r) - q.roue[k].r - 0.045; f = Math.max(f, Math.exp(-((Math.max(0, d) / 0.075) ** 2))); } return f; };
  const wide = (y, z) => q.plan(z) - q.sect(y, z) + flare * arc(y, z);
  const caisse = (x, y, z) => smax(bodyP(z + Math.sign(z) * bow * (x / w) ** 2.5 * ramp(0.4, zf, Math.abs(z)), y + crown * (x / w) ** 2), x - wide(y, z), q.rs);
  const cabine = (x, y, z) => smax(cabP(z + wrap * x * x * ramp(0, 0.6, z) - 0.08 * x * x * ramp(-0.6, -1.4, z), y + (q.crownR ?? 0.07) * x * x), x - Math.min(q.cabX(y, z), wide(Math.min(y, q.belt), z) - 0.01), q.rcs ?? 0.08);
  const forme = (x, y, z) => smin(caisse(x, y, z), cabine(x, y, z), q.joint ?? 0.03);
  const mid = q.mid ?? -0.3, ymax = Math.max(...q.cab.map((p) => p[1])) + 0.08;
  /** Peau avec les vitres retirées. */
  const peau = (cell) => {
    const s = new Skin(iso(forme, { x: w + 0.08, y0: 0.1, y1: ymax, z0: -zf - 0.12, z1: zf + 0.12 }, cell)), flanc = [(x, y, z) => q.cabX(y, z) - 0.055 - x, (x, y) => q.belt - 0.06 - y], out = {};
    if (q.jonc) out.jonc = s.take((x, y, z) => dlo(z, y) - q.jonc, ...flanc);
    const cadre = new Skin(out.jonc ? out.jonc : s.take((x, y, z) => dlo(z, y), ...flanc));
    if (out.jonc) { const [a, b] = split(cadre.m, (x, y, z) => dlo(z, y)); cadre.m = a; out.jonc = b; }
    out.cote = vitres.map((v) => cadre.take((x, y, z) => v(z, y))); out.cadre = cadre.m;
    out.pare = s.take((x, y) => pare(x, y), (x, y, z) => mid - z, (x, y, z) => cabine(x, y, z) - caisse(x, y, z)); out.lunette = s.take((x, y) => lun(x, y), (x, y, z) => z - mid, (x, y, z) => cabine(x, y, z) - caisse(x, y, z));
    out.s = s; return out;
  };
  const cote = (f) => { let a = 0, b = 1.4; for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (f(m) < 0) a = m; else b = m; } return a; };
  const outil = {
    forme, wide, peau,
    /** Demi-largeur de la peau en (y, z). */
    flanc: (y, z) => cote((x) => forme(x, y, z)),
    /** Hauteur du capot, du toit ou du coffre en (x, z). */
    dessus: (x, z) => { let y = ymax; for (let i = 0; i < 80; i++) { const d = forme(Math.abs(x), y, z); if (d < 0.0005) break; y -= Math.max(0.0005, d * 0.6); } return y; },
    /** Position z de la face avant (g = 1) ou arrière (g = -1) en (x, y). */
    face: (x, y, g) => { let z = g * (zf + 0.15); for (let i = 0; i < 80; i++) { const d = forme(Math.abs(x), y, z); if (d < 0.0005) break; z -= g * Math.max(0.0005, d * 0.6); } return z; },
    /** Baguette collée au flanc le long de z. */
    baguette: (y, z0, z1, h, e, n = 10) => loft(Array.from({ length: n + 1 }, (_, i) => { const z = mix(z0, z1, i / n), Y = typeof y === 'function' ? y(z) : y, x = cote((v) => forme(v, Y, z)), k = i === 0 || i === n ? 0.3 : 1; return [[x - 0.01, Y - h / 2, z], [x + e * k * 0.7, Y - h / 2, z], [x + e * k, Y, z], [x + e * k * 0.7, Y + h / 2, z], [x - 0.01, Y + h / 2, z]]; }), { deg: 30 }),
  };
  return outil;
}

/** Monte la coque dans B (tôle) et G (verre), avec passages de roue et doublure intérieure. Rend la peau encore à découper. */
export function monter(q, C, B, G, { cell, gros, interieur = SKAI, montant = NOIR } = {}) {
  const P = C.peau(cell), s = P.s, both = (m, look) => B.add(m, { ...look, both: true });
  for (const m of [...P.cote, P.pare, P.lunette]) { G.add(push(m, -0.007), { both: true, paint: VERRE }); both(hem(m, 0.024), NOIR); }
  if (P.jonc) both(push(P.jonc, 0.003), CHROME);
  both(P.cadre, montant);
  for (const k of ['f', 'r']) {
    const W = q.roue[k], R = W.r + 0.045, x0 = W.x - W.w / 2 - 0.09, d = (x, y, z) => Math.hypot(z - q.ax[k], y - W.r);
    if (q.arches) { const bord = new Skin(s.take((x, y, z) => d(x, y, z) - R - q.arches, (x) => 0.5 - x, (x, y) => y - q.belt + 0.03)); bord.take((x, y, z) => d(x, y, z) - R); both(hem(push(bord.m, 0.012), 0.035), PLAST); both(push(bord.m, 0.012), PLAST); }
    const trou = s.take((x, y, z) => d(x, y, z) - R, (x) => x0 - x, (x, y) => y - q.belt + 0.02);
    both(hem(trou, 0.016, [-1, 0, 0]), q.arches ? PLAST : q.bord ?? PEINT); both(move(hem(trou, q.W / 2 - x0 + 0.02, [-1, 0, 0]), [-0.014, 0, 0]), FOND);
    both(move(rbox(0.02, R * 1.5, 2 * R + 0.04), [x0 + 0.01, W.r + 0.12, q.ax[k]]), FOND);
  }
  // Doublure : la même peau, plus grossière, retournée. Vue seulement de l'habitacle.
  const D = C.peau(gros), z0 = q.arriere ?? -1.5, z1 = q.avant ?? 1.0;
  const [dedans] = split(join(D.s.m, D.cadre, ...(D.jonc ? [D.jonc] : [])), (x, y, z) => Math.max(0.3 - y, z - z1, z0 - z)), [ciel, bas] = split(dedans, (x, y) => q.belt + 0.03 - y);
  both(flip(push(bas, -0.026)), interieur); both(flip(push(ciel, -0.026)), q.ciel ?? { c: 0xb9b4a8, rough: 0.92, ao: 0.8 });
  // Garniture des montants de pare-brise, pour une arête nette vue du siège.
  const { y0: a, y1: b, w0, w1 } = q.pare, G1 = q.ciel ?? { c: 0x8d887d, rough: 0.92 };
  both(loft([0, 0.3, 0.6, 0.85, 1].map((t) => { const y = mix(a + 0.01, b, t), x = mix(w0, w1, t) + 0.012, z = C.face(x, y, 1) - 0.036, X = q.cabX(y, 0) - 0.04 - x; return [[x - 0.018, y, z], [x + X, y, z - 0.035], [x + X, y, z - 0.085], [x + X * 0.6, y, z - 0.1], [x - 0.016, y, z - 0.05]]; }), { deg: 40 }), G1);
  return s;
}

/** Demi-plans d'un polygone convexe aux coins coupés de c : découpe exacte, même dans de grands triangles plats. */
export function pans(P, c = 0.05) {
  const n = P.length, Q = P.flatMap((b, i) => { const a = P[(i + n - 1) % n], d = P[(i + 1) % n], v = (e, k) => { const l = Math.hypot(e[0] - b[0], e[1] - b[1]); return [b[0] + ((e[0] - b[0]) / l) * k, b[1] + ((e[1] - b[1]) / l) * k]; }, p = v(a, c), r = v(d, c); return c ? [p, [(p[0] + r[0]) / 2 * 0.42 + b[0] * 0.58, (p[1] + r[1]) / 2 * 0.42 + b[1] * 0.58], r] : [b]; });
  let aire = 0; Q.forEach((a, i) => { const b = Q[(i + 1) % Q.length]; aire += a[0] * b[1] - b[0] * a[1]; }); const w = Math.sign(aire);
  return Q.map((a, i) => { const b = Q[(i + 1) % Q.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = ((b[1] - a[1]) / l) * w, ny = (-(b[0] - a[0]) / l) * w, d = nx * a[0] + ny * a[1]; return (u, v) => nx * u + ny * v - d; });
}
/** Pièce extrudée en travers, de -w à w. pts = [z, y]. */
export const traverse = (pts, w, deg = 35) => loft([-w, w].map((x) => pts.map(([z, y]) => [x, y, z])), { deg });
/** Profil [dehors, hauteur] suivi le long d'un chemin [x, z] ; plein cintre symétrique. */
export function balai(demi, section, deg = 40) {
  const P = [...demi.slice(1).reverse().map(([x, z]) => [-x, z]), ...demi], n = P.length;
  return loft(P.map(([x, z], i) => { const a = P[Math.max(i - 1, 0)], b = P[Math.min(i + 1, n - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), s = demi[0][1] > 0 ? 1 : -1, nx = (-(b[1] - a[1]) / l) * s, nz = ((b[0] - a[0]) / l) * s; return section.map(([o, y]) => [x + nx * o, y, z + nz * o]); }), { deg });
}
/** Creux avec parois et fond. */
export const creuser = (B, m, d, dir, fond = FOND, paroi = NOIR) => { B.add(hem(m, d, dir), { ...paroi, both: true }); B.add(push(m, d * 0.95, dir), { ...fond, both: true }); };
/** Verre ou panneau légèrement enfoncé. */
export const poser = (B, m, look, d = 0.012) => { B.add(hem(m, d), { ...NOIR, both: true }); B.add(push(m, -d * 0.7), { ...look, both: true }); };
/** Phare rond : cerclage, cuvelage, ampoule. */
export function phareRond(B, G, at, r, cercle = CHROME, seg = 22) {
  const both = { both: true }, put = (m, look) => B.add(move(m, at, AVANT), { ...look, ...both });
  put(lathe([[-0.06, r * 1.02], [0.012, r * 1.12], [0.024, r * 1.07], [0.018, r * 0.97], [-0.01, r * 0.94]], seg, 50), cercle);
  put(lathe([[-0.005, r * 0.95], [-0.03, r * 0.7], [-0.05, 0.001]], seg, 60), { c: 0xaab0b6, rough: 0.16, metal: 1 }); put(lathe([[-0.045, r * 0.5], [0.0, r * 0.42], [0.014, 0.001]], 14, 60), PHARE);
  G.add(move(lathe([[0.008, r * 0.96], [0.02, r * 0.6], [0.026, 0.001]], seg, 60), at, AVANT), { both: true, paint: 0.25 });
}
/** Feu rond arrière. */
export const feuRond = (B, at, r, look, cercle = CHROME, g = 0) => { const put = (m, l) => B.add(move(m, at, LONG), g ? l : { ...l, both: true }); put(lathe([[-0.05, r * 1.0], [0.012, r * 1.14], [0.02, r * 1.05], [0.012, r]], 18, 50), cercle); put(lathe([[0.008, r], [0.022, r * 0.6], [0.026, 0.001]], 18, 60), look); };

// ---------- roues : rayon et largeur 1, axe x, extérieur +x ----------
/** style : 'alu' (branches), 'tole' (jante percée), 'enjo' (enjoliveur chromé). */
export function roue({ jante = 0.66, style = 'tole', n = 5, look = ALU, moyeu = CHROME, blanc = 0, crampons = false, seg = 28 }) {
  const W = new Builder(), r = jante, a = (i, k = n) => (i / k) * Math.PI * 2;
  W.add(lathe([[-0.4, r], [-0.48, r + 0.08], [-0.48, 0.91], [-0.38, 0.99], [-0.1, 1], [-0.09, 0.98], [0.09, 0.98], [0.1, 1], [0.38, 0.99], [0.48, 0.91], [0.485, r + 0.1], [0.45, r + 0.02], [0.41, r]], seg, 38), GOMME);
  if (blanc) W.add(lathe([[0.489, r + 0.11], [0.494, r + 0.13], [0.493, r + 0.13 + blanc], [0.487, r + 0.15 + blanc]], seg, 60), { c: 0xe9e6dc, rough: 0.7 });
  if (crampons) for (let i = 0; i < 20; i++) for (const g of [-1, 1]) W.add(move(rbox(0.3, 0.05, 0.16), [g * 0.36, Math.cos(a(i + (g > 0 ? 0.5 : 0), 20)) * 0.985, Math.sin(a(i + (g > 0 ? 0.5 : 0), 20)) * 0.985], [a(i + (g > 0 ? 0.5 : 0), 20), 0, 0]), GOMME);
  W.add(lathe([[0.4, r - 0.005], [0.45, r + 0.015], [0.455, r - 0.015], [0.4, r - 0.05], [0.0, r - 0.09], [-0.4, r]], seg, 40), look);
  if (style === 'alu') {
    for (let i = 0; i < n; i++) { const c = Math.cos(a(i)), s = Math.sin(a(i)); W.add(loft([[0.1, 0.1, 0.2, 0.33], [r * 0.55, 0.075, 0.16, 0.38], [r - 0.05, 0.12, 0.2, 0.42]].map(([R, k, t, x]) => [[x - t, -k], [x - 0.03, -k], [x, -k * 0.55], [x, k * 0.55], [x - 0.03, k], [x - t, k]].map(([X, u]) => [X, c * R - s * u, s * R + c * u])), { deg: 25, caps: false }), look); }
    W.add(lathe([[0.2, 0.17], [0.36, 0.15], [0.385, 0.09], [0.385, 0.001]], 16, 30), look);
  } else {
    W.add(lathe([[0.1, r - 0.08], [0.22, r * 0.78], [0.31, r * 0.66], [0.27, r * 0.45], [0.3, 0.001]], seg, 30), look);
    if (style === 'tole') for (let i = 0; i < n; i++) W.add(move(lathe([[0, 0.052], [0.012, 0.001]], 8), [0.285, Math.cos(a(i)) * r * 0.76, Math.sin(a(i)) * r * 0.76], [0, 0, 0.62 * Math.cos(a(i))]), FOND);
    const m = style === 'enjo' ? r * 0.62 : r * 0.34;
    W.add(lathe([[0.26, m], [0.36, m * 0.93], [0.4, m * 0.7], [0.385, m * 0.55], [0.44, m * 0.36], [0.47, 0.001]], 20, 35), moyeu);
    if (style !== 'enjo') for (let i = 0; i < 5; i++) W.add(move(lathe([[0, 0.032], [0.04, 0.03], [0.045, 0.001]], 6), [0.29, Math.cos(a(i, 5)) * r * 0.46, Math.sin(a(i, 5)) * r * 0.46]), ALU);
  }
  return W.geometry();
}
/** Frein : disque et fond sombre. */
export function frein() {
  const D = new Builder();
  D.add(lathe([[0.02, 0.2], [0.03, 0.55], [0.08, 0.55], [0.085, 0.2]], 24, 30), { c: 0x6d6f73, rough: 0.4, metal: 0.9, light: LAMP.disc }); D.add(lathe([[-0.3, 0.64], [-0.31, 0.001]], 16), FOND);
  D.add(move(rbox(0.16, 0.2, 0.32, 0.03), [0.06, 0.47, 0]), PLAST); return D.geometry();
}

// ---------- habitacle ----------
/** Volant : r rayon, couleur, deux ou trois branches, moyeu. */
export function volant({ r = 0.18, e = 0.015, jante = SKAI, branche = ALU, n = 3, corne = 0 } = {}) {
  const S = new Builder(); S.add(tube(Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r, 0]; }), e, 7), jante);
  for (const a of n === 2 ? [0.12, Math.PI - 0.12] : [0, Math.PI, -Math.PI / 2]) S.add(loft([0.03, r].map((R, i) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const k = (i ? 0.011 : 0.018) * u; return [Math.cos(a) * R - Math.sin(a) * k, Math.sin(a) * R + Math.cos(a) * k, v * 0.004 + (i ? 0 : -0.02)]; }))), branche);
  S.add(move(lathe([[-0.05, 0.03], [0.012, 0.052], [0.028, 0.045], [0.032, 0.001]], 16, 45), [0, 0, 0], AVANT), jante);
  if (corne) S.add(tube(Array.from({ length: 21 }, (_, i) => { const a = (i / 20) * Math.PI * 2; return [Math.cos(a) * corne, Math.sin(a) * corne, 0.012]; }), 0.005, 5), CHROME);
  return S.geometry();
}
export function siege(B, x, z, y, w, look, { tete = true, dos = 0.58, bande, incl = -0.2, galon, pied = 0.28 } = {}) {
  const put = (m, at, l, rot) => B.add(move(m, at, rot), l), top = y + 0.06;
  put(rbox(w, 0.15, 0.5, 0.05), [x, y, z], look, [-0.08, 0, 0]); put(rbox(w * 0.94, dos, 0.12, 0.05), [x, top + dos / 2, z - 0.25 + incl * dos * 0.5], look, [incl, 0, 0]);
  if (bande) { put(rbox(w * 0.5, 0.012, 0.44, 0.004), [x, y + 0.073, z], bande, [-0.08, 0, 0]); put(rbox(w * 0.5, dos * 0.82, 0.012, 0.004), [x, top + dos / 2, z - 0.187 + incl * dos * 0.5], bande, [incl, 0, 0]); }
  if (galon) put(rbox(w * 0.96, 0.02, 0.125, 0.008), [x, top + dos * 0.93, z - 0.25 + incl * dos * 0.93], galon, [incl, 0, 0]);
  if (tete) put(rbox(w * 0.5, 0.17, 0.09, 0.035), [x, top + dos + 0.1, z - 0.25 + incl * (dos + 0.1)], look, [incl, 0, 0]);
  B.add(move(rbox(w * 0.8, y - pied, 0.4), [x, (y + pied) / 2, z]), FOND);
}
/** Compteur à aiguille, face au conducteur (vers l'arrière). */
export function cadran(B, at, r, { fond = { c: 0x101214, rough: 0.5 }, cercle = CHROME, aiguille = 0.6, rot = [0.2, 0, 0], n = 9 } = {}) {
  const put = (m, look, a = [0, 0, 0], q = [0, 0, 0]) => B.add(move(move(m, a, q), at, rot), look);
  put(lathe([[-0.01, r * 1.08], [0.01, r * 1.08], [0.012, r * 0.98], [0, r * 0.96]], 20, 50), cercle, [0, 0, 0], LONG); put(lathe([[0.001, r * 0.97], [0.001, 0.0005]], 20), fond, [0, 0, 0], LONG);
  for (let i = 0; i < n; i++) { const a = mix(-2.2, 2.2, i / (n - 1)); put(rbox(r * 0.05, r * 0.2, 0.002), { c: 0xf4f1e6, light: LAMP.gauge }, [-Math.sin(a) * r * 0.8, Math.cos(a) * r * 0.8, -0.003], [0, 0, a]); }
  const a = aiguille; put(rbox(r * 0.06, r * 0.75, 0.002), { c: 0xff5a1a, light: LAMP.gauge }, [-Math.sin(a) * r * 0.3, Math.cos(a) * r * 0.3, -0.005], [0, 0, a]);
}
/** Rétroviseur extérieur, posé sur la porte. at = centre de la coquille. */
export function retro(B, at, pied, [l, h, p], look, tige = NOIR) {
  const both = { both: true };
  B.add(move(rbox(l, h, p, Math.min(l, h, p) * 0.38, [1, 1, 1], 2), at), { ...look, ...both }); B.add(move(rbox(l * 0.84, h * 0.78, 0.006, 0.002), [at[0], at[1], at[2] - p / 2 - 0.001]), { c: 0xffffff, rough: 0.02, metal: 1, ...both });
  B.add(tube([pied, [(pied[0] + at[0]) / 2, (pied[1] + at[1]) / 2 + 0.006, (pied[2] + at[2]) / 2], at], 0.012, 6), { ...tige, ...both });
}
export const retroInt = (B, y, z) => { B.add(move(rbox(0.22, 0.065, 0.025, 0.01), [0, y, z], [0.12, 0.1, 0]), NOIR); B.add(move(rbox(0.2, 0.05, 0.004), [0, y, z - 0.013], [0.12, 0.1, 0]), { c: 0xffffff, rough: 0.03, metal: 1 }); B.add(tube([[0, y + 0.02, z + 0.01], [0, y + 0.07, z + 0.06]], 0.008, 5), NOIR); };
export const plaque = (B, rect, lay, face, at, w, h, rot = [0, 0, 0]) => { B.add(move(rbox(w + 0.03, h + 0.03, 0.012, 0.004), at, rot), NOIR); const g = face === 'front' ? 1 : -1; B.add(move(rbox(w, h, 0.006), [at[0], at[1], at[2] + g * 0.007], rot), { rough: 0.45, uv: lay(rect, face, at, w, h) }); };
/** Essuie-glaces couchés au pied du pare-brise. */
export const essuie = (B, C, z, xs, l = 0.45) => { for (const x0 of xs) B.add(tube(Array.from({ length: 6 }, (_, i) => { const x = x0 + (i / 5) * l, Z = z(x); return [x, C.dessus(x, Z) + 0.012, Z]; }), 0.006, 4), NOIR); };
/** Pot d'échappement. */
export const pot = (B, [x, y, z], r = 0.028) => B.add(move(lathe([[-0.25, r], [0, r], [0, r * 0.8], [-0.1, r * 0.75], [-0.1, 0.001]], 12, 50), [x, y, z], LONG), { c: 0x8c9094, rough: 0.35, metal: 1 });
export const vec = (a) => new THREE.Vector3(...a);
export { mix, sat, ramp, smax, smin, poly, split, Skin, join, hem, push, flip, mirror, loft, lathe, tube, rbox, move, Builder };
