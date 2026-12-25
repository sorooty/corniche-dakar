// Geometry builder for the static road furniture. Everything is given in road coordinates and written as local
// vertices (relative to the chunk origin) into one shared scratch buffer, so a chunk is one draw call.
import * as THREE from 'three';

/** Surface codes, read by the furniture shader in road-material.js. */
export const MAT = { concrete: 0, steel: 1, lamp: 2, tile: 3, reflector: 4, leaf: 5, light: 6, blue: 7, plastic: 8, panel: 9, hazard: 10, paving: 11, kerb: 12, frond: 13, mural: 14, frieze: 15 };

const MAX = 120000;
const pos = new Float32Array(MAX * 3), nor = new Float32Array(MAX * 3), col = new Float32Array(MAX * 3), sd = new Float32Array(MAX * 4), mat = new Float32Array(MAX), idx = new Uint32Array(MAX * 3);
const rgb = new Map();
const color = (hex) => { let c = rgb.get(hex); if (!c) rgb.set(hex, (c = new THREE.Color(hex))); return c; };

export function createBuilder(route) {
  let v = 0, n = 0, o = { x: 0, y: 0, z: 0 }, dark = () => 0;
  const f = {}, V = () => new THREE.Vector3();
  const dir = V(), side1 = V(), side2 = V(), up = new THREE.Vector3(0, 1, 0), alt = new THREE.Vector3(1, 0, 0), a = V(), b = V();

  function vert(x, y, z, nx, ny, nz, s, d, h, c, m) {
    pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z;
    nor[v * 3] = nx; nor[v * 3 + 1] = ny; nor[v * 3 + 2] = nz;
    col[v * 3] = c.r; col[v * 3 + 1] = c.g; col[v * 3 + 2] = c.b;
    sd[v * 4] = s; sd[v * 4 + 1] = d; sd[v * 4 + 2] = h; sd[v * 4 + 3] = dark(s);
    mat[v] = m;
    return v++;
  }
  const tri = (p, q, r) => { idx[n++] = p; idx[n++] = q; idx[n++] = r; };

  return {
    /** Starts a chunk. darkness(s) is 0..1: how far under a roof this place is. */
    begin(origin, darkness) { v = n = 0; o = origin; dark = darkness; },
    /**
     * Sweeps a flat-shaded profile along frames. The profile is a list of [|d|, h], or a function of the frame that returns one;
     * walk it over the top from left to right (as seen with d to the right) and the faces look outwards. side -1 mirrors it.
     */
    sweep(frames, side, prof, hex, m = MAT.concrete) {
      const c = color(hex), fn = typeof prof === 'function';
      const N = (fn ? prof(frames[0], 0) : prof).length;
      let last = -1;
      for (let r = 0; r < frames.length; r++) {
        const F = frames[r], P = fn ? prof(F, r) : prof, first = v;
        for (let k = 0; k < N - 1; k++) {
          const p = P[k], q = P[k + 1];
          let nd = p[1] - q[1], nh = q[0] - p[0]; const l = Math.hypot(nd, nh) || 1; nd = (nd / l) * side; nh /= l;
          for (const e of [p, q]) { const d = e[0] * side; vert(F.x + F.nx * d - o.x, F.y + e[1] - o.y, F.z + F.nz * d - o.z, F.nx * nd, nh, F.nz * nd, F.s, d, e[1], c, m); }
        }
        if (last >= 0) for (let k = 0; k < N - 1; k++) {
          const i = last + k * 2, j = first + k * 2;
          if (side > 0) { tri(i, i + 1, j); tri(i + 1, j + 1, j); } else { tri(i, j, i + 1); tri(i + 1, j, j + 1); }
        }
        last = first;
      }
    },
    /** Box in the road frame, base at h. taper scales the top across d and s. */
    box(s, d, h, ls, ld, lh, hex, m = MAT.concrete, taper = 1) {
      const c = color(hex); route.at(s, f);
      for (let k = 0; k < 6; k++) {
        // face axes in (s, d, h): normal, and two edges u, w with u × w = normal
        const ax = k >> 1, sg = k & 1 ? -1 : 1, first = v;
        for (let e = 0; e < 4; e++) {
          const q = [0, 0, 0], g1 = e === 1 || e === 2 ? 1 : -1, g2 = e > 1 ? 1 : -1;
          q[ax] = sg; q[(ax + 1) % 3] = g1; q[(ax + 2) % 3] = g2;
          const t = q[2] > 0 ? taper : 1, ss = q[0] * ls * 0.5 * t, dd = d + q[1] * ld * 0.5 * t, hh = h + (q[2] + 1) * 0.5 * lh;
          const ns = ax === 0 ? sg : 0, nd = ax === 1 ? sg : 0, nh = ax === 2 ? sg : 0;
          vert(f.x + f.tx * ss + f.nx * dd - o.x, f.y + hh - o.y, f.z + f.tz * ss + f.nz * dd - o.z, f.tx * ns + f.nx * nd, nh, f.tz * ns + f.nz * nd, s + ss, dd, hh, c, m);
        }
        // (s, d, h) is a left-handed frame, so the positive faces wind the other way
        if (sg > 0) { tri(first, first + 2, first + 1); tri(first, first + 3, first + 2); } else { tri(first, first + 1, first + 2); tri(first, first + 2, first + 3); }
      }
    },
    /** Level four-sided piece seen from above. Corners [s, d, hauteur propre facultative]: first edge along +s, second edge towards +d. */
    flat(corners, h, hex, m = MAT.concrete) {
      const c = color(hex), first = v;
      for (const [s, d, q] of corners) { route.at(s, f); vert(f.x + f.nx * d - o.x, f.y + (q ?? h) - o.y, f.z + f.nz * d - o.z, 0, 1, 0, s, d, h, c, m); }
      tri(first, first + 2, first + 1); tri(first, first + 3, first + 2);
    },
    /** Round tube through road points [s, d, h, radius]. */
    tube(pts, sides, hex, m = MAT.steel) {
      const c = color(hex), W = pts.map(([s, d, h]) => { route.at(s, f); return new THREE.Vector3(f.x + f.nx * d - o.x, f.y + h - o.y, f.z + f.nz * d - o.z); });
      let last = -1;
      for (let r = 0; r < pts.length; r++) {
        a.copy(W[Math.max(0, r - 1)]); b.copy(W[Math.min(W.length - 1, r + 1)]); dir.subVectors(b, a).normalize();
        side1.crossVectors(dir, Math.abs(dir.y) > 0.9 ? alt : up).normalize(); side2.crossVectors(dir, side1);
        const first = v, [s, d, h, R] = pts[r];
        for (let k = 0; k < sides; k++) {
          const t = (k / sides) * Math.PI * 2, cs = Math.cos(t), sn = Math.sin(t), x = side1.x * cs + side2.x * sn, y = side1.y * cs + side2.y * sn, z = side1.z * cs + side2.z * sn;
          vert(W[r].x + x * R, W[r].y + y * R, W[r].z + z * R, x, y, z, s, d, h, c, m);
        }
        if (last >= 0) for (let k = 0; k < sides; k++) { const k2 = (k + 1) % sides; tri(last + k, last + k2, first + k); tri(last + k2, first + k2, first + k); }
        last = first;
      }
    },
    /**
     * Surface of revolution around an upright axis at (s, d). prof: [radius, h] from the outside in, over the top. Lies in the plane of the road.
     * The s coordinate given to the shader runs around the edge, so painted kerbs and joints follow the circle.
     */
    lathe(s, d, prof, sides, hex, m = MAT.concrete) {
      const c = color(hex); route.at(s, f);
      const X = f.x + f.nx * d - o.x, Y = f.y - o.y, Z = f.z + f.nz * d - o.z, { tx, tz, nx, nz, grade } = f, R0 = prof[0][0];
      for (let k = 0; k + 1 < prof.length; k++) {
        const p = prof[k], q = prof[k + 1]; let nr = q[1] - p[1], nh = p[0] - q[0]; const l = Math.hypot(nr, nh) || 1; nr /= l; nh /= l;
        const first = v;
        for (let i = 0; i <= sides; i++) {
          const a = (i / sides) * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a), ux = tx * cs + nx * sn, uz = tz * cs + nz * sn;
          for (const e of [p, q]) vert(X + ux * e[0], Y + e[1] + grade * cs * e[0], Z + uz * e[0], ux * nr, nh, uz * nr, s + a * R0, d + e[0], e[1], c, m);
        }
        for (let i = 0; i < sides; i++) { const a = first + i * 2; tri(a, a + 1, a + 2); tri(a + 1, a + 3, a + 2); }
      }
    },
    /** Two-sided ribbon (palm leaves). pts: [s, d, h, half width]; the width lies level, across the ribbon. */
    ribbon(pts, hex, m = MAT.frond) {
      const c = color(hex), [s0, d0] = pts[0], [s1, d1] = pts[pts.length - 1], l = Math.hypot(s1 - s0, d1 - d0) || 1, ws = -(d1 - d0) / l, wd = (s1 - s0) / l;
      for (const top of [true, false]) {
        let last = -1;
        for (const [s, d, h, w] of pts) {
          const first = v; route.at(s, f);
          for (const e of [-1, 1]) { const dd = d + wd * w * e, ds = ws * w * e; vert(f.x + f.nx * dd + f.tx * ds - o.x, f.y + h - o.y, f.z + f.nz * dd + f.tz * ds - o.z, 0, top ? 1 : 0.35, 0, s, dd, h, c, m); }
          if (last >= 0) { if (top) { tri(last, last + 1, first); tri(last + 1, first + 1, first); } else { tri(last, first, last + 1); tri(last + 1, first, first + 1); } }
          last = first;
        }
      }
    },
    geometry() {
      if (v > MAX || n > MAX * 3) throw new Error(`road chunk too big: ${v} vertices`);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos.slice(0, v * 3), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor.slice(0, v * 3), 3));
      g.setAttribute('color', new THREE.BufferAttribute(col.slice(0, v * 3), 3));
      g.setAttribute('aSD', new THREE.BufferAttribute(sd.slice(0, v * 4), 4));
      g.setAttribute('aM', new THREE.BufferAttribute(mat.slice(0, v), 1));
      g.setIndex(new THREE.BufferAttribute(v < 65536 ? Uint16Array.from(idx.subarray(0, n)) : idx.slice(0, n), 1));
      g.computeBoundingSphere();
      return g;
    },
  };
}
