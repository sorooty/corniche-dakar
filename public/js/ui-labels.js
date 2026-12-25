// Places the district names on the route map so that no name covers another name, a leader line or the road.
const hit = (a, b, m) => a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;
const turnOf = (a, b, c) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
/** Do the lines a.from-a.to and b.from-b.to cross? */
const cross = (a, b) => turnOf(a.from, a.to, b.from) !== turnOf(a.from, a.to, b.to) && turnOf(b.from, b.to, a.from) !== turnOf(b.from, b.to, a.to);
/** Does a leader line run through a label? Checked at a few points, labels are much larger than the step. */
const through = (l, b) => { for (let t = 0.1; t < 1; t += 0.1) { const x = l.from.x + (l.to.x - l.from.x) * t, y = l.from.y + (l.to.y - l.from.y) * t; if (x > b.x - 1 && x < b.x + b.w + 1 && y > b.y && y < b.y + b.h) return true; } return false; };

/**
 * items: [{x, y, nx, ny (unit vector to the right of the road), w, h}], road: screen points of the line, bounds: {x,y,w,h}, avoid: rects to keep free.
 * Returns one rect per item with its leader end {px, py}, or null when there is no room.
 */
export function layoutLabels(items, road, bounds, avoid = []) {
  const put = [], out = [];
  for (const [i, it] of items.entries()) {
    const from = { x: it.x, y: it.y };
    let best = null, cost = Infinity;
    // First without crossing leaders; in a very tight place a crossing is better than no name.
    for (const tidy of [true, false]) if (!best) for (const side of [1, -1]) for (let r = 9; r <= 120; r += 5) for (const turn of [0, 0.35, -0.35, 0.7, -0.7, 1, -1]) {
      const c = Math.cos(turn), s = Math.sin(turn), dx = side * (it.nx * c - it.ny * s), dy = side * (it.nx * s + it.ny * c);
      const v = r + Math.abs(turn) * 9 + (side === (i % 2 ? -1 : 1) ? 0 : 7);        // short leaders, sides taking turns
      if (v >= cost) continue;
      const px = it.x + dx * r, py = it.y + dy * r, b = { x: dx > 0 ? px : px - it.w, y: py - it.h / 2, w: it.w, h: it.h, px, py, from, to: { x: px, y: py } };
      if (b.x < bounds.x || b.y < bounds.y || b.x + b.w > bounds.x + bounds.w || b.y + b.h > bounds.y + bounds.h) continue;
      if (put.some((o) => hit(b, o, 1) || (tidy && (cross(b, o) || through(b, o) || through(o, b)))) || avoid.some((o) => hit(b, o, 2))) continue;
      if (road.some((p) => p.x > b.x - 5 && p.x < b.x + b.w + 5 && p.y > b.y - 3 && p.y < b.y + b.h + 3)) continue;
      best = b; cost = v;
    }
    if (best) put.push(best);
    out.push(best);
  }
  return out;
}
