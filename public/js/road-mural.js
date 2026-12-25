// Fresque des entrées de la tranchée de Soumbédioune : œuvre originale, dessinée ici, dans l'esprit des murs peints de Dakar.
// Une seule image : la mer (côté océan), le quai (côté ville), puis la frise en mosaïque du fronton. Lue par road-material.js.
import * as THREE from 'three';
import { rng } from './core.js';

/** Mètres : longueur et hauteur d'une scène, bas de la peinture, hauteur et longueur de la frise avant répétition, place de la signature. */
export const MURAL = { L: 30, H: 4.6, BASE: 0.3, FRISE: 2.1, TOUR: 19.2, SIGNE: [6.338, 8.873] };
const W = 2048, HT = 1024, SCENE = 400, BANDE = HT - 2 * SCENE;
const BLEU = '#2f5ff5', JAUNE = '#ffd23f', ENCRE = '#0f1222', CREME = '#f4e9d0', TERRE = '#c8502e', NUIT = '#17307f', TURQ = '#2aa79b', ROSE = '#e2738a', PEAU = '#4a2a1c', OCRE = '#e59a3c';

export function muralTexture(aniso) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = HT;
  const g = cv.getContext('2d'), r = rng(1940);
  const poly = (hex, ...p) => { g.fillStyle = hex; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
  const rond = (hex, x, y, a, b = a, t = 0) => { g.fillStyle = hex; g.beginPath(); g.ellipse(x, y, a, b, t, 0, 7); g.fill(); };
  const trait = (hex, w, ...p) => { g.strokeStyle = hex; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  const courbe = (hex, d) => { g.fillStyle = hex; g.fill(new Path2D(d)); };
  const soleil = (x, y, R, n, a, b) => { for (let k = 0; k < n; k++) { const t = (k / n) * Math.PI * 2, e = Math.PI / n * 0.62; poly(k % 2 ? b : a, [x + Math.cos(t - e) * R * 1.12, y + Math.sin(t - e) * R * 1.12], [x + Math.cos(t) * R * 1.75, y + Math.sin(t) * R * 1.75], [x + Math.cos(t + e) * R * 1.12, y + Math.sin(t + e) * R * 1.12]); } rond(a, x, y, R); rond(b, x, y, R * 0.68); rond(a, x, y, R * 0.4); };
  /** Drapeau du Sénégal : vert, jaune à l'étoile verte, rouge. */
  const drapeau = (x, y, w, h) => {
    g.fillStyle = CREME; g.fillRect(x - w / 2 - 0.07, y - h / 2 - 0.02, w + 0.14, h + 0.04);
    ['#00853f', '#fdef42', '#e31b23'].forEach((c, k) => { g.fillStyle = c; g.fillRect(x - w / 2 + (k * w) / 3, y - h / 2 + 0.05, w / 3 + 0.005, h - 0.1); });
    const R = w * 0.15; poly('#00853f', ...Array.from({ length: 10 }, (_, k) => { const t = Math.PI / 2 + (k * Math.PI) / 5, q = k % 2 ? R * 0.42 : R; return [x + Math.cos(t) * q, y + Math.sin(t) * q]; }));
  };
  /** Motifs des cars rapides : triangles, losanges, points, de x0 à x1. */
  const motifs = (x0, x1, y, h, cols) => { const n = Math.round((x1 - x0) / h), p = (x1 - x0) / n; for (let k = 0; k < n; k++) { const x = x0 + k * p, c = cols[k % cols.length], m = x + p / 2; if (k % 3 === 0) poly(c, [x + p * 0.06, y], [m, y + h], [x + p * 0.94, y]); else if (k % 3 === 1) poly(c, [m, y], [x + p * 0.94, y + h / 2], [m, y + h], [x + p * 0.06, y + h / 2]); else rond(c, m, y + h / 2, h * 0.36); } };
  /** Repère d'une scène : mètres, y vers le haut, x = 0 à l'entrée. */
  const scene = (top, fn) => { g.save(); g.beginPath(); g.rect(0, top, W, SCENE); g.clip(); g.setTransform(W / MURAL.L, 0, 0, -SCENE / MURAL.H, 0, top + SCENE); fn(); g.restore(); };
  const socle = (cols) => { g.fillStyle = ENCRE; g.fillRect(0, 0, MURAL.L, 0.62); motifs(0, MURAL.L, 0.1, 0.42, cols); g.fillStyle = JAUNE; g.fillRect(0, 0.6, MURAL.L, 0.07); };

  const pirogue = (x, y, l, coque, cols, rameurs) => {
    for (let k = 0; k < rameurs; k++) {
      const X = x - l * 0.3 + (k * l * 0.6) / Math.max(1, rameurs - 1), T = [TERRE, CREME, TURQ, JAUNE][k % 4];
      trait(OCRE, 0.07, [X + 0.42, y + 1.25], [X + 0.95, y - 0.35]); poly(T, [X - 0.24, y + 0.3], [X - 0.2, y + 1.12], [X + 0.2, y + 1.12], [X + 0.26, y + 0.3]);
      trait(PEAU, 0.12, [X + 0.12, y + 1.0], [X + 0.45, y + 0.95], [X + 0.6, y + 0.7]); rond(PEAU, X + 0.03, y + 1.32, 0.17, 0.2); poly(k % 2 ? JAUNE : ENCRE, [X - 0.17, y + 1.38], [X + 0.03, y + 1.62], [X + 0.23, y + 1.38]);
    }
    const a = x - l / 2, b = x + l / 2;
    courbe(coque, `M${a - 0.5} ${y + 1.0} Q${a + 0.5} ${y + 0.45} ${a + 1.4} ${y + 0.42} L${b - 1.4} ${y + 0.42} Q${b - 0.4} ${y + 0.5} ${b + 0.6} ${y + 1.25} Q${b - 0.2} ${y - 0.42} ${b - 1.5} ${y - 0.45} L${a + 1.4} ${y - 0.45} Q${a + 0.2} ${y - 0.35} ${a - 0.5} ${y + 1.0}Z`);
    motifs(a + 1.3, b - 1.3, y - 0.2, 0.42, cols); g.fillStyle = CREME; g.fillRect(a + 1.2, y + 0.29, l - 2.4, 0.07); rond(CREME, b - 0.75, y + 0.35, 0.15); rond(ENCRE, b - 0.72, y + 0.35, 0.07);
  };
  const poisson = (x, y, l, dir, a, b) => {
    g.save(); g.translate(x, y); g.scale(dir * l, l);
    poly(b, [-0.4, 0], [-0.68, 0.24], [-0.6, 0], [-0.68, -0.24]); poly(b, [-0.12, 0.14], [0.05, 0.36], [0.16, 0.14]); courbe(a, 'M.5 0 Q.2 .3 -.12 .2 Q-.35 .1 -.46 0 Q-.35 -.1 -.12 -.2 Q.2 -.3 .5 0Z');
    for (let k = 0; k < 4; k++) poly(b, [-0.3 + k * 0.13, 0], [-0.24 + k * 0.13, 0.09], [-0.18 + k * 0.13, 0], [-0.24 + k * 0.13, -0.09]);
    rond(CREME, 0.32, 0.05, 0.05); rond(ENCRE, 0.33, 0.05, 0.026); g.restore();
  };
  const vague = (y, amp, pas, hex, ph) => { g.fillStyle = hex; g.beginPath(); g.moveTo(0, 0); for (let x = 0; x <= MURAL.L + 0.1; x += 0.1) g.lineTo(x, y + amp * Math.abs(Math.sin((x / pas + ph) * Math.PI))); g.lineTo(MURAL.L, 0); g.closePath(); g.fill(); };
  const oiseau = (x, y, k, hex) => { courbe(hex, `M${x} ${y} Q${x - 0.3 * k} ${y + 0.42 * k} ${x - 0.85 * k} ${y + 0.3 * k} Q${x - 0.35 * k} ${y + 0.2 * k} ${x} ${y - 0.12 * k} Q${x + 0.35 * k} ${y + 0.2 * k} ${x + 0.85 * k} ${y + 0.3 * k} Q${x + 0.3 * k} ${y + 0.42 * k} ${x} ${y}Z`); };

  scene(0, () => {                                        // la mer
    g.fillStyle = OCRE; g.fillRect(0, 0, 30, 4.6); g.fillStyle = JAUNE; g.fillRect(0, 2.1, 30, 0.75); g.fillStyle = TERRE; g.fillRect(0, 3.95, 30, 0.65);
    soleil(4.2, 2.75, 0.95, 18, CREME, TERRE);
    for (const [x, y, k] of [[7.2, 3.55, 0.8], [16.9, 3.6, 0.75], [18.0, 3.2, 0.5], [25.2, 3.3, 0.6]]) oiseau(x, y, k, ENCRE);
    vague(1.95, 0.16, 1.5, TURQ, 0.2); vague(1.68, 0.18, 1.8, BLEU, 0.6);
    pirogue(11.8, 2.02, 8.6, CREME, [TERRE, BLEU, TURQ], 4); pirogue(21.6, 1.92, 6.6, TERRE, [JAUNE, CREME, NUIT], 3); pirogue(27.6, 1.8, 3.2, ROSE, [CREME, NUIT], 1);
    vague(1.42, 0.2, 2.1, BLEU, 0.1); vague(1.12, 0.2, 2.4, NUIT, 0.45);
    for (let x = 0.4; x < 30; x += 1.05) trait('#9fc0ff', 0.045, [x, 1.4 + 0.1 * Math.sin(x * 3)], [x + 0.25, 1.5 + 0.1 * Math.sin(x * 3)], [x + 0.5, 1.4 + 0.1 * Math.sin(x * 3)]);
    for (const [x, y, l, d, a, b] of [[2.2, 1.12, 1.7, 1, JAUNE, TERRE], [6.2, 1.05, 1.3, -1, ROSE, CREME], [9.4, 1.02, 1.2, 1, CREME, BLEU], [14.6, 1.05, 1.7, -1, OCRE, NUIT], [18.0, 1.0, 1.1, 1, TURQ, JAUNE], [22.4, 1.02, 1.5, 1, JAUNE, BLEU], [26.4, 1.02, 1.4, -1, CREME, TERRE]]) poisson(x, y, l, d, a, b);
    socle([JAUNE, CREME, TURQ, TERRE]);
  });

  const femme = (x, h, robe, orn, foulard, panier) => {
    g.save(); g.translate(x, 0.66); g.scale(h, h);
    courbe(robe, 'M-.13 .74 Q-.3 .4 -.27 0 L.27 0 Q.3 .4 .13 .74Z'); for (let k = 0; k < 3; k++) for (let i = 0; i < 4 - (k > 1); i++) poly(orn, [-0.2 + i * 0.13 + k * 0.012, 0.08 + k * 0.17], [-0.15 + i * 0.13 + k * 0.012, 0.15 + k * 0.17], [-0.1 + i * 0.13 + k * 0.012, 0.08 + k * 0.17], [-0.15 + i * 0.13 + k * 0.012, 0.01 + k * 0.17]);
    trait(PEAU, 0.05, [0.12, 0.7], [0.24, 0.86], [0.17, 1.04]); trait(PEAU, 0.05, [-0.12, 0.7], [-0.22, 0.52], [-0.14, 0.42]); trait(PEAU, 0.07, [0, 0.74], [0, 0.82]); rond(PEAU, 0, 0.88, 0.075, 0.095);
    courbe(foulard, 'M-.1 .92 Q-.12 1.04 0 1.03 Q.12 1.04 .1 .92 Q0 .98 -.1 .92Z');
    if (panier) { courbe(CREME, 'M-.25 1.13 L.25 1.13 L.16 1.02 L-.16 1.02Z'); trait(BLEU, 0.022, [-0.22, 1.09], [0.22, 1.09]); for (let k = 0; k < 4; k++) rond([TERRE, OCRE, JAUNE, TURQ][k], -0.15 + k * 0.1, 1.16, 0.065, 0.045); }
    g.restore();
  };
  const baobab = (x, k) => { courbe('#7a4326', `M${x - 0.75 * k} .6 Q${x - 0.45 * k} ${1.5 * k} ${x - 0.55 * k} ${2.3 * k} L${x + 0.55 * k} ${2.3 * k} Q${x + 0.45 * k} ${1.5 * k} ${x + 0.75 * k} .6Z`); for (const [a, b] of [[-1.5, 3.1], [-0.8, 3.5], [0, 3.6], [0.8, 3.45], [1.5, 3.05]]) { trait('#7a4326', 0.2 * k, [x + a * 0.25 * k, 2.2 * k], [x + a * 0.7 * k, 2.75 * k], [x + a * k, b * k]); rond(TURQ, x + a * k, b * k, 0.5 * k, 0.3 * k); rond('#1c7a70', x + a * k + 0.12, b * k - 0.06, 0.26 * k, 0.15 * k); } };
  const tambour = (x, h, a, b) => { poly(a, [x - 0.3, 0.66 + h], [x + 0.3, 0.66 + h], [x + 0.17, 0.66], [x - 0.17, 0.66]); for (let k = 0; k < 3; k++) trait(b, 0.05, [x - 0.27 + k * 0.18, 0.62 + h], [x - 0.12 + k * 0.12, 0.72]); rond(CREME, x, 0.66 + h, 0.32, 0.1); };

  scene(SCENE, () => {                                    // le quai
    g.fillStyle = BLEU; g.fillRect(0, 0, 30, 4.6); g.fillStyle = NUIT; g.fillRect(0, 3.95, 30, 0.65); g.fillStyle = TURQ; g.fillRect(0, 1.5, 30, 0.5); g.fillStyle = OCRE; g.fillRect(0, 0, 30, 1.55);
    for (let k = 0; k < 9; k++) { const x = 0.4 + k * 3.4, h = 0.7 + r() * 0.8, w = 1.5 + r() * 1.3; g.fillStyle = [CREME, ROSE, JAUNE, TERRE][k % 4]; g.fillRect(x, 1.45, w, h); g.fillStyle = NUIT; for (let i = 0.22; i < w - 0.3; i += 0.45) g.fillRect(x + i, 1.45 + h * 0.5, 0.2, 0.26); }
    soleil(14.4, 3.1, 0.62, 16, JAUNE, TERRE); baobab(8.6, 1.0); baobab(25.2, 0.78);
    femme(1.6, 2.7, TERRE, JAUNE, JAUNE, true); femme(3.7, 2.45, CREME, BLEU, TERRE, true); femme(5.6, 2.6, NUIT, ROSE, ROSE, true);
    for (let k = 0; k < 2; k++) { const x = 10.7 + k * 2.6; trait('#7a4326', 0.09, [x, 0.66], [x, 1.75]); trait('#7a4326', 0.09, [x + 2.1, 0.66], [x + 2.1, 1.75]); trait('#7a4326', 0.08, [x - 0.1, 1.72], [x + 2.2, 1.72]); for (let i = 0; i < 5; i++) { g.save(); g.translate(x + 0.22 + i * 0.41, 1.3); g.rotate(Math.PI / 2); poisson(0, 0, 0.72, 1, [CREME, TERRE, NUIT][(i + k) % 3], [BLEU, JAUNE, ROSE][(i + k) % 3]); g.restore(); } }
    femme(17.0, 2.3, JAUNE, TERRE, TERRE, false); tambour(18.2, 1.0, TERRE, CREME); tambour(19.0, 1.3, NUIT, JAUNE); tambour(19.8, 0.9, TURQ, CREME); femme(21.0, 2.3, ROSE, CREME, NUIT, false);
    femme(23.0, 2.0, TURQ, JAUNE, JAUNE, true); femme(27.6, 1.95, TERRE, CREME, JAUNE, true); femme(29.0, 1.85, NUIT, JAUNE, TERRE, true);
    socle([JAUNE, ROSE, CREME, BLEU]);
  });

  // La frise du fronton : elle boucle tous les MURAL.TOUR mètres.
  g.setTransform(W / MURAL.TOUR, 0, 0, -BANDE / MURAL.FRISE, 0, HT);
  const T = MURAL.TOUR, n = 8, p = T / n; g.fillStyle = BLEU; g.fillRect(0, 0, T, MURAL.FRISE);
  for (let k = 0; k < n; k++) {
    const m = (k + 0.5) * p;
    if (k === 3) drapeau(m, 1.05, 2.1, 1.4);           // au-dessus de la voie du joueur, dans les deux sens
    else if (k % 2) soleil(m, 1.05, 0.36, 12, JAUNE, TERRE);
    else { poly(CREME, [m - 1.05, 1.05], [m, 1.68], [m + 1.05, 1.05], [m, 0.42]); poly(TERRE, [m - 0.72, 1.05], [m, 1.48], [m + 0.72, 1.05], [m, 0.62]); poly(JAUNE, [m - 0.36, 1.05], [m, 1.27], [m + 0.36, 1.05], [m, 0.83]); }
  }
  for (const y of [0, 1.76]) { g.fillStyle = ENCRE; g.fillRect(0, y, T, 0.34); for (let k = 0; k < 48; k++) poly(k % 2 ? JAUNE : CREME, [k * 0.4 + 0.03, y + 0.05], [k * 0.4 + 0.2, y + 0.29], [k * 0.4 + 0.37, y + 0.05]); }

  const t = new THREE.CanvasTexture(cv);
  // La signature, au bas des murs. Refaite quand la police du jeu est arrivée.
  const signe = () => {
    const k = W / MURAL.L, [a, b] = MURAL.SIGNE, v = SCENE / MURAL.H;
    for (const top of [SCENE, 2 * SCENE]) {
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = ENCRE; g.fillRect(a * k, top - 0.58 * v, (b - a) * k, 0.58 * v);
      g.setTransform(k / v, 0, 0, 1, ((a + b) / 2) * k, top - 0.19 * v); g.font = `700 ${0.42 * v}px Poppins, sans-serif`; g.textAlign = 'center';
      const w = g.measureText('by Sensey').width; g.fillStyle = CREME; g.fillText('by Sensey', 0, 0); g.fillStyle = JAUNE; g.beginPath(); g.arc(w / 2 + 0.07 * v, -0.04 * v, 0.045 * v, 0, 7); g.fill();
    }
    t.needsUpdate = true;
  };
  signe(); document.fonts?.load('700 32px Poppins').then(signe, () => {});
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = aniso;
  return t;
}
