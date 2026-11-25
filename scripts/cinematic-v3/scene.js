// Shared silent A/B scene. All geometry, poses, acting, paint and timing are identical.
import { E,registerShot,linGrad,rr,seg,circle } from '../../../engine/core.js';
import { POSES } from '../../../engine/rig2d.js';
import { groundedWalk,handContact } from '../../../engine/acting-v1.js';
import { drawHero,heroGeometry } from '../../../engine/if-invers-cast.js';
import { createCameraPlan,sampleCamera,cameraLayer,worldToScreen } from '../../../engine/camera-v2.js';
export const FPS=24, TOTAL=288;
export const WORLD=Object.freeze({x:-900,y:-500,width:3400,height:1800});
const FLOOR=740,S=1.6,ENTRY=Object.freeze({x:1204,y:224,width:186,height:516}),GRIP=[1230,475];
const SAFE={left:.08,right:.08,top:.08,bottom:.10};
const smooth=u=>(u=Math.max(0,Math.min(1,u)),u*u*(3-2*u));
const clone=p=>Object.fromEntries(Object.entries(p).map(([k,v])=>[k,[...v]]));
const box=(x,y,width,height)=>({x,y,width,height});
const union=(...boxes)=>{const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y));return box(x,y,Math.max(...boxes.map(b=>b.x+b.width))-x,Math.max(...boxes.map(b=>b.y+b.height))-y);};
export const EVENTS=Object.freeze([
 {kind:'travel',start:0,end:72,subject:'body',anchor:'motion-anchor',required:['face'],hidden:['entry'],facing:1,minHeight:650},
 {kind:'discover',start:72,end:144,subject:'body',focus:'entry',revealBy:137,required:['face']},
 {kind:'contact',start:144,end:216,details:['right-hand','handle'],minHeight:260},
 {kind:'reaction',start:216,end:288,focus:'reaction',minHeight:150},
]);
export function actorAt(t){
 let x=1115,pose=clone(POSES.stand);
 if(t<3){const w=groundedWalk(t,{from:370,to:660,duration:3,scale:S});x=w.x;pose=w.pose;}
 else if(t<6){const w=groundedWalk(t-3,{from:660,to:1115,duration:3,scale:S});x=w.x;pose=w.pose;}
 else if(t<9){
  const home=[x+pose.hF[0]*S,FLOOR+pose.hF[1]*S];
  const u=smooth((t-6)/.85)*smooth((9-t)/.65);
  const target=home.map((v,i)=>v+(GRIP[i]-v)*u);
  if(u>0)pose=handContact(pose,{x,y:FLOOR,facing:1,scale:S},target).pose;
 }
 return {x,y:FLOOR,s:S,pose,t,facing:1,breathing:false,expression:t>=9?'shocked':'worried',look:[.42,.06],light:'station'};
}
function boxesFrom(a,geometry){
 const {head,rightHand,pose}=geometry,r=head.radius*1.08,hand=11*a.s;
 const face=box(head.x-r,head.y-r,2*r,2*r);
 const shoulder={x:a.x+pose.sh[0]*a.s,y:a.y+pose.sh[1]*a.s};
 const scarf=box(shoulder.x-22*a.s,shoulder.y-12*a.s,44*a.s,64*a.s);
 const body=union(geometry.bounds,face,scarf);
 return {body,face,'motion-anchor':box(a.x-.5,FLOOR-200,1,1),'right-hand':box(rightHand.x-hand,rightHand.y-hand,hand*2,hand*2),entry:{...ENTRY},handle:box(GRIP[0]-14,GRIP[1]-14,44,28),reaction:union(face,scarf)};
}
export function targetsAt(frame){const a=actorAt(frame/FPS);return boxesFrom(a,heroGeometry(a));}
export function makeBaseline(viewport){
 // Exact original Unified Director follow policy (height/smoothing/look-ahead,
 // 8 Hz target knots, actor envelope plus focus object during relevant beats).
 const keyframes=Array.from({length:97},(_,i)=>{
  const t=i/8,a=actorAt(t),body=box(a.x-58*S,FLOOR-248*S,116*S,255*S);
  return {t,...(t>=3&&t<9?union(body,ENTRY):body)};
 });
 const plan=createCameraPlan({world:WORLD,duration:12,mode:'follow',height:535,targets:[{id:'action',keyframes}],smoothing:.24,lookAhead:.10,safeArea:{left:.06,right:.06,top:.05,bottom:.06}});
 return {sample:frame=>sampleCamera(plan,frame/FPS,viewport)};
}
function rounded(g,x,y,w,h,r,c){rr(g,x,y,w,h,r);g.fillStyle=c;g.fill();}
function paintWorld(g){
 // Unconditional world paint: entry and handle exist for ALL frames, even offscreen.
 g.fillStyle=linGrad(g,0,-500,0,FLOOR,['#30354a','#51596d','#3b4354']);g.fillRect(WORLD.x,WORLD.y,WORLD.width,FLOOR-WORLD.y);
 g.fillStyle='#2b293b';g.fillRect(WORLD.x,FLOOR,WORLD.width,WORLD.y+WORLD.height-FLOOR);
 for(let x=-700;x<2500;x+=260){g.fillStyle='#323949';g.fillRect(x,90,12,650);g.fillStyle='#748095';g.fillRect(x+12,90,3,650);}
 seg(g,[[WORLD.x,735],[WORLD.x+WORLD.width,735]],7,'#747d91');
 for(let x=-900;x<2500;x+=180)seg(g,[[x,FLOOR],[x-100,1300]],2,'#414153');
 for(const y of [810,945,1160])seg(g,[[WORLD.x,y],[WORLD.x+WORLD.width,y]],2,'#414153');
 rounded(g,1204,224,186,516,5,'#252e42');rounded(g,1214,238,166,502,3,'#647e8b');
 rounded(g,1220,246,152,486,3,'#486574');
 g.fillStyle='#38515f';g.fillRect(1240,275,113,164);g.fillRect(1240,511,113,186);
 circle(g,...GRIP,13,'#253348');seg(g,[GRIP,[1254,475]],8,'#e3bd76');circle(g,...GRIP,4,'#efcf94');
 return {entry:{...ENTRY},handle:box(GRIP[0]-14,GRIP[1]-14,44,28)};
}
const useV3=E.cfg.cameraDirection==='v3';
let current=null,currentKey='';
const planner=useV3?(await import('../../../engine/cinematic-direction-v3.js')).compileCinematicDirection:null;
function director(viewport){
 const key=viewport.width+'x'+viewport.height;if(key===currentKey)return current;
 current=useV3?planner({world:WORLD,viewport,fps:FPS,events:EVENTS,sampleTargets:targetsAt,safeArea:SAFE}):makeBaseline(viewport);
 currentKey=key;return current;
}
registerShot('direction_demo',{draw(g,t){
 const f=Math.max(0,Math.min(TOTAL-1,Math.round(t*FPS))),viewport={width:E.W,height:E.H};
 const a=actorAt(f/FPS),plan=director(viewport),cam=plan.sample(f);let painted,actual;
 cameraLayer(g,cam,1,ctx=>{painted=paintWorld(ctx);actual=boxesFrom(a,drawHero(ctx,a));});
 // Only enabled by the independent browser audit, never rendered as text.
 if(globalThis.__DIRECTION_AUDIT){
  const e=EVENTS.find(x=>f<x.end),required=e.kind==='travel'?['body','face']:e.kind==='discover'?['body','face',...(f>=e.revealBy?['entry']:[])]:e.kind==='contact'?e.details:['reaction'];
  const targets=Object.entries(actual).map(([id,b])=>{const p=worldToScreen(cam,b);return {id,box:b,screen:{...p,width:b.width*cam.scale,height:b.height*cam.scale},required:required.includes(id)};});
  globalThis.__DIRECTION_AUDIT_RESULT={frame:f,event:e.kind,mode:cam.mode,intent:cam.intent??'legacy-follow',cut:!!cam.cut,pose:{cx:cam.cx,cy:cam.cy,height:cam.height,scale:cam.scale},visible:cam.visible,viewport,painted,targets};
 }
}});
