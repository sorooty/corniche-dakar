// Points: close calls with a combo, overtakes, speed, drifts, clean sections, toll gates. Also announces districts and metro stations.

const NEAR = 1.1, WINDOW = 4, MAX_MULT = 8, TOLL = 4;
const CLEAN = 500, CLEAN_KMH = 60, CLEAN_PART = 0.6;     // bonus for a district: least average speed, and the part of it that must be driven

export function create(ctx) {
  const { route, bus, settings } = ctx;
  const score = { points: 0, combo: 0, multiplier: 1, nearMisses: 0, overtakes: 0, tolls: 0, topCombo: 0, best: 0, /** dirhams for the finish screen */ spent: 0, /** seconds left of the combo */ comboTime: 0, add };
  let lastX = null, district = -1, enteredX = 0, inside = 0, record = false, key = '';

  function add(n) { score.points = Math.max(0, score.points + n); }
  function load() {
    key = `corniche-dakar:best:${settings.get('start')}:${settings.get('dir')}`;
    try { score.best = +localStorage.getItem(key) || 0; } catch { score.best = 0; }
  }
  function save() {
    const pts = Math.round(score.points); if (!key || pts <= score.best) return;
    score.best = pts; record = true;
    try { localStorage.setItem(key, String(pts)); } catch {}
  }
  const closed = new Set();                           // districts of this run that were paid or had a crash
  const chain = () => { score.combo = 0; score.multiplier = 1; score.comboTime = 0; };
  function reset() {
    save();                                           // a restart must not lose the last run's best
    chain(); Object.assign(score, { points: 0, nearMisses: 0, overtakes: 0, tolls: 0, topCombo: 0, spent: 0 });
    record = false; closed.clear(); lastX = null; district = -1; load();
  }

  bus.on('run:start', reset);
  bus.on('teleport', () => { lastX = null; district = -1; closed.clear(); for (const c of ctx.traffic?.cars ?? []) c.scoreDx = undefined; });
  bus.on('crash', () => { chain(); closed.add(district); });
  bus.on('finish', save); bus.on('lost', save);
  bus.on('state', ({ state }) => { if (state === 'menu') save(); });
  load();

  function closeCall(car, gap, rel) {
    score.combo++; score.nearMisses++; score.comboTime = WINDOW; score.multiplier = Math.min(score.combo, MAX_MULT); score.topCombo = Math.max(score.topCombo, score.combo);
    const kmh = Math.abs(ctx.player.speed) * 3.6, points = Math.round(((80 + 220 * (1 - Math.max(0, gap) / NEAR) + kmh * 0.8 + rel * 2) * score.multiplier) / 10) * 10;
    add(points);
    bus.emit('nearmiss', { car, gap, side: Math.sign((car.d - ctx.player.d) * ctx.player.dir) || 1, points, combo: score.combo });
  }

  /** Leaving a district forwards: paid once, for most of it driven fast enough and without a crash. */
  function cleanBonus(x) {
    const D = route.districts, long = (D[district + 1]?.s ?? route.length) - D[district].s, driven = x - enteredX;
    if (closed.has(district) || driven < long * CLEAN_PART || (driven / inside) * 3.6 < CLEAN_KMH) return;
    closed.add(district); add(CLEAN); bus.emit('toast', { text: 'Conduite propre', sub: `${D[district].name}  +${CLEAN}`, kind: 'good' });
  }

  score.update = (dt) => {
    if (ctx.game.state !== 'drive') return;
    const p = ctx.player, x = p.s * p.dir, v = p.speed;

    for (const c of ctx.traffic?.cars ?? []) {
      if (c.dir !== p.dir) continue;
      const dx = c.x - x, before = c.scoreDx; c.scoreDx = dx;
      if (before === undefined || before <= 0 || dx > 0) continue;            // only the moment our middle passes his
      const rel = v - c.speed, gap = Math.abs(c.d - p.d) - (c.wid + p.wid) / 2;
      if (c.mode !== 'parked') { score.overtakes++; add(15 * score.multiplier); }
      if (gap > 0 && gap < NEAR && v > 25 && rel > 5) closeCall(c, gap, rel);
    }

    if (score.combo && (score.comboTime -= dt) <= 0) chain();
    const kmh = v * 3.6;
    if (kmh > 200) add((kmh - 200) * 0.6 * dt);
    if (p.slip > 0.3 && v > 12) add(p.slip * v * 4 * dt);

    // things passed on the way
    const from = lastX; lastX = x;
    const passed = (s) => from !== null && x - from < 60 && s * p.dir > from && s * p.dir <= x;
    for (const g of route.gates) if (g.dir === p.dir && passed(g.s)) { score.tolls++; score.spent += TOLL; bus.emit('toll', { gate: g, dirhams: TOLL }); }
    for (const st of route.sights) if (passed(st.s)) bus.emit('station', { station: st });
    const D = route.districts, i = districtAt(p.s);
    inside += dt;
    if (i !== district) {
      if (district >= 0 && from !== null && (i - district) * p.dir > 0) cleanBonus(x);
      district = i; enteredX = x; inside = 0; bus.emit('district', { here: D[i] });
    }
  };
  function districtAt(s) { const D = route.districts; let i = 0; while (i < D.length - 1 && D[i + 1].s <= s) i++; return i; }
  Object.defineProperty(score, 'isRecord', { get: () => record });
  return (ctx.score = score);
}
