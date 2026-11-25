// The owner-facing recurring cast entry point; STYLE binds this exact file.
// Source hashes of its shared implementation are recorded in style/identity.md.
export { drawHero, drawHeroFace, heroGeometry, HERO_POSES } from './shared/world.js';
export { HERO } from './shared/style-tokens.js';

export const CAST_IDENTITY = Object.freeze({
  protagonist:'commuter', age:'adult', head:'white circular disc',
  face:'minimal dark features; narrator never lip-synced',
  body:'black rounded line limbs with light-side rim',
  signature:'one blue scarf', scarfColor:'#3d8dce',
  phoneHand:'left', actionHand:'right',
  sister:'caller identity only; no physical on-screen character',
});
