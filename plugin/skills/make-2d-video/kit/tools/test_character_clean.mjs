// Regression tests for the clean character renderer; requires only Node.js.
import assert from 'node:assert/strict';
import { drawFigure, POSES } from '../engine/rig2d.js';
import { setStyle } from '../engine/core.js';
setStyle('dusk');
import { drawFigureDetailed } from '../engine/character-plus.js';
import { reachArmNatural } from '../engine/visual-dna.js';
import { cupDrinkPose } from '../engine/motion-recipes.js';

// Compare complete Canvas command streams. The new wrapper must not add a
// single paint operation, shape, joint circle, or black hand disc.
function recordingCanvas() {
  const calls=[];
  const noop = new Set(['save','restore','beginPath','closePath','fill','stroke','clip','translate','rotate','scale',
    'moveTo','lineTo','quadraticCurveTo','bezierCurveTo','arc','ellipse','rect','arcTo','fillRect','strokeRect',
    'fillText','strokeText','setTransform','drawImage','clearRect','setLineDash']);
  const g=new Proxy({}, {
    get(_target, key) {
      if (key==='__calls') return calls;
      if (key==='createLinearGradient'||key==='createRadialGradient') return (...args)=>{
        calls.push([key,...args]); return {addColorStop(...a){calls.push(['addColorStop',...a]);}};
      };
      if(key==='measureText') return (s)=>({width:String(s).length*10});
      if (noop.has(key)) return (...args)=>{calls.push([key,...args]);};
      if (key==='canvas') return {width:1920,height:1080};
      return null;
    },
    set(_target, key, val) {calls.push(['set',key,val]);return true;},
    has(_target,key){return key==='letterSpacing';}
  });
  return g;
}
const cases = [
  {x:430,y:790,s:1.35,pose:POSES.relaxed,expr:'smile',outfit:{top:'hoodie',color:'#ba5134',legs:'#273548'}},
  {x:630,y:790,s:1.1,facing:-1,pose:POSES.explain,expr:'happy',outfit:{top:'labcoat',face:'glasses',color:'#eeeeee'},prop:{type:'pointer'}},
  {x:580,y:790,s:1.15,facing:1,pose:cupDrinkPose(1.65),expr:'smile',outfit:{top:'hoodie',color:'#ba5134'},prop:{type:'cup',hand:'F'}},
  {x:740,y:790,s:0.85,facing:-1,pose:reachArmNatural(POSES.stand,[42,-181],{elbow:'down',upper:61,lower:58}),outfit:{top:'tshirt',color:'#498aa2'},prop:{type:'phone',hand:'B'}}
];
for (const item of cases) {
  const original=recordingCanvas(), cleaned=recordingCanvas();
  drawFigure(original,item);
  assert.equal(drawFigureDetailed(cleaned,item,{debugJoints:true,visualDetails:true}),item);
  assert.deepEqual(cleaned.__calls,original.__calls,'updated figure must EXACTLY match original drawing');
  assert.ok(original.__calls.length>25,'Canvas draw calls should be recorded');
}
for (const facing of [-1,1]) {
  for(const target of [[65,-138],[39,-185],[51,-128]]){
    const down=reachArmNatural(POSES.stand,target,{upper:61,lower:58,elbow:'down'});
    const up=reachArmNatural(POSES.stand,target,{upper:61,lower:58,elbow:'up'});
    assert.ok(down.eF[1]>up.eF[1],'elbow-down is the LOWER, not upper, IK branch');
    for(const p of [down,up]){
      assert.ok(Math.abs(Math.hypot(p.sh[0]-p.eF[0],p.sh[1]-p.eF[1])-61)<0.01);
      assert.ok(Math.abs(Math.hypot(p.hF[0]-p.eF[0],p.hF[1]-p.eF[1])-58)<0.01);
    }
    const actor={x:500,y:700,s:1.0,facing,pose:down,prop:{type:'cup',hand:'F'},outfit:{top:'hoodie',color:'#bd573f'}};
    const g=recordingCanvas();drawFigureDetailed(g,actor);
    assert.ok(g.__calls.length>25);
  }
}
assert.throws(()=>drawFigureDetailed(recordingCanvas(),{x:0,y:NaN}),/world x\/y/);
console.log('Character clean regression: original pixels command-equivalent on 4 actors/props; 2 facings; elbow-down math PASS');
