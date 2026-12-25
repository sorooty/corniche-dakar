// Sound: unlocks on the first gesture, mixes the game sounds (audio-world.js) and the radio (audio-radio.js), follows game state and settings.
import { clamp } from './core.js';
import { createWorld } from './audio-world.js';
import { createRadio, STATION_NAMES } from './audio-radio.js';

const RADIO = { drive: 1, replay: 0.8, photo: 0.6, menu: 0.55, finish: 0.35 };    // pause: silent

export function create(ctx) {
  const { bus, settings, game } = ctx;
  let ac = null, world = null, radio = null, master = null, radioGain = null, uiBus = null, sleep = 0;
  const wanted = () => !document.hidden && game.state !== 'pause';
  const curve = (v) => clamp(+v || 0, 0, 1) ** 1.6;                                // sliders feel even to the ear
  const station = () => clamp(settings.get('station') | 0, 0, STATION_NAMES.length - 1);

  const audio = {
    /** For the settings menu. The last one is "Radio off". */
    stations: STATION_NAMES.map((name) => ({ name })),
    now: { station: station(), name: STATION_NAMES[station()], title: '' },
    /** kind: 'click' | 'hover' | 'back' */
    ui(kind = 'click') {
      if (!ac || !world || document.hidden) return;
      if (ac.state !== 'running') { ac.resume(); rest(450); }                       // the pause menu wakes the sound just for its click
      world.play.ui(kind, uiBus);
    },
    update(dt) { if (ac?.state === 'running') world?.update(dt); },
  };

  function levels() {
    if (!ac) return;
    const t = ac.currentTime;
    master.gain.setTargetAtTime(curve(settings.get('volume')) * 1.5, t, 0.05);
    radioGain.gain.setTargetAtTime(curve(settings.get('radioVolume')) * 2 * (RADIO[game.state] ?? 0), t, game.state === 'pause' ? 0.05 : 0.25);
  }
  /** Suspends after the fade-out. */
  function rest(ms) { clearTimeout(sleep); sleep = setTimeout(() => { if (!wanted()) ac.suspend(); }, ms); }
  function follow() {
    if (!ac) return;
    levels();
    if (wanted()) { clearTimeout(sleep); if (ac.state !== 'running') ac.resume(); }
    else { world?.fade(0); if (document.hidden) ac.suspend(); else rest(350); }
  }

  async function unlock() {
    if (ac) { if (wanted() && ac.state !== 'running') ac.resume(); return; }
    ac = new AudioContext({ latencyHint: 'interactive' });
    // The compressor works as limiter; Chrome adds make-up gain (+3.4 dB at these settings), the gain after it takes that back.
    const mix = ac.createGain(), limiter = ac.createDynamicsCompressor(), trim = ac.createGain();
    limiter.threshold.value = -6; limiter.knee.value = 4; limiter.ratio.value = 20; limiter.attack.value = 0.002; limiter.release.value = 0.15; trim.gain.value = 0.8;
    master = ac.createGain(); master.gain.value = 0; radioGain = ac.createGain(); radioGain.gain.value = 0; uiBus = ac.createGain();
    for (const g of [radioGain, uiBus]) g.connect(mix);
    mix.connect(master).connect(limiter).connect(trim).connect(ac.destination);
    ac.resume(); levels();
    radio = createRadio(ac, radioGain, (e) => { audio.now = e; bus.emit('radio', e); });
    radio.tune(station(), { sweep: false }); radio.pump();
    setInterval(() => { if (ac.state === 'running' && settings.get('radioVolume') > 0) radio.pump(); }, 150);
    world = await createWorld(ac, ctx, mix);
    follow();
  }
  for (const type of ['pointerdown', 'pointerup', 'keydown', 'touchend']) addEventListener(type, unlock, { capture: true, passive: true });

  bus.on('state', follow);
  document.addEventListener('visibilitychange', follow);
  bus.on('setting:volume', levels); bus.on('setting:radioVolume', levels);
  bus.on('setting:station', () => { if (radio) { radio.tune(station()); radio.pump(); } else audio.now = { station: station(), name: STATION_NAMES[station()], title: '' }; });
  bus.on('key', ({ code }) => { if (code === 'KeyR' && game.state !== 'photo') settings.set('station', (station() + 1) % STATION_NAMES.length); });
  bus.on('finish', () => world?.play.fanfare(uiBus));
  return (ctx.audio = audio);
}
