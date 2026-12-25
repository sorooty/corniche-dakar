// Prototype geometry of everything that stands on the ground, one texture atlas and one material for all of it.
import * as THREE from 'three';
import { canvasTexture, clamp, rng } from './core.js';

const AT = 2048, T = 512;
/** Atlas tiles: x, y, w, h in pixels. */
// See-through tiles stay apart from the opaque ones, or their mip levels would bleed in.
const TILE = { frond: [0, 0, 1024, 256], frondOld: [0, 256, 1024, 256], flame: [1024, 0, T, T], leaf: [1536, 0, T, T], feather: [0, 512, T, T], bloom: [512, 512, T, T], dry: [1024, 512, T, T], plain: [0, 1024, T, T], palmBark: [0, 1536, T, T], bark: [512, 1536, T, T], hedge: [1024, 1536, T, T], euphorbe: [1536, 1536, T, T], pagne: [512, 1024, 1536, T] };

function atlas() {
  return canvasTexture(AT, AT, (c) => {
    const r = rng(77), hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;
    const tile = (name, fn) => { const [x, y, w, h] = TILE[name]; c.save(); c.beginPath(); c.rect(x + 3, y + 3, w - 6, h - 6); c.clip(); c.translate(x, y); fn(w, h); c.restore(); };
    const dab = (x, y, rx, ry) => { c.beginPath(); c.ellipse(x, y, rx, ry, r() * 6, 0, 7); c.fill(); };
    // Pinnate frond: rachis along x, leaflets swept forward, each in its own green.
    const frond = (old) => (w, h) => {
      const m = h / 2;
      for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 58; i++) {
        const t = (i + pass * .5) / 58, x = 30 + t * (w - 60), len = m * .96 * Math.min(1, .35 + t * 3.2) * (1 - Math.max(0, t - .62) * 1.7) * (.85 + r() * .15), sweep = len * (.5 + t * .55) + r() * 14;
        for (const sg of [-1, 1]) {
          if (old && r() < .35) continue;
          c.fillStyle = old ? hsl(32 + r() * 12, 38, 30 + r() * 22) : hsl(74 + r() * 22, 42 + r() * 18, (pass ? 30 : 17) + r() * 14 + t * 6);
          const b = 4.1 - t * 1.4, bend = sg * len * (old ? .8 : .96);
          c.beginPath(); c.moveTo(x - b, m); c.quadraticCurveTo(x + sweep * .35 - b, m + bend * .55, x + sweep, m + bend); c.quadraticCurveTo(x + sweep * .35 + b, m + bend * .55, x + b, m); c.fill();
        }
      }
      const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, old ? '#8b7146' : '#b3a55c'); g.addColorStop(1, old ? '#77603a' : '#6f8a35'); c.fillStyle = g;
      c.beginPath(); c.moveTo(0, m - 9); c.lineTo(w - 26, m - 1.5); c.lineTo(w - 26, m + 1.5); c.lineTo(0, m + 9); c.fill();
    };
    tile('frond', frond(false)); tile('frondOld', frond(true));
    // Painterly leaf cluster: dabs from dark to light, so each card reads as a brushed clump.
    const cluster = (n, h0, h1, s, l0, l1, size, ragged) => (w, h) => {
      for (let i = 0; i < n; i++) {
        const t = i / n, a = r() * 6.283, d = Math.sqrt(r()) * (.95 - t * .28) * (1 - ragged * r()), k = size * (.6 + r() * .8);
        c.fillStyle = hsl(h0 + r() * (h1 - h0), s * (.8 + r() * .4), l0 + (l1 - l0) * t + r() * 8);
        c.save(); c.translate(w / 2 + Math.cos(a) * d * w * .46, h / 2 + Math.sin(a) * d * h * .46 - t * h * .06); c.rotate(r() * 6.283);
        c.beginPath(); c.moveTo(-k, 0); c.quadraticCurveTo(0, -k * .62, k, 0); c.quadraticCurveTo(0, k * .62, -k, 0); c.fill(); c.restore();
      }
    };
    tile('leaf', cluster(620, 70, 100, 40, 12, 35, 25, .15)); tile('feather', cluster(900, 66, 92, 34, 18, 46, 12, .45));
    tile('bloom', (w, h) => { cluster(260, 80, 110, 42, 14, 30, 20, .3)(w, h); cluster(430, 308, 330, 82, 36, 62, 18, .1)(w, h); });
    tile('flame', (w, h) => { cluster(300, 80, 105, 40, 14, 30, 20, .3)(w, h); cluster(420, 4, 20, 86, 34, 54, 19, .15)(w, h); });      // flamboyant
    // Tissus : 6 × 2 cases de 256 px, choisies par instance. 0 à 6 : wax et bazins ; 7 à 11 : unis (maillots, auvents, parasols).
    tile('pagne', () => {
      const cell = (n, bg, fn) => { c.save(); c.beginPath(); c.rect((n % 6) * 256, Math.floor(n / 6) * 256, 256, 256); c.clip(); c.translate((n % 6) * 256, Math.floor(n / 6) * 256); c.fillStyle = bg; c.fillRect(0, 0, 256, 256); fn?.(); c.restore(); };
      const grid = (k, fn) => { for (let y = 0; y <= 256 / k; y++) for (let x = 0; x <= 256 / k; x++) fn((x + (y & 1) * .5) * k, y * k, x + y); }, disc = (x, y, q, f) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, q, 0, 7); c.fill(); };
      cell(0, '#1f4f9c', () => grid(64, (x, y) => { disc(x, y, 25, '#f2b632'); disc(x, y, 17, '#1f4f9c'); disc(x, y, 9, '#f4efe2'); }));
      cell(1, '#c8412f', () => grid(52, (x, y) => { c.fillStyle = '#f3c13a'; c.beginPath(); c.moveTo(x, y - 22); c.lineTo(x + 15, y); c.lineTo(x, y + 22); c.lineTo(x - 15, y); c.fill(); disc(x, y, 6, '#2b2420'); }));
      cell(2, '#167a5a', () => { for (let y = -20; y < 280; y += 40) { c.strokeStyle = y % 80 ? '#f4efe2' : '#f2a02c'; c.lineWidth = 11; c.beginPath(); for (let x = 0; x <= 256; x += 32) c.lineTo(x, y + (x % 64 ? 20 : 0)); c.stroke(); } });
      cell(3, '#6d2f7c', () => grid(58, (x, y) => { for (let a = 0; a < 6; a++) disc(x + Math.cos(a) * 14, y + Math.sin(a) * 14, 7, '#f0c9d8'); disc(x, y, 6, '#f2b632'); }));
      const bazin = (n, bg, thread) => cell(n, bg, () => { c.globalAlpha = .35; grid(44, (x, y) => disc(x, y, 12, '#ffffff')); c.globalAlpha = 1; c.strokeStyle = thread; c.lineWidth = 7; for (const x of [118, 138]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 190); c.stroke(); } });
      bazin(4, '#e9e6dc', '#c9a24a'); bazin(5, '#7fb2d2', '#f4f1e8'); bazin(6, '#d8a33c', '#7a4a1c');
      ['#c23a2c', '#ece9e0', '#2662a3', '#2a7d55', '#e8b32f'].forEach((bg, k) => cell(7 + k, bg, () => { for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(${i & 1 ? '255,255,255' : '0,0,0'},.05)`; c.fillRect(0, r() * 256, 256, 3 + r() * 5); } }));
    });
    // Tiges serrées, gris-vert, avec des petites feuilles.
    tile('euphorbe', (w, h) => { c.fillStyle = '#2a3618'; c.fillRect(0, 0, w, h); for (let i = 0; i < 520; i++) { const x = r() * w, y = r() * h, L = 50 + r() * 120; c.strokeStyle = hsl(74 + r() * 24, 24 + r() * 14, 20 + (i / 520) * 22 + r() * 8); c.lineWidth = 4 + r() * 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + (r() - .5) * 26, y - L * .5, x + (r() - .5) * 44, y - L); c.stroke(); } });
    tile('hedge', (w, h) => { c.fillStyle = '#1d330c'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { c.fillStyle = hsl(78 + r() * 26, 48, 12 + (i / 2600) * 20 + r() * 8); dab(r() * w, r() * h, 11, 6); } });
    tile('palmBark', (w, h) => {
      c.fillStyle = '#665846'; c.fillRect(0, 0, w, h); const W = w / 5, H = h / 5;
      for (let y = 0; y < 5; y++) for (let x = -1; x < 6; x++) {
        const X = (x + (y & 1) * .5) * W, Y = y * H, g = c.createLinearGradient(0, Y, 0, Y + H * 1.25); g.addColorStop(0, '#a8977c'); g.addColorStop(.35, '#80705a'); g.addColorStop(1, '#3a3026'); c.fillStyle = g;
        c.beginPath(); c.moveTo(X, Y + H * 1.1); c.lineTo(X + W * .12, Y + H * .25); c.quadraticCurveTo(X + W * .5, Y - H * .12, X + W * .88, Y + H * .25); c.lineTo(X + W, Y + H * 1.1); c.fill();
      }
      for (let i = 0; i < 900; i++) { c.fillStyle = hsl(30, 30, 20 + r() * 40, .35); c.fillRect(r() * w, r() * h, 2, 14); }
    });
    tile('bark', (w, h) => { c.fillStyle = '#6b6050'; c.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { c.fillStyle = hsl(32 + r() * 8, 13, 16 + r() * 38, .5); c.fillRect(r() * w, r() * h, 3 + r() * 6, 20 + r() * 60); } });
    tile('plain', (w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); });
    tile('dry', (w, h) => { for (let i = 0; i < 260; i++) { const a = -Math.PI / 2 + (r() - .5) * 2.5, L = h * (.35 + r() * .55), x = w / 2 + (r() - .5) * 90; c.strokeStyle = hsl(48 + r() * 34, 26 + r() * 14, 26 + r() * 30); c.lineWidth = 2 + r() * 4; c.beginPath(); c.moveTo(x, h); c.quadraticCurveTo(x + Math.cos(a) * L * .3, h - L * .6, x + Math.cos(a) * L * .7, h + Math.sin(a) * L); c.stroke(); } });
  });
}

const unit = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const FACES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]], CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const KIND = { solid: 0, leaf: 1, polished: 2, limb: 3, wing: 4, cloth: 5 };      // cloth : la case de tissu vient de l'instance

/** Collects triangles. aS = sway, night glow, kind. */
class Builder {
  constructor(seed) { this.p = []; this.n = []; this.u = []; this.c = []; this.a = []; this.i = []; this.r = rng(seed); this.col = [1, 1, 1]; this.sway = 0; this.glow = 0; this.k = 0; }
  rgb(hex, k = 1) { const c = new THREE.Color(hex); this.col = [c.r * k, c.g * k, c.b * k]; return this; }
  as(kind, glow = 0, sway = 0) { this.k = KIND[kind]; this.glow = glow; this.sway = sway; return this; }
  v(p, n, t, u, v, k = 1, sway = this.sway) {
    const [x, y, w, h] = TILE[t];
    this.p.push(...p); this.n.push(...n); this.c.push(this.col[0] * k, this.col[1] * k, this.col[2] * k); this.a.push(sway, this.glow, this.k);
    this.u.push((x + 4 + clamp(u, 0, 1) * (w - 8)) / AT, 1 - (y + 4 + clamp(v, 0, 1) * (h - 8)) / AT);
    return this.p.length / 3 - 1;
  }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  /** Flat quad with one normal, no texture detail. */
  face(n, ...pts) { this.quad(...pts.map((p) => this.v(p, n, 'plain', .5, .5))); }
  /** Rings [x,y,z,radius] joined to a tube. */
  tube(pts, n, t = 'plain', k = 1, sway = 0) {
    let last = -1;
    pts.forEach(([x, y, z, rad], j) => {
      const f = this.p.length / 3;
      for (let q = 0; q <= n; q++) { const a = (q / n) * 6.28318; this.v([x + Math.cos(a) * rad, y, z + Math.sin(a) * rad], [Math.cos(a), .1, Math.sin(a)], t, q / n, j & 1, k, sway * (j / (pts.length - 1)) ** 2); }
      if (last >= 0) for (let q = 0; q < n; q++) this.quad(last + q, f + q, f + q + 1, last + q + 1);
      last = f;
    });
  }
  /** Box standing on y, without a bottom; top scales its upper end. */
  box(x, y, z, w, h, d, top = 1) {
    for (const [nx, ny, nz] of FACES) this.quad(...CORNERS.map(([a, b]) => {
      const X = nx || (nz ? a * nz : a), Y = ny || b, Z = nz || (nx ? -a * nx : -b), s = Y > 0 ? top : 1;
      return this.v([x + (X * w * s) / 2, y + ((Y + 1) * h) / 2, z + (Z * d * s) / 2], [nx, ny, nz], 'plain', .5, .5, ny ? 1.08 : Y > 0 ? 1 : .8);
    }));
  }
  /** Boîte en tissu : la case 0 de « pagne », décalée par instance. */
  cloth(x, y, z, w, h, d, top = 1, su = 1) {
    const k = this.k, sw = this.sway; this.as('cloth'); this.col = [1, 1, 1];
    for (const [nx, ny, nz] of FACES) this.quad(...CORNERS.map(([a, b]) => {
      const X = nx || (nz ? a * nz : a), Y = ny || b, Z = nz || (nx ? -a * nx : -b), s = Y > 0 ? top : 1;
      return this.v([x + (X * w * s) / 2, y + ((Y + 1) * h) / 2, z + (Z * d * s) / 2], [nx, ny || .15, nz], 'pagne', (.08 + (a + 1) * .42 * su) / 6, (.92 - (b + 1) * .42) / 2, ny ? 1.05 : Y > 0 ? 1 : .8);
    }));
    this.k = k; this.sway = sw;
  }
  /** Parasol ou toit conique en tissu. */
  parasol(x, y, z, R, h, n = 8) {
    this.as('cloth'); this.col = [1, 1, 1];
    for (let q = 0; q < n; q++) { const A = [q, q + 1].map((k) => [Math.cos((k / n) * 6.28318), Math.sin((k / n) * 6.28318)]), f = this.v([x, y + h, z], [0, 1, 0], 'pagne', .5 / 6, .1 / 2, 1.05); this.v([x + A[0][0] * R, y, z + A[0][1] * R], unit(A[0][0], 1.6, A[0][1]), 'pagne', .1 / 6, .9 / 2, q & 1 ? .95 : .8); this.v([x + A[1][0] * R, y, z + A[1][1] * R], unit(A[1][0], 1.6, A[1][1]), 'pagne', .9 / 6, .9 / 2, q & 1 ? .95 : .8); this.i.push(f, f + 2, f + 1); }
    this.as('solid');
  }
  /** Leaf card centred on p facing dir, but lit with the normal n of the whole crown. */
  card(p, dir, n, size, t, k, sway) {
    const a = new THREE.Vector3(...dir).normalize(), x = new THREE.Vector3(0, 1, 0).cross(a); if (x.lengthSq() < .01) x.set(1, 0, 0); x.normalize();
    const y = new THREE.Vector3().crossVectors(a, x), th = this.r() * 6.283, cs = Math.cos(th) * size, sn = Math.sin(th) * size;
    this.quad(...CORNERS.map(([u, w]) => { const s = (u * cs - w * sn) / 2, q = (u * sn + w * cs) / 2; return this.v([p[0] + x.x * s + y.x * q, p[1] + x.y * s + y.y * q, p[2] + x.z * s + y.z * q], n, t, (u + 1) / 2, (1 - w) / 2, k, sway); }));
  }
  ball(x, y, z, rx, ry, t = 'plain', detail = 1, sway = 0) {
    const g = new THREE.IcosahedronGeometry(1, detail), a = g.attributes.position.array, f = this.p.length / 3;       // not indexed
    for (let j = 0; j < a.length; j += 3) { this.v([x + a[j] * rx, y + a[j + 1] * ry, z + a[j + 2] * rx], [a[j], a[j + 1], a[j + 2]], t, a[j] * .5 + .5, a[j + 1] * .5 + .5, .75 + .3 * a[j + 1], sway); this.i.push(f + j / 3); }
    g.dispose();
  }
  build() {
    const g = new THREE.BufferGeometry(), A = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
    A('position', this.p, 3); A('normal', this.n, 3); A('uv', this.u, 2); A('color', this.c, 3); A('aS', this.a, 3); g.setIndex(this.i); return g;
  }
}

// ---------- plants ----------
/** One arching frond: a strip folded along the midrib. */
function frond(b, y0, yaw, pitch, len, wid, segs, droop, t, k, fold = .5) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw); let x = .14, y = y0, last = -1;
  for (let j = 0; j <= segs; j++) {
    const u = j / segs, p = pitch - droop * u ** 1.4, ux = -Math.sin(p) * cy, uy = Math.cos(p), uz = -Math.sin(p) * sy, f = b.p.length / 3, sway = .25 * u * u, l = k * (.62 + .38 * u) * (.85 + .15 * Math.sin(p + .6));
    // normals lean outwards, so the crown shades like one round body
    const N = (sg) => unit(ux * .6 + cy * .55 * u - sy * sg * .35, uy * .7 + .25, uz * .6 + sy * .55 * u + cy * sg * .35);
    const e = (sg) => { const o = (sg * wid * Math.cos(fold)) / 2, h = (wid * Math.sin(fold)) / 2; return [x * cy - sy * o + ux * h, y + uy * h, x * sy + cy * o + uz * h]; };
    b.v(e(-1), N(-1), t, u, 0, l, sway); b.v([x * cy, y, x * sy], N(0), t, u, .5, l * .9, sway); b.v(e(1), N(1), t, u, 1, l, sway);
    if (last >= 0) { b.quad(last, f, f + 1, last + 1); b.quad(last + 1, f + 1, f + 2, last + 2); }
    last = f; x += (Math.cos(p) * len) / segs; y += (Math.sin(p) * len) / segs;
  }
}

function datePalm(lod) {
  const b = new Builder(3), H = 6.2, r = b.r, rings = lod ? 2 : 9, n = lod ? 17 : 40, trunk = [];
  for (let j = 0; j <= rings; j++) { const u = j / rings; trunk.push([Math.sin(u * 2) * .1, u * H, 0, .23 + .16 * (1 - u) ** 6 + (lod ? 0 : (j & 1) * .025) + (u > .86 ? .1 : 0)]); }
  b.as('solid', .8).tube(trunk, lod ? 5 : 9, 'palmBark', 1.05, .05);
  b.as('leaf', .45);
  for (let i = 0; i < n; i++) {
    const u = (i + .5) / n, len = 2.9 + Math.sin(u * 3) * .75 + r() * .3;
    b.rgb(u < .2 ? '#dfe69a' : u < .75 ? '#ffffff' : '#cfc68e', 1.05); frond(b, H + .12 - u * .3, i * 2.39996, 1.35 - u * 1.75 + (r() - .5) * .12, len, lod ? 1.5 : 1.05, lod ? 3 : 6, 1.25 + u * .15, 'frond', 1, lod ? .3 : .5);
  }
  if (lod) return b.build();
  b.rgb('#ffffff'); for (let i = 0; i < 9; i++) frond(b, H - .3, i * .698 + .2, -.75 - r() * .3, 1.5 + r() * .5, .8, 3, .6, 'frondOld', .9);
  b.as('solid', .6);
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + .4, x = Math.cos(a), z = Math.sin(a); b.rgb('#c98a35').tube([[x * .2, H, z * .2, .035], [x * .62, H - .12, z * .62, .03], [x * .85, H - .6, z * .85, .025]], 3); b.rgb(i & 1 ? '#d0701c' : '#e0a030', 6).ball(x * .8, H - .8, z * .8, .13, .27, 'hedge'); }
  return b.build();
}

/** Cocotier penché, tronc fin, palmes retombantes. */
function coco(lod) {
  const b = new Builder(11), H = 9, r = b.r, rings = lod ? 3 : 8, n = lod ? 11 : 24, trunk = [], bend = (u) => 1.9 * u * u;
  for (let j = 0; j <= rings; j++) { const u = j / rings; trunk.push([bend(u), u * H, 0, .15 + .17 * (1 - u) ** 5 + (j & 1) * .012]); }
  b.as('solid', .6).rgb('#c9bba6').tube(trunk, lod ? 4 : 7, 'bark', 1.1, .16);
  const from = b.p.length; b.as('leaf', .4);
  for (let i = 0; i < n; i++) { const u = (i + .5) / n; b.rgb(u < .2 ? '#e6ea9c' : u < .82 ? '#ffffff' : '#c9b27a', 1.05); frond(b, H + .05 - u * .15, i * 2.39996, 1.15 - u * 1.5 + (r() - .5) * .2, 3.5 + r() * .5, lod ? 1.5 : 1.15, lod ? 3 : 6, 1.5, 'frond', 1, .75); }
  for (let k = from; k < b.p.length; k += 3) b.p[k] += bend(1);
  for (let k = (from / 3) * 3; k < b.a.length; k += 3) b.a[k] += .16;
  b.as('solid', .4); if (!lod) for (let i = 0; i < 5; i++) b.rgb(i & 1 ? '#6f7f2c' : '#8a5a26').ball(bend(1) + Math.cos(i * 1.3) * .3, H - .28, Math.sin(i * 1.3) * .3, .16, .2, 'plain', 0);
  return b.build();
}

/** Filao : haut, fin, un feuillage d'aiguilles gris-vert. */
function filao(lod) {
  const b = new Builder(14), r = b.r, H = 12.5, n = lod ? 26 : 74;
  b.as('solid', .4).rgb('#8d7c69').tube([[0, 0, 0, .27], [.1, H * .45, .05, .17], [.05, H * .92, 0, .05]], lod ? 4 : 7, 'bark', .9);
  b.as('leaf', .3).rgb('#a9b8a0');
  for (let i = 0; i < n; i++) {
    const u = (i + .5) / n, y = 2.4 + u * (H - 2.2), a = i * 2.39996, R = (1.75 * Math.sin(Math.PI * Math.min(1, .2 + u * .8)) ** .7) * (.55 + r() * .6), x = Math.cos(a), z = Math.sin(a);
    b.card([x * R, y - R * .1, z * R], [x + (r() - .5) * .8, .25, z + (r() - .5) * .8], unit(x, .35 + u * .5, z), (lod ? 2.7 : 1.75) * (1 - u * .35) * (.8 + r() * .4), 'feather', .5 + .42 * u + .12 * r(), .16);
  }
  return b.build();
}

/** Baobab : tronc énorme, branches courtes, feuillage maigre. */
function baobab(lod) {
  const b = new Builder(17), r = b.r, n = lod ? 7 : 12;
  b.as('solid', .5).rgb('#a8978a').tube([[0, 0, 0, 1.6], [0, .7, 0, 1.22], [.05, 2.6, 0, 1.12], [0, 4.2, .05, .95], [0, 5, 0, .5]], n, 'bark', 1.05);
  const tips = [];
  for (let i = 0; i < 8; i++) {
    const a = i * .785 + r() * .4, L = 2.3 + r() * 1.5, x = Math.cos(a), z = Math.sin(a), y = 4.1 + r() * .6, e = [x * (.8 + L), y + 1.5 + r() * 1.5, z * (.8 + L)];
    b.as('solid', .5).rgb('#a8978a').tube([[x * .7, y - .3, z * .7, .44], [x * (.8 + L * .5), y + .8, z * (.8 + L * .5), .24], [...e, .07]], lod ? 3 : 5, 'bark', .95); tips.push(e, [x * (.8 + L * .55), y + 1.7, z * (.8 + L * .55)]);
  }
  b.as('leaf', .3).rgb('#c4cf94');
  for (const [x, y, z] of tips) for (let k = lod ? 3 : 7; k > 0; k--) { const d = [r() - .5, r() * .7, r() - .5]; b.card([x + d[0] * 1.9, y + d[1] * .9, z + d[2] * 1.5], [r() - .5, .8, r() - .5], unit(x * .2 + d[0], 1, z * .2 + d[2]), (lod ? 1.9 : 1.25) * (.8 + r() * .4), 'leaf', .72 + .3 * r(), .1); }
  return b.build();
}

/** Broad tree: h trunk height, crown [rx, ry], cards per clump. */
function broadTree(o, lod) {
  const b = new Builder(o.seed), r = b.r, [rx, ry] = o.crown, cy = o.h + ry * .72, clumps = [];
  b.as('solid', .7).rgb(o.bark).tube([[0, 0, 0, .3], [.05, o.h * .5, .02, .19], [.02, o.h * 1.05, 0, .16]], lod ? 4 : 8, 'bark');
  for (let i = 0; i < 9; i++) { const a = i * 2.39996 + o.seed, u = Math.sqrt((i + .3) / 9); clumps.push([Math.cos(a) * u * rx * .7, cy + (.62 - u * u) * ry * .8 + (r() - .5) * ry * .3, Math.sin(a) * u * rx * .7, rx * (.42 + r() * .14)]); }
  if (!lod) for (const q of clumps.slice(0, 5)) b.tube([[.02, o.h * .8, 0, .11], [q[0] * .55, (o.h + q[1]) * .5, q[2] * .55, .07], [q[0], q[1], q[2], .03]], 4, 'bark');
  b.as('leaf', .4);
  const n = lod ? Math.ceil(o.cards / 3.2) : o.cards;
  for (const [x, y, z, R] of clumps) {
    if (o.core) b.rgb(o.tint, .34).ball(x, y, z, R * .72, R * .55, 'hedge', lod ? 0 : 1, .05);      // dark inside, so the crown is not see-through
    b.rgb(o.tint);
    for (let i = 0; i < n; i++) {
      const v = 1 - (2 * (i + .5)) / n, a = i * 2.39996 + x * 3, h = Math.sqrt(1 - v * v), d = [Math.cos(a) * h, v, Math.sin(a) * h], p = [x + d[0] * R * .82, y + v * R * .62, z + d[2] * R * .82], up = (p[1] - cy) / ry;
      b.card(p, [d[0] + (r() - .5) * .9, v * .7 + (r() - .5) * .8, d[2] + (r() - .5) * .9], unit(p[0] / rx + d[0] * .6, up + v * .8 + .35, p[2] / rx + d[2] * .6), o.size * (lod ? 1.75 : 1) * (.85 + r() * .3), o.tile, clamp(.62 + .34 * v + .32 * up, .46, 1.2), .12);
    }
  }
  return b.build();
}

function bougainvillea(lod) {
  const b = new Builder(13), r = b.r, n = lod ? 8 : 26, R = .95, h = 1.5; b.as('leaf', .5);
  if (!lod) b.rgb('#ffffff', .3).ball(0, h * .42, 0, R * .75, h * .45, 'hedge');
  b.rgb('#ffffff');
  for (let i = 0; i < n; i++) { const a = i * 2.39996, v = 1 - (i + .5) / n, k = Math.sqrt(1 - v * v), x = Math.cos(a) * k, z = Math.sin(a) * k; b.card([x * R * .85, h * (.22 + .62 * v), z * R * .85], [x + r() - .5, v + .2, z + r() - .5], unit(x, v + .5, z), (lod ? 1.5 : .95) * (.8 + r() * .4), 'bloom', .55 + .5 * v, .06); }
  return b.build();
}

function dryShrub() {
  const b = new Builder(21).as('leaf', .4), up = [0, 1, 0];
  for (let i = 0; i < 5; i++) { const c = Math.cos(i * .628) * .75, s = Math.sin(i * .628) * .75; b.quad(b.v([-c, 0, -s], up, 'dry', 0, 1, .7), b.v([c, 0, s], up, 'dry', 1, 1, .7), b.v([c, 1.05, s], up, 'dry', 1, 0, 1.1, .12), b.v([-c, 1.05, -s], up, 'dry', 0, 0, 1.1, .12)); }
  return b.build();
}

/** 3 m de haie d'euphorbes le long de z, irrégulière. */
function hedge() {
  const b = new Builder(31).as('leaf', .3), r = b.r, P = [[-.4, 0, .5], [-.5, .6, .8], [-.36, 1.05, 1.1], [.36, 1.05, 1.1], [.5, .6, .8], [.4, 0, .5]], N = [[-1, 0], [-1, .3], [-.5, .9], [.5, .9], [1, .3], [1, 0]], Z = [-1.5, -.75, 0, .75, 1.5], up = Z.map((z) => (Math.abs(z) > 1.4 ? 1 : .86 + r() * .3));
  const f = Z.map((z, q) => P.map(([x, y, k], j) => b.v([x, y * up[q], z], [...N[j], 0], 'euphorbe', (z + 1.5) / 3, 1 - j % 3 * .2 - y * .5, k)));
  for (let q = 0; q < 4; q++) for (let j = 0; j < 5; j++) b.quad(f[q][j], f[q + 1][j], f[q + 1][j + 1], f[q][j + 1]);
  b.rgb('#b9c69a'); for (let i = 0; i < 9; i++) b.card([(r() - .5) * .6, 1 + r() * .22, -1.4 + i * .35], [r() - .5, .3, r() - .5], [0, 1, 0], .7, 'feather', .8, .03);
  return b.build();
}

/** Bloc de basalte : facettes franches, presque noir. */
function rock() {
  const b = new Builder(33).as('solid'), r = b.r;
  for (const [x, y, z, k, detail] of [[0, .35, 0, 1.25, 1], [1.2, .1, .5, .75, 0], [-.7, .05, 1, .7, 0]]) {
    const g = new THREE.IcosahedronGeometry(1, detail), a = g.attributes.position.array, push = (q) => { const X = a[q], Y = a[q + 1], Z = a[q + 2], n = 1 + .3 * Math.sin(X * 5.1 + Y * 3.7 + x) * Math.cos(Z * 4.3 + Y * 2.9); return [x + X * k * n * 1.15, y + Y * k * n * .75, z + Z * k * n]; };
    for (let q = 0; q < a.length; q += 9) {
      const A = push(q), B = push(q + 3), D = push(q + 6), u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], m = unit(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]), l = .085 + r() * .035 + Math.max(0, m[1]) * .05;
      b.col = [l * 1.05, l, l * .95]; b.i.push(b.v(A, m, 'plain', .5, .5), b.v(B, m, 'plain', .5, .5), b.v(D, m, 'plain', .5, .5));
    }
    g.dispose();
  }
  return b.build();
}

// ---------- things people made ----------
function lamp(lod) {
  const b = new Builder(51).rgb('#8e9498');
  b.tube([[0, 0, 0, .14], [0, 5, 0, .1], [0, 9, 0, .07]], lod ? 3 : 6); b.tube([[0, 8.9, 0, .05], [.7, 9.5, 0, .045], [1.7, 9.65, 0, .04]], 3); b.box(1.9, 9.58, 0, .8, .1, .26);
  b.as('solid', 9).rgb('#fff2d8').box(1.9, 9.5, 0, .7, .07, .22); return b.build();
}

/** Parked cars, nose to +z: side profile [z, y] of the body and of the glass house. */
const CARS = [
  { L: 4.6, W: 1.84, body: [[-2.3, .35], [-2.28, .85], [-1.7, .98], [1.0, .92], [2.05, .74], [2.3, .5], [2.28, .28]], roof: [[-1.75, .96], [-1.05, 1.42], [.15, 1.44], [1.05, .92]] },
  { L: 4.9, W: 1.95, body: [[-2.45, .42], [-2.43, 1.08], [-2.3, 1.14], [1.2, 1.1], [2.25, .98], [2.45, .7], [2.42, .36]], roof: [[-2.35, 1.12], [-2.05, 1.78], [.2, 1.8], [1.15, 1.1]] },
  { L: 5.3, W: 1.98, body: [[-2.65, .4], [-2.63, 1.2], [-2.55, 1.25], [1.8, 1.2], [2.45, .95], [2.65, .65], [2.6, .35]], roof: [[-2.6, 1.23], [-2.5, 2.15], [1.0, 2.15], [1.9, 1.18]] },
];
function car(type) {
  const b = new Builder(60 + type).as('polished'), { L, W, body, roof } = CARS[type];
  const shell = (P, w0, w1, paint) => {
    const ys = P.map((p) => p[1]), lo = Math.min(...ys), hi = Math.max(...ys), w = (y) => (w0 + ((y - lo) / (hi - lo)) * (w1 - w0)) / 2;
    for (let j = 0; j + 1 < P.length; j++) { const [z0, y0] = P[j], [z1, y1] = P[j + 1]; paint(j); b.face(unit(0, z1 - z0, y0 - y1), [-w(y0), y0, z0], [-w(y1), y1, z1], [w(y1), y1, z1], [w(y0), y0, z0]); }
    paint(-1); for (const sg of [-1, 1]) { const f = P.map(([z, y]) => b.v([sg * w(y), y, z], [sg, .15, 0], 'plain', .5, .5)); for (let j = 1; j + 1 < P.length; j++) b.i.push(f[0], f[j], f[j + 1]); }
  };
  shell(body, W, W * .96, () => b.rgb('#ffffff')); shell(roof, W * .92, W * .74, (j) => b.rgb(j === 1 ? '#ffffff' : '#10151a'));
  b.as('solid').rgb('#111214').box(0, .17, 0, W * .9, .3, L * .94);
  for (const z of [-L * .3, L * .31]) for (const sg of [-1, 1]) { const f = []; for (let j = 0; j < 8; j++) f.push(b.v([sg * (W / 2 + .01), .33 + Math.sin(j * .7854) * .33, z + Math.cos(j * .7854) * .33], [sg, 0, 0], 'plain', .5, .5)); for (let j = 1; j < 7; j++) b.i.push(f[0], f[j], f[j + 1]); }
  for (const x of [-1, 1]) { b.rgb('#a01010').box(x * W * .38, body[1][1] - .28, -L / 2 - .005, .36, .14, .04); b.rgb('#e8eef2').box(x * W * .37, .6, L / 2 - .1, .36, .12, .1); }
  return b.build();
}

const PEAU = ['#4a2f20', '#5b3a27'];
/** tenue : boubou (homme, calotte), femme (robe et foulard), marcheur (pantalon), sport (short). Le tissu vient de l'instance. */
function person(tenue) {
  const b = new Builder(70), robe = tenue === 'boubou' || tenue === 'femme', skin = PEAU[tenue === 'femme' || tenue === 'sport' ? 1 : 0];
  if (robe) { b.cloth(0, .07, 0, tenue === 'femme' ? .46 : .52, 1.38, .34, tenue === 'femme' ? .74 : .82); b.as('solid').rgb('#2b1d15').box(0, 0, .04, .3, .07, .26); }
  else for (const x of [-1, 1]) { b.as('limb', 0, x).rgb(tenue === 'sport' ? '#23262b' : '#3a4256').box(x * .1, tenue === 'sport' ? .42 : 0, 0, .16, tenue === 'sport' ? .44 : .86, .19); if (tenue === 'sport') b.rgb(skin).box(x * .1, 0, 0, .11, .42, .13); }
  if (!robe) b.cloth(0, .84, 0, .36, .6, .22, 1.14);
  for (const x of [-1, 1]) { b.as('limb', 0, -x * .7).rgb(skin).box(x * (robe ? .3 : .27), .8, 0, .1, .6, .12); if (tenue === 'boubou') b.cloth(x * .29, .9, 0, .17, .5, .26, .55); }
  b.as('solid').rgb(skin).box(0, 1.42, 0, .11, .1, .11); b.ball(0, 1.62, .01, .115, .15, 'plain', 1);
  if (tenue === 'femme') b.cloth(0, 1.63, -.035, .25, .19, .26, .92); else if (tenue === 'boubou') b.rgb('#ece8dc').box(0, 1.69, 0, .2, .1, .21, .9); else b.rgb('#14100e').ball(0, 1.67, -.02, .13, .13, 'plain', 0);
  return b.build();
}
/** Figure immobile intégrée à un modèle (vendeuse, client assis). */
function figure(b, x, y, z, hex) { b.as('solid').rgb(hex).box(x, y, z, .4, .72, .28, .8); b.rgb(PEAU[0]).box(x, y + .7, z, .18, .24, .2, .9); b.rgb(hex).box(x, y + .88, z, .22, .12, .23); }
function mouton() {
  const b = new Builder(71).rgb('#e4ddcd'); b.ball(0, .62, 0, .27, .27, 'plain', 1); b.ball(0, .62, .22, .23, .24, 'plain', 0); b.ball(0, .62, -.25, .24, .25, 'plain', 0);
  b.rgb('#3a2a20').box(0, .72, .5, .15, .2, .24, .8); for (const x of [-1, 1]) { b.box(x * .13, .82, .44, .12, .05, .06); for (const z of [-.24, .24]) b.box(x * .13, 0, z, .06, .45, .06); }
  return b.build();
}

/** Bench with a bin beside it. */
function bench() {
  const b = new Builder(80).rgb('#9a6a3d'); for (let i = 0; i < 4; i++) b.box(-.2 + i * .14, .43, 0, .11, .04, 1.8); for (let i = 0; i < 3; i++) b.box(-.3, .56 + i * .14, 0, .04, .1, 1.8);
  b.rgb('#4b5054'); for (const z of [-.75, .75]) b.box(0, 0, z, .5, .43, .07);
  b.rgb('#3c7a48').box(.1, 0, 1.6, .42, .85, .42); b.rgb('#26292b').box(.1, .85, 1.6, .46, .1, .46); return b.build();
}
function planter() {
  const b = new Builder(81).rgb('#d8cdb8'), r = b.r; b.box(0, 0, 0, 1.3, .6, 1.3, 1.12); b.as('leaf', .6).rgb('#ffffff');
  for (let i = 0; i < 12; i++) { const x = Math.cos(i * 2.4), z = Math.sin(i * 2.4); b.card([x * .42, .85 + r() * .35, z * .42], [x, .6, z], unit(x * .5, .85, z * .5), .85, i % 3 ? 'leaf' : 'bloom', .95, .04); }
  return b.build();
}
/** Abribus simple : un toit, des poteaux, un banc. */
function shelter() {
  const b = new Builder(82).rgb('#3f6f95'); for (const x of [-.8, .7]) for (const z of [-2.1, 2.1]) b.box(x, 0, z, .09, 2.5, .09); b.rgb('#c9c4b6').box(0, 2.5, 0, 2.2, .14, 5.2); b.rgb('#d8d2c2').box(-.8, .3, 0, .06, 1.9, 4.2); b.rgb('#8a5f3a').box(-.45, .44, 0, .45, .07, 3.6); b.rgb('#5a5d60'); for (const z of [-1.5, 1.5]) b.box(-.45, 0, z, .3, .44, .08);
  return b.build();
}
/** Kiosque en tôle peinte avec auvent et comptoir. Ouvert vers +x. */
function kiosk() {
  const b = new Builder(83); b.cloth(0, .1, 0, 2, 2.2, 2.6); b.as('solid').rgb('#8d8a82').box(0, 2.3, 0, 2.3, .1, 2.9); b.box(0, 0, 0, 2.1, .1, 2.7);
  b.rgb('#17130f').box(.99, 1.05, 0, .06, .95, 2.1); b.rgb('#b98a55').box(1.18, .95, 0, .42, .08, 2.3);
  const C = ['#c8412f', '#e8b32f', '#2a7d55', '#e9e4d6', '#2662a3']; for (let i = 0; i < 8; i++) b.rgb(C[i % 5]).box(1.05, i & 1 ? 1.03 : 1.55, -.9 + i * .25, .1, .22, .16);
  b.as('cloth'); b.col = [1, 1, 1]; const y = 2.25, q = [[1, y, 1.35, .1], [1, y, -1.35, .9], [2.15, y - .4, -1.35, .9], [2.15, y - .4, 1.35, .1]]; b.quad(...q.map(([X, Y, Z, u], k) => b.v([X, Y, Z], unit(.3, 1, 0), 'pagne', u / 6, (k > 1 ? .9 : .1) / 2)));
  b.as('solid', 1.4).rgb('#ffdca0').box(1.02, 1.93, 0, .05, .07, 1.6); return b.build();
}
/** Étal de fruits sous un parasol, vendeuse assise derrière. */
function stall() {
  const b = new Builder(84).rgb('#9a7147'); b.box(0, .55, 0, .95, .06, 1.8); for (const x of [-.4, .4]) for (const z of [-.8, .8]) b.box(x, 0, z, .06, .55, .06);
  const C = ['#e88a1c', '#e9b52c', '#5f8f2c', '#c23a2c']; for (let p = 0; p < 4; p++) for (let i = 0; i < 4; i++) b.rgb(C[p]).ball((i === 3 ? 0 : Math.cos(i * 2.1) * .12), i === 3 ? .8 : .68, -.66 + p * .44 + (i === 3 ? 0 : Math.sin(i * 2.1) * .12), .1, .1, 'plain', 0);
  b.rgb('#d8d2c2').box(0, 0, 0, .05, 2.2, .05); b.parasol(0, 2.05, 0, 1.45, .45); figure(b, -.85, .35, .3, '#2f7f8a'); b.rgb('#5b3d28').box(-.85, 0, .3, .4, .35, .4); return b.build();
}
/** Table et trois chaises en plastique sous parasol. */
function cafe() {
  const b = new Builder(85).rgb('#e9e6dc'); b.tube([[0, .7, 0, .48], [0, .74, 0, .48], [0, .745, 0, .01]], 8); b.rgb('#8d8a82').box(0, 0, 0, .07, .7, .07);
  for (let k = 0; k < 3; k++) { const x = k === 2 ? 0 : k ? .95 : -.95, z = k === 2 ? .95 : 0, sx = Math.sign(x), sz = Math.sign(z); b.rgb(k === 1 ? '#2662a3' : '#eeebe2'); b.box(x, .4, z, .44, .05, .44); b.box(x + sx * .2, .45, z + sz * .2, sx ? .05 : .44, .42, sz ? .05 : .44); for (const [p, q] of [[-.18, -.18], [.18, .18], [-.18, .18], [.18, -.18]]) b.box(x + p, 0, z + q, .04, .4, .04); }
  figure(b, -.92, .45, 0, '#e3dccb'); b.rgb('#d8d2c2').box(0, .74, 0, .045, 1.5, .045); b.parasol(0, 2.1, 0, 1.5, .42); return b.build();
}
/** Agrès de la Corniche : portique de tractions, barres parallèles, banc à abdominaux. */
function gym() {
  const b = new Builder(86).rgb('#2662a3'); for (const [x, h] of [[-2.4, 2.5], [-1, 2.5], [.4, 2.1]]) b.box(x, 0, 0, .1, h, .1); b.rgb('#e8b32f'); b.box(-1.7, 2.42, 0, 1.4, .06, .06); b.box(-.3, 2.02, 0, 1.4, .06, .06);
  b.rgb('#2662a3'); for (const x of [1.6, 3]) for (const z of [-.3, .3]) b.box(x, 0, z, .07, 1.25, .07); b.rgb('#e8b32f'); for (const z of [-.3, .3]) b.box(2.3, 1.22, z, 1.8, .06, .06);
  b.rgb('#c23a2c').box(-1.4, .5, 1.9, 1.7, .07, .4); b.rgb('#5a5d60'); for (const x of [-2.1, -.7]) b.box(x, 0, 1.9, .07, .5, .36); return b.build();
}

/** Pirogue : longue, étroite, proue et poupe relevées, bandeau peint (tissu de l'instance), pêcheurs à bord. */
function pirogue(crew) {
  const b = new Builder(91), n = 10, L = 13, S = [];
  for (let j = 0; j <= n; j++) { const u = j / n, e = 2 * u - 1, w = .78 * Math.max(.03, 1 - Math.abs(e) ** 2.6), top = .62 + (e > 0 ? 1.75 * e ** 4 : .95 * e ** 4), low = -.28 + Math.abs(e) ** 3 * (e > 0 ? 1.35 : .85); S.push([(u - .5) * L, w, top, low]); }
  for (const sg of [-1, 1]) for (let j = 0; j < n; j++) {
    const [z0, w0, t0, l0] = S[j], [z1, w1, t1, l1] = S[j + 1], m0 = l0 + (t0 - l0) * .5, m1 = l1 + (t1 - l1) * .5, N = unit(sg, .1, (w0 - w1) * .7);
    b.as('solid').rgb(j & 1 ? '#e9e4d4' : '#e2dcc9').face(N, [sg * w0 * .5, l0, z0], [sg * w1 * .5, l1, z1], [sg * w1 * .92, m1, z1], [sg * w0 * .92, m0, z0]);
    b.as('cloth'); b.col = [1, 1, 1]; b.quad(...[[w0 * .92, m0, z0, .1, .8], [w1 * .92, m1, z1, .9, .8], [w1, t1, z1, .9, .3], [w0, t0, z0, .1, .3]].map(([w, y, z, u, v]) => b.v([sg * w, y, z], N, 'pagne', u / 6, v / 2)));
    b.as('solid').rgb('#6b4a30').face([-sg, .5, 0], [0, l0 + .22, z0], [0, l1 + .22, z1], [sg * w1 * .95, t1 - .03, z1], [sg * w0 * .95, t0 - .03, z0]);
  }
  b.rgb('#c9a24a'); for (const z of [-3.4, -1.7, 0, 1.7, 3.4]) b.box(0, .46, z, 1.36, .06, .24);
  if (crew) { figure(b, .1, .5, -3.4, '#c8412f'); figure(b, -.1, .5, .1, '#2662a3'); b.rgb('#3a3d40').box(0, .45, -5.2, .3, .75, .35); } else b.rgb('#3f7f9a').box(0, .5, 1.2, .9, .22, 1.8, .7);
  return b.build();
}
function bird() {
  const b = new Builder(96).rgb('#d8d8d6'), N = [0, 1, 0]; b.box(0, 0, 0, .1, .1, .5); b.as('wing');
  for (const x of [-1, 1]) b.quad(b.v([0, .06, .14], N, 'plain', .5, .5), b.v([0, .06, -.14], N, 'plain', .5, .5), b.v([x * .75, .06, -.2], N, 'plain', .5, .5, .5, 1), b.v([x * .75, .06, 0], N, 'plain', .5, .5, .5, 1)); return b.build();
}
const SHADE = { seed: 5, h: 2.6, crown: [3.3, 2.5], cards: 13, size: 1.75, tile: 'leaf', tint: '#ffffff', bark: '#cbb79c', core: true };
const ACACIA = { seed: 8, h: 2.5, crown: [3.9, 1.5], cards: 9, size: 1.8, tile: 'feather', tint: '#dcd9a8', bark: '#94816a' };
const FLAMBOYANT = { seed: 23, h: 2.9, crown: [4.3, 1.6], cards: 11, size: 1.8, tile: 'flame', tint: '#ffffff', bark: '#a8957c' };

/** Geometries: [near, further away?]. */
export const PROTOS = {
  date: () => [datePalm(0), datePalm(1)], coco: () => [coco(0), coco(1)], filao: () => [filao(0), filao(1)], baobab: () => [baobab(0), baobab(1)], shade: () => [broadTree(SHADE, 0), broadTree(SHADE, 1)], acacia: () => [broadTree(ACACIA, 0), broadTree(ACACIA, 1)], flamboyant: () => [broadTree(FLAMBOYANT, 0), broadTree(FLAMBOYANT, 1)],
  bougainvillea: () => [bougainvillea(0), bougainvillea(1)], shrub: () => [dryShrub()], hedge: () => [hedge()], rock: () => [rock()],
  lamp: () => [lamp(0), lamp(1)], sedan: () => [car(0)], suv: () => [car(1)], van: () => [car(2)], bench: () => [bench()], planter: () => [planter()], shelter: () => [shelter()],
  boubou: () => [person('boubou')], femme: () => [person('femme')], walker: () => [person('marcheur')], sport: () => [person('sport')], mouton: () => [mouton()],
  kiosk: () => [kiosk()], stall: () => [stall()], cafe: () => [cafe()], gym: () => [gym()], pirogue: () => [pirogue(false)], pecheurs: () => [pirogue(true)], bird: () => [bird()],
};
/** Trees also get a picture (impostor) for far away. FRAME: its width and height in metres at scale 1. */
export const TREES = ['date', 'coco', 'filao', 'baobab', 'shade', 'acacia', 'flamboyant'];
export const FRAME = { date: [8.4, 9.8], coco: [10.8, 12], filao: [5.4, 13.6], baobab: [10.4, 9.4], shade: [8.6, 7.6], acacia: [10, 5.8], flamboyant: [11, 6.4] };

export function createPlantMaterials(ctx) {
  const { uniforms: U, renderer } = ctx, map = atlas(), uLamps = { value: 0 };
  map.premultiplyAlpha = true;                       // cut-out borders keep their colour in the mip levels
  // Alpha grows with the mip level, or far leaves would vanish. rgb is divided by alpha because the texture is premultiplied.
  const sample = (tex, uv, w, h) => `vec4 tx = texture2D(${tex}, ${uv}); vec2 dx = dFdx(${uv}) * vec2(${w}., ${h}.), dy = dFdy(${uv}) * vec2(${w}., ${h}.);
    diffuseColor.rgb *= tx.rgb / max(tx.a, .02); diffuseColor.a = min(1., tx.a * (1. + max(0., .5 * log2(max(dot(dx, dx), dot(dy, dy)))) * .33));`;
  const NORMAL = 'float faceDirection = 1.; vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;';
  // leaves let the sun through
  const LEAF = 'diffuseColor.rgb * vec3(.75, 1.1, .3) * uSunColor * (.014 + .04 * pow(max(dot(-normalize(vViewPosition), normalize((viewMatrix * vec4(uSunDir, 0.)).xyz)), 0.), 3.))';
  const END = '#include <dithering_fragment>\ngl_FragColor.a = 1.;';

  const material = new THREE.MeshStandardMaterial({ map, alphaTest: .42, side: THREE.DoubleSide, vertexColors: true, roughness: .78 });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: U.uTime, uSunDir: U.uSunDir, uSunColor: U.uSunColor, uWet: U.uWet, uLamps });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 aS; attribute vec4 aI; uniform float uTime; varying vec4 vS;      // aI: phase, night glow, cloth cell, moves (.5 exercises on the spot, 1 walks, 2 runs)
      float demiTour(float w) { w = w < .02 ? w + 1. : w; return 3.14159 * (smoothstep(.48, .52, w) + smoothstep(.98, 1.02, w)); }`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif (aI.w > .7 && !(aS.z > 3.5 && aS.z < 4.5)) { float th = demiTour(fract(aI.x + uTime * mix(1.3, 3., step(1.5, aI.w)) / 32.)); objectNormal.xz = vec2(objectNormal.x * cos(th) + objectNormal.z * sin(th), objectNormal.z * cos(th) - objectNormal.x * sin(th)); }')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nif (aS.z > 4.5) vMapUv += vec2(mod(aI.z, 6.), -floor(aI.z / 6.)) * .125;')
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
        vS = vec4(aS.y, aS.z, aI.y, position.y);
        float ph = aI.x * 6.283;
        if (aS.z > 3.5 && aS.z < 4.5) transformed.y += sin(uTime * 9. + ph) * .4 * aS.x;
        else if (aI.w > .7) {                                                            // marche 16 m, se retourne, revient
          float run = step(1.5, aI.w), w = fract(aI.x + uTime * mix(1.3, 3., run) / 32.), th = demiTour(w);
          if (aS.z > 2.5 && aS.z < 3.5) transformed.z += sin(uTime * mix(6.5, 11., run) + ph) * aS.x * mix(.35, .6, run) * abs(position.y - (position.y < .85 ? .84 : 1.4));
          transformed.y += run * abs(sin(uTime * 11. + ph)) * .07;
          transformed.xz = vec2(transformed.x * cos(th) + transformed.z * sin(th), transformed.z * cos(th) - transformed.x * sin(th)); transformed.z += (.5 - abs(w * 2. - 1.)) * 16.;
        } else if (aI.w > .3) {                                                          // sur place : sauts et bras levés, en cadence
          float g = sin(uTime * 5.2 + floor(aI.x * 3.) * 2.); transformed.y += max(0., g) * .16;
          if (aS.z > 2.5 && aS.z < 3.5) { if (position.y < .85) transformed.x += aS.x * max(0., g) * .22 * (.84 - position.y); else if (g > 0.) { transformed.y = mix(transformed.y, 2.85 - transformed.y, g); transformed.x -= sign(aS.x) * g * .16; } }
        } else if (aS.z < 1.5) { float g = sin(uTime * 1.7 + ph) + .5 * sin(uTime * 3.9 + ph * 2. + position.x); transformed += aS.x * vec3(g * .32, sin(uTime * 2.9 + position.z * 2. + ph) * .16, cos(uTime * 1.3 + ph) * .22); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunDir, uSunColor; uniform float uWet, uLamps; varying vec4 vS;')
      .replace('#include <map_fragment>', sample('map', 'vMapUv', AT, AT))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vS.y > 1.5 && vS.y < 2.5 ? .28 : mix(roughness, .5, uWet);')
      .replace('#include <normal_fragment_begin>', NORMAL)
      // un peu de lumière de rue sur les feuillages ; glow > 1 is a light source
      .replace('#include <emissivemap_fragment>', `if (vS.y > .5 && vS.y < 1.5) totalEmissiveRadiance += ${LEAF};
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .74, .42) * uLamps * vS.x * (vS.x > 1. ? 1. : vS.z * .7 * exp(-max(vS.w - 1., 0.) * .09));`)
      .replace('#include <dithering_fragment>', END);
  };

  /** Photographs the near trees once; the pictures stand in for them far away. */
  function shoot(protos) {
    const W = 256, H = 512, rt = new THREE.WebGLRenderTarget(W * TREES.length, H, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const flat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: map } }, vertexShader: 'attribute vec3 color; varying vec3 vC, vN; varying vec2 vU; void main() { vC = color; vN = normal; vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vC, vN; varying vec2 vU; void main() { vec4 t = texture2D(map, vU); if (t.a < .4) discard; gl_FragColor = vec4(vC * t.rgb / t.a * (.72 + .4 * max(normalize(vN).y, 0.)), 1.); }' });
    const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(), target = renderer.getRenderTarget(), alpha = renderer.getClearAlpha(), color = renderer.getClearColor(new THREE.Color()), auto = renderer.autoClear;
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.autoClear = false; rt.scissorTest = true;
    TREES.forEach((t, k) => {
      const [w, h] = FRAME[t], mesh = new THREE.Mesh(protos[t][0], flat); scene.add(mesh);
      Object.assign(cam, { left: -w / 2, right: w / 2, bottom: 0, top: h, near: 0, far: 60 }); cam.position.z = 30; cam.updateProjectionMatrix();
      rt.viewport.set(k * W, 0, W, H); rt.scissor.set(k * W, 0, W, H); renderer.setRenderTarget(rt); renderer.render(scene, cam); scene.remove(mesh);
    });
    renderer.setRenderTarget(target); renderer.setClearColor(color, alpha); renderer.autoClear = auto; flat.dispose();
    return rt.texture;
  }
  /** Material for one upright quad per tree that turns to the camera. aI: tree index, night glow. */
  function impostor(protos) {
    const uTex = { value: shoot(protos) }, m = new THREE.MeshStandardMaterial({ roughness: 1, alphaTest: .4, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTex, uSunDir: U.uSunDir, uSunColor: U.uSunColor, uLamps });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aI; varying vec4 vS; varying vec2 vQ;')
        .replace('#include <beginnormal_vertex>', 'vec2 cd = normalize(cameraPosition.xz - (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xz); vec3 side = vec3(cd.y, 0., -cd.x);\nvec3 objectNormal = normalize(side * (uv.x * 1.6 - .8) + vec3(cd.x, .1 + uv.y * .7, cd.y) * .8);')
        .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * objectNormal;')
        .replace('#include <begin_vertex>', 'vS = aI; vQ = uv; vec3 transformed = vec3(0., position.y, 0.);')
        .replace('#include <project_vertex>', 'vec4 mvPosition = instanceMatrix * vec4(transformed, 1.); mvPosition.xyz += side * position.x * length(instanceMatrix[0].xyz); mvPosition = modelViewMatrix * mvPosition; gl_Position = projectionMatrix * mvPosition;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uTex; uniform vec3 uSunDir, uSunColor; uniform float uLamps; varying vec4 vS; varying vec2 vQ;')
        .replace('#include <map_fragment>', `vec2 tu = vec2((vS.x + clamp(vQ.x, .01, .99)) / ${TREES.length}., vQ.y); ${sample('uTex', 'tu', 256 * TREES.length, 512)}`)
        .replace('#include <normal_fragment_begin>', NORMAL)
        .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += ${LEAF} + diffuseColor.rgb * vec3(1., .74, .42) * uLamps * vS.y * .22;`)
        .replace('#include <dithering_fragment>', END);
    };
    return m;
  }
  return { material, impostor, uLamps };
}
