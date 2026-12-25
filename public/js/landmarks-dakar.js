// Lieux de la Corniche à leur position réelle (OpenStreetMap). Formes : lmd-lieux.js, lmd-sacres.js, lmd-mamelles.js ; matière commune : lmd-kit.js.
// Repère local de chaque site : +x le long de la route vers Ouakam, +z vers la droite (donc vers la route pour un lieu côté mer), y vers le haut.
import * as THREE from 'three';
import { rng, clamp, canvasTexture } from './core.js';
import { Atelier, matiere } from './lmd-kit.js';
import { porte, souvenir, seaplaza, village, marche, magic, roue } from './lmd-lieux.js';
import { divinite, grandeMosquee, massalikoul } from './lmd-sacres.js';
import { renaissance, phare, FOYER } from './lmd-mamelles.js';

/** Cercles où la ville ne pose pas d'immeuble ordinaire et la nature pas d'arbre. */
export const CLEAR = [
  { s: 1048, d: -42, r: 23 }, { s: 1073, d: -43, r: 26 }, { s: 1098, d: -42, r: 23 },
  { s: 1955, d: -60, r: 36 }, { s: 2010, d: -58, r: 36 }, { s: 2347, d: -56, r: 26 }, { s: 2400, d: -40, r: 17 }, { s: 2440, d: -44, r: 20 }, { s: 2490, d: -44, r: 20 },
  { s: 2850, d: -205, r: 34 },
  { s: 5090, d: -44, r: 24 }, { s: 5113, d: -70, r: 44 }, { s: 5138, d: -44, r: 24 }, { s: 5113, d: -125, r: 22 },
  { s: 5205, d: -36, r: 17 }, { s: 5232, d: -36, r: 17 }, { s: 5262, d: -36, r: 17 }, { s: 5292, d: -36, r: 17 }, { s: 5215, d: -100, r: 48 }, { s: 5165, d: -128, r: 34 }, { s: 5275, d: -95, r: 42 }, { s: 5240, d: -145, r: 26 },
  { s: 8804, d: -134, r: 32 }, { s: 8816, d: -128, r: 26 }, { s: 8790, d: -92, r: 34 }, { s: 8800, d: -50, r: 28 }, { s: 8893, d: -192, r: 14 }, { s: 8772, d: -168, r: 12 },
  { s: 9688, d: -103, r: 32 }, { s: 9591, d: -96, r: 14 }, { s: 9810, d: -104, r: 14 }, { s: 9735, d: -92, r: 15 }, { s: 9762, d: -86, r: 15 }, { s: 9790, d: -81, r: 15 }, { s: 9828, d: -72, r: 17 }, { s: 9828, d: -42, r: 15 }, { s: 9828, d: -30, r: 11 },
  { s: 10528, d: -308, r: 36 },
];

/** s, d : origine sur la route ; axe : rotation propre ; près : distance de la version détaillée ; vue : distance de visibilité ; r : rayon. */
const SITES = [
  { id: 'porte', s: 1073, d: -43, r: 45, pres: 420, vue: 3500, modele: porte },
  { id: 'village', s: 1990, d: -60, r: 70, pres: 260, vue: 1600, modele: village },
  { id: 'soumbedioune', s: 2400, d: -60, r: 110, pres: 300, vue: 1800, modele: marche },
  { id: 'magic', s: 2850, d: -205, r: 35, pres: 500, vue: 4000, modele: magic },
  { id: 'souvenir', s: 5113, d: -60, r: 50, pres: 420, vue: 3500, modele: souvenir },
  { id: 'seaplaza', s: 5250, d: -60, r: 90, pres: 450, vue: 3500, modele: seaplaza },
  { id: 'divinite', s: 8804, d: -134, axe: .96, y: 1, r: 32, pres: 520, vue: 9000, modele: divinite },
  { id: 'renaissance', s: 9688, d: -103, r: 60, pres: 700, vue: 14000, modele: renaissance },
  { id: 'phare', s: 10540, d: -309, r: 30, pres: 700, vue: 14000, modele: phare },
  { id: 'grandemosquee', s: 720, d: 841, x: 45, z: -5, axe: -.586, r: 65, pres: 900, vue: 12000, modele: grandeMosquee },
  { id: 'massalikoul', s: 5800, d: 2451, r: 130, pres: 1200, vue: 12000, modele: massalikoul },
];

/** Coque de pirogue : bandes peintes, liserés, proue et poupe relevées, bancs. */
function pirogue(L, teintes, q) {
  const b = new Atelier(q), n = q ? 18 : 6, rows = [[0, -.55, .16], [.72, -.2], [.95, .15], [.985, .27], [1, .5]], P = (e, t) => { const w = Math.pow(Math.max(0, 1 - t * t), .62) * .85, up = Math.pow(Math.abs(t), 3.2) * 1.7; return [e[0] * w, e[1] + up * (.35 + .65 * (e[1] + .55)), (t * L) / 2]; };
  rows.slice(1).forEach((h, k) => { const p = rows[k]; b.c(teintes[k], 0, .1); for (const s of [-1, 1]) b.peau([p, h].map((e) => Array.from({ length: n + 1 }, (_, i) => { const v = P(e, (i / n) * 2 - 1); return [v[0] * s, v[1], v[2]]; })), { ferme: false, pli: .3 }); });
  b.c('#6d4a30'); b.peau([-1, 1].map((s) => Array.from({ length: n + 1 }, (_, i) => { const v = P(rows[1], ((i / n) * 2 - 1) * .96); return [v[0] * s, v[1] + .06, v[2]]; })), { ferme: false, pli: .3 });
  if (q) for (let k = -3; k <= 3; k++) b.c('#b98d5a').boite(0, .3, (k * L) / 9, 1.4, .07, .3); return b.geometrie();
}

export function create(ctx) {
  const { route, scene, bus } = ctx, lampes = { value: 0 }, mat = matiere(ctx.uniforms.uTime, lampes), F = {}, E = {}, cote = ctx.data.map.coast[0];
  /** Inverse exact de groundPos près de la route, puis hauteur du terrain. */
  const solMonde = (x, z, ref) => { const p = route.project(x, z, ref); for (let k = 0; k < 3; k++) { route.at(p.s, F); const dx = x - F.x, dz = z - F.z; p.d = dx * F.nx + dz * F.nz; p.s += clamp((dx * F.tx + dz * F.tz) / Math.max(.35, 1 - p.d * F.curv), -30, 30); } return Math.abs(p.d) < 300 ? route.groundAt(p.s, p.d) : Math.max(1.2, route.relief(x, z)); };
  /** Première distance |d| libre : au-delà des glissières, quelle que soit la largeur de la route. */
  const bord = (s) => { let m = 0; for (let k = -12; k <= 12; k += 6) m = Math.max(m, route.edges(s + k, E).wallOut); return m + 3; };
  const dansTerre = (x, z) => { let c = false; for (let i = 0, j = cote.length - 2; i < cote.length; j = i, i += 2) if (cote[i + 1] > z !== cote[j + 1] > z && x < ((cote[j] - cote[i]) * (z - cote[i + 1])) / (cote[j + 1] - cote[i + 1]) + cote[i]) c = !c; return c; };
  const rive = (s) => { const w = {}; let d = -24; while (d > -290) { route.groundPos(s, d, 0, w); if (!dansTerre(w.x, w.z)) break; d -= 2; } return d; };

  const groupe = (nom, x, y, z, a) => { const g = new THREE.Group(); g.name = nom; g.position.set(x, y, z); g.rotation.y = a; scene.add(g); g.updateMatrixWorld(true); return g; };
  const pose = (g, geo, matiere = mat) => { const m = new THREE.Mesh(geo, matiere); m.receiveShadow = true; g.add(m); return m; };
  const sites = SITES.map((q) => {
    const f = route.at(q.s, {}), p = route.groundPos(q.s, q.d, 0, {}), a = Math.atan2(-f.tz, f.tx) + (q.axe ?? 0); if (q.x) { p.x += f.tx * q.x + f.nx * q.z; p.z += f.tz * q.x + f.nz * q.z; }
    let y = Math.abs(q.d) < 300 ? route.groundAt(q.s, q.d) : Math.max(1.2, route.relief(p.x, p.z)); const c = Math.cos(a), s = Math.sin(a);
    if (q.id === 'divinite') y += 1.3; if (q.id === 'phare') y = Math.max(y, 88.6); 
    const sol = (x, z) => solMonde(p.x + x * c + z * s, p.z - x * s + z * c, q.s) - y, w = {};
    const lieu = (S, D) => { route.groundPos(S, D, 0, w); const dx = w.x - p.x, dz = w.z - p.z; return [dx * c - dz * s, dx * s + dz * c]; };
    if (q.id === 'seaplaza') y += Math.max(sol(-41, 7), sol(0, 7), sol(59, 9), sol(59, 3)) + .15;
    const g = groupe(q.id, p.x, y, p.z, a);
    let extra; const fait = [0, 1].map((n) => { const b = new Atelier(n, sol); extra = q.modele(b, lieu, bord, q.id === 'soumbedioune' ? rive : 0); return pose(g, b.geometrie()); });
    return { id: q.id, g, loin: fait[0], pres: fait[1], q, extra };
  });
  const par = Object.fromEntries(sites.map((s) => [s.id, s]));

  // ---------- enseigne « Sea Plaza » : lettres simples ----------
  const t = canvasTexture(1024, 192, (g) => { g.fillStyle = '#fff'; g.font = '600 150px "Segoe UI",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Sea Plaza', 512, 104); });
  const lettres = new THREE.MeshStandardMaterial({ map: t, color: '#12303d', emissive: '#fff1d6', emissiveMap: t, emissiveIntensity: 0, alphaTest: .45, roughness: .5 });
  {
    const { facade, totem } = par.seaplaza.extra, plan = (w, x, y, z, r) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * .1875), lettres); m.position.set(x, y, z); m.rotation.y = r; par.seaplaza.g.add(m); };
    plan(21, facade[0], facade[1], facade[2], 0); plan(8.6, totem[0] - .64, totem[1], totem[2], -Math.PI / 2); plan(8.6, totem[0] + .64, totem[1], totem[2], Math.PI / 2);
  }

  // ---------- grande roue ----------
  const grandeRoue = (() => { const s = par.magic, b = new Atelier(1); roue(b); const m = pose(s.g, b.geometrie()); m.position.y = route.groundAt(s.q.s, s.q.d) - s.g.position.y + 20; return m; })();

  // ---------- phare : éclat blanc toutes les 5 secondes ----------
  const eclat = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTexture(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.25, 'rgba(255,250,225,.6)'); r.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  eclat.position.set(...FOYER); par.phare.g.add(eclat);

  // ---------- pirogues tirées sur le sable ----------
  const flottes = [], sol = ctx.nature?.map.groundY ?? ((s, d) => route.groundAt(s, d));
  {
    const T = [['#f2efe4', '#2473a8', '#f0c23b', '#d8432f'], ['#e7b02e', '#f2efe4', '#c93a2b', '#1f7a4d'], ['#c93a2b', '#f0c23b', '#f2efe4', '#1c6f9c'], ['#1f7a4d', '#f2efe4', '#d8432f', '#e7b02e']], r = rng(77), list = T.map(() => []), w = {}, M = new THREE.Matrix4(), R = new THREE.Euler();
    for (const [a, z, n] of [[2110, 2690, 58], [8640, 8985, 34], [6900, 7300, 10]]) for (let k = 0; k < n; k++) {
      const s = a + ((k + r() * .8) * (z - a)) / n, bout = rive(s), v = 7 + r() * 11, d = bout + v; if (bout < -285 || d > -bord(s) - 8) continue;
      // Posée sur le sable affiché (map.groundY) et inclinée comme lui : à plat, une moitié s'enfonçait dans la pente.
      const biais = (r() - .5) * .5, gite = (r() - .5) * .14, i = (r() * 4) | 0, l = (9 + i * 1.6) * .36, cap = route.at(s, F).heading + Math.PI / 2 + biais, u = Math.sin(cap), t = Math.cos(cap), ds = u * F.tx + t * F.tz, dd = u * F.nx + t * F.nz;
      const [ar, qr, mi, qv, av] = [-1, -.5, 0, .5, 1].map((k) => sol(s + ds * l * k, d + dd * l * k)), pente = Math.atan((av - ar) / (2 * l)), bas = (av + ar) / 2;
      if (Math.abs(pente) > .4 || Math.max(Math.abs(mi - bas), Math.abs(qr - (ar + bas) / 2), Math.abs(qv - (av + bas) / 2)) > .4) continue;      // talus ou rochers : pas de pirogue
      route.groundPos(s, d, 0, w); R.set(-pente, cap, gite, 'YXZ'); list[i].push(M.clone().makeRotationFromEuler(R).setPosition(w.x, Math.max(mi, bas) + .5, w.z));
    }
    list.forEach((l, i) => { if (!l.length) return; const m = new THREE.InstancedMesh(pirogue(9 + i * 1.6, T[i], 1), mat, l.length); l.forEach((q, k) => m.setMatrixAt(k, q)); m.name = 'pirogues'; m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); flottes.push(m); });
  }

  const pos = ctx.camera.position; let ombre = 60; bus.on('quality', (q) => { ombre = q.level ? 95 : 60; });
  return { sites, update(dt) {
    lampes.value = ctx.env.lamps ?? ctx.uniforms.uNight.value; lettres.emissiveIntensity = lampes.value * 1.3;
    for (const { g, q, pres, loin } of sites) { const d = Math.hypot(g.position.x - pos.x, g.position.z - pos.z) - q.r; g.visible = d < q.vue; pres.visible = d < q.pres; loin.visible = !pres.visible; pres.castShadow = d < ombre; }
    grandeRoue.rotation.z += dt * .05;
    const t = ctx.time % 5, k = Math.max(0, 1 - Math.abs(t - .3) / .3) * (.25 + .75 * lampes.value); eclat.scale.setScalar(4 + 60 * k); eclat.material.opacity = k;
  } };
}
