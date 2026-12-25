// Les berlines du garage : Ndar (citadine), Médina 74 (classique) et Teranga (4x4). Modèles originaux.
import { curve } from './vehicles-geo.js';
import { LAMP } from './vehicles-mat.js';
import { DESSIN, pose } from './vehicles-hero-art.js';
import {
  PEINT, NOIR, PLAST, FOND, CHROME, ALU, GOMME, SKAI, PHARE, FEU, STOP, RECUL, fixe, cligno, lisse, coque, monter, traverse, balai, creuser, poser, phareRond, feuRond, roue, volant, siege, cadran, retro, retroInt, plaque, essuie, pot, vec,
  ramp, poly, Skin, hem, push, mirror, loft, lathe, tube, rbox, move, Builder,
} from './vehicles-hero-kit.js';

export const DEVANT = [0, 0, -1], DEDANS = [0, 0, 1];
export const devant = (z) => (x, y, c) => z - c, derriere = (z) => (x, y, c) => c + z, face = (p) => (x, y) => p(x, y);
export const deux = (B, m, l) => { B.add(m, l(1)); B.add(mirror(m), l(-1)); };
/** Joints de portes. */
export const joints = (s, B, portes, haut) => { for (const p of portes) { const d = poly(p, 0.045); B.add(s.gap((x, y, z) => d(z, y), [(x) => 0.5 - x, (x, y) => y - haut]), { ...NOIR, both: true }); } };
export const poignees = (B, C, y, zs, look) => { for (const z of zs) { const x = C.flanc(y, z); B.add(move(rbox(0.022, 0.026, 0.15, 0.009), [x + 0.012, y, z]), { ...look, both: true }); B.add(move(rbox(0.006, 0.04, 0.1, 0.002), [x + 0.001, y - 0.004, z]), { ...NOIR, both: true }); } };
/** Tableau de bord et tablier. zp : pied de pare-brise, za : face de la planche. */
export function planche(B, { zp, za, y, w, look, bande, ep = 0.2 }) {
  B.add(traverse([[zp, y - 0.01], [za + 0.03, y + 0.006], [za, y - 0.012], [za + 0.012, y - ep * 0.55], [za + 0.06, y - ep], [za + 0.2, y - ep - 0.05], [za + 0.24, 0.25], [zp, 0.25]], w, 40), look);
  if (bande) B.add(move(rbox(w * 1.9, 0.03, 0.012, 0.004), [0, y - 0.075, za + 0.002]), bande);
}
export const sol = (B, z0, z1, w, y = 0.28) => B.add(move(rbox(w * 2, 0.03, z1 - z0), [0, y, (z0 + z1) / 2]), { c: 0x17181a, rough: 0.95 });
export const aerateur = (B, x, y, z, l = 0.13) => { B.add(move(rbox(l, 0.05, 0.01, 0.004), [x, y, z]), PLAST); for (const q of [-0.012, 0.004]) B.add(move(rbox(l * 0.86, 0.006, 0.012), [x, y + q, z - 0.003]), ALU); };

// ------------------------------------------------------------------ Ndar : citadine cinq portes, toit clair
export function ndar() {
  const ax = { f: 1.24, r: -1.23 }, W = { r: 0.305, w: 0.2, x: 0.735 }, plan = curve([[-1.95, 0.74], [-1.6, 0.815], [-1.15, 0.845], [0, 0.838], [1.15, 0.845], [1.55, 0.815], [1.95, 0.71]]);
  const q = {
    W: 1.72, L: 3.9, belt: 0.965, ax, roue: { f: W, r: W }, r: 0.1, rc: 0.09, rs: 0.13, plan, arches: 0.045, flare: 0.02, avant: 0.95, arriere: -1.7, bow: 0.17, mid: -0.3,
    body: lisse([[1.93, 0.36], [1.96, 0.56], [1.9, 0.73], [1.68, 0.86], [1.05, 0.965], [-1.55, 1.0], [-1.86, 0.95], [-1.95, 0.78], [-1.93, 0.36], [-1.78, 0.2], [1.8, 0.2]], 0, 4, 3),
    cab: lisse([[1.24, 0.9], [0.5, 1.385], [0.18, 1.475], [-0.35, 1.5], [-1.1, 1.455], [-1.56, 1.36], [-1.87, 0.98], [-1.8, 0.7], [1.15, 0.7]], 0, 5, 3),
    sect: (y, z) => 0.5 * Math.max(0, 0.42 - y) ** 2 + 0.2 * Math.max(0, y - 0.72) + 0.026 * Math.exp(-(((y - 0.47) / 0.09) ** 2)) * ramp(1.0, 0.6, z) * ramp(-1.0, -0.6, z) - 0.012 * Math.exp(-(((y - 0.78 + 0.02 * z) / 0.03) ** 2)) * ramp(1.7, 1.2, z),
    cabX: (y, z) => 0.745 - 0.36 * (y - 0.95) - 0.05 * ramp(-0.9, -1.8, z),
    dlo: [[1.03, 0.985], [0.42, 1.375], [0.08, 1.425], [-0.9, 1.41], [-1.34, 1.33], [-1.5, 1.09], [-1.0, 1.03]],
    vitres: [[[0.84, 1.005], [0.4, 1.35], [0.06, 1.402], [-0.25, 1.402], [-0.25, 1.018]], [[-0.32, 1.02], [-0.32, 1.4], [-0.88, 1.388], [-1.07, 1.355], [-1.12, 1.045]], [[-1.17, 1.055], [-1.12, 1.345], [-1.31, 1.3], [-1.44, 1.1]]],
    pare: { y0: 0.985, y1: 1.41, w0: 0.66, w1: 0.525 }, lunette: { y0: 1.07, y1: 1.36, w0: 0.6, w1: 0.5 },
  };
  const C = coque(q), B = new Builder(), G = new Builder(), s = monter(q, C, B, G, { cell: [0.1, 0.08, 0.115], gros: [0.18, 0.13, 0.22] }), both = (m, l) => B.add(m, { ...l, both: true });
  // Bas de caisse et boucliers en plastique sombre.
  const bas = s.take((x, y, z) => y - 0.3 - 0.05 * ramp(1.4, 1.8, Math.abs(z))); both(hem(bas, 0.012), NOIR); both(push(bas, 0.004), PLAST);
  // Face avant : phares ronds dans un cadre souple, bandeau noir, grande prise d'air.
  const phare = s.take(face(poly([[0.42, 0.64], [0.76, 0.66], [0.76, 0.82], [0.6, 0.84], [0.42, 0.79]], 0.06)), devant(1.45));
  creuser(B, phare, 0.045, DEVANT, { c: 0x202326, rough: 0.35, metal: 0.5 }); G.add(push(phare, -0.002), { both: true, paint: 0.25 });
  { const z = C.face(0.61, 0.74, 1), rot = [0, -Math.PI / 2 + 0.28, 0.2]; both(move(lathe([[-0.06, 0.075], [-0.01, 0.08], [-0.008, 0.068], [-0.03, 0.064]], 22, 50), [0.61, 0.742, z - 0.035], rot), PHARE); both(move(lathe([[-0.05, 0.05], [-0.02, 0.036], [-0.012, 0.001]], 16, 60), [0.61, 0.742, z - 0.035], rot), PHARE); }
  poser(B, s.take(face(poly([[-0.43, 0.7], [0.43, 0.7], [0.43, 0.765], [-0.43, 0.765]], 0.015)), devant(1.3)), { c: 0x101214, rough: 0.25 }, 0.02);
  creuser(B, s.take(face(poly([[-0.5, 0.27], [0.5, 0.27], [0.58, 0.47], [-0.58, 0.47]], 0.03)), devant(1.3)), 0.08, DEVANT);
  for (const y of [0.34, 0.41]) B.add(balai([0, 0.15, 0.3, 0.45, 0.52].map((x) => [x, C.face(x, y, 1) - 0.035]), [[0, -0.008], [0.012, 0], [0, 0.008], [-0.02, 0]].map(([o, h]) => [o, y + h])), PLAST);
  deux(B, s.take(face(poly([[0.6, 0.5], [0.76, 0.505], [0.76, 0.56], [0.6, 0.545]], 0.01)), devant(1.45)), cligno);
  // Arrière : feux verticaux, hayon, bouclier.
  const feu = s.take(face(poly([[0.6, 0.77], [0.79, 0.77], [0.755, 1.05], [0.65, 1.05]], 0.03)), derriere(1.62)); both(hem(feu, 0.02), NOIR);
  { const f = new Skin(push(feu, -0.004)); deux(B, f.take((x, y) => 0.86 - y, (x, y) => y - 0.9), cligno); both(f.m, FEU); }
  creuser(B, s.take(face(poly([[-0.36, 0.6], [0.36, 0.6], [0.33, 0.76], [-0.33, 0.76]], 0.02)), derriere(1.3)), 0.03, DEDANS, PLAST);
  both(s.gap((x, y) => Math.max(x - 0.585 + 0.1 * (y - 0.8), 0.5 - y), [derriere(1.35), (x, y) => y - 1.44]), NOIR);
  poser(B, s.take(face(poly([[-0.62, 0.36], [0.62, 0.36], [0.66, 0.47], [-0.66, 0.47]], 0.02)), derriere(1.3)), PLAST);
  joints(s, B, [[[0.8, 1.5], [0.98, 0.95], [0.86, 0.36], [-0.285, 0.36], [-0.285, 1.5]], [[-0.285, 1.5], [-0.285, 0.36], [-0.8, 0.36], [-1.0, 0.7], [-1.15, 1.0], [-1.1, 1.5]]], 1.02);
  both(s.gap((x, y, z) => Math.max(x - 0.67, 0.99 - z, z - 1.72), [(x, y) => 0.76 - y, (x, y, z) => 0.8 - z, (x, y) => y - 0.99]), NOIR);
  // Toit clair, au-dessus des vitres.
  const CLAIR = fixe(0xf1ede2), toit = s.take((x, y, z) => 1.4 - 0.03 * x * x - y - 0.16 * ramp(-1.0, -1.7, z), (x, y, z) => z - 0.6); both(toit, CLAIR); both(s.m, PEINT);
  B.add(loft([-0.5, -0.3, 0, 0.3, 0.5].map((x) => { const k = 0.04 * Math.abs(x); return [[x, 1.43 - k, -1.4], [x, 1.425 - k, -1.62], [x, 1.405 - k, -1.72], [x, 1.385 - k, -1.62], [x, 1.35 - k, -1.45]]; }), { deg: 40 }), CLAIR); B.add(move(rbox(0.34, 0.016, 0.012, 0.004), [0, 1.392, -1.71]), STOP);
  poignees(B, C, 0.855, [-0.12, -0.86], PEINT);
  retro(B, [0.93, 1.03, 0.66], [0.74, 0.99, 0.68], [0.18, 0.115, 0.1], CLAIR); essuie(B, C, (x) => 1.05 - 0.1 * x * x, [-0.5, 0.02], 0.46); B.add(tube([[0, 1.48, -1.2], [0, 1.55, -1.38]], 0.006, 5), NOIR);
  plaque(B, DESSIN.plaque, pose, 'back', [0, 0.69, C.face(0, 0.69, -1) + 0.015], 0.46, 0.098); plaque(B, DESSIN.plaque, pose, 'front', [0, 0.55, C.face(0, 0.55, 1) + 0.006], 0.46, 0.098);
  for (const g of [1, -1]) B.add(move(rbox(0.07, 0.04, 0.02, 0.005), [g * 0.52, 0.415, C.face(0.52, 0.415, -1) - 0.002]), g > 0 ? RECUL : FEU); pot(B, [-0.5, 0.26, -1.9]);
  // Habitacle
  const SG = { c: 0x34383d, rough: 0.9 }; sol(B, -1.6, 0.9, 0.7);
  planche(B, { zp: 1.12, za: 0.52, y: 0.95, w: 0.69, look: SKAI, bande: { paint: 1, rough: 0.35 } }); B.add(move(rbox(0.34, 0.03, 0.14, 0.014), [0.36, 1.045, 0.56]), SKAI);
  B.add(move(rbox(0.3, 0.13, 0.015, 0.005), [0.36, 0.985, 0.535], [0.2, 0, 0]), { rough: 0.2, light: LAMP.gauge, uv: pose(DESSIN.ecran, 'back', [0.36, 0.985, 0], 0.29, 0.125) }); B.add(move(rbox(0.23, 0.14, 0.014, 0.006), [0, 1.0, 0.52], [0.12, 0, 0]), { rough: 0.15, light: LAMP.gauge, uv: pose(DESSIN.carte, 'back', [0, 1.0, 0], 0.222, 0.128) });
  for (const x of [-0.58, -0.19, 0.6]) aerateur(B, x, 0.905, 0.518, 0.1); B.add(move(rbox(0.2, 0.16, 0.8, 0.04), [0, 0.42, 0.1]), SKAI); B.add(tube([[0, 0.5, 0.25], [0, 0.62, 0.22]], 0.012, 6), ALU); B.add(move(rbox(0.045, 0.06, 0.045, 0.015), [0, 0.65, 0.215]), CLAIR);
  for (const x of [0.36, -0.36]) siege(B, x, -0.12, 0.52, 0.5, SG, { bande: fixe(0xc9c3b4, { rough: 0.9 }), dos: 0.56 }); siege(B, 0, -0.98, 0.54, 1.2, SG, { tete: false, dos: 0.44 }); retroInt(B, 1.33, 0.36);
  return { B, G, q, wheel: roue({ jante: 0.7, style: 'alu', n: 6, look: { c: 0xd2d5d8, rough: 0.28, metal: 0.9 }, seg: 26 }), jante: 0.7, flou: 0x8c9094, steering: volant({ r: 0.175, e: 0.016 }), volant: [0.36, 0.9, 0.36, 0.42], braquage: 2.2,
    eye: vec([0.36, 1.2, -0.06]), capot: vec([0, 1.08, 0.95]), exhausts: [vec([-0.5, 0.26, -1.95])], phares: [0.61, 0.74, 1.85] };
}

// ------------------------------------------------------------------ Médina 74 : berline droite, chromes, phares ronds
export function medina() {
  const ax = { f: 1.33, r: -1.24 }, W = { r: 0.315, w: 0.165, x: 0.725 }, plan = curve([[-2.2, 0.805], [-1.7, 0.835], [-1.0, 0.85], [0.6, 0.85], [1.6, 0.835], [2.2, 0.8]]);
  const q = {
    W: 1.72, L: 4.36, belt: 0.935, ax, roue: { f: W, r: W }, r: 0.035, rc: 0.055, rs: 0.05, rcs: 0.06, plan, flare: 0.006, avant: 0.85, arriere: -1.5, bow: 0.045, wrap: 0.12, crown: 0.022, crownR: 0.05, mid: -0.3, jonc: 0.016, rDlo: 0.03, rP: 0.045,
    body: [[2.13, 0.4], [2.16, 0.52], [2.17, 0.84], [2.1, 0.89], [1.05, 0.925], [-1.3, 0.945], [-2.08, 0.915], [-2.18, 0.86], [-2.12, 0.5], [-2.02, 0.28], [2.0, 0.28]],
    cab: lisse([[0.98, 0.88], [0.5, 1.33], [0.32, 1.39], [-0.3, 1.405], [-0.82, 1.385], [-1.04, 1.32], [-1.42, 0.9], [-1.35, 0.7], [0.9, 0.7]], 1, 5, 3),
    sect: (y) => 0.35 * Math.max(0, 0.4 - y) ** 2 + 0.05 * Math.max(0, 0.74 - y) + 0.12 * Math.max(0, y - 0.8), cabX: (y) => 0.745 - 0.27 * (y - 0.94),
    dlo: [[0.83, 0.965], [0.42, 1.31], [0.24, 1.335], [-0.8, 1.335], [-0.98, 1.27], [-1.2, 0.965]],
    vitres: [[[0.54, 0.98], [0.54, 1.18], [0.75, 0.98]], [[0.515, 0.98], [0.515, 1.205], [0.4, 1.292], [0.23, 1.317], [-0.21, 1.317], [-0.21, 0.98]], [[-0.27, 0.98], [-0.27, 1.317], [-0.79, 1.317], [-0.82, 0.98]], [[-0.855, 0.98], [-0.83, 1.305], [-0.965, 1.255], [-1.155, 0.98]]],
    pare: { y0: 0.955, y1: 1.325, w0: 0.69, w1: 0.575 }, lunette: { y0: 0.965, y1: 1.31, w0: 0.66, w1: 0.56 },
  };
  const C = coque(q), B = new Builder(), G = new Builder(), CREME = { c: 0xcdbb98, rough: 0.62 }, s = monter(q, C, B, G, { cell: [0.11, 0.075, 0.12], gros: [0.18, 0.13, 0.22], interieur: CREME }), both = (m, l) => B.add(m, { ...l, both: true });
  // Calandre pleine largeur : cadre chromé, barrettes, deux phares ronds de tailles différentes par côté.
  const bouche = s.take(face(poly([[-0.76, 0.6], [0.76, 0.6], [0.77, 0.83], [-0.77, 0.83]], 0.03)), devant(1.5)), zg = (x) => C.face(x, 0.72, 1);
  creuser(B, bouche, 0.075, DEVANT, { c: 0x121314, rough: 0.6 }, CHROME);
  for (const y of [0.595, 0.835]) B.add(balai([0, 0.4, 0.77].map((x) => [x, C.face(x, 0.7, 1)]), [[-0.01, -0.012], [0.014, -0.008], [0.014, 0.008], [-0.01, 0.012]].map(([o, h]) => [o, y + h])), CHROME); both(move(rbox(0.022, 0.25, 0.03, 0.008), [0.775, 0.715, zg(0.77) - 0.004]), CHROME);
  for (let i = 0; i < 7; i++) B.add(move(rbox(0.62, 0.007, 0.03, 0.002), [0, 0.63 + i * 0.0285, zg(0) - 0.035]), CHROME); for (const x of [-0.16, 0.16]) B.add(move(rbox(0.012, 0.22, 0.034), [x, 0.715, zg(0) - 0.034]), CHROME);
  phareRond(B, G, [0.625, 0.715, zg(0.62) - 0.005], 0.098); phareRond(B, G, [0.42, 0.715, zg(0.42) - 0.012], 0.074, CHROME, 18);
  for (const g of [1, -1]) B.add(move(rbox(0.17, 0.045, 0.02, 0.008), [g * 0.63, 0.545, C.face(0.63, 0.545, 1) + 0.002]), cligno(g));
  // Pare-chocs chromés, avec retours et butoirs.
  const choc = (g, y) => { const P = [0, 0.3, 0.6, 0.76].map((x) => [x, C.face(x, 0.5, g) + g * 0.06]), z = P[3][1]; P.push([0.86, z - g * 0.05], [0.885, z - g * 0.14], [0.885, z - g * 0.42]); B.add(balai(P, [[-0.012, -0.05], [0.02, -0.052], [0.035, -0.02], [0.018, 0], [0.035, 0.02], [0.02, 0.052], [-0.012, 0.05]].map(([o, h]) => [o, y + h]), 25), CHROME); both(move(rbox(0.05, 0.14, 0.05, 0.02), [0.33, y, C.face(0.33, 0.5, g) + g * 0.1]), GOMME); };
  choc(1, 0.44); choc(-1, 0.47);
  // Arrière : trois feux ronds par côté, bandeau chromé.
  for (const [x, l] of [[0.72, 0], [0.565, 1], [0.41, 2]]) { const z = C.face(x, 0.72, -1); if (l === 0) for (const g of [1, -1]) feuRond(B, [g * x, 0.72, z - 0.004], 0.062, cligno(g), CHROME, g); else feuRond(B, [x, 0.72, z - 0.004], 0.062, l === 1 ? FEU : { ...FEU, light: LAMP.brake, c: 0xff2010 }); }
  for (const g of [1, -1]) B.add(move(rbox(0.07, 0.035, 0.02, 0.006), [g * 0.565, 0.615, C.face(0.565, 0.615, -1)]), RECUL); B.add(move(rbox(1.5, 0.014, 0.014, 0.004), [0, 0.825, C.face(0.3, 0.825, -1)]), CHROME);
  joints(s, B, [[[0.83, 1.5], [0.84, 0.34], [-0.24, 0.34], [-0.24, 1.5]], [[-0.24, 1.5], [-0.24, 0.34], [-0.78, 0.34], [-0.94, 0.62], [-1.2, 0.95], [-1.2, 1.5]]], 0.95);
  both(s.gap((x, y, z) => Math.max(x - 0.72, 0.94 - z), [(x, y) => 0.86 - y, (x, y, z) => 0.8 - z, (x, y, z) => z - 2.08]), NOIR); both(s.gap((x, y, z) => Math.max(x - 0.69, z + 1.45), [(x, y) => 0.85 - y, (x, y, z) => z + 1.38, (x, y, z) => -2.08 - z]), NOIR);
  both(s.take((x, y) => y - 0.32), NOIR); both(s.m, PEINT);
  both(C.baguette(0.655, -2.05, 2.02, 0.02, 0.014, 14), CHROME); both(C.baguette(0.345, -0.86, 0.94, 0.035, 0.01, 6), CHROME); poignees(B, C, 0.835, [-0.1, -0.68], CHROME);
  retro(B, [0.87, 1.02, 0.66], [0.8, 0.9, 0.7], [0.13, 0.095, 0.05], CHROME, CHROME); essuie(B, C, () => 0.98, [-0.5, 0.04], 0.42);
  plaque(B, DESSIN.plaque, pose, 'back', [0, 0.7, C.face(0, 0.7, -1) - 0.006], 0.46, 0.098); plaque(B, DESSIN.plaque, pose, 'front', [0, 0.35, 2.16], 0.44, 0.093); pot(B, [0.48, 0.27, -2.16]);
  // Habitacle : bois, cadrans ronds, banquettes claires.
  sol(B, -1.45, 0.85, 0.72); planche(B, { zp: 0.92, za: 0.52, y: 0.925, w: 0.72, look: { c: 0x2a1d15, rough: 0.6 }, ep: 0.17 });
  B.add(move(rbox(1.36, 0.105, 0.012, 0.004), [0, 0.862, 0.52]), { rough: 0.35, uv: pose(DESSIN.bois, 'back', [0, 0.87, 0], 1.4, 0.3) }); B.add(move(rbox(1.38, 0.01, 0.018, 0.003), [0, 0.922, 0.516]), CHROME); for (const [x, r, a] of [[0.47, 0.045, 0.9], [0.36, 0.045, 1.5], [0.25, 0.03, -0.4]]) cadran(B, [x, 0.866, 0.508], r, { aiguille: a, rot: [0.12, 0, 0] });
  B.add(move(rbox(0.2, 0.05, 0.01, 0.003), [0, 0.862, 0.51]), { rough: 0.4, light: LAMP.gauge, uv: pose(DESSIN.radio, 'back', [0, 0.862, 0], 0.2, 0.046) }); B.add(move(rbox(0.3, 0.07, 0.008, 0.003), [-0.42, 0.862, 0.512]), { c: 0x2a1d15, rough: 0.5 });
  B.add(tube([[0, 0.3, 0.3], [0, 0.5, 0.22], [0, 0.66, 0.16]], 0.009, 6), CHROME); B.add(move(lathe([[-0.025, 0.001], [0, 0.026], [0.025, 0.001]], 12, 60), [0, 0.68, 0.155]), { c: 0x111111, rough: 0.2 });
  for (const x of [0.36, -0.36]) siege(B, x, -0.16, 0.5, 0.56, CREME, { tete: false, dos: 0.5, bande: { c: 0xb09a72, rough: 0.7 } }); siege(B, 0, -0.86, 0.52, 1.24, CREME, { tete: false, dos: 0.42 }); retroInt(B, 1.27, 0.4);
  return { B, G, q, wheel: roue({ jante: 0.66, style: 'enjo', n: 10, look: { c: 0xb9bdc1, rough: 0.3, metal: 0.9 }, blanc: 0.05 }), jante: 0.62, flou: 0xa9adb2, steering: volant({ r: 0.2, e: 0.011, jante: { c: 0x3a2415, rough: 0.35 }, branche: CHROME, n: 2, corne: 0.12 }), volant: [0.36, 0.86, 0.3, 0.55], braquage: 2.6,
    eye: vec([0.36, 1.16, -0.12]), capot: vec([0, 1.06, 0.95]), exhausts: [vec([0.48, 0.27, -2.2])], phares: [0.6, 0.715, 2.1] };
}

// ------------------------------------------------------------------ Teranga : 4x4 haut, galerie, roue de secours
export function teranga() {
  const ax = { f: 1.47, r: -1.3 }, W = { r: 0.4, w: 0.27, x: 0.8 }, plan = curve([[-2.2, 0.885], [-1.8, 0.9], [0.6, 0.9], [1.6, 0.9], [2.36, 0.84]]);
  const q = {
    W: 1.95, L: 4.6, belt: 1.2, ax, roue: { f: W, r: W }, r: 0.07, rc: 0.08, rs: 0.08, rcs: 0.09, plan, flare: 0.045, arches: 0.075, avant: 1.0, arriere: -2.15, bow: 0.08, wrap: 0.1, crown: 0.03, crownR: 0.04, mid: -0.4, rDlo: 0.045, rV: 0.035, rP: 0.06,
    body: [[2.27, 0.56], [2.3, 0.98], [2.2, 1.12], [1.1, 1.18], [-2.12, 1.2], [-2.2, 1.1], [-2.18, 0.56], [-2.02, 0.42], [2.08, 0.42]],
    cab: lisse([[1.12, 1.12], [0.66, 1.69], [0.46, 1.79], [-0.4, 1.83], [-1.9, 1.81], [-2.09, 1.7], [-2.2, 1.12], [-2.15, 0.9], [1.05, 0.9]], 1, 4, 3),
    sect: (y) => 0.4 * Math.max(0, 0.6 - y) ** 2 + 0.16 * Math.max(0, y - 0.98) + 0.012 * Math.exp(-(((y - 0.78) / 0.05) ** 2)), cabX: (y) => 0.835 - 0.2 * (y - 1.18),
    dlo: [[0.96, 1.225], [0.6, 1.68], [0.46, 1.735], [-1.3, 1.735], [-1.52, 1.225]],
    vitres: [[[0.82, 1.245], [0.57, 1.65], [0.44, 1.712], [-0.14, 1.712], [-0.14, 1.245]], [[-0.22, 1.245], [-0.22, 1.712], [-1.06, 1.712], [-1.06, 1.245]], [[-1.13, 1.245], [-1.13, 1.712], [-1.27, 1.712], [-1.46, 1.245]]],
    pare: { y0: 1.235, y1: 1.7, w0: 0.75, w1: 0.64 }, lunette: { y0: 1.27, y1: 1.66, w0: 0.66, w1: 0.62 },
  };
  const C = coque(q), B = new Builder(), G = new Builder(), s = monter(q, C, B, G, { cell: [0.11, 0.085, 0.125], gros: [0.2, 0.14, 0.24] }), both = (m, l) => B.add(m, { ...l, both: true }), SABLE = { c: 0xd9a23c, rough: 0.5 };
  // Calandre : panneau sombre à trois lames en V entre deux phares ronds.
  const bouche = s.take(face(poly([[-0.8, 0.8], [0.8, 0.8], [0.79, 1.06], [-0.79, 1.06]], 0.05)), devant(1.7)), z0 = C.face(0, 0.93, 1); creuser(B, bouche, 0.05, DEVANT, { c: 0x141618, rough: 0.5 }, PLAST);
  for (const y of [0.865, 0.935, 1.005]) B.add(loft([-0.44, 0, 0.44].map((x) => { const h = y - 0.035 * (1 - Math.abs(x) / 0.44); return [[x, h - 0.019, z0 - 0.06], [x, h - 0.012, z0 - 0.012], [x, h + 0.012, z0 - 0.012], [x, h + 0.019, z0 - 0.06]]; }), { deg: 20 }), y > 0.9 && y < 1 ? { paint: 1, rough: 0.4 } : PLAST); phareRond(B, G, [0.63, 0.93, C.face(0.63, 0.93, 1) - 0.012], 0.105, PLAST);
  // Pare-chocs en acier, antibrouillards, anneaux.
  B.add(balai([[0, 2.36], [0.55, 2.35], [0.78, 2.28], [0.95, 2.1], [0.955, 1.98]], [[-0.1, 0.55], [0.03, 0.55], [0.05, 0.6], [0.05, 0.72], [0.02, 0.76], [-0.1, 0.76]], 28), PLAST); both(move(lathe([[-0.012, 0.03], [0, 0.045], [0.012, 0.03], [0, 0.02], [-0.012, 0.03]], 12, 60), [0.4, 0.58, 2.4]), { c: 0xc7401f, rough: 0.45 });
  both(move(lathe([[-0.02, 0.055], [0.012, 0.055], [0.016, 0.045], [0.018, 0.001]], 16, 50), [0.62, 0.655, 2.385], [0, -Math.PI / 2 + 0.2, 0]), { c: 0xfff2cf, rough: 0.15, light: LAMP.head });
  B.add(balai([[0, -2.26], [0.6, -2.26], [0.88, -2.2], [0.955, -2.08], [0.955, -1.9]], [[-0.1, 0.52], [0.03, 0.52], [0.05, 0.56], [0.05, 0.66], [0.02, 0.7], [-0.1, 0.7]], 28), PLAST);
  // Feux arrière empilés.
  { const x = 0.8, z = -2.215; both(move(rbox(0.13, 0.36, 0.05, 0.012), [x, 0.95, z + 0.02]), PLAST); both(move(rbox(0.105, 0.13, 0.03, 0.01), [x, 1.055, z]), FEU); for (const g of [1, -1]) B.add(move(rbox(0.105, 0.085, 0.03, 0.01), [g * x, 0.935, z]), cligno(g)); both(move(rbox(0.105, 0.07, 0.03, 0.01), [x, 0.845, z]), RECUL); }
  deux(B, move(rbox(0.05, 0.05, 0.1, 0.012), [0.9, 1.04, 1.9]), cligno);
  joints(s, B, [[[0.9, 1.9], [0.98, 1.18], [0.95, 0.5], [-0.18, 0.5], [-0.18, 1.9]], [[-0.18, 1.9], [-0.18, 0.5], [-0.72, 0.5], [-0.9, 0.78], [-1.1, 1.0], [-1.1, 1.9]]], 1.22);
  both(s.gap((x, y, z) => Math.max(x - 0.74, 1.06 - z), [(x, y) => 1.09 - y, (x, y, z) => 0.9 - z, (x, y, z) => z - 2.12]), NOIR); both(s.gap((x, y) => Math.max(x - 0.72, 0.74 - y), [(x, y, z) => z + 1.9, (x, y) => y - 1.76]), NOIR);
  const bas = s.take((x, y) => y - 0.6); both(hem(bas, 0.012), NOIR); both(push(bas, 0.008), PLAST); const toit = s.take((x, y) => 1.765 - 0.04 * x * x - y); both(toit, fixe(0xf3f0e6)); both(s.m, PEINT);
  both(C.baguette(0.985, -1.0, 0.86, 0.03, 0.01, 6), SABLE); poignees(B, C, 1.09, [-0.04, -0.94], PLAST); both(tube([[0.72, 0.5, 0.86], [0.92, 0.4, 0.84], [0.94, 0.4, 0.7], [0.94, 0.4, -0.62], [0.92, 0.4, -0.76], [0.72, 0.5, -0.78]], 0.032, 7), PLAST);
  // Galerie : cadre, lattes, projecteurs, caisse et jerricans.
  const yg = 1.93; both(tube([[0.7, yg, 0.42], [0.7, yg, -1.95]], 0.017, 6), NOIR); both(tube([[0.7, yg + 0.09, 0.42], [0.7, yg + 0.09, -1.95]], 0.014, 6), NOIR); for (const z of [0.42, -0.4, -1.18, -1.95]) both(tube([[0.68, 1.78, z], [0.7, yg + 0.09, z]], 0.014, 5), NOIR);
  for (const z of [0.42, -1.95]) for (const y of [yg, yg + 0.09]) B.add(tube([[-0.7, y, z], [0.7, y, z]], 0.015, 5), NOIR); for (let i = 0; i < 9; i++) B.add(move(rbox(1.38, 0.014, 0.07), [0, yg, 0.2 - i * 0.25]), PLAST);
  for (const x of [-0.42, -0.14, 0.14, 0.42]) { B.add(move(rbox(0.2, 0.1, 0.06, 0.02), [x, yg + 0.05, 0.46]), NOIR); B.add(move(rbox(0.17, 0.075, 0.01, 0.004), [x, yg + 0.05, 0.494]), { c: 0xf6f3e8, rough: 0.12, light: LAMP.head }); }
  B.add(move(rbox(0.72, 0.2, 0.5, 0.03), [0.22, yg + 0.12, -1.45]), { c: 0x5a6250, rough: 0.6 }); for (const x of [0, 0.44]) B.add(move(rbox(0.04, 0.206, 0.51, 0.01), [x, yg + 0.12, -1.45]), NOIR); for (const x of [-0.5, -0.33]) B.add(move(rbox(0.13, 0.24, 0.34, 0.03), [x, yg + 0.135, -1.5]), SABLE);
  // Roue de secours, échelle, prise d'air haute.
  for (const [m, l] of [[lathe([[-0.11, 0.24], [-0.13, 0.33], [-0.1, 0.385], [0.09, 0.385], [0.12, 0.33], [0.11, 0.26]], 24, 40), GOMME], [lathe([[0.1, 0.27], [0.115, 0.265], [0.06, 0.2], [0.1, 0.12], [0.1, 0.001]], 20, 35), fixe(0xf3f0e6)], [lathe([[0.1, 0.05], [0.125, 0.045], [0.13, 0.001]], 10), SABLE]]) B.add(move(m, [-0.12, 1.08, -2.36], [0, Math.PI / 2, 0]), l); B.add(move(rbox(0.3, 0.16, 0.1), [-0.12, 1.08, -2.24]), PLAST);
  for (const x of [0.46, 0.68]) B.add(tube([[x, 0.8, -2.27], [x, 1.66, -2.19], [x, 1.95, -1.98]], 0.013, 5), NOIR); for (const y of [0.95, 1.13, 1.31, 1.49]) B.add(tube([[0.46, y, -2.265 + (y - 0.9) * 0.08], [0.68, y, -2.265 + (y - 0.9) * 0.08]], 0.011, 5), NOIR);
  B.add(tube([[-0.88, 1.02, 1.3], [-0.92, 1.12, 1.12], [-0.9, 1.3, 0.98], [-0.79, 1.72, 0.64], [-0.78, 1.86, 0.58]], 0.03, 8), PLAST); B.add(move(rbox(0.09, 0.1, 0.12, 0.025), [-0.78, 1.9, 0.6]), PLAST); B.add(move(rbox(0.3, 0.02, 0.02, 0.006), [0, 1.79, -2.07]), STOP);
  retro(B, [1.0, 1.32, 0.76], [0.84, 1.24, 0.8], [0.17, 0.2, 0.09], PLAST); essuie(B, C, () => 1.13, [-0.56, 0.06], 0.5);
  plaque(B, DESSIN.plaque, pose, 'back', [0.44, 0.61, -2.315], 0.42, 0.09); plaque(B, DESSIN.plaque, pose, 'front', [0, 0.655, 2.42], 0.42, 0.09); pot(B, [-0.62, 0.42, -2.24], 0.035);
  // Habitacle
  sol(B, -2.0, 0.95, 0.76, 0.5); planche(B, { zp: 1.02, za: 0.56, y: 1.18, w: 0.76, look: { c: 0x25282b, rough: 0.7 }, bande: SABLE, ep: 0.24 }); B.add(move(rbox(0.36, 0.04, 0.14, 0.014), [0.4, 1.275, 0.6]), PLAST);
  B.add(move(rbox(0.31, 0.13, 0.015, 0.005), [0.4, 1.215, 0.575], [0.2, 0, 0]), { rough: 0.2, light: LAMP.gauge, uv: pose(DESSIN.ecran, 'back', [0.4, 1.215, 0], 0.3, 0.125) }); B.add(move(rbox(0.24, 0.14, 0.014, 0.006), [0, 1.12, 0.55], [0.12, 0, 0]), { rough: 0.15, light: LAMP.gauge, uv: pose(DESSIN.carte, 'back', [0, 1.12, 0], 0.23, 0.13) });
  B.add(tube([[-0.62, 1.12, 0.56], [-0.6, 1.12, 0.49], [-0.3, 1.12, 0.49], [-0.28, 1.12, 0.56]], 0.016, 6), SABLE); aerateur(B, 0.66, 1.13, 0.556, 0.1); B.add(move(rbox(0.26, 0.28, 0.9, 0.04), [0, 0.68, 0.1]), PLAST); for (const [x, z] of [[-0.03, 0.3], [0.05, 0.18]]) { B.add(tube([[x, 0.8, z], [x, 0.95, z - 0.03]], 0.011, 5), ALU); B.add(move(rbox(0.045, 0.06, 0.045, 0.016), [x, 0.97, z - 0.03]), NOIR); }
  for (const x of [0.4, -0.4]) siege(B, x, -0.12, 0.78, 0.52, { c: 0x3b3a36, rough: 0.85 }, { bande: { c: 0x8d7a56, rough: 0.9 }, dos: 0.58, pied: 0.5 }); siege(B, 0, -0.95, 0.8, 1.3, { c: 0x3b3a36, rough: 0.85 }, { pied: 0.5, tete: false, dos: 0.46 }); retroInt(B, 1.62, 0.5);
  return { B, G, q, wheel: roue({ jante: 0.58, style: 'tole', n: 8, look: fixe(0xe7e3d6, { rough: 0.45 }), moyeu: PLAST, crampons: true, seg: 26 }), jante: 0.56, flou: 0xb8b4a6, steering: volant({ r: 0.195, e: 0.018 }), volant: [0.4, 1.1, 0.42, 0.42], braquage: 2.6,
    eye: vec([0.4, 1.47, -0.06]), capot: vec([0, 1.36, 1.1]), exhausts: [vec([-0.62, 0.42, -2.3])], phares: [0.63, 0.93, 2.2] };
}
