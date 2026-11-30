// Infinite IQ: reusable, original native 2D sets and physical prop geometry.
import {E,rr,seg,circle,poly,linGrad,ring,mood} from '/engine/core.js';
import {POSES} from '/engine/rig2d.js';
import {handContact} from '/engine/acting-v1.js';
import {createCameraPlan,sampleCamera,cameraLayer} from '/engine/camera-v2.js';
import {drawClippedWindow} from '/engine/location-library.js';
import {drawHero,CAST,HERO} from '../cast.js';
export const WORLD={x:-300,y:-180,width:2040,height:2700};
const PI=Math.PI,TAU=2*PI;
export const cl=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
export const smooth=v=>{const u=cl(v);return u*u*(3-2*u);};
export const mix=(a,b,u)=>a+(b-a)*u;
export const point=(a,b,u)=>[mix(a[0],b[0],u),mix(a[1],b[1],u)];
export const copy=p=>Object.fromEntries(Object.entries(p).map(([k,v])=>[k,[...v]]));
export const HOME_HERO={x:350,y:1710,s:4.8,facing:1};
export const SISTER={x:1090,y:1605,s:3.6,facing:-1,id:'little-sister'};
export const CHESS_HERO={x:417,y:1710,s:4.8,facing:1};
export const MASTER={x:1080,y:1710,s:4.6,facing:-1,id:'grandmaster'};
export const TABLE={left:350,right:1090,back:1110,front:1190};
export const ENV_LEFT=[600,1150],ENV_RIGHT=[790,1150];
export function box(g,x,y,w,h,c,r=0){g.fillStyle=c;if(r){rr(g,x,y,w,h,r);g.fill();}else g.fillRect(x,y,w,h);}
function gradient(g,x,y,w,h,a,b){box(g,x,y,w,h,linGrad(g,x,y,x,y+h,[a,b]));}
function ellipse(g,x,y,rx,ry,c){g.fillStyle=c;g.beginPath();g.ellipse(x,y,rx,ry,0,0,TAU);g.fill();}
export function plan(duration,from,to=null){return createCameraPlan({world:WORLD,duration,mode:to?'dolly':'locked',from,...(to?{to}:{}),fit:false,safeArea:{left:.06,right:.10,top:.16,bottom:.12}});}
export function view(g,cam,t,draw){box(g,0,0,E.W,E.H,'#25313b');cameraLayer(g,sampleCamera(cam,t,{width:E.W,height:E.H}),1,draw);}
function seatScale(a){return a.s*(a.id?CAST.supporting[a.id].scale:1);}
export function sit(a,pose=POSES.sit){return {...a,pose:copy(pose),scale:seatScale(a)};}
export function reach(a,k,target){
 const contact=handContact(a.pose,{x:a.x,y:a.y,facing:a.facing,scale:a.scale},target,{side:k});
 return {...a,pose:contact.pose};
}
export function person(g,a,t,opt={}){
 const options={x:a.x,y:a.y,s:a.s,facing:a.facing,pose:a.pose,t,breathing:false,shadow:false,expression:'neutral',light:'home',...opt};
 return a.id?CAST.draw(g,a.id,options):drawHero(g,options);
}
function chair(g,a,{child=false,cool=false}={}){
 const s=seatScale(a),x=a.x,seat=a.y-72*s,dir=a.facing;
 const main=cool?'#516879':'#79564b',hi=cool?'#8fa5ad':'#bc8c68',dark=cool?'#344a58':'#563e3c';
 const floor=1710;
 ellipse(g,x,floor+7,110,19,'rgba(47,34,31,.20)');
 const back=x-105*dir;
 seg(g,[[back,seat-275],[back,seat+3]],28,dark);
 box(g,back-22,seat-270,44,214,main,12);
 box(g,back-18,seat-261,36,188,hi,8);
 // The seat is beneath the native seated hip, never floating.
 box(g,x-111,seat+1,222,34,dark,9);box(g,x-110,seat-7,220,19,hi,8);
 for(const dx of [-77,77])seg(g,[[x+dx,seat+23],[x+dx*.91,floor]],19,main);
 if(child){box(g,x-190,a.y,230,23,dark,5);for(const dx of [-165,20])box(g,x+dx,a.y+14,20,floor-a.y-14,main,3);}
}
function background(g,cool){
 const wall0=cool?'#c2d5dd':'#e5c6a5',wall1=cool?'#829faa':'#b88f74',base=cool?'#637c8d':'#92654f';
 gradient(g,-300,-180,2040,1890,wall0,wall1);
 box(g,-300,1450,2040,260,base);
 for(let x=-160;x<1750;x+=245){box(g,x,1465,10,224,cool?'#5b7785':'#a2785d');}
 box(g,-300,1440,2040,20,cool?'#a9bbc1':'#d2a786');
 gradient(g,-300,1710,2040,810,cool?'#8c9a9b':'#99725a',cool?'#4d6270':'#59443f');
 for(let i=-5;i<12;i++){const x=i*202;seg(g,[[x,1710],[x+((x-720)*.33),2520]],4,cool?'#73868a':'#85624f');}
 for(const y of [1850,2055,2315])seg(g,[[-300,y],[1740,y]],5,cool?'#6d8289':'#785949');
 box(g,-300,1700,2040,17,cool?'#b7c8c6':'#d0ab85');
}
export function homeBackground(g){
 background(g,false);
 // The window is an actual clipped opening with a fixed sill and curtains.
 drawClippedWindow(g,770,225,425,520,mood('interiorWarm'),{city:true,seed:17});
 box(g,747,740,472,28,'#a37459',7);
 box(g,749,200,466,16,'#795850',7);
 for(const x of [748,1135]){
  poly(g,[[x,217],[x+80,217],[x+65,721],[x-5,730]],'#b77c64');
  seg(g,[[x+19,237],[x+15,675]],6,'#d4a68c');
 }
 // Small framed illustration and warm sideboard anchor the domestic setting.
 box(g,154,420,199,235,'#805e54',8);box(g,166,432,175,211,'#e6d6bb',3);
 circle(g,287,483,25,'#d7a467');poly(g,[[177,604],[229,522],[272,579],[298,548],[332,604]],'#9baf98');
 box(g,1226,960,260,470,'#90694f',10);box(g,1212,938,287,34,'#c6a17c',8);
 for(let i=0;i<2;i++){box(g,1240,988+i*185,233,164,'#a77e5d',6);box(g,1330,1006+i*185,50,10,'#5e4b43',5);}
 box(g,1290,856,85,80,'#738b75',10);for(let i=0;i<5;i++){const x=1330+(i-2)*23;seg(g,[[1330,867],[x,791-i%2*19]],5,'#657b5d');ellipse(g,x,790-i%2*19,16,35,'#82966d');}
}
export function chessBackground(g){
 background(g,true);
 for(const x of [-45,430,905,1380]){
  box(g,x,190,385,626,'#567484',6);box(g,x+13,203,359,600,'#d4e4e6',2);
  gradient(g,x+20,210,345,586,'#dce8ed','#9abfc8');
  for(let i=0;i<4;i++){const w=75,h=105+(i*69%155);box(g,x+27+i*83,790-h,w,h,'#9aafb4');}
  seg(g,[[x+193,210],[x+193,796]],12,'#8ba9b6');seg(g,[[x+20,503],[x+365,503]],10,'#8ba9b6');
 }
 box(g,-300,817,2040,27,'#d5e1dc');
 // A tournament hall: muted wall panels and distant tables, no fake scoreboard.
 for(const x of [-240,1420]){
  box(g,x,1087,312,26,'#506a78',5);box(g,x+20,1113,22,290,'#49616e');box(g,x+267,1113,22,290,'#49616e');
 }
}
function table(g,cool=false){
 const dark=cool?'#415968':'#715047',wood=cool?'#738c98':'#b78660',light=cool?'#9ab0b8':'#d8af84';
 for(const x of [410,1025]){
  ellipse(g,x,1711,76,14,'rgba(31,31,33,.23)');poly(g,[[x-24,1190],[x+25,1190],[x+12,1710],[x-28,1710]],dark);
 }
 poly(g,[[443,1110],[998,1110],[1090,1190],[350,1190]],wood);
 poly(g,[[443,1110],[998,1110],[1008,1121],[433,1121]],light);
 for(const u of [.25,.62]){const y=mix(1115,1188,u),x0=mix(443,350,u),x1=mix(998,1090,u);seg(g,[[x0+5,y],[x1-5,y]],3,cool?'#819aa3':'#bf926c');}
 box(g,350,1190,740,46,dark,5);box(g,353,1190,734,12,light,3);
}
function lamp(g){
 // The shade, stem and base occupy one constant back-left tabletop mark.
 const x=520,y=1117;
 const light=g.createRadialGradient(x,736,15,x,736,470);
 light.addColorStop(0,'rgba(255,222,145,.31)');light.addColorStop(1,'rgba(255,222,145,0)');
 g.fillStyle=light;g.fillRect(x-470,266,940,940);
 ellipse(g,x,y+2,61,15,'#946b51');ellipse(g,x,y-5,58,13,'#b29a70');
 box(g,x-6,728,12,390,'#7b7869',5);
 poly(g,[[x-60,603],[x+60,603],[x+106,746],[x-106,746]],'#eac78c');
 poly(g,[[x-60,603],[x-25,603],[x-40,746],[x-106,746]],'#d5aa70');
 ellipse(g,x,746,106,13,'#c5a571');ellipse(g,x,744,86,9,'#ffe6a8');
}
export function homeBase(g){homeBackground(g);chair(g,HOME_HERO);chair(g,SISTER,{child:true});table(g);lamp(g);}
export function chessBase(g){chessBackground(g);chair(g,CHESS_HERO,{cool:true});chair(g,MASTER,{cool:true});table(g,true);}
export function foreground(g,cool=false){box(g,350,1201,740,35,cool?'#415968':'#715047',5);}
export function envelope(g,x,y,angle=0,{standing=false,open=false,w=148,h=88}={}){
 g.save();g.translate(x,y);g.rotate(angle);
 if(!standing)ellipse(g,0,h*.42,w*.56,12,'rgba(68,48,43,.19)');
 box(g,-w/2,-h/2,w,h,'#c5a988',5);
 box(g,-w/2+2,-h/2+2,w-4,h-5,'#f5e9d0',4);
 seg(g,[[-w/2+6,h/2-5],[0,-h*.02],[w/2-6,h/2-5]],2.5,'#d8c4a3');
 if(!open){poly(g,[[-w/2+3,-h/2+3],[w/2-3,-h/2+3],[0,h*.14]],'#efe1c7');seg(g,[[-w/2+4,-h/2+4],[0,h*.14],[w/2-4,-h/2+4]],2.5,'#c6ad8f');}
 g.restore();
}
function boardPoint(rank,file){
 const u=rank/8,v=file/8;
 const x0=mix(462,437,v),x1=mix(965,990,v);
 return [mix(x0,x1,u),mix(1100,1181,v)];
}
export const square=(rank,file)=>boardPoint(rank-.5,8-(file-.5));
function squarePoly(g,rank,file,c){poly(g,[boardPoint(rank,file),boardPoint(rank+1,file),boardPoint(rank+1,file+1),boardPoint(rank,file+1)],c);}
export function piece(g,kind,x,y,white=true,scale=1){
 g.save();g.translate(x,y);g.scale(scale,scale);
 const c=white?'#f4e6c6':'#253745',edge=white?'#c5ad8e':'#607b8a';
 ellipse(g,1,2,21,6,'rgba(19,28,35,.30)');
 ellipse(g,0,-5,20,7,edge);box(g,-17,-17,34,12,c,4);ellipse(g,0,-17,17,5,c);
 poly(g,[[-12,-19],[12,-19],[7,-40],[-7,-40]],c);ellipse(g,0,-42,15,5,edge);
 if(kind==='queen'){
  poly(g,[[-15,-43],[-18,-64],[-7,-54],[0,-70],[7,-54],[18,-64],[15,-43]],c);
  for(const [a,b] of [[-18,-64],[0,-70],[18,-64]])circle(g,a,b,4.5,c);
 }else{
  box(g,-11,-59,22,17,c,4);box(g,-4,-79,8,24,c,2);box(g,-13,-72,26,8,c,2);
 }
 g.restore();
}
export function chessboard(g,{queenRank=6,queenAt=null,drawQueen=true,clockStopped=false}={}){
 poly(g,[[454,1096],[972,1096],[999,1187],[427,1187]],'#334752');
 for(let r=0;r<8;r++)for(let f=0;f<8;f++)squarePoly(g,r,f,(r+f)%2?'#77969e':'#e4dcca');
 const wk=square(6,6),bk=square(8,8);
 piece(g,'king',wk[0],wk[1],true,.86);piece(g,'king',bk[0],bk[1],false,.86);
 const q=queenAt??square(queenRank,7);if(drawQueen)piece(g,'queen',q[0],q[1],true,1);
 // Chess clock: two faces and a single state change after mate.
 box(g,698,1047,110,52,'#405560',6);box(g,705,1053,46,32,'#c7d1ba',4);box(g,755,1053,46,32,'#c7d1ba',4);
 for(const x of [728,778]){circle(g,x,1069,11,'#a0b2ad');seg(g,[[x,1069],[x+4,1062]],2,'#445760');}
 box(g,710,1042,27,6,clockStopped?'#7b8991':'#c1ac79',2);box(g,769,1042,27,6,'#7b8991',2);
 return q;
}
export function potatoArt(g,x,y,w,h){
 // The same flat illustration is used for the plain reveal and the payoff.
 box(g,x,y,w,h,'#e7ddc9',9);
 ellipse(g,x+w*.50,y+h*.83,w*.29,12,'#b8ac95');
 const cx=x+w*.5,cy=y+h*.51,rx=w*.30,ry=h*.31;
 g.fillStyle='#bd905b';g.beginPath();g.moveTo(cx-rx*.82,cy-ry*.55);
 g.bezierCurveTo(cx-rx*1.19,cy-ry*1.05,cx+rx*.68,cy-ry*1.21,cx+rx*.88,cy-ry*.55);
 g.bezierCurveTo(cx+rx*1.37,cy+ry*.23,cx+rx*.45,cy+ry*1.04,cx-rx*.22,cy+ry*.88);
 g.bezierCurveTo(cx-rx*.88,cy+ry*.86,cx-rx*1.06,cy+ry*.31,cx-rx*.82,cy-ry*.55);g.fill();
 ellipse(g,cx-rx*.33,cy-ry*.37,rx*.24,ry*.23,'#d6ad73');
 for(const [a,b,r] of [[-.43,.08,3],[.31,-.32,4],[.38,.45,3],[-.12,-.5,2.8],[-.34,.48,3.1]])circle(g,cx+a*rx,cy+b*ry,r,'#90663f');
 // Hero's exact recognizable blue scarf, drawn on the lower potato.
 const sy=y+h*.70;
 poly(g,[[cx-11,sy],[cx+6,sy+3],[cx-3,sy+44],[cx-21,sy+36]],HERO.scarfShade);
 poly(g,[[cx+2,sy],[cx+20,sy+3],[cx+27,sy+37],[cx+13,sy+33]],HERO.scarf);
 box(g,cx-rx*.88,sy-3,rx*1.78,17,HERO.scarf,5);seg(g,[[cx-rx*.70,sy+1],[cx+rx*.65,sy+1]],3,HERO.scarfLight);
}
export const CARD={cx:650,w:176,h:245,mouth:1120,sleeveW:208,sleeveH:119};
// At t=1.09 (global 32.84s), the scarf's upper edge reaches the sleeve mouth.
export function cardTop(t){return t<1.09?1000-43.1*smooth((t-.70)/.39):956.9-81.9*smooth((t-1.09)/.50);}
export function sleeve(g,top){
 const {cx,w,h,mouth,sleeveW,sleeveH}=CARD,x=cx-w/2;
 // The illustration's scarf is hidden by actual sleeve occlusion, not recolored.
 g.save();g.beginPath();g.rect(cx-sleeveW/2-5,top-5,sleeveW+10,mouth-top+5);g.clip();
 box(g,x,top,w,h,'#faf2dc',7);
 potatoArt(g,x+10,top+10,w-20,h-22);
 g.restore();
 box(g,cx-sleeveW/2,mouth,sleeveW,sleeveH,'#c3a782',6);
 box(g,cx-sleeveW/2+3,mouth+3,sleeveW-6,sleeveH-7,'#f0e3c9',4);
 seg(g,[[cx-sleeveW/2+8,mouth+9],[cx,mouth+45],[cx+sleeveW/2-8,mouth+9]],3,'#c8af8d');
}
