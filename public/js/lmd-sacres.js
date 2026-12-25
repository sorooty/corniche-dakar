// Les trois grandes mosquées. Repères et emprises : OpenStreetMap ; hauteurs publiées quand elles existent (45, 67 et 80 m).
import { N, rect, rond } from './lmd-kit.js';

const BLANC = '#f0eee7', ROUGE = '#97202a', SAUGE = '#8c9889', VERT = '#1d7a50', OR = '#d6a02c', NUIT = '#1b2322';

/** Rangée de merlons en pointe le long d'un plan fermé. */
function creneaux(b, plan, y, pas, h, hex) {
  b.c(hex, 0, .12); if (!b.q) return b.prisme(plan, y, y + h * .55, { toit: null });
  plan.forEach((a, i) => { const c = plan[(i + 1) % plan.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(1, Math.round(l / pas)), ux = (c[0] - a[0]) / l, uz = (c[1] - a[1]) / l, P = (t, k, e) => [a[0] + ux * t - uz * e, k, a[1] + uz * t + ux * e]; for (let k = 0; k < n; k++) { const t = ((k + .5) * l) / n, w = (l / n) * .42; for (const e of [.09, -.09]) b.quad(P(t - w, y, e), P(t + w, y, e), P(t + w * .15, y + h, e), P(t - w * .15, y + h, e)); } });
}

/**
 * Mosquée de la Divinité, Ouakam. x : longueur du bâtiment, les minarets au bout du côté de la mer ; z : vers la route.
 * Bâtiment de 29,5 × 18,7 m, minarets carrés de 45 m serrés l'un contre l'autre.
 */
export function divinite(b) {
  const L = 29.4, l = 18.6, H = 14.1, plan = rect(L, l);
  // esplanade, clôture, marches vers la plage
  b.terrasse([[-24, -20], [31, -20], [31, 21], [-24, 21]], 0, '#c9b793', '#d8cfbd', 1.1, 7);
  const bord = [[-24, 21], [-24, -20], [31, -20], [31, 21], [6, 21]], poteau = (x, z, k) => { b.c(k & 1 ? ROUGE : '#23463a', 0, .15).boite(x, 0, z, .55, 1.35, .55); if (b.q) b.c(BLANC, 0, .2).coupole(x, 1.35, z, .2); };
  b.gardeCorps(bord.map(([x, z]) => [x, 0, z]), { h: 1.1, hex: '#f2f1ec' }); b.gardeCorps([[-2, 0, 21], [-24, 0, 21]], { h: 1.1, hex: '#f2f1ec' });
  let k = 0; for (let i = 1; i < bord.length; i++) { const [a, c] = [bord[i - 1], bord[i]], m = Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]) / 6.8); for (let j = 0; j < m; j++) poteau(a[0] + ((c[0] - a[0]) * j) / m, a[1] + ((c[1] - a[1]) * j) / m, k++); }
  poteau(6, 21, 1); poteau(-2, 21, 0);
  b.c(BLANC, 0, .3).tranche([[-2.6, 0], [-1.7, 0], [-1.6, 2.6], [2, 5.1], [5.6, 2.6], [5.7, 0], [6.6, 0], [6.5, 4.2], [2, 6.9], [-2.5, 4.2]], 20.7, 21.5);
  b.volee([4, -.02, -20], [4, b.sol(4, -29) + .1, -29.5], 7);
  // corps
  b.c('#8a8478', N.PIERRE, 1.2, .4).prisme(rect(L + .8, l + .8), -.5, .35, { toit: '#b9ae98' });
  b.c(BLANC, N.OGIVE, 4.2, 4.7).murs(plan, .35, H + .35, 4.2); b.c('#cfcabd').fond(plan.map(([x, z]) => [x, H + .3, z]));
  b.c(BLANC, 0, .1).prisme(rect(L + .7, l + .7), H + .1, H + .75, { toit: null }); creneaux(b, rect(L + .7, l + .7), H + .75, .62, .62, ROUGE);
  for (const [x, z] of [[-L / 2, -l / 2], [-L / 2, l / 2], [L / 2, -l / 2], [L / 2, l / 2]]) b.c('#dcd8cc', 0, .25, 12).boite(x, 0, z, .9, H + .7, .9);
  // coupole basse, côté route
  b.c(BLANC, 0, .32).tour(-9.2, 0, [[5.0, H], [5.2, H + .9], [5.35, H + 1.9], [5.1, H + 3], [4.5, H + 3.8], [3.9, H + 4.2]]); b.c(ROUGE, 0, .3).tour(-9.2, 0, [[4.15, H + 4.1], [4.25, H + 4.5], [3.8, H + 4.75]]);
  b.c(SAUGE, 0, .3).tour(-9.2, 0, [[4.1, H + 4.7], [3.95, H + 5.3], [3.2, H + 6.3], [2, H + 7.05], [.7, H + 7.4], [.1, H + 7.8]]); b.c(OR, 0, .4).barre([-9.2, H + 7.4, 0], [-9.2, H + 9.4, 0], .08, 5); if (b.q) b.coupole(-9.2, H + 8.1, 0, .3);
  // minarets jumeaux
  for (const z of [-4.35, 4.35]) {
    const x = L / 2 - 3.7, w = 5.3, h = 34;
    b.c(BLANC, 0, .42, 24).prisme(rect(w, w, x, z), H, h, { toit: null }); b.pos(x, 0, z);
    for (let f = 0; f < 4; f++) {
      b.pos(x, 0, z, (f * Math.PI) / 2); const e = w / 2 + .05;
      b.c(ROUGE, 0, .22).quad([-.72, H + 1.6, e], [.72, H + 1.6, e], [.72, h - 2.6, e], [-.72, h - 2.6, e]).quad([-.72, h - 2.6, e], [.72, h - 2.6, e], [.02, h - 1.1, e], [-.02, h - 1.1, e]);
      b.c(BLANC, 0, .2).quad([-.5, H + 1.9, e + .03], [.5, H + 1.9, e + .03], [.5, h - 2.7, e + .03], [-.5, h - 2.7, e + .03]);
      const m = b.q ? 9 : 0; b.c('#141b1b'); if (!m) b.quad([-.32, H + 2, e + .06], [.32, H + 2, e + .06], [.32, h - 2.8, e + .06], [-.32, h - 2.8, e + .06]);
      for (let i = 0; i < m; i++) { const y = H + 2.1 + i * 1.62; b.c('#141b1b', 0, 0).quad([-.33, y, e + .06], [.33, y, e + .06], [.33, y + 1.15, e + .06], [-.33, y + 1.15, e + .06]); }
      if (b.q) b.c('#d9d6cb', 0, .3).boite(-w / 2 + .12, H, w / 2 - .12, .42, h - H, .42);
    }
    b.pos(x, 0, z); b.c(ROUGE, 0, .3).prisme(rect(w + .5, w + .5), h - .25, h + .2, {}); creneaux(b, rect(w + .5, w + .5), h + .2, .7, .55, ROUGE);
    b.c(BLANC, 0, .5).tour(0, 0, [[2.2, h + .2], [2.95, h + .9], [3.35, h + 2], [3.3, h + 3], [2.85, h + 3.9], [2.5, h + 4.2]]); b.c(ROUGE, 0, .5).tour(0, 0, [[2.75, h + 4.1], [2.85, h + 4.45], [2.5, h + 4.7]]);
    b.c(SAUGE, 0, .45).tour(0, 0, [[2.7, h + 4.6], [2.45, h + 5.3], [2, h + 6.3], [1.7, h + 7.1]]); b.c('#2a1416', 0, .1).tour(0, 0, [[1.5, h + 7.1], [1.5, h + 7.8]]); b.c(ROUGE, 0, .5).tour(0, 0, [[1.7, h + 7.7], [2.2, h + 7.95], [1.9, h + 8.1]]);
    b.c(SAUGE, 0, .45).tour(0, 0, [[2.1, h + 7.95], [2.2, h + 8.5], [1.95, h + 9.5], [1.3, h + 10.4], [.4, h + 11], [.06, h + 11.3]]); b.c(OR, 0, .5).barre([0, h + 11, 0], [0, h + 12.9, 0], .07, 5); b.point(0, h + 13, 0, .28, '#ff3b22', 1); b.pos();
  }
  // salle d'ablutions à coupole verte
  b.pos(22.5, 0, 7.5); b.c(BLANC, N.OGIVE, 3.1, 5).murs(rect(9.3, 9.3), 0, 5, 3.1); b.c('#cfcabd').fond(rect(9.3, 9.3).map(([x, z]) => [x, 5, z])); creneaux(b, rect(9.5, 9.5), 5, .55, .55, ROUGE);
  b.c(VERT, 0, .35).tour(0, 0, [[2, 5], [2.1, 5.7], [2, 6]]); b.c(NUIT, N.FEN, .9, 1.2).tour(0, 0, [[1.7, 6], [1.7, 7.1]]); b.c(VERT, 0, .4).tour(0, 0, [[2.5, 7], [2.75, 7.6], [2.4, 8.7], [1.5, 9.5], [.3, 10], [.05, 10.5]]).barre([0, 10, 0], [0, 11.6, 0], .06, 4); b.pos();
  for (const [x, z] of [[-22, 19], [-22, -18], [29, 19], [29, -18], [-22, 0]]) mat(b, x, 0, z, 7);
}

/** Candélabre à deux crosses. */
export function mat(b, x, y, z, h = 7) { b.c('#3b4a48').barre([x, y, z], [x, y + h, z], .08, 5); for (const s of [1, -1]) { b.c('#3b4a48').barre([x, y + h, z], [x + s * .9, y + h + .15, z], .05, 4); b.c('#ffd9a0', N.LUM, 3).boite(x + s * .9, y + h, z, .5, .12, .25); b.point(x + s * .9, y + h - .05, z, .4); } }

/** Grande Mosquée : salle de prière et cour à arcades, minaret carré de 67 m à losanges. */
export function grandeMosquee(b) {
  const T = '#23755a', C = '#ece4d2', bas = -4;
  const aile = (x, z, w, d, h) => { b.c(C, N.ARCADE, 4.4, h).murs(rect(w, d, x, z), 0, h, 4.4); b.c(C).prisme(rect(w, d, x, z), bas, 0, { toit: null }); b.c(C, 0, .15).prisme(rect(w + .8, d + .8, x, z), h, h + .9, { toit: '#cfc6b2' }); b.c(T, N.TOLE, .5, 0).prisme(rect(w + 1.6, d + 1.6, x, z), h + .5, h + 1.1, { toit: T }); b.c(C).prisme(rect(w - 1.4, d - 1.4, x, z), h + 1.1, h + 1.9, { toit: '#d8d0bd' }); };
  aile(3.5, -29, 85, 12, 9.5); aile(3.5, 19, 85, 32, 11.5); aile(-35, -8.5, 8, 29, 8.5); aile(42, -8.5, 8, 29, 8.5);
  b.c(C, 0, .3).tour(3.5, 25, [[7, 12], [7, 16]]); b.c(T, 0, .35).tour(3.5, 25, [[7.5, 16], [7.3, 18.5], [5.6, 21.4], [3, 23.2], [.1, 24.4]]);
  const w = 11.4, h = 49; b.pos(-35, 0, 56);
  b.c(C, 0, .3, 40).prisme(rect(w, w), bas, h, { toit: C });
  for (let f = 0; f < 4; f++) {
    b.pos(-35, 0, 56, (f * Math.PI) / 2); const e = w / 2 + .12, q = (x0, x1, y0, y1, o = 0) => b.quad([x0, y0, e + o], [x1, y0, e + o], [x1, y1, e + o], [x0, y1, e + o]);
    b.c('#e2d8c0', N.ARCADE, 2.6, 7); q(-3.9, 3.9, 10, 17); b.c('#8fa39c', N.SEBKA, 1.9, 2.6); q(-3.9, 3.9, 18.5, 40); b.c('#2f7f78', N.SEBKA, 1.2, 1.2); q(-4.9, 4.9, 43, 46.4); b.c(NUIT, 0, 0); for (const y of [22, 28, 34]) { b.c('#f0eadb', 0, .3); q(-1, 1, y - .3, y + 3.6, .1); b.c('#1b2426'); q(-.6, .6, y, y + 3.1, .2); }
    b.c(T, 0, .35); q(-w / 2 - .1, w / 2 + .1, 41.4, 42.2, .15);
  }
  b.pos(-35, 0, 56); b.c(C, 0, .35).prisme(rect(w + .7, w + .7), h, h + .8, {}); creneaux(b, rect(w + .5, w + .5), h + .8, 1.5, 1.5, C);
  b.c(C, N.ARCADE, 2.7, 9).murs(rect(5.4, 5.4), h, h + 9.5, 2.7); b.c(T, 0, .4).prisme(rect(6, 6), h + 9.5, h + 10.2, {}); creneaux(b, rect(5.9, 5.9), h + 10.2, 1, 1, C);
  b.c(T, 0, .4).tour(0, 0, [[2.4, h + 10.2], [2.5, h + 11.4], [2, h + 13], [1, h + 14.3], [.1, h + 14.9]]); b.c(OR, 0, .5).barre([0, h + 14.5, 0], [0, h + 18, 0], .12, 5); for (const y of [15.3, 16.2, 16.9]) b.coupole(0, h + y, 0, .4 - (y - 15.3) * .1); b.point(0, h + 18.2, 0, .45, '#ff3b22', 1); b.pos();
}

/** Massalikoul Djinane : marbre blanc, quatre coupoles, cinq minarets de 80 m. x de -144 à -26, z de -7 à 123. */
export function massalikoul(b) {
  const M = '#f3f0e8', bas = -4, corps = (p, h, t = 6.4) => { b.c(M).prisme(p, bas, 0, { toit: null }); b.c(M, N.ARCADE, t, h * .5).murs(p, 0, h, t); b.c(M, 0, .3).prisme(p.map(([x, z]) => [x + Math.sign(x + 85) * .7, z + Math.sign(z - 54) * .7]), h, h + 1.6, { toit: '#d9d5c9' }); if (b.q) creneaux(b, p, h + 1.6, 1.8, 1.3, M); };
  corps(rect(84, 100, -84, 50), 17); corps(rect(32, 21, -42, 26), 14); corps(rect(32, 13, -40, 105), 12); corps(rect(26, 20, -130, 25), 14); corps(rect(28, 13, -86, 117), 12); corps(rect(27, 12, -83, -4), 13);
  const dome = (x, z, r, y, hex) => { b.c(M, N.ARCADE, r * .52, r * .42).tour(x, z, [[r * .96, y], [r * .96, y + r * .42]]); b.c(hex, 0, .5).tour(x, z, [[r * 1.03, y + r * .42], [r * 1.05, y + r * .62], [r * .96, y + r * .92], [r * .72, y + r * 1.22], [r * .36, y + r * 1.42], [r * .05, y + r * 1.52]]); b.c(OR, 0, .6).barre([x, y + r * 1.5, z], [x, y + r * 1.5 + 4, z], .18, 5); };
  dome(-84, 48, 14, 18.5, OR); dome(-84, 88, 8, 18.5, OR); dome(-108, 18, 7, 18.5, '#3f8f4e'); dome(-60, 18, 7, 18.5, '#3f8f4e');
  for (const [x, z] of [[-122, 4], [-46, 4], [-122, 96], [-46, 96], [-84, -13]]) {
    b.pos(x, 0, z); const oct = (r) => rond(r, 8, 0, 0, Math.PI / 8);
    b.c(M, 0, .35, 30).prisme(rect(9, 9), bas, 24, { toit: M }); b.c(M, N.ARCADE, 3, 8).murs(rect(9.2, 9.2), 12, 20, 3);
    b.c(M, 0, .4, 60).prisme(oct(3.9), 24, 60, { toit: null, k: .92 }); b.c('#d9c48a', 0, .4).prisme(oct(4.1), 41, 42.2, { toit: null });
    for (const [y, r] of [[34, 5.2], [59, 5.4]]) { b.c(M, 0, .45).peau([oct(3.7), oct(r), oct(r)].map((p, i) => p.map(([X, Z]) => [X, y + [-1.6, .2, 1.5][i], Z]))); b.fond(oct(r).map(([X, Z]) => [X, y + .3, Z])); }
    b.c(M, N.ARCADE, 2.2, 7).prisme(oct(2.9), 59, 66.5, { toit: null }); b.c(M, 0, .5).prisme(oct(3.7), 66.5, 67.3, {});
    b.c(OR, 0, .6).tour(0, 0, [[2.5, 67.3], [3, 68.8], [2.7, 70.8], [1.6, 72.8], [.5, 74.2], [.35, 76], [.6, 76.6], [.1, 77.3]]).barre([0, 77, 0], [0, 80, 0], .12, 4); b.point(0, 80.2, 0, .5, '#ff3b22', 1); b.pos();
  }
}
