// Gaïndé GT : la supercar du jeu, dessin original. Moteur avant, long capot, cabine reculée, toit noir, poupe tronquée.
// Sa signature : le losange des cars rapides, dans les phares, la calandre et les feux.
import { curve } from './vehicles-geo.js';
import { LAMP } from './vehicles-mat.js';
import { DESSIN, pose } from './vehicles-hero-art.js';
import { iso } from './vehicles-geo.js';
import {
  PEINT, NOIR, PLAST, FOND, ALU, SKAI, PHARE, FEU, STOP, RECUL, cligno, creuser, poser, roue, volant, siege, retro, plaque, vec, balai,
  mix, ramp, smax, smin, poly, split, Skin, join, hem, push, flip, mirror, loft, lathe, tube, rbox, move, Builder,
} from './vehicles-hero-kit.js';
import { planche, sol, aerateur } from './vehicles-hero-cars.js';

const AX = { f: 1.44, r: -1.33 }, ROUE = { f: { r: 0.345, w: 0.255, x: 0.845 }, r: { r: 0.36, w: 0.315, x: 0.83 } };
const LAQUE = { paint: 1, rough: 0.32, metal: 0.55 }, CARBONE = { c: 0x14161a, rough: 0.3, metal: 0.25 }, JAUNE = { c: 0xffd23f, rough: 0.4 };

// ---------- lignes de caisse, le long de z ----------
const capot = curve([[-2.4, 0.87], [-2.1, 0.875], [-1.6, 0.885], [-1.0, 0.88], [-0.3, 0.865], [0.5, 0.86], [1.0, 0.835], [1.5, 0.775], [1.9, 0.69], [2.15, 0.6], [2.4, 0.47]]);
const ailes = curve([[-2.4, 0.84], [-2.05, 0.885], [-1.35, 0.955], [-0.8, 0.89], [-0.1, 0.835], [0.6, 0.845], [1.1, 0.868], [1.5, 0.845], [1.85, 0.755], [2.15, 0.625], [2.4, 0.47]]);
const plan = curve([[-2.4, 0.86], [-1.95, 0.945], [-1.33, 0.992], [-0.75, 0.955], [-0.1, 0.9], [0.55, 0.905], [1.0, 0.945], [1.44, 0.972], [1.85, 0.94], [2.15, 0.87], [2.4, 0.78]]);
const pavillon = curve([[0.95, 0.72], [0.72, 0.85], [0.45, 0.985], [0.18, 1.1], [-0.05, 1.17], [-0.32, 1.208], [-0.6, 1.2], [-0.95, 1.142], [-1.35, 1.035], [-1.75, 0.935], [-2.15, 0.83]]);
const cabine = curve([[0.9, 0.66], [0.45, 0.735], [0, 0.775], [-0.5, 0.77], [-1.0, 0.7], [-1.5, 0.585], [-2.0, 0.47]]);
const nez = (x) => 2.33 - 0.36 * (Math.abs(x) / 0.95) ** 2.4, poupe = (x, y) => -(2.29 - 0.1 * (Math.abs(x) / 0.95) ** 2.2 - 0.3 * Math.max(0, 0.72 - y) + 0.24 * Math.max(0, y - 0.86));
const flanc = (y, z) => {
  const bas = Math.max(0, 0.44 - y), haut = Math.max(0, y - 0.64);
  const creux = 0.05 * ramp(1.0, 0.55, z) * ramp(-0.95, -0.35, z) * Math.exp(-(((y - 0.5) / 0.14) ** 2));          // taille creusée entre les roues
  const pli = 0.013 * Math.exp(-(((y - 0.7 - 0.05 * ramp(0.9, -1.2, z)) / 0.04) ** 2)) * ramp(1.0, 0.6, z) * ramp(-2.1, -1.6, z);
  return plan(z) - 0.7 * bas * bas - 0.55 * haut * haut - 0.08 * haut - creux + pli;
};
const flancCab = (y, z) => cabine(z) - 0.56 * (y - 0.86), wz = (x, z) => z + 0.2 * x * x * ramp(-0.5, 0.5, z);
const caisse = (x, y, z) => {
  const top = mix(capot(z), ailes(z), ramp(0.36, 0.66, x)) - 0.25 * Math.max(0, x - 0.8) ** 1.5;
  let f = smax(y - top, x - flanc(y, z), 0.09);
  f = smax(f, z - (nez(x) - 0.4 * Math.max(0, 0.34 - y) - 0.34 * Math.max(0, y - 0.46)), 0.06);
  f = smax(f, poupe(x, y) - z, 0.045);
  return smax(f, 0.125 - y, 0.03);
};
const habitacle = (x, y, z) => smax(smax(y - (pavillon(wz(x, z)) - 0.12 * x * x + 0.012 * Math.exp(-(((x - 0.32) / 0.2) ** 2)) * ramp(0.2, -0.2, z)), x - flancCab(y, z), 0.1), Math.max(z - 1.2, -2.05 - z), 0.05);
const forme = (x, y, z) => smin(caisse(x, y, z), smax(habitacle(x, y, z), 0.55 - y, 0.05), 0.05);
const dessus = (x, z) => { let y = 1.35; for (let i = 0; i < 70; i++) { const d = forme(Math.abs(x), y, z); if (d < 0.0005) break; y -= Math.max(0.0005, d * 0.7); } return y; };

// ---------- découpes (côté : z, y ; dessus : x, z ; faces : x, y) ----------
const losange = (x, y, w, h, r = 0.006) => poly([[x - w, y], [x, y + h], [x + w, y], [x, y - h]], r);
const vitre = poly([[0.52, 0.89], [0.1, 1.09], [-0.18, 1.135], [-0.55, 1.122], [-0.98, 1.02], [-1.14, 0.955], [-0.55, 0.912]], 0.02), porte = poly([[0.62, 0.98], [0.6, 0.5], [0.5, 0.26], [-0.56, 0.25], [-0.68, 0.46], [-0.74, 0.86], [-0.5, 1.25], [0.1, 1.25]], 0.05);
const phare = poly([[0.5, 2.02], [0.62, 1.98], [0.86, 1.7], [0.87, 1.55], [0.78, 1.62], [0.6, 1.86]], 0.015), bouche = poly([[-0.56, 0.2], [0.56, 0.2], [0.68, 0.33], [0.46, 0.47], [-0.46, 0.47], [-0.68, 0.33]], 0.02), prise = poly([[0.71, 0.2], [0.85, 0.24], [0.86, 0.42], [0.76, 0.36]], 0.015);
const ouie = poly([[0.92, 0.76], [0.8, 0.78], [0.7, 0.44], [0.78, 0.4]], 0.02), sortie = poly([[0.2, 1.36], [0.44, 1.2], [0.46, 1.0], [0.38, 1.02], [0.22, 1.2]], 0.015);
const bandeau = poly([[-0.79, 0.62], [0.79, 0.62], [0.83, 0.785], [-0.83, 0.785]], 0.03), diffuseur = poly([[-0.78, 0.05], [0.78, 0.05], [0.72, 0.38], [0.6, 0.445], [-0.6, 0.445], [-0.72, 0.38]], 0.02);

function peau(cell) {
  const s = new Skin(iso(forme, { x: 1.05, y0: 0.08, y1: 1.3, z0: -2.42, z1: 2.44 }, cell)), libre = (x, y, z) => habitacle(x, y, z) - caisse(x, y, z);
  const cote = s.take((x, y, z) => vitre(z, y), (x, y, z) => flancCab(y, z) - 0.09 - x, libre);
  const pare = s.take((x, y, z) => 0.0 - z, (x, y) => 0.68 - y, (x, y, z) => wz(x, z) - 0.68, (x, y, z) => x - flancCab(y, 0.2) + 0.12, (x, y) => y - 1.115 + 0.1 * x * x, libre);
  const lun = s.take((x, y, z) => z + 0.72, (x, y, z) => -1.62 - z, (x, y, z) => x - flancCab(y, z) + 0.15, libre);
  return { s, cote, pare, lun };
}

export function gainde() {
  const B = new Builder(), G = new Builder(), { s, cote, pare, lun } = peau([0.032, 0.03, 0.046]), both = (m, l) => B.add(m, { ...l, both: true });
  for (const [m, k] of [[cote, 1], [pare, 0], [lun, 1]]) { G.add(push(m, -0.006), { both: true, paint: k }); both(hem(m, 0.022), NOIR); }
  for (const k of ['f', 'r']) {
    const R = ROUE[k].r + 0.038, trou = s.take((x, y, z) => Math.hypot(z - AX[k], y - ROUE[k].r) - R, (x) => 0.68 - x, (x, y) => y - 0.9);
    both(hem(trou, 0.014, [-1, 0, 0]), LAQUE); both(move(hem(trou, 0.32, [-1, 0, 0]), [-0.014, 0, 0]), FOND); both(move(rbox(0.02, 0.66, 2 * R), [0.63, 0.44, AX[k]]), FOND);
  }
  // Toit et montants noirs.
  both(s.take((x, y, z) => 0.94 - y + 0.1 * ramp(-1.2, -1.9, z), (x, y, z) => habitacle(x, y, z) - caisse(x, y, z) - 0.004, (x, y, z) => -1.72 - z, (x, y, z) => z - 0.62), { ...CARBONE, c: 0x0d0e11, rough: 0.16 });
  const bas = s.take((x, y, z) => y - (0.205 + 0.05 * ramp(-1.6, -1.9, z))); both(hem(bas, 0.012), NOIR); both(bas, CARBONE);
  both(loft([1.0, 0.4, -0.3, -0.85].map((z, i) => { const x = flanc(0.2, z) - 0.02, e = i === 0 || i === 3 ? 0.02 : 0.055; return [[x - 0.05, 0.125, z], [x + e, 0.13, z], [x + e, 0.145, z], [x - 0.05, 0.19, z]]; }), { deg: 30 }), CARBONE);

  // Phares : boîtier sombre, trois losanges de lumière en file.
  const optique = s.take((x, y, z) => phare(x, z), (x, y) => 0.45 - y); creuser(B, optique, 0.05, [0, -0.8, -0.35], { c: 0x15171a, rough: 0.35, metal: 0.5 }); G.add(push(optique, -0.002), { both: true, paint: 0.25 });
  [[0.6, 1.93, 0.036], [0.69, 1.82, 0.033], [0.775, 1.705, 0.029]].forEach(([x, z, r]) => both(move(lathe([[-0.02, r * 1.25], [0.006, r * 1.2], [0.01, r]], 4, 20), [x, dessus(x, z) - 0.03, z], [0, -Math.PI / 2 + 0.15, 0.5]), ALU));
  [[0.6, 1.93, 0.036], [0.69, 1.82, 0.033], [0.775, 1.705, 0.029]].forEach(([x, z, r]) => both(move(lathe([[0.008, r], [0.016, 0.001]], 4, 20), [x, dessus(x, z) - 0.03, z], [0, -Math.PI / 2 + 0.15, 0.5]), PHARE));
  both(tube([[0.53, 1.99], [0.62, 1.88], [0.72, 1.73], [0.83, 1.59]].map(([x, z]) => [x, dessus(x, z) - 0.014, z]), 0.0055, 5), PHARE);

  // Calandre : hexagone sombre garni d'un treillis de losanges, lame et prises d'air.
  const gueule = s.take((x, y) => bouche(x, y), (x, y, z) => 1.6 - z); creuser(B, gueule, 0.15, [0, 0, -1]);
  for (let i = -6; i <= 6; i++) for (const g of [-1, 1]) { const x = i * 0.09, a = [x - g * 0.12, 0.215], b = [x + g * 0.12, 0.455]; const dans = (t) => bouche(mix(a[0], b[0], t), mix(a[1], b[1], t)) < 0; let t0 = 0, t1 = 1; while (t0 < 1 && !dans(t0)) t0 += 0.05; while (t1 > t0 && !dans(t1)) t1 -= 0.05; if (t1 - t0 > 0.15) B.add(tube([t0, t1].map((t) => { const X = mix(a[0], b[0], t), Y = mix(a[1], b[1], t); return [X, Y, nez(X) - 0.075 - 0.3 * Math.max(0, 0.34 - Y)]; }), 0.005, 4), CARBONE); }
  creuser(B, s.take((x, y) => prise(x, y), (x, y, z) => 1.5 - z), 0.12, [0, 0, -1]);
  B.add(loft(Array.from({ length: 25 }, (_, j) => { const x = mix(-0.92, 0.92, j / 24), z = nez(x) - 0.02; return [[x, 0.128, z - 0.35], [x, 0.126, z], [x, 0.112, z + 0.012], [x, 0.106, z - 0.35]]; }), { deg: 40 }), CARBONE);
  // Ouïes : derrière les roues avant, et deux sorties d'air sur le capot.
  creuser(B, s.take((x, y, z) => ouie(z, y), (x) => 0.6 - x), 0.09, [-0.9, 0, 0.3]); for (const y of [0.5, 0.58, 0.66]) both(move(rbox(0.05, 0.008, 0.13, 0.003), [flanc(y, 0.78) - 0.05, y, 0.78 + (y - 0.58) * 0.3], [0, -0.35, 0]), JAUNE);
  creuser(B, s.take((x, y, z) => sortie(x, z), (x, y) => 0.6 - y), 0.045, [0, -1, 0]);

  // Poupe : bandeau noir, deux losanges de feu par côté, becquet, diffuseur, deux sorties.
  const IN = [0, 0, 1], arr = (x, y, z) => z + 1.9, bande = s.take((x, y) => bandeau(x, y), arr); both(hem(bande, 0.03, IN), NOIR);
  const noir = new Skin(push(bande, 0.026, IN));
  for (const [x, w, h, look] of [[0.665, 0.125, 0.078, FEU], [0.44, 0.09, 0.056, FEU]]) {
    const L = losange(x, 0.703, w, h), l = losange(x, 0.703, w * 0.52, h * 0.52, 0.003), f = noir.take((a, b) => L(a, b)); both(hem(push(f, -0.02, IN), 0.022, IN, true), look);
    const [centre, tour] = split(push(f, -0.02, IN), (a, b) => l(a, b)); both(tour, look); if (w > 0.1) { B.add(centre, cligno(1)); B.add(mirror(centre), cligno(-1)); } else both(centre, RECUL);
  }
  both(noir.m, { c: 0x0e0f12, rough: 0.22, metal: 0.2 });
  B.add(loft(Array.from({ length: 25 }, (_, j) => { const x = mix(-0.86, 0.86, j / 24), q = Math.abs(x) / 0.86, y = dessus(x, -2.2), z = poupe(x, 0.9); return [[x, y - 0.012, -2.02], [x, y + 0.004, -2.02], [x, y + 0.05 - 0.02 * q ** 4, z - 0.035], [x, y + 0.042 - 0.02 * q ** 4, z - 0.045], [x, y - 0.03, z + 0.02]]; }), { deg: 35 }), CARBONE);
  B.add(move(rbox(0.62, 0.011, 0.012, 0.004), [0, 0.898, -2.335]), STOP);
  both(hem(s.take((x, y) => diffuseur(x, y), (x, y, z) => z + 1.75), 0.02, IN), NOIR); B.add(loft([[0.13, -1.6], [0.17, -1.85], [0.245, -2.08], [0.32, -2.19]].map(([y, z]) => [[-0.72, y, z], [0.72, y, z], [0.72, y + 0.02, z], [-0.72, y + 0.02, z]])), CARBONE); B.add(move(rbox(1.4, 0.17, 0.03, 0.01), [0, 0.375, -2.13]), NOIR);
  for (const x of [0.1, 0.28]) both(loft([x, x + 0.012].map((X) => [[0.11, -1.65], [0.115, -2.12], [0.17, -2.2], [0.33, -2.17], [0.18, -1.85]].map(([y, z]) => [X, y, z]))), CARBONE);
  const exhausts = [];
  for (const x of [0.47, -0.47]) { const at = [x, 0.3, -2.17], rot = [0, Math.PI / 2, 0]; exhausts.push(vec([x, 0.3, -2.26])); B.add(move(lathe([[-0.16, 0.058], [0.055, 0.064], [0.064, 0.068], [0.068, 0.063], [0.06, 0.056], [-0.1, 0.052]], 24, 50), at, rot), { c: 0x3b3f45, rough: 0.22, metal: 1 }); B.add(move(lathe([[-0.06, 0.053], [-0.06, 0.0005]], 16), at, rot), FOND); }

  // Joints de tôle, puis la peinture.
  const f56 = (x) => 0.56 - x; both(s.gap((x, y, z) => porte(z, y), [f56, (x, y) => y - 1.1]), NOIR);
  both(s.gap((x, y, z) => Math.max(x - 0.6 - 0.05 * (z - 1.2), 0.78 - z), [(x, y) => 0.5 - y, (x, y, z) => 0.6 - z, (x, y, z) => z - 2.05]), NOIR); both(s.gap((x, y, z) => z - 1.93 + 0.12 * (y - 0.4), [f56, (x, y) => y - 0.58]), NOIR); both(s.gap((x, y, z) => z + 1.96 - 0.1 * (y - 0.6), [f56, (x, y) => y - 0.9]), NOIR);
  both(s.m, LAQUE);

  // Rétroviseurs, poignées, plaques, essuie-glace.
  retro(B, [0.96, 0.985, 0.5], [0.8, 0.88, 0.54], [0.19, 0.095, 0.11], CARBONE); both(move(rbox(0.012, 0.014, 0.16, 0.005), [flanc(0.78, -0.45) + 0.003, 0.78, -0.45]), CARBONE);
  for (const x0 of [-0.4, 0.08]) B.add(tube(Array.from({ length: 6 }, (_, i) => { const x = x0 + i * 0.085, z = 0.69 - 0.18 * x * x; return [x, dessus(x, z) + 0.012, z]; }), 0.006, 4), NOIR);
  plaque(B, DESSIN.plaque, pose, 'back', [0, 0.532, poupe(0, 0.532) - 0.008], 0.46, 0.098, [0.2, 0, 0]); plaque(B, DESSIN.plaque, pose, 'front', [0, 0.335, 2.325], 0.42, 0.09);

  // Habitacle : doublure, planche, sièges à bande jaune.
  const D = split(join(peau([0.07, 0.06, 0.09]).s.m), (x, y, z) => Math.max(0.35 - y, z - 0.8, -1.35 - z))[0]; B.add(flip(push(D, -0.024)), { c: 0x15161a, rough: 0.9, both: true });
  sol(B, -1.2, 0.75, 0.66, 0.2); planche(B, { zp: 0.66, za: 0.34, y: 0.86, w: 0.68, look: SKAI, bande: JAUNE, ep: 0.2 }); B.add(move(rbox(0.34, 0.04, 0.14, 0.014), [0.36, 0.925, 0.38]), SKAI);
  B.add(move(rbox(0.29, 0.12, 0.014, 0.005), [0.36, 0.86, 0.33], [0.2, 0, 0]), { rough: 0.2, light: LAMP.gauge, uv: pose(DESSIN.ecran, 'back', [0.36, 0.86, 0], 0.28, 0.118) }); B.add(move(rbox(0.22, 0.13, 0.014, 0.006), [0, 0.79, 0.32], [0.2, 0, 0]), { rough: 0.15, light: LAMP.gauge, uv: pose(DESSIN.carte, 'back', [0, 0.79, 0], 0.21, 0.12) });
  for (const x of [-0.58, -0.2, 0.61]) aerateur(B, x, 0.8, 0.338, 0.1); B.add(move(rbox(0.2, 0.26, 1.0, 0.04), [0, 0.42, -0.1]), SKAI); B.add(tube([[0, 0.54, 0.08], [0, 0.62, 0.06]], 0.012, 6), ALU); B.add(move(rbox(0.04, 0.055, 0.04, 0.015), [0, 0.645, 0.055]), JAUNE);
  for (const x of [0.36, -0.36]) siege(B, x, -0.36, 0.4, 0.5, SKAI, { bande: JAUNE, dos: 0.54, incl: -0.3 }); B.add(move(rbox(1.24, 0.5, 0.03), [0, 0.62, -0.98], [-0.35, 0, 0]), SKAI);
  return { B, G, q: { ax: AX, roue: ROUE }, wheel: roue({ jante: 0.74, style: 'alu', n: 6, look: { c: 0x8f959d, rough: 0.24, metal: 0.95 }, seg: 36 }), jante: 0.735, flou: 0x33363b, steering: volant({ r: 0.17, e: 0.016, branche: CARBONE }), volant: [0.36, 0.78, 0.2, 0.36], braquage: 1.9,
    eye: vec([0.36, 1.02, -0.3]), capot: vec([0, 1.04, 0.55]), exhausts, phares: [0.68, 0.68, 1.85] };
}
