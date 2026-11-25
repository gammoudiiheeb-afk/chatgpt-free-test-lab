// Independent actual-player pixel/order and camera-evidence audit; no overlays.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {createRequire} from 'node:module';
const [kitArg,example,mode,output]=process.argv.slice(2),kit=path.resolve(kitArg);
assert.ok(['recurring-cast','recurring-cast-portrait'].includes(example)&&['v2','v3'].includes(mode));
const project=path.join(kit,'examples',example),{chromium}=createRequire(path.join(kit,'package.json'))('playwright');
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1');
  if(req.method!=='GET')throw Error('method');
  if(url.pathname==='/__manifest'){res.setHeader('Content-Type','application/json');return res.end('["/project/scenes/cast.js"]');}
  const proj=url.pathname.startsWith('/project/'),base=proj?project:kit,rel=decodeURIComponent(proj?url.pathname.slice(9):url.pathname.slice(1));
  const allowed=proj?['config.json','story/shots.json','scenes/cast.js'].includes(rel):rel==='player.html'||rel.startsWith('engine/')||rel.startsWith('node_modules/@fontsource/');
  const file=path.resolve(base,rel);
  if(!allowed||!file.startsWith(base+path.sep)||!fs.statSync(file).isFile())throw Error('unavailable');
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res);
 }catch{res.writeHead(404);res.end();}
});
await new Promise((ok,err)=>{server.once('error',err);server.listen(0,'127.0.0.1',ok);});
let browser;
try{
 browser=await chromium.launch({channel:process.env.AITRENDS_BROWSER_CHANNEL||'chrome',chromiumSandbox:true,args:['--ignore-gpu-blocklist','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--use-angle=swiftshader']});
 const order=Array.from({length:288},(_,i)=>i),shuffled=order.map(i=>(i*173+17)%288);
 assert.equal(new Set(shuffled).size,288);
 const passes=[];
 for(const sequence of [order,shuffled]){
  const page=await browser.newPage({viewport:{width:640,height:360}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/player.html');
  await page.waitForFunction('window.READY===true || !!window.BOOT_ERROR',null,{timeout:120000});
  assert.equal(await page.evaluate('window.BOOT_ERROR||null'),null);
  const [width,height]=await page.evaluate('window.OUT');await page.setViewportSize({width,height});
  assert.deepEqual([width,height],example==='recurring-cast'?[1280,720]:[720,1280]);
  assert.equal(await page.evaluate('window.TOTAL_FRAMES'),288);
  const result=await page.evaluate(async seq=>{
   window.__DIRECTION_AUDIT=true;const canvas=document.getElementById('main'),ctx=canvas.getContext('2d');const rows=[];
   for(const frame of seq){
    window.renderFrame(frame);if(window.ERRORS.length)throw Error(window.ERRORS.join('; '));
    const actual=window.__DIRECTION_AUDIT_RESULT,qc=window.GET_VISUAL_QC_FRAME();
    if(!actual||actual.frame!==frame||qc.cameras.length!==1||qc.cameraExpected[0]!=='direction_demo')throw Error('Missing applied camera evidence '+frame);
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',pixels)),v=>v.toString(16).padStart(2,'0')).join('');
    rows.push({frame,hash,actual,qc});
   }return rows;
  },sequence);
  assert.deepEqual(errors,[]);passes.push(result.sort((a,b)=>a.frame-b.frame));await page.close();
 }
 assert.deepEqual(passes[0],passes[1],'pixel or applied-camera evidence differs after shuffled seek');
 const records=passes[0],same=(a,b)=>assert.deepEqual(a,b),visible=t=>t.screen.x+t.screen.width>1e-6&&t.screen.y+t.screen.height>1e-6&&t.screen.x<t.vw-1e-6&&t.screen.y<t.vh-1e-6;
 const safe=(t,v)=>t.screen.x>=v.width*.08-1e-6&&t.screen.y>=v.height*.08-1e-6&&t.screen.x+t.screen.width<=v.width*.92+1e-6&&t.screen.y+t.screen.height<=v.height*.90+1e-6;
 const stats={panSpeed:0,panAcceleration:0,zoomSpeed:0,zoomAcceleration:0},doorVisible=[],doorSafe=[],roiViolations=[],cuts=[],faceSizes=[],handSizes=[];let velocity=null;
 for(const row of records){
  const {frame,actual,qc}=row,{targets,viewport,pose}=actual,observed=qc.cameras[0],entry=targets.find(t=>t.id==='entry'),handle=targets.find(t=>t.id==='handle');
  assert.equal(observed.shot_id,'direction_demo');assert.equal(observed.cx,pose.cx);assert.equal(observed.cy,pose.cy);assert.equal(observed.height,pose.height);assert.equal(observed.mode,actual.mode);
  assert.ok(!observed.issues.some(x=>x.severity==='error'));same(actual.painted,records[0].actual.painted);same(actual.painted.entry,entry.box);same(actual.painted.handle,handle.box);
  if(visible({...entry,vw:viewport.width,vh:viewport.height}))doorVisible.push(frame);
  if(safe(entry,viewport))doorSafe.push(frame);
  for(const t of targets.filter(t=>t.required))if(!safe(t,viewport))roiViolations.push({frame,id:t.id});
  if(actual.cut)cuts.push(frame);
  if(frame>=216)faceSizes.push(targets.find(t=>t.id==='face').screen.height/viewport.height);
  if(frame>=144&&frame<216)handSizes.push(targets.find(t=>t.id==='right-hand').screen.height/viewport.height);
  if(frame>0&&!actual.cut){const old=records[frame-1].actual.pose,h=(old.height+pose.height)/2,v={x:(pose.cx-old.cx)*24/h,y:(pose.cy-old.cy)*24/h,z:Math.log(pose.height/old.height)*24};stats.panSpeed=Math.max(stats.panSpeed,Math.hypot(v.x,v.y));stats.zoomSpeed=Math.max(stats.zoomSpeed,Math.abs(v.z));if(velocity){stats.panAcceleration=Math.max(stats.panAcceleration,Math.hypot(v.x-velocity.x,v.y-velocity.y)*24);stats.zoomAcceleration=Math.max(stats.zoomAcceleration,Math.abs(v.z-velocity.z)*24);}velocity=v;}else velocity=null;
  if(mode==='v3'){
   assert.equal(actual.intent,frame<72?'follow':frame<144?'reveal':frame<216?'locked-insert':'reaction-cut');
   assert.equal(actual.mode,frame<72?'follow':frame<144?'reveal':'locked');
   assert.equal(actual.cut,[144,216].includes(frame));
   for(const t of targets.filter(t=>t.required)){const q=observed.targets.find(x=>x.id===t.id);assert.ok(q?.required&&q.inSafe,'planned required target not recorded');same(q.box,t.box);same(q.screen,t.screen);}
  }
 }
 const hold=records.findIndex(r=>r.actual.pose.cx!==records[0].actual.pose.cx||r.actual.pose.cy!==records[0].actual.pose.cy||r.actual.pose.height!==records[0].actual.pose.height);
 if(mode==='v3'){
  assert.deepEqual(roiViolations,[]);assert.ok(hold>0);assert.ok(doorVisible[0]>=72);for(let f=137;f<144;f++)assert.ok(doorSafe.includes(f));
  for(const [a,b] of [[144,215],[216,287]])for(let f=a;f<=b;f++)same(records[f].actual.pose,records[a].actual.pose);
  const lim={panSpeed:1.25,panAcceleration:3,zoomSpeed:.65,zoomAcceleration:1.8};for(const k of Object.keys(lim))assert.ok(stats[k]<=lim[k]+1e-6,k);
 }
 const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
 fs.writeFileSync(output,JSON.stringify({mode,example,frames:288,shuffledPixelParity:true,browser:browser.version(),firstDoorVisible:doorVisible[0]??null,firstDoorSafe:doorSafe[0]??null,roiViolations,holdFrames:hold,cuts,motion:stats,meanFaceHeightReaction:mean(faceSizes),meanHandHeightInsert:mean(handSizes),records},null,2)+'\n');
 console.log('Actual-player audit PASS',mode,example,'288 + 288 frames, full-resolution pixel SHA-256');
}finally{if(browser)await browser.close();await new Promise(ok=>server.close(ok));}
