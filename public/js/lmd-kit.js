// Atelier des lieux de Dakar : formes et matière commune.
// Chaque sommet porte sa couleur et une nature de surface (aP) : un lieu entier tient dans un seul appel de dessin.
import * as THREE from 'three';
import { rng } from './core.js';

/** Natures de surface (aP.x) et sens de aP.y, aP.z ; aP.w est une graine. */
export const N = {
  UNI: 0,      // force de l'éclairage nocturne, hauteur sur laquelle il s'éteint (0 : partout)
  FEN: 1,      // fenêtres percées : travée, étage
  VERRE: 2,    // mur-rideau : travée, étage
  OGIVE: 3,    // ogives cernées de rouge et de vert sombre (Divinité) : travée, étage
  LUM: 4,      // lampe : force, 1 = clignote
  PIERRE: 5,   // blocs taillés : longueur, assise
  DALLE: 6,    // dallage : côté, pas des bandes sombres
  BRONZE: 7,   // métal patiné : éclairage, hauteur
  VITRINE: 8,  // boutique éclairée : travée, étage
  SEBKA: 9,    // losanges marocains : largeur, hauteur
  ARCADE: 10,  // arcs en plein cintre : travée, étage
  POINT: 11,   // point lumineux face à la caméra : rayon, 1 = clignote
  EAU: 12,     // bassin
  TOLE: 13,    // ondulations : pas, usure
};

const TAU = Math.PI * 2;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
const direct = (p) => (area(p) < 0 ? [...p].reverse() : p);

// ---------- plans [[x, z]…] ----------
export const rect = (w, d, x = 0, z = 0) => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];
export const rond = (r, n = 24, x = 0, z = 0, a0 = 0) => Array.from({ length: n }, (_, i) => [x + Math.cos(a0 + (i / n) * TAU) * r, z + Math.sin(a0 + (i / n) * TAU) * r]);
/** Secteur d'anneau entre deux rayons et deux angles. */
export const anneau = (r0, r1, a0, a1, n = 16, x = 0, z = 0) => { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; o.push([x + Math.cos(a) * r1, z + Math.sin(a) * r1]); } for (let i = n; i >= 0; i--) { const a = a0 + ((a1 - a0) * i) / n; o.push([x + Math.cos(a) * r0, z + Math.sin(a) * r0]); } return o; };

const teinte = new THREE.Color();

export class Atelier {
  /** q : 1 = version proche, 0 = silhouette lointaine. sol(x, z) : hauteur du terrain dans le repère du lieu. */
  constructor(q, sol = () => 0) { this.q = q; this.sol = sol; this.P = []; this.M = []; this.U = []; this.C = []; this.A = []; this.I = []; this.g = 1; this.pos(); this.c('#ffffff'); }
  /** Repère de ce qui suit : position et rotation autour de y (+x va vers -z). */
  pos(x = 0, y = 0, z = 0, r = 0) { this.x = x; this.y = y; this.z = z; this.co = Math.cos(r); this.si = Math.sin(r); return this; }
  /** Couleur et nature de surface. */
  c(hex, nature = 0, a = 0, b = 0) { teinte.set(hex); this.rgb = [teinte.r, teinte.g, teinte.b]; this.k = [nature, a, b, (this.g = (this.g * 7.13 + 3.7) % 97)]; return this; }
  v(p, n, u, w) {
    const { co, si } = this;
    this.P.push(this.x + p[0] * co + p[2] * si, this.y + p[1], this.z - p[0] * si + p[2] * co); this.M.push(n[0] * co + n[2] * si, n[1], -n[0] * si + n[2] * co);
    this.U.push(u, w); this.C.push(...this.rgb); this.A.push(...this.k); return this.P.length / 3 - 1;
  }
  /** Peau tendue sur des rangées de points. Les arêtes peu marquées sont lissées. */
  peau(rows, { ferme = true, pli = .75, uv } = {}) {
    const R = rows.length, M = rows[0].length, cols = ferme ? M : M - 1, F = []; let U = null, best = -1;
    for (const r of rows) { const l = [0]; for (let j = 0; j < cols; j++) l.push(l[j] + Math.hypot(...sub(r[(j + 1) % M], r[j]))); if (l[cols] > best) { best = l[cols]; U = l; } }
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < cols; j++) { const k = (j + 1) % M; F.push(unit(cross(sub(rows[i + 1][k], rows[i][j]), sub(rows[i][k], rows[i + 1][j])))); }
    const face = (i, j) => (i < 0 || i >= R - 1 ? null : ferme ? F[i * cols + ((j + cols) % cols)] : j < 0 || j >= cols ? null : F[i * cols + j]);
    const coin = (i, j, f) => { const n = [0, 0, 0]; for (const g of [face(i - 1, j - 1), face(i - 1, j), face(i, j - 1), face(i, j)]) if (g && g[0] * f[0] + g[1] * f[1] + g[2] * f[2] > pli) { n[0] += g[0]; n[1] += g[1]; n[2] += g[2]; } const p = rows[i][j % M], t = uv ? uv(i, j, p) : [U[j], p[1]]; return this.v(p, unit(n), t[0], t[1]); };
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < cols; j++) { const f = face(i, j); if (!f[0] && !f[1] && !f[2]) continue; const a = coin(i, j, f), b = coin(i + 1, j, f), c = coin(i + 1, j + 1, f), d = coin(i, j + 1, f); this.I.push(a, b, c, a, c, d); }
    return this;
  }
  /** Remplit un contour plan ; dir : côté visible. */
  fond(ring, dir = [0, 1, 0]) {
    const ax = Math.abs(dir[1]) > .5 ? [0, 2] : Math.abs(dir[2]) > .5 ? [0, 1] : [2, 1], id = ring.map((p) => this.v(p, dir, p[ax[0]], p[ax[1]]));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(ring.map((p) => new THREE.Vector2(p[ax[0]], p[ax[1]])), [])) { const n = cross(sub(ring[b], ring[a]), sub(ring[c], ring[a])); if (n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2] > 0) this.I.push(id[a], id[b], id[c]); else this.I.push(id[a], id[c], id[b]); }
    return this;
  }
  /** Rectangle quelconque a, b, c, d (tour direct vu de face). */
  quad(a, b, c, d, u = Math.hypot(...sub(b, a)), w = Math.hypot(...sub(d, a))) { const n = unit(cross(sub(b, a), sub(d, a))), i = [this.v(a, n, 0, 0), this.v(b, n, u, 0), this.v(c, n, u, w), this.v(d, n, 0, w)]; this.I.push(i[0], i[1], i[2], i[0], i[2], i[3]); return this; }
  /** Volume droit sur un plan ; k : échelle du haut. toit : couleur du dessus, null pour ouvert. */
  prisme(plan, y0, y1, { k = 1, toit, dx = 0, dz = 0 } = {}) {
    plan = direct(plan); const haut = plan.map(([x, z]) => [x * k + dx, y1, z * k + dz]); this.peau([plan.map(([x, z]) => [x, y0, z]), haut]);
    if (toit !== null) { const { rgb, k: K } = this; if (toit) this.c(toit); this.fond(haut); this.rgb = rgb; this.k = K; } return this;
  }
  /** Murs seuls, chaque pan divisé en un nombre entier de travées. */
  murs(plan, y0, y1, travee) {
    plan = direct(plan);
    plan.forEach((a, i) => { const b = plan[(i + 1) % plan.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .05) return; const u = Math.max(1, Math.round(l / travee)) * travee, n = [(b[1] - a[1]) / l, 0, -(b[0] - a[0]) / l], q = [this.v([a[0], y0, a[1]], n, 0, 0), this.v([b[0], y0, b[1]], n, u, 0), this.v([b[0], y1, b[1]], n, u, y1 - y0), this.v([a[0], y1, a[1]], n, 0, y1 - y0)]; this.I.push(q[0], q[2], q[1], q[0], q[3], q[2]); });
    return this;
  }
  boite(x, y, z, w, h, d, r = 0) { const c = Math.cos(r), s = Math.sin(r); return this.prisme(rect(w, d).map(([a, b]) => [x + a * c + b * s, z - a * s + b * c]), y, y + h, {}); }
  /** Corps de révolution [[rayon, y]…] de bas en haut. */
  tour(x, z, prof, n = this.q ? 28 : 12, pli = .5) { return this.peau(prof.map(([r, y]) => rond(Math.max(r, .01), n, x, z).map(([a, b]) => [a, y, b])), { pli }); }
  /** Coupole de rayon r posée en y ; k : aplatissement, bulbe : renflement sous l'équateur. */
  coupole(x, y, z, r, k = 1, bulbe = 0) { const p = [], m = this.q ? 12 : 6; for (let i = 0; i <= m; i++) { const a = -bulbe + (Math.PI / 2 + bulbe) * (i / m); p.push([Math.cos(a) * r, y + (Math.sin(a) + Math.sin(bulbe)) * r * k]); } return this.tour(x, z, p); }
  /** Profil [[x, y]…] épaissi de z0 à z1, avec trou éventuel. */
  tranche(profil, z0, z1, trou) {
    const o = direct(profil), H = trou ? direct(trou) : null;
    const bord = (p, s) => p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if (s > 0) this.quad([a[0], a[1], z1], [a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1]); else this.quad([a[0], a[1], z0], [a[0], a[1], z1], [b[0], b[1], z1], [b[0], b[1], z0]); });
    bord(o, 1); if (H) bord(H, -1);
    const V = o.map((p) => new THREE.Vector2(...p)), T = THREE.ShapeUtils.triangulateShape(V, H ? [H.map((p) => new THREE.Vector2(...p))] : []), all = H ? [...o, ...H] : o;
    for (const [z, s] of [[z1, 1], [z0, -1]]) { const id = all.map((p) => this.v([p[0], p[1], z], [0, 0, s], p[0], p[1])); for (const [a, b, c] of T) s > 0 ? this.I.push(id[a], id[b], id[c]) : this.I.push(id[a], id[c], id[b]); }
    return this;
  }
  /** Tube le long de points ; r : rayon ou r(i). */
  tube(pts, r, n = 5, ref = [0, 1, 0]) {
    const L = pts.length, rows = [];
    for (let i = 0; i < L; i++) { const d = unit(sub(pts[Math.min(L - 1, i + 1)], pts[Math.max(0, i - 1)])), u = unit(cross(Math.abs(d[0] * ref[0] + d[1] * ref[1] + d[2] * ref[2]) > .95 ? [1, 0, .2] : ref, d)), w = cross(u, d), R = typeof r === 'function' ? r(i) : r, p = pts[i]; rows.push(Array.from({ length: n }, (_, j) => { const t = ((j + .5) / n) * TAU, c = Math.cos(t) * R, s = Math.sin(t) * R; return [p[0] + u[0] * c + w[0] * s, p[1] + u[1] * c + w[1] * s, p[2] + u[2] * c + w[2] * s]; })); }
    return this.peau(rows, { pli: n > 4 ? .3 : .8 });
  }
  barre(a, b, r, n = 4) { return this.tube([a, b], r, n, Math.abs(b[1] - a[1]) > .9 * Math.hypot(...sub(b, a)) ? [1, 0, 0] : [0, 1, 0]); }
  /** Point lumineux, visible de loin. */
  point(x, y, z, r = .35, hex = '#ffd9a0', clignote = 0) { const { rgb, k } = this; this.c(hex, N.POINT, r, clignote); const i = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, w]) => this.v([x, y, z], [0, 1, 0], u, w)); this.I.push(i[0], i[1], i[2], i[0], i[2], i[3]); this.rgb = rgb; this.k = k; return this; }

  // ---------- pièces communes ----------
  /** Dalle qui épouse le terrain : grille nu × nv sur f(u, v) → [x, z]. */
  nappe(nu, nv, f, h = .22) { const pos = []; for (let j = 0; j <= nv; j++) pos.push(Array.from({ length: nu + 1 }, (_, i) => { const [x, z] = f(i / nu, j / nv); return this.v([x, this.sol(x, z) + h, z], [0, 1, 0], x, z); })); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) this.I.push(pos[j][i], pos[j + 1][i], pos[j][i + 1], pos[j][i + 1], pos[j + 1][i], pos[j + 1][i + 1]); return this; }
  /** Terrasse plane avec murs de soutènement jusque sous le terrain. */
  terrasse(plan, y, mur = '#cdb98f', dalle = '#d9ccb0', pas = 1.2, bande = 6) {
    plan = direct(plan); const bas = Math.min(...plan.map(([x, z]) => this.sol(x, z))) - 1.6;
    this.c(mur, N.PIERRE, 1.6, .55).prisme(plan, Math.min(bas, y - .5), y, { toit: null }); this.c(dalle, N.DALLE, pas, bande).fond(plan.map(([x, z]) => [x, y, z])); return this;
  }
  /** Garde-corps le long de points [x, y, z] : muret, ou poteaux et lisses. */
  gardeCorps(pts, { plein = false, h = 1.05, hex = '#efe9dc', ep = .28 } = {}) {
    this.c(hex, 0, .05);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[2] - a[2]), nx = (-(b[2] - a[2]) / l) * ep / 2, nz = ((b[0] - a[0]) / l) * ep / 2, L = (t, y) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + y, a[2] + (b[2] - a[2]) * t];
      if (plein) { const s = (p, e, y) => [p[0] + nx * e, p[1] + y, p[2] + nz * e]; this.quad(s(a, 1, -.3), s(b, 1, -.3), s(b, 1, h), s(a, 1, h)).quad(s(b, -1, -.3), s(a, -1, -.3), s(a, -1, h), s(b, -1, h)).quad(s(a, 1, h), s(b, 1, h), s(b, -1, h), s(a, -1, h)); continue; }
      this.barre(L(0, h), L(1, h), .05, 4); if (!this.q) continue;
      this.barre(L(0, h * .5), L(1, h * .5), .03, 3); for (let k = 0, m = Math.max(1, Math.round(l / 1.8)); k < m; k++) this.barre(L(k / m, 0), L(k / m, h), .045, 4);
    }
    return this;
  }
  /** Volée d'escalier droite de a (haut) vers b (bas), marches réelles de près. */
  volee(a, b, w, hex = '#dccfae', murs = '#efe6d2') {
    const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz), nx = -(dz / L) * w / 2, nz = (dx / L) * w / 2, H = a[1] - b[1], n = Math.max(1, Math.round(H / (this.q ? .17 : 1.2))), P = (t, e, y) => [a[0] + dx * t + nx * e, y, a[2] + dz * t + nz * e];
    for (let i = 0; i < n; i++) { const y = a[1] - (H * i) / n, y1 = a[1] - (H * (i + 1)) / n, t = i / n, t1 = (i + 1) / n; this.c(hex, N.DALLE, 1.4, 0).quad(P(t, 1, y), P(t1, 1, y), P(t1, -1, y), P(t, -1, y)); this.c(this.q ? '#b7a67f' : hex, 0, .04).quad(P(t1, 1, y1), P(t1, -1, y1), P(t1, -1, y), P(t1, 1, y)); }
    if (murs) { this.c(murs, 0, .08); const k = 1.4 / w, A = a[1] + .75, B = b[1] + .75; for (const s of [1, -1]) { const o = (t, e, y) => P(t, s * (1 + e), y); this.quad(o(0, k, a[1] - 5), o(1, k, b[1] - 5), o(1, k, B), o(0, k, A)).quad(o(1, 0, b[1] - 5), o(0, 0, a[1] - 5), o(0, 0, A), o(1, 0, B)).quad(o(0, k, A), o(1, k, B), o(1, 0, B), o(0, 0, A)).quad(o(1, k, b[1] - 5), o(1, 0, b[1] - 5), o(1, 0, B), o(1, k, B)); } }
    return this;
  }
  /** Mât et drapeau sénégalais. a : direction du vent. */
  drapeau(x, y, z, h = 11, a = .5) {
    this.c('#d8d8d4', 0, .05).barre([x, y, z], [x, y + h, z], .07, 6); if (this.q) this.c('#d9a531').coupole(x, y + h, z, .14);
    const c = Math.cos(a), s = Math.sin(a), l = 1.15, H = 2.3, onde = (u) => Math.sin(u * 2.1 + x) * .16 * Math.min(1, u), P = (u, k) => [x + c * u + s * onde(u), y + h - .25 - k * H - u * .07, z + s * u - c * onde(u)];
    ['#00853f', '#f5d328', '#d92027'].forEach((t, i) => { this.c(t, 0, .16); for (let k = 0; k < 3; k++) { const u = .08 + i * l + (k * l) / 3, w = u + l / 3; this.quad(P(u, 1), P(w, 1), P(w, 0), P(u, 0)); } });
    if (this.q) {
      this.c('#00853f', 0, .3); const p = P(.08 + l * 1.5, .5), R = .36, E = Array.from({ length: 10 }, (_, k) => { const t = (k / 10) * TAU, r = k & 1 ? R * .4 : R; return [Math.sin(t) * r, Math.cos(t) * r]; });
      for (const e of [.05, -.05]) for (let k = 0; k < 10; k++) { const pt = (f) => [p[0] + c * f[0] + s * e, p[1] + f[1], p[2] + s * f[0] - c * e], q = [pt([0, 0]), pt(E[k]), pt(E[(k + 1) % 10])].map((v) => this.v(v, [s, 0, -c], 0, 0)); this.I.push(q[0], q[1], q[2]); }
    }
    return this;
  }
  /** Baobab sans feuilles, comme la moitié de l'année à Dakar. */
  baobab(x, y, z, h = 9, graine = 1) {
    const r = rng(graine), n = this.q ? 12 : 7, R = h * .17, fl = r() * 6, T = [[1.35, -.4], [1.12, .4], [1, h * .16], [1.04, h * .3], [.86, h * .44], [.55, h * .52]];
    this.c('#94806c', 0, .22, 7).peau(T.map(([k, e]) => Array.from({ length: n }, (_, j) => { const a = (j / n) * TAU, q = R * k * (1 + .1 * Math.sin(a * 3 + fl) + .05 * Math.sin(a * 5 + fl * 2)); return [x + Math.cos(a) * q, y + e, z + Math.sin(a) * q]; })), { pli: .2 });
    const m = this.q ? 8 : 5;
    for (let k = 0; k < m; k++) {
      const a = (k / m) * TAU + r() * .5, L = h * (.34 + r() * .2), up = .42 + r() * .5, pts = []; for (let i = 0; i <= 3; i++) { const t = i / 3; pts.push([x + Math.cos(a) * (R * .3 + L * t), y + h * .47 + L * up * t + Math.sin(t * 3) * .25, z + Math.sin(a) * (R * .3 + L * t)]); }
      this.tube(pts, (i) => R * .34 * (1 - i * .24), this.q ? 5 : 3); if (!this.q) continue;
      for (let j = 0; j < 4; j++) { const p = pts[1 + (j % 3)], b = a + (r() - .5) * 2.4, l = L * (.3 + r() * .3), e = [p[0] + Math.cos(b) * l, p[1] + l * (.5 + r() * .7), p[2] + Math.sin(b) * l]; this.tube([p, e], (i) => R * (i ? .035 : .1), 3); for (let q = 0; q < 2; q++) { const c = b + (r() - .5) * 2.2, w = l * .6; this.tube([e, [e[0] + Math.cos(c) * w, e[1] + w * (.3 + r() * .7), e[2] + Math.sin(c) * w]], (i) => R * (i ? .012 : .035), 3); } }
    }
    return this;
  }
  /** Voiture garée, vue de loin. */
  voiture(x, y, z, r, hex) {
    const c = Math.cos(r), s = Math.sin(r), f = (w, l, h, dz = 0) => rect(w, l, 0, dz).map(([a, b]) => [x + a * c + b * s, y + h, z - a * s + b * c]);
    if (this.q) { this.c('#17181a'); for (const i of [-.78, .78]) for (const j of [-1.32, 1.3]) { const X = (y, k) => { const a = i + Math.sign(i) * k, t = j + y[0]; return [x + a * c + t * s, y0 + y[1], z - a * s + t * c]; }, y0 = y, O = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => [Math.cos(n * .7854) * .33, .33 + Math.sin(n * .7854) * .33]); this.peau([O.map((o) => X(o, -.12)), O.map((o) => X(o, .14))]).fond(O.map((o) => X(o, .14)), [Math.sign(i) * c, 0, -Math.sign(i) * s]); } }
    this.c(hex).peau([f(1.7, 4.1, .28), f(1.78, 4.3, .55), f(1.72, 4.2, .85)]).fond(f(1.72, 4.2, .85)); this.c('#1d2529').peau([f(1.6, 2.5, .85, -.15), f(1.3, 1.6, 1.4, -.2)]); return this.c(hex).fond(f(1.3, 1.6, 1.4, -.2));
  }
  geometrie() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.P, 3)); g.setAttribute('normal', f(this.M, 3)); g.setAttribute('uv', f(this.U, 2)); g.setAttribute('color', f(this.C, 3)); g.setAttribute('aP', f(this.A, 4)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.I), 1)); g.computeBoundingSphere(); return g;
  }
}

const TETE = /* glsl */`
uniform float dkTemps, dkLampes;
varying vec2 dkUv; flat varying vec4 dkP;
float dkH(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float dkBruit(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(dkH(i), dkH(i + vec2(1, 0)), f.x), mix(dkH(i + vec2(0, 1)), dkH(i + 1.), f.x), f.y); }
// Part d'un pixel de largeur w comprise dans [a, b] d'une cellule : rien ne scintille au loin.
float dkBande(float x, float a, float b, float w) { vec2 e = x + vec2(-.5, .5) * w, i = floor(e) * (b - a) + clamp(fract(e) - a, 0., b - a); return clamp((i.y - i.x) / w, 0., 1.); }
float dkDans(float d, float w) { return clamp(.5 - d / w, 0., 1.); }
// Ogive élancée de hauteur H et de demi-largeur W : distance horizontale au bord.
float dkOgive(vec2 q, float W, float H) { return q.y > H || q.y < 0. ? 1e2 : (abs(q.x) - W * (1. - pow(q.y / H, 1.9))) * .8; }
`;
const SURFACE = /* glsl */`
#include <color_fragment>
  float dkVitre = 0., dkRug = .82, dkMetal = 0.; vec3 dkEmis = vec3(0.); vec2 dkPente = vec2(0.);
  {
    int n = int(dkP.x + .5); vec3 mur = diffuseColor.rgb; const vec3 CHAUD = vec3(1., .76, .5);
    vec2 cell = max(dkP.yz, vec2(.01)), g = dkUv / cell, w = max(fwidth(g), vec2(1e-4)), id = floor(g), f = fract(g); float loin = smoothstep(.3, 1., max(w.x, w.y)), m = max(fwidth(dkUv.x), fwidth(dkUv.y)) + 1e-4;
    float h = dkH(id + dkP.w * 13.), h2 = dkH(id * 1.7 + dkP.w * 5. + 9.);
    if (n == 0) dkEmis = mur * CHAUD * dkP.y * dkLampes * (dkP.z > 0. ? exp(-max(dkUv.y, 0.) / dkP.z) * 1.6 : 1.);
    else if (n == 1 || n == 2) {
      vec4 b = n == 1 ? vec4(.24, .76, .28, .80) : vec4(.03, .97, .07, 1.);
      dkVitre = dkBande(g.x, b.x, b.y, w.x) * dkBande(g.y, b.z, b.w, w.y);
      vec3 pane = (n == 1 ? vec3(.10, .15, .19) : vec3(.07, .16, .20)) * mix(.8 + .4 * h, 1., loin) * mix(1., mix(.5, 1., smoothstep(b.w, b.w - .2, f.y)), 1. - loin);
      diffuseColor.rgb = mix(mur * (1. - .16 * dkBande(g.y, 0., .04, w.y)), pane, dkVitre); dkPente = (vec2(h, h2) - .5) * .03 * (1. - loin) * dkVitre;
      float part = n == 1 ? .34 : .62; dkEmis = mix(vec3(1., .66, .34), vec3(1., .88, .68), h2) * mix(step(1. - part, h), part, loin) * dkVitre * dkLampes * (.35 + .8 * h2);
    } else if (n == 3) {
      vec2 q = vec2((f.x - .5) * cell.x, f.y * cell.y); float W = cell.x * .43, H = cell.y * .94, bas = step(id.y, .5);
      float ext = dkDans(dkOgive(q, W, H), m), in1 = dkDans(dkOgive(q, W - .32, H - .72), m), cerne = max(0., ext - in1);
      float o = dkDans(dkOgive(vec2(q.x, q.y - mix(H * .30, 0., bas)), (W - .32) * mix(.80, .96, bas), H * mix(.50, .66, bas)), m);
      vec3 teinte = mod(id.x, 2.) < .5 ? vec3(.055, .085, .075) : vec3(.50, .022, .035);
      vec3 creux = mix(vec3(.018, .022, .026), vec3(.02, .10, .06), bas * step(.45, h));
      vec3 c = mix(mix(mix(mur, mur * .86, in1), creux, o), teinte, cerne); c = mix(c, c * .8, dkBande(g.y, .955, .985, w.y));
      diffuseColor.rgb = mix(c, mur * vec3(.70, .66, .64), loin); dkRug = mix(.8, .3, o);
      dkEmis = diffuseColor.rgb * CHAUD * dkLampes * .38 * exp(-dkUv.y / 14.) * (1. - o) + vec3(1., .66, .34) * o * dkLampes * (.16 + .6 * h * h);
    } else if (n == 4) dkEmis = mur * dkP.y * max(dkLampes, .03) * (dkP.z > .5 ? .25 + .75 * smoothstep(-.2, .6, sin(dkTemps * 2. + dkP.w)) : 1.);
    else if (n == 5) {
      g.x += .5 * mod(id.y, 2.); id = floor(g); h = dkH(id + dkP.w); float joint = 1. - dkBande(g.x, .012, .988, w.x) * dkBande(g.y, .03, .97, w.y);
      diffuseColor.rgb = mur * mix(.90 + .18 * h, 1., loin) * (.93 + .14 * dkBruit(dkUv * 1.7)) * (1. - .28 * joint * (1. - loin)); dkRug = .88;
      dkEmis = diffuseColor.rgb * CHAUD * dkLampes * .42 * exp(-max(dkUv.y, 0.) / 13.);
    } else if (n == 6) {
      g = dkUv / dkP.y; w = max(fwidth(g), vec2(1e-4)); id = floor(g); loin = smoothstep(.3, 1., max(w.x, w.y)); float joint = 1. - dkBande(g.x, .02, .98, w.x) * dkBande(g.y, .02, .98, w.y);
      diffuseColor.rgb = mur * mix(.90 + .16 * dkH(id), 1., loin) * (1. - .22 * joint * (1. - loin)) * (.92 + .16 * dkBruit(dkUv * .35));
      if (dkP.z > .5) { vec2 k = g / dkP.z, kw = max(fwidth(k), vec2(1e-4)); float b = max(1. - dkBande(k.x, .0, 1. - 1. / dkP.z, kw.x), 1. - dkBande(k.y, .0, 1. - 1. / dkP.z, kw.y)); diffuseColor.rgb *= mix(vec3(1.), vec3(.74, .60, .52), b); }
      dkEmis = diffuseColor.rgb * CHAUD * dkLampes * .17;
    } else if (n == 7) {
      float a = dkBruit(dkUv * vec2(1.1, .16)), b = dkBruit(dkUv * vec2(.5, .7) + 7.), fin = dkBruit(dkUv * vec2(7., .8)); float vert = smoothstep(.52, .86, a * .55 + b * .5) * .5;
      diffuseColor.rgb = mix(mur * (.72 + .5 * b), vec3(.13, .23, .185), vert) * (.9 + .2 * fin); dkMetal = mix(.82, .25, vert); dkRug = mix(.30, .72, vert) + .10 * fin;
      dkEmis = mur * vec3(1., .70, .40) * dkLampes * dkP.y * (.25 + exp(-max(dkUv.y, 0.) / max(dkP.z, 1.)));
    } else if (n == 8) {
      dkVitre = dkBande(g.x, .025, .975, w.x) * dkBande(g.y, .04, .93, w.y);
      float r = dkH(vec2(id.x * .5, dkP.w)), rayon = dkBande(g.y * 4., .0, .82, w.y * 4.), objet = step(.45, dkH(floor(g * vec2(7., 9.)) + dkP.w)); vec3 dec = mix(vec3(1., .82, .58), r < .33 ? vec3(.95, .60, .38) : r < .66 ? vec3(.70, .86, .95) : vec3(.98, .92, .82), .6);
      float vie = mix(mix(.80, 1., objet * rayon * (1. - smoothstep(.12, .5, max(w.x * 7., w.y * 9.)))) * (.72 + .35 * h), .80, loin);
      diffuseColor.rgb = mix(mur, vec3(.05, .085, .10) + dec * vie * .10, dkVitre); dkEmis = dec * vie * dkVitre * (.035 + .85 * dkLampes) + mur * CHAUD * (1. - dkVitre) * .12 * dkLampes;
    } else if (n == 9) {
      vec2 d = abs(fract(vec2(g.x + g.y, g.x - g.y)) - .5); float t = min(d.x, d.y), e = .5 * (w.x + w.y) + 1e-3, ligne = 1. - smoothstep(.13 - e, .13 + e, t), k = mix(ligne, .5, loin);
      diffuseColor.rgb = mix(mur * .58, mur, k); dkEmis = mur * CHAUD * dkLampes * .34 * (.4 + .6 * k);
    } else if (n == 10) {
      vec2 q = vec2((f.x - .5) * cell.x, f.y * cell.y); float W = cell.x * .33, S = max(.2, cell.y * .88 - W), d = q.y < S ? abs(q.x) - W : length(vec2(q.x, q.y - S)) - W;
      float o = dkDans(d, m), arc = dkDans(d - .28, m) - o; vec3 c = mix(mix(mur, mur * .74, arc), vec3(.035, .042, .05), o * mix(1., .82, f.y)); diffuseColor.rgb = mix(c, mur * .55, loin * .9);
      dkEmis = mur * CHAUD * dkLampes * .26 * (1. - o) * exp(-dkUv.y / 22.) + vec3(1., .72, .42) * mix(o, .5, loin) * dkLampes * (.28 + .5 * f.y * h);
    } else if (n == 11) { float r = dot(dkUv, dkUv); if (r > 1.) discard; dkEmis = mur * 5. * (1. - r) * (1. - r) * max(dkLampes, .04) * (dkP.z > .5 ? smoothstep(-.3, .5, sin(dkTemps * 2.6 + dkP.w)) : 1.); diffuseColor.rgb = mur * .4; }
    else if (n == 12) { vec2 p = dkUv * 1.4; float t = dkTemps * .9; dkPente = (vec2(dkBruit(p + t), dkBruit(p.yx - t + 5.)) - .5) * .16; dkRug = .08; dkEmis = mur * vec3(.7, 1.2, 1.3) * dkLampes * .8; }
    else if (n == 13) { float o = sin(dkUv.x / cell.x * 6.2832); diffuseColor.rgb = mur * mix(1. + .16 * o, 1., smoothstep(.15, .5, w.x)) * (1. - dkP.z * .5 * smoothstep(.45, .8, dkBruit(dkUv * vec2(.8, .35)))); dkRug = .6; dkEmis = mur * CHAUD * dkLampes * .05; }
  }
`;

/** uTemps : horloge commune ; lampes : { value } mis à jour par landmarks-dakar.js. */
export function matiere(uTemps, lampes) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.dkTemps = uTemps; s.uniforms.dkLampes = lampes;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float dkLampes; attribute vec4 aP; varying vec2 dkUv; flat varying vec4 dkP;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        dkUv = uv; dkP = aP; if (aP.x > 10.5 && aP.x < 11.5) { mvPosition.xy += uv * max(aP.y * (.35 + .65 * dkLampes), -mvPosition.z * .0013 * dkLampes); gl_Position = projectionMatrix * mvPosition; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + TETE).replace('#include <color_fragment>', SURFACE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(dkRug, .1, dkVitre);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(dkMetal, .6, dkVitre);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + vec3(dkPente, 0.));').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += dkEmis;');
  };
  m.customProgramCacheKey = () => 'lmd';
  return m;
}
