// One persistent world, four actual shot registrations, one global timeline.
// Canonical hero and Camera V3 are unchanged. No captions or diagnostics painted.
import { E,registerShot,linGrad,rr,seg,circle,poly } from '../../../engine/core.js';
import { POSES } from '../../../engine/rig2d.js';
import { groundedWalk,handContact } from '../../../engine/acting-v1.js';
import { HERO,drawHero,heroGeometry } from '../../../engine/if-invers-cast.js';
import { compileSceneContinuity } from '../../../engine/scene-continuity-v1.js';
import { compileCinematicDirection } from '../../../engine/cinematic-direction-v3.js';
import { cameraLayer,worldToScreen } from '../../../engine/camera-v2.js';
export const FPS=24,TOTAL=288;
export const WORLD=Object.freeze({x:-900,y:-500,width:3400,height:1800});
const FLOOR=740,S=1.6,DOOR={x:1204,y:224,width:186,height:516},HERO_ID=HERO.id;
const CUP={x:1450,y:530};
const clone=p=>Object.fromEntries(Object.entries(p).map(([k,v])=>[k,[...v]]));
const box=(x,y,width,height)=>({x,y,width,height});
const union=(...bs)=>{const x=Math.min(...bs.map(b=>b.x)),y=Math.min(...bs.map(b=>b.y));return box(x,y,Math.max(...bs.map(b=>b.x+b.width))-x,Math.max(...bs.map(b=>b.y+b.height))-y);};
const blend=(a,b,u)=>a.map((v,i)=>v+(b[i]-v)*u);
const clamp=u=>Math.max(0,Math.min(1,u));
const smooth=u=>(u=clamp(u),u*u*(3-2*u));
const doorGrip=o=>[o.x+186-160*Math.cos(.82*o.open),475];
const tween=(entity,id,channel,start,end,to)=>({kind:'tween',entity,id,channel,start,end,to});
const actorTween=(channel,start,end,to)=>tween('actors',HERO_ID,channel,start,end,to);
export const AUTHORED_EVENTS=Object.freeze([
 actorTween('x',0,72,1155),actorTween('door-reach',72,90,1),
 tween('objects','entry','open',90,122,1),actorTween('door-reach',122,138,0),
 actorTween('x',144,188,1350),actorTween('cup-reach',188,204,1),
 {kind:'attach',id:'vessel',frame:204,actor:HERO_ID,socket:'right-hand',offset:{x:18,y:0}},
 actorTween('lift',204,212,1),
]);
function actorSample(id,c,f,fps,objects){
 let pose=clone(POSES.stand);
 for(const [start,end,from,to] of [[0,72,650,1155],[144,188,1155,1350]]){
  if(f>=start&&f<=end){const w=groundedWalk((f-start)/fps,{from,to,duration:(end-start)/fps,scale:S});
   if(Math.abs(w.x-c.x)>1e-6)throw Error('actor path mismatch');
   // Ease into and out of the gait, maintaining the same authored position.
   const u=smooth((f-start)/6)*smooth((end-f)/6);
   pose=Object.fromEntries(Object.entries(pose).map(([k,v])=>[k,blend(v,w.pose[k],u)]));
  }
 }
 const home=[c.x+pose.hF[0]*S,FLOOR+pose.hF[1]*S];let target=null;
 if(c['door-reach']>0)target=blend(home,doorGrip(objects.entry),c['door-reach']);
 if(c['cup-reach']>0)target=blend(home,blend([CUP.x-18,CUP.y],[c.x+87,480],c.lift),c['cup-reach']);
 if(target){const p=handContact(pose,{x:c.x,y:FLOOR,facing:1,scale:S},target).pose;
  // Keep natural elbow continuity at the start/end of free reach.
  p.eF=blend(pose.eF,p.eF,Math.max(c['door-reach'],c['cup-reach']));pose=p;}
 const options={x:c.x,y:FLOOR,s:S,pose,t:f/fps,facing:1,breathing:false,expression:f>=238?'smile':'worried',look:[.42,.06],light:'station'};
 const geo=heroGeometry(options);
 return {id,options,geometry:geo,sockets:{'right-hand':geo.rightHand,'left-hand':geo.leftHand}};
}
export function makeWorld(){return compileSceneContinuity({fps:FPS,totalFrames:TOTAL,initial:{actors:{[HERO_ID]:{x:650,'door-reach':0,'cup-reach':0,lift:0}},objects:{entry:{x:DOOR.x,y:DOOR.y,open:0},vessel:{...CUP},table:{x:1408,y:554},pillar:{x:940,y:90}}},events:AUTHORED_EVENTS,sampleActor:actorSample});}
const timeline=makeWorld();
export const worldAt=f=>timeline.sample(f);
function actorBoxes(a,geo){const h=geo.head,r=h.radius*1.08,p=geo.pose;
 const face=box(h.x-r,h.y-r,2*r,2*r),scarf=box(a.x+p.sh[0]*S-22*S,a.y+p.sh[1]*S-12*S,44*S,64*S),hand=geo.rightHand;
 return {body:union(geo.bounds,face,scarf),face,scarf,'right-hand':box(hand.x-11*S,hand.y-11*S,22*S,22*S)};
}
function targets(state,actual=state.actors[HERO_ID].geometry){const a=state.actors[HERO_ID].options,o=state.objects,ab=actorBoxes(a,actual),cup=box(o.vessel.x-31,o.vessel.y-25,50,50),entry=box(o.entry.x,o.entry.y,DOOR.width,DOOR.height);
 return {...ab,entry,vessel:cup,handle:box(doorGrip(o.entry)[0]-14,461,40,28),'motion-anchor':box(a.x-.5,FLOOR-200,1,1),reaction:union(ab.face,ab.scarf,ab['right-hand'],cup,entry)};}
export const targetsAt=f=>targets(worldAt(f));
export const INTENTS=Object.freeze([
 {kind:'travel',start:0,end:72,subject:'body',anchor:'motion-anchor',required:['face'],facing:1,minHeight:700},
 {kind:'discover',start:72,end:144,subject:'body',focus:'entry',revealBy:137,required:['face']},
 {kind:'contact',start:144,end:216,details:['body','entry','vessel'],minHeight:590},
 {kind:'reaction',start:216,end:288,focus:'reaction',required:['entry','vessel','right-hand','face'],minHeight:350},
]);
// Each shot has its own registry entry and local clock. State is only scene-global.
export const SHOTS=Object.freeze([{id:'continuity_approach',start:0,end:72},{id:'continuity_open',start:72,end:144},{id:'continuity_pickup',start:144,end:216},{id:'continuity_hold',start:216,end:288}]);
export function frameForShot(shot,t){return Math.max(shot.start,Math.min(shot.end-1,shot.start+Math.round(t*FPS)));}
export function makeDirection(viewport){return compileCinematicDirection({world:WORLD,viewport,fps:FPS,events:INTENTS,sampleTargets:targetsAt});}
function rounded(g,x,y,w,h,r,c){rr(g,x,y,w,h,r);g.fillStyle=c;g.fill();}
function paintSet(g,s){
 const o=s.objects,d=o.entry;
 g.fillStyle=linGrad(g,0,-500,0,FLOOR,['#30354a','#51596d','#3b4354']);g.fillRect(WORLD.x,WORLD.y,WORLD.width,FLOOR-WORLD.y);
 g.fillStyle='#2b293b';g.fillRect(WORLD.x,FLOOR,WORLD.width,WORLD.y+WORLD.height-FLOOR);
 for(let x=-700;x<2500;x+=260){g.fillStyle='#323949';g.fillRect(x,90,12,650);g.fillStyle='#748095';g.fillRect(x+12,90,3,650);}
 const column=o.pillar;rounded(g,column.x,column.y,26,FLOOR-column.y,3,'#2c3445');g.fillStyle='#66748a';g.fillRect(column.x+2,column.y+4,4,FLOOR-column.y-7);
 seg(g,[[WORLD.x,735],[WORLD.x+WORLD.width,735]],7,'#747d91');
 for(let x=-900;x<2500;x+=180)seg(g,[[x,FLOOR],[x-100,1300]],2,'#414153');
 for(const y of [810,945,1160])seg(g,[[WORLD.x,y],[WORLD.x+WORLD.width,y]],2,'#414153');
 // Door frame/opening is ALWAYS present. Leaf angle is scene state, not shot state.
 rounded(g,d.x,d.y,186,516,5,'#252e42');rounded(g,d.x+10,d.y+14,166,502,3,'#182636');
 g.fillStyle='#394959';g.fillRect(d.x+16,d.y+21,154,489);g.fillStyle='#627382';g.fillRect(d.x+17,d.y+23,18,487);
 const c=Math.cos(.82*d.open),hinge=d.x+186,left=hinge-176*c,drop=34*d.open;
 poly(g,[[left,d.y+14+drop],[hinge-10,d.y+14],[hinge-10,FLOOR],[left,FLOOR-drop]],'#64818d');
 poly(g,[[left+6*c,d.y+25+drop],[hinge-18,d.y+25],[hinge-18,FLOOR-10],[left+6*c,FLOOR-10-drop]],'#486574');
 for(const [top,bot] of [[275,439],[511,697]])poly(g,[[left+23*c,top+drop],[hinge-36,top],[hinge-36,bot],[left+23*c,bot-drop*.55]],'#38515f');
 const grip=doorGrip(d);circle(g,...grip,12,'#253348');seg(g,[grip,[grip[0]+22*c,grip[1]]],8,'#e3bd76');circle(g,...grip,4,'#efcf94');
 const table=o.table;rounded(g,table.x+9,table.y+13,14,FLOOR-table.y-13,3,'#393744');rounded(g,table.x+154,table.y+13,14,FLOOR-table.y-13,3,'#393744');
 rounded(g,table.x,table.y,180,16,4,'#aa8969');rounded(g,table.x+2,table.y+2,176,4,2,'#d7b28c');
 return {entry:{x:d.x,y:d.y,open:d.open,leafLeft:left,grip},table:{x:table.x,y:table.y},pillar:{...o.pillar}};
}
function paintVessel(g,o){
 // Ring at the same left-side wrist socket, vessel body remains upright.
 g.strokeStyle='#d9b887';g.lineWidth=5;g.beginPath();g.ellipse(o.x-21,o.y,10,11,0,0,Math.PI*2);g.stroke();
 rounded(g,o.x-17,o.y-24,34,48,7,'#d2a568');rounded(g,o.x-12,o.y-19,7,36,3,'#efd9a6');
 g.fillStyle='#f2d5a0';g.beginPath();g.ellipse(o.x,o.y-23,16,5,0,0,Math.PI*2);g.fill();
 g.fillStyle='#624f46';g.beginPath();g.ellipse(o.x,o.y-23,11,3,0,0,Math.PI*2);g.fill();
 return {x:o.x,y:o.y,attachment:o.attachment??null};
}
let plan=null,key='';
function direction(viewport){const k=viewport.width+'x'+viewport.height;if(k!==key){plan=makeDirection(viewport);key=k;}return plan;}
for(const shot of SHOTS)registerShot(shot.id,{draw(g,t){
 const f=frameForShot(shot,t),s=worldAt(f),a=s.actors[HERO_ID],viewport={width:E.W,height:E.H},cam=direction(viewport).sample(f);let set,vessel,actual;
 cameraLayer(g,cam,1,ctx=>{set=paintSet(ctx,s);vessel=paintVessel(ctx,s.objects.vessel);actual=drawHero(ctx,a.options);});
 if(globalThis.__CONTINUITY_AUDIT){
  const projected=Object.entries(targets(s,actual)).map(([id,b])=>({id,box:b,screen:{...worldToScreen(cam,b),width:b.width*cam.scale,height:b.height*cam.scale}}));
  globalThis.__CONTINUITY_AUDIT_RESULT={frame:f,shot:shot.id,state:s,painted:{set,vessel,hero:{id:a.id,x:a.options.x,y:a.options.y,s:a.options.s,facing:a.options.facing,head:actual.head,rightHand:actual.rightHand,leftHand:actual.leftHand,pose:actual.pose}},camera:{cx:cam.cx,cy:cam.cy,height:cam.height,mode:cam.mode,intent:cam.intent,cut:cam.cut,viewport},targets:projected};
 }
}});
