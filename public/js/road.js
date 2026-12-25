// La chaussée de la Corniche : asphalte, marquage, terre-plein, ronds-points, trottoirs, lampadaires, tranchée de Soumbédioune.
// Construite par tronçons de 200 m : un maillage d'asphalte + un de mobilier + les halos des lampes la nuit.
// Coupe courante, en |d| : terre-plein (3,2) | rive 0,6 | deux voies | stationnement 2,2 | trottoir 2,0. route.edges(s) donne les vraies valeurs.
import * as THREE from 'three';
import { clamp, createStreamer, rng, smooth } from './core.js';
import { createBuilder, MAT } from './road-build.js';
import { MURAL } from './road-mural.js';
import { createMaterials, LAMP_D, LAMP_GAP, LAMP_H } from './road-material.js';

const SIZE = 200, STEP = 10, FINE = 2, YIELD = 13, CROSS = 30;      // YIELD, CROSS : cédez-le-passage et passage piéton, en mètres du centre de l'îlot
const CUT = -0.45, HIGH = 0.45;                                     // chaussée plus basse ou plus haute que le sol
const SPOT = 4;                                                     // un projecteur de tunnel tous les 4 m
const ARM = 5;                                                      // demi-largeur d'une rue latérale au rond-point
const C = { concrete: '#b9b4a8', kerb: '#c9c5ba', white: '#e4e2da', mast: '#59645f', leaf: '#5d8a2c', lawn: '#6d8f3a', soil: '#a07a4e', pave: '#b9a387', brick: '#a4654a', red: '#b8281c', potelet: '#aab0b5', tile: '#6f6759', plafond: '#2b2925', poteau: '#837a68', panel: '#b9ad98', dark: '#303133', trunk: '#8a6f52', palm: '#5f8b35', flower: '#7a8a3a' };

export function create(ctx) {
  const { route, scene } = ctx;
  const mat = createMaterials(ctx), B = createBuilder(route);
  const roll = (k, salt) => rng(k * 7 + salt)();

  // ---------- where things are ----------
  // Roof over the cutting: from the first to the last street that crosses on top, inside each run of kind 2.
  const roofs = [];
  for (let i = 0; i < route.N; i++) if (route.kind[i] === 2) {
    let j = i; while (route.kind[j + 1] === 2) j++;
    const on = route.crossings.filter((c) => !c.over && c.s > i * STEP - 20 && c.s < j * STEP + 20);
    if (on.length) roofs.push({ a: Math.max(i * STEP, Math.floor(Math.min(...on.map((c) => c.s - c.lanes * 2 - 5)) / STEP) * STEP), b: Math.min(j * STEP, Math.ceil(Math.max(...on.map((c) => c.s + c.lanes * 2 + 5)) / STEP) * STEP) });
    i = j;
  }
  if (roofs[0]) mat.uniforms.uPortals.value.set(roofs[0].a, roofs[0].b, route.edges(roofs[0].a, {}).wallOut);
  const roofAt = (s) => roofs.find((r) => s >= r.a && s <= r.b);
  const darkness = (s) => { let k = 0; for (const r of roofs) k = Math.max(k, smooth(r.a - 6, r.a + 14, s) * (1 - smooth(r.b - 14, r.b + 6, s))); return k; };
  const zebras = [...(route.zebras ?? []), ...route.rounds.flatMap((q) => [q.s - CROSS, q.s + CROSS])].sort((a, b) => a - b);
  const near = (list, s) => { let m = 1e3; for (const q of list) m = Math.min(m, Math.abs(s - q)); return m; };
  const yields = { 1: route.rounds.map((q) => q.s - YIELD), '-1': route.rounds.map((q) => q.s + YIELD) };
  const mastOk = (s) => s < route.length && !roofs.some((r) => s > r.a - 8 && s < r.b + 8) && near(zebras, s) > 2.5;
  /** Une rue latérale débouche ici, de ce côté. */
  const armAt = (s, side) => route.rounds.some((q) => Math.abs(s - q.s) < ARM && q.arms.includes(side));

  const E = {};
  // Le trottoir dessiné passe sous le bord du terrain, qui n'a qu'un point tous les 10 m.
  function row(s) {
    const f = route.at(s, {}); route.edges(s, E);
    f.m = E.wallIn; f.out = E.wallOut; f.pav = E.paved + (f.wide > 0 ? 1.4 : 0.8); f.dy = f.y - f.g; f.up = 0.18 + Math.max(0, -f.dy); return f;
  }
  /** Coupes d'un tronçon : tous les 10 m, tous les 2 m aux ronds-points, et une au droit de chaque marquage transversal. */
  function sections(s0, s1) {
    const at = new Set([s1]);
    for (let s = s0; s < s1; s += STEP) if (route.rounds.some((q) => s + STEP > q.s - q.half && s < q.s + q.half)) for (let k = 0; k < STEP; k += FINE) at.add(s + k); else at.add(s);
    for (const q of [...zebras, ...yields[1], ...yields[-1], ...route.rounds.flatMap((q) => [q.s - ARM, q.s + ARM])]) if (q > s0 && q < s1) at.add(q);
    return [...at].sort((a, b) => a - b).map(row);
  }
  /** Splits rows into runs of equal type(segment) and calls fn(type, rowsOfTheRun). */
  function runs(rows, type, fn) {
    let a = 0, t = type(rows[0], rows[1]);
    for (let i = 1; i < rows.length; i++) { const q = i < rows.length - 1 ? type(rows[i], rows[i + 1]) : null; if (q !== t) { fn(t, rows.slice(a, i + 1)); a = i; t = q; } }
  }
  const every = (a, b, gap, fn, off = 0) => { for (let s = Math.ceil((a - off) / gap) * gap + off; s < b; s += gap) fn(s); };

  // ---------- asphalt ----------
  function surface(rows, s0, o) {
    const pos = [], nor = [], rd = [], ex = [], tan = [], wide = [], idx = [];
    for (const side of [1, -1]) {
      let last = -1;
      for (const f of rows) {
        const first = pos.length / 3, l = Math.hypot(1, f.grade);
        for (const d of [f.m - 0.1, f.out + 0.1]) {
          pos.push(f.x + f.nx * d * side - o.x, f.y - o.y, f.z + f.nz * d * side - o.z);
          nor.push((-f.grade * f.tx) / l, 1 / l, (-f.grade * f.tz) / l); tan.push(f.tx, f.tz); wide.push(f.wide);
          rd.push(f.s, (d - f.wide) * side, f.w, f.s - s0); ex.push(near(zebras, f.s), near(yields[side], f.s), f.kind === 1 ? 1 : 0, darkness(f.s));
        }
        if (last >= 0) side > 0 ? idx.push(last, last + 1, first, last + 1, first + 1, first) : idx.push(last, first, last + 1, last + 1, first, first + 1);
        last = first;
      }
    }
    const g = new THREE.BufferGeometry(), A = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
    A('position', pos, 3); A('normal', nor, 3); A('aRd', rd, 4); A('aEx', ex, 4); A('aT', tan, 2); A('aB', wide, 1); g.setIndex(idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat.asphalt); m.receiveShadow = true;
    return m;
  }

  // ---------- terre-plein ----------
  const painted = (s) => route.rounds.some((q) => Math.abs(s - q.s) < q.half + 6);
  const kerbKind = (a, b) => (b ? (painted((a.s + b.s) / 2) ? 'painted' : 'plain') : null);

  function palm(s, d, h, tall, salt) {
    const a = roll(salt, 41) * 6.28, lean = 0.25 + 0.5 * roll(salt, 42), S = s + Math.cos(a) * lean, D = d + Math.sin(a) * lean, top = h + tall;
    B.tube([[s, d, h - 0.1, 0.2], [s + (S - s) * 0.3, d + (D - d) * 0.3, h + tall * 0.5, 0.14], [S, D, top, 0.11]], 6, C.trunk, MAT.concrete);
    for (let k = 0; k < 11; k++) {
      const t = (k / 11) * 6.283 + a, r = 1.9 + 0.5 * roll(salt + k, 43), up = k & 1 ? 0.75 : 0.25, c = Math.cos(t), q = Math.sin(t);
      B.ribbon([[S, D, top, 0.07], [S + c * r * 0.45, D + q * r * 0.45, top + up, 0.3], [S + c * r * 0.85, D + q * r * 0.85, top + up * 0.6 - 0.25, 0.26], [S + c * r * 1.1, D + q * r * 1.1, top - 0.95 + up * 0.4, 0.03]], k % 3 ? C.palm : C.leaf);
    }
  }
  const bush = (s, d, h, r, hex) => B.lathe(s, d, [[r * 0.8, h - 0.05], [r, h + r * 0.45], [r * 0.75, h + r * 0.95], [0.01, h + r * 1.15]], 8, hex, MAT.leaf);

  function median(rows, s0) {
    // Planté ou dallé, par tranches de 600 m ; toujours dallé dans la tranchée et aux ronds-points.
    const planted = roll(Math.floor(s0 / 600), 1) < 0.72;
    runs(rows, kerbKind, (t, part) => { for (const side of [1, -1]) B.sweep(part, side, (f) => [[f.m - 0.2, 0.2], [f.m - 0.03, 0.2], [f.m, 0.17], [f.m, -0.05]], C.kerb, t === 'painted' ? MAT.kerb : MAT.concrete); });
    const kindOf = (a, b) => (!b ? null : a.wide + b.wide > 0 ? 'round' : planted && a.dy > CUT && b.dy > CUT && !a.kind && !b.kind ? 'green' : 'plain');
    runs(rows, kindOf, (t, part) => {
      for (const side of [1, -1]) B.sweep(part, side, (f) => [[0, 0.2], [f.m - 0.2, 0.2]], t === 'green' ? C.soil : t === 'round' ? C.brick : C.pave, t === 'green' ? MAT.concrete : MAT.paving);
      if (t !== 'green') return;
      const a = part[0].s, b = part[part.length - 1].s, lump = (s, k) => 0.75 + 0.5 * roll(Math.round(s / 2), k);     // seeded by s, so the hedge joins at chunk borders
      const stops = [a, ...zebras.filter((q) => q > a && q < b).flatMap((q) => [Math.max(a, q - 3), Math.min(b, q + 3)]), b];
      for (let i = 0; i + 1 < stops.length; i += 2) {
        const fine = []; for (let s = stops[i]; s < stops[i + 1]; s += 2) fine.push(row(s)); fine.push(row(stops[i + 1]));
        for (const side of [1, -1]) B.sweep(fine, side, (f) => { const p = lump(f.s, 3 + side), q = lump(f.s, 7 + side); return [[0.85, 0.2], [1.0, 0.2 + 0.36 * q], [1.55, 0.28 + 0.42 * p], [2.05, 0.2 + 0.3 * q], [2.2, 0.2]]; }, C.leaf, MAT.leaf);
      }
      for (const q of zebras) if (q > a && q < b) B.flat([[q - 2.8, -3], [q + 2.8, -3], [q + 2.8, 3], [q - 2.8, 3]], 0.215, C.pave, MAT.paving);
      if (roll(Math.floor(s0 / 600), 2) < 0.75) every(a + 3, b - 3, LAMP_GAP, (s) => { if (near(zebras, s) > 5) palm(s, 0, 0.2, 3.8 + 1.6 * roll(s, 4), s); });
    });
  }

  /** L'îlot central : un disque surélevé et planté, posé sur le terre-plein élargi. */
  function island(q, n) {
    const R = q.r - 1, s = q.s;
    B.lathe(s, 0, [[R, 0.18], [R, 0.56], [R - 0.28, 0.56]], 40, C.kerb, MAT.kerb);
    B.lathe(s, 0, [[R - 0.28, 0.5], [R * 0.6, 0.82], [0.01, 1.05]], 28, C.lawn, MAT.leaf);
    const ring = (count, r, off, fn) => { for (let k = 0; k < count; k++) { const a = off + (k / count) * 6.283; fn(s + Math.cos(a) * r, Math.sin(a) * r, k); } };
    for (const e of [1, -1]) for (let u = R + 2.5, k = 0; u < q.half - 9; u += 2.4, k++) bush(s + e * u, 0, 0.18, 0.62 - k * 0.04, k % 3 ? C.leaf : C.flower);
    if (n % 3 === 0) {
      palm(s, 0, 1, 6.5, s); ring(5, R * 0.55, 0.4, (a, d, k) => palm(a, d, 0.8, 4 + 0.8 * roll(k + s, 5), s + k + 1)); ring(10, R * 0.8, 0.1, (a, d) => bush(a, d, 0.62, 0.55, C.leaf));
    } else if (n % 3 === 1) {
      ring(3, R * 0.28, 0.9, (a, d, k) => palm(a, d, 0.95, 5.4 + k * 0.8, s + k)); ring(7, R * 0.68, 0, (a, d, k) => bush(a, d, 0.7, k & 1 ? 0.95 : 0.7, k & 1 ? C.flower : C.leaf));
    } else {
      // Rocaille : blocs de basalte et aloès, un palmier de côté.
      palm(s + 1.6, -1.2, 0.95, 6, s); ring(6, R * 0.45, 0.3, (a, d, k) => B.box(a, d, 0.7, 0.9 + 0.5 * roll(k, 6), 0.8, 0.5 + 0.4 * roll(k, 7), '#6d675e', MAT.concrete, 0.7));
      ring(8, R * 0.74, 0.2, (a, d, k) => { for (let j = 0; j < 6; j++) { const t = j * 1.047 + k; B.ribbon([[a, d, 0.68, 0.09], [a + Math.cos(t) * 0.35, d + Math.sin(t) * 0.35, 1.15, 0.08], [a + Math.cos(t) * 0.7, d + Math.sin(t) * 0.7, 1.25, 0.01]], '#7f9a62'); } });
    }
  }

  // ---------- lampadaires ----------
  function mast(s) {
    const w = route.bulge(s), split = w > 1.2;                       // le long d'un îlot : un mât par chaussée, au bord
    for (const e of split ? [1, -1] : [0]) {
      const at = e * (route.median(s) - 0.55);
      B.box(s, at, 0.2, 0.42, 0.42, 0.35, C.concrete);
      B.tube([[s, at, 0.5, 0.11], [s, at, LAMP_H * 0.6, 0.085], [s, at, LAMP_H - 0.5, 0.06]], 8, C.mast);
      for (const q of e ? [e] : [1, -1]) {
        const D = q * (LAMP_D + w), t = (k) => at + (D - at) * k;
        B.tube([[s, at, LAMP_H - 0.9, 0.05], [s, t(0.35), LAMP_H - 0.15, 0.045], [s, t(0.88), LAMP_H + 0.1, 0.035]], 6, C.mast);
        B.box(s, D, LAMP_H + 0.05, 0.26, 0.72, 0.1, C.mast, MAT.steel, 0.8); B.box(s, D, LAMP_H + 0.02, 0.2, 0.55, 0.04, '#f2efe6', MAT.lamp);
      }
    }
  }

  // ---------- trottoirs et bords ----------
  function rail(part, side, d, h) {
    const a = part[0].s, b = part[part.length - 1].s;
    for (const k of [0.5, 0.98]) B.sweep(part, side, (f) => [[d(f) - 0.03, h(f) + k], [d(f) - 0.03, h(f) + k + 0.06], [d(f) + 0.03, h(f) + k + 0.06], [d(f) + 0.03, h(f) + k]], C.white, MAT.steel);
    every(a, b, 2.5, (s) => { const f = row(s); B.box(s, side * d(f), h(f), 0.1, 0.1, 1.06, C.white, MAT.steel); }, 1.25);
  }
  const post = (s, d) => { B.box(s, d, 0.18, 0.11, 0.11, 0.62, C.dark, MAT.plastic); B.box(s, d, 0.8, 0.115, 0.115, 0.16, C.white, MAT.reflector); };

  /** Potelet en acier : socle, fût, tête arrondie, bague claire pour la nuit. */
  function potelet(s, d) {
    B.lathe(s, d, [[0.13, 0], [0.13, 0.05], [0.07, 0.07]], 10, C.potelet, MAT.steel); B.tube([[s, d, 0.05, 0.062], [s, d, 0.92, 0.062]], 10, C.potelet);
    B.lathe(s, d, [[0.075, 0.9], [0.078, 0.95], [0.06, 1.0], [0.03, 1.03], [0.004, 1.04]], 10, C.potelet, MAT.steel); B.tube([[s, d, 0.7, 0.066], [s, d, 0.8, 0.066]], 10, C.white, MAT.reflector);
  }

  function outer(rows, side) {
    const type = (a, b) => {
      if (!b) return null;
      const s = (a.s + b.s) / 2;
      return roofAt(s) ? 'roof' : a.kind === 1 && b.kind === 1 ? 'pont' : Math.min(a.dy, b.dy) < CUT ? 'cut' : a.kind === 1 || b.kind === 1 || Math.max(a.dy, b.dy) > HIGH ? 'high' : armAt(s, side) ? 'open' : painted(s) ? 'round' : 'walk';
    };
    runs(rows, type, (t, part) => {
      const a = part[0].s, b = part[part.length - 1].s;
      if (t === 'roof') {
        B.sweep(part, side, (f) => [[f.out, -0.05], [f.out, 4.8]], C.tile, MAT.tile);
        B.sweep(part, side, (f) => [[f.out - 0.2, -0.05], [f.out - 0.2, 0.2], [f.out, 0.2]], C.kerb);
        return;
      }
      if (t === 'open') {
        // Débouché d'une rue : bitume jusqu'à la bordure, fermé par une rangée de potelets en acier.
        B.sweep(part, side, (f) => [[f.out, 0.012], [f.pav + 0.4, 0.05]], C.dark);
        B.sweep(part, side, (f) => [[f.pav + 0.4, 0.05], [f.pav + 0.4, -0.5]], C.dark);
        for (let s = a + 0.7; s < b - 0.3; s += 1.35) potelet(s, side * (row(s).out + 0.12));
        for (const s of [a, b]) { const f = row(s); B.box(s, side * (f.out + f.pav) / 2, -0.05, 0.16, f.pav - f.out, 0.232, C.kerb); }
        return;
      }
      if (t === 'cut') {
        B.sweep(part, side, (f) => [[f.out, -0.05], [f.out, f.up]], C.panel, MAT.panel);
        B.sweep(part, side, (f) => [[f.out - 0.06, f.up - 0.25], [f.out - 0.06, f.up + 0.02], [f.out + 0.3, f.up + 0.02]], C.kerb);
        rail(part, side, (f) => f.out + 0.14, (f) => f.up);
      } else B.sweep(part, side, (f) => [[f.out, -0.05], [f.out, f.up - 0.03], [f.out + 0.03, f.up], [f.out + 0.2, f.up]], C.kerb, t === 'round' ? MAT.kerb : MAT.concrete);
      B.sweep(part, side, (f) => [[f.out + 0.2, f.up], [f.pav, f.up]], C.pave, MAT.paving);
      B.sweep(part, side, (f) => [[f.pav, f.up], [f.pav, t === 'pont' ? -0.1 : -Math.max(0, f.dy) - 0.6]], t === 'high' ? C.panel : C.concrete, t === 'high' ? MAT.panel : MAT.concrete);
      if (t === 'high' || t === 'pont') rail(part, side, (f) => f.pav - 0.2, (f) => f.up);
      // Garde-corps côté océan, par tranches de 240 m.
      else if (side < 0 && t !== 'cut' && roll(Math.floor((a + b) / 480), 22) < 0.62) rail(part, side, (f) => f.pav - 0.95, (f) => f.up);
      // Potelets de part et d'autre des passages piétons.
      if (t !== 'cut') for (const q of zebras) for (const e of [1, -1]) for (let k = 0; k < 5; k++) { const s = q + e * (2.4 + k * 1.5); if (s >= a && s < b) post(s, side * (row(s).out + 0.42)); }
    });
  }

  // ---------- ponts : viaduc de Ouakam, pont de la Renaissance ----------
  const spans = [];
  for (let i = 0; i < route.N; i++) if (route.kind[i] === 1) { let j = i; while (route.kind[j + 1] === 1) j++; spans.push({ a: i * STEP, b: j * STEP }); i = j; }
  function bridge(rows) {
    runs(rows, (a, b) => (b ? (a.kind === 1 && b.kind === 1 ? 1 : 0) : null), (on, part) => {
      if (!on) return;
      const a = part[0].s, b = part[part.length - 1].s;
      // Tablier : rive claire, sous-face en caisson.
      for (const side of [1, -1]) B.sweep(part, side, (f) => [[f.pav + 0.02, 0.02], [f.pav + 0.02, -0.5], [f.pav - 0.5, -0.62], [f.pav - 2.4, -1.25], [0, -1.25]], C.concrete);
      const span = spans.find((q) => a >= q.a && b <= q.b), long = span.b - span.a, n = Math.max(2, Math.round(long / 27));
      for (let k = 1; k < n; k++) {
        const s = span.a + (long * k) / n; if (s < a || s >= b) continue;
        const f = row(s), w = f.pav * 0.52, h = f.dy - 1.9;
        for (const e of [1, -1]) B.tube([[s, e * w, -f.dy - 1, 0.62], [s, e * w, -1.9, 0.55]], 14, C.concrete, MAT.concrete);
        if (h > 1) B.box(s, 0, -1.95, 1.5, w * 2 + 2.6, 0.75, C.concrete);
      }
    });
    // Culées : un mur ferme le remblai là où le tablier commence.
    for (const q of spans) for (const [s, e] of [[q.a, -1], [q.b, 1]]) if (s >= rows[0].s && s < rows[rows.length - 1].s) { const f = row(s); if (f.dy > 0.4) B.box(s + e * 0.3, 0, -f.dy - 1, 0.6, f.pav * 2 - 0.02, f.dy + 0.95, C.panel, MAT.panel); }
    for (const u of route.unders ?? []) if (u.s >= rows[0].s && u.s < rows[rows.length - 1].s) under(u);
  }
  /** La rue qui passe sous le pont : bitume posé sur le terrain, axe en tirets, bordures. */
  function under({ s, w, d0, d1 }) {
    const slab = (off, half, a, b, up, hex, m) => { const h = (S, D) => route.groundAt(S, D) - row(S).y + up; B.flat([[s + off - half, a], [s + off + half, a], [s + off + half, b], [s + off - half, b]].map(([S, D]) => [S, D, h(S, D)]), 0, hex, m); };
    for (let d = d0; d < d1; d += 3) {
      slab(0, w / 2, d, Math.min(d + 3, d1), 0.1, C.dark, MAT.plastic);
      for (const e of [1, -1]) slab(e * (w / 2 + 0.15), 0.15, d, Math.min(d + 3, d1), 0.2, C.kerb);
      if (((d - d0) / 3) % 2 < 1) slab(0, 0.08, d + 0.4, d + 2.2, 0.115, C.white);
    }
  }

  // ---------- tranchée couverte de Soumbédioune ----------
  const lid = (f) => Math.max(5.3, -f.dy + 0.02);
  function roof(rows) {
    runs(rows, (a, b) => (b ? (roofAt(a.s) && roofAt(b.s) ? 1 : 0) : null), (on, part) => {
      if (!on) return;
      const a = part[0].s, b = part[part.length - 1].s, r = roofAt(a);
      for (const side of [1, -1]) {
        B.sweep(part, side, (f) => [[f.pav + 0.4, 4.75], [0, 4.75]], C.plafond);
        B.sweep(part, side, (f) => [[0, lid(f)], [f.pav + 0.4, lid(f)]], C.pave, MAT.paving);
        // Projecteurs en haut du mur extérieur, sur un chemin de câbles, et muret sous les poteaux.
        B.sweep(part, side, (f) => [[f.out - 0.12, 3.9], [f.out - 0.12, 3.98], [f.out, 3.98]], C.dark, MAT.plastic);
        every(a, b, SPOT, (s) => { const d = side * row(s).out; B.box(s, d - side * 0.2, 4.12, 1.0, 0.26, 0.1, C.dark, MAT.plastic); for (const e of [-0.24, 0.24]) B.box(s + e, d - side * 0.24, 4.05, 0.42, 0.22, 0.08, '#ffc65c', MAT.light); }, SPOT / 2);
        B.sweep(part, side, [[0, 0.52], [0.95, 0.52], [1.0, 0.47], [1.0, 0.15]], C.poteau);
        B.sweep(part, side, [[0.5, 4.8], [0.5, 4.15], [0, 4.15]], C.poteau);
        for (const s of [r.a + 45, r.b - 45]) if (s >= a && s < b) for (const k of [0.2, 0.4, 0.6, 0.8]) { const d = side * (row(s).m + route.INNER + row(s).w * k); B.tube([[s - 0.9, d, 4.38, 0.02], [s - 0.88, d, 4.38, 0.27], [s + 0.88, d, 4.38, 0.27], [s + 0.9, d, 4.38, 0.02]], 10, C.mast, MAT.plastic); }      // ventilateurs
      }
      for (const c of route.crossings) if (!c.over && c.s >= a && c.s < b) street(c, r);
      every(a, b, 5, (s) => B.box(s, 0, 0.5, 1.9, 0.9, 3.7, C.poteau), 2.5);
      for (const s of [r.a, r.b]) if (s >= a && s <= b) { const f = row(s); B.box(s, 0, 4.4, 0.7, f.pav * 2 + 0.8, MURAL.FRISE, C.white, MAT.frieze); }
    });
  }
  /** La fresque : peinte sur les murs de la tranchée, juste avant chaque entrée. */
  function mural(rows) {
    for (const r of roofs) for (const [a, b] of [[r.a - MURAL.L, r.a], [r.b, r.b + MURAL.L]]) {
      const part = rows.filter((f) => f.s >= a && f.s <= b); if (part.length < 2) continue;
      for (const side of [1, -1]) B.sweep(part, side, (f) => [[f.out - 0.03, MURAL.BASE], [f.out - 0.03, Math.min(f.up - 0.26, MURAL.BASE + MURAL.H)]], C.white, MAT.mural);
    }
  }
  /** The street that crosses on top of the roof: asphalt, lane dashes and kerbs in its own direction. */
  function street(c, r) {
    const f = row(c.s), H = lid(f), half = c.lanes * 1.75 + 0.4, skew = clamp(-1 / Math.tan((c.ang * Math.PI) / 180), -1, 1), end = f.pav, wide = Math.hypot(1, skew);
    // off = metres across the street, d0..d1 = part of its length
    const piece = (off, w, d0, d1, h, hex) => { const at = (e, d) => [clamp(c.s + (off + e * w) * wide + d * skew, r.a, r.b), d], q = [at(-0.5, d0), at(0.5, d0), at(0.5, d1), at(-0.5, d1)]; if (q[1][0] - q[0][0] > 0.05 || q[2][0] - q[3][0] > 0.05) B.flat(q, h, hex, MAT.plastic); };
    for (let k = 0, n = Math.ceil(end / 4), step = (2 * end) / n; k < n; k++) {
      const d = -end + k * step;
      piece(0, half * 2, d, d + step, H + 0.08, C.dark);
      for (const e of [1, -1]) piece(e * (half + 0.2), 0.4, d, d + step, H + 0.05, C.white);
    }
    for (let d = -end + 1; d < end - 3; d += 9) for (let k = 1; k < c.lanes; k++) piece((k - c.lanes / 2) * 3.5, 0.16, d, d + 3, H + 0.13, C.white);
  }

  function halos(list, o) {
    const pos = [], c = [], idx = [], p = {};
    for (const s of list) for (const e of [1, -1]) {
      route.pos(s, e * (LAMP_D + route.bulge(s)), LAMP_H, p); const i = pos.length / 3;
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(p.x - o.x, p.y - o.y, p.z - o.z); c.push(x, y); }
      idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(c, 2)); g.setIndex(idx); g.computeBoundingSphere(); g.boundingSphere.radius += 20;
    const m = new THREE.Mesh(g, mat.halo); m.visible = mat.uniforms.uLamps.value > 0.01; m.renderOrder = 5;
    return m;
  }

  function build(i) {
    const s0 = i * SIZE, s1 = Math.min(s0 + SIZE, route.length), o = route.pos(s0 + SIZE / 2, 0, 0, new THREE.Vector3());
    if (s1 - s0 < STEP) return null;
    const rows = sections(s0, s1);
    B.begin(o, darkness);
    median(rows, s0); outer(rows, 1); outer(rows, -1); bridge(rows); roof(rows); mural(rows);
    route.rounds.forEach((q, n) => { if (q.s >= s0 && q.s < s1) island(q, n); });
    const lamps = [];
    every(s0, s1, LAMP_GAP, (s) => { if (mastOk(s)) { mast(s); lamps.push(s); } }, LAMP_GAP / 2);
    const g = new THREE.Group(); g.position.copy(o);
    const m = new THREE.Mesh(B.geometry(), mat.furniture); m.castShadow = m.receiveShadow = true;
    g.add(surface(rows, s0, o), m);
    if (lamps.length) g.add(halos(lamps, o));
    return g;
  }

  const stream = createStreamer({ scene, route, size: SIZE, ahead: 3000, behind: 400, build });
  const range = () => { stream.ahead = [1800, 2400, 3000][ctx.quality.level]; };
  ctx.bus.on('quality', range); range();

  return {
    /** |d| of the outer end of everything the road module paves: keep plants and buildings outside. */
    paved: (s) => route.edges(s, E).paved,
    zebras,
    update() {
      const p = ctx.player, U = mat.uniforms, lit = ctx.env.lamps > 0.01;
      if (lit !== U.uLamps.value > 0.01) for (const g of stream.live.values()) if (g?.children[2]) g.children[2].visible = lit;
      U.uLamps.value = ctx.env.lamps;
      const beams = p.headlights ?? ctx.env.night > 0.3;
      U.uHero.value.set(p.s, p.d, Math.cos(p.yaw), Math.sin(p.yaw));
      U.uHeroK.value.set(p.dir, beams ? 0.15 + 0.85 * ctx.env.night : 0);
      stream.update(p.s, p.dir, ctx.flushing());
    },
  };
}
