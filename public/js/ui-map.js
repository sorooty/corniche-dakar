// La carte de la presqu'île : mer bleue, terre encre, la Corniche en jaune, les quartiers à choisir, la voiture.
import { clamp } from './core.js';
import { layoutLabels } from './ui-labels.js';

export const FONT = '"Poppins","Century Gothic","Avenir Next","Segoe UI",system-ui,sans-serif';
export const MONO = '"JetBrains Mono","Cascadia Mono","SF Mono",ui-monospace,Menlo,Consolas,monospace';
export const C = { encre: '#0f1222', mer: '#2f5ff5', terre: '#151827', bati: '#343a56', vert: '#25453d', jaune: '#ffd23f', clair: '#9cb2ff' };

/** Trace une liste plate [x,z,x,z…] dans un chemin de canvas. */
export function trace(g, p, close) {
  for (let i = 0; i < p.length; i += 2) i ? g.lineTo(p[i], p[i + 1]) : g.moveTo(p[0], p[1]);
  if (close) g.closePath();
}
export function traceLand(g, map) {
  for (const c of map.coast) trace(g, c, true);
}

export function createMap(canvas, ctx, onPick) {
  const { route, data } = ctx, D = route.districts, L = route.length, g = canvas.getContext('2d');
  const base = document.createElement('canvas');
  let W = 0, H = 0, dpr = 1, k = 1, ox = 0, oy = 0, fs = 13, road = [], ticks = [], labels = [], sights = [], hover = -1, view = null;
  const X = (x) => ox + x * k, Y = (z) => oy + z * k;
  const f = {};
  const onScreen = (s) => { route.at(s, f); return { x: X(f.x), y: Y(f.z), nx: f.nx, ny: f.nz }; };
  const stroke = (c, a, b, w, color) => {
    if (b - a < 5) return;
    c.beginPath();
    for (let s = a; s < b; s += 60) { route.at(s, f); c.lineTo(X(f.x), Y(f.z)); }
    route.at(b, f); c.lineTo(X(f.x), Y(f.z));
    c.lineWidth = w; c.strokeStyle = color; c.stroke();
  };
  const font = (weight = 600, size = fs) => `${weight} ${size}px ${FONT}`;
  /** Le milieu de chaque quartier : c'est là que se trouve son nom. */
  const middle = (i) => (D[i].s + (D[i + 1]?.s ?? L)) / 2;

  /** pad : place gardée libre autour du tracé, pour les noms. */
  function resize(w, h, pad, fontPx) {
    if (!w || !h) return;
    W = w; H = h; fs = fontPx; dpr = Math.min(devicePixelRatio || 1, 2);
    const { x, z } = route, x0 = Math.min(...x), x1 = Math.max(...x), z0 = Math.min(...z), z1 = Math.max(...z);
    k = Math.min((w - pad.l - pad.r) / (x1 - x0), (h - pad.t - pad.b) / (z1 - z0));
    ox = pad.l + (w - pad.l - pad.r - (x1 - x0) * k) / 2 - x0 * k;
    oy = pad.t + (h - pad.t - pad.b - (z1 - z0) * k) / 2 - z0 * k;
    for (const c of [canvas, base]) { c.width = W * dpr; c.height = H * dpr; }
    road = []; for (let s = 0; s <= L; s += 60) road.push(onScreen(s));
    ticks = D.map((d, i) => onScreen(middle(i))); sights = route.sights.filter((q) => Math.abs(q.d) < 500).map((q) => ({ x: X(q.x), y: Y(q.z) }));
    drawBase();
  }

  function drawBase() {
    const c = base.getContext('2d');
    const world = () => c.setTransform(k * dpr, 0, 0, k * dpr, ox * dpr, oy * dpr), flat = () => c.setTransform(dpr, 0, 0, dpr, 0, 0);
    flat(); c.fillStyle = C.mer; c.fillRect(0, 0, W, H);
    // Petites vagues en quinconce, les mêmes que sur l'écran de chargement.
    c.strokeStyle = '#6f90fb'; c.lineWidth = 1.5; c.lineCap = 'round'; c.beginPath();
    for (let j = 0, y = 12; y < H; y += 26, j++) for (let x = j % 2 ? 30 : 6; x < W; x += 48) { c.moveTo(x, y); c.quadraticCurveTo(x + 5, y - 6, x + 10, y); c.quadraticCurveTo(x + 15, y + 6, x + 20, y); }
    c.stroke();
    world(); c.beginPath(); traceLand(c, data.map); for (const p of data.map.islands) trace(c, p, true);
    c.lineJoin = 'round'; c.lineWidth = 8 / k; c.strokeStyle = C.mer; c.stroke();              // les vagues s'arrêtent avant la côte
    c.fillStyle = C.terre; c.fill('nonzero'); c.lineWidth = 1.5 / k; c.strokeStyle = '#fff'; c.stroke();
    c.beginPath(); for (const w of data.env.roads) if (!w.k.startsWith('secondary')) trace(c, w.p); c.lineWidth = 1 / k; c.strokeStyle = '#3a4060'; c.stroke();
    flat(); c.textBaseline = 'middle'; c.lineJoin = 'round';
    const avoid = [];
    // Échelle, dans un coin de mer.
    const bar = 1000 * k, bx = fs * 1.2, by = H - fs * 1.2;
    c.fillStyle = '#fff'; c.fillRect(bx, by - 3, bar / 2, 5); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.strokeRect(bx + 0.5, by - 2.5, bar, 4);
    c.font = `500 ${fs * 0.9}px ${MONO}`; c.textAlign = 'left'; c.fillText('1 km', bx, by - fs);
    avoid.push({ x: bx, y: by - fs * 1.8, w: Math.max(bar, fs * 3), h: fs * 2.2 });
    c.font = font();
    const items = ticks.map((t, i) => ({ ...t, w: c.measureText(D[i].name).width + 2, h: fs * 1.2 }));
    labels = layoutLabels(items, road, { x: 5, y: 5, w: W - 10, h: H - 10 }, avoid);
  }

  const diamond = (x, y, r) => { g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); };
  /** v: {from, to, car: s, dir, pick: numéro du quartier}. from…car = déjà parcouru, car…to = à parcourir. */
  function draw(v = view) {
    view = v; if (!v || !W) return;
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(base, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.lineCap = g.lineJoin = 'round';
    const w = clamp(fs * 0.42, 4, 8), seg = (a, b, ww, col) => stroke(g, Math.min(a, b), Math.max(a, b), ww, col);
    stroke(g, 0, L, w + 5, C.encre); stroke(g, 0, L, w * 0.5, '#fff');
    seg(v.from, v.car, w, C.clair); seg(v.car, v.to, w, C.jaune);
    for (const m of sights) { diamond(m.x, m.y, fs * 0.32); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = C.encre; g.stroke(); }
    ticks.forEach((t, i) => {
      const b = labels[i], on = i === hover || i === v.pick;
      if (!b) return;
      g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(t.x, t.y); g.lineTo(b.px, b.py); g.stroke();
      g.font = font(); g.textAlign = 'left'; g.textBaseline = 'middle';
      if (on) { g.fillStyle = i === hover ? C.jaune : '#fff'; g.fillRect(b.x - fs * 0.45, b.y - fs * 0.25, b.w + fs * 0.9, b.h + fs * 0.5); g.fillStyle = C.encre; }
      else { g.lineWidth = fs * 0.32; g.strokeStyle = C.encre; g.strokeText(D[i].name, b.x + 1, b.y + b.h / 2); g.fillStyle = '#fff'; }
      g.fillText(D[i].name, b.x + 1, b.y + b.h / 2);
    });
    route.at(v.car, f); g.save(); g.translate(X(f.x), Y(f.z)); g.rotate(Math.atan2(f.tz * v.dir, f.tx * v.dir));
    const a = fs * 0.95; g.beginPath(); g.moveTo(a, 0); g.lineTo(-a * 0.75, a * 0.72); g.lineTo(-a * 0.35, 0); g.lineTo(-a * 0.75, -a * 0.72); g.closePath();
    g.lineWidth = 5; g.strokeStyle = C.encre; g.stroke(); g.fillStyle = '#fff'; g.fill(); g.restore();
  }

  const find = (e) => {
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const inBox = labels.findIndex((b) => b && x > b.x - 6 && x < b.x + b.w + 6 && y > b.y - 6 && y < b.y + b.h + 6);
    if (inBox >= 0) return inBox;
    let best = -1, bd = 26 ** 2;
    ticks.forEach((t, i) => { const q = (t.x - x) ** 2 + (t.y - y) ** 2; if (q < bd) { bd = q; best = i; } });
    return best;
  };
  const setHover = (i) => { if (i !== hover) { hover = i; canvas.style.cursor = i < 0 ? '' : 'pointer'; draw(); } };
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') setHover(find(e)); });
  canvas.addEventListener('pointerleave', () => setHover(-1));
  canvas.addEventListener('click', (e) => { const i = find(e); if (i >= 0) onPick(i); });
  return { resize, draw, spot: (i) => ({ ...ticks[i] }), labels: () => labels };
}
