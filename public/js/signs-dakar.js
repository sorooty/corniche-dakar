// Panneaux de la Corniche : limites, ronds-points, passages piétons, directions, entrées de quartier, radars et affiches (annonces inventées).
// Une seule planche d'images ; tous les panneaux d'un tronçon de 400 m forment un maillage.
import * as THREE from 'three';
import { canvasTexture, clamp, createStreamer } from './core.js';

const SIZE = 400, STEP = 10, W = 2048, H = 2048;
const BLUE = '#1d4f9c', RED = '#c3202b', INK = '#15171a', PAPER = '#f3f1ea', GREEN = '#17653f';
const FONT = '"Arial Narrow", "Liberation Sans Narrow", Arial, sans-serif';

// ---------- planche ----------
/** Place des dessins sur une grille de cases ; rend {id: [x, y, w, h]} et la texture. */
function atlas(art) {
  const at = {}; let x = 0, y = 0, row = 0;
  for (const [id, a] of Object.entries(art).sort((p, q) => q[1].h - p[1].h)) { if (x + a.w > W) { x = 0; y += row; row = 0; } at[id] = [x, y, a.w, a.h]; x += a.w; row = Math.max(row, a.h); }
  if (y + row > H) throw new Error('signs: atlas too small');
  const tex = canvasTexture(W, H, (g) => { for (const [id, a] of Object.entries(art)) { const [cx, cy, w, h] = at[id]; g.save(); g.beginPath(); g.rect(cx, cy, w, h); g.clip(); g.translate(cx, cy); a.draw(g, w, h); g.restore(); } });
  return { at, tex };
}
const text = (g, s, x, y, size, color, { align = 'center', max = 1e4, weight = 700 } = {}) => {
  g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'; g.font = `${weight} ${size}px ${FONT}`;
  const w = g.measureText(s).width; if (w > max) g.font = `${weight} ${(size * max) / w}px ${FONT}`;
  g.fillText(s, x, y);
};
const box = (g, x, y, w, h, r, color) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const disc = (g, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(128, 128, r, 0, 7); g.fill(); };
const ROUND = 256;
const limit = (n) => ({ w: ROUND, h: ROUND, draw(g) { disc(g, 124, PAPER); disc(g, 119, RED); disc(g, 88, PAPER); text(g, n, 128, 135, 118, INK, { max: 140 }); } });
function triangle(g, down, inside) {
  g.save(); if (down) { g.translate(0, 256); g.scale(1, -1); }
  const T = (k, color) => { g.fillStyle = color; g.strokeStyle = color; g.lineJoin = 'round'; g.lineWidth = 22 * k; const c = 158, y = (v) => c + (v - c) * k; g.beginPath(); g.moveTo(128, y(28)); g.lineTo(128 + 108 * k, y(218)); g.lineTo(128 - 108 * k, y(218)); g.closePath(); g.fill(); g.stroke(); };
  T(1, PAPER); T(0.95, RED); T(0.66, PAPER); g.restore(); inside?.(g);
}
/** Piéton de profil, dessiné en traits. */
function walker(g, x, y, k, color) {
  g.strokeStyle = g.fillStyle = color; g.lineCap = 'round'; g.lineWidth = 11 * k; g.beginPath(); g.arc(x + 4 * k, y - 44 * k, 9 * k, 0, 7); g.fill();
  const l = (...p) => { g.beginPath(); g.moveTo(x + p[0] * k, y + p[1] * k); for (let i = 2; i < p.length; i += 2) g.lineTo(x + p[i] * k, y + p[i + 1] * k); g.stroke(); };
  l(2, -28, -2, 4); l(-2, 4, 14, 22, 12, 44); l(-2, 4, -10, 24, -22, 42); g.lineWidth = 7 * k; l(2, -26, 20, -10); l(2, -26, -16, -8);
}
function arrow(g, x, y, r, k, color) { g.save(); g.translate(x, y); g.rotate(r); g.fillStyle = color; g.beginPath(); for (const [a, b] of [[-12, 60], [-12, -10], [-38, -10], [0, -62], [38, -10], [12, -10], [12, 60]]) g.lineTo(a * k, b * k); g.fill(); g.restore(); }
const warn = (inside) => ({ w: ROUND, h: ROUND, draw: (g) => triangle(g, false, inside) });
const plate = (s) => ({ w: ROUND, h: 96, draw(g, w, h) { box(g, 4, 4, w - 8, h - 8, 10, INK); box(g, 9, 9, w - 18, h - 18, 7, PAPER); text(g, s, w / 2, h / 2 + 3, 58, INK, { max: w - 36 }); } });
const place = (s) => ({ w: 384, h: 132, draw(g) { const w = 512, h = 176; g.scale(0.75, 0.75); box(g, 4, 4, w - 8, h - 8, 14, PAPER); box(g, 10, 10, w - 20, h - 20, 10, RED); box(g, 24, 24, w - 48, h - 48, 4, PAPER); text(g, s, w / 2, h / 2 + 4, 84, INK, { max: w - 84 }); } });
const guide = (names, color) => ({ w: 512, h: 60 + names.length * 84, draw(g, w, h) { box(g, 0, 0, w, h, 18, PAPER); box(g, 7, 7, w - 14, h - 14, 13, color); names.forEach((s, i) => text(g, s, 130, 74 + i * 84, 64, PAPER, { align: 'left', max: w - 160 })); arrow(g, 66, h / 2, 0, 0.95, PAPER); } });

// Affiches 4 x 3. Commerces et évènements inventés.
const POSTERS = [
  (g) => { box(g, 0, 0, 640, 440, 0, '#d9a514'); g.fillStyle = '#1b5c49'; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(400 + i * 34, 440); g.lineTo(470 + i * 34, 0); g.lineTo(486 + i * 34, 0); g.lineTo(416 + i * 34, 440); g.fill(); } box(g, 0, 0, 408, 440, 0, '#d9a514'); text(g, 'Tissus', 36, 96, 100, INK, { align: 'left' }); text(g, 'Keur Aïda', 36, 196, 84, INK, { align: 'left', max: 370 }); text(g, 'Wax, bazin, coupe sur mesure', 38, 300, 32, INK, { align: 'left', weight: 400, max: 370 }); text(g, 'Marché de la Médina', 38, 350, 32, INK, { align: 'left', weight: 400 }); },
  (g) => { box(g, 0, 0, 640, 440, 0, '#8e2f1f'); g.fillStyle = '#f0e2c4'; g.beginPath(); g.ellipse(470, 262, 118, 34, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(352, 262); g.quadraticCurveTo(380, 392, 470, 396); g.quadraticCurveTo(560, 392, 588, 262); g.fill(); g.fillStyle = '#3a1a10'; g.beginPath(); g.ellipse(470, 262, 98, 24, 0, 0, 7); g.fill(); g.strokeStyle = '#f0e2c4'; g.lineWidth = 9; for (const x of [430, 470, 510]) { g.beginPath(); g.moveTo(x, 212); g.bezierCurveTo(x - 24, 180, x + 24, 150, x, 112); g.stroke(); } text(g, 'Café Baobab', 36, 90, 82, '#f0e2c4', { align: 'left', max: 560 }); text(g, 'Torréfié à Dakar', 38, 176, 40, '#f0e2c4', { align: 'left', weight: 400 }); text(g, '500 F la tasse', 38, 350, 44, '#f0e2c4', { align: 'left', max: 300 }); },
  (g) => { box(g, 0, 0, 640, 440, 0, '#1f6d8c'); box(g, 0, 300, 640, 140, 0, '#134a61'); g.fillStyle = '#e8b63a'; g.beginPath(); g.moveTo(90, 270); g.quadraticCurveTo(330, 372, 580, 232); g.lineTo(548, 318); g.quadraticCurveTo(330, 402, 150, 330); g.fill(); g.strokeStyle = '#c3372b'; g.lineWidth = 12; g.beginPath(); g.moveTo(112, 288); g.quadraticCurveTo(330, 384, 566, 262); g.stroke(); text(g, 'Régates de pirogues', 320, 76, 66, PAPER, { max: 580 }); text(g, 'Soumbédioune, dimanche 16 h', 320, 150, 38, PAPER, { weight: 400, max: 580 }); },
  (g) => { box(g, 0, 0, 640, 440, 0, PAPER); box(g, 0, 330, 640, 110, 0, GREEN); text(g, 'Garage Mor et Fils', 320, 90, 74, INK, { max: 580 }); text(g, 'Vidange, freins, tôlerie', 320, 176, 44, INK, { weight: 400 }); text(g, 'Ouvert sept jours sur sept', 320, 250, 44, GREEN, { weight: 400 }); text(g, 'Route de Ouakam', 320, 388, 56, PAPER); },
  (g) => { box(g, 0, 0, 640, 440, 0, '#23344f'); g.strokeStyle = '#e6a02c'; g.lineWidth = 10; for (let r = 40; r < 330; r += 38) { g.beginPath(); g.arc(560, 440, r, Math.PI, 1.5 * Math.PI + 0.4); g.stroke(); } text(g, 'Radio Lébou', 36, 96, 92, PAPER, { align: 'left', max: 500 }); text(g, 'Le matin de la presqu’île', 38, 186, 42, PAPER, { align: 'left', weight: 400, max: 500 }); text(g, 'Dès 6 h', 38, 360, 60, '#e6a02c', { align: 'left' }); },
];

export function create(ctx) {
  const { route, scene, data } = ctx, E = {}, F = {};
  const D = route.districts, GUIDES = { n0: ['Médina', 'Ouakam', 'Aéroport'], n1: ['Mermoz', 'Ouakam', 'Aéroport'], n2: ['Almadies', 'Aéroport'], s0: ['Mermoz', 'Fann', 'Plateau'], s1: ['Médina', 'Plateau'] };
  const art = {
    plain: { w: 16, h: 16, draw: (g) => box(g, 0, 0, 16, 16, 0, '#8d9393') }, dark: { w: 16, h: 16, draw: (g) => box(g, 0, 0, 16, 16, 0, '#3c4144') }, wood: { w: 16, h: 16, draw: (g) => box(g, 0, 0, 16, 16, 0, '#6b5a48') },
    backRound: { w: ROUND, h: ROUND, draw: (g) => disc(g, 124, '#8d9393') }, backTri: { w: ROUND, h: ROUND, draw(g) { triangle(g, false); g.globalCompositeOperation = 'source-atop'; box(g, 0, 0, ROUND, ROUND, 0, '#8d9393'); } }, backYield: { w: ROUND, h: ROUND, draw(g) { triangle(g, true); g.globalCompositeOperation = 'source-atop'; box(g, 0, 0, ROUND, ROUND, 0, '#8d9393'); } },
    l40: limit('40'), l60: limit('60'), l70: limit('70'),
    height: { w: ROUND, h: ROUND, draw(g) { disc(g, 124, PAPER); disc(g, 119, RED); disc(g, 88, PAPER); text(g, '4,3 m', 128, 132, 62, INK, { max: 128 }); g.fillStyle = INK; for (const e of [1, -1]) { g.beginPath(); g.moveTo(128, 128 + e * 44); g.lineTo(106, 128 + e * 74); g.lineTo(150, 128 + e * 74); g.fill(); } } },
    yield: { w: ROUND, h: ROUND, draw: (g) => triangle(g, true) },
    ring: warn((g) => { g.strokeStyle = g.fillStyle = INK; g.lineWidth = 11; for (let k = 0; k < 3; k++) { const a = k * 2.094 - 1.2; g.beginPath(); g.arc(128, 162, 33, a, a - 1.35, true); g.stroke(); const b = a - 1.5, x = 128 + Math.cos(b) * 33, y = 162 + Math.sin(b) * 33; g.save(); g.translate(x, y); g.rotate(b); g.beginPath(); g.moveTo(-15, 8); g.lineTo(15, 8); g.lineTo(0, -15); g.fill(); g.restore(); } }),
    danger: warn((g) => { g.fillStyle = INK; g.beginPath(); g.moveTo(114, 96); g.lineTo(142, 96); g.lineTo(135, 170); g.lineTo(121, 170); g.fill(); g.beginPath(); g.arc(128, 190, 12, 0, 7); g.fill(); }),
    people: warn((g) => walker(g, 128, 158, 0.95, INK)),
    zebra: { w: ROUND, h: ROUND, draw(g) { box(g, 4, 4, 248, 248, 22, PAPER); box(g, 12, 12, 232, 232, 16, BLUE); g.fillStyle = PAPER; g.beginPath(); g.moveTo(128, 34); g.lineTo(222, 212); g.lineTo(34, 212); g.fill(); walker(g, 128, 142, 1, INK); g.fillStyle = INK; for (let x = 62; x < 200; x += 30) g.fillRect(x, 194, 16, 12); } },
    keep: { w: ROUND, h: ROUND, draw(g) { disc(g, 124, PAPER); disc(g, 117, BLUE); arrow(g, 128, 128, 2.36, 1.35, PAPER); } },
    chevron: { w: 512, h: 128, draw(g, w, h) { box(g, 0, 0, w, h, 0, PAPER); g.fillStyle = INK; for (let x = -20; x < w; x += 128) { g.beginPath(); for (const [a, b] of [[0, 0], [58, 0], [104, h / 2], [58, h], [0, h], [46, h / 2]]) g.lineTo(x + a, b); g.fill(); } } },
    radar: { w: 384, h: 192, draw(g, w, h) { box(g, 4, 4, w - 8, h - 8, 14, PAPER); box(g, 11, 11, w - 22, h - 22, 9, BLUE); text(g, 'Contrôle', w / 2, 66, 58, PAPER); text(g, 'radar', w / 2, 130, 58, PAPER); } },
    box: { w: 64, h: 128, draw(g) { box(g, 0, 0, 64, 128, 0, '#5a6062'); box(g, 10, 14, 44, 38, 4, '#14181c'); box(g, 16, 20, 14, 14, 7, '#5b7f9b'); box(g, 10, 66, 44, 26, 4, '#23282b'); for (let y = 0; y < 128; y += 22) { g.fillStyle = '#d6a31c'; g.fillRect(0, y, 6, 11); g.fillRect(58, y, 6, 11); } } },
    p150: plate('150 m'), p50: plate('50 m'), p250: plate('250 m'),
  };
  for (const [k, v] of Object.entries(GUIDES)) art['g' + k] = guide(v, k[0] === 'n' ? BLUE : GREEN);
  D.forEach((q, i) => { art['d' + i] = place(q.name); });
  POSTERS.forEach((draw, i) => { art['a' + i] = { w: 512, h: 352, draw: (g) => { g.scale(0.8, 0.8); draw(g); } }; });
  const { at: UV, tex } = atlas(art);

  // ---------- implantation ----------
  const signs = [], boards = [], taken = { 1: [], '-1': [] };
  const level = (s) => { route.at(s, F); return !F.kind && F.y - F.g > -0.35 && F.y - F.g < 0.4; };
  /** Premier endroit libre du trottoir en partant de s, vers l'amont. */
  function spot(s, dir, room = 5) {
    for (let k = 0; k < 40; k++) { const q = s - dir * k * 3; if (q < 30 || q > route.length - 30) return null; if (level(q) && !taken[dir].some((t) => Math.abs(t - q) < room) && !route.rounds.some((r) => r.arms.includes(dir) && Math.abs(q - r.s) < 6)) { taken[dir].push(q); return q; } }
    return null;
  }
  /** items : [image, largeur, hauteur] du haut vers le bas, au bord du trottoir ; off : mètres depuis la bordure. */
  function post(kind, s, dir, items, { off = 0.75, low = 2.15, room, at } = {}) {
    const q = at ?? spot(s, dir, room); if (q === null) return null;
    const d = route.edges(q, E).wallOut + off, o = { kind, s: q, dir, d, items, low }; signs.push(o); return o;
  }

  for (const q of route.rounds) for (const dir of [1, -1]) {
    const half = q.half, R = q.r - 1, first = !route.rounds.some((r) => (q.s - r.s) * dir > 0 && Math.abs(q.s - r.s) < 260);
    post('yield', q.s - dir * 14.5, dir, [['yield', 0.95, 0.95]]);
    if (first) post('ring', q.s - dir * 150, dir, [['ring', 1.05, 1.05], ['p150', 0.85, 0.32]]);
    const g = dir > 0 ? (q.s < 3000 ? null : q.s < 6000 ? 'gn1' : 'gn2') : q.s > 7500 ? 'gs0' : 'gs1';
    if (g && first) post('guide', q.s - dir * 112, dir, [[g, 2.5, (2.5 * UV[g][3]) / UV[g][2]]], { off: 1.6, room: 9 });
    // Contournement obligatoire à la pointe de l'îlot, chevrons sur le disque.
    signs.push({ kind: 'keep', s: q.s - dir * (half - 5), dir, d: 0, items: [['keep', 0.8, 0.8]], low: 0.75, centre: true });
    signs.push({ kind: 'chevron', s: q.s - dir * (R - 1.1), dir, d: 2.6, items: [['chevron', 2.8, 0.7]], low: 0.55, base: 0.5, centre: true });
  }
  for (const z of route.slowZones) for (const dir of [1, -1]) {
    const a = dir > 0 ? z.a : z.b, b = dir > 0 ? z.b : z.a; post('limit', a, dir, [['l40', 0.95, 0.95]]);
    post('limit', b + dir * 4, dir, [['l' + route.limit(b + dir * 6), 0.95, 0.95]]);
  }
  for (const [s, dir] of [[260, 1], [1400, 1], [6250, 1], [9604, 1], [11200, 1], [11500, -1], [9596, -1], [6600, -1], [3700, -1], [1500, -1]]) if (route.limit(s) > 40) post('limit', s, dir, [['l' + route.limit(s), 0.95, 0.95]]);
  for (const s of route.zebras ?? []) for (const dir of [1, -1]) { post('zebra', s - dir * 3.5, dir, [['zebra', 0.85, 0.85]], { room: 3 }); post('people', s - dir * 52, dir, [['people', 1, 1], ['p50', 0.8, 0.3]]); }
  D.forEach((q, i) => { if (i) post('place', q.s, 1, [['d' + i, 2.1, 0.72]], { off: 1.4, room: 8 }); });
  for (let i = 0; i < D.length - 1; i++) post('place', D[i + 1].s - 6, -1, [['d' + i, 2.1, 0.72]], { off: 1.4, room: 8 });
  { const s = [...route.kind].indexOf(2) * STEP, e = [...route.kind].lastIndexOf(2) * STEP; if (s > 0) { post('height', s - 95, 1, [['height', 0.95, 0.95]]); post('height', e + 95, -1, [['height', 0.95, 0.95]]); post('danger', s - 130, 1, [['danger', 1.05, 1.05]]); } }
  for (const [s, dir] of [[1450, 1], [3480, -1], [6320, 1], [6900, -1], [10000, 1], [11050, -1]]) {
    const o = post('camera', s, dir, [], { off: 1.25 }); if (!o) continue;
    post('radar', o.s - dir * 250, dir, [['radar', 1.35, 0.675]], { off: 1.2 });
  }

  // Affiches : à droite du sens de marche, là où aucun bâtiment n'est proche.
  const houses = []; { const { origins, b } = data.city; for (const q of b) { const o = origins[q[0]], p = q[6]; let x = 0, z = 0, r = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; } x /= p.length / 2; z /= p.length / 2; for (let i = 0; i < p.length; i += 2) r = Math.max(r, Math.hypot(p[i] - x, p[i + 1] - z)); houses.push([o[0] + x / 10, o[1] + z / 10, r / 10]); } }
  const lanes = []; for (const r of data.env.roads) for (let i = 0; i + 3 < r.p.length; i += 2) { const n = Math.ceil(Math.hypot(r.p[i + 2] - r.p[i], r.p[i + 3] - r.p[i + 1]) / 5) || 1; for (let k = 0; k <= n; k++) lanes.push([r.p[i] + ((r.p[i + 2] - r.p[i]) * k) / n, r.p[i + 1] + ((r.p[i + 3] - r.p[i + 1]) * k) / n, 4]); }
  const P = {}, clear = (x, z, m) => !houses.some((h) => Math.hypot(h[0] - x, h[1] - z) < h[2] + m) && !lanes.some((h) => Math.abs(h[0] - x) < 9 && Math.hypot(h[0] - x, h[1] - z) < h[2] + 4);
  for (const [i, [s0, dir]] of [[900, 1], [2700, 1], [3300, -1], [4700, 1], [6050, -1], [7000, 1], [8150, 1], [9900, 1], [10900, -1], [600, -1]].entries()) {
    if (dir < 0 && Math.abs(s0 - 5150) < 300) continue;
    for (let k = 0; k < 20; k++) {
      const s = s0 + (k & 1 ? 1 : -1) * Math.ceil(k / 2) * 14, d = dir * (route.edges(s, E).paved + 5.5); route.groundPos(s, d, 0, P);
      if (!level(s) || route.roundAt(s, 60) || !clear(P.x, P.z, 4) || route.sights.some((q) => Math.hypot(q.x - P.x, q.z - P.z) < 90)) continue;
      boards.push({ kind: 'poster', s, d, dir, wide: 6.4, x: P.x, z: P.z, img: 'a' + (i % POSTERS.length) }); break;
    }
  }

  // ---------- maillage ----------
  let pos, nor, uv, idx;
  const o = new THREE.Vector3(), v = new THREE.Vector3();
  function quad(p, n, cell) {
    const [x, y, w, h] = UV[cell], i = pos.length / 3, u0 = (x + 1) / W, u1 = (x + w - 1) / W, v0 = 1 - (y + h - 1) / H, v1 = 1 - (y + 1) / H;
    for (const q of p) pos.push(q[0] - o.x, q[1] - o.y, q[2] - o.z), nor.push(...n);
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1); idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  /** Repère d'un panneau : a vers la droite du conducteur, t dans son sens de marche. */
  function frame(s, d, dir, ground) { ground ? route.groundPos(s, d, 0, v) : route.pos(s, d, 0, v); route.at(s, F); return { x: v.x, y: v.y, z: v.z, ax: F.nx * dir, az: F.nz * dir, tx: F.tx * dir, tz: F.tz * dir }; }
  const pt = (f, a, h, t) => [f.x + f.ax * a + f.tx * t, f.y + h, f.z + f.az * a + f.tz * t];
  function panel(f, a, h, w, hh, cell, t = -0.05, back = 'plain') {
    quad([pt(f, a - w / 2, h, t), pt(f, a + w / 2, h, t), pt(f, a + w / 2, h + hh, t), pt(f, a - w / 2, h + hh, t)], [-f.tx, 0, -f.tz], cell);
    if (back) quad([pt(f, a + w / 2, h, t + 0.02), pt(f, a - w / 2, h, t + 0.02), pt(f, a - w / 2, h + hh, t + 0.02), pt(f, a + w / 2, h + hh, t + 0.02)], [f.tx, 0, f.tz], back);
  }
  function bar(f, a, h0, h1, w, t = 0, cell = 'plain', deep = w) {
    const x0 = a - w / 2, x1 = a + w / 2, t0 = t - deep / 2, t1 = t + deep / 2, side = (p, q, n) => quad([pt(f, p[0], h0, p[1]), pt(f, q[0], h0, q[1]), pt(f, q[0], h1, q[1]), pt(f, p[0], h1, p[1])], n, cell);
    side([x0, t0], [x1, t0], [-f.tx, 0, -f.tz]); side([x1, t1], [x0, t1], [f.tx, 0, f.tz]); side([x1, t0], [x1, t1], [f.ax, 0, f.az]); side([x0, t1], [x0, t0], [-f.ax, 0, -f.az]);
    quad([pt(f, x0, h1, t0), pt(f, x1, h1, t0), pt(f, x1, h1, t1), pt(f, x0, h1, t1)], [0, 1, 0], cell);
  }
  const BACK = { l40: 'backRound', l60: 'backRound', l70: 'backRound', height: 'backRound', keep: 'backRound', yield: 'backYield', ring: 'backTri', danger: 'backTri', people: 'backTri' };     // le dos garde la forme
  function drawSign(q) {
    const f = frame(q.s, q.d * q.dir, q.dir), base = q.base ?? 0.18;
    if (q.kind === 'camera') { bar(f, 0, base, 3.5, 0.16, 0, 'dark'); bar(f, 0, 3.4, 4.5, 0.5, 0.1, 'dark', 0.45); panel(f, 0, 3.42, 0.48, 1.04, 'box', -0.14, null); return; }
    const wide = Math.max(...q.items.map((i) => i[1])), total = q.items.reduce((a, i) => a + i[2] + 0.04, 0);
    let h = base + q.low + total;
    if (wide > 1.3) for (const e of [-0.36, 0.36]) bar(f, e * wide, base, h - 0.1, 0.09); else bar(f, 0, base, h - 0.08, 0.07);
    for (const [cell, w, hh] of q.items) {
      h -= hh + 0.04;
      panel(f, 0, h, w, hh, cell, -0.05, BACK[cell] ?? 'plain');
    }
  }
  function drawBoard(b) {
    const f = frame(b.s, b.d, b.dir, true), w = b.wide, h = (w * 440) / 640;
    for (const e of [-0.34, 0.34]) bar(f, e * w, -0.5, 3.1 + h * 0.8, 0.22, 0.2, 'dark');
    bar(f, 0, 3, 3 + h + 0.24, w + 0.24, 0.02, 'dark', 0.1); panel(f, 0, 3.12, w, h, b.img, -0.06, null);
  }
  const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.55, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.05 });
  function build(i) {
    const a = i * SIZE, b = a + SIZE, S = signs.filter((q) => q.s >= a && q.s < b), T = boards.filter((q) => q.s >= a && q.s < b);
    if (!S.length && !T.length) return null;
    pos = []; nor = []; uv = []; idx = []; route.pos(clamp(a + SIZE / 2, 0, route.length), 0, 0, o);
    S.forEach(drawSign); T.forEach(drawBoard);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.position.copy(o); m.castShadow = m.receiveShadow = true; return m;
  }
  const stream = createStreamer({ scene, route, size: SIZE, ahead: 1000, behind: 200, build });

  return {
    layout: { signs, boards, flyovers: [], foot: [] },
    update() {
      mat.emissiveIntensity = 0.2 + 0.25 * ctx.env.night;          // tôle rétroréfléchissante
      stream.update(ctx.player.s, ctx.player.dir, ctx.flushing());
    },
  };
}
