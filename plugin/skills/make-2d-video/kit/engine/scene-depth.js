// Shared 2D/2.5D value separation and grounded furniture shading.
// Uses existing mood colours; no new 3D renderer, no character modifications.
import { E, alpha, shade, mix, clamp } from './core.js';

function grad(g,x,y,w,h,a,b){const z=g.createLinearGradient(x,y,x,y+h);z.addColorStop(0,a);z.addColorStop(1,b);g.fillStyle=z;g.fillRect(x,y,w,h);}

// Readable architectural planes: baseboard, wall/floor value contrast,
// perimeter darkening. Works for any indoor location and any existing style.
export function drawRoomDepth(g,M,{floorY=E.H*.79,strength=1}={}) {
  strength=clamp(strength,0,1);
  if(strength===0)return;
  g.save();
  const W=E.W,H=E.H;
  // Keep walls in their own luminance range relative to floors.
  grad(g,-W,floorY,W*3,Math.max(20,H-floorY),alpha(M.dark,.06*strength),alpha(M.dark,.30*strength));
  const skirting=Math.max(5,H*.008);
  g.fillStyle=shade(M.wall,-.36);g.fillRect(-W,floorY-skirting,W*3,skirting);
  g.fillStyle=alpha(M.key,.15*strength);g.fillRect(-W,floorY-skirting*1.3,W*3,Math.max(2,skirting*.25));
  g.restore();
}

export function furnitureContactShadow(g,x,y,w,h,M={dark:'#111111'}){
  if(![x,y,w,h].every(Number.isFinite) || w<=0||h<=0)throw new RangeError('invalid shadow geometry');
  g.save();
  try {
    // Build both path and gradient in the SAME local coordinates so the contact
    // shadow stays anchored below the furniture, at any camera zoom.
    g.translate(x,y);
    g.scale(1,Math.max(.015,h/w));
    const radius=w*.58;
    const gr=g.createRadialGradient(0,0,0,0,0,radius);
    gr.addColorStop(0,alpha(M.dark,.38));gr.addColorStop(.65,alpha(M.dark,.18));gr.addColorStop(1,alpha(M.dark,0));
    g.fillStyle=gr;g.beginPath();g.arc(0,0,radius,0,Math.PI*2);g.fill();
  } finally {g.restore();}
}

export function furnitureEdge(g,x,y,w,h,M,{material='wood'}={}){
  if(![x,y,w,h].every(Number.isFinite)||w<=0||h<=0)throw new RangeError('invalid furniture bounds');
  const palettes={wood:[M.key,.13],fabric:[M.fog,.10],stone:[M.key,.2],metal:[M.fog,.22]};
  const [color,power]=palettes[material]||palettes.wood;
  g.save();g.fillStyle=alpha(color,power);g.fillRect(x+3,y+1,Math.max(0,w-6),Math.min(3,Math.max(1,h*.09)));
  g.fillStyle=alpha(M.dark,.20);g.fillRect(x+2,y+h-3,Math.max(0,w-4),2);g.restore();
}
