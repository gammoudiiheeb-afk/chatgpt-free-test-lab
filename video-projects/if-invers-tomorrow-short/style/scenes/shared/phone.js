// One project-local fictional phone. Logical portrait coordinates, no real number.
import { S, mood, shade, alpha, mix, rr, seg, poly, circle, text, FONTS, glow, clamp, ease } from '/engine/core.js';

export const PHONE = Object.freeze({ x:220, y:270, width:640, height:1110,
  screen:{x:248,y:300,width:584,height:1048}, answer:{x:686,y:1215,r:56}, decline:{x:394,y:1215,r:56} });

function palette() {
  const s=S(), m=mood('interiorCool');
  return { ink:s.ink, frame:shade(s.ink,.09), edge:mix(m.rim,s.ink,.63),
    screen:shade(m.dark,.045), glass:alpha(m.rim,.035), white:s.ui.cream,
    faint:mix(s.ui.cream,m.dark,.50), line:alpha(m.rim,.16), bubble:shade(m.dark,.105),
    alert:s.ui.accent, blue:s.ui.blueprint, green:'#42bf8d', red:'#df786d' };
}

function rounded(g,x,y,w,h,r,c) { rr(g,x,y,w,h,r);g.fillStyle=c;g.fill(); }
function label(g,str,x,y,size=34,color=null,align='left') {
  text(g,str,x,y,{font:FONTS.ui,weight:800,size,color:color??palette().white,align});
}
function line(g,x1,y1,x2,y2,color,w=2) { seg(g,[[x1,y1],[x2,y2]],w,color); }

export function drawHandsetGlyph(g,x,y,scale=1,color=null,decline=false) {
  const c=color??palette().white;
  g.save();g.translate(x,y);g.scale(scale,scale);g.rotate(decline?Math.PI*.72:0);
  g.strokeStyle=c;g.lineWidth=8;g.lineCap='round';g.beginPath();
  g.moveTo(-17,-19);g.bezierCurveTo(-28,-6,-5,24,16,16);g.stroke();
  seg(g,[[-19,-23],[-10,-13]],10,c);seg(g,[[12,11],[23,18]],10,c);g.restore();
}

function drawGripBack(g) {
  const p=palette();
  // A continuous left wrist and palm support the handset from below-left.
  seg(g,[[120,1920],[206,1620],[255,1350],[284,1115]],118,shade(p.ink,.04));
  seg(g,[[173,1740],[238,1430],[278,1164]],5,alpha(p.edge,.65));
  rounded(g,180,1100,145,325,68,shade(p.ink,.07));
}

function drawGripFront(g) {
  const p=palette();
  // The thumb stays on the bezel, never over readable message content.
  seg(g,[[200,1220],[224,1125],[243,1070]],48,p.ink);
  seg(g,[[196,1222],[219,1128]],3,alpha(p.edge,.75));
  // Two short contact pads wrap around the near edge.
  rounded(g,194,1273,64,38,18,p.ink);
  rounded(g,199,1320,60,35,17,p.ink);
}

function drawDevice(g) {
  const p=palette(); const d=PHONE;
  g.save();g.shadowBlur=40;g.shadowColor=alpha(p.ink,.5);
  rounded(g,d.x-6,d.y-6,d.width+12,d.height+12,67,p.edge);g.restore();
  rounded(g,d.x,d.y,d.width,d.height,62,p.frame);
  rounded(g,d.screen.x,d.screen.y,d.screen.width,d.screen.height,43,p.screen);
  // Stable silver corner mark identifies this same device in every shot.
  seg(g,[[d.x+29,d.y+103],[d.x+29,d.y+58],[d.x+51,d.y+36]],4,mix(p.white,p.edge,.45));
  rounded(g,475,315,130,13,6,shade(p.ink,.025));
  rounded(g,468,1327,144,6,3,alpha(p.white,.36));
  rounded(g,860,520,6,100,2,p.edge);
  rounded(g,214,485,6,64,2,p.edge);
  // Deliberately restrained glass reflection, away from text.
  g.save();rr(g,d.screen.x,d.screen.y,d.screen.width,d.screen.height,43);g.clip();
  poly(g,[[760,300],[832,300],[832,1348],[792,1348]],p.glass);g.restore();
}

function header(g,kind,globalT) {
  const p=palette();
  line(g,282,402,798,402,p.line);
  // Arrow is a drawn UI shape, not a platform icon or emoji.
  seg(g,[[302,364],[290,352],[302,340]],3,p.faint);
  label(g,kind==='details'?'MESSAGE DETAILS':'MESSAGES',540,354,28,p.faint,'center');
  if(kind==='details') {
    label(g,'MESSAGE DETAILS',286,463,40,p.white);
    return;
  }
  if(globalT>=24.01) {
    label(g,'FROM:',286,451,28,p.faint);
    label(g,'YOUR NUMBER',286,506,48,p.white);
  } else {
    label(g,'MESSAGE',286,478,42,p.white);
  }
}

function initialMessage(g) {
  const p=palette();
  rounded(g,280,588,520,230,24,p.bubble);
  rounded(g,280,610,5,186,2,p.blue);
  label(g,'DON’T GET ON',314,661,47,p.white);
  label(g,'THE TRAIN.',314,728,52,p.white);
}

function futureDetails(g,globalT) {
  const p=palette();
  rounded(g,280,573,520,204,22,p.bubble);
  label(g,'RECEIVED',312,627,29,p.faint);
  label(g,'TODAY',312,704,63,p.white);
  rounded(g,280,820,520,225,22,p.bubble);
  label(g,'SENT',312,880,29,p.faint);
  if(globalT>=37.03) {
    label(g,'TOMORROW',312,965,66,p.alert);
    line(g,312,1007,746,1007,alpha(p.alert,.34),3);
  }
}

function secondWarning(g,globalT,call=false) {
  const p=palette();
  if(globalT>=41.07) {
    rounded(g,280,565,520,106,22,p.bubble);
    label(g,'YOU SURVIVED.',310,619,40,p.white);
  }
  if(globalT>=43.85) {
    rounded(g,280,699,520,235,22,p.bubble);
    rounded(g,280,717,5,199,2,p.alert);
    label(g,'BUT NOW…',310,744,27,p.faint);
    label(g,'DON’T ANSWER',310,809,42,p.white);
    label(g,'HER CALL.',310,872,48,p.white);
  }
  if(call && globalT>=48.21) {
    rounded(g,268,975,544,325,28,mix(p.bubble,p.screen,.5));
    line(g,291,991,789,991,alpha(p.white,.13));
    label(g,'INCOMING CALL',540,1031,25,p.faint,'center');
    label(g,'SISTER',540,1095,57,p.white,'center');
    circle(g,PHONE.decline.x,PHONE.decline.y,PHONE.decline.r,p.red);
    circle(g,PHONE.answer.x,PHONE.answer.y,PHONE.answer.r,p.green);
    drawHandsetGlyph(g,PHONE.decline.x,PHONE.decline.y,1.05,p.screen,true);
    drawHandsetGlyph(g,PHONE.answer.x,PHONE.answer.y,1.05,p.screen,false);
  }
}

export function fingerTip(globalT) {
  // The tip stops with a visible gap. No pressed state is ever authored here.
  const k=ease.out(clamp((globalT-52.25)/1.7));
  return {x:976+(792-976)*k,y:1588+(1301-1588)*k};
}

function drawRightFinger(g,globalT) {
  const p=palette(), tip=fingerTip(globalT);
  const bend={x:tip.x+92,y:tip.y+168};
  seg(g,[[1130,1950],[1040,1687],[bend.x+33,bend.y+126]],106,shade(p.ink,.055));
  seg(g,[[bend.x+21,bend.y+112],[bend.x,bend.y],[tip.x,tip.y]],46,p.ink);
  seg(g,[[bend.x+3,bend.y+100],[bend.x-11,bend.y+4],[tip.x-10,tip.y+15]],3,alpha(p.edge,.8));
  // Knuckles belong to the same palm; a single extended index carries the action.
  seg(g,[[bend.x+55,bend.y+80],[bend.x+75,bend.y+33]],28,p.ink);
}

export function drawPhoneInsert(g,{mode='warning',globalT=0,withFinger=false}={}) {
  drawGripBack(g); drawDevice(g); header(g,mode,globalT);
  if(mode==='details') futureDetails(g,globalT);
  else if(mode==='second'||mode==='call') secondWarning(g,globalT,mode==='call');
  else if(globalT>=12.85) initialMessage(g);
  drawGripFront(g);
  if(withFinger) drawRightFinger(g,globalT);
}

export function drawSmallPhone(g,hand,{scale=1,tilt=-.08,notification=true}={}) {
  const p=palette();g.save();g.translate(hand.x,hand.y);g.rotate(tilt);g.scale(scale,scale);
  rounded(g,-17,-65,34,67,5,p.edge);rounded(g,-14,-62,28,59,3,p.screen);
  seg(g,[[-12,-55],[-12,-60],[-7,-61]],1,alpha(p.white,.55));
  if(notification) {rounded(g,-10,-43,20,13,2,alpha(p.white,.85));line(g,-8,-41,0,-35,p.screen,1);line(g,8,-41,0,-35,p.screen,1);}
  // Small thumb closes the grip; phone is visibly attached to the returned hand.
  seg(g,[[12,-4],[14,-17]],6,p.ink);g.restore();
}

export function drawTicket(g,hand,{scale=1,tilt=.16}={}) {
  const p=palette();g.save();g.translate(hand.x,hand.y);g.rotate(tilt);g.scale(scale,scale);
  rounded(g,-3,-44,63,41,3,p.white);rounded(g,39,-44,3,41,1,mix(p.faint,p.white,.6));
  label(g,'TRAIN',8,-31,9,p.screen);line(g,8,-18,29,-18,p.screen,2);
  for(let i=0;i<6;i++)line(g,46+i*1.6,-32,46+i*1.6,-15,p.screen,i%2?1:.6);
  // The right hand holds the ticket at its near corner, leaving it unvalidated.
  seg(g,[[-5,-5],[4,-13]],7,p.ink);g.restore();
}
