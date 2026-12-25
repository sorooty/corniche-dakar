// Peintures du garage : panneaux du car rapide, décorations du taxi, plaques et cadrans. Tout est dessiné ici, à la première voiture qui en a besoin.
import { canvasTexture, rng } from './core.js';

const S = 2048;
/** Zones en pixels [x, y, l, h]. Le coin en haut à gauche reste blanc : c'est la couleur des pièces sans dessin. */
export const DESSIN = {
  flancG: [0, 40, 2048, 330], flancD: [0, 380, 2048, 330], friseG: [0, 720, 2048, 130], friseD: [0, 860, 2048, 130], fronton: [0, 1000, 1000, 150], capot: [1010, 1000, 700, 300], joue: [1720, 1000, 328, 300],
  porte: [0, 1160, 330, 660], porteB: [340, 1160, 330, 660], dos: [680, 1310, 330, 510], linteau: [0, 1830, 1000, 130], plaque: [1010, 1960, 416, 88], taxi: [1440, 1960, 340, 88],
  damier: [1010, 1310, 1038, 64], ruban: [1010, 1384, 1038, 110], devise: [1010, 1504, 760, 120], motif: [1010, 1634, 300, 300], tissu: [1320, 1634, 300, 300], ecran: [1630, 1634, 410, 220], bois: [1780, 1504, 260, 120], radio: [1630, 1864, 410, 90], numero: [680, 1966, 78, 78], carte: [340, 1970, 144, 78], rouille: [500, 1965, 160, 80],
};
const B = { nuit: '#123a86', bleu: '#1d56b8', ciel: '#48a7e0', jaune: '#f7c518', orange: '#ef7a1a', rouge: '#d3271f', vert: '#1c8a45', blanc: '#fbf6e6', noir: '#17171a', rose: '#e8618c' };
const TRICOLORE = [B.vert, B.jaune, B.rouge], SERIF = 'Georgia,"DejaVu Serif","Times New Roman",serif';

export function peindre() {
  return canvasTexture(S, S, (g) => {
    const R = rng(74), bouge = (k) => (R() - 0.5) * 2 * k;
    g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineCap = 'round';
    const fond = ([x, y, l, h], c) => { g.fillStyle = c; g.fillRect(x, y, l, h); };
    const dans = (z, f) => { g.save(); g.beginPath(); g.rect(...z); g.clip(); g.translate(z[0], z[1]); f(z[2], z[3]); g.restore(); };
    const rond = (x, y, r, c, ry = r, a = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, ry, a, 0, 7); g.fill(); };
    const forme = (P, c, trait, l = 4) => { g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); if (c) { g.fillStyle = c; g.fill(); } if (trait) { g.strokeStyle = trait; g.lineWidth = l; g.stroke(); } };
    /** Lettres peintes : ombre portée, contour, corps, reflet ; chaque lettre bouge un peu. */
    const lettres = (t, x, y, px, corps, contour, ombre, max) => {
      g.save(); g.font = `italic 700 ${px}px ${SERIF}`; let L = g.measureText(t).width, k = max && L > max ? max / L : 1; g.translate(x - (L * k) / 2, y); g.scale(k, 1); g.textAlign = 'left'; let u = 0;
      const pos = [...t].map((c) => { const p = [c, u, bouge(px * 0.018), bouge(0.02)]; u += g.measureText(c).width; return p; });
      for (const [dx, dy, col, trait] of [[px * 0.07, px * 0.07, ombre, px * 0.14], [0, 0, contour, px * 0.14], [0, 0, corps, 0]]) for (const [c, a, dyL, rot] of pos) {
        g.save(); g.translate(a + dx, dyL + dy); g.rotate(rot); if (trait) { g.strokeStyle = col; g.lineWidth = trait; g.strokeText(c, 0, 0); } g.fillStyle = col; g.fillText(c, 0, 0); g.restore(); }
      g.restore();
    };
    const fleur = (x, y, r, petale, coeur, n = 8, feuilles = true) => {
      if (feuilles) for (const s of [-1, 1]) { g.save(); g.translate(x, y); g.rotate(s * 0.5); g.fillStyle = B.vert; g.beginPath(); g.moveTo(0, r * 0.4); g.quadraticCurveTo(s * r * 1.1, r * 0.9, s * r * 0.5, r * 1.75); g.quadraticCurveTo(-s * r * 0.1, r * 1.1, 0, r * 0.4); g.fill(); g.restore(); }
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + bouge(0.06); rond(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.42, petale, r * 0.25, a); g.strokeStyle = '#0002'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.3); g.lineTo(x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.85); g.stroke(); }
      rond(x, y, r * 0.32, coeur); rond(x - r * 0.08, y - r * 0.08, r * 0.13, B.blanc);
    };
    const oeil = (x, y, l, iris) => {
      const contour = (k) => { g.beginPath(); g.moveTo(x - l * k, y + l * 0.05); g.quadraticCurveTo(x, y - l * 0.95 * k, x + l * k, y - l * 0.02); g.quadraticCurveTo(x, y + l * 0.72 * k, x - l * k, y + l * 0.05); };
      contour(1.12); g.fillStyle = B.noir; g.fill(); contour(0.95); g.fillStyle = B.blanc; g.fill(); g.save(); g.clip(); rond(x, y - l * 0.06, l * 0.4, iris); rond(x, y - l * 0.06, l * 0.2, B.noir); g.restore(); rond(x + l * 0.13, y - l * 0.2, l * 0.09, B.blanc);
      g.strokeStyle = B.noir; g.lineWidth = l * 0.07; for (let i = 0; i < 6; i++) { const a = -Math.PI * (0.2 + i * 0.12); g.beginPath(); g.moveTo(x + Math.cos(a) * l * 0.9, y + Math.sin(a) * l * 0.62); g.lineTo(x + Math.cos(a) * l * 1.18, y + Math.sin(a) * l * 0.95); g.stroke(); }
    };
    const etoile = (x, y, r, c, n = 5, k = 0.42, a0 = -Math.PI / 2) => forme(Array.from({ length: n * 2 }, (_, i) => { const a = a0 + (i / (n * 2)) * Math.PI * 2, q = i % 2 ? r * k : r; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; }), c);
    const losanges = (x, y, l, h, n, cols) => { const p = l / n; for (let i = 0; i < n; i++) { const X = x + i * p; for (const [k, c] of [[1, cols[i % cols.length]], [0.55, B.blanc], [0.28, cols[(i + 1) % cols.length]]]) forme([[X + p / 2 - (p / 2) * k, y + h / 2], [X + p / 2, y + h / 2 - (h / 2) * k], [X + p / 2 + (p / 2) * k, y + h / 2], [X + p / 2, y + h / 2 + (h / 2) * k]], c); } };
    const dents = (x, y, l, h, n, c, bas = false) => { const p = l / n; for (let i = 0; i < n; i++) forme(bas ? [[x + i * p, y], [x + (i + 1) * p, y], [x + (i + 0.5) * p, y + h]] : [[x + i * p, y + h], [x + (i + 1) * p, y + h], [x + (i + 0.5) * p, y]], c); };
    const bandes = (x, y, l, h) => TRICOLORE.forEach((c, i) => { g.fillStyle = c; g.fillRect(x, y + (i * h) / 3, l, h / 3 + 1); });
    const soleil = (x, y, r) => { for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; forme([[x + Math.cos(a - 0.12) * r * 0.6, y + Math.sin(a - 0.12) * r * 0.6], [x + Math.cos(a) * r, y + Math.sin(a) * r], [x + Math.cos(a + 0.12) * r * 0.6, y + Math.sin(a + 0.12) * r * 0.6]], i % 2 ? B.rouge : B.orange); } rond(x, y, r * 0.58, B.jaune); rond(x, y, r * 0.42, B.orange); rond(x, y, r * 0.26, B.blanc); };
    /** Pirogue peinte sur une mer rayée. */
    const pirogue = (x, y, l) => { forme([[x - l, y - l * 0.28], [x - l * 0.7, y + l * 0.12], [x + l * 0.7, y + l * 0.12], [x + l, y - l * 0.3], [x + l * 0.62, y - l * 0.06], [x - l * 0.62, y - l * 0.06]], B.rouge, B.blanc, 5); g.fillStyle = B.jaune; g.fillRect(x - l * 0.62, y, l * 1.24, l * 0.05); for (let i = 0; i < 5; i++) etoile(x - l * 0.45 + i * l * 0.22, y + 1, l * 0.045, B.vert); };
    const vagues = (x, y, l, n, a, c, e) => { g.strokeStyle = c; g.lineWidth = e; g.beginPath(); for (let i = 0; i <= n * 8; i++) { const X = x + (i / (n * 8)) * l, Y = y + Math.sin((i / 8) * Math.PI * 2) * a; i ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.stroke(); };
    const plaque = ([x, y, l, h], n) => { fond([x, y, l, h], '#f4f5f1'); g.strokeStyle = '#15181a'; g.lineWidth = 4; g.strokeRect(x + 5, y + 5, l - 10, h - 10); g.fillStyle = '#1c5aa8'; g.fillRect(x + 7, y + 7, 40, h - 14); g.font = '800 62px "Helvetica Neue",Arial,sans-serif'; g.textAlign = 'center'; g.fillStyle = '#101214'; g.fillText(n, x + l / 2 + 20, y + h * 0.55, l - 80); };
    /** Usure légère : poussière en bas, éclats. */
    const patine = (l, h) => { const q = g.createLinearGradient(0, h * 0.55, 0, h); q.addColorStop(0, '#b5895000'); q.addColorStop(1, '#a87c4a38'); g.fillStyle = q; g.fillRect(0, 0, l, h); for (let i = 0; i < l / 26; i++) rond(R() * l, h * (0.3 + R() * 0.7), 0.8 + R() * 2.2, R() < 0.5 ? '#0002' : '#fff3'); };

    // ---------- car rapide : flancs. L'avant est à gauche sur le flanc gauche, à droite sur l'autre. ----------
    const flanc = (z, mot, inverse) => dans(z, (l, h) => {
      fond([0, 0, l, h], B.bleu); fond([0, h * 0.8, l, h * 0.2], B.nuit); bandes(0, 0, l, h * 0.13); g.fillStyle = B.blanc; g.fillRect(0, h * 0.13, l, 5); g.fillRect(0, h * 0.8, l, 5);
      dents(0, h * 0.86, l, h * 0.14, 64, B.jaune); const X = (u) => (inverse ? 1 - u : u) * l;
      // grand cartouche au centre
      const cx = X(0.5), cy = h * 0.47, a = l * 0.185, b = h * 0.255; const cart = (k) => [[cx - a * 1.12 * k, cy], [cx - a * k, cy - b * k], [cx + a * k, cy - b * k], [cx + a * 1.12 * k, cy], [cx + a * k, cy + b * k], [cx - a * k, cy + b * k]];
      forme(cart(1.07), B.rouge); forme(cart(1.0), B.jaune); lettres(mot, cx, cy + 4, h * 0.36, B.rouge, B.blanc, B.nuit, a * 1.85);
      soleil(X(0.115), cy, h * 0.3); losanges(X(0.245) - l * 0.05, cy - h * 0.17, l * 0.1, h * 0.34, 3, [B.rouge, B.jaune, B.vert]);
      fleur(X(0.735), cy - 6, h * 0.19, B.rouge, B.jaune); fleur(X(0.79), cy + 16, h * 0.13, B.blanc, B.orange, 7, false); fleur(X(0.685), cy + 18, h * 0.12, B.rose, B.jaune, 7, false);
      vagues(X(0.9) - l * 0.07, cy + h * 0.2, l * 0.14, 6, 6, B.ciel, 7); vagues(X(0.9) - l * 0.07, cy + h * 0.27, l * 0.14, 6, 6, B.blanc, 4); pirogue(X(0.9), cy + h * 0.08, l * 0.06); etoile(X(0.94), cy - h * 0.18, h * 0.07, B.jaune); etoile(X(0.86), cy - h * 0.2, h * 0.05, B.blanc);
      patine(l, h);
    });
    flanc(DESSIN.flancG, 'Alhamdoulilah', false); flanc(DESSIN.flancD, 'Bon voyage', true);
    // ---------- frises au-dessus des vitres ----------
    const frise = (z, mots) => dans(z, (l, h) => {
      fond([0, 0, l, h], B.jaune); fond([0, 0, l, h * 0.12], B.rouge); fond([0, h * 0.88, l, h * 0.12], B.bleu); dents(0, h * 0.68, l, h * 0.2, 80, B.bleu); dents(0, h * 0.12, l, h * 0.16, 80, B.rouge, true);
      mots.forEach(([t, u]) => lettres(t, u * l, h * 0.5, h * 0.5, B.nuit, B.blanc, '#0000', l * 0.2)); for (const u of [0.04, 0.345, 0.655, 0.96]) { rond(u * l, h * 0.48, h * 0.25, B.rouge); etoile(u * l, h * 0.48, h * 0.2, B.blanc); }
    });
    frise(DESSIN.friseG, [['Dakar', 0.19], ['Bon voyage', 0.5], ['Ouakam', 0.81]]); frise(DESSIN.friseD, [['Ouakam', 0.19], ['Alhamdoulilah', 0.5], ['Dakar', 0.81]]);
    dans(DESSIN.fronton, (l, h) => { fond([0, 0, l, h], B.jaune); bandes(0, h * 0.86, l, h * 0.14); fond([0, 0, l, h * 0.08], B.bleu); lettres('Alhamdoulilah', l / 2, h * 0.48, h * 0.62, B.rouge, B.blanc, B.nuit, l * 0.66); for (const u of [0.085, 0.915]) fleur(u * l, h * 0.47, h * 0.3, B.bleu, B.rouge, 8, false); });
    // face du capot : deux yeux autour de la calandre
    dans(DESSIN.capot, (l, h) => { fond([0, 0, l, h], B.jaune); fond([0, h * 0.82, l, h * 0.18], B.bleu); dents(0, h * 0.7, l, h * 0.12, 26, B.bleu); oeil(l * 0.17, h * 0.36, l * 0.115, '#8a4a18'); oeil(l * 0.83, h * 0.36, l * 0.115, '#8a4a18'); });
    dans(DESSIN.joue, (l, h) => { fond([0, 0, l, h], B.bleu); bandes(0, h * 0.86, l, h * 0.14); fleur(l * 0.5, h * 0.38, h * 0.22, B.jaune, B.rouge); });
    // ---------- arrière : portes, montants, linteau ----------
    const porte = (z, k) => dans(z, (l, h) => { fond([0, 0, l, h], B.jaune); fond([0, h * 0.5, l, h * 0.5], B.bleu); bandes(0, h * 0.47, l, h * 0.05); g.strokeStyle = B.rouge; g.lineWidth = 9; g.strokeRect(14, 14, l - 28, h * 0.42); if (k) { fleur(l / 2, h * 0.68, l * 0.24, B.rouge, B.jaune); } else { soleil(l / 2, h * 0.73, l * 0.32); } dents(0, h * 0.93, l, h * 0.07, 9, B.jaune); patine(l, h); });
    porte(DESSIN.porte, 0); porte(DESSIN.porteB, 1);
    dans(DESSIN.dos, (l, h) => { fond([0, 0, l, h], B.bleu); fond([0, 0, l, h * 0.42], B.jaune); losanges(l * 0.12, h * 0.48, l * 0.76, h * 0.3, 3, [B.rouge, B.jaune, B.vert]); dents(0, h * 0.88, l, h * 0.12, 9, B.jaune); patine(l, h); });
    dans(DESSIN.linteau, (l, h) => { fond([0, 0, l, h], B.jaune); fond([0, 0, l, h * 0.1], B.rouge); fond([0, h * 0.9, l, h * 0.1], B.bleu); lettres('Bon voyage', l / 2, h * 0.52, h * 0.66, B.bleu, B.blanc, B.rouge, l * 0.6); for (const u of [0.1, 0.9]) etoile(u * l, h * 0.5, h * 0.32, B.vert); });

    // ---------- taxi ----------
    plaque(DESSIN.plaque, 'DK-0221-S'); fond(DESSIN.taxi, '#fff2bd'); g.font = '900 74px "Helvetica Neue",Arial,sans-serif'; g.textAlign = 'center'; g.fillStyle = '#17171a'; g.fillText('TAXI', DESSIN.taxi[0] + 170, DESSIN.taxi[1] + 48);
    dans(DESSIN.damier, (l, h) => { fond([0, 0, l, h], B.jaune); g.fillStyle = B.noir; const n = 64; for (let i = 0; i < n; i++) g.fillRect((i * l) / n, i % 2 ? h / 2 : 0, l / n + 0.5, h / 2); });
    dans(DESSIN.ruban, (l, h) => { fond([0, 0, l, h], '#f2b705'); losanges(0, h * 0.12, l, h * 0.76, 14, [B.rouge, B.vert, B.bleu]); });
    dans(DESSIN.devise, (l, h) => { fond([0, 0, l, h], '#17171a'); lettres('Dieureudieuf', l / 2, h * 0.52, h * 0.62, B.jaune, B.rouge, '#000', l * 0.72); for (const u of [0.07, 0.93]) etoile(u * l, h / 2, h * 0.26, B.jaune); });
    dans(DESSIN.motif, (l, h) => { fond([0, 0, l, h], B.nuit); soleil(l / 2, h / 2, l * 0.46); });
    // tissu tissé : carreaux et lignes
    dans(DESSIN.tissu, (l, h) => { fond([0, 0, l, h], '#7d1f22'); for (let i = 0; i < 6; i++) { g.fillStyle = [B.jaune, '#1c1c20', B.vert][i % 3]; g.fillRect(0, i * 50 + 8, l, 10); losanges(0, i * 50 + 22, l, 24, 10, [B.jaune, B.orange]); } });
    dans(DESSIN.bois, (l, h) => { fond([0, 0, l, h], '#6b3f1f'); for (let i = 0; i < 26; i++) vagues(-10, i * 5 + bouge(2), l + 20, 1.5 + R(), 2 + R() * 3, R() < 0.5 ? '#8a5a2e88' : '#46250f88', 1 + R() * 2); });
    dans(DESSIN.radio, (l, h) => { fond([0, 0, l, h], '#101113'); for (const x of [38, l - 38]) { rond(x, h / 2, 26, '#c9ccd0'); rond(x, h / 2, 18, '#2a2c30'); } fond([80, 16, l - 160, 30], '#d7e6b8'); g.font = '700 22px Arial'; g.fillStyle = '#26301c'; g.fillText('88  92  96  100  104', l / 2, 32); for (let i = 0; i < 5; i++) fond([88 + i * 50, 56, 40, 20], '#b9bcc0'); });
    // écran de la citadine et du tout-terrain : vitesse, jauges
    dans(DESSIN.ecran, (l, h) => { fond([0, 0, l, h], '#0a0f14'); g.lineWidth = 9; for (const [x, c, f] of [[0.24, B.ciel, 0.62], [0.76, B.orange, 0.4]]) { g.strokeStyle = '#27333c'; g.beginPath(); g.arc(l * x, h * 0.55, 74, 2.5, 6.9); g.stroke(); g.strokeStyle = c; g.beginPath(); g.arc(l * x, h * 0.55, 74, 2.5, 2.5 + 4.4 * f); g.stroke(); } g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = '800 50px Arial'; g.fillText('D', l / 2, h * 0.55); g.font = '600 22px Arial'; g.fillStyle = '#9fb3bf'; g.fillText('27 °C', l / 2, h * 0.86); g.fillText('km/h', l * 0.24, h * 0.58); g.fillText('tr/min', l * 0.76, h * 0.58); });
    dans(DESSIN.carte, (l, h) => { fond([0, 0, l, h], '#123247'); forme([[40, h], [70, 30], [112, 0], [l, 0], [l, h]], '#33464c'); g.strokeStyle = '#ff9a2e'; g.lineWidth = 5; g.beginPath(); g.moveTo(58, h); g.lineTo(84, 34); g.lineTo(124, 0); g.stroke(); rond(80, 40, 6, '#fff'); });
    dans(DESSIN.numero, (l, h) => { fond([0, 0, l, h], '#f4f1e8'); g.strokeStyle = '#17181a'; g.lineWidth = 4; g.strokeRect(4, 4, l - 8, h - 8); g.textAlign = 'center'; g.fillStyle = '#17181a'; g.font = '900 20px Arial'; g.fillText('TAXI', l / 2, 25); g.font = '900 28px Arial'; g.fillText('1427', l / 2, 52); });
    dans(DESSIN.rouille, (l, h) => { fond([0, 0, l, h], '#6e3b1c'); for (let i = 0; i < 260; i++) rond(R() * l, R() * h, 1 + R() * 5, ['#8f4a1e', '#4c2712', '#a9602a', '#5d3218'][(R() * 4) | 0]); });
  });
}
const uvIn = ([x, y, l, h], u, v) => [(x + 1 + u * (l - 2)) / S, 1 - (y + 1 + (1 - v) * (h - 2)) / S];
/** Même principe que lay() de vehicles-mat.js, avec 'dessus' (lu de l'arrière) et les valeurs bornées à la zone. */
export const pose = (zone, face, [cx, cy, cz], l, h) => (x, y, z) => {
  const r = { left: cz - z, right: z - cz, front: x - cx, back: cx - x, dessus: cx - x }[face], u = face === 'dessus' ? z - cz : y - cy, b = (v) => Math.max(0, Math.min(1, v));
  return uvIn(zone, b(r / l + 0.5), b(u / h + 0.5));
};
