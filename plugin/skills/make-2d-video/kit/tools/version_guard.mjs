// aiTrends Studio v0.4.5: dependency-free Node render preflight.
// This checks the exact kit payload, not just a version string or install receipt.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function sha(bytes) { return createHash('sha256').update(bytes).digest('hex'); }
function safeRel(rel) {
  return typeof rel === 'string' && rel.length > 0 && !path.isAbsolute(rel) &&
    !rel.includes('\\') && rel.split('/').every(part => part && part !== '.' && part !== '..');
}
export function verifyRelease(root=DEFAULT_ROOT) {
  const issues=[]; let manifest;
  try {
    manifest=JSON.parse(fs.readFileSync(path.join(root,'release-manifest.json'),'utf8'));
    if (manifest.schema !== 1 || manifest.name !== 'aitrends-2d-studio' || manifest.version !== '0.4.5' ||
        typeof manifest.files !== 'object' || !manifest.files || Object.keys(manifest.files).length < 70) {
      throw new Error('release identity/version invalid');
    }
  } catch(e) {
    return {schema:1,version:'0.4.5',status:'FAIL',tracked:0,issues:[{path:'release-manifest.json',reason:e.message}]};
  }
  for(const [rel,expected] of Object.entries(manifest.files)) {
    if(!safeRel(rel)||typeof expected!=='string'||!/^[a-f0-9]{64}$/.test(expected)){
      issues.push({path:rel,reason:'invalid manifest entry'});continue;
    }
    try {
      let candidate=root;
      for(const component of rel.split('/')){
        candidate=path.join(candidate,component);
        if(fs.lstatSync(candidate).isSymbolicLink())throw new Error('symlink not allowed');
      }
      if(!fs.statSync(candidate).isFile())throw new Error('not a file');
      const got=sha(fs.readFileSync(candidate));
      if(got!==expected)issues.push({path:rel,reason:'stale or modified',actual:got.slice(0,16)});
    }catch(e){issues.push({path:rel,reason:e.code==='ENOENT'?'missing':e.message});}
  }
  return {schema:1,version:manifest.version,status:issues.length?'FAIL':'PASS',tracked:Object.keys(manifest.files).length,issues};
}
export function writeGuardReport(project,result) {
  if(!project||!fs.existsSync(project)||!fs.statSync(project).isDirectory())return;
  const out=path.join(project,'out');fs.mkdirSync(out,{recursive:true});
  fs.writeFileSync(path.join(out,'version_guard.json'),JSON.stringify(result,null,2)+'\n');
  fs.writeFileSync(path.join(out,'version_guard.md'),
    `# Version Guard — aiTrends Studio ${result.version}\n\nStatus: **${result.status}**. Checked ${result.tracked} managed files.\n\n`+
    (result.issues.length?result.issues.map(i=>`- \`${i.path}\`: ${i.reason}`).join('\n'):'No file mismatches detected.')+'\n');
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const rootFlag=process.argv.indexOf('--root');
  const root=rootFlag>=0&&process.argv[rootFlag+1]?path.resolve(process.argv[rootFlag+1]):DEFAULT_ROOT;
  const result=verifyRelease(root);
  if(process.argv.includes('--json'))console.log(JSON.stringify(result,null,2));
  else{
    console.log(`[Version Guard] ${result.version}: ${result.status}; ${result.tracked} files`);
    for(const issue of result.issues.slice(0,12))console.error(`  ${issue.path}: ${issue.reason}`);
  }
  process.exitCode=result.status==='PASS'?0:3;
}
