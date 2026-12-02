// Original procedural Canvas 2D/2.5D assets. No bitmaps, 3D meshes, network or frame state.
import {rr,poly,seg,circle,linGrad,shade,alpha,rng} from './core.js';
import {noteMissingVisual} from './asset-gaps.js';
const freeze=o=>Object.freeze(o);
const TAU=2*Math.PI;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=(v,n)=>{if(typeof v!=='number'||!Number.isFinite(v))throw new TypeError(n+' must be finite');return v;};
const color=(v,n)=>{if(!/^#[\da-f]{6}$/i.test(v))throw new TypeError(n+' must be #RRGGBB');return v;};
const shape=(g,pts,c)=>poly(g,pts,c);
function rect(g,x,y,w,h,c,r=0){g.fillStyle=c;if(r){rr(g,x,y,w,h,r);g.fill();}else g.fillRect(x,y,w,h);}
function ellipse(g,x,y,a,b,c){g.fillStyle=c;g.beginPath();g.ellipse(x,y,Math.max(.1,a),Math.max(.1,b),0,0,TAU);g.fill();}
function path(g,c,fn){g.beginPath();fn(g);g.closePath();g.fillStyle=c;g.fill();}
const specs={
 'airliner':{category:'aircraft',label:'Airliner',w:440,h:200,ground:70,gear:true,base:'#dce6e9',anchor:{center:[0,0],nose:[212,-1],door:[150,-4],wing:[-32,32],tail:[-175,-58]}},
 'business-jet':{category:'aircraft',label:'Business jet',w:425,h:175,ground:70,gear:true,base:'#e2e7e8',anchor:{center:[0,0],nose:[204,-1],door:[149,-4],wing:[-32,30],tail:[-174,-58]}},
 'prop-plane':{category:'aircraft',label:'Propeller plane',w:405,h:180,ground:70,gear:true,base:'#dbe5e7',anchor:{center:[0,0],nose:[181,0],door:[26,-4],wing:[-28,28],propeller:[201,0]}},
 'sedan':{category:'vehicle',label:'Sedan',w:420,h:145,ground:0,base:'#518b9f',radius:29,axles:[-128,128],anchor:{center:[0,-62],driverDoor:[38,-67],front:[207,-36]}},
 'van':{category:'vehicle',label:'Van',w:420,h:145,ground:0,base:'#568c9d',radius:29,axles:[-128,128],anchor:{center:[0,-72],driverDoor:[69,-68],front:[207,-36]}},
 'city-bus':{category:'vehicle',label:'City bus',w:430,h:154,ground:0,base:'#53889a',radius:29,axles:[-134,134],anchor:{center:[0,-75],driverDoor:[176,-61],front:[212,-35]}},
 'apartment':{category:'building',label:'Apartment',w:270,h:320,ground:0,base:'#526478',anchor:{center:[0,-152],entrance:[0,0],roof:[0,-300]}},
 'office':{category:'building',label:'Office tower',w:260,h:430,ground:0,base:'#506779',anchor:{center:[0,-210],entrance:[0,0],roof:[0,-410]}},
 'terminal':{category:'building',label:'Airport terminal',w:570,h:210,ground:0,base:'#4e6476',anchor:{center:[0,-97],entrance:[0,0],roof:[0,-190]}},
 'control-tower':{category:'building',label:'Control tower',w:130,h:390,ground:0,base:'#596d7b',anchor:{center:[0,-175],entrance:[0,0],roof:[0,-360]}},
};
for(const s of Object.values(specs)){for(const a of Object.values(s.anchor))freeze(a);freeze(s.anchor);if(s.axles)freeze(s.axles);freeze(s);}
export const ASSET_IDS=freeze(Object.keys(specs));
export function assetCatalog(){return ASSET_IDS.map(id=>{const s=specs[id];return {id,category:s.category,label:s.label,width:s.w,height:s.h,ground:s.ground,anchors:Object.keys(s.anchor),motion:s.category==='vehicle'?['travel','wheelRotation']:s.category==='aircraft'?['travel','wheelRotation','gear','propellerPhase']:[]};});}
export function hasAsset(id){return Object.hasOwn(specs,id);}
export function createAsset(id,opts={}){
 if(!hasAsset(id)){noteMissingVisual({type:'asset',name:String(id),reason:'Unknown reusable transport/building asset'});throw new RangeError('Unknown asset: '+id);}
 const s=specs[id];
 const x=finite(opts.x??0,'x'),y=finite(opts.y??0,'y'),scale=finite(opts.scale??1,'scale'),rotation=finite(opts.rotation??0,'rotation'),facing=opts.facing??1;
 if(scale<=0||scale>50||![-1,1].includes(facing))throw new RangeError('Invalid scale or facing');
 const travel=finite(opts.travel??0,'travel'),gear=clamp(finite(opts.gear??1,'gear'),0,1);
 const time=finite(opts.time??0,'time'),rpm=finite(opts.rpm??0,'rpm'),seed=finite(opts.seed??1,'seed');
 if(rpm<0||rpm>6000)throw new RangeError('Invalid decorative propeller RPM');
 return freeze({id,s,x,y,scale,rotation,facing,travel,gear,time,rpm,seed,body:color(opts.color??s.base,'color'),trim:color(opts.trim??'#e7ad73','trim'),glass:color(opts.glass??'#234655','glass'),lit:clamp(finite(opts.lit??.22,'lit'),0,1),shadow:opts.shadow!==false});
}
function gearLocal(a,front){const k=a.gear;return [front?140:-50,18+40*k];}
function anchorLocal(a,name){
 if(a.s.category==='vehicle'){if(name==='rearWheel')return [a.s.axles[0],-a.s.radius];if(name==='frontWheel')return [a.s.axles[1],-a.s.radius];if(name==='ground')return [0,0];}
 if(a.s.category==='aircraft'){if(name==='rearWheel')return gearLocal(a,false);if(name==='frontWheel')return gearLocal(a,true);if(name==='ground')return [0,18+52*a.gear];}
 if(a.s.category==='building'&&name==='ground')return [0,0];
 if(!Object.hasOwn(a.s.anchor,name))throw new RangeError('Unknown anchor: '+name);
 return a.s.anchor[name];
}
export function assetAnchor(a,name){
 const p=anchorLocal(a,name),x=p[0]*a.scale*a.facing,y=p[1]*a.scale,c=Math.cos(a.rotation),s=Math.sin(a.rotation);
 return [a.x+x*c-y*s,a.y+x*s+y*c];
}
export function wheelRotation(a,radius=a.s.radius??12){return a.travel/(radius*a.scale)*a.facing;}
function wheel(g,x,y,r,angle){
 circle(g,x,y,r,'#101b26');circle(g,x,y,r*.81,'#203943');circle(g,x,y,r*.57,'#7d949b');circle(g,x,y,r*.2,'#c6d4d7');
 g.save();g.translate(x,y);g.rotate(angle);
 for(let i=0;i<6;i++){g.rotate(TAU/6);shape(g,[[-r*.08,-r*.15],[-r*.17,-r*.53],[r*.12,-r*.53],[r*.08,-r*.15]],'#253d49');}
 g.restore();circle(g,x,y,r*.12,'#e1e6e4');
}
function shadow(g,x,y,w,h){ellipse(g,x,y,w,h,'rgba(8,15,23,.23)');ellipse(g,x,y,w*.73,h*.63,'rgba(8,15,23,.24)');}
function roadVehicle(g,a){
 const s=a.s,body=a.body,van=a.id==='van',bus=a.id==='city-bus';
 if(a.shadow)shadow(g,0,1,203,12);
 const top=bus?-151:van?-133:-126;
 const grad=linGrad(g,0,top,0,-19,[shade(body,.22),body,shade(body,-.24)]);
 path(g,grad,p=>{
  p.moveTo(-207,-29);p.lineTo(-207,-63);
  if(bus){p.lineTo(-207,-124);p.quadraticCurveTo(-207,-150,-181,-151);p.lineTo(178,-151);p.quadraticCurveTo(213,-151,213,-115);p.lineTo(213,-29);}
  else if(van){p.lineTo(-207,-111);p.quadraticCurveTo(-207,-137,-181,-137);p.lineTo(100,-137);p.quadraticCurveTo(117,-137,139,-114);p.lineTo(185,-72);p.quadraticCurveTo(207,-69,207,-49);p.lineTo(207,-29);}
  else{p.quadraticCurveTo(-205,-60,-175,-69);p.lineTo(-111,-80);p.lineTo(-65,-121);p.quadraticCurveTo(-49,-137,-15,-137);p.lineTo(49,-137);p.quadraticCurveTo(88,-137,110,-117);p.lineTo(159,-79);p.lineTo(195,-71);p.quadraticCurveTo(210,-67,210,-49);p.lineTo(210,-29);}
  p.lineTo(-207,-29);
 });
 if(bus){
  for(let i=0;i<8;i++)rect(g,-186+i*49,-137,42,62,a.glass,4);
  rect(g,171,-137,27,91,shade(a.glass,.06),3);
  seg(g,[[184,-138],[184,-36]],3,shade(body,-.44));
  rect(g,-207,-68,420,8,a.trim);
 }else if(van){
  rect(g,-188,-122,193,54,a.glass,5);rect(g,15,-122,72,54,a.glass,4);
  shape(g,[[95,-122],[136,-97],[159,-69],[95,-69]],a.glass);
  seg(g,[[13,-129],[13,-34]],3,shade(body,-.43));
 }else{
  shape(g,[[-99,-83],[-60,-120],[-44,-125],[-5,-125],[-5,-82]],a.glass);
  shape(g,[[6,-125],[49,-125],[77,-115],[123,-82],[6,-82]],a.glass);
  seg(g,[[1,-130],[1,-39]],3,shade(body,-.44));
  seg(g,[[119,-83],[113,-37]],2,shade(body,-.36));
 }
 rect(g,-205,-50,412,5,shade(body,.25));rect(g,-203,-34,406,14,shade(body,-.38),3);
 if(!bus)rect(g,31,-68,21,4,shade(body,.43),2);
 rect(g,-209,-66,13,12,'#e96666',3);rect(g,194,-66,19,12,'#ffe2a6',3);
 rect(g,175,-77,18,9,shade(body,-.37),3);
 for(const x of s.axles){circle(g,x,-s.radius,s.radius+4,shade(body,-.5));wheel(g,x,-s.radius,s.radius,wheelRotation(a));}
}
function aircraft(g,a){
 const prop=a.id==='prop-plane',biz=a.id==='business-jet',body=a.body;
 const w=prop?191:biz?206:214;
 if(a.shadow&&a.gear>.01)shadow(g,-7,70,185,8*a.gear+1);
 // Far wing and tailplane, then fuselage, near wing, nacelles and retracting gear.
 shape(g,[[-70,-9],[-143,-86],[-113,-95],[-10,-32],[58,-11]],shade(body,-.32));
 shape(g,[[-185,-9],[-218,-33],[-200,-40],[-151,-22]],shade(body,-.16));
 shape(g,[[-174,-8],[-200,-92],[-178,-91],[-111,-16]],shade(body,-.09));
 shape(g,[[-174,-10],[-194,-87],[-180,-87],[-117,-13]],a.trim);
 if(a.gear>.005){
  for(const front of [false,true]){
   const [x,y]=gearLocal(a,front);seg(g,[[x,16],[x,y]],5,shade(body,-.45));
   const r=(front?10:13)*Math.min(1,a.gear*2.4);
   wheel(g,x,y,Math.max(.2,r),wheelRotation(a,front?10:13));
  }
 }
 const gBody=linGrad(g,0,-36,0,34,[shade(body,.1),body,shade(body,-.24)]);
 path(g,gBody,p=>{
  p.moveTo(-w,0);p.quadraticCurveTo(-w+5,-10,-w+53,-18);
  if(prop){p.lineTo(-101,-19);p.quadraticCurveTo(-76,-43,-32,-44);p.lineTo(52,-44);p.quadraticCurveTo(81,-42,108,-22);}
  else{p.quadraticCurveTo(-129,-30,-80,-31);p.lineTo(141,-31);}
  p.quadraticCurveTo(w-26,-22,w-5,-8);p.quadraticCurveTo(w+5,0,w-6,9);
  p.quadraticCurveTo(w-21,26,w-76,28);p.lineTo(-122,28);p.quadraticCurveTo(-w+19,22,-w,0);
 });
 shape(g,[[-w+21,12],[-123,18],[w-31,16],[w-51,23],[-124,24]],a.trim);
 if(prop){
  for(let i=0;i<4;i++)rect(g,-56+i*34,-34,27,19,a.glass,3);
  shape(g,[[80,-32],[100,-23],[111,-13],[80,-13]],a.glass);
 }else{
  const count=biz?9:19,step=biz?25:13;
  for(let i=0;i<count;i++)rect(g,-119+i*step,-19,biz?9:7,biz?10:11,a.glass,3);
  shape(g,[[151,-26],[169,-24],[178,-11],[149,-12]],a.glass);
  shape(g,[[174,-23],[189,-17],[198,-10],[182,-11]],a.glass);
  g.strokeStyle=shade(body,-.36);g.lineWidth=1.25;rr(g,136,-23,16,40,4);g.stroke();rr(g,-145,-23,16,40,4);g.stroke();
 }
 shape(g,[[-34,-2],[49,-4],[-75,77],[-119,73]],linGrad(g,0,0,-100,75,[shade(body,.07),shade(body,-.29)]));
 seg(g,[[-119,73],[-75,77],[49,-4]],1.5,shade(body,.28));
 circle(g,-119,73,2.9,'#f2766e');circle(g,-144,-85,2.7,'#a1efca');
 if(!prop){
  const ex=biz?-124:-16,ey=biz?-3:34;
  rect(g,ex-26,ey-12,53,27,shade(body,-.16),13);rect(g,ex-22,ey-9,45,15,shade(body,.03),8);
  ellipse(g,ex+25,ey,7,11,'#263c45');ellipse(g,ex+26,ey,3,7,'#14272e');
 }else{
  rect(g,173,-13,28,26,shade(body,-.3),6);
  const phase=a.time*a.rpm/60*TAU;
  ellipse(g,202,0,10,51,'rgba(193,218,226,.13)');
  const q=Math.cos(phase),h=49*q;
  seg(g,[[202-5*Math.sin(phase),-h],[202,0],[202+5*Math.sin(phase),h]],5,shade(body,-.22));
  circle(g,202,0,7,shade(body,-.35));
 }
}
function building(g,a){
 const s=a.s,c=a.body,tower=a.id==='control-tower',term=a.id==='terminal';
 const rnd=rng(Math.floor(a.seed));
 if(a.shadow)shadow(g,11,2,s.w*.58,12);
 if(tower){
  shape(g,[[-24,0],[-10,-286],[24,-286],[36,0]],shade(c,-.07));
  shape(g,[[8,0],[7,-286],[24,-286],[36,0]],shade(c,-.28));
  rect(g,-58,-310,116,30,shade(c,-.29),3);
  shape(g,[[-64,-356],[64,-356],[48,-310],[-48,-310]],a.glass);
  for(const x of [-28,0,28])seg(g,[[x,-355],[x*.75,-310]],2,shade(c,.42));
  shape(g,[[-70,-360],[67,-360],[77,-353],[-68,-353]],a.trim);
  seg(g,[[0,-360],[0,-377]],2,shade(c,.38));circle(g,0,-378,3,'#ef8c73');
  rect(g,-13,-29,26,29,a.glass,2);return;
 }
 const w=s.w-24,h=s.h-20,d=24,left=-w/2;
 shape(g,[[left,-h],[left+d,-h-13],[left+w+d,-h-13],[left+w,-h]],shade(c,.33));
 shape(g,[[left+w,-h],[left+w+d,-h-13],[left+w+d,-13],[left+w,0]],shade(c,-.32));
 rect(g,left,-h,w,h,c);
 rect(g,left-3,-h-3,w+6,7,shade(c,.32),2);
 const rows=term?2:a.id==='office'?9:6,cols=term?12:a.id==='office'?6:5;
 const foot=term?42:43,ww=(w-18)/cols,hh=(h-foot-17)/rows;
 for(let r=0;r<rows;r++)for(let i=0;i<cols;i++){
  const x=left+9+i*ww,y=-h+12+r*hh,lit=rnd()<a.lit;
  rect(g,x,y,ww-6,hh-6,lit?a.trim:a.glass,2);
  seg(g,[[x+(ww-6)*.49,y+1],[x+(ww-6)*.49,y+hh-7]],1,lit?shade(a.trim,-.19):shade(a.glass,.23));
  if(a.id==='apartment'&&r%2===1){rect(g,x-2,y+hh-4,ww-2,4,shade(c,-.26));}
 }
 rect(g,left,-foot,w,foot,shade(c,-.18));
 rect(g,-(term?38:18),-foot+4,term?76:36,foot-4,a.glass,2);seg(g,[[0,-foot+5],[0,0]],2,a.trim);
 if(term){rect(g,left-6,-foot-3,w+12,7,a.trim,2);for(let i=1;i<6;i++)rect(g,left+w*i/6-3,-foot,6,foot,shade(c,-.27));}
}
export function drawAsset(g,id,opts={}){
 const a=typeof id==='string'?createAsset(id,opts):id;
 if(!a||!hasAsset(a.id)||a.s!==specs[a.id])throw new TypeError('Expected createAsset result');
 g.save();try{g.translate(a.x,a.y);g.rotate(a.rotation);g.scale(a.scale*a.facing,a.scale);
 if(a.s.category==='vehicle')roadVehicle(g,a);else if(a.s.category==='aircraft')aircraft(g,a);else building(g,a);
 }finally{g.restore();}
 return a;
}
