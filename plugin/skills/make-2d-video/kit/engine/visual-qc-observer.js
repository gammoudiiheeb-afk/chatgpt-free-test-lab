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
  if(shot.camera?.version===2&&!state.cameraExpected.includes(shot.id))state.cameraExpected.push(shot.id);
}
export function recordLayoutFrame(evidence){
  if(currentShot===null)return;
  state.layouts??=[];
  state.layouts.push(JSON.parse(JSON.stringify({shot_id:currentShot,...evidence})));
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
