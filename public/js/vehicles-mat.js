// Materials and the shared texture atlas (plates, liveries, signs) for the hero car and the fleet.
import * as THREE from 'three';
import { canvasTexture } from './core.js';

/** Lamp ids stored per vertex (aMat.w). The shader turns them into light with the state of the car. */
export const LAMP = { head: 1, tail: 2, brake: 3, reverse: 4, left: 5, right: 6, sirenA: 7, sirenB: 8, inside: 9, disc: 10, sign: 11, gauge: 12 };

const S = 2048;
// Atlas regions in pixels [x, y, w, h]. Fleet plates are a column of 8, so one instance can shift down to its own number. The corner (0..31, 0..31) stays white: parts without a picture read it.
export const ART = {
  heroPlate: [32, 0, 832, 176], plate: [900, 0, 416, 88], taxi: [1400, 0, 320, 80], dest: [1400, 90, 600, 90], destB: [1400, 186, 600, 90], rapideFront: [1400, 282, 600, 90], gauge: [1500, 380, 512, 256], nav: [1500, 640, 288, 166],
  rapide: [0, 184, 890, 324], bus: [0, 520, 890, 116], minibus: [0, 644, 600, 78],
  ndiaga: [0, 732, 1000, 290], rapideBack: [1010, 732, 400, 367], ndiagaBack: [1420, 812, 300, 280], food: [1736, 812, 270, 270],
  fresh: [0, 1030, 780, 306], cargo: [0, 1342, 780, 226], water: [0, 1574, 780, 130], express: [0, 1710, 700, 160], ambulance: [0, 1876, 700, 100], ambulanceRev: [0, 1980, 490, 66],
  police: [790, 1106, 1100, 130], policeUp: [790, 1242, 520, 260], ndiagaFront: [1320, 1242, 600, 90], urgence: [1320, 1340, 160, 160],
  bandeau: [790, 1510, 560, 104], number: [790, 1622, 200, 200], badge: [1000, 1622, 300, 150],
};
const EN = '"Helvetica Neue",Arial,sans-serif', HAND = 'Georgia,"DejaVu Serif","Times New Roman",serif';
const NAVY = '#14264f';

export function createAtlas() {
  return canvasTexture(S, S, (g) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); g.textBaseline = 'middle';
    const text = (t, x, y, px, color, { font = EN, weight = 800, align = 'center', max, style = '' } = {}) => { g.font = `${style} ${weight} ${px}px ${font}`; g.fillStyle = color; g.textAlign = align; g.fillText(t, x, y, max); };
    const box = ([x, y, w, h], c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const dot = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    const shape = (c, pts) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill(); };
    /** Draws inside a region only, with its upper left corner as origin. */
    const area = (r, draw) => { g.save(); g.beginPath(); g.rect(...r); g.clip(); g.translate(r[0], r[1]); draw(r[2], r[3]); g.restore(); };
    const plate = ([x, y, w, h], num) => {
      box([x, y, w, h], '#f6f7f4'); g.strokeStyle = '#15181a'; g.lineWidth = h * 0.045; g.beginPath(); g.roundRect(x + h * 0.04, y + h * 0.04, w - h * 0.08, h * 0.92, h * 0.1); g.stroke();
      text(num, x + w / 2, y + h * 0.54, h * 0.74, '#101214', { weight: 700, max: w * 0.9 });
    };
    plate(ART.heroPlate, 'DK-0221-S');
    ['DK-4821-A', 'AA-705-BK', 'DK-1846-R', 'AB-317-DM', 'TH-2648-C', 'DK-5139-T', 'AA-617-QN', 'DK-8255-W'].forEach((t, i) => { const [x, y, w, h] = ART.plate; plate([x, y + i * h, w, h], t); });

    area(ART.police, (w, h) => { box([0, 0, w, h], NAVY); box([0, 0, w, 7], '#c9d2e0'); box([0, h - 7, w, 7], '#c9d2e0'); text('POLICE', w / 2, h * 0.54, 98, '#fff', { weight: 900, max: 520 }); });
    area(ART.policeUp, (w, h) => { box([0, 0, w, h], NAVY); text('POLICE', w / 2, h / 2, 118, '#fff', { weight: 900, max: 470 }); });
    box(ART.taxi, '#fff3c4'); text('TAXI', 1560, 42, 70, '#1a1a1a', { weight: 900 });
    for (const [r, t] of [[ART.dest, 'Ouakam - Plateau'], [ART.destB, 'Ngor - Colobane']]) { box(r, '#0b0b0c'); text(t, r[0] + 300, r[1] + 48, 62, '#ffb52e', { weight: 700, max: 560 }); }
    area(ART.ambulance, (w, h) => { box([0, 0, w, h], '#fff'); text('AMBULANCE', w / 2, h * 0.55, 98, '#c4161c', { weight: 900, max: 660 }); });
    area(ART.ambulanceRev, (w, h) => { box([0, 0, w, h], '#fff'); g.translate(w, 0); g.scale(-1, 1); text('AMBULANCE', w / 2, h * 0.55, 66, '#c4161c', { weight: 900, max: 460 }); });
    area(ART.urgence, (w, h) => { box([0, 0, w, h], '#1d5fa8'); g.strokeStyle = '#fff'; g.lineWidth = 11; g.lineJoin = 'round'; g.beginPath(); [[8, 84], [48, 84], [64, 36], [88, 128], [106, 84], [152, 84]].forEach(([x, y]) => g.lineTo(x, y)); g.stroke(); });
    area(ART.fresh, (w, h) => { box([0, 0, w, h], '#fff'); box([0, 206, w, 100], '#2f8f50'); dot(110, 112, 72, '#f0a51e'); dot(168, 138, 48, '#c8432e'); text('Marché frais', 490, 104, 92, '#1d6b3a', { max: 520 }); text('Fruits et légumes des Niayes', w / 2, 256, 46, '#fff', { weight: 600, max: 720 }); });
    area(ART.cargo, (w, h) => { box([0, 0, w, h], '#17406f'); text('TERANGA FRET', w / 2, h * 0.52, 104, '#fff', { weight: 900, max: 700 }); });
    area(ART.water, (w, h) => { box([0, 0, w, h], '#e8f2f8'); text('EAU POTABLE', w / 2, h * 0.54, 84, '#0b5f9c', { max: 720 }); });
    area(ART.food, (w, h) => { box([0, 0, w, h], '#d9481c'); text('lekk', w / 2, 112, 118, '#fff', { weight: 900 }); text('LIVRAISON', w / 2, 200, 40, '#fff'); });
    area(ART.express, (w, h) => { box([0, 0, w, h], '#fff'); box([0, h - 30, w, 30], '#e4572e'); text('baobab', 190, 66, 96, '#e4572e', { weight: 900, max: 350 }); text('express', 520, 70, 76, '#333', { weight: 500, max: 290 }); });
    area(ART.bus, (w, h) => { box([0, 0, w, h], '#1d4f9c'); text('RÉSEAU CORNICHE', w / 2, h * 0.54, 78, '#fff', { max: 820 }); });
    area(ART.minibus, (w, h) => { box([0, 0, w, h], '#f3f4f1'); text('Minibus urbain', w / 2, h * 0.53, 58, '#1f5a3c', { weight: 700, max: 560 }); });

    // ---------- hand-painted minibuses ----------
    const YEL = '#f3bd1a', BLU = '#1b56b0', RED = '#c9331f', WHI = '#f6efdc', GRN = '#23834a';
    /** Lettering with a thick shadow, each letter a little off, as if painted by hand. */
    const hand = (t, x, y, px, color, shade, max) => {
      g.font = `italic 900 ${px}px ${HAND}`; g.textAlign = 'left'; const k = Math.min(1, max / g.measureText(t).width);
      g.save(); g.translate(x - (g.measureText(t).width * k) / 2, y); g.scale(k, 1); let u = 0; g.lineJoin = 'round';
      [...t].forEach((c, i) => { g.save(); g.translate(u, Math.sin(i * 2.3) * px * 0.035); g.rotate(Math.sin(i * 1.7) * 0.035); g.fillStyle = shade; g.fillText(c, px * 0.06, px * 0.06); g.strokeStyle = shade; g.lineWidth = px * 0.1; g.strokeText(c, 0, 0); g.fillStyle = color; g.fillText(c, 0, 0); g.restore(); u += g.measureText(c).width; });
      g.restore();
    };
    const flower = (x, y, r, c, m) => { for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; dot(x + Math.cos(a) * r * 0.68, y + Math.sin(a) * r * 0.68, r * 0.33, c); } dot(x, y, r * 0.42, m); };
    const teeth = (x0, x1, y, h, step, c) => { for (let x = x0; x < x1; x += step) shape(c, [[x, y], [x + step, y], [x + step / 2, y + h]]); };
    const lozenges = (x0, x1, y, r, step, a, b) => { for (let x = x0 + step / 2, i = 0; x < x1; x += step, i++) { shape(i % 2 ? a : b, [[x - step * 0.42, y], [x, y - r], [x + step * 0.42, y], [x, y + r]]); dot(x, y, r * 0.28, WHI); } };
    area(ART.rapide, (w, h) => {          // 5.3 x 1.93 m; windows lie between y = 62 and 168
      box([0, 0, w, h], YEL); box([0, 0, w, 50], BLU); teeth(0, w, 50, 13, 22, RED); box([0, 46, w, 5], WHI);
      hand('Ndank ndank mooy jàpp golo', w / 2, 25, 33, WHI, '#0d2c63', 560); for (const x of [60, 112, w - 112, w - 60]) flower(x, 24, 18, YEL, RED);
      box([0, 172, w, h], BLU); box([0, 172, w, 7], WHI); box([0, 179, w, 9], RED);
      hand('JAMM REKK', w / 2, 226, 70, YEL, RED, 400); for (const x of [150, w - 150]) { flower(x, 226, 33, WHI, RED); flower(x, 226, 15, YEL, GRN); }
      for (const [x, s] of [[232, 1], [w - 232, -1]]) shape(YEL, [[x - 22 * s, 210], [x + 18 * s, 226], [x - 22 * s, 242], [x - 8 * s, 226]]);
      box([0, 264, w, 7], YEL); box([0, 271, w, 34], RED); lozenges(0, w, 288, 14, 40, YEL, WHI); box([0, 305, w, 5], YEL);
      for (const x of [34, 86, w - 86, w - 34]) dot(x, 226, 12, GRN);
      g.globalAlpha = 0.1; box([0, 296, w, 28], '#5a3a1c'); g.globalAlpha = 1;
    });
    area(ART.rapideBack, (w, h) => {      // 2.1 x 1.93 m, two doors; windows between y = 70 and 172
      box([0, 0, w, h], YEL); box([0, 0, w, 56], BLU); teeth(0, w, 56, 12, 20, RED); hand('Ñoo far', w / 2, 29, 42, WHI, '#0d2c63', 230); flower(44, 28, 19, YEL, RED); flower(w - 44, 28, 19, YEL, RED);
      box([0, 186, w, h], BLU); box([0, 186, w, 8], WHI); box([0, 194, w, 9], RED);
      for (const x of [w * 0.25, w * 0.75]) { flower(x, 250, 36, WHI, RED); flower(x, 250, 16, YEL, GRN); }
      box([0, 306, w, 6], YEL); box([0, 312, w, 36], RED); lozenges(0, w, 330, 14, 40, YEL, WHI); box([w / 2 - 2, 56, 4, h], '#10151c');
    });
    area(ART.rapideFront, (w, h) => { box([0, 0, w, h], BLU); box([0, 0, w, 7], YEL); box([0, h - 7, w, 7], YEL); hand('Teranga', w / 2, 46, 64, YEL, RED, 340); flower(70, 45, 28, WHI, RED); flower(w - 70, 45, 28, WHI, RED); });
    area(ART.ndiaga, (w, h) => {          // 6.4 x 1.86 m; windows between y = 52 and 146
      box([0, 0, w, h], '#f1efe6'); box([0, 0, w, 40], '#e9e6da'); hand('Sama xarit', w / 2, 21, 32, '#1f6b3f', '#f1efe6', 300); teeth(0, w, 40, 8, 18, '#23834a');
      box([0, 152, w, 6], RED); box([0, 162, w, 6], YEL); box([0, 172, w, 6], GRN);
      hand('Teranga voyages', w / 2, 210, 48, '#1c4f9e', '#f3bd1a', 430); for (const x of [170, w - 170]) { flower(x, 210, 27, RED, YEL); flower(x, 210, 12, WHI, GRN); }
      box([0, 246, w, 44], '#1c4f9e'); lozenges(0, w, 262, 11, 46, YEL, WHI);
    });
    area(ART.ndiagaBack, (w, h) => {
      box([0, 0, w, h], '#f1efe6'); hand('Jërëjëf', w / 2, 22, 34, '#1f6b3f', '#f1efe6', 180); teeth(0, w, 42, 8, 18, '#23834a'); box([0, 152, w, 6], RED); box([0, 162, w, 6], YEL); box([0, 172, w, 6], GRN);
      flower(w * 0.25, 212, 26, RED, YEL); flower(w * 0.75, 212, 26, RED, YEL); box([0, 246, w, 44], '#1c4f9e'); lozenges(0, w, 262, 11, 46, YEL, WHI); box([w / 2 - 2, 40, 4, h], '#2a2d30');
    });
    area(ART.ndiagaFront, (w, h) => { box([0, 0, w, h], '#f1efe6'); box([0, h - 10, w, 10], GRN); hand('Dakar - Rufisque', w / 2, 42, 54, '#1c4f9e', '#f3bd1a', 520); });

    // Stickers on old taxis and motorbikes.
    area(ART.bandeau, (w, h) => { box([0, 0, w, h], RED); box([0, h - 12, w, 12], YEL); hand('Ñoo far', w / 2, 44, 62, WHI, '#5a1109', 330); flower(70, 44, 28, YEL, WHI); flower(w - 70, 44, 28, YEL, WHI); });
    area(ART.number, (w, h) => { box([0, 0, w, h], WHI); g.strokeStyle = '#17181a'; g.lineWidth = 10; g.strokeRect(9, 9, w - 18, h - 18); text('TAXI', w / 2, 62, 52, '#17181a', { weight: 900 }); text('1427', w / 2, 134, 70, '#17181a', { weight: 900 }); });
    area(ART.badge, (w, h) => { box([0, 0, w, h], GRN); box([0, h / 3, w, h / 3], YEL); box([0, (h * 2) / 3, w, h / 3], RED); text('JAKARTA', w / 2, h / 2, 54, '#17181a', { weight: 900, max: 270 }); });

    // Instrument screen of the hero car.
    box(ART.gauge, '#05080b'); const [gx, gy] = ART.gauge; g.lineWidth = 9; g.strokeStyle = '#1fd3e6'; g.beginPath(); g.arc(gx + 256, gy + 140, 92, 2.4, 6.2); g.stroke(); g.strokeStyle = '#ff5a2a'; g.beginPath(); g.arc(gx + 256, gy + 140, 92, 6.25, 7.02); g.stroke();
    text('DKR', gx + 256, gy + 140, 66, '#fff'); text('DAKAR', gx + 90, gy + 60, 30, '#8fd8e2', { weight: 600 }); text('27°C', gx + 430, gy + 60, 30, '#8fd8e2', { weight: 600 });
    // Map screen: coast, the Corniche and the car.
    const [nx, ny] = ART.nav; box(ART.nav, '#0d2a3a'); g.fillStyle = '#23343a'; g.beginPath(); g.moveTo(nx + 90, ny + 166); g.lineTo(nx + 190, ny); g.lineTo(nx + 288, ny); g.lineTo(nx + 288, ny + 166); g.fill();
    g.lineWidth = 9; g.strokeStyle = '#ff8a2a'; g.beginPath(); g.moveTo(nx + 130, ny + 166); g.lineTo(nx + 170, ny + 100); g.lineTo(nx + 236, ny); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(nx + 170, ny + 100, 10, 0, 7); g.fill(); text('DKR', nx + 44, ny + 30, 30, '#fff');
    for (let i = 0; i < 9; i++) { g.fillStyle = i < 6 ? '#1fd3e6' : '#26424a'; g.fillRect(gx + 40, gy + 200 - i * 13, 70, 8); g.fillRect(gx + 402, gy + 200 - i * 13, 70, 8); }
  });
}
/** Atlas pixels → uv. (u, v) run 0..1 from the lower left of the region. */
const uvIn = ([x, y, w, h], u, v) => [(x + 1 + u * (w - 2)) / S, 1 - (y + 1 + (1 - v) * (h - 2)) / S];
/** uv function that lays an atlas region over a flat area. side: left (+x) right (-x) front back, up (read from the front). centre and size in metres. */
export function lay(rect, side, [cx, cy, cz], w, h) {
  return (x, y, z) => {
    const r = { left: cz - z, right: z - cz, front: x - cx, back: cx - x, up: x - cx }[side], u = side === 'up' ? cz - z : y - cy;
    return uvIn(rect, r / w + 0.5, u / h + 0.5);
  };
}

// The state of one car becomes light here. L: brake, blink bits, head, siren.
const LAMPS = /* glsl */`
uniform float uNight, uTime;
vec3 lampGlow(vec3 c, float id, float brake, float blinkL, float blinkR, float head, float rev, float siren, float seed, float heat) {
  float k = 0.0, b = step(fract(uTime * 1.45 + seed), 0.55);
  float f = fract(uTime * 1.6 + seed), a1 = step(f, 0.5) * step(0.4, fract(f * 6.0)), a2 = step(0.5, f) * step(0.4, fract(f * 6.0));
  int i = int(id + 0.5);
  if (i == 1) k = 0.5 + head * 7.0;
  else if (i == 2) k = 0.12 + head * 1.1 + brake * 6.0;
  else if (i == 3) k = brake * 7.0;
  else if (i == 4) k = rev * 5.0;
  else if (i == 5) k = blinkL * b * 6.0;
  else if (i == 6) k = blinkR * b * 6.0;
  else if (i == 7) k = 0.05 + siren * a1 * 12.0;
  else if (i == 8) k = 0.05 + siren * a2 * 12.0;
  else if (i == 9) return vec3(1.0, 0.82, 0.55) * uNight * 0.24;
  else if (i == 10) return vec3(6.0, 1.1, 0.12) * heat;
  else if (i == 11) k = 0.15 + uNight * 0.9;
  else if (i == 12) k = 0.5 + uNight * 0.3;
  return c * k;
}`;

/** Adds the per-vertex look (colour, AO, roughness, metal, paint mask, lamps) to a standard or physical material. mode: 'hero' | 'fleet'. */
export function dress(mat, ctx, mode, own = {}) {
  const fleet = mode === 'fleet', phys = mat.isMeshPhysicalMaterial;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNight: ctx.uniforms.uNight, uTime: ctx.uniforms.uTime }, own);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aCol, aMat;
varying vec4 vCol; varying vec3 vMat, vGlow, vObj;
${LAMPS}
${fleet ? 'attribute vec3 aWhl, iCol; attribute vec4 iState; attribute vec3 iMisc; varying float vFollow;\nvec3 roll(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }' : 'uniform vec4 uCar, uCar2; uniform vec3 uPaint;'}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>${fleet ? '\nif (aWhl.z > 0.5) objectNormal = roll(objectNormal, iMisc.x);' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vObj = position; vMat = aMat.xyz; vCol = aCol;
${fleet ? `vFollow = iMisc.z;
if (aWhl.z > 0.5) { vec3 c = vec3(0.0, aWhl.xy); transformed = roll(transformed - c, iMisc.x) + c; }
vCol.rgb *= mix(vec3(1.0), iCol, aMat.z);
vGlow = lampGlow(aCol.rgb, aMat.w, iState.x, mod(iState.y, 2.0), step(1.5, iState.y), iState.z, 0.0, iState.w, iMisc.y, 0.0);`
    : `vCol.rgb *= mix(vec3(1.0), uPaint, aMat.z);
vGlow = lampGlow(aCol.rgb, aMat.w, uCar.x, uCar.y, uCar.z, uCar.w, uCar2.x, 0.0, 0.0, uCar2.y) + vCol.rgb * aMat.z * uNight * 0.10;
if (aMat.w == 2.0) vGlow = max(vGlow, aCol.rgb * max(uCar.w * 4.5, 1.6));   // strong enough for long red reflections on a wet road`}`);
    if (fleet) sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
#ifdef USE_MAP
if (aMat.w < -0.5) vMapUv.y -= floor(iMisc.y * 8.0) * ${(ART.plate[3] / S).toFixed(8)};   // each car has its own plate number
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec4 vCol; varying vec3 vMat, vGlow, vObj;${fleet ? ' varying float vFollow;' : ''}
float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vCol.rgb;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.y;')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += vGlow${mat.map ? ' * sampledDiffuseColor.rgb' : ''};`)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= vCol.a; reflectedLight.indirectSpecular *= smoothstep(0.1, 0.75, vCol.a);
${phys ? 'clearcoatSpecularIndirect *= 0.8 * smoothstep(0.1, 0.75, vCol.a);' : ''} reflectedLight.directDiffuse *= mix(1.0, vCol.a, 0.5);`);
    if (phys) sh.fragmentShader = sh.fragmentShader
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= vMat.z;')
      // Metallic flakes: tiny random tilts of the base coat only, faded out before they become smaller than a pixel.
      .replace('#include <normal_fragment_maps>', fleet ? '' : `{
  vec3 q = floor(vObj * 700.0); float fade = vMat.z * (1.0 - smoothstep(1.5, 6.0, length(vViewPosition)));
  normal = normalize(normal + (vec3(hash3(q), hash3(q + 17.0), hash3(q + 31.0)) - 0.5) * 0.16 * fade);
}`);
    // Alpha protocol of post.js: 2 = moves with the camera, 1..2 = partly.
    sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>\ngl_FragColor.a = ${fleet ? 'vFollow' : '2.0'};`);
  };
  mat.customProgramCacheKey = () => 'vehicles-' + mode + (phys ? 'p' : 's') + (mat.map ? 'm' : '');
  return mat;
}

/** Blending for transparent parts that leaves the alpha protocol of the HDR target alone. */
export const keepAlpha = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
export const ADD = { ...keepAlpha, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor };
export const OVER = { ...keepAlpha, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
