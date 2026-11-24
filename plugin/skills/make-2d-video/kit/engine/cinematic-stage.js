// Stage a persistent set in world coordinates. A lens defines the visible height.
import { E, ease, lerp } from './core.js';
import { drawLocation } from './location-library.js';
import { sampleCamera, cameraLayer } from './camera-v2.js';
export { createCameraPlan, sampleCamera, cameraLayer, worldToScreen, screenToWorld } from './camera-v2.js';

export const SET = {width:1200,height:800, floor:648};
export const LENSES = { wide:790, two:565, medium:490, close:280, insert:168 };

export function cameraView(g,options,draw) {
  if(options.plan){
    const state=sampleCamera(options.plan,options.t??0,{width:E.W,height:E.H});
    cameraLayer(g,state,1,draw);return state;
  }
  // Existing callers retain their original transforms, defaults and motion.
  const {lens='medium',x,y,t=0,push=.055,pan=0}=options;
  const height=LENSES[lens];
  if (!height) throw new Error('Unknown lens '+lens);
  const k=ease.sine(t/3);
  const scale=Math.max(E.H/height,E.W/SET.width)*(1+push*k);
  const halfW=E.W/(2*scale),halfH=E.H/(2*scale);
  const cx=Math.max(halfW,Math.min(SET.width-halfW,x+pan*k));
  const cy=Math.max(halfH,Math.min(SET.height-halfH,y));
  g.save();
  try {
    g.translate(E.W/2,E.H/2);g.scale(scale,scale);g.translate(-cx,-cy);
    draw(g);
  } finally {g.restore();}
}

export function scenery(g,id,pass,options={}) {
  if(options.world!==undefined){
    const world=options.world;
    if(!world||typeof world!=='object'||Array.isArray(world))throw new TypeError('scenery world must be an object');
    const x=world.x===undefined?0:world.x,y=world.y===undefined?0:world.y;
    if(![x,y,world.width,world.height,x+world.width,y+world.height].every(Number.isFinite)||world.width<=0||world.height<=0||x+world.width<=x||y+world.height<=y)
      throw new TypeError('scenery world needs finite x/y and positive width/height');
    const {W,H,vertical}=E,{world:ignoredWorld,...locationOptions}=options;
    // Template geometry is authored directly in the declared world's units.
    // The outer V2 camera supplies the only camera transform for this set.
    if(locationOptions.camera!==undefined)throw new TypeError('Do not combine scenery world with a legacy location camera');
    g.save();
    try{
      E.W=world.width;E.H=world.height;E.vertical=false;
      g.translate(x,y);
      const result=drawLocation(g,id,{pass,occludeDoor:false,seed:14,...locationOptions});
      return {...result,ground:y+result.ground,
        anchor:Object.fromEntries(Object.entries(result.anchor).map(([key,p])=>[key,[x+p[0],y+p[1]]]))};
    }finally{Object.assign(E,{W,H,vertical});g.restore();}
  }
  const {W,H,vertical}=E;
  try {
    E.W=SET.width;E.H=SET.height;E.vertical=false;
    drawLocation(g,id,{pass,occludeDoor:false,seed:14,...options});
  } finally {Object.assign(E,{W,H,vertical});}
}
