// Menu, garage, pause, arrivée, photo, ralenti, messages et commandes tactiles. La conduite est dans ui-hud.js, la carte dans ui-map.js, le garage dans ui-garage.js.
import { clamp } from './core.js';
import { carById } from './cars.js';
import { createMap } from './ui-map.js';
import { createHud, HUD, km, clock, num, setText } from './ui-hud.js';
import { createGarage, GARAGE } from './ui-garage.js';

const TIMES = [['sunrise', 'Matin'], ['noon', 'Midi'], ['golden', 'Coucher'], ['night', 'Nuit']];
const WEATHERS = [['clear', 'Clair'], ['wet', 'Mouillé'], ['rain', 'Pluie'], ['dust', 'Harmattan']];
const KEYS = [['Z Q S D, flèches', 'conduire'], ['A, E', 'regarder à gauche, à droite'], ['glisser', 'regarder autour'], ['B', 'regarder derrière'], ['Maj', 'nitro'], ['Espace', 'frein à main'], ['C', 'changer de caméra'], ['H', 'klaxon'], ['L', 'phares'],
  ['R', 'radio suivante'], ['T', 'heure'], ['Y', 'météo'], ['P', 'photo'], ['V', 'ralenti'], ['F', 'plein écran'], ['Entrée', 'revenir sur la route'], ['Échap', 'pause']];
const PAD = [['RT, LT', 'accélérer, freiner'], ['stick gauche', 'tourner'], ['stick droit', 'regarder autour'], ['LB', 'regarder derrière'], ['A, RB', 'nitro'], ['B, X', 'frein à main'], ['Y', 'changer de caméra'], ['clic stick gauche', 'klaxon'], ['clic stick droit', 'ralenti'],
  ['croix haut', 'phares'], ['croix droite', 'radio suivante'], ['croix bas, gauche', 'heure, météo'], ['View', 'revenir sur la route'], ['Menu', 'pause']];
const touches = () => [['clavier', KEYS], ['manette Xbox', PAD]].map(([nom, l]) => `<section class="${l === PAD ? 'pad' : 'clavier'}"><div class="famille">${nom}</div>${l.filter(([k]) => k !== 'F' || document.fullscreenEnabled).map(([k, t]) => `<div><dt>${k}</dt><dd>${t}</dd></div>`).join('')}</section>`).join('');
const GITHUB = 'https://github.com/Sorooty';

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const title = (t) => `${esc(t)}<span class="pt">.</span>`;
// « aux Mamelles », « de la Médina » : le nom des lieux avec sa préposition.
const FEMININE = /^(Médina|Place|Porte)/;
const to = (n) => (n.startsWith('Les ') ? `aux ${n.slice(4)}` : n === 'Plateau' ? 'au Plateau' : FEMININE.test(n) ? `à la ${n}` : `à ${n}`);
const from = (n) => (n.startsWith('Les ') ? `des ${n.slice(4)}` : n === 'Plateau' ? 'du Plateau' : FEMININE.test(n) ? `de la ${n}` : `de ${n}`);
const upper = (t) => t[0].toUpperCase() + t.slice(1);

const radios = (key, name, options, cls = '') => `<fieldset class="set ${cls}"><legend>${name}</legend><div class="opts">${options.map(([v, label]) =>
  `<label><input type="radio" name="${key}" value="${v}"><span>${label}</span></label>`).join('')}</div></fieldset>`;

export async function create(ctx) {
  const { route, bus, settings, game } = ctx, D = route.districts, LAST = D.length - 1, FROM = D[0], TO = D[LAST];
  const ui = document.getElementById('ui'), body = document.body, calm = matchMedia('(prefers-reduced-motion: reduce)');
  const stations = () => ctx.audio?.stations ?? [];

  ui.innerHTML = `
  <div class="hud" role="group" aria-label="Conduite">${HUD}</div>
  <div class="toasts" role="status" aria-live="polite"></div>
  <div class="flash"></div>
  <div class="touch">
    <button type="button" class="t-pause" aria-label="Pause"><i></i></button>
    <div class="t-tools"><button type="button" data-do="camera" aria-label="Changer de caméra"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7.5h4L9 5h6l2 2.5h4V19H3z"/><circle cx="12" cy="13" r="3.6"/></svg></button>
      <button type="button" data-do="reset" aria-label="Revenir sur la route"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11a7.5 7.5 0 1 1 1.5 6M4 5v6h6"/></svg></button></div>
    <div class="t-steer" role="group" aria-label="Direction"><i></i><i></i><b></b></div>
    <div class="t-pedals"><button type="button" data-pedal="nitro">nitro</button><button type="button" data-pedal="brake">frein</button><button type="button" data-pedal="throttle">gaz</button></div>
  </div>
  <main class="menu" aria-label="Menu">
    <div class="m-vide"></div>
    <section class="m-socle"><i class="bande"></i><div class="m-corps">
      <h1></h1>
      <div class="m-dit"><p class="m-sub"></p><p class="m-state" role="status"></p><div class="m-buttons"></div></div>
      <p class="m-signe">fait par <a href="${GITHUB}" target="_blank" rel="noopener">Sensey</a></p>
    </div></section>
    <section class="m-col">
      <div class="m-tabs" role="group" aria-label="Panneau"><button type="button" data-tab="bilan" hidden>résultats</button><button type="button" data-tab="trajet">trajet</button><button type="button" data-tab="reglages">réglages</button><button type="button" data-tab="touches">touches</button></div>
      <div class="m-vue v-bilan" data-vue="bilan"></div>
      <div class="m-vue v-trajet" data-vue="trajet">
        <canvas class="m-map" role="img" aria-label="Carte de la Corniche Ouest de Dakar. Choisis un départ ici ou dans la liste."></canvas>
        <div class="m-route"><label class="champ m-start"><span>Départ</span><select>${D.map((d, i) => `<option value="${i}">${esc(d.name)}</option>`).join('')}</select></label>
          <button type="button" class="m-sens" data-do="flip"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 21V4M3 9l5-5 5 5M16 3v17M11 15l5 5 5-5"/></svg><span><i>vers </i><b></b></span></button></div></div>
      <form class="m-vue v-reglages" data-vue="reglages">
        ${radios('time', 'Heure', TIMES)}${radios('weather', 'Météo', WEATHERS)}${radios('traffic', 'Trafic', [['calm', 'Calme'], ['normal', 'Normal'], ['heavy', 'Dense']])}
        <div class="paire">${radios('police', 'Police', [[true, 'Oui'], [false, 'Non']])}${radios('blur', 'Flou de vitesse', [[true, 'Léger'], [false, 'Non']])}</div>${radios('quality', 'Image', [['fast', 'Rapide'], ['auto', 'Auto'], ['best', 'Belle']])}
        <div class="son"><label><span>Son</span><input type="range" name="volume" min="0" max="100"><output class="mono"></output></label>
          <label><span>Radio</span><input type="range" name="radioVolume" min="0" max="100"><output class="mono"></output></label>
          <label class="m-radio"><span>Station</span><select name="station"></select></label></div>
      </form>
      <dl class="m-vue v-touches" data-vue="touches" tabindex="0" aria-label="Touches">${touches()}</dl>
    </section>
  </main>
  <main class="garage" aria-label="Garage">${GARAGE}</main>
  <form class="bar photo" aria-label="Photo"><i class="bande"></i><div class="bar-corps">
    <h2>${title('photo')}</h2>${radios('p-time', 'Heure', TIMES)}${radios('p-weather', 'Météo', WEATHERS)}
    <label class="champ p-fov"><span>Focale</span><input type="range" name="fov" min="12" max="95" value="45" aria-label="Angle de vue en degrés"><output class="mono"></output></label>
    <div class="bar-end"><button type="button" data-do="photo-back">retour</button><button type="button" data-do="photo-hide">masquer</button><button type="button" class="primary" data-do="photo-save">déclencher</button></div>
    <p></p></div>
  </form>
  <div class="bar replay" role="group" aria-label="Ralenti"><i class="bande jauge"></i><div class="bar-corps">
    <h2>${title('ralenti')}</h2><span class="r-time mono"></span>
    <div class="bar-end"><button type="button" data-do="replay-slow"></button><button type="button" data-do="replay-cam">autre plan</button><button type="button" class="primary" data-do="replay-back">retour</button></div></div>
  </div>
  <div class="shot" role="dialog" aria-modal="true" aria-label="Ta photo" hidden><img alt="Photo prise dans le jeu"><p>Pour la garder : appui long sur l’image, ou clic droit puis « Enregistrer l’image ».</p><button type="button" class="primary" data-do="shot-close">fermer</button></div>
  <p class="credit">Données © OpenStreetMap contributors (ODbL). Relief : AWS Terrain Tiles, SRTM.</p>
  <div class="volet" aria-hidden="true"></div>`;

  const $ = (s) => ui.querySelector(s), menu = $('.menu'), select = $('.m-start select'), panel = $('.v-reglages'), photoBar = $('.photo'), garageEl = $('.garage');
  const sound = (kind) => ctx.audio?.ui?.(kind);
  const hud = createHud($('.hud'), ctx), garage = createGarage(garageEl, ctx, sound);

  // Le départ du trajet en cours, pour recommencer.
  const run = { start: 0, dir: 1 };
  bus.on('run:start', () => { Object.assign(run, { start: settings.get('start'), dir: game.dir }); heat(0); chip.hidden = true; });

  // ---------- menu ----------
  // Départ et sens. Au menu la voiture se déplace tout de suite ; pendant un trajet il faut valider.
  const sel = { start: settings.get('start'), dir: settings.get('dir') };
  const inRun = () => game.state === 'pause' || game.state === 'finish';
  const inMenu = () => game.state === 'menu' || inRun();
  const changed = () => inRun() && (sel.start !== run.start || sel.dir !== run.dir);
  const startS = (i, dir) => (dir > 0 ? D[i].s + 60 : (D[i + 1]?.s ?? route.length) - 60);
  const endOf = (dir) => (dir > 0 ? TO.name : FROM.name);
  const map = createMap($('.m-map'), ctx, (i) => { sound('click'); choose(i, sel.dir); });

  let tab = 'trajet';
  function show(name) {
    tab = name;
    for (const b of ui.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed', b.dataset.tab === name);
    for (const v of ui.querySelectorAll('[data-vue]')) v.hidden = v.dataset.vue !== name;
    if (name === 'trajet') layout();
  }
  function choose(start, dir) {
    start = clamp(start | 0, 0, LAST);
    // Faire demi-tour au premier quartier ne laisserait pas de route : on part de l'autre bout.
    if (dir !== sel.dir && start === (dir > 0 ? LAST : 0)) start = dir > 0 ? 0 : LAST;
    sel.start = start; sel.dir = dir;
    if (game.state === 'menu') { settings.set('dir', dir); settings.set('start', start); game.place(); }
    paintMenu();
  }
  function go(start, dir) { settings.set('dir', dir); settings.set('start', start); sweep(); game.start(); }

  const button = (act, label, primary) => `<button type="button" data-do="${act}"${primary ? ' class="primary"' : ''}>${esc(label)}</button>`;
  let buttonsHtml = '';
  // Plein écran : sur ordinateur, et seulement là où le navigateur le permet.
  const full = () => !!document.fullscreenElement;
  const fullButton = () => (document.fullscreenEnabled && !matchMedia('(pointer: coarse)').matches ? button('full', full() ? 'quitter le plein écran' : 'plein écran') : '');
  function toggleFull() { if (document.fullscreenEnabled) (full() ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' })).catch(() => {}); }
  document.addEventListener('fullscreenchange', () => {
    // Échap reste la pause du jeu quand le navigateur sait la rendre ; un appui long quitte toujours.
    if (full()) navigator.keyboard?.lock?.(['Escape']).catch(() => {}); else navigator.keyboard?.unlock?.();
    const had = document.activeElement?.dataset?.do === 'full'; paintMenu(); if (had) $('[data-do=full]')?.focus({ preventScroll: true });
  });
  function paintMenu() {
    const st = game.state; if (!inMenu()) return;
    const p = ctx.player, here = route.district(p.s, p.dir).here, moved = changed(), start = D[sel.start].name;
    select.value = sel.start; setText($('.m-sens b'), endOf(sel.dir)); $('.m-sens').setAttribute('aria-label', `Vers ${endOf(sel.dir)}. Inverser le sens`);
    $('.m-corps h1').innerHTML = title(st === 'finish' ? 'arrivée' : st === 'pause' ? 'pause' : 'corniche');
    const togo = (sel.dir > 0 ? route.length - startS(sel.start, 1) : startS(sel.start, -1)) - route.FINISH, trip = `${upper(from(start))} ${to(endOf(sel.dir))}, ${km(togo)}`;
    setText($('.m-sub'), moved || st === 'menu' ? trip : st === 'pause' ? `${here.name}, encore ${km(game.remaining)} jusqu’${to(endOf(game.dir))}` : `Te voilà ${to(endOf(game.dir))}.`);
    setText($('.m-state'), st === 'menu' ? `Au volant : ${carById(settings.get('car')).name}` : moved ? 'Nouveau départ, le trajet en cours s’arrête.' : '');
    const replay = ctx.replay?.length >= 2 ? button('replay', 'ralenti') : '';
    const html = st === 'menu' ? button('start', 'conduire', true) + button('garage', 'garage') + button('photo', 'photo') + fullButton()
      : (moved ? button('start', 'partir', true) : st === 'pause' ? button('resume', 'continuer', true) : button('back', 'refaire en sens inverse', true))
        + button('again', st === 'pause' ? 'recommencer' : 'rejouer') + replay + (st === 'pause' ? button('photo', 'photo') : '') + button('menu', 'menu') + fullButton();
    if (html !== buttonsHtml) $('.m-buttons').innerHTML = buttonsHtml = html;
    if (tab !== 'trajet') return;
    const at = startS(sel.start, sel.dir);
    map.draw(st === 'menu' || moved ? { from: at, car: at, to: sel.dir > 0 ? route.length : 0, dir: sel.dir, pick: sel.start }
      : { from: game.startS, car: p.s, to: game.dir > 0 ? route.length : 0, dir: game.dir, pick: st === 'pause' ? route.district(p.s, p.dir).index : -1 });
  }
  bus.on('finish', (e) => {
    const s = ctx.score ?? {}, rows = [['Temps', clock(e.time)], ['Vitesse max', `${Math.round(e.topSpeed * 3.6)} km/h`], ['Moyenne', `${Math.round(e.distance / Math.max(e.time, 1) * 3.6)} km/h`], ['Dépassements', num(s.overtakes ?? 0)], ['Frôlements', num(s.nearMisses ?? 0)], ['Meilleure série', num(s.topCombo ?? 0)]];
    $('.v-bilan').innerHTML = `<p class="b-points mono">${num(s.points ?? 0)}</p><p class="b-record">${s.isRecord ? '<span class="neuf">points, nouveau record</span>' : s.best ? `points. Le record est à ${num(s.best)}.` : 'points'}</p><dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  });

  // D'où viennent la photo et le ralenti, pour y revenir.
  let back = 'menu';
  const leave = () => (game.state === 'replay' && ctx.replay?.stop ? ctx.replay.stop() : back === 'drive' ? game.resume() : game.set(back));
  const ACTIONS = {
    start: () => go(sel.start, sel.dir), resume: () => game.resume(), again: () => go(run.start, run.dir), flip: () => choose(sel.start, -sel.dir),
    back: () => go(game.dir > 0 ? LAST : 0, -game.dir), menu: () => game.toMenu(), photo: () => game.set('photo'), garage: () => { sweep(); game.garage(); },
    'garage-ok': () => garage.ok(), 'garage-back': () => garage.cancel(), 'car-prev': () => garage.turn(-1), 'car-next': () => garage.turn(1),
    replay: () => ctx.replay?.start(), full: toggleFull,
    camera: () => ctx.cameras?.next?.(), reset: () => ctx.player.reset?.(),
    'photo-back': leave, 'photo-hide': () => { body.classList.add('bare'); document.activeElement?.blur(); frame(); }, 'photo-save': savePhoto,
    'replay-back': leave, 'replay-cam': () => ctx.cameras?.cut?.(), 'replay-slow': () => ctx.replay?.setRate?.(ctx.replay.rate === 1 ? 0.5 : 1),
    'shot-close': () => { $('.shot').hidden = true; $('.shot img').removeAttribute('src'); $('[data-do=photo-save]').focus({ preventScroll: true }); },
  };
  // Juste après l'arrivée ou un ralenti, les touches de conduite sont ignorées : elles ne doivent pas valider un bouton par accident.
  let quiet = 0, focusT = 0;
  const calmKeys = () => performance.now() < quiet;
  // Un clic de détail 0 vient d'une touche ou d'une manette, jamais d'une souris ou d'un doigt.
  ui.addEventListener('click', (e) => { if (e.detail === 0 && calmKeys()) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  addEventListener('keydown', (e) => { if (e.repeat && /^(Enter|Space)$/.test(e.code) && e.target.closest?.('button')) e.preventDefault(); }, true);
  ui.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab]')?.dataset.tab; if (t) { sound('click'); show(t); paintMenu(); return; }
    const act = e.target.closest('[data-do]')?.dataset.do; if (act) { sound(/-back|close|^menu$/.test(act) ? 'back' : 'click'); ACTIONS[act]?.(); }
  });
  ui.addEventListener('change', (e) => { if (e.target.type !== 'range') sound('click'); });
  ui.addEventListener('pointerover', (e) => { const b = e.target.closest('button, select, .opts label'); if (b && e.pointerType === 'mouse' && !b.contains(e.relatedTarget)) sound('hover'); });
  // Entrée et Espace sur un bouton de barre ne font que ce bouton ; pendant un ralenti ce sont aussi des touches du jeu.
  ui.addEventListener('keydown', (e) => { if (/^(Enter|Space)$/.test(e.code) && e.target.closest('.bar button, .shot button, a')) e.stopPropagation(); });
  select.addEventListener('change', () => choose(+select.value, sel.dir));

  // ---------- réglages ----------
  const TYPED = { police: (v) => v === 'true', blur: (v) => v === 'true', volume: (v) => v / 100, radioVolume: (v) => v / 100, station: Number };
  const showStations = () => { panel.station.innerHTML = stations().map((s, i) => `<option value="${i}">${esc(s.name ?? s)}</option>`).join(''); $('.m-radio').hidden = !stations().length; };
  function showSettings() {
    const all = settings.all();
    for (const form of [panel, photoBar]) for (const i of form.querySelectorAll('input[type=radio]')) i.checked = i.value === String(all[i.name.replace('p-', '')]);
    for (const k of ['volume', 'radioVolume']) { const i = panel[k], v = Math.round(all[k] * 100); i.value = v; i.style.setProperty('--v', v + '%'); setText(i.nextElementSibling, String(v)); }
    if (stations().length) panel.station.value = all.station % stations().length;
  }
  const onSetting = (e) => { const k = e.target.name.replace('p-', ''); if (k !== 'fov') settings.set(k, (TYPED[k] ?? String)(e.target.value)); };
  for (const form of [panel, photoBar]) { form.addEventListener('input', onSetting); form.addEventListener('submit', (e) => e.preventDefault()); }
  bus.on('setting', showSettings);

  // ---------- photo ----------
  const fov = photoBar.fov;
  const lens = () => { fov.style.setProperty('--v', ((fov.value - fov.min) / (fov.max - fov.min)) * 100 + '%'); setText(fov.nextElementSibling, `${fov.value}°`); };
  fov.addEventListener('input', () => { lens(); if (ctx.cameras?.photo) ctx.cameras.photo.fov = +fov.value; });
  const unhide = () => { if (body.classList.contains('bare')) { body.classList.remove('bare'); frame(); } };
  addEventListener('pointerdown', unhide); addEventListener('keydown', unhide);
  function savePhoto() {
    // Sur la photo la voiture revient au centre ; l'image n'est lisible que dans la même tâche que le rendu.
    const cam = ctx.cameras; if (cam) { Object.assign(cam.free, { x: 0, y: 0, w: 1, h: 1 }); cam.update(0); }
    if (ctx.post?.render) ctx.post.render(); else ctx.renderer.render(ctx.scene, ctx.camera);
    $('.shot img').src = ctx.canvas.toDataURL('image/jpeg', 0.94);
    $('.shot').hidden = false; $('.shot button').focus(); frame();
  }

  // ---------- messages, frôlements, police, flash du radar ----------
  const toasts = $('.toasts'), chip = $('.h-chip');
  const move = (el, start, ms) => { if (!calm.matches) el.animate([start, { opacity: 1, transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.2,.9,.25,1)' }); };
  function toast({ text, sub, kind = '' }) {
    if (kind) toasts.querySelector(`.k-${kind}`)?.remove();      // un message remplace le précédent du même genre
    const t = document.createElement('div'); t.className = `toast k-${kind}`;
    t.innerHTML = `<b>${esc(text)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}`;
    toasts.append(t); while (toasts.children.length > 3) toasts.firstChild.remove();
    move(t, { opacity: 0, transform: 'translateX(-1rem)' }, 200);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 200); }, 3200);
  }
  bus.on('toast', toast);
  bus.on('station', ({ station: q }) => { if (game.state === 'drive' && Math.abs(q.d) < 500) toast({ text: q.name, sub: q.d * ctx.player.dir < 0 ? 'à gauche' : 'à droite', kind: 'lieu' }); });
  bus.on('district', () => { if (game.state === 'drive') move($('.h-here'), { opacity: 0.2, transform: 'translateX(-.8rem)' }, 320); });
  const showRadio = (r) => { if (r?.name) toast({ text: r.name, sub: r.title, kind: 'radio' }); };
  bus.on('radio', (r) => { if (game.state === 'drive') showRadio(r); });
  bus.on('run:start', () => { const now = ctx.audio?.now; if (now?.station < stations().length - 1) showRadio(now); });     // la dernière station est « éteinte »
  let level = 0;
  function heat(n) {
    level = n; const el = $('.h-heat'); el.hidden = !n; el.setAttribute('aria-label', `Police, niveau ${n} sur 3`);
    el.innerHTML = 'police' + [1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('');
  }
  bus.on('police', ({ level: n = 0 }) => { if (n !== level) heat(n); });       // police.js envoie lui-même les messages
  bus.on('flash', () => $('.flash').animate([{ opacity: calm.matches ? 0.2 : 0.8 }, { opacity: 0 }], { duration: 380, easing: 'ease-out' }));
  let chipT = 0;
  bus.on('nearmiss', (e) => {
    setText(chip.children[0], e.combo > 1 ? `${e.combo} de suite` : ''); setText(chip.children[1], `+${num(e.points)}`);
    chip.hidden = false; move(chip, { opacity: 0.4, transform: 'scale(1.12)' }, 180);
    clearTimeout(chipT); chipT = setTimeout(() => { chip.hidden = true; }, 2200);
  });
  // Un pan peint traverse l'écran au départ et à l'entrée du garage, le temps que le décor se charge.
  const volet = $('.volet');
  function sweep() { if (!calm.matches) volet.animate([{ visibility: 'visible', transform: 'translateX(-15vw)' }, { visibility: 'visible', transform: 'translateX(170vw)' }], { duration: 620, easing: 'ease-in' }); }

  // ---------- tactile ----------
  const coarse = matchMedia('(pointer: coarse)'), setTouch = () => { body.classList.toggle('coarse', coarse.matches); $('.photo p').textContent = coarse.matches ? 'Un doigt pour tourner, deux pour zoomer.' : 'Glisser pour tourner, molette pour zoomer, clic droit pour se déplacer.'; };
  setTouch(); coarse.addEventListener('change', setTouch);
  const touch = { steer: 0, throttle: 0, brake: 0, nitro: 0 };
  const steer = $('.t-steer'), knob = $('.t-steer b');
  const turn = (e) => { const r = steer.getBoundingClientRect(); touch.steer = clamp(((e.clientX - r.left) / r.width - 0.5) * 2.6, -1, 1); knob.style.transform = `translateX(${touch.steer * 0.3 * r.width}px)`; };
  const press = (el, down, up) => {
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch {} el.classList.add('held'); down(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, () => { el.classList.remove('held'); up(); });
  };
  press(steer, turn, () => { touch.steer = 0; knob.style.transform = ''; });
  steer.addEventListener('pointermove', (e) => { if (steer.classList.contains('held')) turn(e); });
  for (const b of ui.querySelectorAll('[data-pedal]')) press(b, () => { touch[b.dataset.pedal] = 1; }, () => { touch[b.dataset.pedal] = 0; });
  $('.t-pause').addEventListener('click', () => { sound('click'); game.pause(); });
  $('.touch').addEventListener('contextmenu', (e) => e.preventDefault());
  if (ctx.input) ctx.input.touch = touch;

  // ---------- touches (input.js les envoie sur le bus) ----------
  const cycle = (key, list) => { const i = list.findIndex(([v]) => v === settings.get(key)), [v, label] = list[(i + 1) % list.length]; settings.set(key, v); if (game.state === 'drive') toast({ text: label, kind: 'ciel' }); };
  let replayLeft = -1;                                        // replay.js s'arrête lui-même sur Échap : le même appui ne doit pas aussi mettre en pause
  bus.on('key', ({ code }) => {
    const st = game.state;
    if (code === 'KeyF') return toggleFull();
    if (replayLeft === ctx.time) return;
    if (!$('.shot').hidden) { if (code === 'Escape') { sound('back'); ACTIONS['shot-close'](); } return; }
    if (code === 'Escape' || code === 'KeyM') {
      sound('back');
      if (st === 'drive') game.pause(); else if (st === 'pause') game.resume(); else if (st === 'photo') leave(); else if (st === 'garage') garage.cancel(); else if (st === 'menu') { show('trajet'); paintMenu(); }
    } else if (st === 'garage' && (code === 'ArrowLeft' || code === 'ArrowRight')) { sound('click'); garage.turn(code === 'ArrowLeft' ? -1 : 1); }
    else if (code === 'KeyG' && st === 'menu') ACTIONS.garage();
    else if (code === 'KeyP') { if (st === 'photo') leave(); else if (['drive', 'pause', 'menu'].includes(st)) game.set('photo'); }
    else if (code === 'KeyT') cycle('time', TIMES);
    else if (code === 'KeyY') cycle('weather', WEATHERS);
    else if (code === 'Enter' && (inMenu() || st === 'garage') && !calmKeys()) {
      // Sur une vraie touche Entrée le navigateur clique déjà le bouton ciblé ; pour une manette il faut le faire ici.
      const f = document.activeElement?.closest?.('button, a');
      if (!f || !ctx.input?.held?.has('Enter')) (f ?? $(st === 'garage' ? '.g-go .primary' : '.m-buttons .primary')).click();
    }
  });

  // ---------- état et taille ----------
  /** Dit aux caméras quelle partie de l'image reste libre, pour y placer la voiture. */
  function frame() {
    const cam = ctx.cameras, W = innerWidth, H = innerHeight; if (!cam?.free) return;
    let l = 0, t = 0, r = W, b = H; const box = (s) => $(s).getBoundingClientRect();
    if (game.state === 'garage') { b = box('.g-socle').top; const c = box('.g-col'); if (c.height > H * 0.6) l = c.right; else t = c.bottom; }
    else if (inMenu()) { const c = $('.m-vide'); r = c.offsetWidth; b = c.offsetHeight; }
    else if (game.state === 'photo' && !body.classList.contains('bare')) { b = box('.photo').top; if (b > H * 0.7) b = H; }
    Object.assign(cam.free, { x: (l + r) / W - 1, y: 1 - (t + b) / H, w: (r - l) / W, h: (b - t) / H });
  }
  function layout() {
    frame();
    if (tab !== 'trajet') return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), c = $('.m-map'), w = c.clientWidth, h = c.clientHeight, small = h < 300;
    map.resize(w, h, { l: w * 0.19, r: w * 0.19, t: small ? 14 : 2.4 * rem, b: small ? 14 : 2.4 * rem }, small ? 11 : Math.max(12, 0.88 * rem));
    paintMenu();
  }
  const focusPrimary = () => { if (!ui.contains(document.activeElement)) $(game.state === 'garage' ? '.g-go .primary' : '.m-buttons .primary')?.focus({ preventScroll: true }); };
  /** wait : ms pendant lesquelles les touches ne valident rien. */
  function enter(wait = 0) {
    showSettings(); paintMenu(); layout(); menu.scrollTop = 0;
    document.activeElement?.blur?.();
    quiet = performance.now() + wait;
    if (wait) focusT = setTimeout(focusPrimary, wait); else focusPrimary();
  }
  bus.on('state', ({ state, from: was }) => {
    if (was === 'replay') replayLeft = ctx.time;
    if ((state === 'photo' || state === 'replay') && was !== 'photo' && was !== 'replay') back = was;
    body.classList.remove('bare');
    if (state === 'menu') Object.assign(sel, { start: settings.get('start'), dir: settings.get('dir') });
    if (inRun() && was === 'drive') Object.assign(sel, { start: run.start, dir: run.dir });
    lens(); $('[data-tab=bilan]').hidden = state !== 'finish';
    clearTimeout(focusT); quiet = 0;
    if (inMenu()) { if (state === 'finish') show('bilan'); else if (was === 'drive' || tab === 'bilan') show('trajet'); enter(was === 'replay' ? 400 : state === 'finish' && was === 'drive' ? 1500 : 0); }
    if (state === 'photo') frame();
    if (state === 'garage') { garage.open(); frame(); document.activeElement?.blur?.(); focusPrimary(); }
    if (state === 'drive') { document.activeElement?.blur(); hud.resize(); }
  });
  // À l'arrivée le bilan attend que la voiture soit garée : ui.css montre le noir puis le menu.
  bus.on('arrival', ({ phase }) => { body.dataset.arrivee = phase; if (phase === 'garee' && game.state === 'finish') enter(500); });
  bus.on('teleport', () => { if (game.state === 'menu') paintMenu(); });
  bus.on('setting:car', () => { if (game.state === 'garage') frame(); });
  bus.on('ready', () => { showStations(); enter(); });
  document.fonts?.addEventListener?.('loadingdone', () => { if (inMenu()) layout(); else hud.resize(); });
  show('trajet');

  const gauge = $('.replay .jauge');
  function replayBar() {
    const r = ctx.replay; if (!r) return;
    setText($('.r-time'), `${clock(r.time || 0)} / ${clock(r.length || 0)}`);
    const v = String(Math.round((r.time / (r.length || 1)) * 400) / 4); if (gauge._w !== v) gauge.style.setProperty('--v', gauge._w = v);
    setText($('[data-do=replay-slow]'), r.rate === 1 ? 'au ralenti' : 'vitesse réelle');
  }
  // La caméra photo change aussi de focale au clavier.
  function photoLens() { const v = Math.round(ctx.cameras?.photo?.fov ?? ctx.camera.fov); if (+fov.value !== v) { fov.value = v; lens(); } }

  ctx.ui = { toast, choose, map, show };
  return {
    update(dt) { if (game.state === 'drive') hud.update(dt); else if (game.state === 'replay') replayBar(); else if (game.state === 'photo') photoLens(); },
    resize() { hud.resize(); layout(); },
  };
}
