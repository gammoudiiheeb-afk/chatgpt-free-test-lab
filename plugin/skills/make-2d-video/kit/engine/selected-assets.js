// A selected native asset is painted through the existing layout engine.
// A receipt is emitted only after that actual paint callback has returned.
import {selectedRequest} from './asset-selection.js';
import {layoutAsset,createLayoutItem,drawLayout} from './scene-layout.js';
import {recordAssetSelectionFrame} from './visual-qc-observer.js';
import {hasExpandedAsset} from './expanded-assets.js';
import {expandedLayoutAsset} from './expanded-layout.js';
const bindings=new WeakMap();
export function selectedLayoutAsset(shot,slot,zone,options={},layout={}){
 const req=selectedRequest(shot,slot),a=req.selected;
 if(a.type!=='asset'||a.adapter!=='native-layout')throw new Error('Native layout adapter unavailable for '+a.type+':'+a.id);
 if(Object.hasOwn(options,'id')||Object.hasOwn(options,'assetId')||Object.hasOwn(options,'kind'))throw new Error('Selection may not be overridden by placement');
 const item=hasExpandedAsset(a.id)?expandedLayoutAsset(slot,a.id,zone,options,layout):layoutAsset(slot,a.id,zone,options,layout);
 bindings.set(item,{shot,req});return item;
}
export function drawSelectedLayout(g,shot,layout,items,camera,{drawSurface}={}){
 if(shot?.status!=='PASS'||!Array.isArray(items))throw new Error('Resolved selection and layout items required');
 const seen=new Set(),painted=[];
 const wrapped=items.map(item=>{
  const b=bindings.get(item);
  if(!b){if(shot.requests.some(r=>r.id===item.id))throw new Error('Required selected slot bypassed native adapter: '+item.id);return item;}
  if(b.shot!==shot||seen.has(b.req.id))throw new Error('Foreign or duplicate selected item');seen.add(b.req.id);
  return createLayoutItem({...item,paint(ctx){item.paint(ctx);painted.push({slot:b.req.id,type:b.req.selected.type,asset:b.req.selected.id});}});
 });
 if(shot.requests.some(r=>!seen.has(r.id)))throw new Error('Not every selected request is staged');
 const receipt=drawLayout(g,layout,wrapped,camera,{drawSurface});
 if(painted.length!==shot.requests.length||new Set(painted.map(p=>p.slot)).size!==painted.length)throw new Error('Selected asset paint incomplete');
 const evidence={schema:'aitrends.asset-selection-frame.v1',status:'PASS',shot:shot.id,selected:shot.requests.map(r=>({slot:r.id,type:r.selected.type,asset:r.selected.id})),painted,drawOrder:receipt.drawOrder,issues:[]};
 recordAssetSelectionFrame(evidence);return evidence;
}
