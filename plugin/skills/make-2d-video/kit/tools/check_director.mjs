import {readFile} from 'node:fs/promises';
import {compileDirector, checkDirectorStoryboard} from '../engine/unified-director.js';
try{
 const paths=process.argv.slice(2);
 if(paths.length!==2)throw new Error('Usage: node tools/check_director.mjs <plan.json> <approved-shots.json>');
 const [authored,storyboard]=await Promise.all(paths.map(async p=>JSON.parse(await readFile(p,'utf8'))));
 const plan=compileDirector(authored);
 checkDirectorStoryboard(plan,storyboard);
 console.log(JSON.stringify({status:'PASS',source:'authored-director-plan',duration:plan.duration,beats:plan.diagnostics},null,2));
}catch(err){
 console.error(JSON.stringify({status:'FAIL',error:err.message}));
 process.exitCode=1;
}
