// Per-frame structural evidence for the optional offline visual QA pass.
// Instrumentation only: never paints debug markers or notes on the video.
let currentShot=null;
const empty=()=>({clippedWindows:0,cameras:[],cameraExpected:[]});
let state = empty();
export function beginVisualQCFrame(){ state=empty(); currentShot=null; }
export function beginVisualQCShot(shot){
  if(shot.camera&&typeof shot.camera==='object'&&Object.hasOwn(shot.camera,'version')&&![1,2].includes(shot.camera.version))
    throw new TypeError('shot.camera.version must be numeric 1 (legacy) or 2');
  if(shot.layout&&Object.hasOwn(shot.layout,'version')&&shot.layout.version!==1)throw new TypeError('shot.layout.version must be numeric 1');
  currentShot=shot.id;
  if(shot.layout?.version===1){state.layoutExpected??=[];if(!state.layoutExpected.includes(shot.id))state.layoutExpected.push(shot.id);}
  if(shot.composition&&shot.composition.version!==1)throw new TypeError('shot.composition.version must be numeric 1');
  if(shot.composition?.version===1){if(shot.layout?.version!==1||shot.camera?.version!==2)throw new Error('Composition requires Layout V1 and Camera V2');state.compositionExpected??=[];if(!state.compositionExpected.includes(shot.id))state.compositionExpected.push(shot.id);}
  if(shot.interaction&&shot.interaction.version!==1)throw new TypeError('shot.interaction.version must be numeric 1');
  if(shot.interaction?.version===1){if(shot.layout?.version!==1||shot.camera?.version!==2)throw new Error('Interaction requires Layout V1 and Camera V2');state.interactionExpected??=[];if(!state.interactionExpected.includes(shot.id))state.interactionExpected.push(shot.id);}
  if(shot.assetSelection){if(shot.assetSelection.version!==1||shot.layout?.version!==1||shot.camera?.version!==2||!Array.isArray(shot.assetSelection.requirements))throw new Error('Selection requires declared slots, Layout V1 and Camera V2');state.selectionExpected??={};state.selectionExpected[shot.id]=shot.assetSelection.requirements.map(r=>r.id);}
  if(shot.camera?.version===2&&!state.cameraExpected.includes(shot.id))state.cameraExpected.push(shot.id);
}
export function recordLayoutFrame(evidence){
  if(currentShot===null)return;
  state.layouts??=[];
  state.layouts.push(JSON.parse(JSON.stringify({shot_id:currentShot,...evidence})));
}
export function recordCompositionFrame(evidence){
 if(currentShot===null)return;
 const matches=(state.layouts??[]).filter(l=>l.shot_id===currentShot);
 if(matches.length!==1||matches[0].composition)throw new Error('Composition evidence requires exactly one painted layout');
 if(JSON.stringify(evidence.drawOrder)!==JSON.stringify(matches[0].drawOrder))throw new Error('Composition/layout paint order mismatch');
 matches[0].composition=JSON.parse(JSON.stringify(evidence));
}
export function recordInteractionFrame(evidence){
 if(currentShot===null)return;
 const matches=(state.layouts??[]).filter(l=>l.shot_id===currentShot);
 if(matches.length!==1||matches[0].interaction)throw new Error('Interaction evidence requires exactly one painted layout');
 if(JSON.stringify(evidence.drawOrder)!==JSON.stringify(matches[0].drawOrder))throw new Error('Interaction/layout paint order mismatch');
 matches[0].interaction=JSON.parse(JSON.stringify(evidence));
}
export function recordAssetSelectionFrame(evidence){
 if(currentShot===null)return;
 const found=(state.layouts??[]).filter(l=>l.shot_id===currentShot);
 if(found.length!==1||found[0].selection||evidence.shot!==currentShot)throw new Error('Selection requires exactly one actual shot layout');
 if(JSON.stringify(evidence.drawOrder)!==JSON.stringify(found[0].drawOrder))throw new Error('Selection draw order mismatch');
 found[0].selection=JSON.parse(JSON.stringify(evidence));
}
export function recordClippedWindow(){ state.clippedWindows += 1; }
// Capture the camera that was actually applied, not an unused plan. The engine
// records depth=1 only; decorative parallax passes are not extra main cameras.
export function recordCameraFrame(camera){
  state.cameras.push({shot_id:currentShot,time:camera.time,mode:camera.mode,
    cx:camera.cx,cy:camera.cy,height:camera.height,scale:camera.scale,
    viewport:{...camera.viewport},visible:{...camera.visible},
    targets:JSON.parse(JSON.stringify(camera.targets||[])),
    issues:(camera.issues||[]).map(x=>({...x}))});
}
export function recordActingFrame(evidence){
  if(currentShot===null)return;
  if(state.actingFrame)throw new Error('Duplicate native acting observation');
  state.actingFrame=JSON.parse(JSON.stringify({shot_id:currentShot,...evidence}));
}
export function recordAudioMotion(evidence){ state.audioMotion=JSON.parse(JSON.stringify({shot_id:currentShot,...evidence})); }
export function recordKineticCaption(evidence){ state.kineticCaption=JSON.parse(JSON.stringify(evidence)); }
export function getVisualQCFrame(){ return JSON.parse(JSON.stringify(state)); }
