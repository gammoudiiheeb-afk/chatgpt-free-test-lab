import assert from 'node:assert/strict';
import { E, setStyle, S } from '../engine/core.js';
import { STYLES } from '../engine/styles.js';
import { POSES } from '../engine/rig2d.js';
import { armAt, reachArmNatural } from '../engine/visual-dna.js';
import { LOCATION_IDS, resolveLocation, drawLocation } from '../engine/location-library.js';
import { BLUEPRINT_KINDS, drawBlueprint } from '../engine/blueprint-kit.js';
import fs from 'node:fs';

setStyle('dusk');E.W=1920;E.H=1080;
assert.ok(Object.keys(STYLES).length >= 12, 'styles should include original five and added palettes');
assert.ok(STYLES.dusk && STYLES.midnight && STYLES.golden && STYLES.neon && STYLES.storybook);
assert.ok(LOCATION_IDS.length >= 16);
assert.equal(resolveLocation('person cooking in the kitchen'), 'kitchen');
assert.equal(resolveLocation('at the house outside'),'house-exterior');
assert.equal(resolveLocation('unknown'),'city-street');
assert.deepEqual(BLUEPRINT_KINDS,['flow','bars','line','steps']);
// IK elbow policy: joint must be BELOW the alternate mathematical branch.
const base=POSES.stand;
for (const hand of [[65,-138],[39,-185],[51,-128]]) {
 const down=reachArmNatural(base,hand,{upper:61,lower:58,elbow:'down'});
 const up=reachArmNatural(base,hand,{upper:61,lower:58,elbow:'up'});
 assert.ok(down.eF[1] >= up.eF[1],`elbow is not down at ${hand}`);
 assert.ok(Math.hypot(down.eF[0]-down.sh[0],down.eF[1]-down.sh[1])>60.9);
 assert.ok(Math.hypot(down.eF[0]-down.hF[0],down.eF[1]-down.hF[1])>57.9);
 assert.deepEqual(base.eF,[9,-137]);
}
for(let k=0;k<=30;k++){
 const p=armAt(base,k/10,[[0,[51,-128]],[1.1,[65,-138]],[2,[39,-185]],[3,[39,-185]]],{upper:61,lower:58,elbow:'down'});
 assert.ok(p.eF[1] >= reachArmNatural(base,p.hF,{upper:61,lower:58,elbow:'up'}).eF[1]);
}
assert.throws(()=>reachArmNatural(base,[3,1],{elbow:'diagonal'}), /policy/);
const exampleRoot=new URL('../examples/visual-upgrades/',import.meta.url);
const scene=JSON.parse(fs.readFileSync(new URL('story/shots.json',exampleRoot)));
assert.equal(scene.shots.length,5);
assert.equal(scene.duration,16);
const bdata=JSON.parse(fs.readFileSync(new URL('data/blueprint.json',exampleRoot)));
assert.equal(bdata.kind,'flow');
assert.equal(bdata.nodes.length,3);
// The canvas renderer itself is smoke-tested separately in a browser.
console.log(`upgrade offline tests passed: ${Object.keys(STYLES).length} styles, ${LOCATION_IDS.length} locations, ${scene.shots.length} demo shots`);

// Canvas API sanity sweep through all new procedural environments / variants.
const gradient={addColorStop(){}};
const c2d={
 globalAlpha:1,save(){},restore(){},translate(){},rotate(){},scale(){},setTransform(){},
 createLinearGradient(){return gradient;},createRadialGradient(){return gradient;},
 fill(){},stroke(){},fillRect(){},strokeRect(){},beginPath(){},closePath(){},clip(){},
 moveTo(){},lineTo(){},arcTo(){},arc(){},ellipse(){},rect(){},quadraticCurveTo(){},
 fillText(){},strokeText(){},measureText(s){return{width:s.length*12}}};
for (const id of LOCATION_IDS){
 for (const pass of ['back','front','all']){
  const r=drawLocation(c2d,id,{pass,camera:{x:40,y:-20,z:1.1},seed:5,time:1.1,doorOpen:.7});
  assert.equal(r.id,id);
 }
}
for(const kind of BLUEPRINT_KINDS){
 const out=drawBlueprint(c2d,{kind,title:'TEST',nodes:[{label:'A'},{label:'B'},{label:'C'}],items:[{label:'A',value:5},{label:'B',value:10}]});
 assert.equal(out.kind,kind);
}
console.log('all 16 procedural locations and four blueprint types drew with mock Canvas 2D API');

const {cupDrinkPose,doorOpening,walkingActor}=await import('../engine/motion-recipes.js');
assert.equal(doorOpening(0),0); assert.equal(doorOpening(2),1);
const drink=cupDrinkPose(1.7);assert.ok(drink.eF[1]>drink.hF[1]);
assert.equal(walkingActor(0,{from:50,to:700}).x,50);
assert.equal(walkingActor(3,{from:50,to:700}).x,700);
console.log('cup/door/walking reusable motion recipes passed');
