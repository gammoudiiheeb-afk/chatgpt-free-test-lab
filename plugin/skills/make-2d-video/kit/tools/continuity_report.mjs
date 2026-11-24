// Static room continuity audit with explicit PASS / REVIEW / NOT_TESTED.
// No-op on drawing: never overlays report annotations on the finished video.
import fs from 'node:fs';
import path from 'node:path';
import {createSpaceMap,auditSpatialContinuity} from '../engine/spatial-continuity.js';
import {LOCATION_IDS} from '../engine/location-library.js';
const clean=s=>String(s??'').replace(/\|/g,'\\|').replace(/\r?\n/g,' ');
const locationIntent={bathroom:'bathroom',washroom:'bathroom',restroom:'bathroom',garage:'garage',balcony:'balcony',hospital:'hospital'};
const lc=s=>String(s??'').toLowerCase();

export function inspectSpaceMap(world,story,project=''){
  const issues=auditSpatialContinuity(world,story.shots||[]);
  const warnings=[];
  const add=(kind,room,message)=>warnings.push({kind,room_id:room?.id||null,message});
  for(const room of world.rooms){
    const id=lc(room.id).replace(/[_-]/g,' '), location=room.location;
    const recognized=LOCATION_IDS.find(x=>id===x.replace(/-/g,' '));
    if(recognized&&recognized!==location)add('location-template-mismatch',room,
      `Room '${room.id}' is labeled '${recognized}' but renders the '${location}' template; confirm intent.`);
    for(const [needle,target] of Object.entries(locationIntent)){
      if(new RegExp(`(?:^|\\s)${needle}(?:$|\\s)`).test(id)&&location!==target){
        add('possible-environment-fallback',room,
          `Room '${room.id}' suggests '${target}' but uses '${location}'. The '${target}' environment is not automatically verified or substituted.`);
      }
    }
  }
  if(world.rooms.length>1&&world.connections.length===0)add('unmapped-room-connections',null,
    'Multiple rooms declared but connections=[]; physical traversal between rooms has NOT been demonstrated. Cuts alone do not establish connected geography.');
  const jsFiles=[];
  const dirs=[path.join(project,'scenes')];
  while(dirs.length){const dir=dirs.pop();if(!dir||!fs.existsSync(dir))continue;
    for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
      const p=path.join(dir,entry.name);if(entry.isDirectory())dirs.push(p);else if(entry.isFile()&&entry.name.endsWith('.js'))jsFiles.push(p);
    }}
  const usesWorldRenderer=jsFiles.some(file=>fs.readFileSync(file,'utf8').includes('drawConnectedSpace('));
  const checks=[
    {id:'space_map_schema',status:'PASS',method:'space-map parsed and normalized'},
    {id:'declared_storyboard_continuity',status:issues.length?'FAIL':'PASS',method:'static shot.space transition rules'},
    {id:'room_location_identity',status:warnings.some(x=>x.kind.includes('fallback')||x.kind.includes('template-mismatch'))?'REVIEW':'PASS',method:'room names versus selected reusable templates'},
    {id:'connected_room_graph',status:world.rooms.length===1?'NOT_TESTED':world.connections.length?'PASS':'NOT_TESTED',method:'declared adjacent connections only'},
    {id:'runtime_camera_and_geometry',status:usesWorldRenderer?'PARTIAL':'NOT_TESTED',method:'static check for drawConnectedSpace usage; no pixel-level confirmation'},
  ];
  return {issues,warnings,checks,usesWorldRenderer,jsFiles:jsFiles.length};
}
export function writeSpatialContinuityReport(project,story,build,{strict=true}={}){
  const file=path.join(project,'story','space-map.json');
  let world=null, inspected=null;
  if(fs.existsSync(file)){
    try {world=createSpaceMap(JSON.parse(fs.readFileSync(file,'utf8')));inspected=inspectSpaceMap(world,story,project);}
    catch(e){inspected={issues:[{shot_id:null,kind:'invalid-space-map',message:String(e.message)}],warnings:[],
      checks:[{id:'space_map_schema',status:'FAIL',method:'space-map parsing'}],usesWorldRenderer:false,jsFiles:0};}
  }
  const issues=inspected?.issues||[],warnings=inspected?.warnings||[];
  const checks=inspected?.checks||[{id:'space_map_schema',status:'NOT_TESTED',method:'story/space-map.json not provided'},
    {id:'declared_storyboard_continuity',status:'NOT_TESTED',method:'no space map'},
    {id:'connected_room_graph',status:'NOT_TESTED',method:'no space map'},
    {id:'runtime_camera_and_geometry',status:'NOT_TESTED',method:'no runtime inspection'}];
  const status=issues.length?'FAIL':warnings.length?'REVIEW':!world?'NOT_TESTED':
    checks.some(c=>c.status==='NOT_TESTED')?'PARTIALLY_TESTED':'PARTIALLY_TESTED';
  const summary={schema:'aitrends.spatial-continuity.v2',strict,status,space_map_present:!!world,
    rooms:world?.rooms.map(r=>({id:r.id,location:r.location,x0:r.x0,x1:r.x1}))||[],
    connections:world?.connections.map(c=>({from:c.from,to:c.to,type:c.type}))||[],
    issue_count:issues.length,warning_count:warnings.length,issues,warnings,checks,
    caveat:'Static declared layout/transition checks are not a proof of visible camera continuity. Custom shot code must be reviewed in rendered frames.'};
  fs.mkdirSync(build,{recursive:true});
  const json=path.join(build,'spatial_continuity.json'),md=path.join(build,'spatial_continuity.md');
  fs.writeFileSync(json,JSON.stringify(summary,null,2)+'\n');
  const lines=['# Spatial continuity QC — external report','',
    `Status: **${status}** | Rooms: **${summary.rooms.length}** | Connections: **${summary.connections.length}**`,
    `Errors: **${issues.length}** | Review warnings: **${warnings.length}**`,'',
    '| Check | Status | Method |','|---|---|---|',...checks.map(c=>`| ${c.id} | ${c.status} | ${clean(c.method)} |`),''];
  for(const it of issues)lines.push(`- ERROR [${clean(it.kind)}] shot=${clean(it.shot_id)}: ${clean(it.message)}`);
  for(const it of warnings)lines.push(`- REVIEW [${clean(it.kind)}] room=${clean(it.room_id)}: ${clean(it.message)}`);
  if(!issues.length&&!warnings.length)lines.push('No violations found in the declared geometry. Runtime changes still require visual review.');
  lines.push('','This report is separate from the video. No text is drawn onto frames.');
  fs.writeFileSync(md,lines.join('\n')+'\n');
  return {json,md,issues,warnings,summary};
}
if(process.argv[1]&&path.resolve(process.argv[1])===path.resolve(new URL(import.meta.url).pathname)){
 const args=process.argv.slice(2),idx=args.indexOf('--project');
 if(idx<0||!args[idx+1]){console.error('Usage: node tools/continuity_report.mjs --project projects/slug');process.exit(2);}
 const project=path.resolve(args[idx+1]),story=JSON.parse(fs.readFileSync(path.join(project,'story','shots.json'),'utf8'));
 const result=writeSpatialContinuityReport(project,story,path.join(project,'build'));
 console.log(`Spatial QC: ${result.summary.status}; ${result.issues.length} error(s), ${result.warnings.length} review warning(s).`);
 if(result.issues.length)process.exitCode=2;
}
