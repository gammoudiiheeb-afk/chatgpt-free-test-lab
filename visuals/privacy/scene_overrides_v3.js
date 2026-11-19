
// Editorial revision v3 — project-local overrides, managed engine unchanged.
// Distinct lens language, genuine physical contacts and cinematic story continuity.
const editorialClamp=(v)=>Math.max(0,Math.min(1,v));
const editorialLight=(g,x,y,radius,color,opacity=.25)=>{
 g.save();g.globalCompositeOperation='screen';g.globalAlpha=opacity;
 const f=g.createRadialGradient(x,y,0,x,y,radius);
 f.addColorStop(0,color);f.addColorStop(1,'rgba(0,0,0,0)');
 g.fillStyle=f;g.fillRect(x-radius,y-radius,radius*2,radius*2);g.restore();
};
function editorialPhone(g,x,y,scale=.7,tilt=-.1){
 g.save();g.translate(x,y);g.rotate(tilt);g.scale(scale,scale);
 line(g,[[0,58],[2,12]],'#222d40',29);
 r(g,-30,-67,60,110,'#0a1020',9);r(g,-25,-61,50,95,'#306178',6);
 r(g,-17,-52,34,68,'#4b899e',4);orb(g,16,-47,4,RED);g.restore();
}
function editorialCar(g,t,shock=false){
 stage(g,t,'city-street',{lens:'wide',x:620,y:481,mood:'golden',pan:-7},()=>{
  const k=ease.inOut(editorialClamp(t/1.26)),raise=75*k;
  car(g,654,616,raise);
  // The wrist stays mechanically attached to the near bumper throughout the lift.
  const handX=524,handY=600-raise,sc=1.42,anchor=467;
  const p=blendPose(POSES.crouch,POSES.ready,k);
  p.hF=[(handX-anchor)/sc,(handY-F)/sc];
  p.hB=[(handX-13-anchor)/sc,(handY+7-F)/sc];
  p.eF=[(p.sh[0]+p.hF[0])*.5+8,(p.sh[1]+p.hF[1])*.5+9];
  p.eB=[(p.sh[0]+p.hB[0])*.5-7,(p.sh[1]+p.hB[1])*.5+12];
  p.fF=[26+11*k,0];p.fB=[-27,0];
  drawFigure(g,{x:anchor,y:F,s:sc,pose:p,expr:shock?'scared':'determined',outfit:MAX,rim:{color:GOLD,w:3}});
  npc(g,816,t,'viewer',.85,-1);editorialPhone(g,831,515,.6,-.12);
  editorialLight(g,778,349,180,'#f8c080',.16);
  if(shock&&t>.35){flash(g,817,434,.4+.3*Math.abs(Math.sin(t*10)));orb(g,809,420,5,RED);}
 });
}
function editorialRecord(g,t){
 stage(g,t,'city-street',{lens:'wide',x:615,y:475,mood:'golden'},()=>{
  car(g,645,594,62+3*Math.sin(t*7));
  drawFigure(g,{x:469,y:F,s:1.3,pose:POSES.ready,expr:'determined',outfit:MAX});
  drawFigure(g,{x:777,y:F,s:1.46,pose:POSES.phone,expr:'awe',outfit:STRANGER,dim:true});
  editorialPhone(g,810,433,.86,-.09);
  editorialLight(g,745,370,200,'#e9faff',.23);
 });
 // Intentionally compose through a recording viewfinder, not a giant empty feed.
 const W=E.W,H=E.H;
 g.save();g.globalAlpha=.64;g.strokeStyle='#d6f1f5';g.lineWidth=4;
 for(const sx of [-1,1])for(const sy of [-1,1]){
  const x=W*.5+sx*W*.38,y=H*.5+sy*H*.35;
  g.beginPath();g.moveTo(x,y-sy*35);g.lineTo(x,y);g.lineTo(x-sx*35,y);g.stroke();
 }
 g.restore();orb(g,W*.81,H*.15,10,RED);
}
function editorialViral(g,t){
 const W=E.W,H=E.H;bg(g,'#0c1b2e','#23485d');
 const px=W*.12,py=H*.16,pw=W*.76,ph=H*.59;
 r(g,px-14,py-14,pw+28,ph+28,'#060e1c',27);r(g,px,py,pw,ph,'#1a3549',21);
 g.save();g.beginPath();g.rect(px+18,py+20,pw-36,ph-145);g.clip();
 g.translate(px+21,py+30);g.scale(.83,.83);
 // The actual car-lift footage occupies the screen rather than an empty rectangle.
 r(g,0,0,920,920,'#31566a');
 for(let i=0;i<5;i++)r(g,i*170,170+(i%2)*55,138,350,'#1e3a50');
 car(g,535,680,74);drawFigure(g,{x:373,y:745,s:1.55,pose:POSES.ready,outfit:MAX,expr:'determined'});
 g.restore();
 r(g,px+18,py+ph-120,pw-36,99,'#101d2c',7);
 g.font='750 33px Nunito';g.fillStyle='#e8f5f7';g.textAlign='left';
 g.fillText('THE CAR LIFT — CAUGHT ON CAMERA',px+45,py+ph-65,pw-88);
 const n=(10*ease.out(editorialClamp(t/2.4))).toFixed(1);
 g.textAlign='center';g.font='900 122px Nunito';g.fillStyle=GOLD;g.fillText(n+'M',W*.5,H*.856);
 g.font='650 42px Nunito';g.fillStyle='#d9f0f6';g.fillText('VIEWS',W*.5,H*.892);
 for(let i=0;i<12;i++){
  const u=(i*.173+t*.18)%1,x=W*(.14+.73*((i*7)%12)/12),y=H*(.98-u*.31);
  g.save();g.globalAlpha=.15+.35*(1-u);orb(g,x,y,11,i%2?BLUE:RED);g.restore();
 }
}
function editorialPaparazzi(g,t,home=false,loud=false){
 stage(g,t,home?'house-exterior':'city-street',{lens:'two',x:600,y:477,mood:home?'dusk':'midnight',pan:5},()=>{
  const p=blendPose(POSES.reach,POSES.handsOnHead,ease.inOut(editorialClamp(t/1.4)));
  drawFigure(g,{x:602,y:F,s:1.28,pose:p,expr:'scared',outfit:MAX,rim:{color:BLUE,w:2.9}});
  for(const [i,x,s,fit] of [[0,437,1.08,REPORTER],[1,776,1.12,STRANGER],[2,365,.81,STRANGER2],[3,841,.79,REPORTER]]){
   drawFigure(g,{x,y:F,s,pose:i%2?POSES.phone:POSES.reach,expr:loud?'angry':'awe',outfit:fit,dim:i>1});
   if(i%2===0){line(g,[[x+20,440],[x+Math.sign(602-x)*71,426]],'#293143',10);
    orb(g,x+Math.sign(602-x)*71,426,15,'#57758b');
   }else editorialPhone(g,x,420,.55,-.11);
  }
  editorialLight(g,360,350,180,'#9adbea',.18);
  editorialLight(g,818,330,170,'#f5ba91',.19);
  if(Math.sin(t*17)>.5){flash(g,445,390,.6);flash(g,770,360,.6);}
 });
 if(loud){
  g.save();g.globalAlpha=.8+.2*Math.sin(t*5)**2;
  r(g,E.W*.12,E.H*.165,E.W*.76,111,'rgba(5,12,20,.76)',17);
  g.textAlign='center';g.fillStyle=GOLD;g.font='800 50px Nunito';
  g.fillText('SHOW US YOUR POWER!',E.W*.5,E.H*.203,E.W*.72);g.restore();
 }
}
function editorialScientist(g,t){
 stage(g,t,'lab',{lens:'two',x:620,y:468,mood:'cool'},()=>{
  r(g,741,222,200,275,'#102d3a',6);r(g,749,230,184,257,'#286779',4);
  for(let i=0;i<10;i++){const y=265+i*20;line(g,[[830-18*Math.sin(i),y],[830+18*Math.sin(i),y]],'rgba(205,250,249,.55)',3);}
  const scanner=396+110*ease.sine((Math.sin(t*.9)+1)*.5);
  drawFigure(g,{x:603,y:F,s:1.35,pose:POSES.crossArms,expr:'nervous',outfit:MAX});
  drawFigure(g,{x:438,y:F,s:1.01,pose:POSES.explain,expr:'thinking',outfit:SCIENTIST});
  drawFigure(g,{x:790,y:F,s:.94,pose:POSES.think,expr:'thinking',outfit:SCIENTIST});
  line(g,[[477,scanner],[741,scanner]],'rgba(118,239,239,.65)',4);
  editorialLight(g,605,scanner,160,'#5eecec',.17);
 });
}
function editorialCafe(g,t){
 stage(g,t,'cafe',{lens:'two',x:608,y:485,mood:'interiorWarm'},()=>{
  r(g,525,548,244,17,'#544043',6);r(g,550,560,14,77,'#342a31');r(g,730,560,14,77,'#342a31');
  const cupx=666,cupy=534;
  r(g,cupx-13,cupy-21,28,27,'#fff1d9',5);
  line(g,[[cupx+12,cupy-12],[cupx+26,cupy-11],[cupx+18,cupy+6]],'#fff1d9',5);
  const k=ease.inOut(editorialClamp(t/1.7));
  let p=blendPose(POSES.sad,POSES.reach,k);
  p.hF=[(cupx-571)/1.34,(cupy-F)/1.34];
  p.eF=[(p.sh[0]+p.hF[0])*.5,(p.sh[1]+p.hF[1])*.5+8];
  drawFigure(g,{x:571,y:F,s:1.34,pose:p,expr:'nervous',outfit:MAX});
  drawFigure(g,{x:788,y:F,s:1.09,pose:POSES.phone,expr:'awe',outfit:STRANGER});
  drawFigure(g,{x:414,y:F,s:1.03,pose:POSES.phone,expr:'awe',outfit:STRANGER2});
  editorialPhone(g,781,415,.64,-.13);
  editorialLight(g,630,340,150,'#ffd5a4',.15);
  if(t>.8&&Math.sin(t*10)>.5)flash(g,783,370,.45);
 });
}
function editorialFreedom(g,t,absolute=false){
 stage(g,t,absolute?'living-room':'bedroom',{lens:'two',x:605,y:480,mood:'midnight'},()=>{
  drawFigure(g,{x:597,y:F,s:1.42,pose:absolute?POSES.sad:blendPose(POSES.reach,POSES.sad,ease.inOut(editorialClamp(t/1.6))),expr:'sad',outfit:MAX});
  for(let i=0;i<9;i++){
   const x=327+i*75,y=315+15*Math.sin(t*2+i);
   g.save();g.globalAlpha=absolute?.24:.44;editorialPhone(g,x,y,.46,i%2?.12:-.13);g.restore();
  }
  if(absolute){for(let i=0;i<6;i++)r(g,367+i*90,209,21,430,'rgba(5,9,21,.51)',11);}
  editorialLight(g,563,350,175,'#5b9fc7',.13);
 });
}
function editorialWalk(g,t){
 stage(g,t,'city-crossing',{lens:'wide',x:632,y:485,mood:'dusk',pan:-25},()=>{
  for(let i=0;i<7;i++){
   const x=340+i*91+(i%2?-1:1)*Math.sin(t)*12;
   drawFigure(g,{x,y:F,s:i%2?1.03:.84,pose:i%2?POSES.phone:POSES.pointUp,
      outfit:i%3?STRANGER:REPORTER,dim:i%2===0});
  }
  drawFigure(g,{x:552+72*ease.inOut(editorialClamp(t/2)),y:F,s:1.42,pose:walkPose(t*10,{run:true}),expr:'scared',outfit:MAX});
  editorialPhone(g,786,461,.68);
 });
}
Object.assign(cases,{
 car:(g,t)=>editorialCar(g,t,false),mistake:(g,t)=>editorialCar(g,t,true),
 recorded:editorialRecord,viral:editorialViral,
 famous:(g,t)=>editorialPaparazzi(g,t,false,false),
 reporters:(g,t)=>editorialPaparazzi(g,t,true,false),
 shouting:(g,t)=>editorialPaparazzi(g,t,false,true),
 scientists:editorialScientist,street:editorialWalk,cafe:editorialCafe,
 lost:(g,t)=>editorialFreedom(g,t,false),
 freedom:(g,t)=>editorialFreedom(g,t,true)
});
