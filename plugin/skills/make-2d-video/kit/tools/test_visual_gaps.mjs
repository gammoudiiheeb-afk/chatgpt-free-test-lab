import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {E,setStyle} from '../engine/core.js';
import {drawLocation} from '../engine/location-library.js';
import {drawBlueprint} from '../engine/blueprint-kit.js';
import {setVisualShotContext,getVisualGapNotes,resetVisualGapNotes,noteMissingVisual} from '../engine/asset-gaps.js';
import {auditVisualRequirements,mergeVisualGaps,writeVisualGapReport} from './visual_gap_report.mjs';

resetVisualGapNotes();
E.W=1920;E.H=1080;setStyle('dusk');
const g={save(){},restore(){},translate(){},rotate(){},scale(){},fillRect(){},
  beginPath(){},closePath(){},clip(){},clip(){},moveTo(){},lineTo(){},arcTo(){},arc(){},ellipse(){},stroke(){},fill(){},
  measureText(){return {width:45}},fillText(){},createLinearGradient(){return {addColorStop(){}}},createRadialGradient(){return {addColorStop(){}}}};
setVisualShotContext('shot_01',2.5);
assert.equal(drawLocation(g,'hospital-operating-theatre',{pass:'back'}).id,'city-street');
drawLocation(g,'hospital-operating-theatre',{pass:'front'});
setVisualShotContext('shot_02',7.75);
setStyle('underwater-magenta');
assert.equal(E.styleId,'dusk');
const bp=drawBlueprint(g,{kind:'pie',title:'Questionnaire',items:[{label:'A',value:1},{label:'B',value:2}]});
assert.equal(bp.kind,'bars');
noteMissingVisual({type:'prop',name:'hospital bed',fallback:'generic bed',reason:'special-purpose furniture not in library'});
assert.equal(getVisualGapNotes().length,4);
const scene={shots:[{id:'shot_01',start:0,end:4,requiredVisuals:[
  {type:'location',name:'hospital-operating-theatre',fallback:'lab',reason:'surgical room required'},
  {type:'prop',name:'cup'},
  {type:'prop',name:'hospital bed',available:false,fallback:'generic bed'},
  {type:'location',name:'custom-kitchen',implementedInScene:true},
  {type:'prop',name:'hand-built-drone',implementedInScene:true,needsReusableAsset:true}]},
  {id:'shot_02',start:4,end:8,requiredVisuals:[{type:'style',name:'dusk'}]}]};
const findings=auditVisualRequirements({style:'dusk'},scene,[{id:'shot_01',ok:true},{id:'shot_02',ok:false}]);
assert.equal(findings.length,4);
assert.ok(findings.some(x=>x.name==='hospital-operating-theatre'));
assert.ok(findings.some(x=>x.name==='hospital bed'));
assert.ok(findings.some(x=>x.type==='shot'));
const merged=mergeVisualGaps(findings,getVisualGapNotes());
assert.ok(merged.length>=5);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'aitrends-visual-gap-'));
const report=writeVisualGapReport(dir,path.join(dir,'build'),{
  cfg:{style:'dusk'},story:scene,shotStatus:[{id:'shot_02',ok:false}],runtime:getVisualGapNotes()});
const data=JSON.parse(fs.readFileSync(report.json,'utf8'));
assert.ok(data.total_missing>=5);
assert.ok(fs.readFileSync(report.md,'utf8').includes('hospital-operating-theatre'));
fs.rmSync(dir,{recursive:true,force:true});
const playerSource=fs.readFileSync(new URL('../engine/player.js',import.meta.url),'utf8');
assert.ok(!playerSource.includes('`MISSING SHOT ${shot.id}`'));
assert.ok(!playerSource.includes("text(g, 'ERROR '"));
resetVisualGapNotes();
console.log(`visual gap reporting passed: ${data.total_missing} merged gap types; JSON and Arabic Markdown written`);
