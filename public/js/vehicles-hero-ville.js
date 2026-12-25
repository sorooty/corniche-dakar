// Les travailleuses du garage : vieux taxi jaune et noir, car rapide peint à la main, pick-up double cabine. Modèles originaux, sans marque.
import { curve, iso } from './vehicles-geo.js';
import { LAMP } from './vehicles-mat.js';
import { DESSIN, pose } from './vehicles-hero-art.js';
import { DEVANT, devant, derriere, face, deux, joints, poignees, planche, sol, aerateur } from './vehicles-hero-cars.js';
import {
  PEINT, NOIR, PLAST, FOND, CHROME, ALU, GOMME, SKAI, VERRE, PHARE, FEU, STOP, RECUL, fixe, cligno, lisse, coque, monter, balai, creuser, poser, phareRond, feuRond, roue, volant, siege, cadran, retro, retroInt, plaque, essuie, pot, vec, pans,
  mix, smax, poly, split, Skin, join, hem, push, flip, mirror, loft, lathe, tube, rbox, move, Builder,
} from './vehicles-hero-kit.js';

// ------------------------------------------------------------------ Taxi : berline anguleuse des années 80, fatiguée
export function taxi() {
  const ax = { f: 1.27, r: -1.27 }, W = { r: 0.3, w: 0.17, x: 0.725 }, plan = curve([[-2.1, 0.79], [-1.7, 0.825], [-1.0, 0.835], [0.7, 0.835], [1.6, 0.82], [2.1, 0.775]]);
  const JAUNE = fixe(0xf3bc05, { rough: 0.5 }), PALE = fixe(0xdca521, { rough: 0.62 }), ENCRE = fixe(0x16171a, { rough: 0.46 });
  const q = {
    W: 1.7, L: 4.2, bord: ENCRE, belt: 0.945, ax, roue: { f: W, r: W }, r: 0.04, rc: 0.05, rs: 0.045, rcs: 0.055, plan, flare: 0.008, avant: 0.85, arriere: -1.45, bow: 0.05, wrap: 0.1, crown: 0.02, crownR: 0.045, mid: -0.3, rDlo: 0.02, rV: 0.018, rP: 0.03,
    body: [[2.05, 0.4], [2.1, 0.52], [2.03, 0.8], [1.95, 0.84], [1.0, 0.925], [-1.3, 0.965], [-2.03, 0.95], [-2.1, 0.9], [-2.07, 0.46], [-1.95, 0.27], [1.92, 0.27]],
    cab: lisse([[1.05, 0.87], [0.43, 1.345], [0.27, 1.385], [-0.35, 1.4], [-0.86, 1.385], [-1.02, 1.335], [-1.46, 0.92], [-1.38, 0.7], [0.95, 0.7]], 1, 5, 2),
    sect: (y) => 0.4 * Math.max(0, 0.4 - y) ** 2 + 0.07 * Math.max(0, 0.7 - y) + 0.1 * Math.max(0, y - 0.72), cabX: (y) => 0.735 - 0.29 * (y - 0.94),
    dlo: [[0.87, 0.97], [0.4, 1.32], [0.24, 1.335], [-0.84, 1.335], [-1.18, 0.975]],
    vitres: [[[0.71, 0.985], [0.385, 1.3], [0.235, 1.317], [-0.22, 1.317], [-0.22, 0.985]], [[-0.28, 0.985], [-0.28, 1.317], [-0.8, 1.317], [-0.86, 0.985]], [[-0.9, 0.985], [-0.845, 1.3], [-1.13, 0.99]]],
    pare: { y0: 0.955, y1: 1.33, w0: 0.68, w1: 0.565 }, lunette: { y0: 0.985, y1: 1.32, w0: 0.65, w1: 0.55 },
  };
  const C = coque(q), B = new Builder(), G = new Builder(), s = monter(q, C, B, G, { cell: [0.11, 0.075, 0.12], gros: [0.18, 0.13, 0.22], interieur: { c: 0x4a3322, rough: 0.8 } }), both = (m, l) => B.add(m, { ...l, both: true });
  // Face : grands phares en trapèze, clignotants d'angle, calandre noire à lames.
  const phare = s.take(face(poly([[0.4, 0.6], [0.66, 0.6], [0.66, 0.785], [0.43, 0.785]], 0.02)), devant(1.6)); creuser(B, phare, 0.05, DEVANT, { c: 0xa9afb4, rough: 0.18, metal: 1 }); G.add(push(phare, -0.002), { both: true, paint: 0.25 });
  both(move(lathe([[-0.05, 0.066], [-0.012, 0.055], [0, 0.001]], 16, 60), [0.54, 0.692, C.face(0.54, 0.692, 1) - 0.016], [0, -Math.PI / 2, 0]), PHARE);
  const cl = s.take(face(poly([[0.675, 0.6], [0.83, 0.6], [0.83, 0.785], [0.675, 0.785]], 0.01)), devant(1.75)); both(hem(cl, 0.02), NOIR); deux(B, push(cl, -0.004), cligno);
  creuser(B, s.take(face(poly([[-0.37, 0.6], [0.37, 0.6], [0.4, 0.785], [-0.4, 0.785]], 0.012)), devant(1.6)), 0.05, DEVANT, FOND, PLAST); for (let i = 0; i < 5; i++) B.add(move(rbox(0.75, 0.012, 0.03, 0.003), [0, 0.622 + i * 0.034, C.face(0, 0.622 + i * 0.034, 1) - 0.022], [0.3, 0, 0]), PLAST);
  // Pare-chocs en plastique gris ; celui de devant pend un peu.
  const choc = (g, y, rot) => { const P = [0, 0.3, 0.6, 0.7].map((x) => [x, C.face(x, 0.48, g) + g * 0.045]), z = P[3][1]; P.push([0.82, z - g * 0.04], [0.865, z - g * 0.12], [0.87, z - g * 0.36]); B.add(move(balai(P, [[-0.03, -0.085], [0.03, -0.08], [0.042, 0.02], [0.03, 0.075], [-0.03, 0.08]].map(([o, h]) => [o, y + h]), 25), [0, 0, 0], [0, 0, rot]), { c: 0x33363a, rough: 0.8 }); };
  choc(1, 0.46, 0.014); choc(-1, 0.49, 0);
  // Arrière : blocs de feux rectangulaires, malle avec la devise.
  const feu = s.take(face(poly([[0.42, 0.64], [0.84, 0.64], [0.84, 0.82], [0.42, 0.82]], 0.012)), derriere(1.7)); both(hem(feu, 0.02), NOIR); { const f = new Skin(push(feu, -0.004)); deux(B, f.take((x) => 0.7 - x), cligno); both(f.take((x) => x - 0.51), RECUL); both(f.m, FEU); }
  joints(s, B, [[[0.84, 1.5], [0.86, 0.33], [-0.25, 0.33], [-0.25, 1.5]], [[-0.25, 1.5], [-0.25, 0.33], [-0.8, 0.33], [-0.97, 0.62], [-1.12, 0.96], [-1.12, 1.5]]], 0.96);
  both(s.gap((x, y, z) => Math.max(x - 0.71, 0.96 - z), [(x, y) => 0.79 - y, (x, y, z) => 0.85 - z, (x, y, z) => z - 1.99]), NOIR); both(s.gap((x, y, z) => Math.max(x - 0.68, z + 1.49), [(x, y) => 0.87 - y, (x, y, z) => z + 1.42, (x, y, z) => -2.02 - z]), NOIR);
  // Rouille : bas de caisse, tours de roue, coin du capot. Puis ailes noires, caisse jaune, une portière d'un autre jaune.
  const bruit = (x, y, z) => Math.sin(z * 23 + 1.3) * Math.sin(y * 31 + z * 9) + 0.6 * Math.sin(z * 51 + y * 37) + 0.4 * Math.sin(y * 83 - z * 29);
  both(s.take((x, y) => y - 0.31), NOIR);
  const RO = (f) => ({ rough: 0.95, uv: pose(DESSIN.rouille, f, [0, 0.4, 0], 4.2, 0.6) }), roues = (y, z) => Math.min(Math.hypot(z - ax.f, y - W.r), Math.hypot(z - ax.r, y - W.r)) - W.r - 0.045;
  const ro = s.take((x) => 0.6 - x, (x, y) => y - 0.72, (x, y, z) => Math.min(y - 0.35 - 0.05 * bruit(x, y, z), roues(y, z) - 0.03 - 0.035 * bruit(x, y, z), (Math.hypot((z - 0.55) * 0.7, y - 0.41) - 0.06) * 1.0)); B.add(ro, RO('left')); B.add(mirror(ro), RO('right'));
  const portes = poly([[0.85, 1.5], [0.87, 0.2], [-0.8, 0.2], [-0.97, 0.62], [-1.12, 0.96], [-1.12, 1.5]], 0.045), arr = poly([[-0.25, 1.5], [-0.25, 0.2], [-0.8, 0.2], [-0.97, 0.62], [-1.12, 0.96], [-1.12, 1.5]], 0.03);
  both(s.take((x) => 0.6 - x, (x, y) => y - 0.95, (x, y, z) => -portes(z, y), (x, y, z) => (z > 0 ? 0.715 : 0.685) - x + 0.6 * Math.max(0, 0.6 - y)), ENCRE);
  const po = s.take((x) => 0.6 - x, (x, y) => y - 0.95, (x, y, z) => arr(z, y)); B.add(po, PALE); B.add(mirror(po), JAUNE); both(s.m, JAUNE);
  both(C.baguette(0.6, -0.95, 0.84, 0.045, 0.014, 8), { c: 0x26282b, rough: 0.7 }); poignees(B, C, 0.84, [-0.1, -0.68], NOIR); retro(B, [0.875, 1.02, 0.66], [0.79, 0.93, 0.7], [0.15, 0.1, 0.05], NOIR); essuie(B, C, () => 1.0, [-0.5, 0.02], 0.44);
  // Galerie de toit, avec une natte roulée et une bassine.
  const yg = 1.5; for (const x of [0.52]) both(tube([[x, yg, 0.2], [x, yg, -0.86]], 0.014, 5), NOIR); for (let i = 0; i < 6; i++) B.add(tube([[-0.52, yg, 0.2 - i * 0.212], [0.52, yg, 0.2 - i * 0.212]], 0.011, 5), NOIR); for (const z of [0.08, -0.74]) both(tube([[0.63, 1.335, z], [0.6, 1.4, z], [0.52, yg, z]], 0.012, 5), NOIR);
  for (const z of [0.2, -0.86]) { B.add(tube([[-0.52, yg, z], [-0.52, yg + 0.07, z], [0.52, yg + 0.07, z], [0.52, yg, z]], 0.011, 5), NOIR); } both(tube([[0.52, yg + 0.07, 0.2], [0.52, yg + 0.07, -0.86]], 0.01, 5), NOIR);
  B.add(move(lathe([[-0.42, 0.001], [-0.42, 0.055], [0.42, 0.055], [0.42, 0.001]], 12, 40), [0, yg + 0.066, -0.72]), { rough: 0.95, uv: pose(DESSIN.tissu, 'back', [0, yg + 0.066, 0], 0.9, 0.5) });
  // Lanterne TAXI devant la galerie
  B.add(loft([[1.395, 0.26, 0.075], [1.5, 0.24, 0.065], [1.52, 0.22, 0.05]].map(([y, a, b]) => [[-a, y, 0.3 - b], [a, y, 0.3 - b], [a, y, 0.3 + b], [-a, y, 0.3 + b]]), { deg: 20 }), { c: 0xffeeb0, rough: 0.4, light: LAMP.sign }); for (const [f, g] of [['front', 1], ['back', -1]]) B.add(move(rbox(0.4, 0.09, 0.004), [0, 1.447, 0.3 + g * 0.073], [-g * 0.095, 0, 0]), { rough: 0.4, light: LAMP.sign, uv: pose(DESSIN.taxi, f, [0, 1.447, 0], 0.4, 0.094) });
  // Autocollants et porte-bonheur.
  B.add(move(rbox(0.72, 0.105, 0.006), [0, 0.73, C.face(0, 0.73, -1)], [0.03, 0, 0]), { rough: 0.45, uv: pose(DESSIN.devise, 'back', [0, 0.73, 0], 0.72, 0.108) });
  const rondelle = (g, y, z, r, zone, a) => B.add(move(lathe([[0, r], [0.003, r * 0.99], [0.003, 0.001]], 18), [g * (C.flanc(y, z) + 0.001), y, z], [0, g > 0 ? 0 : Math.PI, a]), { rough: 0.45, uv: pose(zone, g > 0 ? 'left' : 'right', [0, y, z], r * 2.02, r * 2.02) }); for (const g of [1, -1]) { rondelle(g, 0.77, 0.3, 0.085, DESSIN.motif, 0.1); B.add(move(rbox(0.004, 0.2, 0.2), [g * (C.flanc(0.72, -1.76) + 0.003), 0.72, -1.76], [0, g * 0.02, 0]), { rough: 0.55, uv: pose(DESSIN.numero, g > 0 ? 'left' : 'right', [0, 0.72, -1.76], 0.2, 0.2) }); }
  B.add(loft([-0.55, -0.28, 0, 0.28, 0.55].map((x) => { const y = 1.315 - 0.045 * x * x, y1 = y - 0.065; return [[x, y, C.face(Math.abs(x), y, 1) + 0.003], [x, y1, C.face(Math.abs(x), y1, 1) + 0.003]]; }), { closed: false, deg: 40 }), { rough: 0.45, uv: pose(DESSIN.ruban, 'front', [0, 1.28, 0], 1.1, 0.09) });
  B.add(tube([[0.32, 0.45, -2.13], [0.32, 0.38, -2.155], [0.32, 0.13, -2.15]], [0.008, 0.028, 0.012], 7), { c: 0x8a1f1c, rough: 0.95 }); B.add(tube([[-0.34, 0.42, -2.14], [-0.34, 0.33, -2.155]], 0.004, 4), NOIR); B.add(move(rbox(0.05, 0.05, 0.1, 0.02), [-0.34, 0.3, -2.15], [0.9, 0, 0]), { c: 0xf3efe6, rough: 0.8 });
  plaque(B, DESSIN.plaque, pose, 'back', [0, 0.595, C.face(0, 0.595, -1) - 0.006], 0.44, 0.093); plaque(B, DESSIN.plaque, pose, 'front', [0, 0.46, 2.145], 0.44, 0.093, [0, 0, 0.014]); pot(B, [-0.45, 0.25, -2.1]);
  // Habitacle : tissu tissé, planche couverte de fourrure, compteur de course, chapelet.
  const TIS = { rough: 0.95, uv: (x, y, z) => pose(DESSIN.tissu, 'back', [0, 0.8, 0], 1.6, 1.0)(x, y + z * 0.4, z) }, MAR = { c: 0x2b2420, rough: 0.75 }; sol(B, -1.42, 0.85, 0.7); planche(B, { zp: 0.98, za: 0.52, y: 0.925, w: 0.7, look: MAR, ep: 0.18 }); B.add(move(rbox(1.04, 0.02, 0.24, 0.009), [0, 0.938, 0.7]), { c: 0x9a2a24, rough: 1 });
  B.add(move(rbox(0.46, 0.03, 0.12, 0.01), [0.37, 1.005, 0.555]), MAR); B.add(move(rbox(0.44, 0.115, 0.012, 0.003), [0.37, 0.94, 0.522], [0.12, 0, 0]), FOND); for (const [x, r, a] of [[0.48, 0.044, 0.7], [0.37, 0.044, -0.6], [0.265, 0.03, 0.9]]) cadran(B, [x, 0.942, 0.514], r, { cercle: PLAST, aiguille: a, rot: [0.12, 0, 0] });
  B.add(move(rbox(0.2, 0.05, 0.01, 0.003), [0, 0.85, 0.522]), { rough: 0.4, light: LAMP.gauge, uv: pose(DESSIN.radio, 'back', [0, 0.85, 0], 0.2, 0.046) }); aerateur(B, -0.5, 0.87, 0.52, 0.12); B.add(move(rbox(0.12, 0.075, 0.05, 0.01), [0.02, 0.985, 0.6], [0.1, 0, 0]), NOIR); B.add(move(rbox(0.09, 0.035, 0.004), [0.02, 0.99, 0.573], [0.1, 0, 0]), { c: 0xff3a1c, rough: 0.3, light: LAMP.gauge });
  B.add(tube([[0, 0.3, 0.3], [0, 0.6, 0.2]], 0.009, 5), ALU); B.add(move(rbox(0.045, 0.06, 0.045, 0.018), [0, 0.63, 0.19]), NOIR); for (const x of [0.36, -0.36]) siege(B, x, -0.14, 0.5, 0.52, TIS, { dos: 0.5, galon: { c: 0xf2b705, rough: 0.9 } }); siege(B, 0, -0.88, 0.52, 1.22, TIS, { tete: false, dos: 0.42 }); retroInt(B, 1.265, 0.4);
  B.add(tube(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return [Math.sin(a) * 0.022, 1.17 + Math.cos(a) * 0.055, 0.385]; }), 0.004, 4), { c: 0x7a4a22, rough: 0.6 });
  return { B, G, q, wheel: roue({ jante: 0.65, style: 'tole', n: 8, look: { c: 0x8d9094, rough: 0.55, metal: 0.5 }, moyeu: { c: 0x26282b, rough: 0.6 } }), jante: 0.62, flou: 0x6d7074, steering: volant({ r: 0.19, e: 0.016, jante: { c: 0x8f1f1c, rough: 0.85 }, n: 2 }), volant: [0.36, 0.87, 0.33, 0.5], braquage: 2.8,
    eye: vec([0.36, 1.155, -0.11]), capot: vec([0, 1.06, 0.95]), exhausts: [vec([-0.45, 0.25, -2.15])], phares: [0.54, 0.69, 2.0] };
}

// ------------------------------------------------------------------ Pick-up double cabine
export function pickup() {
  const ax = { f: 1.63, r: -1.42 }, W = { r: 0.385, w: 0.25, x: 0.785 }, plan = curve([[-2.6, 0.885], [-1.8, 0.9], [0.8, 0.9], [1.9, 0.9], [2.6, 0.82]]);
  const q = {
    W: 1.9, L: 5.2, belt: 1.12, ax, roue: { f: W, r: W }, r: 0.08, rc: 0.09, rs: 0.09, plan, flare: 0.05, arches: 0.05, avant: 1.2, arriere: -0.8, bow: 0.12, crown: 0.035, mid: 0.0, rDlo: 0.04,
    body: lisse([[2.52, 0.52], [2.58, 0.72], [2.54, 0.95], [2.36, 1.04], [1.3, 1.12], [-2.5, 1.13], [-2.58, 1.06], [-2.55, 0.5], [-2.4, 0.4], [2.36, 0.4]], 0, 4, 2),
    cab: lisse([[1.5, 1.05], [0.78, 1.62], [0.5, 1.73], [0.0, 1.755], [-0.55, 1.72], [-0.78, 1.62], [-0.9, 1.05], [-0.85, 0.85], [1.4, 0.85]], 1, 5, 3),
    sect: (y) => 0.4 * Math.max(0, 0.56 - y) ** 2 + 0.14 * Math.max(0, y - 0.92) + 0.016 * Math.exp(-(((y - 0.74) / 0.07) ** 2)), cabX: (y) => 0.815 - 0.28 * (y - 1.12),
    dlo: [[1.3, 1.145], [0.74, 1.6], [0.5, 1.665], [-0.45, 1.655], [-0.66, 1.58], [-0.72, 1.16]],
    vitres: [[[1.12, 1.165], [0.72, 1.565], [0.48, 1.642], [0.2, 1.645], [0.2, 1.165]], [[0.13, 1.165], [0.13, 1.645], [-0.44, 1.632], [-0.6, 1.57], [-0.65, 1.18]]],
    pare: { y0: 1.15, y1: 1.65, w0: 0.72, w1: 0.6 }, lunette: { y0: 1.2, y1: 1.58, w0: 0.6, w1: 0.55 },
  };
  const C = coque(q), B = new Builder(), G = new Builder(), s = monter(q, C, B, G, { cell: [0.11, 0.085, 0.13], gros: [0.2, 0.14, 0.24] }), both = (m, l) => B.add(m, { ...l, both: true });
  // Benne : creux avec doublure striée.
  const benne = s.take((x) => x - 0.74, (x, y) => 1.05 - y, (x, y, z) => z + 0.98, (x, y, z) => -2.47 - z); both(hem(benne, 0.44, [0, -1, 0]), PLAST); both(push(benne, 0.44, [0, -1, 0]), PLAST); for (let i = -6; i <= 6; i++) B.add(move(rbox(0.05, 0.012, 1.46), [i * 0.11, 0.7, -1.72]), NOIR);
  B.add(move(rbox(1.5, 0.6, 0.04), [0, 0.8, -0.8]), SKAI);
  // Arceau, malles et filets.
  both(tube([[0.7, 1.12, -1.02], [0.66, 1.45, -1.06], [0.6, 1.58, -1.1]], 0.032, 7), PLAST); B.add(tube([[-0.61, 1.57, -1.1], [0.61, 1.57, -1.1]], 0.032, 7), PLAST); both(tube([[0.64, 1.5, -1.08], [0.72, 1.14, -1.75]], 0.026, 6), PLAST); for (const x of [-0.24, 0.24]) { B.add(move(rbox(0.2, 0.1, 0.07, 0.02), [x, 1.665, -1.1]), NOIR); B.add(move(rbox(0.17, 0.075, 0.01, 0.003), [x, 1.665, -1.062]), { c: 0xf6f3e8, rough: 0.12 }); }
  B.add(move(rbox(0.62, 0.34, 0.5, 0.03), [0.36, 0.88, -1.32]), { c: 0x2c6f8a, rough: 0.6 }); for (const [x, z, c] of [[-0.45, -1.3, 0xe0b24a], [-0.18, -1.36, 0xd8cfb8], [-0.38, -1.75, 0xd8cfb8]]) B.add(move(rbox(0.3, 0.26, 0.46, 0.1, [1, 1, 1], 2), [x, 0.84, z], [0, x, 0]), { c, rough: 0.95 });
  // Face : phares fins, calandre noire à deux barres, ski de protection.
  const phare = s.take(face(poly([[0.52, 0.86], [0.88, 0.9], [0.88, 1.0], [0.52, 0.985]], 0.015)), devant(1.9)); creuser(B, phare, 0.045, DEVANT, { c: 0x25282b, rough: 0.35, metal: 0.4 }); G.add(push(phare, -0.002), { both: true, paint: 0.25 }); for (const x of [0.6, 0.71]) both(move(rbox(0.085, 0.06, 0.03, 0.012), [x, 0.925, C.face(x, 0.925, 1) - 0.025], [0, 0.15, 0]), PHARE);
  creuser(B, s.take(face(poly([[-0.49, 0.68], [0.49, 0.68], [0.5, 0.985], [-0.5, 0.985]], 0.03)), devant(1.9)), 0.06, DEVANT, FOND, PLAST); for (const y of [0.76, 0.84, 0.92]) B.add(move(rbox(0.98, 0.035, 0.03, 0.01), [0, y, C.face(0, y, 1) - 0.025]), y === 0.84 ? { paint: 1, rough: 0.35 } : PLAST);
  poser(B, s.take(face(poly([[-0.62, 0.5], [0.62, 0.5], [0.66, 0.62], [-0.66, 0.62]], 0.02)), devant(1.9)), PLAST); B.add(move(rbox(0.8, 0.12, 0.05, 0.015), [0, 0.47, 2.52], [0.4, 0, 0]), ALU); deux(B, move(rbox(0.13, 0.05, 0.03, 0.01), [0.75, 0.77, C.face(0.75, 0.77, 1)], [0, 0.35, 0]), cligno);
  // Arrière : feux verticaux, ridelle, marchepied.
  const feu = s.take(face(poly([[0.745, 0.76], [0.92, 0.76], [0.92, 1.07], [0.745, 1.07]], 0.015)), derriere(2.3)); both(hem(feu, 0.02), NOIR); { const f = new Skin(push(feu, -0.004)); deux(B, f.take((x, y) => 0.86 - y, (x, y) => y - 0.93), cligno); both(f.take((x, y) => y - 0.82), RECUL); both(f.m, FEU); }
  both(s.gap((x, y) => Math.max(x - 0.715, 0.7 - y), [derriere(2.3), (x, y) => y - 1.11]), NOIR); B.add(move(rbox(0.26, 0.06, 0.03, 0.01), [0, 0.98, C.face(0, 0.98, -1) - 0.004]), NOIR); B.add(balai([[0, -2.62], [0.7, -2.62], [0.92, -2.56]], [[-0.1, 0.5], [0.02, 0.5], [0.03, 0.62], [-0.1, 0.62]], 28), PLAST);
  joints(s, B, [[[1.12, 1.9], [1.28, 1.1], [1.13, 0.52], [0.16, 0.52], [0.16, 1.9]], [[0.16, 1.9], [0.16, 0.52], [-0.68, 0.52], [-0.78, 0.8], [-0.74, 1.9]]], 1.14); both(s.gap((x, y, z) => z + 0.9, [(x) => 0.5 - x, (x, y) => 0.52 - y, (x, y) => y - 1.1]), NOIR);
  both(s.gap((x, y, z) => Math.max(x - 0.74, 1.36 - z), [(x, y) => 1.0 - y, (x, y, z) => 1.2 - z, (x, y, z) => z - 2.34]), NOIR);
  const bas = s.take((x, y) => y - 0.54); both(hem(bas, 0.012), NOIR); both(push(bas, 0.008), PLAST); both(s.m, PEINT);
  both(move(rbox(0.12, 0.05, 1.9, 0.02), [0.87, 0.42, 0.2]), PLAST); poignees(B, C, 1.02, [0.28, -0.56], PLAST); retro(B, [0.99, 1.24, 1.02], [0.83, 1.17, 1.05], [0.19, 0.17, 0.09], PLAST); essuie(B, C, () => 1.4, [-0.56, 0.04], 0.5); B.add(move(rbox(0.3, 0.02, 0.02, 0.006), [0, 1.7, -0.7]), STOP);
  plaque(B, DESSIN.plaque, pose, 'back', [0, 0.8, C.face(0, 0.8, -1) - 0.006], 0.42, 0.09); plaque(B, DESSIN.plaque, pose, 'front', [0, 0.56, C.face(0, 0.56, 1) + 0.006], 0.42, 0.09); pot(B, [-0.6, 0.42, -2.55], 0.032);
  // Habitacle
  sol(B, -0.8, 1.2, 0.74, 0.46); planche(B, { zp: 1.4, za: 0.82, y: 1.12, w: 0.74, look: { c: 0x26292c, rough: 0.7 }, bande: ALU, ep: 0.23 }); B.add(move(rbox(0.36, 0.04, 0.14, 0.014), [0.38, 1.215, 0.86]), PLAST); B.add(move(rbox(0.31, 0.13, 0.015, 0.005), [0.38, 1.155, 0.835], [0.2, 0, 0]), { rough: 0.2, light: LAMP.gauge, uv: pose(DESSIN.ecran, 'back', [0.38, 1.155, 0], 0.3, 0.125) });
  B.add(move(rbox(0.24, 0.14, 0.014, 0.006), [0, 1.06, 0.81], [0.12, 0, 0]), { rough: 0.15, light: LAMP.gauge, uv: pose(DESSIN.carte, 'back', [0, 1.06, 0], 0.23, 0.13) }); for (const x of [0.64, -0.62]) aerateur(B, x, 1.07, 0.815, 0.11); B.add(move(rbox(0.24, 0.26, 0.9, 0.04), [0, 0.62, 0.4]), PLAST); B.add(tube([[0, 0.74, 0.55], [0, 0.9, 0.52]], 0.012, 5), ALU); B.add(move(rbox(0.05, 0.06, 0.05, 0.018), [0, 0.92, 0.515]), NOIR);
  const T = { c: 0x34363a, rough: 0.85 }; for (const x of [0.38, -0.38]) siege(B, x, 0.16, 0.7, 0.52, T, { bande: { c: 0x5d6670, rough: 0.9 }, dos: 0.58, pied: 0.46 }); siege(B, 0, -0.5, 0.72, 1.28, T, { pied: 0.46, tete: false, dos: 0.46 }); retroInt(B, 1.55, 0.72);
  return { B, G, q, wheel: roue({ jante: 0.62, style: 'alu', n: 6, look: { c: 0x3a3d41, rough: 0.4, metal: 0.7 }, crampons: true, seg: 26 }), jante: 0.6, flou: 0x44474b, steering: volant({ r: 0.19, e: 0.017 }), volant: [0.38, 1.04, 0.68, 0.42], braquage: 2.6,
    eye: vec([0.38, 1.4, 0.22]), capot: vec([0, 1.28, 1.35]), exhausts: [vec([-0.6, 0.42, -2.6])], phares: [0.66, 0.93, 2.45] };
}

// ------------------------------------------------------------------ Car rapide
export function rapide() {
  const B = new Builder(), G = new Builder(), X = Math.abs, w = 1.02, H = 2.28, y0 = 0.5, zf = 2.1, zr = -2.95, ax = { f: 2.02, r: -1.62 }, W = { r: 0.37, w: 0.2, x: 0.85 };
  const BLEU = fixe(0x1a4da6), NUIT = fixe(0x123a86), JAUNE = fixe(0xf5c21a), BLANC = fixe(0xf0e7d0), ROUGE = fixe(0xc92a20), VERT = fixe(0x1c8a45);
  const boite = (e) => {                                         // e : épaisseur retirée pour l'intérieur
    const [bas, m] = split(move(rbox(2 * (w - e), H - y0 - 2 * e, zf - zr - 2 * e, 0.17 - e, [2, 1, 1], 3), [0, (H + y0) / 2, (zf + zr) / 2]), (x, y) => y - 1.28);
    for (let i = 0; i < m.p.length; i += 3) if (m.p[i + 2] > 0) { m.p[i + 2] -= (m.p[i + 1] - 1.28) * 0.16; if (m.n[i + 2] > 0.5) { const y = m.n[i + 1] + 0.16, l = Math.hypot(m.n[i], y, m.n[i + 2]); m.n[i] /= l; m.n[i + 1] = y / l; m.n[i + 2] /= l; } } return new Skin(join(bas, m)); };
  const baies = (c) => [[1.16, 1.86], [0.26, 1.06], [-0.64, 0.16], [-1.54, -0.74], [-2.44, -1.64]].map(([a, b]) => pans([[a, 1.38], [b, 1.38], [b - (b > 1.5 ? 0.09 : 0), 1.95], [a, 1.95]], c));
  const percer = (s, c, pare = pans([[0.035, 1.37], [0.86, 1.37], [0.8, 2.0], [0.035, 2.0]], c * 0.7), hublot = pans([[0.62, 1.4], [0.9, 1.4], [0.9, 1.9], [0.62, 1.9]], c * 0.7)) => ({ cote: baies(c).map((f) => s.take((x) => 0.75 - X(x), ...f.map((h) => (x, y, z) => h(z, y)))), pare: s.take(...pare.map((h) => (x, y) => h(X(x), y)), (x, y, z) => 1.2 - z), dos: s.take(...hublot.map((h) => (x, y) => h(X(x), y)), (x, y, z) => z + 2.5), porte: s.take((x) => X(x) - 0.54, (x, y) => 0.6 - y, (x, y) => y - 2.0, (x, y, z) => z + 2.5) });
  const s = boite(0), T = percer(s, 0.08), D = boite(0.045); percer(D, 0);
  // Vitres : cabine vitrée, fenêtres des passagers entrouvertes (demi-vitre en bas).
  const verre = (m) => G.add(push(m, -0.02), { paint: VERRE });
  T.cote.forEach((m, i) => { B.add(hem(m, 0.05), NOIR); verre(i ? split(m, (x, y) => y - 1.66)[0] : m); if (i) for (const g of [1, -1]) B.add(move(rbox(0.014, 0.02, 0.8), [g * (w - 0.022), 1.665, (1.06 - 0.9 * (i - 1)) - 0.4]), ALU); });
  for (const m of [T.pare, T.dos]) { B.add(hem(m, 0.05), NOIR); verre(m); } B.add(hem(T.porte, 0.05), ROUGE);
  // Doublure
  const [sousPlancher, dedans] = split(D.m, (x, y) => y - 0.8), [bas, haut] = split(dedans, (x, y) => y - 1.33); void sousPlancher; B.add(flip(bas), { c: 0x2c5f9e, rough: 0.7 }); B.add(flip(haut), { c: 0xe9dfc2, rough: 0.85 }); B.add(move(rbox(2 * w - 0.1, 0.03, zf - zr - 0.1), [0, 0.8, (zf + zr) / 2]), { c: 0x3b3029, rough: 0.95 });
  // Passages de roue, puis bandes de couleur et panneaux peints.
  for (const k of ['f', 'r']) { const R = W.r + 0.1; s.take((x) => 0.62 - X(x), ...pans(Array.from({ length: 14 }, (_, i) => { const a = mix(-0.75, Math.PI + 0.75, i / 13); return [ax[k] + Math.cos(a) * R, W.r + Math.sin(a) * R]; }), 0).map((h) => (x, y, z) => h(z, y))); const zh = Math.min(ax[k] + R, 2.06), zb = ax[k] - R; B.add(move(rbox(1.24, 0.4, zh - zb), [0, 0.62, (zh + zb) / 2]), FOND); B.add(move(rbox(2 * w - 0.14, 0.02, zh - zb), [0, 0.775, (zh + zb) / 2]), FOND);
    if (k === 'r') for (const g of [1, -1]) B.add(tube(Array.from({ length: 11 }, (_, i) => { const a = mix(-0.27, Math.PI + 0.27, i / 10); return [g * (w - 0.004), W.r + Math.sin(a) * R, ax.r + Math.cos(a) * R]; }), 0.024, 6), ROUGE); }
  B.add(s.take((x, y) => y - 0.62), NUIT);
  const cote = (z0, z1, a, b, dg, dd, l) => { const m = s.take((x) => 0.8 - X(x), (x, y) => a - y, (x, y) => y - b), [g, d] = split(m, (x) => -x), c = [0, (a + b) / 2, (z0 + z1) / 2]; B.add(g, { rough: l, uv: pose(dg, 'left', c, z1 - z0, b - a) }); B.add(d, { rough: l, uv: pose(dd, 'right', c, z1 - z0, b - a) }); };
  cote(zr + 0.1, zf - 0.05, 0.62, 1.3, DESSIN.flancG, DESSIN.flancD, 0.42); cote(zr + 0.1, zf - 0.15, 2.0, 2.2, DESSIN.friseG, DESSIN.friseD, 0.42);
  B.add(s.take((x, y, z) => 1.6 - z, (x, y) => 2.02 - y, (x, y) => y - 2.21), { rough: 0.42, uv: pose(DESSIN.fronton, 'front', [0, 2.115, 0], 1.66, 0.2) }); B.add(s.take((x, y, z) => z + 2.6, (x, y) => 2.02 - y, (x, y) => y - 2.21), { rough: 0.42, uv: pose(DESSIN.linteau, 'back', [0, 2.115, 0], 1.66, 0.2) });
  { const m = s.take((x, y, z) => z + 2.7, (x, y) => y - 1.32), [g, d] = split(m, (x) => -x); for (const [p, x] of [[g, 0.78], [d, -0.78]]) B.add(p, { rough: 0.45, uv: pose(DESSIN.dos, 'back', [x, 0.86, 0], 0.46, 1.1) }); }
  B.add(s.take((x, y) => 2.2 - y), BLANC); B.add(s.take((x, y, z) => 1.8 - z, (x, y) => y - 1.32), BLEU); B.add(s.m, JAUNE); for (const [y, l] of [[1.315, ROUGE], [1.995, VERT]]) for (const g of [1, -1]) B.add(move(rbox(0.018, 0.028, zf - zr - 0.42, 0.006), [g * w, y, (zf + zr) / 2 - (y > 1.5 ? 0.06 : 0)]), l);
  for (const g of [1, -1]) for (const z of [1.08, 1.95]) B.add(move(rbox(0.004, 0.66, 0.008), [g * (w + 0.001), 0.95, z]), NOIR); for (const g of [1, -1]) B.add(move(rbox(0.025, 0.03, 0.14, 0.008), [g * (w + 0.012), 1.22, 1.2]), CHROME); B.add(move(rbox(0.05, 0.64, 0.03, 0.01), [0, 1.69, zf - 0.075], [-0.16, 0, 0]), NOIR);
  // Capot court et arrondi, calandre à barreaux, deux yeux peints, ailes rondes.
  const nez = new Skin(iso((x, y, z) => smax(smax(x - 0.74 + 0.1 * (z - 2.0) ** 2 + 0.05 * Math.max(0, y - 0.8), y - (1.27 - 0.1 * (z - 2.05) - 0.1 * x * x), 0.16), smax(z - (2.86 - 0.09 * x * x - 0.1 * Math.max(0, y - 0.95)), 0.55 - y, 0.08), 0.12), { x: 0.8, y0: 0.5, y1: 1.36, z0: 2.0, z1: 2.95 }, [0.095, 0.08, 0.09]));
  nez.take((x, y, z) => z - 2.07); const both = (m, l) => B.add(m, { ...l, both: true }), avant = nez.take((x, y, z) => 2.7 - z), cal = poly([[-0.27, 0.68], [0.27, 0.68], [0.24, 1.1], [-0.24, 1.1]], 0.05), av = new Skin(avant);
  creuser(B, av.take((x, y) => cal(x, y)), 0.06, DEVANT, FOND, CHROME); for (let i = -4; i <= 4; i++) B.add(move(rbox(0.014, 0.42, 0.025, 0.004), [i * 0.052, 0.89, 2.835]), CHROME); for (const m of [av.m, mirror(av.m)]) B.add(m, { rough: 0.4, uv: pose(DESSIN.capot, 'front', [0, 0.9, 0], 1.46, 0.66) });
  { const j = nez.take((x) => 0.55 - x, (x, y) => y - 1.14); B.add(j, { rough: 0.42, uv: pose(DESSIN.joue, 'left', [0, 0.85, 2.4], 0.62, 0.6) }); B.add(mirror(j), { rough: 0.42, uv: pose(DESSIN.joue, 'right', [0, 0.85, 2.4], 0.62, 0.6) }); both(nez.gap((x, y, z) => x - 0.6 + 0.05 * (z - 2), [(x, y) => 1.0 - y]), NOIR); both(nez.m, JAUNE); }
  phareRond(B, G, [0.52, 0.735, 2.85], 0.088, CHROME, 18); for (const g of [1, -1]) B.add(move(rbox(0.09, 0.05, 0.05, 0.02), [g * 0.86, 0.9, 2.4]), cligno(g));
  both(loft(Array.from({ length: 12 }, (_, i) => { const a = mix(-0.12, Math.PI * 0.93, i / 11), R = W.r + 0.11, c = Math.cos(a), n = Math.sin(a); return [[0.62, R], [0.95, R], [1.01, R - 0.025], [1.025, R - 0.07], [1.005, R - 0.075], [0.94, R - 0.035], [0.62, R - 0.03]].map(([x, r]) => [x, W.r + n * r, ax.f + c * r]); }), { deg: 40 }), BLEU);
  B.add(balai([[0, 2.95], [0.6, 2.93], [0.88, 2.82], [0.98, 2.7]], [[-0.05, 0.4], [0.02, 0.4], [0.03, 0.44], [0.03, 0.52], [0.02, 0.56], [-0.05, 0.56]], 28), BLANC); both(move(rbox(0.06, 0.08, 0.5), [0.4, 0.47, 2.65]), FOND); B.add(balai([[0, -3.0], [0.98, -3.0]], [[-0.04, 0.42], [0.1, 0.42], [0.1, 0.48], [-0.04, 0.48]], 28), PLAST);
  // Arrière : un battant fermé, l'autre grand ouvert, échelle, marchepied, feux ronds.
  const battant = (zone, at, ry) => { const p = new Skin(rbox(0.52, 1.36, 0.035, 0.01, [2, 1, 1])), v = pans([[-0.17, 0.12], [0.17, 0.12], [0.17, 0.52], [-0.17, 0.52]], 0.05), t = p.take(...v); const pl = (m) => move(m, at, [0, ry, 0]); B.add(pl(hem(split(t, (x, y, z) => z)[0], 0.03)), NOIR); G.add(pl(split(t, (x, y, z) => z)[0]), { paint: VERRE }); B.add(pl(p.m), { rough: 0.45, uv: (x, y, z) => { const dx = x - at[0], dz = z - at[2], u = Math.cos(ry) * dx - Math.sin(ry) * dz; return pose(zone, 'back', [0, at[1], 0], 0.52, 1.36)(u, y, 0); } }); };
  battant(DESSIN.porteB, [-0.265, 1.3, zr + 0.02], 0); { const a = 2.45, c = 0.265; battant(DESSIN.porte, [0.54 - Math.cos(a) * c, 1.3, zr - 0.02 - Math.sin(a) * c], -a); }
  B.add(move(rbox(1.0, 0.035, 0.24, 0.01), [0, 0.45, zr - 0.16]), ALU); for (const x of [-0.94, -0.66]) B.add(tube([[x, 0.6, zr - 0.07], [x, 2.2, zr - 0.07], [x, 2.5, zr + 0.1]], 0.016, 5), ROUGE); for (let i = 0; i < 7; i++) B.add(tube([[-0.94, 0.72 + i * 0.24, zr - 0.07], [-0.66, 0.72 + i * 0.24, zr - 0.07]], 0.013, 5), ROUGE);
  for (const g of [1, -1]) { feuRond(B, [g * 0.93, 0.565, zr - 0.004], 0.045, FEU, CHROME, g); feuRond(B, [g * 0.8, 0.565, zr - 0.004], 0.045, cligno(g), CHROME, g); B.add(move(rbox(0.08, 0.05, 0.03, 0.01), [g * 0.93, 1.96, zr]), STOP); } B.add(move(rbox(0.08, 0.05, 0.03, 0.01), [-0.68, 0.565, zr]), RECUL);
  plaque(B, DESSIN.plaque, pose, 'back', [0, 0.35, zr - 0.2], 0.36, 0.078); plaque(B, DESSIN.plaque, pose, 'front', [0, 0.48, 2.985], 0.42, 0.09); pot(B, [0.6, 0.36, zr - 0.05], 0.032);
  // Galerie chargée : ballots, natte, bassine, bidons, pneu.
  const yg = 2.36; both(tube([[0.86, yg, 1.2], [0.86, yg, -2.75]], 0.017, 5), ROUGE); both(tube([[0.88, yg + 0.16, 1.2], [0.88, yg + 0.16, -2.75]], 0.015, 5), ROUGE); for (let i = 0; i < 6; i++) { const z = 1.2 - i * 0.79; both(tube([[0.88, 2.21, z], [0.86, yg, z], [0.88, yg + 0.16, z]], 0.014, 5), ROUGE); B.add(tube([[-0.86, yg, z], [0.86, yg, z]], 0.015, 5), ROUGE); } for (const z of [1.2, -2.75]) B.add(tube([[-0.88, yg + 0.16, z], [0.88, yg + 0.16, z]], 0.015, 5), ROUGE);
  for (const [x, z, l, h, p, c, r] of [[0.4, 0.5, 0.7, 0.28, 0.8, 0x2f7d8c, 0.1], [-0.4, 0.62, 0.62, 0.24, 0.6, 0xc9b88e, 0.1], [-0.35, -0.2, 0.75, 0.34, 0.7, 0x9c3d5c, 0.13], [0.42, -0.62, 0.6, 0.32, 0.9, 0xd9ceb2, 0.13], [-0.4, -1.1, 0.5, 0.26, 0.7, 0x6f8a3a, 0.09]]) B.add(move(rbox(l, h, p, r, [1, 1, 1], 2), [x, yg + 0.02 + h / 2, z], [0, x * 0.4, 0]), { c, rough: 0.95 });
  B.add(move(lathe([[-0.6, 0.001], [-0.6, 0.09], [0.6, 0.09], [0.6, 0.001]], 12, 40), [0.1, yg + 0.1, -1.72]), { rough: 0.95, uv: pose(DESSIN.tissu, 'back', [0.1, yg + 0.1, 0], 1.3, 0.8) }); for (const x of [0.62, 0.38]) B.add(move(rbox(0.18, 0.3, 0.3, 0.04), [x, yg + 0.16, -2.3]), JAUNE); B.add(move(lathe([[-0.08, 0.19], [-0.09, 0.27], [-0.07, 0.31], [0.07, 0.31], [0.09, 0.27], [0.08, 0.19]], 18, 40), [-0.42, yg + 0.1, -2.28], [0, 0, Math.PI / 2]), GOMME);
  retro(B, [1.13, 1.52, 1.98], [0.98, 1.6, 1.86], [0.15, 0.24, 0.05], CHROME, CHROME); for (const x0 of [-0.62, 0.22]) B.add(tube([[x0, 1.36, 2.1], [x0 + 0.36, 1.45, 2.09]], 0.007, 4), NOIR);
  // Habitacle : bancs, planche de tôle, pompons au pare-brise.
  const BANC = { rough: 0.95, uv: (x, y, z) => pose(DESSIN.tissu, 'back', [0, 1.2, 0], 2.0, 1.0)(x, y + z * 0.4, 0) }; for (const z of [0.35, -0.45, -1.25]) for (const x of [0.58, -0.58]) siege(B, x, z, 1.12, 0.72, BANC, { pied: 0.8, tete: false, dos: 0.36 }); siege(B, 0.45, 1.02, 1.17, 0.56, BANC, { pied: 0.8, tete: false, dos: 0.4 }); siege(B, -0.48, 1.02, 1.17, 0.8, BANC, { pied: 0.8, tete: false, dos: 0.4 });
  B.add(move(rbox(1.84, 0.1, 0.3, 0.02), [0, 1.3, 1.89]), JAUNE); B.add(move(rbox(1.86, 0.46, 0.04), [0, 1.04, 1.9]), NUIT); B.add(move(rbox(0.46, 0.14, 0.06, 0.02), [0.45, 1.39, 1.79], [0.3, 0, 0]), NUIT); for (const [x, r, a] of [[0.54, 0.055, 0.5], [0.38, 0.04, -0.8]]) cadran(B, [x, 1.4, 1.752], r, { aiguille: a, rot: [0.3, 0, 0] }); B.add(move(rbox(0.22, 0.055, 0.02, 0.004), [0, 1.3, 1.735]), { rough: 0.4, light: LAMP.gauge, uv: pose(DESSIN.radio, 'back', [0, 1.3, 0], 0.22, 0.052) });
  B.add(tube([[0.12, 0.8, 1.62], [0.12, 1.2, 1.5]], 0.012, 5), ALU); B.add(move(lathe([[-0.035, 0.001], [0, 0.035], [0.035, 0.001]], 10, 60), [0.12, 1.23, 1.49]), ROUGE); for (let i = 0; i < 9; i++) B.add(move(lathe([[-0.022, 0.001], [0, 0.024], [0.022, 0.001]], 7, 80), [mix(-0.78, 0.78, i / 8), 1.965 - 0.012 * (i % 2), 1.9]), [ROUGE, JAUNE, VERT][i % 3]); retroInt(B, 1.9, 1.86);
  return { B, G, q: { ax, roue: { f: W, r: W } }, wheel: roue({ jante: 0.6, style: 'tole', n: 6, look: fixe(0xf5c21a, { rough: 0.5 }), moyeu: ROUGE, blanc: 0.05 }), jante: 0.58, flou: 0xb9921c, steering: volant({ r: 0.235, e: 0.014, jante: { c: 0x1a1a1c, rough: 0.4 }, branche: ROUGE }), volant: [0.45, 1.36, 1.6, 0.95], braquage: 3.2,
    eye: vec([0.45, 1.74, 1.16]), capot: vec([0, 1.62, 2.2]), exhausts: [vec([0.6, 0.36, zr - 0.1])], phares: [0.52, 0.735, 2.75] };
}
