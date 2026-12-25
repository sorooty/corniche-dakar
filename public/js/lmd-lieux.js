// Les lieux au bord de la route : Porte du Millénaire, Place du Souvenir, Sea Plaza, Soumbédioune, Magic Land.
// lieu(s, d) donne la position [x, z] d'un point de la route dans le repère du site ; bord(s) la distance de l'axe où le décor peut commencer.
import { rng } from './core.js';
import { N, rect, rond, anneau } from './lmd-kit.js';
import { mat } from './lmd-sacres.js';
import { escalier } from './lmd-mamelles.js';

const CREME = '#ecdfc0', TERRE = '#9c4a2e', TRAVERTIN = '#c9b498', BLANC = '#f1eee6';
const plusHaut = (b, plan) => Math.max(...plan.flatMap(([x, z], i) => { const [u, w] = plan[(i + 1) % plan.length]; return [b.sol(x, z), b.sol((x + u) / 2, (z + w) / 2)]; }));
/** Décale un plan vers l'intérieur. */
const retrait = (p, e) => { let A = 0; p.forEach((a, i) => { const c = p[(i + 1) % p.length]; A += a[0] * c[1] - c[0] * a[1]; }); const s = Math.sign(A) * e; return p.map((a, i) => { const q = p[(i + p.length - 1) % p.length], c = p[(i + 1) % p.length], n = (u, v) => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]); return [-(v[1] - u[1]) / l, (v[0] - u[0]) / l]; }, m = n(q, a), o = n(a, c), k = Math.max(.35, 1 + m[0] * o[0] + m[1] * o[1]); return [a[0] + ((m[0] + o[0]) / k) * s, a[1] + ((m[1] + o[1]) / k) * s]; }); };

/** Trois portails de pierre claire au profil de voile, de plus en plus hauts vers l'océan. */
export function porte(b, lieu, bord) {
  const S = (s, d) => lieu(1073 + s, d), plan = [S(-42, -bord(1031)), S(-20, -bord(1053)), S(0, -bord(1073)), S(20, -bord(1093)), S(42, -bord(1115)), S(42, -58), S(22, -66), S(-20, -64), S(-38, -53)], y = plusHaut(b, plan) + .12;
  b.terrasse(plan, y, '#c3ab80', '#c98f74', .8, 8); const g = plan.slice(4).concat([plan[0]]).map(([x, z]) => [x, y, z]); b.gardeCorps(g, { plein: true, h: .8, hex: '#eee4cc' });
  const [ox, oz] = S(0, -43), at = (x, z, r = 0) => b.pos(ox + x, y, oz + z, r);
  for (const [x, z, H, a] of [[17, 8, 9.5, .45], [7, -1.5, 15, -.5], [-6, -13, 23, 0]]) {
    const W = H * .8, o = [[-.60, 0], [-.52, .22], [-.47, .5], [-.45, .78], [-.42, .93], [-.37, 1], [-.33, .985], [-.22, .925], [-.08, .885], [.1, .855], [.28, .835], [.42, .82], [.44, .6], [.49, .3], [.60, 0]].map(([u, v]) => [u * W, v * H + .5]), e = .7 + H * .035;
    at(x, z, a); b.c('#b79f76', N.PIERRE, 1.5, .5).prisme(rect(W * 1.45, e * 2 + 3), -.6, .5, { toit: '#d9c8a4' });
    b.c(CREME, N.PIERRE, 1.5, .75).tranche(o, -e, e, [[-.25 * W, .5 + .04 * H], [.2 * W, .5 + .04 * H], [.2 * W, .5 + .66 * H], [-.25 * W, .5 + .66 * H]]);
    b.c('#c9ac77', 0, .5); for (const s of [1, -1]) for (const [x0, x1, y0, y1] of [[-.29, -.25, .04, .70], [.2, .24, .04, .70], [-.25, .2, .66, .70]]) { const k = s * (e + .06), q = [[x0 * W, .5 + y0 * H, k], [x1 * W, .5 + y0 * H, k], [x1 * W, .5 + y1 * H, k], [x0 * W, .5 + y1 * H, k]]; b.quad(...(s > 0 ? q : q.reverse())); }
    for (const s of [1, -1]) for (const u of [-.4, .35]) { b.c('#ffd39a', N.LUM, 2.6).boite(u * W, .5, s * (e + 1.1), .7, .3, .4); }
  }
  // bassin et jets
  at(-24, 4); b.c('#d9c9a6', N.PIERRE, 1.2, .5).prisme(rect(16, 7), -.2, .55, { toit: null }); b.c('#e9dcbc').prisme(rect(16.5, 7.5), .5, .62, {}); b.c('#1d6f86', N.EAU).fond(rect(15.4, 6.4).map(([x, z]) => [x, .66, z]));
  for (let k = -3; k <= 3; k++) b.c('#dfeef2', 0, .9).tour(k * 2.1, 0, [[.05, .6], [.09, 2.1 + (k & 1) * .7], [.26, 2.5 + (k & 1) * .7], [.42, 1.7], [.6, .66]], b.q ? 8 : 5);
  // allées de baobabs, lampadaires en treillis à tête évasée, vasques
  for (const [i, x] of [-37, -30, -12, 27, 33, 38].entries()) { at(x, i % 2 ? 11 : 7); b.c('#b79f76', N.PIERRE, 1, .4).prisme(rond(2.3, 14), -.1, .45, { toit: '#8f7152' }); b.baobab(0, .4, 0, 7.4 + (i % 3) * .8, 11 + i); }
  for (const x of [-34, -20, -4, 12, 25, 36]) {
    at(x, 14.5); b.c('#ece9e0', 0, .1); for (const s of [-1, 1]) b.barre([s * .34, 0, 0], [s * .2, 6.8, 0], .05, 4); if (b.q) for (let k = 0; k < 9; k++) b.barre([(k & 1 ? .33 : -.33) * (1 - k * .045), k * .75, 0], [(k & 1 ? -.33 : .33) * (1 - k * .045), (k + 1) * .75, 0], .025, 3);
    b.c('#ece9e0', 0, .6).tour(0, 0, [[.16, 6.6], [.34, 7], [.8, 8]], 14).c('#ffe0b0', N.LUM, 3.2).tour(0, 0, [[.74, 7.95], [.3, 8.1], [.02, 8.15]], 14); b.point(0, 8.2, 0, .5);
    at(x + 6, 14); b.c('#b3a185').boite(0, 0, 0, 1, 1.3, 1); b.c(TERRE, 0, .2).tour(0, 0, [[.45, 1.3], [.95, 1.9], [1.15, 2.4], [1, 2.4]], 14); b.c('#5e7a4b', 0, .15); for (let k = 0; k < 11; k++) { const a = k * .571, r = .35 + (k % 3) * .28; b.tube([[0, 2.3, 0], [Math.cos(a) * r, 3.3, Math.sin(a) * r], [Math.cos(a) * r * 2.3, 3.75, Math.sin(a) * r * 2.3]], (i) => [.09, .1, .01][i], 3); }
  }
  b.pos();
}

/** Place du Souvenir : esplanade, fontaine de canaris empilés, deux panthéons en arc ouverts sur l'océan, mâts. */
export function souvenir(b, lieu, bord) {
  const C = 5113, S = (s, d) => lieu(C + s, d), av = [-38, -20, 0, 20, 38].map((s) => S(s, -bord(C + s) - 2)), [ox, oz] = S(0, -60), arr = Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (i / 12); return [ox + Math.cos(a) * 38, oz - Math.sin(a) * 38]; }), plan = [...av, ...arr], y = plusHaut(b, plan) + .12;
  b.terrasse(plan, y, '#b9a27a', '#d8ccb2', 1.3, 5); const P = (x, z, r = 0, h = 0) => b.pos(ox + x, y + h, oz + z, r);
  b.gardeCorps(arr.slice(0, 6).map(([x, z]) => [x, y, z]), { plein: true, h: .9, hex: '#efe6d0' }); b.gardeCorps(arr.slice(7).map(([x, z]) => [x, y, z]), { plein: true, h: .9, hex: '#efe6d0' });
  // panthéons : deux arcs symétriques, colonnade de béton clair devant un mur ocre
  for (const s of [0, 1]) {
    const a0 = s ? Math.PI * 1.09 : -Math.PI * .42, a1 = s ? Math.PI * 1.42 : -Math.PI * .09, H = 9.4, n = b.q ? 18 : 8; P(0, 0);
    b.c('#b06a3f', N.PIERRE, 1.8, .9).prisme(anneau(27, 34.5, a0, a1, n), 0, H, { toit: '#cfc3aa' }); b.c('#efe8d8', 0, .3).prisme(anneau(23.6, 35.6, a0 - .02, a1 + .02, n), H, H + 1, { toit: '#ddd5c4' });
    b.c('#fff', N.VITRINE, 2.2, 4.2).prisme(anneau(26.85, 27.2, a0 + .05, a1 - .05, n), .3, 5, { toit: null }); b.c('#efe8d8', 0, .2).prisme(anneau(23.4, 27, a0, a1, n), 0, .3, {});
    for (let k = 0; k <= 12; k++) { const a = a0 + .01 + ((a1 - a0 - .02) * k) / 12, x = Math.cos(a) * 24.4, z = Math.sin(a) * 24.4; b.c('#f1ebdc', 0, .55, 7).boite(x, .3, z, 1.15, H - .3, .34, -a); }
    if (b.q) for (let k = 0; k < 9; k++) { const a = a0 + ((a1 - a0) * (k + .5)) / 9; b.c(k & 1 ? '#efe0bd' : '#5b2f22', 0, .4).boite(Math.cos(a) * 26.78, 5.7, Math.sin(a) * 26.78, .12, 2.6, 2.1, -a); }
    b.c('#6d3a28', N.PIERRE, 1.2, .6).prisme(anneau(26, 36.2, s ? a1 : a0 - .05, s ? a1 + .05 : a0, 2), 0, H + 4.2, { toit: '#d9ccb4' });
  }
  // fontaine de canaris
  P(0, 14); b.c('#d2c09a', N.PIERRE, 1.1, .5).tour(0, 0, [[7, -.2], [7, .8], [6.4, .8], [6.4, .4]], b.q ? 36 : 16); b.c('#1d6f86', N.EAU).fond(rond(6.45, 32).map(([x, z]) => [x, .62, z]));
  let h = .6; for (let k = 0; k < 5; k++) { const r = 1.95 - k * .3, e = r * 1.36; b.c(k & 1 ? '#8c3f28' : '#a5502f', 0, .75).tour(0, 0, [[r * .42, h], [r * .88, h + e * .28], [r, h + e * .5], [r * .86, h + e * .74], [r * .42, h + e * .92], [r * .56, h + e]]); h += e * .95; }
  b.c('#e6f3f6', 0, 1); for (let k = 0; k < (b.q ? 10 : 5); k++) { const a = k * .628, p = (r, e) => [Math.cos(a) * r, e, Math.sin(a) * r]; b.tube([p(.2, h), p(.8, h + 1.1), p(1.7, h + .7), p(2.7, h - 1.6), p(3.5, .7)], (i) => [.05, .07, .08, .08, .1][i], 3); }
  // allée : grandes jarres, bancs, lampadaires blancs
  for (let k = 0; k < 6; k++) for (const s of [-1, 1]) { const z = 24 - k * 10.5; if (Math.abs(z - 14) < 4) continue; P(s * 8.5, z); b.c('#c9b78f').boite(0, 0, 0, 1.7, .5, 1.7); b.c(TERRE, 0, .4).tour(0, 0, [[.45, .5], [1.05, 1.3], [1.15, 1.9], [.9, 2.7], [.5, 3.1], [.7, 3.4], [.45, 3.4]], 16); P(s * 13.5, z); mat(b, 0, 0, 0, 6.5); if (b.q) b.c('#e9e2d2').boite(-s * 1.8, 0, 2.5, .6, .5, 2.6); }
  // mâts le long de la route
  for (let k = 0; k < 10; k++) { const s = -33 + (k < 5 ? k * 6 : 6 + k * 6), [x, z] = S(s, -bord(C + s) - 4.5); b.pos(); b.drapeau(x, y, z, 11.5, .45); if (b.q) b.c('#efe6d0').boite(x, y, z, .9, .5, .9); }
  b.pos(); const [ex, ez] = [ox, oz - 38]; escalier(b, [ex, ez], [ex, ez - 40], 10, 3, { y0: y, lampes: true });
}

/** Sea Plaza : deux ailes basses de part et d'autre d'une haute entrée vitrée, parking devant. Emprise réelle. */
export function seaplaza(b, lieu, bord, Y) {
  const O = 5250, dz = 60, T = ([x, z]) => [x, z + dz], F = Y, W = [[-9, -60], [-41, -62], [-60, -92], [-97, -127], [-116, -154], [-77, -151], [-37, -103], [-9, -102]].map(T), E = [[4, -59], [4, -104], [23, -124], [19, -128], [25, -137], [33, -131], [40, -122], [46, -111], [51, -95], [54, -88], [59, -55]].map(T);
  for (const p of [W, E]) {
    b.c('#a59a86', N.PIERRE, 2, 1).prisme(p, -8, F, { toit: null }); const r = retrait(p, 1.3), r2 = retrait(p, 1.9);
    b.c('#8f8677', N.VITRINE, 4.6, 4.9).murs(r, F, F + 5, 4.6); b.c(BLANC, 0, .5).prisme(retrait(p, -.5), F + 5, F + 5.7, { toit: '#c8c2b5' });
    b.c('#e5e0d5', N.VERRE, 1.55, 4.7).murs(r2, F + 5.7, F + 10.4, 1.55); b.c(BLANC, 0, .55).prisme(retrait(p, -.9), F + 10.4, F + 11.2, { toit: '#d3cec3' });
  }
  // pans de travertin et boîtes vitrées cernées de blanc sur la façade de la route
  const mur = (x, z, w, h, d) => b.c(TRAVERTIN, N.PIERRE, 2.4, .8).prisme(rect(w, d, x, z), F - 1.5, F + h, { toit: '#d8ccb8' });
  mur(-27, -.6, 24, 12.6, 1.2); mur(48, 3.6, 12, 12.6, 1.2);
  for (const [x, z, w] of [[16, 1.4, 11], [31, 2.6, 13]]) { const y0 = F + 5.3, y1 = F + 10.9, o = [[-w / 2, y0], [w / 2, y0], [w / 2, y1], [-w / 2, y1]], i = [[-w / 2 + .5, y0 + .5], [w / 2 - .5, y0 + .5], [w / 2 - .5, y1 - .5], [-w / 2 + .5, y1 - .5]]; b.pos(x, 0, z); b.c(BLANC, 0, .7).tranche(o, -1.5, 2.6, i); b.c('#cfcac0', N.VITRINE, 2.4, 5).quad([-w / 2 + .5, y0 + .5, 1.6], [w / 2 - .5, y0 + .5, 1.6], [w / 2 - .5, y1 - .5, 1.6], [-w / 2 + .5, y1 - .5, 1.6]); b.pos(); }
  // entrée : deux hauts murs qui avancent, verrière, auvent plat
  for (const x of [-9.4, 4.4]) b.c(TRAVERTIN, N.PIERRE, 2.4, .8).prisme(rect(1.1, 54, x, -18), F - 2, F + 16.5, { toit: '#d8ccb8' });
  b.c('#dfe6e6', N.VERRE, 1.9, 3.4).murs(rect(12.8, 42, -2.5, -22), F, F + 13.6, 1.9); b.c('#b9c4c4').fond(rect(12.8, 42, -2.5, -22).map(([x, z]) => [x, F + 13.6, z])); b.c('#8f8677', N.VITRINE, 3.2, 4.2).quad([-8.8, F, -.8], [3.8, F, -.8], [3.8, F + 4.2, -.8], [-8.8, F + 4.2, -.8]);
  b.c(BLANC, 0, .9).prisme(rect(19, 50, -2.5, -15.5), F + 14.4, F + 15.3, { toit: '#e3dfd5' }); b.c('#ffe2b4', N.LUM, 1.4).fond(rect(15, 6, -2.5, 5).map(([x, z]) => [x, F + 14.35, z]), [0, -1, 0]);
  for (const [x, z] of [[-80, -72], [-50, -35], [30, -50], [44, -20], [-24, -30]]) { b.c('#c4beb2').boite(x, F + 11.2, z, 5, 1.8, 3.4); b.c('#9fa3a3', N.TOLE, .3, 0).boite(x + 6, F + 11.2, z + 2, 3, 1.4, 2.4); }
  // parvis, terrasse côté mer
  b.terrasse([[-41, -3], [59, 3.5], [59, 9], [-41, 7]], F, '#b7a88c', '#cfc6b4', 1.2, 5);
  const mer = [[-9, -102], [4, -104], [23, -124], [22, -152], [-20, -166], [-76, -151], [-37, -103]].map(T); b.terrasse(mer, F - 4.4, '#b09f80', '#cdc4b2', 1.4, 6); b.c('#1d7fa0', N.EAU).fond(rect(24, 9, -14, -66).map(([x, z]) => [x, F - 4.3, z]));
  // parking
  const f = (u, v) => { const s = O - 52 + u * 104, a = -bord(s) - .5; return lieu(s, a + (-52 - a) * v); }; b.c('#4d4c4b', N.DALLE, 7, 0).nappe(16, 7, f, .28);
  const r = rng(41), TEINTES = ['#e9e9e6', '#e9e9e6', '#b9bcbd', '#2b2d30', '#6f1f22', '#23406b', '#8f8a7c', '#a8b0b4'];
  for (const v of [.2, .47, .53, .8]) for (let k = 0; k < 34; k++) {
    const u = .03 + k * .0278, [x, z] = f(u, v), [x1, z1] = f(u + .01, v), a = Math.atan2(-(z1 - z), x1 - x), y = b.sol(x, z) + .3; b.pos(x, y, z, a);
    if (b.q) b.c('#e6e4da').quad([-1.42, .02, 2.4], [-1.34, .02, 2.4], [-1.34, .02, -2.4], [-1.42, .02, -2.4]); if (r() < .42) b.voiture(0, 0, (r() - .5) * .5, r() < .5 ? 0 : Math.PI, TEINTES[(r() * 8) | 0]);
  }
  b.pos(); for (let k = 0; k < 6; k++) { const [x, z] = f(.08 + k * .165, .5); mat(b, x, b.sol(x, z), z, 9); }
  const [tx, tz] = lieu(5188, -bord(5188) - 3); b.c(TRAVERTIN, N.PIERRE, 1.6, .7).prisme(rect(1.2, 9.4, tx, tz - 4), b.sol(tx, tz) - 1.5, b.sol(tx, tz) + 7.2, { toit: BLANC });
  return { totem: [tx, b.sol(tx, tz) + 5.2, tz - 4], facade: [-27, F + 8.2, .12] };
}

/** Village artisanal : rangées d'ateliers ouverts sous toits de tuile et de tôle. */
export function village(b, lieu, bord) {
  const r = rng(5), TOIT = ['#a8502f', '#a8502f', '#8e4a35', '#7d8a8c', '#3b6f86'], M = ['#e8d9b8', '#d9b98a', '#efe7d6', '#c98f5f', '#9fc0c4'], OBJ = ['#c0392b', '#e2b13c', '#2f7fa8', '#2f8a5c', '#5a3420', '#e8e2d2', '#7b3f8a'];
  b.c('#cdb68c', N.DALLE, 1.4, 0).nappe(16, 9, (u, v) => lieu(1931 + u * 116, -bord(1990) - 5 - v * 74), .2);
  for (let j = 0; j < 5; j++) for (let i = 0; i < 13; i++) {
    const s = 1936 + i * 8.8, d = -bord(s) - 9 - j * 15.5; if (d < -88 || (d < -70 && s > 2030) || r() < .08) continue;
    const [x, z] = lieu(s, d), y = b.sol(x, z), h = 2.7 + r() * .4, w = 7.2, face = j & 1 ? Math.PI : 0; b.pos(x, y, z, face);
    b.c(M[(r() * 5) | 0], 0, .12).prisme([[-w / 2, -2.6], [w / 2, -2.6], [w / 2, 2.1], [w / 2 - .3, 2.1], [w / 2 - .3, -2.3], [-w / 2 + .3, -2.3], [-w / 2 + .3, 2.1], [-w / 2, 2.1]], -1, h, { toit: null });
    b.c('#6b4a35', 0, .5).quad([-w / 2, 0, -2.25], [w / 2, 0, -2.25], [w / 2, h, -2.25], [-w / 2, h, -2.25]); b.c('#ffcf90', N.LUM, 1.6).boite(0, h - .3, -1, 1.2, .1, .2);
    const t = TOIT[(r() * 5) | 0]; b.c(t, N.TOLE, .32, .35).quad([-w / 2 - .5, h - .25, 3.5], [w / 2 + .5, h - .25, 3.5], [w / 2 + .5, h + 1.4, -.4], [-w / 2 - .5, h + 1.4, -.4]).quad([w / 2 + .5, h - .15, -3.3], [-w / 2 - .5, h - .15, -3.3], [-w / 2 - .5, h + 1.4, -.4], [w / 2 + .5, h + 1.4, -.4]);
    if (!b.q) continue; b.c('#6b5138'); for (const e of [-w / 2 + .1, w / 2 - .1]) b.barre([e, 0, 3.2], [e, h - .2, 3.2], .07, 4);
    for (let k = 0; k < 9; k++) b.c(OBJ[(r() * 7) | 0], 0, .3).boite(-3 + k * .74, r() < .5 ? .75 : 0, 1.2 + r() * 1.6, .3 + r() * .4, .4 + r() * 1.1, .3 + r() * .3, r()); b.c('#8a6a48').boite(0, .6, 1.8, 6.4, .1, 1.1);
  }
  b.pos();
}

/** Marché aux poissons et abris de plage. rive(s) : d du rivage. */
export function marche(b, lieu, bord, rive) {
  const r = rng(9), [ox, oz] = lieu(2347, -56), y = plusHaut(b, rect(34, 26, ox, oz)) + .1, U = ['#d0392b', '#2f7fa8', '#e8b52f', '#efece2', '#2f8a5c', '#dd7a2e'];
  b.terrasse(rect(38, 30, ox, oz), y, '#a89a82', '#bdb7aa', 1, 0); b.pos(ox, y, oz);
  // halle à trois voûtes basses, poteaux bleus
  for (let k = -1; k <= 1; k++) { const w = 11, arc = (R) => Array.from({ length: 11 }, (_, i) => { const u = i / 10 - .5; return [k * 11.2 + u * w * (R ? 1 : 1.0), 4.6 + (R ? .22 : 0) + 2.1 * (1 - (u * 2) ** 2)]; }); b.c('#e9ecec', N.TOLE, .5, .3).tranche([...arc(0), ...arc(1).reverse()], -13, 13); b.c('#2c6f9a', 0, .2); for (const z of [-12, -4, 4, 12]) for (const s of [-5.4, 5.4]) b.boite(k * 11.2 + s, 0, z, .35, 4.7, .35); for (const z of [-7, 6]) { b.c('#fff0d0', N.LUM, 2.4).boite(k * 11.2, 5.8, z, 1.6, .12, .3); b.point(k * 11.2, 5.6, z, .5, '#fff0d0'); } }
  for (let k = 0; k < 4; k++) for (let i = 0; i < 7; i++) { const x = -14 + i * 4.6, z = -9 + k * 6; b.c('#dfe4e4').boite(x, 0, z, 3.4, .9, 1.3); if (b.q) for (let q = 0; q < 6; q++) b.c(['#aeb9bf', '#8b9aa3', '#c98f7a', '#d9dfe0'][(r() * 4) | 0], 0, .2).boite(x - 1.3 + q * .52, .9, z + (r() - .5) * .5, .42, .12, .8, r() * .6); }
  b.pos();
  // étals à parasols entre la route et la halle, abris près de l'eau
  for (let k = 0; k < 26; k++) {
    const s = 2316 + k * 8.4 + r() * 2, haut = k % 2, R = rive(s), d = haut ? -bord(s) - 7 - r() * 6 : R + 26 + r() * 6; if (Math.abs(s - 2347) < 22 && d < -36 && d > -76) continue; if (d > -bord(s) - 4) continue;
    const [x, z] = lieu(s, d), g = b.sol(x, z), t = U[(r() * 6) | 0]; b.pos(x, g, z, r() * .6 - .3);
    if (haut) { b.c('#d9d4c8').barre([0, 0, 0], [0, 2.7, 0], .04, 4); b.c(t, 0, .2).tour(0, 0, [[1.75, 2.1], [1.7, 2.2], [.05, 2.85]], 8, .1); b.c('#8a6a48').boite(.3, 0, .9, 2, .8, 1); if (b.q) for (let q = 0; q < 4; q++) b.c(['#d0392b', '#e8b52f', '#5f8f3e', '#e2742a'][q], 0, .2).boite(-.4 + q * .5, .8, .9, .42, .22, .7); }
    else { b.c('#6b5138'); for (const e of [-2, 2]) for (const f of [-1.5, 1.5]) b.barre([e, -.4, f], [e, 2.3 + (f > 0 ? .3 : 0), f], .06, 4); b.c(t, 0, .12).quad([-2.4, 2.3, -1.9], [-2.4, 2.65, 1.9], [2.4, 2.65, 1.9], [2.4, 2.3, -1.9]); b.c('#c9b48a').boite(0, 0, 0, 2.4, .5, 1); }
  }
  b.pos();
}

/** Magic Land, version simple : chapiteau, mâts, petit grand huit. La roue est un objet à part, elle tourne. */
export function magic(b) {
  b.c('#c9b48c', N.DALLE, 1.6, 0).nappe(6, 6, (u, v) => [-30 + u * 60, -30 + v * 60], .2); const g = b.sol(16, 14), h = b.sol(0, 0);
  b.c('#e9e4d8', 0, .2); for (const z of [-2.4, 2.4]) for (const s of [-1, 1]) b.barre([s * 8, h - .5, z * 1.6], [0, h + 20, z], .32, 6);
  b.pos(16, g, 14); for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.2832, c = ((k + 1) / 12) * 6.2832, p = (t, r, y) => [Math.cos(t) * r, y, Math.sin(t) * r]; b.c(k & 1 ? '#c8372d' : '#f0e9da', 0, .8).quad(p(c, 7, 4), p(a, 7, 4), p(a, .1, 8), p(c, .1, 8)).quad(p(c, 7, 3.3), p(a, 7, 3.3), p(a, 7, 4), p(c, 7, 4)); b.c('#d9a531', 0, .5).barre(p(a, 6.4, 0), p(a, 6.4, 3.6), .08, 4); b.point(...p(a, 7, 3.7), .3, '#ffe0a0'); }
  b.drapeau(0, 7.8, 0, 5, .4); b.pos();
  const v = []; for (let i = 0; i <= 60; i++) { const a = (i / 60) * 6.2832; v.push([-4 + Math.cos(a) * 24, h + 4.5 + 3.4 * Math.sin(a * 3) + 1.4 * Math.sin(a * 2 + 1), -14 + Math.sin(a) * 13]); } b.c('#2f6f9e', 0, .5).tube(v, .22, 5); b.c('#e8e2d2', 0, .2); for (let i = 0; i < 60; i += 4) b.barre([v[i][0], b.sol(v[i][0], v[i][2]) - .3, v[i][2]], v[i], .1, 4);
}
/** Grande roue autour de z. */
export function roue(b) {
  const R = 16.5, n = 16; b.c('#f0ece2', 0, .35); for (const z of [-1.3, 1.3]) for (const r of [R, R * .82]) { const o = []; for (let i = 0; i <= 48; i++) { const a = (i / 48) * 6.28319; o.push([Math.cos(a) * r, Math.sin(a) * r, z]); } b.tube(o, .12, 4, [0, 0, 1]); }
  for (let k = 0; k < n; k++) { const a = (k / n) * 6.28319, x = Math.cos(a), y = Math.sin(a); b.c('#f0ece2', 0, .35); for (const z of [-1.3, 1.3]) b.barre([0, 0, z], [x * R, y * R, z], .06, 3); b.barre([x * R, y * R, -1.3], [x * R, y * R, 1.3], .1, 4); b.c(['#c8372d', '#e8b52f', '#2f7fa8', '#2f8a5c'][k % 4], 0, .6).tour(x * R, 0, [[.4, y * R - 2.1], [1.05, y * R - 1.7], [1.05, y * R - .9]], 8).tour(x * R, 0, [[1.15, y * R - .1], [.1, y * R + .5]], 8); for (const z of [-1.4, 1.4]) b.point(x * R, y * R, z, .34, ['#ff7a55', '#ffd76a', '#8fd4ff', '#8ff0b0'][k % 4]); }
  b.c('#c8372d', 0, .5).tube([[0, 0, -2.6], [0, 0, 2.6]], .8, 10, [0, 1, 0]);
}
