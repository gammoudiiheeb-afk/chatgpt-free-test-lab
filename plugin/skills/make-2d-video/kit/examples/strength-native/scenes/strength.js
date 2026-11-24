import {E,registerShot,ease,lerp,seg,circle,rr,poly} from '/engine/core.js';
import {drawFigure,POSES,breathe,blendPose} from '/engine/rig2d.js';
import {cameraView,scenery,SET} from '/engine/cinematic-stage.js';
import {MAX,JAKE} from '/examples/reaction-time/scenes/cast.js';

const floor=SET.floor;
function round(g,x,y,w,h,r,color){rr(g,x,y,w,h,r);g.fillStyle=color;g.fill();}
// A recessed bay, with every exterior detail clipped to its glazing.
function eveningWindow(g,t){
  round(g,341,137,516,294,7,'#3a3544');
  g.save();g.beginPath();g.rect(352,148,494,269);g.clip();
  const sky=g.createLinearGradient(0,148,0,421);
  sky.addColorStop(0,'#595a83');sky.addColorStop(.7,'#df9b90');sky.addColorStop(1,'#f4bd90');
  g.fillStyle=sky;g.fillRect(352,148,494,269);
  circle(g,731,253,29,'#ffdda5');
  for(let i=0;i<21;i++){
    const x=330+i*28+1.5*Math.sin(t*.35),h=28+((i*37)%83);
    g.fillStyle=i%2?'#8f7a88':'#ae8591';g.fillRect(x,415-h,25,h+4);
    g.fillStyle='#f1c391';for(let j=0;j<3;j++)g.fillRect(x+5+j*6,425-h,2,4);
  }
  for(let i=0;i<5;i++)circle(g,355+i*117,437,43+i%2*13,'#535269');
  g.restore();
  for(const x of [481,603,725])seg(g,[[x,148],[x,418]],6,'#4d4655');
  seg(g,[[351,267],[846,267]],5,'#4d4655');round(g,327,418,545,13,3,'#72616b');
  poly(g,[[355,432],[670,432],[895,637],[479,637]],'rgba(255,201,151,.075)');
}
function foregroundLeaves(g){
  for(let i=0;i<7;i++){
    const x=380-i*10,y=665-i*12;
    seg(g,[[341,726],[x,y]],4,'#312f3d');
    g.save();g.translate(x,y);g.rotate(-.78+i*.24);g.fillStyle=i%2?'#393846':'#444450';
    g.beginPath();g.ellipse(0,0,12,29,0,0,7);g.fill();g.restore();
  }
}
function car(g,dy){
  g.save();g.translate(0,dy);
  const ink='#252835',paint='#367c83';
  poly(g,[[592,550],[626,531],[684,521],[735,469],[840,469],[891,515],[954,530],[964,588],[591,588]],ink);
  poly(g,[[595,550],[680,527],[734,477],[838,477],[891,522],[954,542],[953,580],[595,580]],paint);
  poly(g,[[699,520],[741,485],[780,485],[779,520]],'#a9c6c4');
  poly(g,[[788,520],[789,485],[832,485],[872,519]],'#718fa1');
  round(g,585,576,52,12,4,'#cfd2c7');round(g,594,547,32,10,3,'#ffe4ae');
  for(const x of [668,895]){circle(g,x,600,45,ink);circle(g,x,600,23,'#77929a');circle(g,x,600,8,'#354453');}
  g.restore();
}
function person(g,x,s,pose,t,expr='neutral',outfit=MAX,facing=1){
  drawFigure(g,{x,y:floor,s,facing,pose:breathe(pose,t,.48),expr,outfit,blink:t%3.17>3.04,
    rim:{color:'#ffcf95',dir:[-.8,-.45],w:2.6}});
}
function driveway(g,t,shot){
  const strain=ease.sine((t-.35)/1.1);
  const p=blendPose(POSES.crouch,POSES.ready,strain*.46);
  const targetY=582-12*strain;
  p.hF=[(596-532)/1.4,(targetY-floor)/1.4];p.eF=[41,-76];
  p.hB=[(602-532)/1.4,(targetY-floor)/1.4-4];p.eB=[30,-82];
  const lens=shot==='wrist'?'insert':shot==='lift'?'medium':'wide';
  cameraView(g,{lens,x:lens==='insert'?591:610,y:lens==='insert'?569:492,t,pan:lens==='wide'?26:0},()=>{
    scenery(g,'house-exterior','back',{moodName:'golden'});
    g.fillStyle='#544b57';g.fillRect(0,645,1200,155);
    seg(g,[[0,699],[1200,699]],3,'#74626b');
    car(g,-12*strain);
    person(g,532,1.4,p,t,shot==='car'?'determined':'shocked');
    if(shot==='wrist'){
      for(let i=0;i<3;i++){
        const a=-1.6+i*.62,r=10+8*ease.out(t/.4);
        seg(g,[[596+Math.cos(a)*r,targetY+Math.sin(a)*r],[596+Math.cos(a)*(r+8),targetY+Math.sin(a)*(r+8)]],2,'#ffcf78');
      }
    }
  });
}
function room(g,t,shot){
  const hello=shot==='meet',hug=shot==='hug',door=shot==='door',gentle=shot==='gentle'||shot==='release';
  const x=door?431:hello?525:hug?550:590;
  const other=hello||hug;
  const lens=shot==='release'?'wide':other?'two':door?'medium':gentle?'close':shot==='wake'?'wide':'medium';
  const location=shot==='release'?'park':door?'hallway':shot==='wake'?'bedroom':'living-room';
  cameraView(g,{lens,x:other?600:door?369:x+14,y:gentle?401:484,t,pan:gentle?6:14},()=>{
    scenery(g,location,'back',{moodName:gentle?'dusk':'interiorWarm',doorOpen:door?.2*ease.sine(t/2):0});
    if(location==='living-room')eveningWindow(g,t);
    let pose=POSES.relaxed;
    if(other){
      const greet=blendPose(POSES.relaxed,hello?POSES.point:POSES.holdFront,ease.sine(t/.6));
      const partner=hello?713:lerp(705,622,ease.sine(t/.85));
      person(g,partner,1.38,greet,t+.4,'happy',JAKE,-1);
      pose=greet;
    }else if(door){
      const open=.2*ease.sine(t/2);
      const handleX=216+192*(1-open*.79)*.85;
      const handleY=232+(632-232)*.56;
      const contact={...POSES.stand,eF:[16,-140],hF:[(x-handleX)/1.38,(handleY-floor)/1.38]};
      pose=blendPose(POSES.relaxed,contact,ease.sine(t/.65));
    }
    else if(gentle)pose=blendPose(POSES.think,POSES.holdFront,ease.sine(t/1.4));
    else if(shot==='wake')pose=blendPose(POSES.stand,POSES.cheer,ease.sine(t/1.2));
    else pose=POSES.think;
    person(g,x,1.38,pose,t,gentle?'neutral':other?'smile':'surprised',MAX,door?-1:1);
    if(gentle){
      const hx=x+50+7*Math.sin(t*1.6),hy=floor-220-12*Math.cos(t*1.4);
      g.save();g.translate(hx,hy);g.rotate(-.55+.15*Math.sin(t));
      g.fillStyle='#ffeacf';g.beginPath();g.ellipse(0,-7,4,12,.3,0,7);g.fill();
      seg(g,[[0,6],[0,-14]],1.3,'#ae8973');g.restore();
    }
    scenery(g,location,'front',{foregroundFurniture:false,occludeDoor:false});
    if(location==='living-room')foregroundLeaves(g);
  });
}
function plate(g,t,part){
  const W=E.W,H=E.H,u=Math.min(W,H)/820;
  const grad=g.createLinearGradient(0,0,W,H);grad.addColorStop(0,'#304d56');grad.addColorStop(1,'#0b192a');
  g.fillStyle=grad;g.fillRect(0,0,W,H);
  g.save();g.translate(W/2,H*.47);g.scale(u,u);
  for(let i=-1200;i<1200;i+=44){seg(g,[[i,-760],[i,760]],1,'#35515b');seg(g,[[-1100,i],[1100,i]],1,'#35515b');}
  const shoulder=[-192,-175],elbow=[-98,95],hand=[205,5];
  seg(g,[shoulder,elbow,hand],74,'#577a78');seg(g,[shoulder,elbow,hand],17,'#efe5c6');
  g.fillStyle='#ed806e';g.beginPath();g.moveTo(-186,-164);g.bezierCurveTo(-106,-142,-87,-24,-104,48);g.bezierCurveTo(-168,-9,-194,-101,-186,-164);g.fill();
  seg(g,[[-104,48],[-92,84],[-48,80]],7,'#e8b267');circle(g,...elbow,13,'#e8b267');
  const point={muscle:[-144,-65],bone:[66,45],tendon:[-88,83],joint:elbow}[part];
  const px=point[0],py=point[1],k=ease.out(t/.45);
  seg(g,[[px,py],[lerp(px,153,k),lerp(py,-170,k)]],3,'#ffce82');
  g.strokeStyle='#ffe1a4';g.lineWidth=3;g.beginPath();g.arc(px,py,20+3*Math.sin(t*4),0,7);g.stroke();
  g.fillStyle='#ffdf9a';g.font='bold 28px sans-serif';g.fillText(part.toUpperCase(),130,-184);g.restore();
}
export function stageFrame(g,t,info){
  const mode=info.shot.params.mode;
  if(['muscle','bone','tendon','joint'].includes(mode))plate(g,t,mode);
  else if(['car','lift','wrist'].includes(mode))driveway(g,t,mode);
  else room(g,t,mode);
  const vignette=g.createRadialGradient(E.W*.5,E.H*.46,E.W*.22,E.W*.5,E.H*.46,Math.max(E.W,E.H)*.73);
  vignette.addColorStop(0,'rgba(15,11,27,0)');vignette.addColorStop(1,'rgba(15,11,27,.55)');
  g.fillStyle=vignette;g.fillRect(0,0,E.W,E.H);
  const line=info.shot.params.caption;
  g.textAlign='center';g.font='bold '+(E.vertical?58:54)+'px sans-serif';g.lineJoin='round';g.lineWidth=9;
  g.strokeStyle='#191826';g.fillStyle='#fff0b6';g.strokeText(line,E.W*.5,E.H*.845,E.W*.88);g.fillText(line,E.W*.5,E.H*.845,E.W*.88);g.textAlign='start';
}
for(let i=1;i<=22;i++)registerShot('strength'+i,{draw:stageFrame});
