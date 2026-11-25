// If Invers — project identity, independent of the engine's demonstration cast.
// Every recurring hero drawing, including hand and face inserts, uses these tokens.
export const HERO = Object.freeze({
  id: 'commuter', adult: true, headRadius: 26,
  scarf: '#3d8dce', scarfLight: '#8cc8ed', scarfShade: '#27618c',
  bodyWidth: 15, nearLimbWidth: 12.5, farLimbWidth: 11.5,
  phoneHand: 'left', actionHand: 'right',
});

export const WORLD = Object.freeze({x:-600, y:-300, width:2280, height:2520});
export const GROUND = 1320;
export const STATION = Object.freeze({
  ground: GROUND,
  barrier: {y:1118, top:965, posts:[110,894]},
  lamp: {x:912, y:428, foot:1118},
  carriage: {x:545, y:860, rotation:-0.055},
});
export const HOME = Object.freeze({
  ground: GROUND,
  door: {x:660, y:294, width:398, height:1026},
  handle: {x:730, y:874},
  window: {x:-86, y:335, width:354, height:570},
});
