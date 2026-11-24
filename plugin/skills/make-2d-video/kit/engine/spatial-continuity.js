// 2D/2.5D persistent scene geography. Rooms and fixed set pieces are defined
// ONCE in the storyboard's space-map, never regenerated per camera shot.
// No 3D and no new character style. Motion is deterministic per timestamp.
import { E, clamp, alpha, shade } from './core.js';
import { drawLocation, LOCATION_IDS } from './location-library.js';

const safeId = s => typeof s === 'string' && /^[\w-]+$/.test(s);
const types = new Set(['cut','follow','pan','doorway','walk']);
const invalid = (what) => {throw new TypeError(what);};
export const CONNECTION_TYPES=['doorway','hallway','open'];

export function createSpaceMap(spec) {
  if(!spec || !Array.isArray(spec.rooms) || spec.rooms.length===0) invalid('space map needs rooms');
  const rooms=[];let x=0;const ids=new Set();
  for(const item of spec.rooms) {
    if(!safeId(item.id)||ids.has(item.id))invalid('room ids must be unique identifiers');
    if(!LOCATION_IDS.includes(item.location))invalid(`unknown reusable location: ${item.location}`);
    if(item.width!==undefined && (!Number.isFinite(item.width) || item.width<300)) invalid('room width must be >=300');
    if(item.setPieces!==undefined && (!Array.isArray(item.setPieces)||item.setPieces.some(p=>!safeId(p.id)||!Number.isFinite(p.x)||!Number.isFinite(p.y)) || new Set(item.setPieces.map(p=>p.id)).size!==item.setPieces.length))invalid('setPieces require unique stable id,x,y');
    const width=item.width??E.W;
    rooms.push(Object.freeze({...item,setPieces:Object.freeze((item.setPieces||[]).map(p=>Object.freeze({...p}))),x0:x,x1:x+width,width}));
    ids.add(item.id);x+=width;
  }
  const connections=[]; const connectionIds=new Set();
  for(const c of spec.connections||[]){
    if(!ids.has(c.from)||!ids.has(c.to)||c.from===c.to)invalid('connection rooms must exist and differ');
    if(!CONNECTION_TYPES.includes(c.type||'doorway'))invalid('unsupported connection type');
    const a=rooms.find(r=>r.id===c.from),b=rooms.find(r=>r.id===c.to);
    if(Math.abs(a.x1-b.x0)>0.001 && Math.abs(b.x1-a.x0)>0.001) invalid('continuous connections need adjacent rooms');
    const boundary=Math.abs(a.x1-b.x0)<0.001?a.x1:b.x1;
    const cid=c.id||`${c.from}-${c.to}`; if(!safeId(cid)||connectionIds.has(cid))invalid('connection IDs must be unique');
    connectionIds.add(cid);connections.push(Object.freeze({...c,type:c.type||'doorway',id:cid,x:boundary}));
  }
  return Object.freeze({schema:'aitrends.space-map.v1',rooms:Object.freeze(rooms),connections:Object.freeze(connections),width:x});
}

export const getRoom = (world,id) => world.rooms.find(r=>r.id===id)||null;
export const roomAtX = (world,x) => world.rooms.find(r=>x>=r.x0&&x<r.x1) || (x===world.width?world.rooms.at(-1):null);
export const connected = (world,a,b) => world.connections.some(c=>(c.from===a&&c.to===b)||(c.to===a&&c.from===b));

// A deterministic camera centred near the actor. Caller may use easing on
// actorX as a function of TIME, but not random frame-dependent coordinates.
export function followWorldCamera(actorX,{lead=0,offset=0,min=E.W*.5,max=null}={}){
  if(!Number.isFinite(actorX)||!Number.isFinite(lead)||!Number.isFinite(offset))invalid('invalid actor/camera coordinate');
  const aim=actorX+lead+offset;
  return max===null?Math.max(min,aim):clamp(aim,min,max);
}

// World backdrop for all connected rooms: static geometry rendered with a
// shared camera transform, clipped to each room tile in WORLD coordinates.
// Draw order: back -> actor(s) -> front, exactly like drawLocation.
export function drawConnectedSpace(g,world,{cameraX=E.W*.5,pass='back',time=0,doorOpen={}}={}){
  if(!['back','front','all'].includes(pass))invalid('pass must be back/front/all');
  if(!Number.isFinite(cameraX))invalid('cameraX must be finite');
  const start=cameraX-E.W*.5,end=cameraX+E.W*.5;
  g.save();g.translate(E.W*.5-cameraX,0);
  for(const r of world.rooms){
    if(r.x1<start-140||r.x0>end+140)continue;
    g.save();g.beginPath();g.rect(r.x0,0,r.width,E.H);g.clip();
    g.translate(r.x0,0);g.scale(r.width/E.W,1);
    drawLocation(g,r.location,{pass,seed:r.seed??3,moodName:r.moodName??'interiorWarm',time,
      foregroundFurniture:r.foregroundFurniture??false,occludeDoor:r.occludeDoor??false});
    g.restore();
  }
  for(const connection of world.connections){
    if(connection.x<start-150||connection.x>end+150)continue;
    const width=E.W*.12, x=connection.x-width*.5,y=E.H*.31,h=E.H*.49;
    const entry=doorOpen[connection.id]??1,opening=clamp(entry,0,1);
    if(pass==='back'||pass==='all'){
      g.fillStyle='rgba(19,15,25,.83)';g.fillRect(x,y,width,h);
      g.fillStyle='rgba(244,184,117,.12)';g.fillRect(x+width*.2,y+13,width*.6,h-20);
    }
    if(pass==='front'||pass==='all'){
      g.fillStyle='rgba(20,17,26,.64)';g.fillRect(x-12,y-9,12,h+15);g.fillRect(x+width,y-9,12,h+15);
      g.fillStyle='rgba(217,177,141,.44)';g.fillRect(x-9,y-5,4,h+10);g.fillRect(x+width+4,y-5,4,h+10);
      g.fillStyle='rgba(30,24,33,.65)';g.fillRect(x-12,y-10,width+24,12);
      if(opening<.995){const dw=width*(1-opening*.88);
        g.fillStyle='rgba(95,70,75,.96)';g.fillRect(x,y,dw,h);
        g.fillStyle='rgba(242,196,137,.6)';g.fillRect(x+dw*.85,y+h*.54,5,5);
      }
    }
  }
  g.restore();
}

// Draw world-space actors with the SAME camera as drawConnectedSpace.
export function drawWorldActors(g,cameraX,callback){
  if(!Number.isFinite(cameraX)||typeof callback!=='function')invalid('invalid actor layer');
  g.save();try{g.translate(E.W*.5-cameraX,0);callback(g);}finally{g.restore();}
}

// Static storyboard gate. A shot can have a CUT (new camera angle) or a world-
// anchored follow/pan/doorway. Do not swap room assets inside one uncut shot.
// The audit is intentionally opt-in for projects with story/space-map.json.
export function auditSpatialContinuity(world,shots){
  if(!Array.isArray(shots))invalid('shots array required');
  const issues=[];let previousEndRoom=null;
  const add=(shot,kind,msg)=>issues.push({shot_id:shot?.id||null,kind,message:msg});
  for(const shot of shots){
    const sp=shot.space;
    if(!sp){add(shot,'missing-space','Declare shot.space.room for continuity-aware projects');previousEndRoom=null;continue;}
    const room=getRoom(world,sp.room);
    if(!room){add(shot,'unknown-room',`Room ${String(sp.room)} not in space-map`);previousEndRoom=null;continue;}
    if(sp.layoutId && sp.layoutId!==(room.layoutId||room.id))add(shot,'layout-drift','Room layoutId differs from immutable space-map');
    if(sp.setPieces){
      const known=new Map(room.setPieces.map(p=>[p.id,JSON.stringify([p.x,p.y])]));
      for(const p of sp.setPieces){
        if(!known.has(p.id)||known.get(p.id)!==JSON.stringify([p.x,p.y]))add(shot,'set-piece-spawn',`Major prop ${p.id} is not at its persistent room anchor`);
      }
    }
    for(const e of sp.events||[]){
      if(['spawn','despawn','replace-layout'].includes(e.type) && e.major!==false && !['camera-reveal','cut'].includes(e.justification))
        add(shot,'unmotivated-geometry',`Major element ${e.id||e.type} appears/disappears with no physical reveal or cut`);
    }
    const tr=sp.transition || shot.in?.type;
    if(previousEndRoom && previousEndRoom!==sp.room){
      if(!types.has(tr))add(shot,'missing-transition','Location changed without an explicit cut/follow/pan/doorway/walk transition');
      if(tr!=='cut'&&!connected(world,previousEndRoom,sp.room))
        add(shot,'disconnected-rooms',`Cannot ${tr||'move'} between ${previousEndRoom} and ${sp.room} without a connected doorway`);
    }
    // Room changes within one shot are ordered, so A -> B -> C validates
    // B -> C, never incorrectly checks A -> C.
    let endRoom=sp.room;
    for(const ch of sp.roomChanges||[]){
      if(!getRoom(world,ch.to)){add(shot,'unknown-room',`Unknown destination ${ch.to}`);continue;}
      if(!connected(world,endRoom,ch.to))add(shot,'disconnected-rooms',`In-shot movement ${endRoom} -> ${ch.to} requires a connected exit`);
      if(!['walk','follow','doorway','pan'].includes(ch.mode))add(shot,'missing-camera-move','In-shot movement must include a walk/follow/doorway/pan motion');
      endRoom=ch.to;
    }
    previousEndRoom=endRoom;
  }
  return issues;
}
