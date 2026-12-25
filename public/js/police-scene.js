// Fin de partie : la voiture est rangée sur le côté, un agent s'approche, deux répliques en wolof, puis le tampon, la contravention et le bilan.
// Petit contrôle (check) : un fondu au noir avec l'amende, sans la scène. police.js décide quand ; ce fichier ne fait que jouer la scène. La partie reste en état « drive » : la circulation continue autour.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, smooth } from './core.js';
import { clock, km, num } from './ui-hud.js';

/** Répliques : [wolof, français]. À relire et à compléter librement ; la scène en tire une par temps. */
export const REPLIQUES = {
  arret: [['Yàgg nga fi lool.', 'Ça fait longtemps que tu es là.'], ['Fii, kenn du fi taxaw.', 'Ici, personne ne s’arrête.']],
  vitesse: [['Ndank ! Foo jëm nii ?', 'Doucement ! Où vas-tu comme ça ?'], ['Danga gaaw lool.', 'Tu vas beaucoup trop vite.']],
  papiers: [['Won ma sa permis.', 'Montre-moi ton permis.'], ['Ana kaayitu oto bi ?', 'Où sont les papiers de la voiture ?']],
  tampon: ['jàpp nañu la', 'On t’a eu'],
  fin: [['Ndank-ndank mooy jàpp golo ci ñaay.', 'C’est doucement qu’on attrape le singe en brousse.'], ['Demal ndank. Ba beneen yoon.', 'Va doucement. À la prochaine.']],
};
const T = { deux: 2.5, tampon: 4.9, fin: 15, passer: 0.9 };             // secondes : seconde réplique, tampon, fin ; on peut passer après « passer »
const NOIR = { ferme: 0.4, lu: 2.8 };                                   // secondes : image toute noire (comme ui.css), puis retour sur la route

export function createScene(ctx) {
  const { route, scene, traffic, fleet, bus } = ctx, sim = traffic.sim;
  const agents = [agent(1), agent(0.96)]; for (const a of agents) { a.g.visible = false; scene.add(a.g); }
  const type = fleet.types.filter((t) => /police/i.test(t.id)).find((t) => !/super|sport/i.test(t.id)) ?? fleet.types[0];

  const el = document.createElement('div'); el.className = 'arret'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'assertive');
  el.innerHTML = `<i class="a-haut"></i><p class="a-dit"><b lang="wo"></b><span></span></p>
    <div class="a-tampon"><strong lang="wo"></strong><i class="bande"></i><span></span></div>
    <div class="a-pv"><h3>contravention<span class="pt">.</span></h3><dl class="mono"></dl><p><b lang="wo"></b><span></span></p></div><i class="a-bas"></i><small class="a-passer"></small>`;
  const noir = document.createElement('div'); noir.className = 'noir'; noir.setAttribute('role', 'status'); noir.innerHTML = '<p><b></b><span></span></p>';
  document.getElementById('ui').append(el, noir);
  const $ = (s) => el.querySelector(s), tire = (l) => l[(Math.random() * l.length) | 0];
  const dire = ([wo, fr]) => { $('.a-dit b').textContent = wo; $('.a-dit span').textContent = fr; };

  let t = -1, car = null, done = null, n = -1, bas = null;            // n : temps du fondu, bas : ce qui se passe une fois l'image noire
  const V = new THREE.Vector3(), A = new THREE.Vector3(), q = new THREE.Quaternion();
  /** Point du repère de la voiture (x gauche, y haut, z avant), sur le monde. */
  const local = (x, y, z, out) => out.set(x, y, z).applyQuaternion(ctx.player.quat).add(ctx.player.pos);

  /** Range la voiture au bord, à l'arrêt, et fait place nette autour. */
  function park(room) {
    const p = ctx.player, s = clamp(p.s, 80, route.length - 80);
    p.place(s, p.dir); p.d = p.dir * (route.edges(s).outer + 1.12); p.speed = 0; p.update(0);
    for (const o of [...sim.cars]) if (o.dir === p.dir && Math.abs(o.s - s) < room && !o.gone) sim.remove(o);
    return s;
  }
  /** Petit contrôle : la voiture se range pendant le noir. */
  function check({ reason, points, count, of }, then) {
    const p = ctx.player; p.held = true; p.speed = 0; done = then; n = 0;
    noir.querySelector('b').textContent = `contrôle ${count} sur ${of}`; noir.querySelector('span').textContent = `${reason}, amende de ${num(points)} points`;
    bas = () => { park(12); bus.emit('putback', {}); }; noir.classList.add('on');
  }
  /** Fondu, puis `then` une fois l'image noire. */
  function fade(then) { n = 0; bas = then; noir.querySelector('b').textContent = noir.querySelector('span').textContent = ''; noir.classList.add('on'); }

  function start({ reason, points, chase }, then) {
    const p = ctx.player, g = ctx.game, kind = chase ? 'vitesse' : 'arret'; done = then; t = 0;
    p.held = true; const s = park(16), e = route.edges(s);
    // La voiture de police se gare derrière, gyrophare allumé.
    const c = car = sim.make(type, p.dir, s - p.dir * (p.len / 2 + type.len / 2 + 5), route.laneCount(s) - 1, { police: true, mode: 'parked', extra: true, keep: true, wreck: true, color: 0xf5f6f4 });
    c.e = c.te = e.outer + 1.12; c.d = c.e * p.dir; c.lo = c.e - c.wid / 2; c.hi = c.e + c.wid / 2; c.siren = 1; sim.add(c); sim.onAdd(c);
    dire(tire(REPLIQUES[kind])); [$('.a-tampon strong').textContent, $('.a-tampon span').textContent] = REPLIQUES.tampon;
    const [wo, fr] = tire(REPLIQUES.fin); $('.a-pv p b').textContent = wo; $('.a-pv p span').textContent = fr;
    $('.a-pv dl').innerHTML = [['Lieu', route.district(s, p.dir).here.name], ['Motif', reason], ['Amende', `${num(points)} points`],
      ['Distance', km(g.distance)], ['Temps', clock(g.elapsed)], ['Vitesse max', `${Math.round(g.topSpeed * 3.6)} km/h`], [ctx.score?.isRecord ? 'Score, nouveau record' : 'Score final', num(ctx.score?.points ?? 0)]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    hint('passer');
    el.dataset.temps = 'dit'; document.body.classList.add('en-arret'); ctx.cameras.override(camera);
  }
  const hint = (what) => { $('.a-passer').textContent = `${document.body.classList.contains('coarse') ? 'toucher' : 'Espace'} pour ${what}`; };
  /** Range tout, sans suite : nouvelle partie, menu, police coupée. */
  function stop() {
    if (t >= 0) { document.body.classList.remove('en-arret'); ctx.cameras.override(null); for (const a of agents) a.g.visible = false; if (car && !car.gone) sim.remove(car); }
    t = n = -1; car = done = bas = null; noir.classList.remove('on'); ctx.player.held = false;
  }
  function end() { const f = done; stop(); f?.(); }

  const PLANS = [
    (k) => { local(3.4 - k * 0.5, 1.15, 5.6 - k * 0.7, V); local(0.3, 0.95, -0.9, A); return 40; },                       // de face : l'agent arrive, la police derrière
    (k) => { local(-1.9 - k * 0.15, 1.5, 1.7 + k * 0.1, V); local(1.1, 1.38, -0.05, A); return 38; },                       // par-dessus le capot, sur l'agent à la vitre
    (k) => { local(2.0 - k * 0.7, 0.85 + k * 0.2, 9.6 - k * 0.6, V); local(-0.05, 1.0, 0, A); return 31; },                           // de face, au milieu, entre le tampon et la contravention
  ];
  function camera(cam) {
    const n = t < T.deux ? 0 : t < T.tampon ? 1 : 2, k = n === 0 ? t / T.deux : n === 1 ? (t - T.deux) / (T.tampon - T.deux) : Math.min(1, (t - T.tampon) / (T.fin - T.tampon));
    const large = Math.max(1, 1.5 / cam.aspect), fov = PLANS[n](smooth(0, 1, k)) * Math.min(1.45, large);
    cam.position.copy(V); cam.up.set(0, 1, 0); cam.lookAt(A);
    if (Math.abs(cam.fov - fov) > 0.01 || cam.near !== 0.1) { cam.fov = fov; cam.near = 0.1; cam.updateProjectionMatrix(); }
  }

  function agentsAt(dt) {
    const [a, b] = agents, w = ctx.player.wid / 2, arrive = smooth(0, 1.7, t), gait = t < 1.7 ? Math.sin(t * 8.5) : 0;
    a.g.visible = b.g.visible = true;
    local(w + 0.62, 0, -5.2 + arrive * 5.1, a.g.position); a.g.position.y = ctx.player.pos.y + 0.02;
    const face = smooth(1.4, 1.9, t); a.g.quaternion.copy(ctx.player.quat).multiply(q.setFromAxisAngle(UP, -Math.PI * 0.5 * face));
    a.jambeG.rotation.x = gait * 0.5; a.jambeD.rotation.x = -gait * 0.5; a.brasG.rotation.x = -gait * 0.4;
    a.brasD.rotation.x = t < 1.7 ? gait * 0.4 : -1.25 * smooth(1.7, 2.1, t) - 0.12 * Math.sin(t * 5); a.haut.rotation.x = 0.2 * smooth(2.2, 2.8, t);
    local(w + 0.5, 0, -ctx.player.len / 2 - 4.2, b.g.position); b.g.position.y = ctx.player.pos.y + 0.02; b.g.quaternion.copy(ctx.player.quat).multiply(q.setFromAxisAngle(UP, -0.35));
    b.brasD.rotation.x = -2.5 + 0.25 * Math.sin(t * 6);                // fait circuler
  }

  const skip = (e) => { if (t < 0 || n >= 0 || ctx.game.state !== 'drive' || (e.type === 'keydown' && !/^(Space|Enter|NumpadEnter)$/.test(e.code))) return; e.preventDefault(); e.stopImmediatePropagation(); if (t > T.passer) next(); };
  addEventListener('keydown', skip, true); addEventListener('pointerdown', skip, true);
  /** Passe au temps suivant, puis à la fin. */
  function next() { if (t < T.tampon) t = T.tampon - 1e-3; else if (t > T.tampon + 1) fade(end); }

  let pad = false;
  return {
    start, check, stop, get on() { return t >= 0 || n >= 0; },
    update(dt) {
      if (n >= 0) {
        ctx.player.speed = 0; n += dt;
        if (bas && n > NOIR.ferme) { const f = bas; bas = null; f(); if (n < 0) return; }
        if (t < 0) { if (n > NOIR.lu) end(); return; }
      }
      if (t < 0) return;
      const was = t; t += dt; ctx.player.speed = 0;
      const press = !!ctx.input?.nitro; if (press && !pad && t > T.passer && n < 0) next(); pad = press;
      if (was < T.deux && t >= T.deux) dire(tire(REPLIQUES.papiers));
      if (was < T.tampon && t >= T.tampon) { el.dataset.temps = 'tampon'; bus.emit('tampon', {}); hint('revenir à l’accueil'); if (car) car.siren = 0.5; }
      agentsAt(dt);
      if (t > T.fin && n < 0) fade(end);
    },
  };
}

const UP = new THREE.Vector3(0, 1, 0);
/** Agent en tenue bleu nuit : chemise claire, casquette, ceinture. Bras et jambes articulés à la hanche et à l'épaule. */
function agent(taille) {
  const peau = 0x4a2f20, nuit = 0x18233f, ciel = 0x9fb6d6, cuir = 0x121316, or = 0xd8b04a, blanc = 0xf2f2ee;
  const peint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const boite = (w, h, d, x, y, z, hex) => peint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
  const cone = (r0, r1, h, x, y, z, hex, k = 1) => peint(new THREE.CylinderGeometry(r1, r0, h, 12).scale(1, 1, k).translate(x, y, z), hex);
  const bille = (r, x, y, z, hex, k = 1) => peint(new THREE.SphereGeometry(r, 14, 10).scale(1, k, 1).translate(x, y, z), hex);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }), mesh = (...g) => { const m = new THREE.Mesh(mergeGeometries(g), mat); m.castShadow = m.receiveShadow = true; return m; };
  const g = new THREE.Group(), haut = new THREE.Group(); haut.position.y = 0.95; g.add(haut); g.scale.setScalar(taille);
  const jambe = (x) => { const j = new THREE.Group(); j.position.set(x, 0.92, 0); j.add(mesh(cone(0.075, 0.095, 0.84, 0, -0.42, 0, nuit), boite(0.11, 0.09, 0.27, 0, -0.87, 0.05, cuir))); g.add(j); return j; };
  const bras = (x, carnet) => { const b = new THREE.Group(); b.position.set(x, 0.5, 0); const parts = [cone(0.055, 0.07, 0.3, 0, -0.14, 0, ciel), cone(0.04, 0.047, 0.28, 0, -0.42, 0, peau), bille(0.052, 0, -0.59, 0, peau), boite(0.1, 0.02, 0.09, 0, 0.02, 0, nuit)]; if (carnet) parts.push(boite(0.13, 0.02, 0.18, 0, -0.64, 0.05, blanc), boite(0.14, 0.024, 0.03, 0, -0.64, 0.14, nuit)); b.add(mesh(...parts)); haut.add(b); return b; };
  const jambeG = jambe(0.1), jambeD = jambe(-0.1);
  haut.add(mesh(cone(0.15, 0.2, 0.56, 0, 0.27, 0, ciel, 0.66), cone(0.16, 0.16, 0.07, 0, -0.01, 0, cuir, 0.72), boite(0.05, 0.05, 0.02, 0, -0.01, 0.115, or), boite(0.09, 0.16, 0.07, -0.18, -0.08, 0, cuir),
    boite(0.045, 0.3, 0.02, 0, 0.36, 0.125, nuit), boite(0.05, 0.055, 0.02, 0.09, 0.4, 0.122, or), cone(0.05, 0.055, 0.1, 0, 0.58, 0, peau), bille(0.108, 0, 0.7, 0.005, peau, 1.2),
    cone(0.112, 0.118, 0.06, 0, 0.775, 0, nuit), cone(0.15, 0.145, 0.05, 0, 0.83, -0.005, nuit), boite(0.17, 0.015, 0.09, 0, 0.755, 0.135, cuir), boite(0.04, 0.045, 0.015, 0, 0.8, 0.118, or)));
  return { g, haut, jambeG, jambeD, brasG: bras(0.25), brasD: bras(-0.25, true) };
}
