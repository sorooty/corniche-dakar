// Affichage de conduite : lieu et prochain lieu, ligne des quartiers, score, compteur (la bande peinte sert de compte-tours), mini-carte.
// Rafraîchi 30 fois par seconde au plus ; un texte n'est écrit que s'il change.
import { clamp, damp } from './core.js';
import { FONT, C, trace, traceLand } from './ui-map.js';

export const num = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u202f');   // toLocaleString coûte 4 ms au premier appel
export const dec = (n, d = 1) => n.toFixed(d).replace('.', ',');
export const km = (m) => (m < 995 ? `${Math.max(0, Math.round(m / 10) * 10)}\u00a0m` : `${dec(m / 1000)}\u00a0km`);
export const clock = (t) => { const d = Math.floor(t * 10), m = Math.floor(d / 600), s = Math.floor(d / 10) % 60; return `${m}:${String(s).padStart(2, '0')},${d % 10}`; };
export const setText = (el, v) => { if (el._v !== v) { el._v = v; el.textContent = v; } };
const setStyle = (el, k, v) => { if (el._s !== v) { el._s = v; el.style.setProperty(k, v); } };

export const HUD = `
  <div class="h-haut">
    <div class="h-lieu"><strong class="h-here"></strong>
      <dl><dt class="h-next"></dt><dd class="h-next-d mono"></dd><dt class="h-vue"></dt><dd class="h-vue-d mono"></dd></dl></div>
    <ol class="h-ligne" aria-hidden="true"></ol>
    <div class="h-run"><div class="h-points mono"><b class="h-mult"></b><b class="h-score">0</b></div><div class="h-time mono">0:00,0</div>
      <div class="h-heat" role="img" hidden></div><div class="h-stop" hidden>Contrôle en cours<i></i></div></div>
  </div>
  <div class="h-moteur"><i class="bande jauge h-tach"></i>
    <div class="h-cadran"><b class="h-kmh mono">0</b><span class="h-unit">km/h<b class="h-gear mono">1</b></span><div class="h-limit mono" role="img" aria-label="Vitesse limite">70</div></div>
    <div class="h-nitro">nitro<i><b></b></i></div></div>
  <canvas class="h-map" role="img" aria-label="Carte autour de la voiture"></canvas>
  <div class="h-chip" hidden>Frôlé <b></b> <em class="mono"></em></div>`;

export function createHud(root, ctx) {
  const { route, data, game } = ctx, L = route.length, D = route.districts, $ = (s) => root.querySelector(s);
  const el = { map: $('.h-map'), here: $('.h-here'), next: $('.h-next'), nextD: $('.h-next-d'), vue: $('.h-vue'), vueD: $('.h-vue-d'), ligne: $('.h-ligne'),
    tach: $('.h-tach'), kmh: $('.h-kmh'), gear: $('.h-gear'), nitro: $('.h-nitro'), time: $('.h-time'), score: $('.h-score'), mult: $('.h-mult'), limit: $('.h-limit'), stop: $('.h-stop') };
  const tank = el.nitro.querySelector('b');
  let dpr = 1, acc = 1, needle = 0, speed = 0;
  const fit = (c) => { const w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr); if (!w) return false; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return true; };

  // ---------- mini-carte : une image de 1,5 km orientée au nord, refaite tous les 250 m, tournée sous la voiture le reste du temps ----------
  const RANGE = 330, SPAN = 1500; let tile = document.createElement('canvas'), spare = document.createElement('canvas');
  const box = (o) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < o.p.length; i += 2) { x0 = Math.min(x0, o.p[i]); x1 = Math.max(x1, o.p[i]); z0 = Math.min(z0, o.p[i + 1]); z1 = Math.max(z1, o.p[i + 1]); } return { x0, x1, z0, z1, k: o.k, p: o.p }; };
  const roads = data.env.roads.map(box), greens = data.env.greens.map(box), waters = data.env.waters.map(box);
  const { origins, b: buildings } = data.city, blocks = origins.map(() => []);
  for (const b of buildings) blocks[b[0]].push(b[6]);
  let tx = 1e9, tz = 1e9, scale = 0;
  const f = {}, v = { x: 0, y: 0, z: 0 };
  // La tuile suivante se dessine à côté, un peu par image : d'un seul coup elle bloquait le jeu jusqu'à 97 ms.
  function* drawTile(x, z, s) {
    const size = Math.ceil(SPAN * scale), g = spare.getContext('2d'), half = SPAN / 2;
    spare.width = spare.height = size;
    const near = (o) => o.x1 > x - half && o.x0 < x + half && o.z1 > z - half && o.z0 < z + half;
    const lines = (list, w, color) => { g.beginPath(); for (const o of list) trace(g, o.p); g.lineWidth = w; g.strokeStyle = color; g.stroke(); };
    const fill = (list, color) => { g.beginPath(); for (const o of list) if (near(o)) trace(g, o.p, true); g.fillStyle = color; g.fill(); };
    g.fillStyle = C.mer; g.fillRect(0, 0, size, size);
    g.setTransform(scale, 0, 0, scale, size / 2 - x * scale, size / 2 - z * scale);
    g.beginPath(); traceLand(g, data.map); for (const p of data.map.islands) trace(g, p, true); g.fillStyle = C.terre; g.fill();
    yield; fill(greens, C.vert); fill(waters, C.mer);
    for (let i = 0; i < origins.length; i++) {
      const [bx, bz] = origins[i]; if (Math.abs(bx - x) > half + 300 || Math.abs(bz - z) > half + 300) continue;
      yield; g.beginPath();
      for (const p of blocks[i]) { for (let j = 0; j < p.length; j += 2) j ? g.lineTo(bx + p[j] / 10, bz + p[j + 1] / 10) : g.moveTo(bx + p[0] / 10, bz + p[1] / 10); g.closePath(); }
      g.fillStyle = C.bati; g.fill();
    }
    yield; g.lineJoin = g.lineCap = 'round';
    const local = roads.filter(near), minor = (o) => o.k.startsWith('secondary');
    lines(local.filter(minor), 7, '#666e8c'); lines(local.filter((o) => !minor(o)), 11, '#9aa1b5');
    const main = (w, color) => { g.beginPath(); for (let q = s - 1100; q <= s + 1100; q += 20) { route.at(q, f); g.lineTo(f.x, f.z); } g.lineWidth = w; g.strokeStyle = color; g.stroke(); };
    yield; g.lineCap = 'butt'; main(52, C.encre); main(38, C.jaune);
    for (const q of route.sights) if (Math.abs(q.s - s) < 1100 && Math.abs(q.d) < 500) { g.save(); g.translate(q.x, q.z); g.rotate(Math.PI / 4); g.fillStyle = '#fff'; g.strokeStyle = C.encre; g.lineWidth = 8; g.fillRect(-20, -20, 40, 40); g.strokeRect(-20, -20, 40, 40); g.restore(); }
    [tile, spare] = [spare, tile]; tx = x; tz = z;
  }
  let job = null;
  function drawMap(p) {
    if (!fit(el.map)) return;
    const g = el.map.getContext('2d'), w = el.map.width, r = w / 2, want = r / RANGE;
    const off = Math.max(Math.abs(p.pos.x - tx), Math.abs(p.pos.z - tz));
    if (want !== scale || off > 420) { scale = want; job = null; for (const _ of drawTile(p.pos.x, p.pos.z, p.s)); }      // départ, téléportation : tout de suite
    else if (job) { if (job.next().done) job = null; }
    else if (off > 230) job = drawTile(p.pos.x, p.pos.z, p.s);
    const turn = p.heading - Math.PI, cy = r * 1.3;          // la voiture est sous le milieu : on voit plus loin devant
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = C.mer; g.fillRect(0, 0, w, w);
    g.translate(r, cy); g.rotate(turn);
    g.drawImage(tile, (tx - p.pos.x) * scale - tile.width / 2, (tz - p.pos.z) * scale - tile.width / 2);
    const blink = (ctx.time * 5) & 1;
    for (const c of ctx.traffic?.cars ?? []) {
      if (Math.abs(c.s - p.s) > 460) continue;
      route.pos(c.s, c.d, 0, v);
      g.fillStyle = c.police ? (blink ? '#ff4d5a' : '#fff') : C.encre;
      g.beginPath(); g.arc((v.x - p.pos.x) * scale, (v.z - p.pos.z) * scale, r * (c.police ? 0.065 : 0.03), 0, 7); g.fill();
    }
    g.setTransform(1, 0, 0, 1, r, cy); const a = r * 0.15; g.beginPath(); g.moveTo(0, -a * 1.25); g.lineTo(a * 0.85, a); g.lineTo(0, a * 0.5); g.lineTo(-a * 0.85, a); g.closePath();
    g.lineJoin = 'round'; g.lineWidth = r * 0.07; g.strokeStyle = C.encre; g.stroke(); g.fillStyle = '#fff'; g.fill();
    // Le nord, au bord du cadre.
    const k = 0.84 / Math.max(Math.abs(Math.sin(turn)), Math.abs(Math.cos(turn)));
    g.setTransform(1, 0, 0, 1, r + Math.sin(turn) * r * k, r - Math.cos(turn) * r * k);
    g.fillStyle = C.encre; g.fillRect(-r * 0.13, -r * 0.13, r * 0.26, r * 0.26);
    g.fillStyle = C.jaune; g.font = `700 ${r * 0.18}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', 0, r * 0.01);
  }

  // ---------- la ligne des quartiers, comme un plan de ligne de bus : on avance toujours vers la droite ----------
  let way = 0, stops = [], done = null, car = null, lit = -1;
  function drawLine(dir) {
    way = dir; lit = -1; const at = (s) => (dir > 0 ? s : L - s) / L;
    // Un quartier est marqué au milieu de sa portion de route. Deux noms trop proches : le second descend d'une ligne.
    el.ligne.innerHTML = '<i></i><i></i>' + D.map((d, i) => `<li style="left:${(at((d.s + (D[i + 1]?.s ?? L)) / 2) * 100).toFixed(2)}%"><span>${d.name}</span></li>`).join('') + '<b></b>';
    [, done] = el.ligne.children; car = el.ligne.lastElementChild; stops = [...el.ligne.querySelectorAll('li')];
    let end = -1e9; for (const li of dir > 0 ? stops : [...stops].reverse()) { const r = li.firstChild.getBoundingClientRect(); if (r.width && r.left < end + 8) { li.classList.add('deux'); end = -1e9; } else end = r.right; }
  }

  const aim = (from, to, dir) => (to - from) * dir;
  function words(p) {
    const q = route.district(p.s, p.dir), up = p.dir > 0;
    if (way !== p.dir) drawLine(p.dir);
    const t = clamp((up ? p.s : L - p.s) / L, 0, 1);
    setStyle(done, 'transform', `scaleX(${t.toFixed(4)})`); setStyle(car, 'transform', `translateX(${(t * 100).toFixed(2)}%)`);
    if (lit !== q.index) { stops[lit]?.classList.remove('ici'); stops[lit = q.index].classList.add('ici'); }
    setText(el.here, q.here.name);
    const next = up ? D[q.index + 1] : D[q.index - 1];
    setText(el.next, next ? `Ensuite ${next.name}` : 'Arrivée');
    setText(el.nextD, km(next ? aim(p.s, up ? next.s : D[q.index].s, p.dir) : game.remaining));
    let st = null; for (const s of route.sights) if (Math.abs(s.d) < 500 && aim(p.s, s.s, p.dir) > 0 && (!st || Math.abs(s.s - p.s) < Math.abs(st.s - p.s))) st = s;
    setText(el.vue, st ? st.name : ''); setText(el.vueD, st ? km(Math.abs(st.s - p.s)) : '');
    setText(el.time, clock(game.elapsed)); setText(el.score, num(ctx.score?.points ?? 0));
    const m = ctx.score?.multiplier ?? 1; setText(el.mult, m > 1 ? `×${m}` : '');
    const caught = Math.round(clamp(ctx.police?.catching ?? 0, 0, 1) * 20);
    if (el.stop._v !== caught) { el.stop._v = caught; el.stop.hidden = !caught; el.stop.lastElementChild.style.transform = `scaleX(${caught / 20})`; }
    const lim = ctx.police?.limit ?? route.limit(p.s); setText(el.limit, String(lim));
    const over = Math.abs(p.speed) * 3.6 > lim + 20; if (el.limit._o !== over) el.limit.classList.toggle('over', el.limit._o = over);
  }
  function engine(p, dt) {
    needle = damp(needle, clamp(p.rpm || 0, 0, 1), 18, dt); speed = damp(speed, Math.abs(p.speed) * 3.6, 22, dt);
    setStyle(el.tach, '--v', String(Math.round(needle * 200) / 2));
    const hot = needle > 0.86; if (el.tach._h !== hot) el.tach.classList.toggle('hot', el.tach._h = hot);
    setText(el.kmh, String(Math.round(speed))); setText(el.gear, p.speed < -0.5 ? 'R' : String(p.gear || 'N'));
    setStyle(tank, 'transform', `scaleX(${clamp(p.nitro ?? 0, 0, 1).toFixed(2)})`);
    if (el.nitro._on !== !!p.nitroOn) el.nitro.classList.toggle('on', el.nitro._on = !!p.nitroOn);
  }

  return {
    update(dt) {
      acc += dt; if (acc < 1 / 31) return;
      const p = ctx.player, d = Math.min(acc, 0.1); acc = 0;
      words(p); engine(p, d); drawMap(p);
    },
    resize() { dpr = Math.min(devicePixelRatio || 1, 2); way = 0; acc = 1; },
  };
}
