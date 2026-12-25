// Shared engine helpers: event bus, settings, seeded random, streaming of chunks along the road.
import * as THREE from 'three';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Frame-rate independent approach: x = damp(x, target, ratePerSecond, dt). */
export const damp = (x, target, k, dt) => lerp(target, x, Math.exp(-k * dt));

/** Seeded random generator: const r = rng(42); r() → [0,1). Always use this for world building, so the city is the same on each run. */
export function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function createBus() {
  const m = new Map();
  return {
    on(type, fn) { if (!m.has(type)) m.set(type, new Set()); m.get(type).add(fn); return () => m.get(type).delete(fn); },
    emit(type, data) { m.get(type)?.forEach((fn) => { try { fn(data); } catch (e) { console.error(`bus "${type}" handler failed`, e); } }); },
  };
}

const DEFAULTS = {
  time: 'golden',      // sunrise | golden | noon | night
  weather: 'clear',    // clear | rain (raining) | wet (after rain) | dust
  traffic: 'normal',   // calm | normal | heavy
  police: true,
  blur: true,          // flou de mouvement, léger
  quality: 'auto',     // fast | auto | best
  auto: null,          // {level, scale} trouvés par le réglage auto
  car: 'gainde',       // cars.js
  paint: '#2f5ff5',
  volume: 0.7, radioVolume: 0.5, station: 0,
  dir: 1,              // +1 to Al Mamzar (north), -1 to Ibn Battuta (south)
  start: 0,            // index in route.districts
  camera: 0,
};
export function createSettings(bus) {
  const KEY = 'corniche-dakar:settings';
  let v = { ...DEFAULTS };
  try { v = { ...v, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
  if (v.car === 'jant') v.car = 'gainde';                       // ancienne supercar, remplacée
  return {
    get: (k) => v[k],
    all: () => ({ ...v }),
    /** Saves and emits 'setting:<key>' and 'setting' {key,value}. */
    set(k, value) {
      if (v[k] === value) return;
      v[k] = value;
      try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {}
      bus.emit('setting:' + k, value); bus.emit('setting', { key: k, value });
    },
  };
}

/** Frees geometries of a subtree. Materials and textures are shared between chunks, so they stay unless userData.own is set on the material. */
export function disposeTree(o) {
  o.traverse((c) => {
    if (c.geometry && !c.geometry.userData.shared) c.geometry.dispose();
    if (c.isInstancedMesh) c.dispose();
    for (const m of [].concat(c.material || [])) if (m.userData.own) { m.map?.dispose(); m.dispose(); }
  });
}

/**
 * Streams world chunks along the road. build(i) returns an Object3D (or null) for s in [i*size, (i+1)*size).
 * At most one chunk is built per frame per streamer (all of them when `flush` is true, used after a teleport).
 * ahead/behind are metres in the travel direction.
 */
export function createStreamer({ scene, route, size = 200, ahead = 1600, behind = 300, build, onDrop }) {
  const live = new Map();
  const n = Math.ceil(route.length / size);
  const st = {
    live,
    ahead, behind,
    update(s, dir, flush = false) {
      const front = s + dir * st.ahead, back = s - dir * st.behind;
      const a = clamp(Math.floor(Math.min(front, back) / size), 0, n - 1), b = clamp(Math.floor(Math.max(front, back) / size), 0, n - 1);
      for (const [i, o] of live) if (i < a - 1 || i > b + 1) { if (o) { scene.remove(o); disposeTree(o); onDrop?.(i, o); } live.delete(i); }
      const c = clamp(Math.floor(s / size), 0, n - 1);
      for (let k = 0; k <= b - a + 1; k++) for (const i of dir > 0 ? [c + k, c - k] : [c - k, c + k]) {
        if (i < a || i > b || live.has(i)) continue;
        const o = build(i) || null;
        live.set(i, o);
        if (o) scene.add(o);
        if (!flush) return true;               // un morceau construit : l'appelant peut garder le reste pour l'image suivante
      }
    },
    reset() { for (const [i, o] of live) if (o) { scene.remove(o); disposeTree(o); onDrop?.(i, o); } live.clear(); },
  };
  return st;
}

/** Canvas texture helper. draw(ctx2d, w, h). */
export function canvasTexture(w, h, draw, { srgb = true, repeat = false, aniso = 8 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}

/** Paliers d'image du réglage auto, du plus léger au plus beau : [niveau, définition]. */
const PALIERS = [[0, 0.5], [0, 0.625], [0, 0.75], [0, 0.875], [0, 1], [1, 0.875], [1, 1], [2, 0.75], [2, 0.875], [2, 1]];
/**
 * Choisit le palier d'après la durée des images. Lent : un palier de moins ; très lent : tout de suite l'image rapide.
 * Fluide pendant dix secondes : un palier de plus. Un palier essayé puis perdu n'est plus tenté avant le prochain chargement.
 * Le niveau ne monte qu'au menu, car il recompile les nuanceurs.
 */
export function createAutoQuality() {
  let i = PALIERS.length - 1, cap = PALIERS.length, slow = 0, fast = 0, avg = 16, wait = 60, since = Infinity;
  const out = () => ({ level: PALIERS[i][0], scale: PALIERS[i][1] });
  const go = (n) => { i = n; slow = fast = 0; avg = 18; wait = 20; return out(); };
  return {
    reset(known) { const k = PALIERS.findIndex(([l, s]) => l === known?.level && s === known?.scale); i = k < 0 ? PALIERS.length - 1 : k; cap = PALIERS.length; since = Infinity; return go(i); },
    /** ms : durée de l'image. Rend le nouveau palier, ou null. */
    frame(ms, menu) {
      if (wait > 0) { wait--; return null; }
      avg += (Math.min(ms, 100) - avg) * 0.08; since++;
      if (avg > 21) { slow++; fast = 0; } else if (avg < 17.6) { fast++; slow = 0; } else slow = fast = 0;      // 17,6 : un écran 60 Hz bien tenu est fluide
      const down = slow > 30 && avg > 34 && i > 2 ? 2 : slow > 70 && i > 0 ? i - 1 : -1;
      if (down >= 0) { if (since < 900) cap = i; since = Infinity; return go(down); }
      if (fast > 600 && i + 1 < cap && (menu || PALIERS[i + 1][0] === PALIERS[i][0])) { since = 0; return go(i + 1); }
      return null;
    },
  };
}
