// Les deux collines des Mamelles : l'escalier et la sculpture d'un côté, le phare de l'autre.
import { N, rect, rond } from './lmd-kit.js';
import { mat } from './lmd-sacres.js';

/**
 * Escalier qui suit le relief entre deux points [x, z], en n volées séparées de paliers. Chaque marche reste au-dessus du sol.
 * y0, y1 : hauteurs imposées aux deux bouts.
 */
export function escalier(b, A, B, w, n, { y0, y1, palier = 2.4, lampes = true, rampe = true } = {}) {
  const D = Math.hypot(B[0] - A[0], B[1] - A[1]), lp = palier / D, lf = (1 - lp * (n - 1)) / n, P = (t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t], nx = -(B[1] - A[1]) / D, nz = (B[0] - A[0]) / D;
  const S = (t) => { const [x, z] = P(t); return Math.max(b.sol(x, z), b.sol(x + nx * w / 2, z + nz * w / 2), b.sol(x - nx * w / 2, z - nz * w / 2)); };
  const Y = Array.from({ length: n + 1 }, (_, i) => { const t = i * (lf + lp); return Math.max(S(Math.min(1, t)), S(Math.max(0, t - lp))) + .25; }); if (y0 !== undefined) Y[0] = y0; if (y1 !== undefined) Y[n] = y1;
  for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) for (let j = 1; j < 6; j++) { const u = j / 6, e = S(i * (lf + lp) + lf * u) + .15 - (Y[i] * (1 - u) + Y[i + 1] * u); if (e > 0) { if (i) Y[i] += e; if (i + 1 < n) Y[i + 1] += e; } }
  for (let i = 0; i < n; i++) {
    const t0 = i * (lf + lp), a = P(t0), c = P(t0 + lf), haut = [a[0], Y[i], a[1]], bas = [c[0], Y[i + 1], c[1]]; if (Y[i] >= Y[i + 1]) b.volee(haut, bas, w); else b.volee(bas, haut, w);
    if (rampe) for (const e of w > 9 ? [-.17, .17] : [0]) b.c('#6e6a60', 0, .1).barre([a[0] + nx * w * e, Y[i] + .95, a[1] + nz * w * e], [c[0] + nx * w * e, Y[i + 1] + .95, c[1] + nz * w * e], .05, 4);
    if (i < n - 1) { const d = P(t0 + lf + lp), W = w / 2 + .7, y = Y[i + 1], q = [[c[0] + nx * W, c[1] + nz * W], [d[0] + nx * W, d[1] + nz * W], [d[0] - nx * W, d[1] - nz * W], [c[0] - nx * W, c[1] - nz * W]]; b.c('#efe6d2', 0, .08).prisme(q, y - 5, y, { toit: null }); b.c('#e4d8bb', N.DALLE, 1.2, 0).fond(q.map(([x, z]) => [x, y, z])); }
    if (lampes) for (const s of [1, -1]) { const x = a[0] + nx * s * (w / 2 + .35), z = a[1] + nz * s * (w / 2 + .35), y = Y[i] + .75; b.c('#efe6d2', 0, .2).boite(x, y - .3, z, .8, 1.5, .8); b.c('#ffd39a', N.LUM, 3).boite(x, y + 1.2, z, .5, .5, .5); b.point(x, y + 1.45, z, .5); }
  }
  return Y;
}

/** Lame de bronze : section en amande, chemin f(t) → [x, y, z], largeur et épaisseur L(t), E(t), orientation V(t). */
function lame(b, f, L, E, V, n = b.q ? 40 : 14) {
  const rows = [], m = b.q ? 14 : 8, u3 = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = f(t), a = f(Math.max(0, t - .01)), c = f(Math.min(1, t + .01)), T = u3([c[0] - a[0], c[1] - a[1], c[2] - a[2]]), v = V(t), k = v[0] * T[0] + v[1] * T[1] + v[2] * T[2], W = u3([v[0] - k * T[0], v[1] - k * T[1], v[2] - k * T[2]]), Q = [T[1] * W[2] - T[2] * W[1], T[2] * W[0] - T[0] * W[2], T[0] * W[1] - T[1] * W[0]];
    rows.push(Array.from({ length: m }, (_, j) => { const w = (j / m) * 6.28319, x = Math.cos(w) * L(t) / 2, y = Math.sign(Math.sin(w)) * Math.abs(Math.sin(w)) ** 1.35 * E(t) / 2; return [p[0] + W[0] * x + Q[0] * y, p[1] + W[1] * x + Q[1] * y, p[2] + W[2] * x + Q[2] * y]; }));
  }
  return b.peau(rows, { pli: .35 });
}

/**
 * Colline de la Renaissance. Le grand escalier part du sommet vers le parvis, comme sur le terrain, puis descend à la route.
 * La sculpture est une création abstraite : deux croissants qui se répondent, trois vagues à leur pied, un anneau d'or.
 */
export function renaissance(b, lieu) {
  // socle : anneau de pierre réel (29 m de rayon), gradins, tambour
  const R = 27, oct = (r, n = 40) => rond(r, n), sol = Math.min(...rond(R + 2, 12).map(([x, z]) => b.sol(x, z)));
  b.c('#c8b186', N.PIERRE, 2, .8).prisme(oct(R + 1), sol - 2, 1.2, { toit: null }); b.c('#ddceab', N.DALLE, 1.4, 5).fond(oct(R + 1).map(([x, z]) => [x, 1.2, z]));
  b.gardeCorps([...oct(R + .5, 36), oct(R + .5, 36)[0]].map(([x, z]) => [x, 1.2, z]).filter((p, i, a) => i > 1 && i < a.length - 1), { plein: true, h: .95, hex: '#efe4c8' });
  b.c('#b79a6b', N.PIERRE, 1.6, .7).prisme(oct(19), 1.2, 6.2, { k: .93, toit: '#d8c8a2' }); b.c('#2c2a27', N.VERRE, 2.4, 3.4).tour(0, 0, [[18.75, 2.1], [18.35, 5.3]], 40); b.c('#e9dcbc', 0, .3).prisme(oct(18.8), 6.2, 7, {}); b.c('#5b4a38', N.PIERRE, 1.8, .8).prisme(oct(13), 7, 10.2, { k: .88, toit: '#7a6448' });
  for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.2832; b.c('#ffd39a', N.LUM, 2.2).boite(Math.cos(a) * 23, 1.2, Math.sin(a) * 23, .6, .5, .6); if (k % 2) b.point(Math.cos(a) * 23, 1.9, Math.sin(a) * 23, .6); }
  // sculpture, tournée pour s'ouvrir vers les deux sens de circulation
  b.pos(0, 9.6, 0, -.75); const cl = (x, a, c) => Math.min(c, Math.max(a, x)), fuseau = (t, w0, w1, p = .3) => (t < p ? w0 + (w1 - w0) * Math.sin((t / p) * 1.5708) : w1 * Math.cos(((t - p) / (1 - p)) * 1.5708) ** .85) + .12;
  b.c('#8a5a2e', N.BRONZE, .55, 22);
  lame(b, (t) => { const a = -.95 + t * 2.62; return [4 - Math.cos(a) * 21 * (1 - .12 * t), 19.5 + Math.sin(a) * 23.5, -7 * t * t + 1.5]; }, (t) => fuseau(t, 6, 10.5), (t) => fuseau(t, 4.6, 3.4) * .9, (t) => { const a = -.95 + t * 2.62; return [Math.cos(a), -Math.sin(a), .25 * t]; });
  b.c('#9c6a36', N.BRONZE, .5, 18);
  lame(b, (t) => { const a = -.9 + t * 2.3; return [-3.5 + Math.cos(a) * 14.5, 12.2 + Math.sin(a) * 15.6, 6 * t * t - 2]; }, (t) => fuseau(t, 5, 7.6), (t) => fuseau(t, 3.8, 2.7) * .9, (t) => { const a = -.9 + t * 2.3; return [-Math.cos(a), -Math.sin(a), -.2 * t]; });
  b.c('#74491f', N.BRONZE, .5, 12);
  for (let k = 0; k < 3; k++) { const o = 1.15 + k * 2.05, h = 12.5 - k * 2.2; lame(b, (t) => { const w = o + t * 1.75, r = 8.2 - 1.8 * t; return [Math.cos(w) * r, -.4 + h * Math.sin(t * 1.62), Math.sin(w) * r]; }, (t) => fuseau(t, 4, 5, .25), (t) => fuseau(t, 1.8, 1.5, .25), (t) => { const w = o + t * 1.75; return [Math.cos(w), .5, Math.sin(w)]; }, b.q ? 22 : 8); }
  { const O = [], n = b.q ? 48 : 20; for (let i = 0; i <= n; i++) { const a = (i / n) * 6.28319; O.push([-.5 + Math.cos(a) * 5.6, 26.5 + Math.sin(a) * 5.6, -.5 + Math.cos(a) * 1.4]); } b.c('#d8a63a', N.BRONZE, .9, 60).tube(O, .62, b.q ? 10 : 5, [0, 0, 1]); }
  b.pos(); b.point(...((c, s) => [4 * c + 0, 9.6 + 43, -4 * s])(Math.cos(-.75), Math.sin(-.75)), .5, '#ff3b22', 1);
  // grand escalier jusqu'au parvis, puis volée vers la route
  const V = lieu(9828, -74), l = Math.hypot(...V), u = [V[0] / l, V[1] / l], haut = [u[0] * (R + .6), u[1] * (R + .6)], yP = Math.max(b.sol(...V), b.sol(...lieu(9838, -66)), b.sol(...lieu(9824, -84)), b.sol(...lieu(9840, -84))) + .4;
  escalier(b, haut, [V[0] - u[0] * 8, V[1] - u[1] * 8], 17, 7, { y0: 1.2, y1: yP, palier: 3 });
  const parvis = rond(13, 32, ...V); b.terrasse(parvis, yP, '#c8b186', '#e0d2b0', 1.3, 6);
  b.c('#b98c55', N.DALLE, .9, 0).prisme(rond(4.2, 28, ...V), yP, yP + .35, {}); b.c('#1c5c6e', N.EAU).fond(rond(3.6, 28, ...V).map(([x, z]) => [x, yP + .4, z]));
  const f = lieu(9828, -26), g = lieu(9828, -62.5); escalier(b, g, f, 13, 4, { y0: yP, palier: 2.6 });
  for (const s of [-9.5, 9.5]) { const [x, z] = lieu(9828 + s, -27), y = b.sol(x, z); b.c('#d9c79f', N.PIERRE, 1.4, .6).boite(x, y - 1.5, z, 2.4, 6.5, 2.4); b.c('#efe4c8', 0, .4).boite(x, y + 5, z, 3, .5, 3); b.c('#ffd39a', N.LUM, 2.6).boite(x, y + 5.5, z, 1.1, 1, 1.1); b.point(x, y + 6, z, .8); }
  for (const s of [-24, -17, 17, 24]) { const [x, z] = lieu(9828 + s, -30); b.drapeau(x, b.sol(x, z), z, 11, .6); }
  for (const s of [9818, 9838]) { const [x, z] = lieu(s, -74); mat(b, x, yP, z, 7); }
}

/** Phare des Mamelles (1864) : maison blanche et tour ronde accolée, lanterne vitrée. Renvoie la hauteur du foyer. */
export function phare(b) {
  const W = '#f3f1ea', T = -9, y1 = 7.2;
  b.terrasse(rect(46, 30, -12, 2), .3, '#a89b84', '#cbbfa6', 1.1, 0); b.gardeCorps([[-35, .3, 17], [11, .3, 17], [11, .3, -13], [-35, .3, -13]], { plein: true, h: 1.1, hex: '#eae5d8' });
  b.c(W, N.FEN, 3.1, 3.5).murs(rect(15.5, 11, T, 0), .3, y1 + .1, 3.1); b.c('#b9402f').fond(rect(15.5, 11, T, 0).map(([x, z]) => [x, y1, z])); b.c(W, 0, .4).prisme(rect(16.3, 11.8, T, 0), y1, y1 + .5, { toit: '#cfc9bb' }).prisme(rect(15.5, 11, T, 0), y1 + .5, y1 + 1.4, { toit: null });
  b.c(W, N.FEN, 3, 3.2).murs(rect(9, 8, T - 1.5, -.5), y1 + .5, y1 + 3.9, 3); b.c(W, 0, .4).prisme(rect(9.6, 8.6, T - 1.5, -.5), y1 + 3.9, y1 + 4.4, { toit: '#cfc9bb' });
  for (const [x, z, w, d] of [[-29, 9, 11, 7], [-29, -8, 9, 6]]) { b.c('#efe9db', N.FEN, 2.8, 3.3).murs(rect(w, d, x, z), .3, 3.6, 2.8); b.c('#b9402f', N.TOLE, .4, .5).prisme(rect(w + 1, d + 1, x, z), 3.6, 5.2, { k: 1, toit: '#a8412f' }); }
  b.pos(1.4, 0, 1.6);                                  // la tour, devant la maison, côté route
  b.c(W, 0, .75, 0).tour(0, 0, [[3.4, .2], [3.3, .9], [2.95, 1.1], [2.65, 11.2], [2.65, 11.6], [3.3, 12.1], [3.35, 12.5]]); b.fond(rond(3.3, 24).map(([x, z]) => [x, 12.5, z]));
  b.c('#26302f'); for (const [a, y] of [[1.1, 4.4], [1.1, 8.2], [2.7, 6.4], [-.4, 6.4]]) b.boite(Math.cos(a) * 2.75, y, Math.sin(a) * 2.75, .5, 1.3, .8, -a);
  b.gardeCorps([...rond(3.1, 16), rond(3.1, 16)[0]].map(([x, z]) => [x, 12.5, z]), { h: 1, hex: '#e8e4d9' });
  b.c(W, 0, .8).tour(0, 0, [[1.95, 12.5], [1.95, 13.6], [2.1, 13.7]]); b.c('#e9f3f4', N.VITRINE, .72, 2.4).tour(0, 0, [[1.75, 13.7], [1.75, 16.1]]); b.c('#fff2cf', N.LUM, 2.4).tour(0, 0, [[.7, 13.8], [.95, 14.9], [.7, 16]]);
  b.c(W, 0, .6).tour(0, 0, [[2.15, 16], [2.2, 16.3], [1.7, 17.1], [.8, 17.8], [.25, 18], [.3, 18.4], [.05, 18.7]]).barre([0, 18.5, 0], [0, 20.4, 0], .05, 4); b.pos();
  for (const x of [-19, -22]) b.c('#c9c9c6').barre([x, 3, -4], [x, 15, -4], .07, 4); b.point(-19, 15.2, -4, .3, '#ff3b22', 1);
}
/** Position du foyer dans le repère du phare. */
export const FOYER = [1.4, 14.9, 1.6];
