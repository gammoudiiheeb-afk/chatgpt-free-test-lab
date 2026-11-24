import { E, registerShot } from '/engine/core.js';
import { drawFigure } from '/engine/rig2d.js';
import { cameraLayer, createCameraPlan, sampleCamera } from '/engine/camera-v2.js';
import { groundedWalk, seatedBeat, propContact, handContact } from '/engine/acting-v1.js';
import { compileSet, drawSet, setAnchor } from '/engine/procedural-set.js';

// A seed archive assembled from registry geometry, not a location preset.
const world={x:-1000,y:-920,w:3700,h:2400},floor=700,scale=1.2;
const light={sky:'#122635',horizon:'#687a74',glow:'#f5dfaa',wall:'#305b56',floor:'#263538',floorDark:'#101e26'};
const materials={
 brass:{body:'#e7b96a',edge:'#f8d89b',shade:'#a97149'},
 cedar:{body:'#834c38',edge:'#c48058',shade:'#15262d'},
 glass:{body:'#3d5e6e',edge:'#80a39c',shade:'#18303c'},
 pine:{body:'#67826f',edge:'#adc08d',shade:'#29423b'},
 dark:{body:'#293b40',edge:'#51746e',shade:'#142930'},
 paper:{body:'#d6c79e',edge:'#eee3c1',shade:'#8c7c61'},
};
const q=(id,kind,material,x,y,w,h,extra={})=>({id,kind,material,x,y,w,h,...extra});
const objects=[
 ...[50,775,1030].map((x,i)=>q('beam-'+i,'panel','dark',x,130,16,570,{layer:0})),
 q('north-window','window','glass',190,188,238,211,{layer:0}),
 q('east-window','window','glass',880,208,256,180,{layer:0}),
 q('seed-cabinet','panel','dark',125,482,184,218,{layer:5,trim:true}),
 ...Array.from({length:9},(_,i)=>q('drawer-'+i,'panel','pine',135+(i%3)*57,495+Math.floor(i/3)*59,51,45,{layer:6,trim:true})),
 q('bench','seat','pine',445,528,138,172,{depth:674,shadow:true}),
 q('worktable','surface','cedar',605,542,105,158,{depth:682,shadow:true}),
 q('specimen','vessel','brass',618,524,21,18,{depth:682}),
 q('seed-tray','panel','paper',649,536,39,6,{depth:682}),
 q('exit','door','cedar',742,307,132,393,{layer:5}),
 q('foreground-post','panel','dark',1010,435,52,265,{depth:760,trim:true,shadow:true}),
];
const set=compileSet({world,floor,materials,light,objects});
const rest=setAnchor(set,'specimen','grip'),s=setAnchor(set,'bench','support');
const x0=s[0]+35*scale, seat=(floor-s[1])/scale;
const actor={x:x0,y:floor,facing:1,scale};
const q0=[x0+15*scale,floor-165*scale];
const intent={rest,lift:q0,reachAt:3.8,gripAt:4.4,liftAt:5.2,returnAt:6.0,releaseAt:6.8,settleAt:7.25};
const cap=u=>Math.max(0,Math.min(1,u)),soft=u=>cap(u)**2*(3-2*cap(u));
const pathEnd=709;
const plan=createCameraPlan({
 world:{x:world.x,y:world.y,width:world.w,height:world.h}, duration:12,mode:'pan',
 from:{x:325,y:503,height:640},to:{x:690,y:476,height:540},
 targets:[{id:'story-action',keyframes:[
  {t:0,x:231,y:333,width:130,height:380},
  {t:3.2,x:444,y:330,width:262,height:383},
  {t:7.8,x:444,y:330,width:262,height:383},
  {t:10.6,x:606,y:290,width:284,height:423},{t:12,x:606,y:290,width:284,height:423}]}],
 safeArea:{left:.07,right:.07,top:.05,bottom:.06},
});
registerShot('seed_archive',{draw(g,t){
 const cam=sampleCamera(plan,t,{width:E.W,height:E.H});
 let x=x0,p,held=false,moved={},state={};
 if(t<2.8){const a=groundedWalk(t,{from:280,to:x0,duration:2.8,scale});x=a.x;p=a.pose;}
 else if(t<3.75)p=seatedBeat(t-2.8,{seatHeight:seat,duration:.95});
 else if(t<7.55){const a=propContact(t,{...actor,pose:seatedBeat(1,{seatHeight:seat})},intent);p=a.pose;held=a.held;
  if(held)moved={specimen:{x:a.prop[0]-21*.3,y:a.prop[1]-18*.55,depth:710}};
 }else if(t<8.65)p=seatedBeat(t-7.55,{seatHeight:seat,duration:1.1,standUp:true});
 else{
  const a=groundedWalk(t-8.65,{from:x0,to:pathEnd,duration:1.8,scale});x=a.x;p=a.pose;
  if(t>=10.45){
   state={exit:soft((t-10.85)/1)};
   const grip=setAnchor(set,'exit','handle',state),wrist=[x+p.hF[0]*scale,floor+p.hF[1]*scale],blend=soft((t-10.45)/.4);
   p=handContact(p,{...actor,x},wrist.map((v,i)=>v+(grip[i]-v)*blend),{upper:66,lower:62}).pose;
  }
 }
 g.fillStyle=light.sky;g.fillRect(0,0,E.W,E.H);
 cameraLayer(g,cam,1,g=>drawSet(g,set,{state,moved,actors:[{layer:10,depth:700,paint:g=>drawFigure(g,
 {x,y:floor,s:scale,pose:p,ink:'#eef4ef',inkFar:'#859eae',outfit:{top:'hoodie',color:'#3975aa',legs:'#bed0da'},rim:{color:'#ffdb96',w:2}})}]}));
}});
