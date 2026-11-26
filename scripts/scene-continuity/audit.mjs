// Actual original-player audit. Fresh browser pages, same pixels after shuffled seek.
// Draw-call evidence is recorded separately; no labels or debug overlays in video.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {createRequire} from 'node:module';
const [kitArg,example,output]=process.argv.slice(2),kit=path.resolve(kitArg);
assert.ok(['recurring-cast','recurring-cast-portrait'].includes(example));
const project=path.join(kit,'examples',example),{chromium}=createRequire(path.join(kit,'package.json'))('playwright');
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
 try{const url=new URL(req.url,'http://127.0.0.1');if(req.method!=='GET')throw Error('method');
  if(url.pathname==='/__manifest'){res.setHeader('Content-Type','application/json');return res.end('["/project/scenes/cast.js"]');}
  const proj=url.pathname.startsWith('/project/'),base=proj?project:kit,rel=decodeURIComponent(proj?url.pathname.slice(9):url.pathname.slice(1));
  const allowed=proj?['config.json','story/shots.json','scenes/cast.js'].includes(rel):rel==='player.html'||rel.startsWith('engine/')||rel.startsWith('node_modules/@fontsource/');
  const file=path.resolve(base,rel);if(!allowed||!file.startsWith(base+path.sep)||!fs.statSync(file).isFile())throw Error('unavailable');
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res);
 }catch{res.writeHead(404);res.end();}
});
await new Promise((ok,err)=>{server.once('error',err);server.listen(0,'127.0.0.1',ok);});
const equal=(a,b,msg)=>assert.deepEqual(a,b,msg),near=(a,b,msg)=>assert.ok(Math.abs(a-b)<1e-6,msg);
const ids=['continuity_approach','continuity_open','continuity_pickup','continuity_hold'];
const intents=['follow','reveal','locked-insert','reaction-cut'];
const mode=['follow','reveal','locked','locked'];
const stableHero=h=>({id:h.id,x:h.x,y:h.y,s:h.s,facing:h.facing,head:h.head,rightHand:h.rightHand,leftHand:h.leftHand,pose:h.pose});
let browser;
try{
 browser=await chromium.launch({channel:process.env.AITRENDS_BROWSER_CHANNEL||'chrome',chromiumSandbox:true,args:['--ignore-gpu-blocklist','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--use-angle=swiftshader']});
 const order=Array.from({length:288},(_,i)=>i),shuffled=order.map(i=>(i*173+17)%288);assert.equal(new Set(shuffled).size,288);
 const passes=[];
 for(const sequence of [order,shuffled]){
  const page=await browser.newPage({viewport:{width:640,height:360}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/player.html');
  await page.waitForFunction('window.READY===true || !!window.BOOT_ERROR',null,{timeout:120000});assert.equal(await page.evaluate('window.BOOT_ERROR||null'),null);
  const [width,height]=await page.evaluate('window.OUT');await page.setViewportSize({width,height});equal([width,height],example==='recurring-cast'?[1280,720]:[720,1280]);assert.equal(await page.evaluate('window.TOTAL_FRAMES'),288);
  const result=await page.evaluate(async seq=>{
   window.__CONTINUITY_AUDIT=true;const canvas=document.getElementById('main'),ctx=canvas.getContext('2d'),rows=[];
   for(const frame of seq){
    window.renderFrame(frame);if(window.ERRORS.length)throw Error(window.ERRORS.join('; '));
    const actual=window.__CONTINUITY_AUDIT_RESULT,qc=window.GET_VISUAL_QC_FRAME();
    if(!actual||actual.frame!==frame||qc.cameras.length!==1||qc.cameraExpected.length!==1)throw Error('Missing actual camera evidence '+frame);
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',pixels)),v=>v.toString(16).padStart(2,'0')).join('');
    rows.push({frame,hash,actual,qc});
   }return rows;
  },sequence);
  equal(errors,[]);passes.push(result.sort((a,b)=>a.frame-b.frame));await page.close();
 }
 equal(passes[0],passes[1],'pixel, world state or applied camera differs after shuffled render');
 const rows=passes[0],cuts=[];let heldFrames=0,maxGripError=0;const motion={panSpeed:0,panAcceleration:0,zoomSpeed:0,zoomAcceleration:0};let velocity=null;
 for(const row of rows){
  const {frame:f,actual:a,qc}=row,{state:s,painted:p,camera:c}=a,o=s.objects,h=s.actors.commuter,n=Math.floor(f/72),q=qc.cameras[0];
  assert.equal(a.shot,ids[n]);assert.equal(q.shot_id,a.shot);equal(qc.cameraExpected,[a.shot]);assert.equal(c.intent,intents[n]);assert.equal(c.mode,mode[n]);assert.equal(c.cut,[144,216].includes(f));
  for(const k of ['cx','cy','height','mode'])assert.equal(q[k],c[k]);assert.ok(!q.issues.some(i=>i.severity==='error'));
  for(const r of q.targets.filter(t=>t.required)){assert.ok(r.inSafe,'required ROI cropped');const actual=a.targets.find(t=>t.id===r.id);equal(r.box,actual.box);equal(r.screen,actual.screen);}
  equal(p.hero.id,'commuter');equal(p.hero.pose,h.options.pose);equal(p.hero.head,h.geometry.head);equal(p.hero.rightHand,h.sockets['right-hand']);equal(p.hero.leftHand,h.sockets['left-hand']);near(p.hero.x,h.options.x);near(p.hero.y,h.options.y);
  equal(p.set.table,o.table);equal(p.set.pillar,o.pillar);equal(o.table,rows[0].actual.state.objects.table);equal(o.pillar,rows[0].actual.state.objects.pillar);
  assert.equal(p.set.entry.x,o.entry.x);assert.equal(p.set.entry.y,o.entry.y);assert.equal(p.set.entry.open,o.entry.open);assert.equal(o.entry.x,rows[0].actual.state.objects.entry.x);assert.equal(o.entry.y,rows[0].actual.state.objects.entry.y);
  if(f>=122){assert.equal(o.entry.open,1);assert.equal(p.set.entry.leafLeft,rows[122].actual.painted.set.entry.leafLeft);}
  near(p.vessel.x,o.vessel.x);near(p.vessel.y,o.vessel.y);equal(p.vessel.attachment,o.vessel.attachment??null);
  if(f<204){equal(o.vessel,rows[0].actual.state.objects.vessel);assert.equal(p.vessel.attachment,null);}else{heldFrames++;assert.equal(p.vessel.attachment.actor,'commuter');assert.equal(p.vessel.attachment.socket,'right-hand');const err=Math.hypot(p.vessel.x-p.hero.rightHand.x-18,p.vessel.y-p.hero.rightHand.y);maxGripError=Math.max(maxGripError,err);assert.ok(err<1e-6,'vessel slipped from wrist');}
  if(c.cut){cuts.push(f);const prev=rows[f-1].actual;equal(prev.state.objects,s.objects,'object state reset at cut');equal(prev.state.controls,s.controls,'actor controls reset at cut');equal(stableHero(prev.painted.hero),stableHero(p.hero),'rig pose/position reset at cut');equal(prev.painted.set,p.set,'decor reset at cut');equal(prev.painted.vessel,p.vessel,'held prop reset at cut');assert.ok(Math.abs(c.cx-prev.camera.cx)+Math.abs(c.cy-prev.camera.cy)+Math.abs(c.height-prev.camera.height)>1);assert.notEqual(row.hash,rows[f-1].hash);velocity=null;}
  else if(f>0){const prev=rows[f-1].actual.camera,H=(prev.height+c.height)/2,v={x:(c.cx-prev.cx)*24/H,y:(c.cy-prev.cy)*24/H,z:Math.log(c.height/prev.height)*24};motion.panSpeed=Math.max(motion.panSpeed,Math.hypot(v.x,v.y));motion.zoomSpeed=Math.max(motion.zoomSpeed,Math.abs(v.z));if(velocity){motion.panAcceleration=Math.max(motion.panAcceleration,Math.hypot(v.x-velocity.x,v.y-velocity.y)*24);motion.zoomAcceleration=Math.max(motion.zoomAcceleration,Math.abs(v.z-velocity.z)*24);}velocity=v;}
 }
 equal(cuts,[144,216]);assert.equal(heldFrames,84);equal(rows[203].actual.painted.vessel.x,rows[204].actual.painted.vessel.x);equal(rows[203].actual.painted.vessel.y,rows[204].actual.painted.vessel.y);
 const limits={panSpeed:1.25,panAcceleration:3,zoomSpeed:.65,zoomAcceleration:1.8};for(const k of Object.keys(limits))assert.ok(motion[k]<=limits[k]+1e-6,k);
 const boundaries=[71,72,121,122,143,144,203,204,215,216,287].map(f=>{const a=rows[f].actual;return {frame:f,time:f/24,shot:a.shot,doorOpen:a.painted.set.entry.open,heroX:a.painted.hero.x,heroY:a.painted.hero.y,cup:a.painted.vessel,camera:a.camera,pixelHash:rows[f].hash};});
 fs.writeFileSync(output,JSON.stringify({status:'PASS',example,frames:288,shuffledPixelParity:true,actualCameraFrames:288,heldFrames,maxGripError,cuts,motion,browser:browser.version(),boundaries,records:rows},null,2)+'\n');console.log('Actual-player continuity PASS',example,'288 + 288 full-resolution frames, four shot IDs; cuts [144,216]');
}finally{if(browser)await browser.close();await new Promise(ok=>server.close(ok));}
