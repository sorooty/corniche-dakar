// Conduit toute la route en simulation, sans trafic, dans les deux sens. Usage : node outils/parcours.mjs [vitesses en km/h]
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
const base = new URL('../public/', import.meta.url), three = new URL('vendor/three.module.js', base).href;
register('data:text/javascript,' + encodeURIComponent(`export const resolve = (s, c, n) => s === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true, format: 'module' } : n(s, c);`));
const { createRoute } = await import(new URL('js/route.js', base)), { createPhysics } = await import(new URL('js/physics.js', base));
const data = (n) => JSON.parse(readFileSync(new URL(`data/${n}.json`, base))), r = createRoute(data('route'), data('relief'));
const vitesses = process.argv.slice(2).map(Number); if (!vitesses.length) vitesses.push(50, 70, 90, 150);
for (const dir of [1, -1]) for (const k of vitesses) {
  const contacts = [], c = createPhysics(r, (t) => { if (/crash|scrape|putback/.test(t)) contacts.push(`${t}@${c.s | 0}`); }), v = k / 3.6; let t = 0;
  c.place(dir > 0 ? 60 : r.length - 60, dir);
  while ((dir > 0 ? c.s < r.length - 60 : c.s > 60) && t < 2000) { c.step(1 / 60, { steer: c.autoSteer(r.laneD(c.s, 1, dir)), throttle: c.vx < v ? .6 : 0, brake: c.vx > v + 1 ? .4 : 0 }, 1); t += 1 / 60; }
  console.log(dir > 0 ? 'aller ' : 'retour', `${k} km/h`, `${t | 0} s`, 'contacts', contacts.length, contacts.slice(0, 4).join(' '));
}
