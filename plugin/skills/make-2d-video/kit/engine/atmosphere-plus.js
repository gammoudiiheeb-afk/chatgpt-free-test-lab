// Optional deterministic environmental treatment; do not override existing FX.
import { E, alpha, glow, linGrad, rng, circle, clamp, mood } from './core.js';
import * as FX from './fx2d.js';
export function addAtmosphere(g,t,opt={}){
  if(typeof t!=='number'||!Number.isFinite(t))throw new TypeError('time must be finite');
  const M=mood(opt.moodName||'dusk');
  const density=clamp(opt.density??.25);
  g.save();
  if(opt.type==='rain')FX.rain(g,t,{count:Math.round(130*density+14),color:alpha(M.fog,.65),seed:opt.seed??3});
  else if(opt.type==='snow')FX.snow(g,t,{count:Math.round(180*density+22),color:M.fog,seed:opt.seed??4});
  else if(opt.type==='dust')FX.dust(g,t,{count:Math.round(70*density+6),color:M.key,a:.42,seed:opt.seed??5});
  if(opt.haze!==false){
    const y=opt.hazeY??E.H*.32,h=E.H*.61;
    g.fillStyle=linGrad(g,0,y,0,y+h,[alpha(M.fog,0),alpha(M.fog,.2*density),alpha(M.fog,.08*density)]);
    g.fillRect(0,y,E.W,h);
  }
  if(opt.light){const pos=opt.light;glow(g,pos[0],pos[1],opt.radius??E.W*.24,M.key,.36*density);}
  g.restore();
}
