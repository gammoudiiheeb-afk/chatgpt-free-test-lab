import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {sampleFramePlan,inspectVisualFrame,buildVisualQualityReport,writeVisualQualityReport} from './visual_quality.mjs';
import {inspectSpaceMap,writeSpatialContinuityReport} from './continuity_report.mjs';
import {createSpaceMap} from '../engine/spatial-continuity.js';
import {separateIndoorPalette,materialLumaGap} from '../engine/color-separation.js';
import {setStyle,mood,E} from '../engine/core.js';
import {STYLES} from '../engine/styles.js';

const data=(a,b,w=80,h=40)=>{
 const out=new Uint8Array(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const color=x<w/2?a:b,j=(y*w+x)*4;
  out[j]=color[0];out[j+1]=color[1];out[j+2]=color[2];out[j+3]=255;
 }return out;
};
const story={shots:[{id:'bedroom',start:0,end:2,qc:{windowsExpected:true,regions:[
 {id:'wall',role:'wall',box:[.05,.15,.40,.7]},
 {id:'sofa',role:'furniture',box:[.55,.15,.40,.7]}]}}]};
const plans=sampleFramePlan(story,24,90);assert.equal(plans.length,3);
const shot=story.shots[0];
const flat=inspectVisualFrame({width:80,height:40,pixels:data([80,80,80],[83,82,81]),shot,frame:8,time_s:1});
assert.ok(flat.risks.some(r=>r.kind==='low-overall-contrast'));
assert.ok(flat.risks.some(r=>r.kind==='low-wall-furniture-separation'));
assert.ok(flat.risks.some(r=>r.kind==='expected-window-helper-not-used'));
const distinct=inspectVisualFrame({width:80,height:40,pixels:data([192,186,174],[45,50,60]),shot,frame:12,time_s:1.2,structural:{clippedWindows:1}});
assert.equal(distinct.material_contrast.status,'PASS');
assert.ok(!distinct.risks.some(r=>r.kind==='expected-window-helper-not-used'));
const report=buildVisualQualityReport({project:'test',frames:[flat],planned:plans,shots:story.shots});
assert.equal(report.checks.find(c=>c.id==='wall_furniture_separation').status,'REVIEW');
assert.equal(report.checks.find(c=>c.id==='character_pose_and_occlusion').status,'NOT_TESTED');
const reportUntested=buildVisualQualityReport({project:'test',frames:[],planned:plans,shots:story.shots});
assert.equal(reportUntested.status,'NOT_TESTED');assert.equal(reportUntested.summary.PASS,0);
const clean=buildVisualQualityReport({project:'test',frames:[distinct],planned:plans,shots:story.shots});
assert.equal(clean.checks.find(c=>c.id==='shared_window_clipping').status,'PASS');
assert.equal(clean.status,'PARTIALLY_TESTED');
for(const [name,style] of Object.entries(STYLES)){
 setStyle(name);
 const M=mood('interiorWarm'), improved=separateIndoorPalette(M,'living-room');
 assert.ok(materialLumaGap(improved)>=materialLumaGap(M)-1);
 assert.ok(materialLumaGap(improved)>=Math.min(27,materialLumaGap(M))-1);
 assert.equal(separateIndoorPalette(M,'park'),M);
}
setStyle('dusk');
const spec={rooms:[{id:'bedroom',location:'bedroom'},{id:'bathroom',location:'bedroom'},
 {id:'kitchen',location:'kitchen'}],connections:[]};
const world=createSpaceMap(spec),sp=inspectSpaceMap(world,{shots:[]});
assert.ok(sp.warnings.some(w=>w.kind==='possible-environment-fallback'&&w.room_id==='bathroom'));
assert.ok(sp.warnings.some(w=>w.kind==='unmapped-room-connections'));
assert.equal(sp.checks.find(c=>c.id==='connected_room_graph').status,'NOT_TESTED');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'aitrends-qc-'));
try{
 const pj=path.join(tmp,'project');fs.mkdirSync(path.join(pj,'story'),{recursive:true});
 fs.writeFileSync(path.join(pj,'story','space-map.json'),JSON.stringify(spec));
 const rc=writeSpatialContinuityReport(pj,{shots:[]},path.join(pj,'build'));
 assert.equal(rc.summary.status,'REVIEW');assert.equal(rc.summary.issue_count,0);
 const out=writeVisualQualityReport(path.join(pj,'build'),path.join(pj,'out'),report);
 assert.ok(fs.existsSync(out.json));
 assert.ok(!fs.existsSync(path.join(pj,'out','video_overlay.txt')));
 const pj2=path.join(tmp,'old-project');const legacy=writeSpatialContinuityReport(pj2,{shots:[]},path.join(pj2,'build'));
 assert.equal(legacy.summary.status,'NOT_TESTED');
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
console.log(`Visual quality v0.3.4 passed: measured pixels, annotated contrast, window evidence, ${Object.keys(STYLES).length} styles, spatial no-false-pass, separate reports.`);
