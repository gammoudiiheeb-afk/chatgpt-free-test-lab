// Read-only native player preflight. No engine changes, receipts or approvals.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';

const args={};
for(let i=2;i<process.argv.length;i+=2){assert.ok(process.argv[i].startsWith('--')&&process.argv[i+1]);args[process.argv[i].slice(2)]=process.argv[i+1];}
assert.deepEqual(Object.keys(args).sort(),['project','reports','studio']);
const STUDIO=path.resolve(args.studio),PROJECT=path.resolve(args.project),REPORTS=path.resolve(args.reports);
assert.ok(REPORTS!==PROJECT&&!REPORTS.startsWith(PROJECT+path.sep));
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const statePath=path.join(PROJECT,'production/state.json'),state=read(statePath);
assert.equal(state.project_id,'da994519839f44edaa07aacd9a6db1db');
for(const s of state.stages){
  if(['intake','storyboard','style'].includes(s.id))assert.equal(s.status,'APPROVED');
  else if(s.id==='batch-001')assert.equal(s.status,'IN_PROGRESS');
  else assert.equal(s.status,'NOT_STARTED');
}
const stateBefore=sha(statePath),config=read(path.join(PROJECT,'config.json'));
assert.equal(config.aspect,'9:16');assert.equal(config.resolution,'1080p');assert.equal(config.fps,24);
const excluded=new Set(['production','build','out','.git','node_modules','__pycache__','.version_guard_backups']);
function sourceHashes(dir=PROJECT,prefix=''){
  const result={};
  for(const name of fs.readdirSync(dir).sort()){
    if(excluded.has(name))continue;
    const file=path.join(dir,name),rel=prefix+name,st=fs.lstatSync(file);
    assert.ok(!st.isSymbolicLink(),'Project symlinks are forbidden');
    if(st.isDirectory())Object.assign(result,sourceHashes(file,rel+'/'));else if(st.isFile())result[rel]=sha(file);
  }
  return result;
}
const before=sourceHashes();
assert.equal(before['input/voiceover.wav'],'8e818922c2edc5ee68458b8bcc56044a823bfcfaa6a05b305b17dfaa66351905');
const {verifyRelease}=await import(pathToFileURL(path.join(STUDIO,'tools/version_guard.mjs')).href);
const {cameraFrameIssues}=await import(pathToFileURL(path.join(STUDIO,'tools/camera_quality.mjs')).href);
const guard=verifyRelease(STUDIO);assert.equal(guard.status,'PASS');
const {chromium}=createRequire(path.join(STUDIO,'package.json'))('playwright');
const channel=process.env.AITRENDS_BROWSER_CHANNEL,executable=process.env.AITRENDS_CHROMIUM;
assert.ok(!(channel&&executable));
if(channel)assert.ok(new Set(['chromium','chrome','chrome-beta','chrome-dev','chrome-canary','msedge','msedge-beta','msedge-dev','msedge-canary']).has(channel));
const selection=channel?{channel}:executable?{executablePath:executable}:{};
const launchFor=backend=>({...selection,chromiumSandbox:true,args:['--ignore-gpu-blocklist','--enable-unsafe-swiftshader','--disable-dev-shm-usage',...(backend==='swiftshader'?['--use-angle=swiftshader']:[])]});
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml'};
const bundled=new Set(Object.keys(read(path.join(STUDIO,'release-manifest.json')).files));
function sceneFiles(dir,prefix){
  let result=[];
  for(const name of fs.readdirSync(dir).sort()){
    if(excluded.has(name))continue;
    const file=path.join(dir,name),st=fs.lstatSync(file);assert.ok(!st.isSymbolicLink());
    if(st.isDirectory())result=result.concat(sceneFiles(file,prefix+'/'+name));else if(name.endsWith('.js')&&!name.startsWith('_'))result.push(prefix+'/'+name);
  }
  return result;
}
const manifest=sceneFiles(path.join(PROJECT,'scenes'),'/project/scenes');
const server=http.createServer((req,res)=>{
  try{
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end();}
    const url=decodeURIComponent(req.url.split('?')[0]);
    if(url==='/__manifest'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(req.method==='HEAD'?undefined:JSON.stringify(manifest));}
    const isProject=url.startsWith('/project/'),base=isProject?PROJECT:STUDIO;
    const file=path.resolve(base,'.'+(isProject?url.slice(8):url)),rel=path.relative(base,file).split(path.sep);
    const example=rel[0]==='examples'&&/\.m?js$/.test(file)&&bundled.has(rel.join('/'));
    const reserved=isProject?rel.some(x=>excluded.has(x)):(!['engine','node_modules','player.html'].includes(rel[0])&&!example);
    if(reserved||!file.startsWith(base+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
    if(req.method==='HEAD')return res.end();fs.createReadStream(file).pipe(res);
  }catch{res.writeHead(400);res.end();}
});
const report={schema:'if-invers.top-subtitles-preflight.v1',status:'IN_PROGRESS',stage:'batch-001',
  scope:'Read-only native browser backend timings, actual-font caption geometry and sampled 1080p images. No production receipt or artistic approval.',
  source_sha256:before,production_state_sha256_before:stateBefore,engine_release:guard.version,engine_tracked_files:guard.tracked,
  dimensions:[1080,1920],fps:24,benchmark:[],pixel_comparisons:[],samples:[],
  limitations:['Backend timings cover only three representative frames per backend, not a full render.',
    'Pixel differences are measured, not silently treated as equality; images require human/director inspection.',
    'Geometric bounds do not prove complete scene semantics; actual sampled images and subsequent motion/A/V reviews remain required.',
    'No production state, source, receipt, audio or approval is modified.']};
const out=path.join(REPORTS,'top-subtitles-preflight.json');
const save=()=>{fs.mkdirSync(REPORTS,{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');};
const watchdog=setTimeout(()=>{report.status='FAIL';report.error='Native preflight exceeded 20 minutes';save();process.exit(3);},20*60*1000);watchdog.unref();
let browser;
async function open(backend){
  const launch=launchFor(backend),b=await chromium.launch(launch);
  const page=await b.newPage({viewport:{width:640,height:360}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(/ERROR|font missing/i.test(m.text()))errors.push(m.text());});
  await page.goto('http://127.0.0.1:'+server.address().port+'/player.html?scale=1');
  await page.waitForFunction('window.READY===true||!!window.BOOT_ERROR',null,{timeout:120000});
  assert.equal(await page.evaluate(()=>window.BOOT_ERROR||null),null);assert.deepEqual(await page.evaluate(()=>window.OUT),[1080,1920]);
  assert.equal(await page.evaluate(()=>window.TOTAL_FRAMES),1402);
  const shots=await page.evaluate(()=>window.SHOT_LIST);assert.equal(shots.length,21);assert.ok(shots.every(s=>s.ok));
  await page.setViewportSize({width:1080,height:1920});
  const fonts=await page.evaluate(async()=>{await document.fonts.ready;return Array.from(document.fonts).map(f=>({family:f.family,weight:f.weight,style:f.style,status:f.status}));});
  assert.equal(fonts.length,5);assert.ok(fonts.every(f=>f.status==='loaded'));assert.ok(fonts.some(f=>f.family==='Nunito'&&f.weight==='900'));
  assert.deepEqual(errors,[]);return {browser:b,page,errors,fonts,launch};
}
async function capture(context,frame,file){
  const start=performance.now();
  const drawing=await context.page.evaluate(f=>{const t=performance.now();window.renderFrame(f);return {render_ms:performance.now()-t,errors:window.ERRORS||[],structural:window.GET_VISUAL_QC_FRAME?.()||{}};},frame);
  assert.deepEqual(context.errors,[]);assert.deepEqual(drawing.errors,[]);
  const issues=cameraFrameIssues(drawing.structural);assert.ok(!issues.some(i=>i.severity==='error'),'Native camera error');
  assert.ok((drawing.structural.cameras||[]).length>0,'Missing native camera observation');
  fs.mkdirSync(path.dirname(file),{recursive:true});const shotAt=performance.now();await context.page.screenshot({path:file,type:'png'});
  return {frame,global_seconds:frame/24,file:path.relative(REPORTS,file),render_ms:drawing.render_ms,screenshot_ms:performance.now()-shotAt,total_ms:performance.now()-start,
    sha256:sha(file),camera:drawing.structural.cameras,camera_issues:issues};
}
function pixels(file){
  const r=spawnSync('ffmpeg',['-nostdin','-v','error','-xerror','-i',file,'-frames:v','1','-f','rawvideo','-pix_fmt','rgba','-'],{maxBuffer:24*1024*1024});
  assert.equal(r.status,0,'Cannot decode benchmark PNG');assert.equal(r.stdout.length,1080*1920*4);return r.stdout;
}
function compare(a,b,y0=0,y1=1920){
  let differingPixels=0,differingBytes=0,maxDelta=0,sum=0,squared=0;
  for(let i=y0*1080*4;i<y1*1080*4;i+=4){let changed=false;for(let c=0;c<3;c++){const d=Math.abs(a[i+c]-b[i+c]);if(d){changed=true;differingBytes++;}maxDelta=Math.max(maxDelta,d);sum+=d;squared+=d*d;}if(changed)differingPixels++;}
  const n=(y1-y0)*1080,mse=squared/(n*3);
  return {pixels:n,differing_pixels:differingPixels,differing_rgb_bytes:differingBytes,max_channel_delta:maxDelta,mean_absolute_rgb_delta:sum/(n*3),mse,psnr_db:mse?10*Math.log10(255*255/mse):null,identical:!differingPixels};
}

async function inspectTopCaptions(){
  const {E}=await import('/engine/core.js');
  const {progressiveCaptionGeometry,TOP_CAPTION_SAFE_RECT:safe}=await import('/project/scenes/shared/captions.js');
  const g=document.getElementById('main').getContext('2d'),badge={x:84,y:156,width:181,height:56};
  const overlap=(a,b)=>a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height;
  const r={status:'PASS',frames:0,caption_frames:0,empty_frames:0,safe_rect:safe,shots:{},violations:[]};
  for(let frame=0;frame<window.TOTAL_FRAMES;frame++){
    const globalT=frame/E.fps,shot=E.shots.find(s=>s.start<=globalT&&globalT<s.end);if(!shot)throw Error('Uncovered frame '+frame);
    const row=r.shots[shot.id]??(r.shots[shot.id]={frames:0,caption_frames:0,max_plate_width:0,widest_caption:null,min_font_size:null});r.frames++;row.frames++;
    const layout=progressiveCaptionGeometry(g,{shot,globalT});if(!layout){r.empty_frames++;continue;}
    row.caption_frames++;r.caption_frames++;const b=layout.rect;
    if(b.x<safe.x-1e-6||b.y<safe.y-1e-6||b.x+b.width>safe.x+safe.width+1e-6||b.y+b.height>safe.y+safe.height+1e-6)r.violations.push({frame,shot:shot.id,type:'unsafe_caption',rect:b,line:layout.line});
    if(layout.hasEarlierBadge&&(overlap(b,badge)||b.x<badge.x+badge.width+24))r.violations.push({frame,shot:shot.id,type:'earlier_badge_clearance',rect:b,line:layout.line});
    row.min_font_size=Math.min(row.min_font_size??Infinity,layout.size);
    if(b.width>row.max_plate_width){row.max_plate_width=b.width;row.widest_caption={frame,global_seconds:globalT,line:layout.line,font_size:layout.size,rect:b};}
  }
  if(r.violations.length)r.status='FAIL';return r;
}
const heroBounds={s002:[328,438,202,204],s003:[329,438,220,226],s004:[397,488,202,200],s006:[397,484,206,204],s009:[397,489,204,204],s010:[348,462,202,202],s014:[348,459,205,204],s017:[348,462,202,202],s019:[348,462,202,205]};
const phoneShots=new Set(['s005','s007','s008','s011','s012','s013','s015','s016','s018','s020','s021']);
function importantCheck(sample,caption){
  if(!caption)return {status:'NO_CAPTION'};
  const world=heroBounds[sample.shot]||(phoneShots.has(sample.shot)?[280,330,520,970]:null);
  if(!world)return {status:'MANUAL_REVIEW_REQUIRED',reason:'No declared semantic proxy for this shot'};
  const camera=sample.camera.find(c=>c.shot_id===sample.shot);assert.ok(camera);
  const [x,y,w,h]=world,b={x:(x-camera.cx)*camera.scale+camera.viewport.width/2,y:(y-camera.cy)*camera.scale+camera.viewport.height/2,width:w*camera.scale,height:h*camera.scale};
  const a=caption.rect,overlap=a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height;
  return {status:overlap?'REVIEW':'PASS',scope:'Authored conservative head/phone-content proxy; actual image review required',caption:a,projected_important_bounds:b};
}
try{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const cases=[{name:'character',frame:96},{name:'phone_insert',frame:348},{name:'blurred_station',frame:1284}];
  for(const backend of ['auto','swiftshader']){
    const ctx=await open(backend);browser=ctx.browser;
    const row={backend,browser_version:browser.version(),launch_args:ctx.launch.args,fonts:ctx.fonts,frames:[]};report.benchmark.push(row);
    for(const c of cases){const result=await capture(ctx,c.frame,path.join(REPORTS,'benchmark',backend,c.name+'.png'));row.frames.push({...c,...result});save();console.log('[top preflight] '+backend+' '+c.name+': '+Math.round(result.total_ms)+'ms');}
    row.total_ms=row.frames.reduce((s,f)=>s+f.total_ms,0);await browser.close();browser=null;save();
  }
  for(const c of cases){const a=pixels(path.join(REPORTS,'benchmark/auto',c.name+'.png')),b=pixels(path.join(REPORTS,'benchmark/swiftshader',c.name+'.png'));report.pixel_comparisons.push({case:c.name,frame:c.frame,full_frame:compare(a,b),upper_caption_band:compare(a,b,154,280)});}
  const sorted=[...report.benchmark].sort((a,b)=>a.total_ms-b.total_ms);report.selected_backend=sorted[0].backend;
  report.backend_selection={status:'PROVISIONAL_REQUIRES_VISUAL_REVIEW',basis:'Fastest observed sum across three native representative frame captures',speed_ratio:sorted[1].total_ms/sorted[0].total_ms};save();
  const ctx=await open(report.selected_backend);browser=ctx.browser;report.fonts=ctx.fonts;
  report.caption_geometry=await ctx.page.evaluate(inspectTopCaptions);assert.equal(report.caption_geometry.status,'PASS');assert.equal(report.caption_geometry.frames,1402);
  const shots=read(path.join(PROJECT,'story/shots.json')).shots,partCounters={1:0,2:0,3:0};
  for(const shot of shots){
    const row=report.caption_geometry.shots[shot.id],frame=row.widest_caption?.frame??Math.floor((shot.start+shot.end)/2*24);
    const part=Number(shot.id.slice(1))<=8?1:Number(shot.id.slice(1))<=16?2:3;
    const filename=String(++partCounters[part]).padStart(3,'0')+'.png';
    const sample={shot:shot.id,part,...await capture(ctx,frame,path.join(REPORTS,'caption-samples','part-0'+part,filename)),caption:row.widest_caption};
    sample.important_region_check=importantCheck(sample,row.widest_caption);report.samples.push(sample);save();
  }
  // Focused frames requested for the already identified overlay conflicts.
  report.focused_samples=[];
  for(const seconds of [11,26.45,52.75,58.375]){
    const frame=Math.floor(seconds*24),shot=shots.find(s=>s.start<=frame/24&&frame/24<s.end);
    const sample={shot:shot.id,...await capture(ctx,frame,path.join(REPORTS,'caption-samples','focus_'+frame+'.png'))};
    report.focused_samples.push(sample);save();
  }
  await browser.close();browser=null;
  fs.writeFileSync(path.join(REPORTS,'caption-samples/index.json'),JSON.stringify({backend:report.selected_backend,samples:report.samples,focused_samples:report.focused_samples},null,2)+'\n');
  for(const part of [1,2,3]){
    const r=spawnSync('ffmpeg',['-nostdin','-y','-v','error','-xerror','-framerate','1','-start_number','1','-i',path.join(REPORTS,'caption-samples','part-0'+part,'%03d.png'),'-vf','scale=270:480,tile=4x2:padding=6:margin=6:color=0x111111','-frames:v','1',path.join(REPORTS,'caption-part-0'+part+'.png')],{encoding:'utf8',maxBuffer:1024*1024});
    assert.equal(r.status,0,'Contact sheet extraction failed');
  }
  report.production_state_sha256_after=sha(statePath);assert.equal(report.production_state_sha256_after,stateBefore);assert.deepEqual(sourceHashes(),before);
  assert.equal(verifyRelease(STUDIO).status,'PASS');report.status='PASS';report.visual_review_required=true;report.completed_at=new Date().toISOString();save();
  console.log('[top preflight] PASS: '+report.selected_backend+' candidate; 1402 font geometry frames; 21 shot samples plus focused frames. Actual visual review required.');
}catch(error){report.status='FAIL';report.error=error.message;report.completed_at=new Date().toISOString();save();console.error('[top preflight] FAIL: '+error.message);process.exitCode=1;}
finally{clearTimeout(watchdog);try{await browser?.close();}finally{if(server.listening)await new Promise(resolve=>server.close(resolve));}}
