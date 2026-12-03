// M006 additive, original Canvas 2D/2.5D geometry.
// Every origin is the physical floor/support point; no bitmap or external assets.
import {rr,poly,seg,circle,linGrad,shade,alpha} from './core.js';
import {noteMissingVisual} from './asset-gaps.js';
const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
const finite=(x,n)=>{if(typeof x!=='number'||!Number.isFinite(x))throw new TypeError('Expanded asset invalid '+n);return x;};
const color=(x,n)=>{if(typeof x!=='string'||!/^#[0-9a-f]{6}$/i.test(x))throw new TypeError('Expanded asset invalid '+n);return x;};
const A=(category,label,width,height,body,anchors={},motion=[],aliases=[],extra={})=>({category,label,width,height,body,anchors:{ground:[0,0],center:[0,-height/2],...anchors},motion,aliases,...extra});
const specs=freeze({
 'hospital-building':A('building','Hospital building',380,315,'#a2b2b4',{entrance:[0,0],roof:[0,-305]},[],['hospital','medical center']),
 'railway-station':A('building','Railway station',460,220,'#9caaa7',{entrance:[0,0],roof:[0,-207]},[],['train station','rail station']),
 'school-building':A('building','School building',365,255,'#beaa91',{entrance:[0,0],roof:[0,-238]},[],['school exterior','schoolhouse']),
 'warehouse':A('building','Warehouse',420,210,'#82939a',{entrance:[85,0],roof:[0,-198]},[],['distribution warehouse','storage warehouse']),
 'ambulance':A('vehicle','Ambulance',425,166,'#dde5e5',{driverDoor:[111,-68],rearWheel:[-136,-27],frontWheel:[138,-27],rearDoor:[-183,-65]},['travel','wheelRotation','beacon'],['emergency ambulance','medical ambulance'],{radius:27}),
 'delivery-truck':A('vehicle','Delivery truck',470,190,'#b0b4af',{driverDoor:[158,-89],rearWheel:[-145,-32],frontWheel:[161,-32],cargoDoor:[-214,-91]},['travel','wheelRotation'],['cargo truck','box truck','delivery lorry'],{radius:32}),
 'commuter-train':A('vehicle','Commuter train',620,185,'#9fb6bc',{door:[-118,-85],rearWheel:[-222,-23],frontWheel:[217,-23]},['travel','wheelRotation'],['passenger train','railway train','train'],{radius:23}),
 'motorcycle':A('vehicle','Motorcycle',235,148,'#b26b4c',{seat:[-25,-105],handlebar:[57,-120],rearWheel:[-81,-32],frontWheel:[83,-32]},['travel','wheelRotation'],['motorbike','motor cycle'],{radius:32}),
 'helicopter':A('aircraft','Helicopter',475,190,'#aebfc5',{door:[-25,-93],rotor:[-27,-177],skid:[-10,0]},['travel','rotorPhase'],['rescue helicopter','rotorcraft']),
 'hospital-bed':A('furniture','Hospital bed',370,174,'#a9c5c6',{seat:[-60,-123],mattress:[0,-123],head:[-139,-144]},[],['medical bed','patient bed']),
 'wheelchair':A('furniture','Wheelchair',193,181,'#6c96ab',{seat:[-20,-111],handle:[-70,-157],rearWheel:[-33,-50],frontWheel:[68,-19]},['travel','wheelRotation'],['wheel chair','mobility chair'],{radius:50}),
 'medical-monitor':A('prop','Medical monitor',145,232,'#d3dedb',{screen:[0,-190]},['waveform'],['patient monitor','vital signs monitor']),
 'office-desk':A('furniture','Office desk',330,170,'#ac927b',{top:[0,-169]},[],['work desk','computer desk','desk']),
 'office-chair':A('furniture','Office chair',190,218,'#69899a',{seat:[0,-125],back:[-50,-164]},[],['desk chair','swivel chair']),
 'laptop':A('prop','Laptop computer',145,101,'#aebec3',{screen:[0,-54]},[],['notebook computer','portable computer']),
 'suitcase':A('prop','Suitcase',124,163,'#7c929e',{handle:[0,-153],wheel:[-36,-9]},[],['travel suitcase','rolling luggage'])
});
export const EXPANDED_ASSET_IDS=freeze(Object.keys(specs));
export const hasExpandedAsset=id=>Object.hasOwn(specs,id);
export function expandedAssetCatalog(){return EXPANDED_ASSET_IDS.map(id=>{const s=specs[id];return {id,category:s.category,label:s.label,width:s.width,height:s.height,anchors:Object.keys(s.anchors),motion:s.motion.map(x=>x.startsWith('motion:')?x.slice(7):x),aliases:[...s.aliases]};});}
const instances=new WeakSet();
export function createExpandedAsset(id,opts={}){
 if(!hasExpandedAsset(id)){noteMissingVisual({type:'asset',name:String(id),reason:'Unknown expanded native asset'});throw new RangeError('Unknown expanded asset '+id);}
 const s=specs[id],x=finite(opts.x??0,'x'),y=finite(opts.y??0,'y'),scale=finite(opts.scale??1,'scale'),rotation=finite(opts.rotation??0,'rotation'),facing=opts.facing??1,travel=finite(opts.travel??0,'travel'),time=finite(opts.time??0,'time'),rpm=finite(opts.rpm??0,'rpm');
 if(scale<=0||scale>30||![-1,1].includes(facing)||rpm<0||rpm>6000)throw new RangeError('Invalid expanded asset transform/motion');
 const a=freeze({id,s,x,y,scale,rotation,facing,travel,time,rpm,body:color(opts.color??s.body,'body color'),trim:color(opts.trim??'#e3ae76','trim'),glass:color(opts.glass??'#294c5d','glass'),lit:opts.lit!==false,shadow:opts.shadow!==false});
 instances.add(a);return a;
}
function check(a){if(!instances.has(a))throw new TypeError('Expected expanded asset instance');}
function world(a,[x,y]){x*=a.scale*a.facing;y*=a.scale;const c=Math.cos(a.rotation),s=Math.sin(a.rotation);return [a.x+x*c-y*s,a.y+x*s+y*c];}
export function expandedAssetAnchor(a,name){check(a);if(!Object.hasOwn(a.s.anchors,name))throw new RangeError('Unknown expanded anchor '+name);return world(a,a.s.anchors[name]);}
export function expandedAssetBounds(a){check(a);const w=a.s.width/2,h=a.s.height,p=[[-w,-h],[w,-h],[w,0],[-w,0]].map(v=>world(a,v));const x=Math.min(...p.map(v=>v[0])),y=Math.min(...p.map(v=>v[1]));return {x,y,width:Math.max(...p.map(v=>v[0]))-x,height:Math.max(...p.map(v=>v[1]))-y};}
export function expandedWheelPhase(a,r=a.s.radius){check(a);if(!a.s.motion.includes('wheelRotation')||!Number.isFinite(r)||r<=0)throw new RangeError('Asset has no valid wheel motion');return a.travel/(r*a.scale)*a.facing;}
export function expandedRotorPhase(a){check(a);if(a.id!=='helicopter')throw new RangeError('Asset has no rotor');return a.time*a.rpm*Math.PI/30;}
function rect(g,x,y,w,h,c,r=0){if(w<=0||h<=0)return;if(r){rr(g,x,y,w,h,r);g.fillStyle=c;g.fill();}else{g.fillStyle=c;g.fillRect(x,y,w,h);}}
function ellipse(g,x,y,rx,ry,c){g.fillStyle=c;g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);g.fill();}
function path(g,c,f){g.beginPath();f(g);g.closePath();g.fillStyle=c;g.fill();}
const frame='#304b59',rubber='#172a35',steel='#879ca4',pale='#dbe7e5',red='#b95752';
function window(g,x,y,w,h,a){rect(g,x,y,w,h,frame,4);rect(g,x+4,y+4,w-8,h-8,a.glass,2);rect(g,x+8,y+8,w*.26,h-16,alpha('#c4e4eb',.16),2);rect(g,x+w/2-2,y+4,4,h-8,frame);}
function cross(g,x,y,k=1){rect(g,x-5*k,y-15*k,10*k,30*k,red,1);rect(g,x-15*k,y-5*k,30*k,10*k,red,1);}
function wheel(g,x,y,r,angle){circle(g,x,y,r,rubber);circle(g,x,y,r*.77,'#344a56');circle(g,x,y,r*.54,steel);g.save();g.translate(x,y);g.rotate(angle);for(let i=0;i<6;i++){g.rotate(Math.PI/3);seg(g,[[0,0],[0,-r*.48]],Math.max(2,r*.085),'#405561');}g.restore();circle(g,x,y,r*.15,pale);}
function wheelPair(g,a){for(const name of ['rearWheel','frontWheel']){const [x,y]=a.s.anchors[name];wheel(g,x,y,a.s.radius,expandedWheelPhase(a));}}
function shell(g,a,w,h){rect(g,-w/2,-h,w,h,linGrad(g,-w/2,-h,w/2,0,[shade(a.body,.09),a.body,shade(a.body,-.19)]));rect(g,-w/2-2,-h-7,w+4,10,shade(a.body,-.22),2);}
function building(g,a){
 const c=a.body;
 if(a.id==='hospital-building'){
  shell(g,a,354,292);rect(g,-67,-298,134,298,shade(c,.12));rect(g,-74,-305,148,10,frame,2);
  for(let j=0;j<4;j++)for(const x of [-158,-112,77,123])window(g,x,-262+j*60,36,43,a);
  rect(g,-55,-282,110,53,pale,3);cross(g,0,-255,1.2);
  window(g,-48,-92,96,92,a);rect(g,-55,-100,110,10,frame,2);rect(g,-178,-7,356,7,shade(c,-.3));
 }else if(a.id==='railway-station'){
  shell(g,a,426,163);poly(g,[[-224,-164],[-188,-207],[188,-207],[224,-164]],shade(c,-.26));rect(g,-220,-166,440,8,frame);
  window(g,-204,-137,91,92,a);window(g,113,-137,91,92,a);
  path(g,frame,p=>{p.moveTo(-70,0);p.lineTo(-70,-101);p.quadraticCurveTo(0,-181,70,-101);p.lineTo(70,0);});
  path(g,a.glass,p=>{p.moveTo(-61,0);p.lineTo(-61,-99);p.quadraticCurveTo(0,-165,61,-99);p.lineTo(61,0);});
  circle(g,0,-181,18,'#e5e5d3');seg(g,[[0,-193],[0,-181],[10,-181]],3,frame);rect(g,-2,-113,4,113,frame);
 }else if(a.id==='school-building'){
  shell(g,a,342,190);poly(g,[[-178,-190],[-120,-238],[120,-238],[178,-190]],'#806c61');rect(g,-50,-205,100,205,shade(c,.11));
  for(let j=0;j<2;j++)for(const x of [-152,-100,64,116])window(g,x,-171+j*65,36,46,a);
  circle(g,0,-174,23,pale);seg(g,[[0,-190],[0,-174],[11,-166]],3,frame);
  window(g,-36,-89,72,89,a);rect(g,-171,-7,342,7,frame);
 }else{
  shell(g,a,396,154);poly(g,[[-208,-155],[-156,-198],[166,-198],[208,-155]],shade(c,-.23));rect(g,-203,-155,406,9,frame);
  for(let i=0;i<5;i++)window(g,-178+i*70,-140,54,37,a);
  rect(g,19,-92,132,92,shade(c,-.27),3);for(let j=0;j<8;j++)rect(g,25,-86+j*11,120,3,shade(c,.09));rect(g,-170,-83,55,83,frame,2);rect(g,-166,-79,47,75,a.glass,2);
  rect(g,12,-100,146,8,frame);rect(g,-198,-5,396,5,shade(c,-.4));
 }
}
function ambulance(g,a){
 const b=a.body;path(g,linGrad(g,0,-152,0,-25,[shade(b,.06),b,shade(b,-.20)]),p=>{p.moveTo(-205,-26);p.lineTo(-205,-144);p.quadraticCurveTo(-205,-153,-192,-153);p.lineTo(60,-153);p.quadraticCurveTo(87,-153,105,-128);p.lineTo(161,-106);p.lineTo(205,-76);p.lineTo(205,-26);});
 rect(g,-201,-83,395,15,red,2);window(g,105,-124,51,37,a);poly(g,[[158,-120],[192,-91],[160,-91]],a.glass);
 rect(g,-178,-143,135,42,shade(b,.08),3);cross(g,-112,-122,1.1);rect(g,74,-122,4,80,shade(b,-.23));rect(g,104,-71,21,6,frame,3);
 rect(g,-76,-160,134,7,frame,2);rect(g,-66,-165,50,6,a.lit&&Math.floor(a.time*4)%2?'#e29b82':'#97585a',2);rect(g,-13,-165,57,6,a.lit&&Math.floor(a.time*4)%2?'#6992bb':'#426881',2);
 rect(g,-191,-143,3,103,shade(b,-.23));rect(g,-191,-67,16,5,frame,2);rect(g,-207,-42,13,12,red,3);rect(g,190,-74,15,13,'#f8e8bd',3);wheelPair(g,a);
}
function truck(g,a){rect(g,-230,-48,460,21,frame,4);rect(g,-228,-184,322,145,a.body,5);rect(g,-222,-178,310,8,shade(a.body,.18));for(let j=0;j<4;j++)rect(g,-215,-148+j*25,296,2,shade(a.body,-.16));rect(g,-217,-173,4,117,frame);rect(g,-218,-94,16,6,frame,2);rect(g,-222,-48,315,8,a.trim);path(g,'#668fa1',p=>{p.moveTo(101,-35);p.lineTo(101,-155);p.lineTo(165,-155);p.lineTo(220,-106);p.lineTo(230,-35);});poly(g,[[116,-143],[160,-143],[197,-108],[116,-108]],a.glass);rect(g,119,-104,4,67,frame);rect(g,145,-93,25,6,frame,3);rect(g,218,-76,12,13,pale,2);wheelPair(g,a);}
function train(g,a){rect(g,-304,-166,598,137,a.body,18);path(g,a.body,p=>{p.moveTo(251,-166);p.quadraticCurveTo(310,-163,307,-66);p.lineTo(307,-29);p.lineTo(240,-29);});rect(g,-298,-90,596,15,'#577b93',2);for(const x of [-278,-200,-56,22,102,181])window(g,x,-149,61,48,a);rect(g,-150,-156,64,113,frame,3);window(g,-144,-151,52,61,a);rect(g,-119,-155,3,110,frame);poly(g,[[258,-150],[290,-131],[302,-98],[258,-98]],a.glass);rect(g,288,-54,19,13,'#f2e7c5',3);for(const x of [-222,-165,164,217])wheel(g,x,-23,23,expandedWheelPhase(a));rect(g,-303,-24,608,6,frame);}
function motorcycle(g,a){wheelPair(g,a);seg(g,[[-81,-32],[-19,-91],[43,-78],[83,-32]],10,frame);seg(g,[[-81,-32],[22,-34],[43,-78]],9,steel);seg(g,[[83,-32],[48,-122]],9,steel);seg(g,[[48,-122],[67,-125]],7,frame);rect(g,-42,-105,55,12,frame,5);path(g,a.body,p=>{p.moveTo(-5,-98);p.quadraticCurveTo(30,-120,52,-93);p.lineTo(38,-74);p.lineTo(-8,-76);});rect(g,-8,-72,39,36,'#6d858f',7);for(let i=0;i<4;i++)rect(g,-4,-67+i*7,30,3,frame);seg(g,[[-9,-35],[-57,-35],[-89,-53]],7,steel);circle(g,65,-101,12,'#f4e3b9');rect(g,-93,-87,22,7,red,3);}
function helicopter(g,a){
 const b=a.body;poly(g,[[30,-128],[184,-140],[214,-154],[227,-143],[212,-113],[28,-87]],shade(b,-.16));
 path(g,b,p=>{p.moveTo(-207,-54);p.quadraticCurveTo(-235,-88,-191,-133);p.quadraticCurveTo(-169,-162,-99,-160);p.lineTo(41,-160);p.quadraticCurveTo(115,-150,114,-91);p.quadraticCurveTo(101,-47,52,-42);p.lineTo(-169,-42);p.quadraticCurveTo(-199,-42,-207,-54);});
 path(g,a.glass,p=>{p.moveTo(-207,-90);p.quadraticCurveTo(-190,-146,-125,-148);p.lineTo(-101,-148);p.lineTo(-111,-90);});
 window(g,-91,-149,101,60,a);window(g,21,-145,63,55,a);rect(g,-93,-152,4,99,frame);rect(g,-11,-80,19,5,frame,2);rect(g,-203,-79,303,9,a.trim,2);
 seg(g,[[-145,-42],[-150,-8],[53,-8],[60,-42]],7,frame);seg(g,[[-177,-4],[91,-4]],8,steel);
 seg(g,[[-27,-161],[-27,-177]],9,frame);const phase=expandedRotorPhase(a),rx=95+113*Math.abs(Math.cos(phase));rect(g,-27-rx,-181,2*rx,6,frame,3);if(a.rpm>0)ellipse(g,-27,-178,208,5,alpha(pale,.23));circle(g,-27,-177,7,steel);
 g.save();g.translate(210,-132);g.rotate(phase*2);seg(g,[[-17,0],[17,0]],5,frame);seg(g,[[0,-17],[0,17]],5,frame);g.restore();circle(g,210,-132,5,steel);
}
function bed(g,a){const b=a.body;for(const x of [-135,135]){rect(g,x-9,-105,18,88,steel,4);wheel(g,x,-10,10,0);}rect(g,-160,-63,320,13,frame,4);rect(g,-169,-101,338,38,b,8);rect(g,-161,-123,322,27,'#e2e8df',9);rect(g,-154,-144,83,24,'#f1eadb',11);rect(g,-66,-123,222,26,'#93b9b8',8);rect(g,-180,-169,16,107,frame,4);rect(g,164,-145,14,81,frame,4);seg(g,[[-102,-127],[-102,-150],[90,-150],[90,-127]],6,steel);}
function wheelchair(g,a){wheel(g,-33,-50,50,expandedWheelPhase(a));wheel(g,68,-19,19,expandedWheelPhase(a,19));seg(g,[[-66,-157],[-65,-100],[-13,-44],[68,-19]],8,frame);seg(g,[[-65,-99],[38,-99],[45,-44],[68,-39]],8,steel);rect(g,-72,-169,15,69,a.body,5);rect(g,-65,-111,97,13,a.body,5);seg(g,[[-72,-157],[-91,-157]],8,frame);seg(g,[[-58,-125],[26,-125]],7,frame);seg(g,[[49,-27],[86,-27]],7,frame);circle(g,-33,-50,7,pale);}
function monitor(g,a){rect(g,-12,-155,24,140,steel,4);rect(g,-64,-12,128,8,frame,4);wheel(g,-49,-7,7,0);wheel(g,49,-7,7,0);rect(g,-70,-228,140,84,a.body,9);rect(g,-59,-217,118,59,'#173c43',5);const points=[];for(let i=0;i<39;i++){const x=-54+i*2.8,p=((i/38*3+a.time*1.2)%1+1)%1;const y=p<.18?0:p<.24?-9:p<.3?20:p<.38?-18:p<.5?6:0;points.push([x,-188+y]);}seg(g,points,2.5,'#79d4b2');circle(g,52,-152,3,'#66bba1');rect(g,-25,-153,33,3,steel,1);}
function desk(g,a){for(const x of [-133,117])rect(g,x,-155,18,155,frame,4);rect(g,-153,-152,306,62,shade(a.body,-.17),4);rect(g,-162,-169,324,10,a.body,4);rect(g,-162,-160,324,7,shade(a.body,-.20));rect(g,44,-147,102,47,shade(a.body,.05),3);rect(g,75,-136,36,5,frame,2);}
function chair(g,a){rect(g,-11,-108,22,91,steel,5);seg(g,[[-77,-11],[0,-16],[77,-11]],9,frame);for(const x of [-77,0,77])wheel(g,x,-8,8,0);rect(g,-89,-211,58,111,a.body,12);rect(g,-78,-125,155,19,a.body,8);seg(g,[[-45,-111],[-45,-157],[30,-157]],7,frame);seg(g,[[58,-106],[58,-142]],6,frame);}
function laptop(g,a){rect(g,-61,-99,122,85,frame,6);rect(g,-55,-92,110,72,a.glass,3);rect(g,-50,-85,100,5,alpha(pale,.28),2);for(let j=0;j<4;j++)rect(g,-47,-70+j*10,64-j*8,3,'#a9c6c5',1);poly(g,[[-61,-14],[61,-14],[72,-4],[72,0],[-72,0],[-72,-4]],a.body);rect(g,-20,-8,40,4,frame,1);}
function suitcase(g,a){seg(g,[[-19,-122],[-19,-153],[19,-153],[19,-122]],6,steel);rect(g,-59,-128,118,113,a.body,12);for(const x of [-35,-12,12,35])rect(g,x,-115,4,88,shade(a.body,.15),2);rect(g,-59,-31,118,7,shade(a.body,-.23));for(const x of [-36,36])wheel(g,x,-9,9,0);rect(g,-15,-127,30,6,frame,2);}
const painters={ambulance,'delivery-truck':truck,'commuter-train':train,motorcycle,helicopter,'hospital-bed':bed,wheelchair,'medical-monitor':monitor,'office-desk':desk,'office-chair':chair,laptop,suitcase};
export function drawExpandedAsset(g,a){check(a);g.save();try{g.translate(a.x,a.y);g.rotate(a.rotation);g.scale(a.scale*a.facing,a.scale);if(a.shadow)ellipse(g,0,-2,a.s.width*.43,Math.min(8,a.s.height*.045),alpha('#172a35',.23));if(a.s.category==='building')building(g,a);else painters[a.id](g,a);}finally{g.restore();}return a;}
