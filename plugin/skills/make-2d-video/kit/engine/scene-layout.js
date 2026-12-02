// Deterministic world-space placement and depth ordering for reusable 2D/2.5D objects.
// Geometry is checked before painting. No per-frame collision "fixup" or teleports.
import {cameraLayer,worldToScreen} from './camera-v2.js';
import {createAsset,drawAsset,assetAnchor} from './transport-assets.js';
import {recordLayoutFrame} from './visual-qc-observer.js';
export const DEFAULT_SPACING=Object.freeze({building:36,vehicle:72,aircraft:100,character:28,prop:16,furniture:24,decor:8});
const KINDS=Object.freeze(Object.keys(DEFAULT_SPACING));
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const validId=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,95}$/.test(v);
const nonnegative=(v,name)=>{if(!finite(v)||v<0)throw new RangeError('Layout invalid '+name);return v;};
function point(p,name){if(!Array.isArray(p)||p.length!==2||!p.every(finite))throw new TypeError('Layout invalid '+name);return Object.freeze([...p]);}
function box(b){if(!b||![b.x,b.y,b.width,b.height].every(finite)||b.width<=0||b.height<=0)throw new TypeError('Layout invalid bounds');return Object.freeze({x:b.x,y:b.y,width:b.width,height:b.height});}
function range(r){if(!Array.isArray(r)||r.length!==2||!r.every(finite)||r[0]>r[1])throw new TypeError('Layout invalid support range');return Object.freeze([...r]);}
const maxX=b=>b.x+b.width,maxY=b=>b.y+b.height;
const contains=(b,p,tol=1e-6)=>p[0]>=b.x-tol&&p[0]<=maxX(b)+tol&&p[1]>=b.y-tol&&p[1]<=maxY(b)+tol;
function pairKey(a,b){return [a,b].sort().join('|');}
function deepFreeze(o){if(o&&typeof o==='object'){for(const v of Object.values(o))deepFreeze(v);Object.freeze(o);}return o;}
const plans=new WeakSet();
export function compileLayout(spec){
 if(!spec||!validId(spec.id)||!Array.isArray(spec.zones)||!spec.zones.length)throw new TypeError('Layout requires ID and zones');
 const zones={};
 for(const z of spec.zones){
  if(!validId(z.id)||Object.hasOwn(zones,z.id)||!finite(z.layer)||!Array.isArray(z.allowedKinds)||!z.allowedKinds.length||z.allowedKinds.some(k=>!KINDS.includes(k)))throw new TypeError('Layout invalid zone');
  const support=z.support??'ground',occlusion=z.occlusion??'solid';
  if(!['ground','air','attached'].includes(support)||!['solid','background'].includes(occlusion))throw new RangeError('Layout invalid support/occlusion mode');
  if(occlusion==='background'&&z.allowedKinds.some(k=>!['building','decor'].includes(k)))throw new Error('Only architecture/decor may be background');
  if(support==='air'&&z.allowedKinds.some(k=>!['aircraft','decor'].includes(k)))throw new Error('Airspace requires airborne kinds');
  zones[z.id]={id:z.id,layer:z.layer,support,occlusion,allowedKinds:[...new Set(z.allowedKinds)],anchorY:range(z.anchorY),minGap:nonnegative(z.minGap??0,'zone gap'),physicalPlane:z.physicalPlane??z.id};
  if(!validId(zones[z.id].physicalPlane))throw new TypeError('Invalid physical plane');
 }
 const spacing={...DEFAULT_SPACING,...(spec.spacing??{})};
 for(const [kind,gap] of Object.entries(spacing)){if(!KINDS.includes(kind))throw new RangeError('Unknown spacing kind');nonnegative(gap,'spacing');}
 const permissions={};for(const q of spec.occlusionPermissions??[]){
  if(!validId(q.front)||!validId(q.back)||q.front===q.back||typeof q.reason!=='string'||!q.reason.trim()||!finite(q.maxCoveredFraction)||q.maxCoveredFraction<0||q.maxCoveredFraction>1)throw new TypeError('Explicit occlusion permission required');
  const key=pairKey(q.front,q.back);if(Object.hasOwn(permissions,key))throw new Error('Duplicate occlusion permission');
  permissions[key]={front:q.front,back:q.back,reason:q.reason,maxCoveredFraction:q.maxCoveredFraction,allowProtected:q.allowProtected===true};
 }
 const p=deepFreeze({id:spec.id,zones,spacing,permissions,visualGap:nonnegative(spec.visualGap??10,'visual gap'),safeMargin:nonnegative(spec.safeMargin??16,'safe margin')});
 plans.add(p);return p;
}
export function createLayoutItem(spec){
 if(!spec||!validId(spec.id)||!KINDS.includes(spec.kind)||!validId(spec.zone)||typeof spec.paint!=='function')throw new TypeError('Layout invalid item');
 const anchor=point(spec.anchor,'anchor'),bounds=box(spec.bounds);
 const support=spec.support??'ground';
 if(!['ground','air','attached'].includes(support))throw new TypeError('Layout invalid item support');
 const anchors={};for(const [id,p] of Object.entries(spec.supportAnchors??{})){if(!validId(id))throw new TypeError('Invalid support anchor ID');anchors[id]=point(p,'support anchor');}
 const attach=spec.attach===undefined?null:spec.attach;
 if(support==='attached'&&(!attach||!validId(attach.parent)||!validId(attach.anchor)||typeof attach.reason!=='string'||!attach.reason.trim()))throw new TypeError('Attachment requires explicit parent, support anchor and reason');
 if(support!=='attached'&&attach)throw new TypeError('Attachment must use attached support');
 const footprint=range(spec.footprint??[bounds.x,maxX(bounds)]);
 if(footprint[0]<bounds.x-1e-6||footprint[1]>maxX(bounds)+1e-6||anchor[0]<footprint[0]-1e-6||anchor[0]>footprint[1]+1e-6)throw new RangeError('Footprint must lie inside bounds and contain anchor x');
 return Object.freeze({id:spec.id,kind:spec.kind,zone:spec.zone,anchor,bounds,footprint,support,supportAnchors:Object.freeze(anchors),attach:attach?Object.freeze({...attach}):null,protected:spec.protected===true,contacts:Object.freeze((spec.contacts??[]).map(p=>point(p,'contact'))),paint:spec.paint});
}
export function assetBounds(a){
 // Conservative local silhouettes include wheels, wings, tail, propeller and roof.
 // Diffuse contact shadows are deliberately excluded. These are not physical 3D hulls.
 const id=a.id,s=a.s;let r;
 if(s.category==='aircraft')r=[-220,-98,220,80];
 else if(s.category==='vehicle')r=[-215,-154,215,0];
 else if(id==='control-tower')r=[-72,-382,78,0];
 else{const w=s.w-24,h=s.h-20;r=[-w/2-7,-h-15,w/2+25,0];}
 const c=Math.cos(a.rotation),sn=Math.sin(a.rotation);
 const p=[[r[0],r[1]],[r[2],r[1]],[r[2],r[3]],[r[0],r[3]]].map(([x,y])=>[a.x+x*a.scale*a.facing*c-y*a.scale*sn,a.y+x*a.scale*a.facing*sn+y*a.scale*c]);
 const loX=Math.min(...p.map(v=>v[0])),loY=Math.min(...p.map(v=>v[1])),hiX=Math.max(...p.map(v=>v[0])),hiY=Math.max(...p.map(v=>v[1]));
 return box({x:loX,y:loY,width:hiX-loX,height:hiY-loY});
}
export function layoutAsset(id,assetId,zone,options={},layout={}){
 const a=createAsset(assetId,options),support=layout.support??'ground';
 if(a.s.category==='aircraft'&&support==='ground'&&a.gear<.999)throw new RangeError('Grounded aircraft requires extended landing gear');
 const supportAnchors={};for(const name of layout.supportAnchors??[])supportAnchors[name]=assetAnchor(a,name);
 const item=createLayoutItem({id,kind:a.s.category,zone,bounds:assetBounds(a),anchor:assetAnchor(a,support==='air'?'center':'ground'),support,supportAnchors,protected:layout.protected,paint:g=>drawAsset(g,a)});
 return item;
}
function project(b,c){
 if(!c)return b;
 const p=worldToScreen(c,{x:b.x,y:b.y},1);
 return {x:p.x,y:p.y,width:b.width*c.scale,height:b.height*c.scale};
}
function overlap(a,b){return Math.max(0,Math.min(maxX(a),maxX(b))-Math.max(a.x,b.x))*Math.max(0,Math.min(maxY(a),maxY(b))-Math.max(a.y,b.y));}
function separation(a,b){return Math.max(a.x-maxX(b),b.x-maxX(a),a.y-maxY(b),b.y-maxY(a));}
function footprintGap(a,b){return Math.max(a.footprint[0]-b.footprint[1],b.footprint[0]-a.footprint[1]);}
const compare=(a,b)=>a.zone.layer-b.zone.layer||a.item.anchor[1]-b.item.anchor[1]||a.item.id.localeCompare(b.item.id);
export function validateLayout(plan,items,camera=null){
 if(!plans.has(plan)||!Array.isArray(items)||!items.length)throw new TypeError('Expected compiled layout and nonempty item list');
 const issues=[],byId=new Map(),ordered=[],attached=new Set(),occlusions=[];
 let minimumGap=null,pairs=0,backgroundOverlaps=0;
 const issue=(code,a,b,message)=>issues.push({code,a,b:b??null,message,severity:'error'});
 for(const item of items){
  if(!item||!validId(item.id)||byId.has(item.id))throw new Error('Missing or duplicate layout item ID');
  const z=plan.zones[item.zone];if(!z){issue('UNKNOWN_ZONE',item.id,null,'Item has no declared placement zone');continue;}
  const e={item,zone:z,screen:project(item.bounds,camera)};byId.set(item.id,e);ordered.push(e);
  if(!z.allowedKinds.includes(item.kind))issue('FORBIDDEN_KIND',item.id,null,'Object kind not permitted on this zone');
  if(item.support!==z.support)issue('SUPPORT_MODE_MISMATCH',item.id,null,'Object support does not match zone');
  const [lo,hi]=z.anchorY;if(item.anchor[1]<lo-1e-6||item.anchor[1]>hi+1e-6)issue('UNSUPPORTED_ANCHOR',item.id,null,'Ground/air anchor outside declared band');
  if(item.support==='ground'&&item.kind==='character'){
   if(!item.contacts.length||!item.contacts.some(p=>Math.abs(p[1]-item.anchor[1])<=2))issue('UNPLANTED_CHARACTER',item.id,null,'No foot contact with the declared support');
   if(item.contacts.some(p=>p[1]>item.anchor[1]+2))issue('FOOT_BELOW_SURFACE',item.id,null,'A foot penetrates the support surface');
  }
  if(!contains(item.bounds,item.anchor,2))issue('ANCHOR_OUTSIDE_BOUNDS',item.id,null,'Placement anchor is inconsistent with geometry');
  if(camera&&item.protected){
   const m=plan.safeMargin,b=e.screen,v=camera.viewport;
   if(b.x<m||b.y<m||maxX(b)>v.width-m||maxY(b)>v.height-m)issue('PROTECTED_SUBJECT_CLIPPED',item.id,null,'Protected subject outside camera safe area');
  }
 }
 ordered.sort(compare);
 const index=new Map(ordered.map((e,i)=>[e.item.id,i]));
 for(const e of ordered){const a=e.item;if(a.support!=='attached')continue;
  const parent=byId.get(a.attach?.parent),p=parent?.item.supportAnchors[a.attach.anchor];
  if(!p||!parent||parent.item.id===a.id||index.get(parent.item.id)>=index.get(a.id)||Math.hypot(p[0]-a.anchor[0],p[1]-a.anchor[1])>2){
   issue('INVALID_ATTACHMENT',a.id,a.attach?.parent,'No matching explicit support anchor on an earlier-drawn parent');continue;
  }
  attached.add(pairKey(a.id,parent.item.id));
 }
 for(let i=0;i<ordered.length;i++)for(let j=i+1;j<ordered.length;j++){
  const back=ordered[i],front=ordered[j],a=back.item,b=front.item,key=pairKey(a.id,b.id);pairs++;
  if(attached.has(key))continue;
  if(back.zone.physicalPlane===front.zone.physicalPlane){
   const gap=footprintGap(a,b),required=Math.max(plan.spacing[a.kind],plan.spacing[b.kind],back.zone.minGap,front.zone.minGap);
   minimumGap=minimumGap===null?gap:Math.min(minimumGap,gap);
   if(gap+1e-6<required)issue('SAME_PLANE_SPACING',a.id,b.id,'Footprint gap '+gap.toFixed(2)+' < '+required);
   continue;
  }
  const area=overlap(back.screen,front.screen);
  // Distant background silhouettes may be covered, but a protected subject
  // never becomes a background merely because an author labels the zone so.
  if(back.zone.occlusion==='background'&&!a.protected){if(area>0)backgroundOverlaps++;continue;}
  const gap=separation(back.screen,front.screen);
  if(gap+1e-6>=plan.visualGap)continue;
  const perm=plan.permissions[key],fraction=area/(back.screen.width*back.screen.height);
  if(perm&&perm.front===b.id&&perm.back===a.id&&(!a.protected||perm.allowProtected)&&fraction<=perm.maxCoveredFraction+1e-9){
   occlusions.push({front:b.id,back:a.id,coveredFraction:fraction,reason:perm.reason});continue;
  }
  issue(a.protected?'PROTECTED_SUBJECT_OCCLUSION':'UNAPPROVED_VISUAL_OVERLAP',a.id,b.id,'Projected separation '+gap.toFixed(2)+' < '+plan.visualGap+'; covered fraction '+fraction.toFixed(4));
 }
 return {schema:'aitrends.scene-layout.v1',layout:plan.id,status:issues.length?'FAIL':'PASS',itemCount:ordered.length,pairs,minimumSamePlaneGap:minimumGap,backgroundOverlaps,approvedOcclusions:occlusions,issues,drawOrder:ordered.map(e=>e.item.id),ordered:ordered.map(e=>e.item)};
}
export function drawLayout(g,plan,items,camera,{drawSurface}={}){
 const result=validateLayout(plan,items,camera);
 if(result.status!=='PASS'){const {ordered,...report}=result;recordLayoutFrame(report);throw new Error('Scene layout violation: '+result.issues.slice(0,4).map(x=>x.code+' '+x.a+'/'+x.b+' '+x.message).join('; '));}
 // Only this applied transform and sorted sequence is recorded as successful.
 cameraLayer(g,camera,1,g=>{
  if(drawSurface)drawSurface(g);
  for(const item of result.ordered){g.save();try{item.paint(g);}finally{g.restore();}}
 });
 const {ordered,...report}=result;recordLayoutFrame(report);return report;
}
