// M007: one actual paint pass for native selection and adaptive composition.
import {solveComposition,sampleComposition} from './adaptive-composition.js';
import {getSelectedShot,selectedRequest} from './asset-selection.js';
import {drawSelectedLayout} from './selected-assets.js';
import {recordCompositionFrame} from './visual-qc-observer.js';
const records=new WeakMap();
export function compileSelectedComposition(selection,shotId,spec,viewport){
 const shot=getSelectedShot(selection,shotId);
 if(spec?.id!==shot.id||!Array.isArray(spec.objects))throw new Error('Selected composition identity mismatch');
 const ids=new Set(spec.objects.map(o=>o.id));
 for(const r of shot.requests){selectedRequest(shot,r.id);if(!ids.has(r.id))throw new Error('Selected composition omitted required slot '+r.id);}
 const plan=solveComposition(spec,viewport),result=Object.freeze({id:shot.id,composition:plan});
 records.set(result,{shot,layout:spec.layout,plan});return result;
}
export function sampleSelectedComposition(wrapper,t){
 const r=records.get(wrapper);if(!r)throw new Error('Compile selected composition first');
 return sampleComposition(r.plan,t);
}
export function drawSelectedComposition(g,wrapper,t,{drawSurface}={}){
 const r=records.get(wrapper);if(!r)throw new Error('Compile selected composition first');
 const f=sampleComposition(r.plan,t),selection=drawSelectedLayout(g,r.shot,r.layout,f.items,f.camera,{drawSurface});
 const p=r.plan,evidence={schema:'aitrends.composition-frame.v1',status:'PASS',plan:p.id,choices:p.choices,viewport:p.viewport,cameraHeight:p.cameraHeight,metrics:f.metrics,drawOrder:selection.drawOrder,issues:[]};
 recordCompositionFrame(evidence);return {selection,composition:evidence};
}
