// Opt-in, deterministic facial performance for the existing 2D rig.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const lerp=(a,b,u)=>a+(b-a)*u;
const smooth=u=>(u=clamp(u,0,1),u*u*(3-2*u));
const defaults=Object.freeze({gazeX:0,gazeY:0,eye:1,liftL:0,liftR:0,weightL:0,weightR:0,smile:.58,open:0});
const range={gazeX:[-1,1],gazeY:[-1,1],eye:[.35,1.5],liftL:[-1,1],liftR:[-1,1],weightL:[0,1],weightR:[0,1],smile:[-1,1],open:[0,1]};
const tracks=new WeakSet();
export function compileFaceTrack(keys,{blinks=[]}={}){
 if(!Array.isArray(keys)||keys.length<1||keys.length>300||keys[0]?.at!==0)throw RangeError('Face track starts at zero (1–300 keys)');
 let prior=-1,s=defaults;
 const timeline=keys.map(({at,...updates})=>{
  if(!Number.isFinite(at)||at<=prior)throw RangeError('Face keys must increase');
  for(const [k,v] of Object.entries(updates)){
   if(!Object.hasOwn(range,k)||!Number.isFinite(v)||v<range[k][0]||v>range[k][1])throw RangeError('Invalid face parameter: '+k);
  }
  prior=at;s=Object.freeze({...s,...updates});return Object.freeze({at,s});
 });
 if(!Array.isArray(blinks)||blinks.length>100)throw RangeError('Invalid blink list');
 let last=-1;
 const events=blinks.map(({at,duration=.16})=>{
  if(!Number.isFinite(at)||at<0||!Number.isFinite(duration)||duration<.08||duration>.5||at<last)throw RangeError('Invalid or overlapping blink');
  last=at+duration;
  return Object.freeze({at,duration});
 });
 const track=Object.freeze({timeline:Object.freeze(timeline),events:Object.freeze(events)});tracks.add(track);return track;
}
export function sampleFace(track,t,{headPixels=140}={}){
 if(!tracks.has(track)||!Number.isFinite(t)||!Number.isFinite(headPixels)||headPixels<=0)throw RangeError('Expected a compiled face track, finite seconds and positive pixel diameter');
 const next=track.timeline.findIndex(k=>k.at>t);
 const b=next<0?track.timeline.at(-1):track.timeline[next],a=next>0?track.timeline[next-1]:b;
 const u=a===b?0:smooth((t-a.at)/(b.at-a.at));
 const state=Object.fromEntries(Object.keys(defaults).map(k=>[k,lerp(a.s[k],b.s[k],u)]));
 const event=track.events.find(e=>t>=e.at&&t<e.at+e.duration);
 const v=event?(t-event.at)/event.duration:0;
 return {...state,blink:event?(v<.42?smooth(v/.42):smooth((1-v)/.58)):0,detail:smooth((headPixels-32)/52)};
}
export function paintFacePerformance(g,hx,hy,r,features,{color,front=false,cap=false}){
 const fx=hx+(front?0:r*.34),xs=front?[fx-r*.34,fx+r*.34]:[fx-r*.26,fx+r*.32];
 // The forward cap shadows the upper face. With visible brows, open up
 // room below the brim without changing the legacy resting eye position.
 const capRoom=cap?smooth(Math.max(features.weightL,features.weightR)*features.detail*1.55):0;
 const ey=hy-r*.16+features.gazeY*r*.063+capRoom*r*.25,dx=features.gazeX*r*.114;
 g.save();
 g.beginPath();g.arc(hx,hy,r*.96,0,Math.PI*2);g.clip();
 g.strokeStyle=g.fillStyle=color;g.lineCap='round';g.lineJoin='round';
 for(const [i,x] of xs.entries()){
  const at=x+dx,v=r*.124*(i===0&&!front?.9:1);
  const h=v*.83*features.eye*(1-features.blink);
  g.beginPath();g.ellipse(at,ey,v,Math.max(v*.16,h),0,0,Math.PI*2);g.fill();
  const weight=(i===0?features.weightL:features.weightR)*features.detail;
  if(weight>.001){
   const lift=i===0?features.liftL:features.liftR;
   const cx=at,cy=hy-r*(cap?.092+.032*lift:.375+.065*lift);
   g.save();g.globalAlpha*=weight;g.lineWidth=r*.052;
   if(cap){g.beginPath();g.rect(hx-r,hy-r*.173,2*r,1.1*r);g.clip();}
   g.beginPath();g.moveTo(cx-r*.115,cy+r*.029);
   g.quadraticCurveTo(cx,cy-r*.085,cx+r*.115,cy+r*.024);g.stroke();g.restore();
  }
 }
 const mx=fx+(front?0:r*.04),my=hy+r*.31,w=r*lerp(.235,.125,features.open);
 const curl=features.smile*r*.30,opening=features.open*r*.24;
 g.lineWidth=r*.073;
 g.beginPath();g.moveTo(mx-w,my);g.bezierCurveTo(mx-w*.8,my+curl-opening,mx+w*.8,my+curl-opening,mx+w,my);
 if(features.open>.01){
  g.bezierCurveTo(mx+w*.8,my+curl+opening,mx-w*.8,my+curl+opening,mx-w,my);g.closePath();g.fill();
 }
 g.stroke();g.restore();
}
