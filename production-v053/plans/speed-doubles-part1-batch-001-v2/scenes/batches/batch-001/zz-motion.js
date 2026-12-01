// Project-owned native 2D motion; batch scope only, approved cast and captions unchanged.
import {E,registerShot,circle,ring,seg,poly,rr,text,alpha,lerp,linGrad} from '/engine/core.js';
import {drawHero,HERO} from '../../cast.js';
import {POSES,blendPose} from '/engine/rig2d.js';
import {createCameraPlan,sampleCamera,cameraLayer} from '/engine/camera-v2.js';
const C={ink:'#18212e',navy:'#22384b',deep:'#344b60',cyan:'#71e6ef',gold:'#ffc65c',cream:'#f9edcf',teal:'#4f8e9f',road:'#405466',wood:'#ac7b58'};
const WORLD={x:-2400,y:-1400,width:9500,height:3400},G=755,S=2.15,ORIGIN={x:950,y:440};
const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x);},mod=x=>((x%1)+1)%1;
const r=(g,x,y,w,h,c,rad=0)=>{g.fillStyle=c;if(rad){rr(g,x,y,w,h,rad);g.fill();}else g.fillRect(x,y,w,h);};
const oval=(g,x,y,a,b,c)=>{g.fillStyle=c;g.beginPath();g.ellipse(x,y,a,b,0,0,Math.PI*2);g.fill();};
const txt=(g,s,x,y,size,color=C.cream,o={})=>text(g,s,x,y,{size,color,font:'Nunito',weight:900,...o});
const sky=(g,a,b)=>r(g,0,0,E.W,E.H,linGrad(g,0,0,0,E.H,[a,b]));
function cam(t,d,spec){return sampleCamera(createCameraPlan({world:WORLD,duration:d,safeArea:{left:.06,right:.06,top:.05,bottom:.15},...spec}),t,{width:E.W,height:E.H});}
const L=(g,c,dep,fn)=>cameraLayer(g,c,dep,fn,{origin:ORIGIN});
const roi=(id,x,y,w,h)=>({id,box:{x,y,width:w,height:h}});
const bb=(x,y=G,s=S)=>({x:x-74*s,y:y-242*s,width:148*s,height:250*s});
function ik(a,b,l1,l2,sign=1){
 const dx=b[0]-a[0],dy=b[1]-a[1],n=Math.max(.001,Math.hypot(dx,dy)),q=Math.min(n,l1+l2-.01);
 const th=Math.atan2(dy,dx)-sign*Math.acos(Math.max(-1,Math.min(1,(l1*l1+q*q-l2*l2)/(2*l1*q))));
 return [a[0]+Math.cos(th)*l1,a[1]+Math.sin(th)*l1];
}
// All endpoints are clamped before IK, keeping both limb segment lengths constant.
function limb(a,b,l1,l2,sign=-1){
 const dx=b[0]-a[0],dy=b[1]-a[1],n=Math.hypot(dx,dy);
 const d=Math.max(Math.abs(l1-l2)+.1,Math.min(n,l1+l2-.2));
 const q=n>.001?[a[0]+dx*d/n,a[1]+dy*d/n]:[a[0],a[1]+d];
 const joint=ik(a,q,l1,l2,sign);
 if(Math.abs(Math.hypot(joint[0]-a[0],joint[1]-a[1])-l1)>.02 || Math.abs(Math.hypot(q[0]-joint[0],q[1]-joint[1])-l2)>.02)throw Error('Fixed limb length failed');
 return [joint,q];
}
function arm(p,side,target,sign=-1){
 const [elbow,wrist]=limb(p.sh,target,40,40,sign);
 p['e'+side]=elbow;p['h'+side]=wrist;
}
function leg(p,side,target){
 const [knee,foot]=limb(p.hip,target,52,52,1);
 p['k'+side]=knee;p['f'+side]=foot;
}
// Plant feet relative to world distance in stance; smoothly lift and recover.
// Reciprocal modest arm swing, elbows consistently behind the wrists.
function gait(distance,s=S,cycleWorld=254){
 const q=distance/cycleWorld,ph=mod(q),d=cycleWorld/s,duty=.50;
 const hy=-91-2.5*Math.cos(4*Math.PI*ph),hip=[0,hy],sh=[13,hy-74],head=[17,hy-108];
 const foot=p=>{const z=mod(p);if(z<duty)return [d*(duty/2-z),0];const k=(z-duty)/(1-duty);return [lerp(-d*duty/2,d*duty/2,smooth(k)),-30*Math.sin(Math.PI*k)];};
 const p={hip,sh,head};
 const wrist=phase=>{const a=2*Math.PI*phase;return [sh[0]+16+22*Math.sin(a),sh[1]+38+7*Math.cos(a)];};
 leg(p,'F',foot(q));leg(p,'B',foot(q+.5));
 arm(p,'F',wrist(q+.5),-1);arm(p,'B',wrist(q),-1);
 return p;
}
function runHero(g,x,y,t,dist,{s=S,power=.5,expression='determined',ghost=false}={}){
 const p=gait(dist,s),sx=x+p.sh[0]*s,sy=y+p.sh[1]*s,len=(23+power*30)*s,w=Math.sin(t*12)*8*s;
 if(!ghost){poly(g,[[sx-10*s,sy],[sx-30*s,sy+8*s],[sx-len,sy+21*s+w],[sx-len+8*s,sy+32*s+w],[sx-24*s,sy+20*s],[sx,sy+12*s]],HERO.scarfShade);seg(g,[[sx-8*s,sy+6*s],[sx-28*s,sy+13*s],[sx-len+10*s,sy+24*s+w]],3*s,HERO.scarf);}
 return drawHero(g,{x,y,s,t,pose:p,breathing:false,expression,shadow:!ghost,alpha:ghost?.12:1});
}
function skyline(g){
 for(let j=-12;j<28;j++){const x=j*305+((j*j*37)%80),h=175+((j*j*37+91)%290);
 r(g,x,425-h,246,h+55,j%3===0?'#7599aa':'#92b0ba',5);
 if(j%4===0){r(g,x+36,407-h,121,31,'#6a8d9f');r(g,x+96,360-h,8,48,'#68899a');}
 for(let row=0;row<Math.floor(h/55);row++)for(let col=0;col<4;col++)r(g,x+23+col*53,450-h+row*55,27,24,alpha('#e7d2a6',.42),2);}
}
function storefronts(g){
 const cols=['#64828f','#8b9d98','#738895','#9ca6a3','#7a8e97'];
 for(let j=-7;j<15;j++){
 const x=j*680,top=135+(Math.abs(j)%3)*65,p=cols[(j%5+5)%5];
 r(g,x,top,610,650-top,p,6);r(g,x+9,top+12,592,22,'#4e6d7c');
 r(g,x+23,top+50,564,390,'#b6c3bd',6);
 for(let k=0;k<3;k++){const xx=x+43+k*175;r(g,xx,top+70,147,218,'#314e62',5);r(g,xx+10,top+80,127,196,'#8db1bc',3);poly(g,[[xx+15,top+85],[xx+78,top+85],[xx+133,top+200],[xx+133,top+245]],alpha('#d5e4dc',.30));seg(g,[[xx+74,top+80],[xx+74,top+276]],5,'#547482');seg(g,[[xx+10,top+175],[xx+137,top+175]],4,'#547482');}
 r(g,x+435,top+315,112,Math.max(50,710-top-315),'#314e61',4);r(g,x+447,top+328,88,90,'#7ca3ac');circle(g,x+523,top+430,7,C.gold);
 r(g,x+39,top+320,325,50,j%3===0?'#d6b36f':'#405e70',4);txt(g,['CAFE','CITY MARKET','NEWS'][Math.abs(j)%3],x+201,top+345,28,C.cream);
 if(j%3===0)for(let k=0;k<7;k++)r(g,x+40+k*47,top+366,26,20,'#e1cfb0',3);
 if(j%2===0){r(g,x+75,670,100,50,'#6e6252',3);for(let k=0;k<5;k++)oval(g,x+85+k*18,660-(k%2)*20,19,42,'#507b72');}
 r(g,x+634,460,10,285,'#3b5863');seg(g,[[x+639,462],[x+688,462]],9,'#3b5863');oval(g,x+685,467,26,10,'#e9d3a1');
 }
}
function ground(g){
 r(g,WORLD.x,640,WORLD.width,75,'#adbbb6');r(g,WORLD.x,715,WORLD.width,40,'#c9bba6');r(g,WORLD.x,G,WORLD.width,10,'#e3c9a1');r(g,WORLD.x,G+10,WORLD.width,1200,C.road);
 for(let j=-15;j<45;j++){const x=j*185;seg(g,[[x,715],[x-21,754]],2,'#9daaa5');}
 for(let j=-12;j<30;j++)r(g,j*280,938,155,13,'#e4d5ac',2);seg(g,[[WORLD.x,876],[WORLD.x+WORLD.width,876]],4,'#72818a');
}
function streaks(g,x,y,t,power){for(let i=0;i<9;i++){const u=mod(t*.9+i*.137),xx=x-140-u*(200+power*260),yy=y-42-i*42;seg(g,[[xx-60-power*105,yy],[xx,yy]],2+power*3,alpha('#c4f0f2',(.06+.15*power)*(1-u)));}}
function opening(g,t,info){
 const d=info.dur,u=clamp(t/d),path=q=>470+155*q+62*q*q,x=path(t);
 const keyframes=Array.from({length:9},(_,i)=>{const q=d*i/8;return {t:q,...bb(path(q))};});
 const c=cam(t,d,{mode:'follow',height:930,targets:[{id:'hero',keyframes}],composition:{x:.40,y:.48,lookRoom:.12,facing:1},smoothing:.16,lookAhead:.10});
 sky(g,'#78aabd','#ead0a6');circle(g,1520,150,87,alpha('#ffe1aa',.72));L(g,c,.20,skyline);L(g,c,.63,storefronts);
 L(g,c,1,g=>{ground(g);if(u>.24)for(let k=2;k>=1;k--){const q=Math.max(0,t-k*.13),xx=path(q);runHero(g,xx,G,q,xx-470,{ghost:true});}streaks(g,x,G,t,u);runHero(g,x,G,t,x-470,{power:u,expression:u<.35?'surprised':'determined'});});
 L(g,c,1.22,g=>{for(let j=-5;j<16;j++){const a=j*720+160;r(g,a,878,16,96,'#2c4452',4);oval(g,a+8,878,14,9,'#637780');}});
 const k=smooth((u-.20)/.42);g.save();g.globalAlpha=k;r(g,1420,82,360,109,alpha('#21374a',.91),16);txt(g,'SPEED',1460,113,28,C.cyan,{align:'left'});txt(g,'×'+(1+smooth(u)).toFixed(1),1595,154,63,C.gold);g.restore();
}
function aircraft(g,x,y,s){
 g.save();g.translate(x,y);g.scale(s,s);poly(g,[[-330,0],[-90,-14],[42,-89],[86,-81],[42,-18],[230,-8],[300,11],[225,26],[48,29],[100,91],[60,97],[-37,29],[-290,27]],'#263c53');poly(g,[[-300,4],[-76,-5],[49,-77],[63,-74],[20,-5],[223,1],[265,12],[-255,16]],'#5b8196');poly(g,[[134,-6],[178,-5],[216,4],[144,6]],'#bed9df');seg(g,[[-321,14],[218,14]],3,'#b2c8c9');g.restore();
}
function runway(g,t,info){
 const d=info.dur,u=clamp(t/d),path=q=>510+340*q,x=path(t);
 const keys=Array.from({length:9},(_,i)=>{const q=d*i/8;return {t:q,...bb(path(q),G,1.9)};});
 const c=cam(t,d,{mode:'follow',height:1190,targets:[{id:'runner',keyframes:keys}],composition:{x:.36,y:.57,lookRoom:.10,facing:1},smoothing:.18,lookAhead:.12});
 sky(g,'#486f8c','#e7b98c');r(g,0,430,E.W,220,linGrad(g,0,430,0,650,[alpha('#c6c9c5',.26),alpha('#8b9aa3',.7)]));
 L(g,c,.20,g=>{for(let j=-6;j<20;j++){const a=j*590;poly(g,[[a,470],[a+270,270+(Math.abs(j)%3)*35],[a+640,470]],'#7899a8');}});
 L(g,c,.50,g=>{r(g,WORLD.x,477,WORLD.width,170,'#7f9296');for(let j=-5;j<15;j++){const a=j*660;r(g,a,370,510,210,'#5b7888',4);poly(g,[[a-18,370],[a+255,290],[a+530,370]],'#38596f');for(let k=0;k<6;k++)r(g,a+35+k*72,392,52,130,'#9eb2b2',4);}const jx=900+u*1540,jy=219-64*u;for(let i=0;i<4;i++)seg(g,[[jx-480-i*80,jy+10],[jx-360-i*65,jy+10]],5,alpha('#e3dfcf',.22));aircraft(g,jx,jy,1.04);});
 L(g,c,1,g=>{r(g,WORLD.x,580,WORLD.width,175,'#a9b4ad');r(g,WORLD.x,G,WORLD.width,1000,'#495a66');for(let j=-9;j<28;j++){r(g,j*330,904,200,17,'#e0d5b3',2);r(g,j*330,670,22,13,'#f3d492',2);}seg(g,[[WORLD.x,G],[WORLD.x+WORLD.width,G]],6,'#e3d5b8');streaks(g,x,G,t,.7);runHero(g,x,G,t,x-510,{s:1.9,power:.85,expression:'awe'});});
 r(g,100,80,278,60,alpha('#263c53',.9),12);txt(g,'HYPOTHETICAL',239,110,31,C.gold);
}
function icon(g,i,x,y){
 circle(g,x,y,132,'#23394e');ring(g,x,y,127,4,'#658d9e');
 if(i===0){poly(g,[[x-88,y-26],[x,y-86],[x+88,y-26]],C.gold);r(g,x-73,y-20,146,9,C.cream);for(let j=0;j<4;j++)r(g,x-63+j*38,y-8,18,61,'#bec8bd',3);r(g,x-88,y+56,176,13,C.cream);}
 else if(i===1){poly(g,[[x-90,y-61],[x-30,y-19],[x+30,y-19],[x+90,y-61],[x+63,y+70],[x-62,y+70]],'#b16c60');circle(g,x,y-18,39,'#514758');poly(g,[[x-38,y-22],[x+38,y-22],[x+24,y-2],[x-24,y-2]],'#e9c7ac');}
 else{poly(g,[[x-104,y+55],[x+32,y-84],[x+14,y-12],[x+103,y-48],[x-26,y+97],[x-5,y+23]],C.gold);for(let j=0;j<3;j++)seg(g,[[x-70-j*9,y+65-j*28],[x-99-j*6,y+83-j*28]],4,C.cyan);}
}
function threats(g,t,info){
 const d=info.dur,u=clamp(t/d),c=cam(t,d,{mode:'dolly',height:1190,from:{x:940,y:466,height:1180},to:{x:940,y:416,height:990},targets:[roi('hero',805,350,285,390),roi('thought-row',335,80,1330,325)],fit:true});
 sky(g,'#3e6076','#a5b4af');L(g,c,.30,g=>{for(let j=-5;j<15;j++){let x=j*320;r(g,x,300+(Math.abs(j)%3)*28,260,420,alpha('#7d99a0',.33),8);}});
 L(g,c,1,g=>{r(g,WORLD.x,720,WORLD.width,1000,'#536775');seg(g,[[WORLD.x,720],[WORLD.x+WORLD.width,720]],5,'#9caca7');
 const beats=[.9,2.0,3.65],names=['GOVERNMENT','SUPERVILLAIN','LIGHT'];
 for(let i=0;i<3;i++){const x=480+i*460,k=smooth((t-beats[i])/.30),dismiss=smooth((t-beats[i]-.68)/.4);if(k<=0)continue;g.save();g.globalAlpha=k*(1-.45*dismiss);g.translate(x,220);g.scale(.78+.22*k,.78+.22*k);icon(g,i,0,0);txt(g,names[i],0,154,32,C.cream);if(dismiss>.05){g.globalAlpha*=dismiss;seg(g,[[-86,86],[86,-86]],12,'#d8786a');}g.restore();}
 const p=blendPose(POSES.think,POSES.shrug,smooth((t-d+.8)/.60));drawHero(g,{x:945,y:720,s:1.55,t,pose:p,expression:u>.78?'confused':'thinking',look:[u<.5?-.45:.38,-.4],front:true});});
}
function hall(g){
 r(g,WORLD.x,WORLD.y,WORLD.width,2155,linGrad(g,0,0,0,755,['#d3bf9f','#b4a38d']));
 r(g,WORLD.x,755,WORLD.width,1100,'#79675b');for(let i=-9;i<16;i++)seg(g,[[950+i*125,755],[950+i*360,1350]],3,alpha('#dbbda0',.25));for(let y=810;y<1400;y+=95)seg(g,[[WORLD.x,y],[WORLD.x+WORLD.width,y]],3,alpha('#392e2c',.27));
 r(g,WORLD.x,715,WORLD.width,40,'#705e50');r(g,WORLD.x,714,WORLD.width,7,'#dec5a5');
 for(let j=-4;j<5;j++){const x=-500+j*500;r(g,x,125,285,265,'#685d52',8);r(g,x+15,140,255,235,'#9bb8bd',5);poly(g,[[x+24,146],[x+95,146],[x+261,307],[x+261,354]],alpha('#f3e3c3',.44));seg(g,[[x+143,140],[x+143,375]],7,'#b9b4a3');}
 r(g,1130,105,376,650,'#60534b',8);r(g,1148,122,342,633,'#b7865d',6);r(g,1169,145,300,277,'#c49a73',8);r(g,1183,159,272,247,'#ab7e59',8);r(g,1169,473,300,259,'#956c4d',8);r(g,1183,487,272,231,'#b48961',8);seg(g,[[1490,127],[1490,749]],8,'#473e3a');r(g,1177,424,22,59,'#866f53',7);
}
function door(g,t,info){
 const d=info.dur,u=clamp(t/d),x=905+181*smooth(Math.min(1,t/.76)),hx=1196,hy=450;
 const c=cam(t,d,{mode:'reveal',height:970,from:{x:1090,y:460,height:1090},to:{x:1120,y:435,height:850},targets:[roi('door',1130,105,376,650),roi('hero',820,190,375,570)],fit:true});
 sky(g,'#cfb997','#b69a83');L(g,c,1,g=>{hall(g);const moving=1-smooth((t-.59)/.22);let p=blendPose(POSES.stand,gait(x-905,S,230),moving);const reach=smooth((t-.77)/.46),h=[(hx-x)/S,(hy-G)/S];arm(p,'F',[lerp(p.hF[0],h[0],reach),lerp(p.hF[1],h[1],reach)],-1);arm(p,'B',p.hB,-1);p.head=[p.head[0]+6*reach,p.head[1]+2*reach];g.save();g.translate(hx,hy);g.rotate(.12*smooth((t-1.31)/.28));seg(g,[[-5,0],[35,0]],11,C.gold);circle(g,0,0,10,'#d6bd80');g.restore();drawHero(g,{x,y:G,s:S,t,pose:p,breathing:false,expression:reach>.6?'surprised':'worried',look:[.75,.13]});if(t>1.45){const a=smooth((t-1.45)/.26);for(let j=0;j<3;j++){const q=-.9+j*.38;seg(g,[[x+53+Math.cos(q)*78,266+Math.sin(q)*75],[x+53+Math.cos(q)*99,266+Math.sin(q)*96]],5,alpha('#e8cda1',a));}}});
}
function dial(g,t,info){
 const d=info.dur,u=clamp(t/d),c=cam(t,d,{mode:'dolly',height:1030,from:{x:920,y:480,height:1110},to:{x:920,y:480,height:910},targets:[roi('clock',355,210,420,420),roi('speed',860,280,615,320)],fit:true});
 sky(g,'#183447','#34566a');L(g,c,1,g=>{r(g,WORLD.x,WORLD.y,WORLD.width,WORLD.height,linGrad(g,-200,0,1500,1000,['#182e43','#29485e']));const x=570,y=420,rad=190,k=smooth((u-.11)/.48);
 for(let i=0;i<5;i++)ring(g,x,y,rad+35+i*44,2,alpha(C.cyan,.13));circle(g,x,y,rad+9,'#172f43');ring(g,x,y,rad,8,'#68b5c6');
 for(let j=0;j<60;j++){const a=j*Math.PI/30,inner=j%5===0?.79:.90;seg(g,[[x+Math.sin(a)*rad*inner,y-Math.cos(a)*rad*inner],[x+Math.sin(a)*rad*.95,y-Math.cos(a)*rad*.95]],j%5===0?5:2,j%5===0?C.cream:'#688a98');}
 const a=k*Math.PI/6;seg(g,[[x,y],[x+Math.sin(a)*110,y-Math.cos(a)*110]],10,C.gold);seg(g,[[x,y],[x,y-148]],6,'#d9e7e5');circle(g,x,y,12,C.gold);
 const reveal=smooth((u-.18)/.24);g.save();g.globalAlpha=reveal;txt(g,'HOUR 01',882,303,46,C.cyan,{align:'left'});txt(g,'10',1020,436,168,C.gold);txt(g,'MPH',1240,453,64,C.cream);r(g,883,525,502,15,'#4b677b',7);r(g,883,525,502*k,15,C.cyan,7);txt(g,'THE FIRST DOUBLE',1134,586,35,'#d3e0dc');g.restore();});
}
function room(g){
 r(g,WORLD.x,WORLD.y,WORLD.width,2155,linGrad(g,0,0,0,755,['#cfbea6','#bda48b']));r(g,WORLD.x,755,WORLD.width,1000,'#826b5d');r(g,WORLD.x,719,WORLD.width,36,'#a18a73');
 for(let j=-8;j<18;j++)seg(g,[[j*180,755],[j*300,1340]],3,alpha('#d6ba97',.27));
 r(g,310,85,480,332,'#70685d',8);r(g,328,103,444,296,'#95b7bd',4);poly(g,[[335,104],[470,104],[772,332],[772,398]],alpha('#f6dca8',.54));seg(g,[[550,103],[550,399]],8,'#e0c9a8');seg(g,[[328,251],[772,251]],8,'#e0c9a8');poly(g,[[330,399],[772,399],[1145,755],[455,755]],alpha('#f2d1a0',.24));r(g,264,94,36,348,'#777f7c',8);r(g,795,94,36,348,'#777f7c',8);
 r(g,1404,185,238,430,'#a18d78',7);r(g,1418,200,210,394,'#796d60',5);for(let i=0;i<3;i++)r(g,1432,228+i*113,180,84,'#aa947a',4);
 r(g,410,515,34,240,'#6c5040',8);r(g,430,647,630,54,'#476378',15);r(g,435,625,625,30,'#e1cfb0',12);r(g,463,593,152,38,'#f2e7d3',12);r(g,640,625,270,32,'#7697a4',8);r(g,440,689,16,66,'#5e4d44');r(g,1025,689,16,66,'#5e4d44');
 r(g,1140,575,185,180,'#896c54',8);r(g,1152,587,161,62,'#a4886c',6);r(g,1242,534,74,41,'#253c4c',6);txt(g,'8:47',1279,554,21,'#ffc86e');
}
// Bedside blocking: planted feet, a fixed-length torso, separate hand-off arcs.
// Only the active hand reaches; the other rests or carries its already-gripped prop.
const mixPoint=(a,b,k)=>[lerp(a[0],b[0],k),lerp(a[1],b[1],k)];
function bedroom(g,t,info){
 const d=info.dur,u=clamp(t/d),phase=(a,b)=>smooth((u-a)/(b-a));
 const x=1100,s=1.8,y=755;
 const rise=phase(.08,.38),lean=Math.sin(Math.PI*rise)*.22;
 const hip=mixPoint([-36,-72],[0,-98],rise),sh=[hip[0]+74*Math.sin(lean),hip[1]-74*Math.cos(lean)];
 const head=[sh[0]+3,sh[1]-34];
 const p={hip,sh,head};
 leg(p,'F',[9,0]);leg(p,'B',[-12,0]);
 const toLocal=(xx,yy)=>[(xx-x)/s,(yy-y)/s];
 const toWorld=a=>[x+a[0]*s,y+a[1]*s];
 const bagAnchor=[1000,535],coffeeAnchor=[1183,550];
 const bagTarget=toLocal(...bagAnchor),cupTarget=toLocal(...coffeeAnchor);
 const bagReach=phase(.40,.55),bagCarry=phase(.55,.65),cupReach=phase(.71,.87),cupCarry=phase(.87,.98);
 const bagRest=[sh[0]-19,sh[1]+57],cupRest=[sh[0]+23,sh[1]+50];
 const bagHand=u<.55?mixPoint(bagRest,bagTarget,bagReach):mixPoint(bagTarget,[-31,-104],bagCarry);
 const cupHand=u<.87?mixPoint(cupRest,cupTarget,cupReach):mixPoint(cupTarget,[40,-139],cupCarry);
 arm(p,'B',bagHand,-1);arm(p,'F',cupHand,-1);
 // Props have stationary world positions until actual hand contact, then inherit wrist coordinates.
 const bagGrip=u<.55?bagAnchor:toWorld(p.hB),cupGrip=u<.87?coffeeAnchor:toWorld(p.hF);
 if(u>=.55&&u<.57&&Math.hypot(...[bagGrip[0]-bagAnchor[0],bagGrip[1]-bagAnchor[1]])>22)throw Error('Bag grip discontinuity');
 if(u>=.87&&u<.89&&Math.hypot(...[cupGrip[0]-coffeeAnchor[0],cupGrip[1]-coffeeAnchor[1]])>22)throw Error('Cup grip discontinuity');
 const lookX=lerp(-.38,.50,phase(.65,.72)),lookY=lerp(.20,.06,rise);
 const c=cam(t,d,{mode:'pan',height:1040,from:{x:1020,y:477,height:1100},to:{x:1100,y:475,height:970},targets:[roi('bedside-action',900,325,420,440)],fit:true});
 sky(g,'#d5c1a4','#b2957e');
 L(g,c,1,g=>{
   room(g);
   const [bx,by]=bagGrip,[cx,cy]=cupGrip;
   oval(g,1000,621,60,5,alpha('#48382e',.23*(1-bagCarry)));
   seg(g,[[bx-21,by+13],[bx-21,by],[bx+21,by],[bx+21,by+13]],6,'#4e4542');
   r(g,bx-53,by+11,106,67,'#3f596a',9);r(g,bx-45,by+23,90,27,'#627e87',4);r(g,bx-10,by+42,20,10,C.gold,3);
   // Paper cup grip is its near side; its base remains on the tabletop until lifted.
   r(g,cx-1,cy-11,26,35,'#eadcc0',4);r(g,cx-4,cy-15,32,7,'#5c6c6e',2);r(g,cx,cy+2,24,11,'#ba795b',2);
   const a=drawHero(g,{x,y,s,t,pose:p,breathing:false,light:'home',expression:u<.12?'sleepy':'worried',look:[lookX,lookY],front:true});
   if(u>=.55&&Math.hypot(a.leftHand.x-bx,a.leftHand.y-by)>.02)throw Error('Bag detached from wrist');
   if(u>=.87&&Math.hypot(a.rightHand.x-cx,a.rightHand.y-cy)>.02)throw Error('Cup detached from wrist');
   if(u<.28)for(let j=0;j<2;j++)ring(g,1279,554,44+j*18+20*mod(t*4+j*.5),3,alpha(C.gold,.25*(1-mod(t*4+j*.5))));
 });
}
for(const [id,draw] of [['s001',opening],['s002',runway],['s003',threats],['s004',door],['s005',dial],['s006',bedroom]])registerShot(id,{draw});
