// Le garage : liste des voitures à gauche, fiche en bas, la voiture tourne dans la scène (caméra dans cameras.js).
import { CARS, carById } from './cars.js';
import { dec, setText } from './ui-hud.js';

const EXTRA = [['Jaune', '#ffd23f']];                    // s'ajoute aux teintes du modèle (ctx.hero.paints)
/** Mesurés sur la route avec physics.js : pointe en km/h, 0 à 100 en secondes. À refaire si les fiches de cars.js changent. */
const MEASURED = { gainde: [302, 3], ndar: [182, 5.4], medina: [172, 6.7], teranga: [169, 4.8], pickup: [162, 5.6], taxi: [159, 7.9], rapide: [121, 12] };
/** Fiche d'une voiture ; sans mesure, une estimation avec les formules de physics.js. Tenue en g. */
function sheet({ id, spec: q }) {
  const power = 418 * q.power, drag = 0.00069 * q.drag, grip = 13.5 * q.grip / 9.81;
  if (MEASURED[id]) return { top: MEASURED[id][0], sprint: MEASURED[id][1], grip };
  let v = 0, t = 0; while (v < 27.8 && t < 60) { v += (Math.min(9.9 * q.traction, power / Math.max(v, 1)) - drag * v * v - 0.12) * 0.02; t += 0.02; }
  return { top: Math.min(101 * q.gears, Math.cbrt(power / drag)) * 3.6, sprint: t, grip };
}
const SHEETS = new Map(CARS.map((c) => [c.id, sheet(c)]));
const best = (k, f) => f(...[...SHEETS.values()].map((s) => s[k]));

export const GARAGE = `
  <div class="g-col"><h1>garage<span class="pt">.</span></h1>
    <div class="g-liste" role="group" aria-label="Voitures">${CARS.map((c) => `<button type="button" data-car="${c.id}">${c.name}<small>${c.kind}</small></button>`).join('')}</div></div>
  <div class="g-passe"><button type="button" data-do="car-prev" aria-label="Voiture précédente"><svg viewBox="0 0 12 16" aria-hidden="true"><path d="M12 0v16L0 8z"/></svg></button><button type="button" data-do="car-next" aria-label="Voiture suivante"><svg viewBox="0 0 12 16" aria-hidden="true"><path d="M0 0v16l12-8z"/></svg></button></div>
  <div class="g-socle"><i class="bande"></i><div class="g-corps">
    <div aria-live="polite"><h2 class="g-nom"></h2><p class="g-text"></p></div>
    <dl class="g-fiche">${[['top', 'Vitesse'], ['sprint', '0 à 100'], ['grip', 'Tenue']].map(([k, t]) => `<div><dt>${t}</dt><i class="jauge bande" data-k="${k}"></i><dd class="mono"></dd></div>`).join('')}</dl>
    <form class="g-fin"><fieldset class="set g-teinte"><legend>Couleur</legend><div class="opts"></div></fieldset>
      <p class="g-fixe" hidden>Celle-ci garde sa peinture d’origine.</p>
      <div class="g-go"><button type="button" data-do="garage-back">retour</button><button type="button" class="primary" data-do="garage-ok">choisir</button></div></form>
  </div></div>`;

export function createGarage(root, ctx, sound) {
  const { settings, bus, game } = ctx, $ = (s) => root.querySelector(s);
  let before = null, shown = '';
  /** Dernière couleur choisie pour chaque voiture, sinon sa teinte d'origine. */
  const paintOf = (c) => settings.get('paints')?.[c.id] ?? c.paint;
  function swatches(c) {
    if (shown === c.id) return; shown = c.id;
    const list = [...(ctx.hero?.paints ?? []), ...EXTRA], own = list.find(([, v]) => v === c.paint);
    if (own) list.splice(list.indexOf(own), 1); list.unshift([own?.[0] ?? 'Teinte d’origine', c.paint]);
    $('.g-teinte .opts').innerHTML = list.map(([l, v]) => `<label title="${l}"><input type="radio" name="paint" value="${v}" aria-label="${l}"><span><b style="background:${v}"></b></span></label>`).join('');
  }
  const buttons = [...root.querySelectorAll('[data-car]')];

  function paint() {
    const c = carById(settings.get('car')), s = SHEETS.get(c.id);
    for (const b of buttons) b.setAttribute('aria-pressed', b.dataset.car === c.id);
    $('.g-nom').innerHTML = `${c.name.toLowerCase()}<span class="pt">.</span>`; setText($('.g-text'), c.text);
    const row = (k, part, text) => { const j = $(`[data-k=${k}]`); j.style.setProperty('--v', Math.round(part * 100)); setText(j.nextElementSibling, text); };
    row('top', s.top / best('top', Math.max), `${Math.round(s.top)} km/h`); row('sprint', best('sprint', Math.min) / s.sprint, `${dec(s.sprint)} s`); row('grip', s.grip / best('grip', Math.max), `${dec(s.grip, 2)} g`);
    swatches(c); $('.g-teinte').hidden = !c.paintable; $('.g-fixe').hidden = c.paintable;
    for (const i of root.querySelectorAll('[name=paint]')) i.checked = i.value === settings.get('paint');
  }
  function pick(id) {
    if (id === settings.get('car')) return;
    settings.set('car', id);
    const c = carById(id); if (c.paintable) settings.set('paint', paintOf(c));
    paint(); buttons.find((b) => b.dataset.car === id)?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  const turn = (n) => { const i = CARS.findIndex((c) => c.id === settings.get('car')); pick(CARS[(i + n + CARS.length) % CARS.length].id); };
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-car]'); if (b) { sound('click'); pick(b.dataset.car); } });
  root.addEventListener('change', (e) => { if (e.target.name === 'paint') { settings.set('paints', { ...settings.get('paints'), [settings.get('car')]: e.target.value }); settings.set('paint', e.target.value); } });
  root.querySelector('form').addEventListener('submit', (e) => e.preventDefault());
  bus.on('setting', ({ key }) => { if (key === 'car' || key === 'paint') paint(); });
  paint();
  return {
    turn, open() { before = { car: settings.get('car'), paint: settings.get('paint'), paints: settings.get('paints') }; paint(); },
    ok: () => game.toMenu(),
    cancel() { if (before) { settings.set('paints', before.paints); settings.set('car', before.car); settings.set('paint', before.paint); } game.toMenu(); },
  };
}
