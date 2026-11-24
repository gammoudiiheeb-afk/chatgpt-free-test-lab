import assert from 'node:assert/strict';
import { E, normalizeWord, wordTime, textDirection } from '../engine/core.js';
import { sampleFramePlan } from './visual_quality.mjs';
E.words=[{word:'اليوم',start:1},{word:'القُوَّة',start:2},{word:'العالم',start:3},{word:'Brainstorm',start:4},{word:'إِلَى',start:5}];
assert.equal(wordTime('القوة'),2);
assert.equal(wordTime('القوة',2.1),null);
assert.equal(wordTime('كلمة غير موجودة'),null);
assert.equal(wordTime('?!'),null);
assert.equal(wordTime('Brain'),4);
assert.equal(wordTime('الى'),5);
assert.equal(normalizeWord('إِلَــى'), 'الي');
assert.equal(textDirection('123 القوة AI'),'rtl');
assert.equal(textDirection('AI القوة'),'ltr');
assert.equal(sampleFramePlan({shots:[{id:'tiny',start:0,end:0.041}]},24)[0].frame,0);
for(const t of sampleFramePlan({shots:[{id:'a',start:0,end:0.3},{id:'b',start:0.3,end:.6}]},10)){
  assert.ok(t.shot_id==='a'?t.frame<3:t.frame>=3 && t.frame<6);
}
console.log('PASS: Arabic matching/direction and frame sample boundaries');
