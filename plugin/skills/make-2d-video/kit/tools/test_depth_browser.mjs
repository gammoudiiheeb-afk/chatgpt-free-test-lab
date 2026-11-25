import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { chromium } from 'playwright';

const server=http.createServer(async (req,res)=>{
 const url=req.url;
 if(url==='/'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><title>Depth evidence</title>');}
 if(!/^\/engine\/[a-z0-9-]+\.js$/.test(url)){res.writeHead(404);return res.end();}
 try{
  const body=await readFile(new URL('..'+url,import.meta.url));
  res.setHeader('Content-Type','text/javascript');res.end(body);
 }catch{res.writeHead(404);res.end();}
});
await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
let browser;
try{
 const channel=process.env.AITRENDS_BROWSER_CHANNEL??'chrome';
 browser=await chromium.launch({chromiumSandbox:true,
  ...(process.env.AITRENDS_CHROMIUM?{executablePath:process.env.AITRENDS_CHROMIUM}:{channel})});
 const page=await browser.newPage();
 await page.goto('http://127.0.0.1:'+server.address().port+'/');
 const evidence=await page.evaluate(async ()=>{
  const {compileSet,drawSet}=await import('/engine/procedural-set.js');
  const {createCameraPlan,cameraLayer,sampleCamera,worldToScreen}=await import('/engine/camera-v2.js');
  const out=[];
  for(const [width,height] of [[1280,720],[720,1280]]){
   const g=Object.assign(document.createElement('canvas'),{width,height}).getContext('2d');
   const light={sky:'#223344',wall:'#223344',floor:'#112233',floorDark:'#112233',horizon:'#445566',glow:'#eeeeaa'};
   const mat=body=>({body,edge:'#ffffff',shade:'#333333'});
   const world={x:-240,y:-200,w:640,h:600};
   const set=compileSet({world,floor:170,light,materials:{gold:mat('#f0aa00'),pink:mat('#e83873')},objects:[
    {id:'lens',kind:'vessel',material:'gold',x:66,y:65,w:35,h:20,depth:12},
    {id:'parcel',kind:'panel',material:'pink',x:96,y:104,w:45,h:25,depth:11}
   ]});
   const cam=sampleCamera(createCameraPlan({world:{x:world.x,y:world.y,width:world.w,height:world.h},
    duration:3,height:260,mode:'locked',from:{x:110,y:100}}),0,{width,height});
   const px=(x,y)=>{const p=worldToScreen(cam,{x,y});return [...g.getImageData(Math.round(p.x),Math.round(p.y),1,1).data];};
   for(const item of [
    {id:'lens',center:[85,76],edge:[71,76],left:[53,65],color:[240,170,0,255]},
    {id:'parcel',center:[115,115],edge:[134,115],left:[83,104],color:[232,56,115,255]}
   ]){
    const paint=(x,depth)=>{g.clearRect(0,0,width,height);cameraLayer(g,cam,1,c=>drawSet(c,set,{actors:[{
     depth,layer:10,paint:n=>{n.fillStyle='#267fea';n.fillRect(x,item.left[1]-4,26,34);}
    }]}));return {center:px(...item.center),edge:px(...item.edge)};};
    const before=paint(item.left[0]-50,20),overlap=paint(item.center[0]-10,20),
     after=paint(item.left[0]+110,20),reversed=paint(item.center[0]-10,1);
    out.push({width,height,object:item.id,before,overlap,after,reversed,prop:item.color,actor:[38,127,234,255]});
   }
  }
  return out;
 });
 for(const row of evidence){
  const valid=r=>JSON.stringify(r)===JSON.stringify({center:row.actor,edge:row.prop});
  for(const phase of ['before','after','reversed']) assert.deepEqual(row[phase],{center:row.prop,edge:row.prop},row.object+' '+phase);
  assert.ok(valid(row.overlap),row.object+' should be covered only inside actor silhouette');
  assert.ok(!valid(row.reversed),row.object+' reversed-depth negative control was not rejected');
 }
 assert.equal(evidence.length,4);
 console.log(JSON.stringify({status:'PASS',cases:evidence},null,2));
}finally{try{await browser?.close();}finally{await new Promise(ok=>server.close(ok));}}
