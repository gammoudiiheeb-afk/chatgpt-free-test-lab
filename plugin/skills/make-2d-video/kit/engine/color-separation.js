// Conservative deterministic 2D material palette guard for reusable indoor sets.
// Adjusts named wall/floor tokens BEFORE drawing; no per-frame histogram pumping.
// Keeps the selected style's hue/lighting character, never touches characters.
import {rgb,shade} from './core.js';
const luma=c=>{const v=rgb(c);return .2126*v[0]+.7152*v[1]+.0722*v[2];};
const indoor=new Set(['front-door','hallway','kitchen','dining-room','living-room',
  'bedroom','cafe','classroom','office','lab','grocery']);
export function separateIndoorPalette(M,location,{minimumLumaGap=28}={}){
  if(!indoor.has(location))return M;
  if(!M?.wall||!M?.floor)return M;
  const wall=luma(M.wall),floor=luma(M.floor);
  if(wall-floor>=minimumLumaGap)return M;
  const target=Math.max(0,wall-minimumLumaGap);
  // Preserve wall tint; use just enough floor shading to distinguish planes.
  const darken= floor>0 ? Math.max(0,Math.min(.46,(floor-target)/floor)) : 0;
  const corrected=shade(M.floor,-darken);
  return {...M,floor:corrected};
}
export function materialLumaGap(M){return luma(M.wall)-luma(M.floor);}
