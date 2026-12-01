// Declarative 2.5D set assembly; no scene names, randomness, or previous-frame state.
import { rr, seg, circle, linGrad } from './core.js';
const clamp=v=>Math.min(1,Math.max(0,v));
const validColor=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
const validId=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,63}$/.test(v);
const compare=(a,b)=>a.layer-b.layer||a.depth-b.depth||a.order-b.order;
function fill(g,x,y,w,h,r,c){rr(g,x,y,w,h,r);g.fillStyle=c;g.fill();}
function rect({x,y,w,h}){return [x,y,w,h];}
function panel(g,n,colors){
 const [x,y,w,h]=rect(n);fill(g,x,y,w,h,n.radius,colors.body);
 if(n.trim)fill(g,x,y,w,Math.min(h,4),1,colors.edge);
}
function aperture(g,n,c,light){
 const [x,y,w,h]=rect(n),m=Math.min(9,w/9,h/9);
 fill(g,x,y,w,h,2,c.edge);
 g.save();g.beginPath();g.rect(x+m,y+m,w-2*m,h-2*m);g.clip();
 g.fillStyle=linGrad(g,x,y,x,y+h,[light.sky,light.horizon]);g.fillRect(x,y,w,h);
 circle(g,x+w*.73,y+h*.26,Math.min(w,h)*.11,light.glow);
 for(let j=0;j<9;j++){const height=h*(.18+((j*7+3)%9)*.053);g.fillStyle=c.body;
  g.fillRect(x+w*j/9,y+h-height,w/9+1,height);}
 g.restore();
 seg(g,[[x+w*.5,y+m],[x+w*.5,y+h-m]],Math.max(1,m*.4),c.edge);
}
function support(g,n,c){
 const [x,y,w,h]=rect(n),t=Math.min(h*.23,12);
 panel(g,{...n,h:t},c);
 fill(g,x+w*.11,y+t,w*.09,h-t,1,c.edge);
 fill(g,x+w*.8,y+t,w*.09,h-t,1,c.edge);
}
function seat(g,n,c){
 const [x,y,w,h]=rect(n),t=Math.min(11,h*.16),cap=h*.5;
 fill(g,x,y,w*.14,h,3,c.edge);fill(g,x,y+cap,w,t,3,c.body);
 fill(g,x+w*.82,y+cap+t,w*.11,h-cap-t,1,c.edge);
}
function vessel(g,n,c){
 const [x,y,w,h]=rect(n);
 fill(g,x,y,w*.8,h,Math.min(3,h*.16),c.body);
 g.strokeStyle=c.edge;g.lineWidth=Math.max(1,w*.13);
 g.beginPath();g.arc(x+w*.8,y+h*.45,w*.19,-Math.PI/2,Math.PI/2);g.stroke();
}
function bag(g,n,c){
 const [x,y,w,h]=rect(n),top=y+h*.22;
 g.strokeStyle=c.edge;g.lineWidth=Math.max(2,w*.09);
 g.beginPath();g.moveTo(x+w*.30,top);g.quadraticCurveTo(x+w*.5,y-h*.03,x+w*.70,top);g.stroke();
 fill(g,x,top,w,h*.78,Math.min(w*.13,7),c.body);
 fill(g,x+w*.08,top+h*.13,w*.84,h*.13,2,c.shade);
 fill(g,x+w*.45,top+h*.18,w*.10,h*.10,1,c.edge);
}
function doorway(g,n,c,open){
 const [x,y,w,h]=rect(n),m=Math.min(w*.09,9);
 fill(g,x,y,w,h,3,c.edge);
 fill(g,x+m,y+m,w-2*m,h-m,1,c.shade);
 fill(g,x+m,y+m,(w-2*m)*(1-.68*open),h-m,1,c.body);
 const [hx,hy]=doorGrip(n,open);circle(g,hx,hy,Math.min(5,w*.05),c.edge);
}
const snap=(x,y)=>[x,y];
function doorGrip(n,o){const m=Math.min(n.w*.09,9);return snap(n.x+m+(n.w-2*m)*(1-.68*o)*.82,n.y+n.h*.62);}
const kinds=Object.freeze({
 panel:{draw:panel,anchors:n=>({center:[n.x+n.w/2,n.y+n.h/2]})},
 window:{draw:aperture,anchors:n=>({center:[n.x+n.w/2,n.y+n.h/2]})},
 surface:{draw:support,solid:true,anchors:n=>({top:[n.x+n.w*.5,n.y]})},
 seat:{draw:seat,solid:true,anchors:n=>({support:[n.x+n.w*.55,n.y+n.h*.5]})},
 vessel:{draw:vessel,anchors:n=>({grip:[n.x+n.w*.3,n.y+n.h*.55]})},
 bag:{draw:bag,anchors:n=>({grip:[n.x+n.w*.5,n.y+n.h*.10]})},
 door:{draw:doorway,solid:true,moving:true,anchors:(n,open)=>({handle:doorGrip(n,open),threshold:[n.x+n.w*.52,n.y+n.h]}),cue:'door_open'},
});
export function assetRegistry(){
 return Object.fromEntries(Object.entries(kinds).map(([key,d])=>[key,{solid:d.solid===true,moving:d.moving===true,cue:d.cue??null}]));
}
function fail(s){throw new Error('Procedural set: '+s);}
function bounds(value){
 if(!value||![value.x,value.y,value.w,value.h].every(Number.isFinite)||value.w<=0||value.h<=0)fail('invalid bounds');
 return {x:value.x,y:value.y,w:value.w,h:value.h};
}
function inside(a,b){
 return a.x>=b.x&&a.y>=b.y&&a.x+a.w<=b.x+b.w&&a.y+a.h<=b.y+b.h;
}
function style(value,fields,label){
 if(!value||fields.some(k=>!validColor(value[k])))fail('invalid '+label);
 return Object.freeze(Object.fromEntries(fields.map(k=>[k,value[k]])));
}
export function compileSet(spec){
 if(!spec||!Array.isArray(spec.objects)||spec.objects.length>160)fail('expected up to 160 objects');
 const world=Object.freeze(bounds(spec.world)),floor=spec.floor;
 if(!Number.isFinite(floor)||floor<world.y||floor>world.y+world.h)fail('invalid floor');
 const light=style(spec.light,['sky','horizon','glow','wall','floor','floorDark'],'lighting');
 const entries=Object.entries(spec.materials??{});
 const mats=Object.create(null);
 for(const [k,v] of entries){if(!validId(k))fail('invalid material ID');mats[k]=style(v,['body','edge','shade'],'material '+k);}
 const ids=new Set(),objects=Object.freeze(spec.objects.map((p,order)=>{
  if(!p||!validId(p.id)||ids.has(p.id))fail('invalid or duplicate object ID');
  ids.add(p.id);
  if(!Object.hasOwn(kinds,p.kind)||!Object.hasOwn(mats,p.material))fail('unknown type or material on '+p.id);
  const b=bounds(p);
  if(!inside(b,world))fail('out of world: '+p.id);
  const layer=p.layer??10,depth=p.depth??(b.y+b.h),radius=p.radius??4;
  if(!Number.isFinite(layer)||!Number.isFinite(depth)||!Number.isFinite(radius)||radius<0)fail('invalid layer or radius on '+p.id);
  return Object.freeze({...b,id:p.id,material:p.material,kind:p.kind,layer,depth,radius,trim:p.trim===true,shadow:p.shadow===true,solid:p.solid===undefined?kinds[p.kind].solid===true:p.solid===true,order});
 }).sort(compare));
 return Object.freeze({world,floor,light,materials:Object.freeze(mats),objects});
}
function openFor(state,id){
 if(!Object.hasOwn(state,id))return 0;
 if(!Number.isFinite(state[id]))fail('invalid motion state for '+id);
 return clamp(state[id]);
}
export function setAnchor(set,id,name,state={}){
 const n=set.objects.find(n=>n.id===id);
 if(!n)fail('missing object '+id);
 const keys=kinds[n.kind].anchors(n,openFor(state,id));
 if(!Object.hasOwn(keys,name))fail('unknown anchor '+id+'.'+name);
 return keys[name];
}
export function blockedPath(set,from,to,y,state={}){
 if(![from,to,y].every(Number.isFinite))fail('invalid path');
 const a=Math.min(from,to),b=Math.max(from,to);
 return set.objects.filter(n=>n.solid&&n.x<b&&n.x+n.w>a&&n.y<y&&
 n.y+n.h>=y&&!(n.kind==='door'&&openFor(state,n.id)>.85)).map(n=>n.id);
}

// Common renderer rule: higher world depth is nearer. Within a layer,
// compositing draws every silhouette once back-to-front, so partial overlap
// covers only the pixels in front. Objects keep their world identity/position.
export function depthOrder(entries){
 const out=entries.map((n,order)=>{
  if(!n||!Number.isFinite(n.layer)||!Number.isFinite(n.depth))fail('invalid compositing depth');
  return {...n,order};
 });
 return out.sort(compare);
}
export function drawSet(g,set,{state={},actors=[],moved={}}={}){
 const objects=set.objects.map(n=>{
  if(!Object.hasOwn(moved,n.id))return n;
  const o=moved[n.id];
  if(!o||![o.x,o.y,o.layer??n.layer,o.depth??n.depth].every(Number.isFinite))fail('invalid moved object '+n.id);
  return {...n,x:o.x,y:o.y,layer:o.layer??n.layer,depth:o.depth??n.depth,shadow:false};
 });
 for(const id of Object.keys(moved))if(!set.objects.some(n=>n.id===id))fail('unknown moved object '+id);
 const extra=actors.map(a=>{
  if(!a||typeof a.paint!=='function')fail('invalid actor');
  return {...a,actor:true};
 });
 const ordered=depthOrder([...objects,...extra]);
 const {world:b,light:c}=set;
 g.fillStyle=linGrad(g,b.x,b.y,b.x,set.floor,[c.sky,c.wall]);g.fillRect(b.x,b.y,b.w,b.h);
 g.fillStyle=linGrad(g,b.x,set.floor,b.x,b.y+b.h,[c.floor,c.floorDark]);
 g.fillRect(b.x,set.floor,b.w,b.y+b.h-set.floor);
 seg(g,[[b.x,set.floor],[b.x+b.w,set.floor]],3,c.horizon);
 for(const n of ordered){
  if(n.actor){g.save();try{n.paint(g);}finally{g.restore();}continue;}
  if(n.shadow){g.fillStyle='#00000028';g.beginPath();g.ellipse(n.x+n.w/2,n.y+n.h,n.w*.48,Math.min(10,n.h*.08),0,0,2*Math.PI);g.fill();}
  const def=kinds[n.kind];def.draw(g,n,set.materials[n.material],def.moving?openFor(state,n.id):c);
 }
}
