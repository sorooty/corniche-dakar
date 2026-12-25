// One facade shader for every generic building. Geometry says where a wall is (bays along it, metres up it);
// the fragment shader cuts windows into it with real parallax depth, filters them with distance, and lights them at night.
import * as THREE from 'three';
import { canvasTexture, rng } from './core.js';

/** Surface styles, stored per vertex. */
export const STYLE = { PLAIN: 0, GLASS: 1, STUCCO: 2, RIBBON: 3, FINS: 4, VILLA: 5, SHED: 6, MOSQUE: 7, ROOF: 8, BLOCK: 10 };
/** Options d'une façade, par bits. */
export const FLAG = { SHOP: 1, TILED: 2, CLAUSTRA: 4 };
/** Balcons d'un immeuble enduit selon sa graine (0..1) : 0 filants, 1 une travée sur trois, 2 aucun. Même règle dans le shader. */
export const balconyKind = (seed) => { const k = (seed * 3.7) % 1; return k < 0.34 ? 0 : k < 0.72 ? 1 : 2; };
/** Metres above the base where the regular floors start, and floor height. city-build.js uses them for balconies. */
export const FLOOR0 = 0.8, FLOOR = 3.6, PARAPET = 1.2;
export const floorHeight = (h) => (h < 50 ? Math.max(h - FLOOR0 - PARAPET, 2.5) / Math.max(1, Math.round((h - FLOOR0 - PARAPET) / FLOOR)) : FLOOR);

const SIGNS = [
  ['Pharmacie Teranga', '24h/24'], ['Dibiterie Sahel', 'grillades'], ['Fleurs du Cap', 'bouquets'], ['Café Touba Ndar', 'café, thé'],
  ['Boulangerie Yaakaar', 'pain chaud'], ['Poissons du Large', 'arrivage'], ['Optique Jant', 'lunettes'], ['Couture Sénégal', 'sur mesure'],
  ['Boutique Jamm', 'épicerie'], ['Voyages Baobab', 'billets'], ['Salon Rokhaya', 'coiffure'], ['Pâtisserie Océan', 'gâteaux'],
  ['Wax et Bazin', 'tissus'], ['Pressing Corniche', 'express'], ['Électro Médina', 'réparation'], ['Chez Mame Diarra', 'thiéboudienne'],
  ['Cabinet dentaire', 'sur rendez-vous'], ['Librairie Lamp', 'papeterie'], ['Épices Kermel', 'en gros'], ['Bijoux Filao', 'or, argent'],
  ['Auto Location', 'journée'], ['La Table de Fann', 'restaurant'], ['Parfums Thiouraye', 'encens'], ['Salle Lamb', 'musculation'],
  ['Café des Arts', 'terrasse'], ['Immo Presqu’île', 'agence'], ['Kay Mobile', 'téléphones'], ['Pépinière Hann', 'plantes'],
  ['Mode Dakaroise', 'prêt-à-porter'], ['Jus Bissap', 'bouye, gingembre'], ['Quincaillerie Ndiaye', 'outils'], ['Cyber Liberté', 'impression'],
];
const signAtlas = () => canvasTexture(1024, 1024, (g, w, h) => {
  const r = rng(77), bg = ['#0e6b4f', '#b3261e', '#1b4f94', '#f3efe4', '#e8b030', '#f3efe4', '#2b7f92', '#7a2f22', '#d9692e', '#fbfbf8'];
  g.textBaseline = 'middle';
  SIGNS.forEach(([nom, info], i) => {
    const x = (i % 2) * 512, y = (i >> 1) * 64, c = bg[(r() * bg.length) | 0], dark = ['#f3efe4', '#e8b030', '#fbfbf8'].includes(c);
    g.fillStyle = c; g.fillRect(x, y, 512, 64);
    g.fillStyle = dark ? ['#8f1f18', '#174a86', '#1b2430'][i % 3] : '#fff8e6';
    g.font = `${i % 3 ? 'bold' : 'italic bold'} 36px ${i % 2 ? 'Georgia, "DejaVu Serif", serif' : '"Trebuchet MS", "DejaVu Sans", sans-serif'}`; g.textAlign = 'left'; g.fillText(nom, x + 14, y + 33, 280);
    g.font = 'italic 27px "Trebuchet MS", "DejaVu Sans", sans-serif'; g.textAlign = 'right'; g.fillText(info, x + 498, y + 31, 190);
  });
});

const VERT_HEAD = /* glsl */`
attribute vec3 aUv; attribute vec4 aFac; attribute vec4 aCol;
uniform float uFar;
varying vec3 cUv; varying vec3 cRel; varying vec3 cN; varying vec3 cCol; flat varying vec4 cFac;
`;
// Uniforms carry a city prefix so they never collide with names that sky.js declares in the fog chunks.
const FRAG_HEAD = /* glsl */`
uniform float cityLamps, cityNight, cityWet; uniform vec3 citySunDir, citySunColor; uniform sampler2D citySigns;
varying vec3 cUv; varying vec3 cRel; varying vec3 cN; varying vec3 cCol; flat varying vec4 cFac;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// Box-filtered pulse: how much of a pixel (width w) lies in [a,b] of a unit cell. Keeps facades calm far away.
float pulse(float x, float a, float b, float w) {
  vec2 e = x + vec2(-.5, .5) * w, i = floor(e) * (b - a) + clamp(fract(e) - a, 0., b - a);
  return clamp((i.y - i.x) / w, 0., 1.);
}
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
`;
const FACADE = /* glsl */`
  float cRough = .85, cMetal = 0.; vec3 cEmis = vec3(0.), cNorm = normalize(cN);
  {
    vec3 V = normalize(cRel), N = cNorm;
    float st = floor(cFac.x + .5), seed = cFac.y / 255., bay = cFac.z / 20., flags = floor(cFac.w + .5);
    bool shop = mod(flags, 2.) > .5, tiled = mod(floor(flags / 2.), 2.) > .5, claustra = mod(floor(flags / 4.), 2.) > .5;
    float v = cUv.y, top = cUv.z - v;
    // Low walls stretch their floors a little so the top row of windows ends below the parapet (floorHeight() is the same rule).
    float fl = cUv.z < 50. ? max(cUv.z - ${(FLOOR0 + PARAPET).toFixed(1)}, 2.5) / max(1., floor((cUv.z - ${(FLOOR0 + PARAPET).toFixed(1)}) / ${FLOOR.toFixed(1)} + .5)) : ${FLOOR.toFixed(1)};
    vec2 cell = vec2(cUv.x, (v - ${FLOOR0.toFixed(1)}) / fl), dx = dFdx(cell), dy = dFdy(cell);
    vec2 w = max(abs(dx) + abs(dy), vec2(1e-4)), id = floor(cell);
    float far = smoothstep(.12, .55, max(w.x, w.y));
    vec3 wall = pow(cCol, vec3(2.2)), T = vec3(-N.z, 0., N.x), col = wall;

    if (st == 10.) {                                  // chantier : parpaings, poteaux et baies vides
      vec2 bk = vec2(cUv.x * bay / .42, v / .21), wk = vec2(w.x * bay / .42, w.y * fl / .21); bk.x += .5 * mod(floor(bk.y), 2.);
      float nearB = 1. - smoothstep(.3, 1.1, max(wk.x, wk.y)), fy = fract(v / 3.2), wy = w.y * fl / 3.2;
      float post = max(pulse(fract(cell.x + .5), .45, .55, w.x), pulse(fy, .9, 1., wy)), hole = pulse(cell.x, .26, .74, w.x) * pulse(fy, step(hash(id + seed * 9.), .4) * .28, .7, wy);
      col = wall * (.86 + .24 * hash(floor(bk)) * nearB + .1 * vnoise(cUv.xy * vec2(2., .5)));
      col *= 1. - .3 * nearB * (1. - pulse(bk.x, .05, 1., wk.x) * pulse(bk.y, .1, 1., wk.y));
      col = mix(col, wall * 1.22, post * .8); col = mix(col, wall * mix(.1, .3, smoothstep(.7, .0, fy)), hole * (1. - post)); cRough = .95;
    } else if (st == 8. || N.y > .5) {                // roofs and slabs
      float n = vnoise(cUv.xy * .35) * .6 + vnoise(cUv.xy * 2.1) * .4;
      col = wall * (.46 + .3 * n);
      vec2 wr = max(fwidth(cUv.xy) / 6., vec2(1e-3)); col *= 1. - .18 * (1. - pulse(cUv.x / 6., .02, 1., wr.x) * pulse(cUv.y / 6., .02, 1., wr.y));
    } else if (st == 0.) {
      col = wall * (.92 + .1 * vnoise(cUv.xy * vec2(3., .4)));
    } else if (st == 6.) {                            // corrugated warehouse
      float m = cUv.x * bay, wm = w.x * bay * 3.3, door = pulse(cell.x, .25, .75, w.x) * step(v, 4.2) * step(.45, hash(vec2(id.x, seed * 91.)));
      cNorm = normalize(N + T * sin(m * 21.) * .45 * (1. - smoothstep(.3, 1.2, wm)));
      col = wall * (.8 + .25 * vnoise(vec2(m * .7, v * .15 + seed * 40.)));
      float strip = smoothstep(.0, .1, top - 1.2) * smoothstep(2.3, 2.2, top) * pulse(cell.x, .06, .94, w.x);
      vec3 dc = mix(vec3(.12, .2, .32), vec3(.45, .45, .43), step(.5, fract(seed * 7.)));
      col = mix(col, dc * (.8 + .2 * sin(v * 24.) * (1. - far)), door);
      col = mix(col, vec3(.25, .32, .36), strip); cRough = mix(.5, .2, strip); cMetal = .25 * (1. - door);
      cEmis += strip * cityLamps * vec3(1., .85, .6) * .5 * step(.6, seed);
      cEmis += vec3(1., .7, .4) * .5 * cityLamps * exp(-abs(v - 4.8) * .9) * pulse(cell.x, .3, .7, w.x) * step(.5, hash(vec2(id.x, 3.)));
    } else {
      // ---- window layout per style: rect in the cell, depth of the recess in metres ----
      vec4 R = vec4(.04, .96, .2, .97); float D = .08, lit = .34, arch = 0.;
      vec3 tint = vec3(.42, .58, .7); wall *= .82; vec3 body = wall;
      bool glassy = st == 1., balcony = false;
      if (glassy) {                                   // curtain wall: the vertex colour is the glass, mullions are metal
        tint = wall * 1.15; body = mix(vec3(.62, .64, .66), wall * .55, step(.35, fract(seed * 5.)));
        float k = fract(seed * 13.);
        if (k < .3) R = vec4(.02, .98, .24, .97); else if (k < .55) R = vec4(.07, .93, .03, .97); else if (k < .8) R = vec4(.035, .965, .04, .975);
        else { R = vec4(.0, 1., .3, .98); D = .25; }
        lit = .3;
      } else if (st == 2.) {                          // stucco flats with balcony bays, some with arched windows
        float bk = fract(seed * 3.7); balcony = id.y > .5 && (bk < .34 || (bk < .72 && mod(id.x + floor(seed * 3.), 3.) < .5));
        R = balcony ? vec4(.05, .95, .02, .84) : vec4(.3, .7, .3, .76); D = balcony ? 1.2 : .2;
        lit = .42;
      } else if (st == 3.) { R = vec4(.0, 1., .3, .76); D = .4; lit = .32; tint *= .8; }
      else if (st == 4.) { R = vec4(.2, .8, .05, .95); D = .75; tint = mix(vec3(.35, .5, .6), vec3(.6, .47, .32), step(.6, fract(seed * 9.))); }
      else if (st == 5.) { R = vec4(.28, .72, .28, .74); D = .22; lit = .4; arch = step(.94, fract(seed * 11.)); }
      else { R = vec4(.36, .64, -1., 1.2); D = .3; lit = .6; tint = vec3(.25, .42, .36); }
      bool ground = id.y < .5 && (st == 1. || st == 3. || st == 4.);
      if (ground && !shop) { R = vec4(.08, .92, .1, .8); D = .5; lit = .6; }

      // ---- parallax: follow the eye ray to the glass plane behind the wall ----
      float vn = max(-dot(V, N), .06);
      vec2 dq = vec2(dot(V, T) / bay, V.y / fl) / vn * D * (1. - far), q = cell + dq, f = cell - id, fq = q - id;
      float m = pulse(cell.x, R.x, R.y, w.x) * pulse(cell.y, max(R.z, 0.), min(R.w, 1.), w.y);
      if (R.z < 0.) m = pulse(cell.x, R.x, R.y, w.x) * smoothstep(R.w + w.y, R.w, st == 7. ? v / max(cUv.z * .62, 1.) : f.y);
      if (st != 7.) m *= step(0., cell.y);              // solid plinth
      float inU = smoothstep(R.x - w.x, R.x, fq.x) * smoothstep(R.y + w.x, R.y, fq.x), hi = smoothstep(R.w + w.y, R.w, fq.y), lo = smoothstep(R.z - w.y, R.z, fq.y);
      if (st == 7.) hi = lo = 1.;
      float inside = mix(inU * hi * lo, 1., far);
      if (!glassy && st != 4. && st != 7. && (id.y + 1.) * fl + ${FLOOR0.toFixed(1)} > cUv.z - ${(PARAPET - 0.1).toFixed(1)}) m = 0.;   // no cut-off windows under the roof
      if (arch > .5) {                                // round head
        vec2 a = vec2((f.x - .5) * bay, (f.y - R.w) * fl + (R.y - R.x) * bay * .5);
        if (a.y > 0.) m *= mix(smoothstep(.04, -.04, length(a) - (R.y - R.x) * bay * .5), .8, far);
      }
      // sun shadow of the recess edges on the glass
      float sn = dot(citySunDir, N); vec2 sq = fq + vec2(dot(citySunDir, T) / bay, citySunDir.y / fl) / max(sn, .08) * D;
      float sunIn = mix(step(R.x, sq.x) * step(sq.x, R.y) * step(sq.y, R.w), .55, far) * step(0., sn);
      vec3 reveal = body * (fq.y > R.w ? .42 : fq.y < R.z ? 1.05 : .72);

      // ---- one room behind each window ----
      float lod = exp2(max(0., ceil(log2(max(w.x, w.y) * 1.4))));
      vec2 room = floor(cell / lod) + seed * 311., grp = floor(vec2(cell.x / 5., cell.y)) + seed * 97.;
      float h1 = hash(room), h2 = hash(room + 17.3), h3 = hash(room + 41.7), hf = hash(vec2(floor(cell.y), seed * 531.)), hg = hash(grp);
      if (glassy || st == 3. || st == 4.) lit = hf < .16 ? .92 : hg < .3 ? .75 : lit * .45;
      else lit *= .55 + .9 * hg;
      if (ground) lit = .6;
      float on = mix(step(h1, lit), lit, clamp(log2(lod) * .22, 0., .75));
      float curtain = step(.62, h2) * smoothstep(.0, .02, fract(fq.y) - mix(R.z, R.w, h3)) * (1. - far);
      vec3 lamp = mix(vec3(1., .62, .3), mix(vec3(1., .84, .62), vec3(.75, .9, 1.), h3), step(.52, fract(h2 * 7. + seed)));
      float bulb = exp(-24. * dot(fq - vec2(.3 + .4 * h2, R.w - .1), fq - vec2(.3 + .4 * h2, R.w - .1)));
      vec3 glow = lamp * (.16 + 2.1 * h3 * h3) * (mix(.45 + .55 * clamp(fq.y, 0., 1.) + 1.3 * bulb, .95, far)) * mix(vec3(1.), vec3(.6, .5, .38), curtain);
      if (!glassy && !balcony && st != 7.) { float bar = 1. - pulse(fq.x * (st == 3. ? 3. : 2.), .035, .965, w.x * 2.); m *= 1. - bar * (1. - far) * .85; }

      float glass = m * inside;
      vec3 g = tint * (.85 + .3 * h2 * (1. - far));
      cMetal = .88; cRough = glassy ? .07 : .12;
      if (balcony) {                                  // deep, shaded loggia: back wall with a glass door, then the railing in front
        float dr = pulse(q.x, .22, .78, w.x) * smoothstep(.66 + w.y, .66, fq.y);
        g = mix(body * .8, tint * .7, dr); cMetal = .85 * dr; glow *= mix(.35, 1., dr);
        g *= mix(.5, 1., sunIn);
      } else g *= mix(.8, 1., sunIn);
      // persiennes peintes, souvent fermées
      float vol = st == 2. || st == 5. ? step(.45, fract(seed * 19.)) * step(.5, fract(h2 * 5.)) * (balcony ? 0. : 1.) : 0.;
      float pk = fract(seed * 23.); vec3 volet = pk < .3 ? vec3(.10, .22, .36) : pk < .5 ? vec3(.09, .24, .17) : pk < .75 ? vec3(.26, .15, .09) : vec3(.55, .54, .5);
      g = mix(g, volet * mix(.72 + .4 * step(.45, fract(f.y * 26.)), .95, far), vol); cMetal *= 1. - vol; glow *= 1. - vol * .9;
      g = mix(g, vec3(.62, .57, .5), curtain * (1. - vol) * (glassy ? .14 : .35)); cMetal *= 1. - .5 * curtain;

      // Curtain walls: each pane sits a little out of true, and mirrors the buildings across the street.
      vec3 Np = N;
      if (glassy) Np = normalize(N + (T * (h1 - .5) + vec3(0., h2 - .5, 0.)) * .013 * (1. - far * .7));
      vec3 Rf = reflect(V, Np);
      float az = atan(Rf.z, Rf.x) * 11. + seed * 50., k0 = floor(az), rise = .03 + .3 * pow(hash(vec2(k0, seed * 77.)), 2.) * step(.25, hash(vec2(k0, 5.)));
      float city = smoothstep(rise + .02, rise - .02, Rf.y) * glass;
      g *= mix(1., .42 + .12 * hash(vec2(k0, floor(Rf.y * 60.))), city * (glassy ? 1. : .6));

      col = mix(body, mix(reveal, g, inside), m);
      cMetal *= glass; cRough = mix(.85, cRough, glass);
      if (glassy) { cMetal = max(cMetal, .55 * (1. - m)); cRough = min(cRough, .4); }
      float blaze = pow(max(dot(Rf, citySunDir), 0.), 90.) * 5. + pow(max(dot(Rf, citySunDir), 0.), 14.) * .35;
      cEmis += citySunColor * tint * blaze * glass * cMetal * (1. - city) * (1. - cityNight) * step(0., sn) * (balcony ? .3 : 1.);
      cEmis += glow * on * glass * cityLamps;
      cNorm = mix(N, Np, glass);

      if (balcony) {                                  // railing
        float bar = f.y < .3 ? 1. : 0.; float kind = fract(seed * 17.);
        vec3 rc = kind < .6 ? body * 1.02 : vec3(.16, .17, .18);
        bar *= kind < .6 ? 1. : mix(step(.7, fract(cUv.x * bay * 7.)), .35, clamp(w.x * bay * 8., 0., 1.)); bar *= 1. - far * .6;
        col = mix(col, rc, bar); cMetal *= 1. - bar; cEmis *= 1. - bar * .8; cRough = mix(cRough, .85, bar);
      }
      if (glassy) {                                   // dark louvre floors for the machines
        float lv = step(mod(id.y + floor(seed * 9.), 17.), .5) * step(3., id.y) * step(.3, fract(seed * 23.));
        col = mix(col, vec3(.05, .055, .06) + .05 * step(.5, fract(v * 3.)) * (1. - far), lv); cMetal *= 1. - lv; cEmis *= 1. - lv;
      } else {                                        // panel joints and dust streaks
        float s = vnoise(vec2(cUv.x * bay * 1.6, v * .12 + seed * 20.)), solid = 1. - m;
        col *= mix(1., .86 + .2 * s, solid);
        if (tiled) {                                  // petits carreaux
          vec2 tq = vec2(cUv.x * bay, v) / .3, tw = vec2(w.x * bay, w.y * fl) / .3; float nr = 1. - smoothstep(.25, .9, max(tw.x, tw.y));
          col *= 1. + solid * ((hash(floor(tq)) - .5) * .22 * nr - .22 * nr * (1. - pulse(tq.x, .05, 1., tw.x) * pulse(tq.y, .05, 1., tw.y))); cRough = mix(cRough, .32, solid);
        }
        if ((st == 2. || st == 5.) && fract(seed * 31.) < .5) col = mix(col, col * vec3(.62, .45, .36), solid * smoothstep(1.15 + w.y * fl, 1.15, v));      // soubassement peint
        col = mix(col, col * vec3(.92, .74, .56), solid * .6 * exp(-max(v, 0.) * .9));      // poussière de latérite
        if (claustra && id.y > .5 && top > 1.2 && mod(id.x + floor(seed * 7.), 5.) < .5) {      // cage d'escalier en claustra
          vec2 cq = cell * vec2(5., 7.), cw = w * vec2(5., 7.); float hole = pulse(cq.x, .2, .8, cw.x) * pulse(cq.y, .2, .8, cw.y) * pulse(cell.x, .1, .9, w.x);
          col = mix(body, body * .22, hole); cMetal = 0.; cRough = .9; cNorm = N; cEmis = vec3(1., .62, .3) * hole * cityLamps * .12;
        } else if ((st == 2. || st == 5. || st == 4.) && id.y > .5 && top > 1.4 && !balcony) {      // climatiseurs sous les fenêtres
          float ac = step(hash(id + seed * 71.), .24) * pulse(cell.x, .72, .72 + .8 / bay, w.x) * pulse(cell.y, .1, .28, w.y); vec2 fc = vec2((f.x - .72) * bay - .4, (f.y - .19) * fl);
          col = mix(col, vec3(.55, .55, .53) * mix(1., .35, smoothstep(.25, .21, length(fc)) * (1. - far)), ac); cMetal *= 1. - ac; cEmis *= 1. - ac;
        }
        if (st == 3.) col *= 1. - .25 * pulse(cell.x, 0., .015, w.x) * (1. - m);
      }

      if (shop && v < 4.4) {                           // shopfronts: a lit sign band, glass below
        float n = max(1., floor(6. / bay + .5)), su = cUv.x / n, k = floor(su), wu = w.x / n;
        float hs = hash(vec2(k, seed * 203.)), sx = (1. - (su - k) - .04) / .92;
        cMetal = 0.; cEmis = vec3(0.); cNorm = N;
        if (v > 3.3) {
          float r = floor(hs * 32.); vec2 uv = (vec2(mod(r, 2.), 15. - floor(r / 2.)) + clamp(vec2(sx, (v - 3.4) / .85), .01, .99)) / vec2(2., 16.);
          vec3 sg = textureGrad(citySigns, uv, vec2(-dx.x / n * .54, dx.y * .26), vec2(-dy.x / n * .54, dy.y * .26)).rgb;
          float in_ = step(0., sx) * step(sx, 1.) * step(3.4, v) * step(v, 4.25);
          col = mix(wall, sg, in_); cRough = .5; cEmis = sg * in_ * cityLamps * .55;
        } else {
          float shut = step(fract(hs * 5.), .42), sk = fract(hs * 13.); vec3 rid = sk < .3 ? vec3(.07, .18, .34) : sk < .5 ? vec3(.08, .25, .17) : sk < .7 ? vec3(.33, .09, .06) : sk < .85 ? vec3(.36, .36, .34) : vec3(.5, .32, .08);
          float frame = 1. - pulse(su * 4., .03, .97, wu * 4.) * step(.35, v);
          vec3 inn = mix(vec3(1., .78, .5), vec3(.88, .94, 1.), step(.7, fract(hs * 9.)));
          float goods = vnoise(vec2(cUv.x * bay * 1.1, v * .9)) * smoothstep(2.6, 1.4, v);
          col = mix(vec3(.05, .06, .07) + .1 * goods * inn, vec3(.35), frame); cRough = mix(.1, .5, frame);
          float lampRow = exp(-pow((v - 2.9) * 5., 2.)) * step(.5, fract(cUv.x * bay * .8));
          cEmis = inn * (.1 + .7 * goods + .06 * v + 1.6 * lampRow) * (1. - frame) * mix(.1, .42, cityLamps) * (1. - shut);
          float side_ = pulse(su, .06, .94, wu) * step(v, 3.1); col = mix(col, mix(wall, rid * mix(.8 + .35 * step(.5, fract(v * 9.)), .97, clamp(w.y * fl * 9., 0., 1.)), side_), shut); cRough = mix(cRough, .6, shut);
        }
      }
      if (top < 1.2) { float p = smoothstep(1.2 + w.y * 3.6, 1.2, top); col = mix(col, glassy ? body : wall * .97, p); cMetal *= 1. - p * .5; cEmis *= 1. - p; cRough = mix(cRough, .6, p); }
      cEmis += body * vec3(1., .72, .45) * cityLamps * .13 * exp(-v * .16) * (1. - m);
    }
    col *= 1. - .35 * exp(-max(v, 0.) * .45) * step(abs(N.y), .5);      // contact shade at the pavement
    col *= 1. - .25 * cityWet * (1. - cMetal); cRough = mix(cRough, cRough * .75, cityWet);
    diffuseColor.rgb = col;
  }
`;

/** far: distance at which low buildings have sunk into the ground (so chunks never pop); tall ones use a huge value. */
export function cityMaterial(ctx, uLamps, uSigns, far) {
  const m = new THREE.MeshStandardMaterial();
  m.onBeforeCompile = (sh) => {
    const u = ctx.uniforms;
    Object.assign(sh.uniforms, { cityLamps: uLamps, citySigns: uSigns, uFar: far, cityNight: u.uNight, cityWet: u.uWet, citySunDir: u.uSunDir, citySunColor: u.uSunColor });
    sh.vertexShader = VERT_HEAD + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { float ds = distance((modelMatrix * vec4(position, 1.)).xz, cameraPosition.xz); transformed.y = mix(transformed.y, min(transformed.y, -2.), smoothstep(uFar * .8, uFar, ds)); }`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        cUv = aUv; cFac = aFac; cCol = aCol.rgb; cN = normal; cRel = (vec4(mvPosition.xyz, 0.) * viewMatrix).xyz;`);
    sh.fragmentShader = FRAG_HEAD + sh.fragmentShader
      .replace('#include <color_fragment>', FACADE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = cRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = cMetal;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(cNorm, 0.)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += cEmis;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a = 1.;');
    // Image rapide : pas d'ombre reçue sur les façades, environ 2 ms de carte graphique sur 15. Couper receiveShadow ne suffit pas, le calcul reste.
    if (!ctx.quality.level) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', '#undef USE_SHADOWMAP\n#include <lights_fragment_begin>');
  };
  m.customProgramCacheKey = () => (ctx.quality.level ? 'city' : 'city-rapide');
  return m;
}

export { signAtlas };
