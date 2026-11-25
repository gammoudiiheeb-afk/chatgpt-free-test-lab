// render.mjs — deterministic frame renderer (headless Chromium -> ffmpeg), parallel workers.
//   node render.mjs --project projects/my-video                      full video  -> build/video_silent.mp4
//   node render.mjs --project P --batch-preview                       active batch motion preview
//   node render.mjs --project P --review-preview                      full A/V approval preview
//   --from/--to/--scale are retained for bundled example diagnostics
//   node render.mjs --project P --sheet                               one still per shot -> build/sheets/*.png
//   node render.mjs --project P --stills 3.5,12,40                    stills at times -> build/stills
//   node render.mjs --project P --styles dusk,midnight,golden,neon --at 3.5,12,40   style comparison grid
// Options: --workers N  --scale K  --style ID  --debug  --format png|jpeg  --crf 18  --gl auto|gpu|swiftshader  --out FILE
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { verifyRelease, writeGuardReport } from './tools/version_guard.mjs';
import { writeVisualGapReport } from './tools/visual_gap_report.mjs';
import { writeSpatialContinuityReport } from './tools/continuity_report.mjs';
import {sampleFramePlan, inspectVisualFrame, buildVisualQualityReport, writeVisualQualityReport} from './tools/visual_quality.mjs';
import {createCameraAudit,cameraFrameIssues,writeCameraQualityReport} from './tools/camera_quality.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const args = {}; { const a = process.argv.slice(2); for (let i = 0; i < a.length; i++) { if (a[i].startsWith('--')) { const k = a[i].slice(2); const v = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true; args[k] = v; } } }
if (!args.project) { console.error('usage: node render.mjs --project projects/<name> [options]'); process.exit(1); }
const PROJECT = path.resolve(args.project);
// Version Guard: block both previews and final renders on mixed/stale plugin payloads.
// Run before Playwright is imported or any project build directory is changed.
const installedVersion = verifyRelease(ROOT);
writeGuardReport(PROJECT, installedVersion);
if (installedVersion.status !== 'PASS') {
  console.error(`[Version Guard] BLOCKED: invalid aiTrends 2D Studio release v${installedVersion.version}; ${installedVersion.issues.length} managed file issue(s).`);
  for (const issue of installedVersion.issues.slice(0, 12)) console.error(`  ${issue.path}: ${issue.reason}`);
  console.error('See out/version_guard.md. Refresh the studio with the bundled Version Guard installer; do not modify the plugin engine.');
  process.exit(3);
}
console.log(`[Version Guard] v${installedVersion.version} PASS (${installedVersion.tracked} files)`);
const BUILD = path.join(PROJECT, 'build'); fs.mkdirSync(BUILD, { recursive: true });
const DELIVERY = path.join(PROJECT,'out'); fs.mkdirSync(DELIVERY,{recursive:true});
const full = !['batch-preview','review-preview','from','to','stills','sheet','styles','qc-only','debug','style'].some(k=>k in args) && (!('scale' in args) || Number(args.scale)===1);
// Experimental transport is opt-in, restricted to bundled diagnostics.
const FRAME_PIPELINE = args['frame-pipeline'] || 'png';
const PROFILE = !!args['profile-render'];
const INPUT_HASH = !!args['input-hash'];
const profile = {schema:1, pipeline:FRAME_PIPELINE, input_hash_validation:INPUT_HASH, workers:[], render_ms:null, preflight_ms:null, qc_ms:null, concat_ms:null};
const profileStart=performance.now();
const frameTickets=new Map();
const receiptFile=path.join(BUILD,'render_receipt.json');
const stateFile=path.join(BUILD,'render_preflight.json');
const gateFile=path.join(DELIVERY,'render_safety.json');
const gate=(status,details={})=>fs.writeFileSync(gateFile,JSON.stringify({release:installedVersion.version,status,...details},null,2)+'\n');
const python=process.env.AITRENDS_PYTHON || (process.platform==='win32'?'python':'python3');
function safety(action,extra=[]){
  const r=spawnSync(python,[path.join(ROOT,'tools','production_safety.py'),action,'--project',PROJECT,'--state',stateFile,...extra],{encoding:'utf8',maxBuffer:4*1024*1024});
  if(r.error || r.status!==0)throw new Error(r.error?.message || r.stderr.trim() || 'Safety check failed');
  console.log(r.stdout.trim());
}
// Mission 002: every official render enters the persistent production gate.
const pmFile=path.join(BUILD,`production-run-${randomUUID()}.json`);
let production=null, operation=null;
function manager(action,extra=[]){
  const r=spawnSync(python,[path.join(ROOT,'tools','production_manager.py'),action,'--project',PROJECT,'--context',pmFile,...extra],{encoding:'utf8',maxBuffer:16*1024*1024});
  if(r.error||r.status!==0)throw new Error(r.error?.message||r.stderr.trim()||'Production Manager failed');
  return JSON.parse(r.stdout);
}
function markProductionFailed(e){if(production&&!production.example)try{manager('fail',['--reason',String(e.message||e)]);}catch(err){console.error(err.message);}}
try {
  if(args['batch-preview']&&args['review-preview'])throw new Error('Choose one preview mode');
  if(args['batch-preview']||args['review-preview']){
    if(['from','to','stills','sheet','styles','qc-only','debug','style','scale','out','skip-qc'].some(k=>k in args))throw new Error('Managed preview sets its own range, scale, output and QC');
    operation=args['batch-preview']?'batch':'preview';
  } else if(full)operation='final';
  else if((args.styles||args.stills)&&path.dirname(PROJECT)!==path.join(ROOT,'examples'))operation='style';
  else operation='diagnostic';
  // Final delivery may not change approved dimensions, style, or output target.
  if(full&&args['skip-qc'])throw new Error('--skip-qc is preview-only; final render requires visual sampling');
  if(full&&args.out)throw new Error('Managed full render uses build/video_silent.mp4');
  production=manager('check',['--operation',operation]);
  if(production.example&&args.out)throw new Error('Bundled examples use build/ diagnostic output only');
  if(!['png','rgba'].includes(FRAME_PIPELINE))throw new Error('Invalid --frame-pipeline; choose png or rgba');
  if((FRAME_PIPELINE==='rgba'||INPUT_HASH)&&(!production.example||operation!=='diagnostic'||args.sheet||args.stills||args.styles||args['qc-only']||args.format==='jpeg'))throw new Error('Experimental RGBA/input hash allowed only for bundled PNG video diagnostics');
  if(INPUT_HASH&&!PROFILE)throw new Error('--input-hash requires --profile-render');
  if(!production.example&&operation==='diagnostic'&&((!args['qc-only']&&!args.sheet)||args.out||args['skip-qc']||args.style||args.debug))throw new Error('Use --batch-preview or --review-preview for motion review');
  if(!production.example&&operation==='style'&&(['from','to','sheet','qc-only','debug','out','skip-qc','style'].some(k=>k in args)))throw new Error('Style review uses --styles or --stills with approved project config');
  if(operation==='batch'||operation==='preview'){
    args.scale=.5;
    if(operation==='batch'){args.from=production.start;args.to=production.end;}
  }
}catch(e){if(full&&production)gate('BLOCKED',{reason:e.message});markProductionFailed(e);console.error(e.message);fs.rmSync(pmFile,{force:true});process.exit(2);}
if(full){
  fs.rmSync(receiptFile,{force:true});
  gate('IN_PROGRESS');
  const deliveryGate=path.join(DELIVERY,'delivery_safety.json');
  if(fs.existsSync(deliveryGate))fs.writeFileSync(deliveryGate,JSON.stringify({release:installedVersion.version,status:'STALE',note:'New full render started; previous delivery requires revalidation.'},null,2)+'\n');
  try {
    if(args['skip-qc'])throw new Error('--skip-qc is preview-only; final render requires visual sampling');
    safety('preflight');
  }catch(e){gate('BLOCKED',{reason:e.message});markProductionFailed(e);console.error(e.message);fs.rmSync(pmFile,{force:true});process.exit(2);}
}
let chromium, browserSelection;
try {
  const channel=process.env.AITRENDS_BROWSER_CHANNEL;
  const executable=process.env.AITRENDS_CHROMIUM;
  const supportedChannels=new Set(['chromium','chrome','chrome-beta','chrome-dev','chrome-canary','msedge','msedge-beta','msedge-dev','msedge-canary']);
  if(channel&&executable)throw new Error('Choose AITRENDS_BROWSER_CHANNEL or AITRENDS_CHROMIUM, not both');
  if(channel&&!supportedChannels.has(channel))throw new Error(`Unsupported AITRENDS_BROWSER_CHANNEL: ${channel}. Supported: ${[...supportedChannels].join(', ')}`);
  if(executable&&!executable.trim())throw new Error('AITRENDS_CHROMIUM must name a browser executable');
  browserSelection=channel?{channel}:executable?{executablePath:executable}:{};
  ({chromium}=await import('playwright'));
  console.log(`[browser] ${channel?`channel=${channel}`:executable?'custom executable':'bundled Chromium'}; sandbox enabled`);
}catch(e){if(full)gate('BLOCKED',{reason:e.message});markProductionFailed(e);console.error(e.message);fs.rmSync(pmFile,{force:true});process.exit(2);}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const bundledFiles=new Set(Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT,'release-manifest.json'),'utf8')).files));

function listScenes(dir, base) { let out = []; if (!fs.existsSync(dir)) return out; for (const f of fs.readdirSync(dir).sort()) { if(['.git','node_modules','__pycache__','.version_guard_backups'].includes(f))continue; const p = path.join(dir, f); if (fs.statSync(p).isDirectory()) out = out.concat(listScenes(p, `${base}/${f}`)); else if (f.endsWith('.js') && !f.startsWith('_')) out.push(`${base}/${f}`); } return out; }
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/__frame-binary') {
    const key=req.headers['x-frame-ticket'];
    const slot=typeof key==='string'?frameTickets.get(key):null;
    const localOrigin='http://127.0.0.1:'+server.address().port;
    if(FRAME_PIPELINE!=='rgba'||req.method!=='POST'||req.headers.origin!==localOrigin||
       req.headers.host!=='127.0.0.1:'+server.address().port||!slot||slot.claimed||
       req.headers['content-type']!=='application/octet-stream'||Number(req.headers['content-length'])!==slot.size){
      res.writeHead(400,{'Connection':'close'});res.end('invalid frame request');req.resume();return;
    }
    slot.claimed=true;
    const receivedStart=performance.now(),buf=Buffer.allocUnsafe(slot.size);let offset=0,invalid=false;
    req.on('data',chunk=>{
      if(invalid)return;
      if(offset+chunk.length>slot.size){invalid=true;return;}
      chunk.copy(buf,offset);offset+=chunk.length;
    });
    req.on('error',()=>{invalid=true;});
    req.on('end',()=>{
      if(invalid||offset!==slot.size||frameTickets.get(key)!==slot){res.writeHead(400);res.end('invalid frame length');return;}
      slot.buffer=buf;slot.receive_ms=performance.now()-receivedStart;
      res.writeHead(204,{'Cache-Control':'no-store'});res.end();
    });
    return;
  }
  if (url === '/__manifest') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(JSON.stringify(listScenes(path.join(PROJECT, 'scenes'), '/project/scenes'))); }
  const base = url.startsWith('/project/') ? PROJECT : ROOT;
  const p = path.resolve(base, '.' + (url.startsWith('/project/') ? url.slice(8) : url));
  const rel=path.relative(base,p).split(path.sep);
  // Original examples share cast modules through /examples/... imports. Serve
  // only release-managed JS at that prefix, never example build/out/input data.
  const bundledModule=rel[0]==='examples'&&/\.m?js$/.test(p)&&bundledFiles.has(rel.join('/'));
  const reserved=base===PROJECT?(['production','build','out'].includes(rel[0])||rel.some(x=>['.git','node_modules','__pycache__','.version_guard_backups'].includes(x))):(!['engine','node_modules','player.html'].includes(rel[0])&&!bundledModule);
  if (reserved || !(p.startsWith(base + path.sep)) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res);
}).listen(0, '127.0.0.1');
try {
  await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
} catch(e) {
  if(full)gate('BLOCKED',{reason:'Local render server: '+e.message});
  markProductionFailed(e);fs.rmSync(pmFile,{force:true});
  console.error('RENDER FAILED: local render server: '+e.message);process.exit(2);
}
const PORT = server.address().port;
const gl = args.gl || (process.platform === 'linux' ? 'swiftshader' : 'auto');
const LAUNCH = { ...browserSelection, chromiumSandbox:true, args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', ...(gl === 'swiftshader' ? ['--use-angle=swiftshader'] : []), ...(gl === 'gpu' ? ['--enable-gpu', '--use-angle=default'] : [])] };
const FORMAT = args.format === 'jpeg' ? 'jpeg' : 'png';
const CFG = JSON.parse(fs.readFileSync(path.join(PROJECT, 'config.json'), 'utf8'));
const FPS = CFG.fps || 24;
const STORY = JSON.parse(fs.readFileSync(path.join(PROJECT, 'story', 'shots.json'), 'utf8'));
const REVIEW_STORY=operation==='batch'?{...STORY,shots:STORY.shots.filter(x=>production.shots.includes(x.id))}:STORY;
const strictReview=!production.example&&['batch','preview'].includes(operation);
const cameraAudit=createCameraAudit();
let cameraScope='sampled', cameraRange=null;
const cameraReport=()=>cameraAudit.report({shots:REVIEW_STORY.shots,fps:FPS,scope:cameraScope,range:cameraRange});
// Only projects declaring a persistent space-map activate the strict check.
// Legacy projects and all original examples continue to render unchanged.
const continuity = writeSpatialContinuityReport(PROJECT, STORY, BUILD);
if (continuity?.issues.length) {
  console.error(`[spatial continuity] ${continuity.issues.length} issue(s); see ${continuity.md}`);
  const delivery = path.join(PROJECT, 'out');fs.mkdirSync(delivery,{recursive:true});
  for(const file of [continuity.md,continuity.json])fs.copyFileSync(file,path.join(delivery,path.basename(file)));
  const aborted=buildVisualQualityReport({project:path.basename(PROJECT),mode:'video',planned:sampleFramePlan(STORY,FPS),frames:[],error:'spatial continuity preflight aborted render',shots:STORY.shots});
  writeVisualQualityReport(BUILD,delivery,aborted);
  if(full)gate('BLOCKED',{reason:'spatial continuity preflight failed'});
  markProductionFailed(new Error('spatial continuity preflight failed'));
  server.close();
  process.exit(2);
}
const runtimeVisualGaps = [];
let shotStatus = [];
async function collectVisualNotes(page) {
  try { const notes = await page.evaluate(() => window.GET_VISUAL_GAPS?.() || []);
    if (Array.isArray(notes)) runtimeVisualGaps.push(...notes); }
  catch (e) { console.warn('[visual gap audit] Could not read page notes:', e.message); }
}

async function openPlayer(browser, style, forcedScale=null) {
  const qs = new URLSearchParams(); if (forcedScale!==null) qs.set('scale', forcedScale); else if (args.scale) qs.set('scale', args.scale); if (style || args.style) qs.set('style', style || args.style); if (args.debug) qs.set('debug', '1');
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  page.runtimeErrors=[];
  page.on('pageerror', e => {page.runtimeErrors.push(e.message);console.log('[pageerror]', e.message);});
  page.on('console', m => { const t = m.text(); if (/ERROR|missing/i.test(t)) console.log('[page]', t); });
  await page.goto(`http://127.0.0.1:${PORT}/player.html?${qs}`);
  await page.waitForFunction('window.READY === true || !!window.BOOT_ERROR', null, { timeout: 120000 });
  const boot = await page.evaluate('window.BOOT_ERROR'); if (boot) throw new Error('Player failed to boot: ' + boot);
  const [w, h] = await page.evaluate('window.OUT'); await page.setViewportSize({ width: w, height: h });
  return page;
}
async function assertPage(page,frame=null){
  const evidence=await page.evaluate(()=>({errors:window.ERRORS||[],structural:window.GET_VISUAL_QC_FRAME?.()||{}}));
  const cameraIssues=frame===null?cameraFrameIssues(evidence.structural):cameraAudit.record(frame,evidence.structural);
  const errors=[...page.runtimeErrors,...evidence.errors];
  if(errors.length)throw new Error('Scene/runtime failure: '+errors.slice(0,5).join('; '));
  const fatal=cameraIssues.filter(i=>i.severity==='error');
  if(fatal.length)throw new Error('Camera framing failure: '+fatal.slice(0,5).map(i=>`${i.shot_id}: ${i.code}: ${i.message}`).join('; '));
}
const shot = async (page,f,strict=false,m=null,dimensions=null)=>{
  let t=performance.now();
  if(m){
    const draw=await page.evaluate(i=>{const start=performance.now();window.renderFrame(i);return performance.now()-start;},f);
    m.draw_js_ms+=draw;m.draw_rpc_ms+=performance.now()-t;
  }else await page.evaluate(i=>window.renderFrame(i),f);
  t=performance.now();await assertPage(page,f);
  if(m)m.assert_ms+=performance.now()-t;
  t=performance.now();
  if(!dimensions||FRAME_PIPELINE==='png'){
    const image=await page.screenshot({type:FORMAT,...(FORMAT==='jpeg'?{quality:94}:{})});
    if(m){m.capture_transport_ms+=performance.now()-t;m.bytes+=image.length;}
    return image;
  }
  const [width,height]=dimensions,key=randomUUID(),slot={size:width*height*4,claimed:false,buffer:null,receive_ms:0};
  if(!Number.isSafeInteger(slot.size)||slot.size<=0||slot.size>64*1024*1024)throw new Error('Invalid raw frame size');
  frameTickets.set(key,slot);
  try{
    const timings=await page.evaluate(async ({width,height,key})=>{
      const c=document.getElementById('main'),r=c.getBoundingClientRect();
      if(c.width!==width||c.height!==height||r.x!==0||r.y!==0||r.width!==width||r.height!==height||innerWidth!==width||innerHeight!==height||devicePixelRatio!==1)throw new Error('Canvas and screenshot viewport differ');
      const start=performance.now(),rgba=c.getContext('2d').getImageData(0,0,width,height).data;
      // A screenshot composites transparent pixels onto the document. Fail closed instead of changing the picture.
      for(let i=3;i<rgba.length;i+=4)if(rgba[i]!==255)throw new Error('Nonopaque canvas: RGBA parity not established');
      const capture_ms=performance.now()-start,tx=performance.now();
      const response=await fetch('/__frame-binary',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Frame-Ticket':key},body:rgba,signal:AbortSignal.timeout(30000),cache:'no-store'});
      if(!response.ok)throw new Error('Binary frame upload failed: '+response.status);
      return {capture_ms,transport_ms:performance.now()-tx};
    },{width,height,key});
    if(!slot.buffer||slot.buffer.length!==slot.size)throw new Error('Missing or incomplete binary frame');
    if(m){m.capture_transport_ms+=performance.now()-t;m.raw_readback_ms+=timings.capture_ms;m.http_roundtrip_ms+=timings.transport_ms;m.http_receive_ms+=slot.receive_ms;m.bytes+=slot.buffer.length;}
    return slot.buffer;
  }finally{frameTickets.delete(key);}
};
function childDone(child,label){
  return new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',(code,signal)=>code===0?resolve():reject(new Error(`${label} failed (${code??signal})`)));});
}
let pendingVideo=null, targetVideo=null;
function outputPath(){
  const out=path.resolve(args.out||path.join(BUILD,full?'video_silent.mp4':operation==='batch'?'batch_preview.mp4':operation==='preview'?'review_silent.mp4':'preview.mp4'));
  const rel=path.relative(PROJECT,out);
  if(path.extname(out).toLowerCase()!=='.mp4'|| (!rel.startsWith('..'+path.sep)&&!path.isAbsolute(rel)&&!['build','out'].includes(rel.split(path.sep)[0])))throw new Error('Video output must be .mp4 and cannot overwrite project sources');
  // Preview must never replace the canonical full-render artifact.
  if(!full && out===path.join(BUILD,'video_silent.mp4'))throw new Error('Preview cannot replace full video');
  return out;
}
const fmtT = s => `${Math.floor(s / 60)}m${String(Math.round(s % 60)).padStart(2, '0')}s`;

async function renderVideo() {
  cameraScope='motion';
  let b0; let total; const fps=FPS;const preflightStart=performance.now();
  try{
    b0=await chromium.launch(LAUNCH);const p0=await openPlayer(b0);
    total=await p0.evaluate('window.TOTAL_FRAMES');shotStatus=await p0.evaluate('window.SHOT_LIST');
    await collectVisualNotes(p0);
    const missing=shotStatus.filter(s=>!s.ok);
    const requiredMissing=operation==='batch'?missing.filter(s=>production.shots.includes(s.id)):missing;
    if((full||strictReview)&&requiredMissing.length)throw new Error('Missing registered shots: '+requiredMissing.map(s=>s.id).join(', '));
    await assertPage(p0);
  }finally{if(b0)await b0.close();if(PROFILE)profile.preflight_ms=performance.now()-preflightStart;}
  const f0=Math.max(0,Math.ceil((+args.from||0)*fps)),f1=Math.min(total,'to' in args?Math.ceil(+args.to*fps):total);
  if(!Number.isInteger(f0)||!Number.isInteger(f1)||f1<=f0)throw new Error('Empty or invalid render frame range');
  cameraRange=[f0,f1];
  const requested=Number(args.workers||Math.max(1,Math.min(8,Math.floor(os.cpus().length/2))));
  if(!Number.isInteger(requested)||requested<1)throw new Error('Invalid worker count');
  const W=Math.min(requested,Math.ceil((f1-f0)/24));
  const partsDir=fs.mkdtempSync(path.join(BUILD,'parts-'));
  const chunk=Math.ceil((f1-f0)/W);let done=0;const t0=Date.now(),renderStart=performance.now();
  if(PROFILE)Object.assign(profile,{fps,first_frame:f0,end_frame:f1,worker_count:W});
  console.log(`Rendering ${f1-f0} frames with ${W} worker(s)`);
  async function work(k){
    const a=f0+k*chunk,b=Math.min(f1,a+chunk);if(a>=b)return null;
    let browser,ff,completion;
    const m=PROFILE?{worker:k,first:a,end:b,frames:0,bytes:0,draw_js_ms:0,draw_rpc_ms:0,assert_ms:0,capture_transport_ms:0,raw_readback_ms:0,http_roundtrip_ms:0,http_receive_ms:0,pipe_wait_ms:0}:null;
    if(m)profile.workers[k]=m;
    try{
      const boot=performance.now();
      browser=await chromium.launch(LAUNCH);const page=await openPlayer(browser);await assertPage(page);
      const dimensions=FRAME_PIPELINE==='rgba'?await page.evaluate('window.OUT'):null;
      if(m){m.browser_boot_ms=performance.now()-boot;m.browser_version=browser.version();}
      const out=path.join(partsDir,`part_${String(k).padStart(3,'0')}.mp4`),hashFile=out+'.framemd5';
      const input=dimensions?['-f','rawvideo','-pixel_format','rgba','-video_size',dimensions.join('x'),'-framerate',String(fps)]:['-f','image2pipe','-framerate',String(fps)];
      const extra=INPUT_HASH?['-map','0:v:0','-c:v','rawvideo','-pix_fmt','rgba','-threads','1','-f','framemd5',hashFile]:[];
      const encStart=performance.now();
      ff=spawn('ffmpeg',['-y','-v','error','-xerror',...input,'-i','-','-c:v','libx264','-preset',args.preset||'medium','-crf',String(args.crf||18),'-pix_fmt','yuv420p','-r',String(fps),out,...extra],{stdio:['pipe','inherit','inherit']});
      completion=childDone(ff,'Frame encoder');completion.catch(()=>{});
      await pipeline((async function*(){
        for(let f=a;f<b;f++){
          const img=await shot(page,f,true,m,dimensions);done++;if(m)m.frames++;
          if(done%48===0)console.log(`  ${done}/${f1-f0} frames`);
          const pushStart=performance.now();yield img;
          if(m)m.pipe_wait_ms+=performance.now()-pushStart;
        }
      })(),ff.stdin);
      const drained=performance.now();await completion;
      if(m){m.encoder_lifetime_ms=performance.now()-encStart;m.encoder_tail_ms=performance.now()-drained;
        if(INPUT_HASH)m.input_hashes=fs.readFileSync(hashFile,'utf8').split('\n').filter(l=>l.trim()&&!l.startsWith('#')).map(l=>l.split(',').at(-1).trim());}
      await assertPage(page);await collectVisualNotes(page);return out;
    }finally{if(ff&&ff.exitCode===null){ff.kill();await completion?.catch(()=>{});}if(browser)await browser.close();}
  }
  try{
    const results=await Promise.allSettled([...Array(W)].map((_,k)=>work(k)));
    const failed=results.find(r=>r.status==='rejected');if(failed)throw failed.reason;
    const parts=results.map(r=>r.value).filter(Boolean);
    const list=path.join(partsDir,'list.txt');fs.writeFileSync(list,parts.map(p=>`file '${path.basename(p)}'`).join('\n'));
    targetVideo=outputPath();fs.mkdirSync(path.dirname(targetVideo),{recursive:true});
    pendingVideo=path.join(path.dirname(targetVideo),`.unverified-${randomUUID()}.mp4`);
    const concatStart=performance.now();
    await childDone(spawn('ffmpeg',['-y','-v','error','-xerror','-f','concat','-safe','0','-i',list,'-c','copy','-movflags','+faststart',pendingVideo],{stdio:'inherit'}),'Concat');
    if(done!==f1-f0)throw new Error('Incomplete frame production');
    if(PROFILE){profile.concat_ms=performance.now()-concatStart;profile.render_ms=performance.now()-renderStart;profile.frames=done;}
    console.log(`Rendered candidate (${fmtT((Date.now()-t0)/1000)})`);
  }finally{fs.rmSync(partsDir,{recursive:true,force:true});}
}
// grid of labelled images, laid out by the browser (works on every OS)
async function contactSheet(browser, items, outFile, cols = 4, cellW = 480) {
  const page = await browser.newPage({ viewport: { width: cols * (cellW + 12) + 12, height: 400 } });
  const html = `<html><body style="margin:0;background:#111;font:600 15px sans-serif;color:#eee"><div style="display:grid;grid-template-columns:repeat(${cols},${cellW}px);gap:12px;padding:12px">${items.map(it => `<div><img src="data:image/${FORMAT};base64,${it.img.toString('base64')}" style="width:${cellW}px;display:block;border-radius:4px"><div style="padding:5px 2px">${it.label.replace(/</g, '&lt;')}</div></div>`).join('')}</div></body></html>`;
  await page.setContent(html); await page.screenshot({ path: outFile, fullPage: true }); await page.close();
}
async function renderStills() {
  const browser = await chromium.launch(LAUNCH); const styles = args.styles ? String(args.styles).split(',') : [args.style || null];
  const dir = path.join(BUILD, args.styles ? 'styles' : args.sheet ? 'sheets' : 'stills'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const all = [];
  try {
  for (const st of styles) {
    const page = await openPlayer(browser, st); const fps = FPS;
    let targets;
    if (args.sheet) targets = (await page.evaluate('window.SHOT_LIST')).map(s => ({ t: s.start + (s.end - s.start) * 0.45, label: `${s.id}  ${s.start.toFixed(1)}s${s.ok ? '' : '  (MISSING)'}` }));
    else targets = String(args.stills || args.at || '1').split(',').map(Number).map(t => ({ t, label: `${t}s` }));
    for (const tg of targets) { const img = await shot(page, Math.round(tg.t * fps),operation==='style'&&!production.example); const name = `${st ? st + '_' : ''}${tg.label.split(' ')[0].replace(/[^\w.]/g, '')}_${tg.t.toFixed(2)}.${FORMAT}`; fs.writeFileSync(path.join(dir, name), img); all.push({ img, label: `${st ? `[${st}] ` : ''}${tg.label}`, st }); }
    if(operation==='style'&&!production.example)await assertPage(page);
    (await page.evaluate('window.ERRORS')).forEach(e => console.log('  shot error:', e));
    await collectVisualNotes(page);
    if(!shotStatus.length) shotStatus = await page.evaluate('window.SHOT_LIST');
    await page.close();
  }
  if (args.styles) { const n = all.length / styles.length; await contactSheet(browser, all, path.join(dir, 'style_grid.png'), n, 420); }
  else { const per = 24; for (let i = 0; i < all.length; i += per) await contactSheet(browser, all.slice(i, i + per), path.join(dir, `sheet_${String(i / per + 1).padStart(2, '0')}.png`), 4, 440); }
  console.log(`Wrote ${all.length} stills + contact sheet(s) to ${dir}`);
  } finally { await browser.close().catch(()=>{}); }
}
// Measured frame QC at low preview resolution; always exported beside (not onto) the video.
let qualityReport=null;
async function renderQualityQC(mode='video') {
  const plans=sampleFramePlan(REVIEW_STORY,FPS,Math.max(REVIEW_STORY.shots.length,Math.min(90,Math.max(3,Number(args['qc-max-samples'])||90))));
  const shotsById=new Map((STORY.shots||[]).map(s=>[s.id,s]));
  const frames=[], stills=[]; let browser=null;
  try {
    browser=await chromium.launch(LAUNCH);
    const page=await openPlayer(browser,null,Math.max(.16,Math.min(.6,Number(args['qc-scale'])||.28)));
    if(!shotStatus.length)shotStatus=await page.evaluate('window.SHOT_LIST');
    const dir=path.join(BUILD,'visual_qc');fs.mkdirSync(dir,{recursive:true});
    const seen=new Set();
    for(const item of plans){
      const data=await page.evaluate(frame=>{
        window.renderFrame(frame);
        const src=document.getElementById('main');
        const scaled=document.createElement('canvas');scaled.width=160;scaled.height=90;
        const c=scaled.getContext('2d',{willReadFrequently:true});
        c.drawImage(src,0,0,160,90);
        return {width:160,height:90,pixels:Array.from(c.getImageData(0,0,160,90).data),
          structural:window.GET_VISUAL_QC_FRAME?.()||{clippedWindows:0}};
      },item.frame);
      await assertPage(page,item.frame);
      const measured=inspectVisualFrame({...data,shot:shotsById.get(item.shot_id),frame:item.frame,time_s:item.time_s});
      frames.push(measured);
      if(!seen.has(item.shot_id) && stills.length<32){
        seen.add(item.shot_id);stills.push({img:await page.screenshot({type:FORMAT,...(FORMAT==='jpeg'?{quality:94}:{})}),label:`${item.shot_id} ${item.time_s}s`});
      }
    }
    if(full||strictReview)await assertPage(page);
    await collectVisualNotes(page);
    qualityReport=buildVisualQualityReport({project:path.basename(PROJECT),mode,frames,planned:plans,shots:REVIEW_STORY.shots,camera:cameraReport()});
    if(stills.length)await contactSheet(browser,stills,path.join(dir,'review_contact_sheet.png'),4,320);
    await browser.close();browser=null;
  }catch(e){
    console.warn('[visual quality] QC could not complete:',e.message);
    qualityReport=buildVisualQualityReport({project:path.basename(PROJECT),mode,frames,planned:plans,error:e.message,shots:REVIEW_STORY.shots,camera:cameraReport()});
    if(full||strictReview)process.exitCode=2; // Mandatory technical sampling, aesthetic warnings remain review-only.
  }finally {
    if(browser)await browser.close().catch(()=>{});
    writeVisualQualityReport(BUILD,path.join(PROJECT,'out'),qualityReport);
    console.log(`[visual quality] ${qualityReport.status}, ${qualityReport.reviewed_samples}/${qualityReport.planned_samples} frame samples; out/visual_quality.md`);
  }
}
let renderOk=false;
try {
  if(args['qc-only']){await renderQualityQC('qc-only');renderOk=true;}
  else if (args.sheet || args.stills || args.styles){await renderStills();renderOk=true;}
  else {await renderVideo();renderOk=true;}
  if(renderOk&&operation!=='style'&&!args['qc-only']&&!args['skip-qc']){const qcStart=performance.now();await renderQualityQC(args.sheet?'contact-sheet':(args.stills||args.styles)?'stills':'video');if(PROFILE)profile.qc_ms=performance.now()-qcStart;}
  if(!production.example){
    manager('verify');
    if(strictReview&&(!qualityReport||!['REVIEW','PARTIALLY_TESTED'].includes(qualityReport.status)||!qualityReport.planned_samples||qualityReport.reviewed_samples!==qualityReport.planned_samples))throw new Error('Managed preview QC incomplete');
  }
  if(pendingVideo){
    if(['BLOCKED','INCOMPLETE'].includes(cameraReport().status))throw new Error('Camera V2 evidence incomplete or blocked');
    if(full){
      safety('receipt',['--video',pendingVideo,'--publish',targetVideo,'--qc',path.join(BUILD,'visual_quality.json')]);
      gate('PASS',{video:targetVideo,receipt:receiptFile,visual_qc:qualityReport.status,visual_review_required:true});
    }else{fs.renameSync(pendingVideo,targetVideo);}
    pendingVideo=null;console.log('Done: '+targetVideo);
  }
  if(!production.example&&operation==='style'){
    if(args.styles&&!String(args.styles).split(',').includes(CFG.style||'dusk'))throw new Error('Style comparison must include the selected config style');
    manager('record-review',['--artifact',args.styles?'build/styles/style_grid.png':'build/stills/sheet_01.png']);
  }
  if(operation==='batch')manager('record-review',['--artifact','build/batch_preview.mp4','--artifact','build/visual_quality.json']);
  if(operation==='preview'){
    const review=path.join(BUILD,'review_preview.mp4');
    const temp=path.join(BUILD,`.review-${randomUUID()}.mp4`);
    try{
      await childDone(spawn('ffmpeg',['-y','-v','error','-xerror','-i',targetVideo,'-i',production.approved_audio,'-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','192k','-movflags','+faststart',temp],{stdio:'inherit'}),'Preview mux');
      manager('verify');fs.renameSync(temp,review);
      manager('record-review',['--artifact','build/review_preview.mp4','--artifact','build/visual_quality.json']);
    }finally{fs.rmSync(temp,{force:true});}
  }
}

catch (e) { markProductionFailed(e); if(full){fs.rmSync(receiptFile,{force:true});gate('BLOCKED',{reason:e.message,note:'No new full render approved; old files may remain.'});}console.error('RENDER FAILED:', e.message); process.exitCode = 1; }
finally {
  if(pendingVideo)fs.rmSync(pendingVideo,{force:true});
  if(!qualityReport){
    const p=sampleFramePlan(STORY,FPS,90);qualityReport=buildVisualQualityReport({project:path.basename(PROJECT),mode:args['qc-only']?'qc-only':'video',planned:p,frames:[],error:renderOk?'QC was explicitly skipped':'render did not complete',shots:STORY.shots,camera:cameraReport()});
    writeVisualQualityReport(BUILD,path.join(PROJECT,'out'),qualityReport);
  }
  writeCameraQualityReport(BUILD,DELIVERY,cameraReport());
  const gap=writeVisualGapReport(PROJECT,BUILD,{mode:args.sheet?'contact-sheet':(args.stills||args.styles)?'stills':'video',
    cfg:CFG,story:STORY,shotStatus,runtime:runtimeVisualGaps});
  const delivery = path.join(PROJECT, 'out'); fs.mkdirSync(delivery, {recursive:true});
  for (const file of [gap.md, gap.json, ...(continuity ? [continuity.md, continuity.json] : [])]) fs.copyFileSync(file, path.join(delivery, path.basename(file)));
  console.log(`[visual library] ${gap.total} missing asset type(s). Separate reports: ${delivery}/missing_visual_assets.md and .json`);
  fs.rmSync(pmFile,{force:true});
  if(PROFILE){profile.process_ms=performance.now()-profileStart;profile.exit_code=process.exitCode||0;fs.writeFileSync(path.join(BUILD,'frame_pipeline_profile.json'),JSON.stringify(profile,null,2)+'\n');}
  server.close();
}
