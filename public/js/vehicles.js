// All vehicles: the player's car (ctx.hero) and the instanced traffic fleet (ctx.fleet).
import { createAtlas } from './vehicles-mat.js';
import { createHero } from './vehicles-hero.js';
import { createFleet } from './vehicles-fleet.js';

export async function create(ctx) {
  const atlas = createAtlas();
  ctx.hero = createHero(ctx, atlas);
  ctx.fleet = createFleet(ctx, atlas);
  return { update(dt) { ctx.hero.update(dt); } };
}
