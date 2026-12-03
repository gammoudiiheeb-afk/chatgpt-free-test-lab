// M004: recovered authored 2.5D interaction primitives. Native contacts and explicit visibility.
import {rr,circle,shade,alpha} from './core.js';
import {POSES} from './rig2d.js';
import {handContact,seatedBeat} from './acting-v1.js';
import {drawHero,heroGeometry} from './if-invers-cast.js';
import {compileLayout,createLayoutItem,drawLayout,validateLayout} from './scene-layout.js';
import {createCameraPlan,sampleCamera,worldToScreen} from './camera-v2.js';
import {recordInteractionFrame} from './visual-qc-observer.js';
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const id=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,95}$/.test(v);
const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
const fail=s=>{throw new Error('Interaction: '+s);};
const point=p=>{if(!Array.isArray(p)||p.length!==2||!p.every(finite))fail('invalid point');return [...p];};
function box(b,zero=false){if(!b||![b.x,b.y,b.width,b.height].every(finite)||b.width<(zero?0:1e-7)||b.height<=0)fail('invalid rectangle');return {x:b.x,y:b.y,width:b.width,height:b.height};}
const union=bs=>{const x=Math.min(...bs.map(b=>b.x)),y=Math.min(...bs.map(b=>b.y));return {x,y,width:Math.max(...bs.map(b=>b.x+b.width))-x,height:Math.max(...bs.map(b=>b.y+b.height))-y};};
const intersect=(a,b)=>Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));
const mix=(a,b,q)=>a+(b-a)*q;
export const smoothBeat=q=>{q=Math.max(0,Math.min(1,q));return q*q*(3-2*q);};
export function blendPose(a,b,q){q=smoothBeat(q);return Object.fromEntries(Object.keys(a).map(k=>[k,a[k].map((v,i)=>mix(v,b[k][i],q))]));}
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function rect(g,b,c){if(b.width<=0||b.height<=0)return;g.fillStyle=c;g.fillRect(b.x,b.y,b.width,b.height);}
function rounded(g,b,r,c){if(b.width<=0)return;rr(g,b.x,b.y,b.width,b.height,r);g.fillStyle=c;g.fill();}
function clipRects(g,rects){g.beginPath();for(const b of rects)if(b.width>0)g.rect(b.x,b.y,b.width,b.height);g.clip();}
const portals=new WeakSet();
export function createSlidingPortal(spec){
 const opening=box(spec.opening),control=point(spec.control);
 const direction=spec.direction??-1,body=spec.body??'#587486',edge=spec.edge??'#283d49',inside=spec.inside??'#172933',glass=spec.glass??false;
 if(![-1,1].includes(direction)||![body,edge,inside].every(color)||typeof glass!=='boolean')fail('invalid portal appearance');
 const handle=spec.handle===true;if(handle&&(control[0]<opening.x+10||control[0]>opening.x+opening.width-10||control[1]<opening.y+10||control[1]>opening.y+opening.height-10))fail('Handle must lie on its leaf');
 const slideVisible=spec.slideVisible===true;
 const p=Object.freeze({opening:Object.freeze(opening),control:Object.freeze(control),direction,body,edge,inside,glass,handle,slideVisible});
 portals.add(p);return p;
}
export function portalAt(p,open){
 if(!portals.has(p)||!finite(open)||open<0||open>1)fail('invalid portal/open fraction');
 const b=p.opening,w=b.width;
 const leaf={...b,x:b.x+p.direction*w*open};
 const clear={...b,x:p.direction===-1?b.x+w*(1-open):b.x,width:w*open};
 return {open,opening:{...b},leaf,clear,control:[p.control[0]+(p.handle?p.direction*w*open:0),p.control[1]]};
}
export function paintPortalBack(g,p,s){
 const b=s.opening;rounded(g,{x:b.x-5,y:b.y-5,width:b.width+10,height:b.height+5},4,p.edge);rect(g,b,p.inside);
}
export function paintPortalFront(g,p,s){
 const b=s.opening,l=s.leaf;g.save();
 try{clipRects(g,[p.slideVisible?{...b,x:b.x+(p.direction<0?-b.width:0),width:2*b.width}:b]);
  if(!p.glass){rect(g,l,p.body);rect(g,{x:l.x+5,y:l.y+6,width:l.width-10,height:l.height-12},shade(p.body,.07));
   rect(g,{x:l.x+l.width-9,y:l.y,width:9,height:l.height},p.edge);}
  else{
   const trim=7,windowH=l.height*.57;
   rect(g,{x:l.x,y:l.y,width:l.width,height:trim},p.body);
   rect(g,{x:l.x,y:l.y+trim,width:trim,height:windowH},p.body);
   rect(g,{x:l.x+l.width-trim,y:l.y+trim,width:trim,height:windowH},p.body);
   rect(g,{x:l.x+trim,y:l.y+trim,width:l.width-2*trim,height:windowH},alpha('#8eafb8',.23));
   rect(g,{x:l.x,y:l.y+trim+windowH,width:l.width,height:l.height-trim-windowH},p.body);
   rect(g,{x:l.x,y:l.y+l.height-5,width:l.width,height:5},shade(p.body,-.30));
  }
 }finally{g.restore();}
 if(!p.handle){circle(g,...s.control,7,p.edge);circle(g,...s.control,3,'#e7bb87');}
 else if(p.slideVisible||(s.control[0]>=b.x+8&&s.control[0]<=b.x+b.width-8)){rounded(g,{x:s.control[0]-10,y:s.control[1]-4,width:20,height:8},3,p.edge);rounded(g,{x:s.control[0]-8,y:s.control[1]-2,width:16,height:4},2,'#e7bb87');}
}
export function gripActor(actor,target,amount=1){
 const p=actor.pose??POSES.stand,side='F',s=actor.s,f=actor.facing??1;
 if(!finite(amount)||amount<0||amount>1)fail('invalid grip blend');
 const home=[actor.x+p.hF[0]*s*f,actor.y+p.hF[1]*s],q=smoothBeat(amount);
 const aim=[mix(home[0],target[0],q),mix(home[1],target[1],q)];
 const result=handContact(p,{x:actor.x,y:actor.y,facing:f,scale:s},aim,{side,upper:46,lower:45});
 // Ease only the elbow when reaching or releasing, but keep the wrist on its computed path.
 result.pose.eF=p.eF.map((v,i)=>mix(v,result.pose.eF[i],q));
 return {...actor,pose:result.pose,breathing:false};
}
// Entry is a weight transfer, not a translated sit pose. Each foot has a fixed
// world plant before/after its swing. The hip reaches a real seat anchor.
export function boardingActor({progress,startX,floor,seat,scale,t=0}){
 if(!finite(progress)||progress<0||progress>1||!finite(startX)||!finite(floor)||!finite(scale)||scale<=0)fail('invalid boarding geometry');
 const [sx,sy]=point(seat),p=progress,a=.32,b=.72,baseHip=[startX,floor-100*scale],firstHip=[startX+12*scale,baseHip[1]+2*scale],highHip=[sx-4*scale,sy-15*scale],endHip=[sx,sy];
 const smooth=(x,y,v)=>smoothBeat((v-x)/(y-x));
 const blend=(A,B,q)=>A.map((v,i)=>mix(v,B[i],q));
 const swing=(A,B,q,lift)=>[mix(A[0],B[0],smoothBeat(q)),mix(A[1],B[1],smoothBeat(q))-lift*Math.sin(Math.PI*q)**2];
 const rootY=sy+72*scale,feet0=[[startX+3*scale,floor],[startX-11*scale,floor]],feet1=[[sx+46*scale,rootY],[sx+38*scale,rootY]];
 let hip,feet,pose;
 if(p<a){const q=p/a;hip=blend(baseHip,firstHip,smoothBeat(q));feet=[swing(feet0[0],feet1[0],q,28*scale),feet0[1]];pose=blendPose(POSES.stand,POSES.crouch,q);}
 else if(p<b){const q=(p-a)/(b-a);hip=blend(firstHip,highHip,smoothBeat(q));feet=[feet1[0],swing(feet0[1],feet1[1],q,34*scale)];pose=blendPose(POSES.crouch,POSES.sit,q*.66);}
 else{const q=(p-b)/(1-b);hip=blend(highHip,endHip,smoothBeat(q));feet=feet1;pose=blendPose(blendPose(POSES.crouch,POSES.sit,.66),POSES.sit,q);}
 const root=[hip[0],hip[1]+100*scale],localHip=[0,-100],oldHip=pose.hip;
 for(const key of Object.keys(pose))pose[key]=[pose[key][0]-oldHip[0],pose[key][1]-oldHip[1]-100];
 pose.hip=localHip;
 for(let i=0;i<2;i++){
  const side=i===0?'F':'B',f=[(feet[i][0]-root[0])/scale,(feet[i][1]-root[1])/scale],dx=f[0],dy=f[1]+100,d=Math.hypot(dx,dy);
  if(d>104+1e-6||d<1e-6)fail('boarding leg exceeds reach '+d.toFixed(3));
  const h=Math.sqrt(Math.max(0,52*52-d*d/4));pose['f'+side]=f;pose['k'+side]=[dx/2+dy/d*h,-100+dy/2-dx/d*h];
 }
 return {x:root[0],y:root[1],s:scale,t,facing:1,pose,breathing:false,shadow:false,light:'station'};
}
export function seatActor({x,y,scale,facing=1,progress,standUp=false,seatHeight=72,t=0}){
 return {x,y,s:scale,facing,t,pose:seatedBeat(progress,{seatHeight,duration:1,standUp}),breathing:false,shadow:false,light:'home'};
}
export function hipPoint(actor){const p=(actor.pose??POSES.stand).hip;return [actor.x+p[0]*actor.s*(actor.facing??1),actor.y+p[1]*actor.s];}
export function drawMaskedActor(g,actor,masks=null){
 g.save();try{if(masks!==null)clipRects(g,masks);return drawHero(g,actor);}finally{g.restore();}
}
export function inspectInteraction(state){
 if(!state||!id(state.phase)||!state.actor||typeof state.paint!=='function')fail('invalid frame');
 const a=state.actor;
 if(![a.x,a.y,a.s].every(finite)||a.s<=0||![-1,1].includes(a.facing??1)||a.breathing!==false||!a.pose||a.rot)fail('actor must have explicit deterministic pose, scale and facing');
 const g=heroGeometry(a),hip=hipPoint(a),bounds=box(state.bounds),issues=[];
 const issue=(code,message)=>issues.push({code,message,severity:'error'});
 if(intersect(g.bounds,bounds)+1e-5<g.bounds.width*g.bounds.height)issue('ACTOR_OUTSIDE_GROUP','Actor exceeds conservative group envelope');
 const mode=state.support;
 if(!['ground','transition','seat','inside'].includes(mode))fail('invalid actor support');
 if(mode==='ground'){
  if(!finite(state.floor))fail('ground support requires floor');
  if(!g.feet.some(p=>Math.abs(p.y-state.floor)<=2)||g.feet.some(p=>p.y>state.floor+2))issue('INVALID_FOOT_SUPPORT','Grounded actor must plant a foot and not penetrate floor');
 }
 let gripError=null,seatError=null;
 if(state.grip){const target=point(state.grip),hand=g.rightHand;gripError=dist([hand.x,hand.y],target);
  if(!state.portalGeometry||dist(target,point(state.portalGeometry.control))>1e-6)issue('GRIP_NOT_ON_HANDLE','Grip must use the actual current door handle');
  if(gripError>1e-5)issue('GRIP_MISSED','Native wrist does not reach actual control anchor');}
 if(mode==='seat'){
  if(!state.seat)issue('MISSING_SEAT','Seated support requires an explicit seat anchor');
  else{seatError=dist(hip,point(state.seat));if(seatError>1e-5)issue('SEAT_MISSED','Hip does not coincide with seat anchor');}
 }
 if(state.seat&&mode==='transition'&&state.preventBelowSeat&&hip[1]>state.seat[1]+2)issue('SEAT_PENETRATION','Hip passed below actual seat');
 const focus=state.focusBounds?box(state.focusBounds):null;
 if(focus){for(const [name,b] of [['actor',g.bounds],['door',state.portalGeometry?.opening],['leaf',state.portalGeometry?.leaf]])if(b&&intersect(focus,b)+1e-5<b.width*b.height)issue('FOCUS_EXCLUDES_'+name.toUpperCase(),'Interaction framing omits '+name);}
 const open=state.open??null,travel=state.travel??0;
 if(open!==null&&(!finite(open)||open<0||open>1))fail('invalid door state');
 if(!finite(travel))fail('invalid travel');
 if(state.portalGeometry&&Math.abs(state.portalGeometry.open-open)>1e-8)issue('PORTAL_STATE_MISMATCH','Door geometry and timeline disagree');
 if(state.crossing&&!(open>=.999))issue('BLOCKED_PORTAL','Entry/boarding while door is closed or moving');
 if(state.moving&&(mode!=='seat'||open!==0||!state.seat||!state.portalId))issue('UNSAFE_DEPARTURE','Vehicle may depart only after seat attachment and closed door');
 const masks=state.masks===null||state.masks===undefined?null:state.masks.map(b=>box(b,true));
 let visibleFraction=1;
 if(masks!==null){
  for(let i=0;i<masks.length;i++)for(let j=i+1;j<masks.length;j++)if(intersect(masks[i],masks[j])>1e-7)fail('visibility masks must be disjoint');
  visibleFraction=masks.reduce((n,b)=>n+intersect(b,g.bounds),0)/(g.bounds.width*g.bounds.height);
 }
 if((mode==='inside'||state.cabin===true)&&masks===null)issue('MISSING_INTERIOR_MASK','Interior actor must use an explicit aperture mask');
 if(state.cabin&&state.seat&&mode==='seat'&&visibleFraction<.15)issue('PASSENGER_NOT_FRAMED','Passenger has no readable cabin visibility');
 return {schema:'aitrends.interaction-frame.v1',status:issues.length?'FAIL':'PASS',phase:state.phase,support:mode,portal:state.portalId??null,open,travel,moving:state.moving===true,crossing:state.crossing===true,gripError,seatError,masked:masks!==null,visibleFraction,hip,actorBounds:g.bounds,groupBounds:bounds,...(focus?{focusBounds:focus}:{}),issues};
}
const plans=new WeakMap();
export function compileInteraction(spec,viewport){
 if(!spec||!id(spec.id)||!finite(spec.duration)||spec.duration<=0||spec.duration>30||!Number.isInteger(spec.fps)||spec.fps<1||spec.fps>60||typeof spec.evaluate!=='function'||!finite(spec.floor))fail('invalid interaction specification');
 const world=box(spec.world),v={width:viewport.width,height:viewport.height};
 if(![v.width,v.height].every(n=>finite(n)&&n>0))fail('invalid viewport');
 const ts=Array.from({length:Math.ceil(spec.duration*spec.fps)+1},(_,i)=>Math.min(i/spec.fps,spec.duration)),frames=ts.map(t=>{const state=spec.evaluate(t),e=inspectInteraction(state);if(e.status!=='PASS')fail(spec.id+' @ '+t+' '+JSON.stringify(e.issues));return e;});
 let touched=false,prior=0;for(const e of frames){if(e.gripError!==null&&e.gripError<=1e-5)touched=true;if(e.open!==null&&e.open>prior+1e-9&&!touched)fail('Door opened before actual handle contact');if(e.open!==null)prior=e.open;}
 const focused=v.height>v.width&&frames.every(e=>e.focusBounds);
 const envelope=union(frames.map(e=>e.groupBounds)),aspect=v.width/v.height;
 const extent=focused?{width:Math.max(...frames.map(e=>e.focusBounds.width)),height:Math.max(...frames.map(e=>e.focusBounds.height))}:envelope;
 const height=Math.max(extent.width/(aspect*.82),extent.height/.76,focused?0:spec.minHeight??0)*1.03;
 // A stable interaction ROI follows the vehicle only when it actually travels.
 const target=focused?{id:'interaction-focus',keyframes:frames.map((e,i)=>({t:ts[i],...e.focusBounds}))}:{id:'interaction-group',box:envelope};
 const cam=createCameraPlan({world,duration:spec.duration,mode:focused?'follow':'locked',height,...(focused?{lookAhead:0,smoothing:.12,maxHeight:height,minHeight:height}:{from:{x:envelope.x+envelope.width/2,y:envelope.y+envelope.height/2,height}}),fit:true,safeArea:{left:.08,right:.08,top:.10,bottom:.10},targets:[target]});
 const layout=compileLayout({id:spec.id+'-layout',visualGap:12,zones:[{id:'interaction',layer:20,allowedKinds:['prop'],anchorY:[spec.floor,spec.floor]}]});
 const p=Object.freeze({id:spec.id,duration:spec.duration,fps:spec.fps,viewport:Object.freeze(v),sampleCount:frames.length});
 plans.set(p,{spec,layout,cam,v,focused});
 for(const t of ts)sampleInteraction(p,t);
 return p;
}
export function sampleInteraction(plan,t){
 const p=plans.get(plan);if(!p||!finite(t)||t<0||t>plan.duration+1e-7)fail('invalid sampled time');
 t=Math.min(t,plan.duration);
 const state=p.spec.evaluate(t),evidence=inspectInteraction(state);if(evidence.status!=='PASS')fail(plan.id+' @ '+t+' '+JSON.stringify(evidence.issues));
 const camera=sampleCamera(p.cam,t,p.v,p.focused?{actualTargets:{'interaction-focus':evidence.focusBounds}}:undefined);if(camera.issues.some(i=>i.severity==='error'))fail('camera framing rejected');
 const b=evidence.groupBounds;
 const focus=p.focused?evidence.focusBounds:b,lo=worldToScreen(camera,{x:focus.x,y:focus.y}),hi=worldToScreen(camera,{x:focus.x+focus.width,y:focus.y+focus.height});
 if(lo.x<16||lo.y<16||hi.x>p.v.width-16||hi.y>p.v.height-16)fail('Interaction focus clipped');
 evidence.framing={focused:p.focused,scale:camera.scale,center:[camera.cx,camera.cy],actorHeightFraction:evidence.actorBounds.height*camera.scale/p.v.height,focusScreen:{x:lo.x,y:lo.y,width:hi.x-lo.x,height:hi.y-lo.y}};
 // The full vehicle may extend off screen only in a deliberate portrait detail.
 // All critical actor, handle, aperture, and moving leaf bounds remain protected.
 const items=[createLayoutItem({id:'interaction-group',kind:'prop',zone:'interaction',anchor:[b.x+b.width/2,p.spec.floor],bounds:b,protected:!p.focused,paint(){}})];
 const r=validateLayout(p.layout,items,camera);if(r.status!=='PASS')fail('group layout rejected '+JSON.stringify(r.issues));
 return {state,evidence,camera,layout:p.layout,group:items[0]};
}
export function drawInteraction(g,plan,t,{drawSurface}={}){
 const s=sampleInteraction(plan,t);let draws=0;
 const group=createLayoutItem({...s.group,paint(g){
  s.state.paint(g,()=>{
   if(++draws!==1)fail('duplicate actor paint');
   drawMaskedActor(g,s.state.actor,s.state.masks??null);
  });
 }});
 const layout=drawLayout(g,s.layout,[group],s.camera,{drawSurface});
 if(draws!==1)fail('missing actor paint');
 const e={...s.evidence,actorDraws:draws,drawOrder:layout.drawOrder};
 recordInteractionFrame(e);return e;
}
