// Data-driven blueprint explainer components. No hand-drawn diagram is needed.
// Use in a registered 2D shot with data={kind:'flow'|'bars'|'line'|'steps',...}.
import { E, S, alpha, shade, circle, ring, seg, rr, text, FONTS, clamp, glow, ease } from './core.js';
import { noteMissingVisual } from './asset-gaps.js';

const finite=n=>typeof n==='number' && Number.isFinite(n);
const safeText=s=>String(s??'').slice(0,80);
const themes=()=>S().ui;
const X=u=>u*E.W, Y=u=>u*E.H;
const line=(g,points,w,c)=>seg(g,points,w,c);
function rounded(g,x,y,w,h,r,color){rr(g,x,y,w,h,r);g.fillStyle=color;g.fill();}
function background(g,opt={}){
 const ui=themes();g.fillStyle=opt.background||ui.bpBg;g.fillRect(0,0,E.W,E.H);
 g.save();g.strokeStyle=alpha(ui.blueprint,.09);g.lineWidth=1;
 const step=Math.max(42,Math.min(140,E.W/24));
 for(let x=step/2;x<E.W;x+=step){g.beginPath();g.moveTo(x,0);g.lineTo(x,E.H);g.stroke();}
 for(let y=step/2;y<E.H;y+=step){g.beginPath();g.moveTo(0,y);g.lineTo(E.W,y);g.stroke();}
 g.restore();
 for(const [x,y] of [[.12,.17],[.86,.77]]){ring(g,X(x),Y(y),28,2,alpha(ui.blueprint,.18));}
}
function node(g,x,y,w,h,title,subtitle,opt={}){
 const ui=themes();rounded(g,x-w/2,y-h/2,w,h,14,ui.card);
 g.strokeStyle=alpha(opt.accent||ui.blueprint,.66);g.lineWidth=2;rr(g,x-w/2,y-h/2,w,h,14);g.stroke();
 text(g,safeText(title),x,y-(subtitle?17:0),{font:FONTS.ui,size:Math.min(36,w*.12),color:ui.cream,weight:900});
 if(subtitle)text(g,safeText(subtitle),x,y+27,{font:FONTS.ui,size:Math.min(23,w*.074),color:ui.blueprint,weight:700});
}
function arrow(g,a,b,col){
 line(g,[a,b],4,col);let angle=Math.atan2(b[1]-a[1],b[0]-a[0]);let radius=17;
 line(g,[[b[0]-Math.cos(angle-.5)*radius,b[1]-Math.sin(angle-.5)*radius],b,
    [b[0]-Math.cos(angle+.5)*radius,b[1]-Math.sin(angle+.5)*radius]],4,col);
}
function flowDiagram(g,data,opt){
 const ui=themes(),nodes=(data.nodes||[]).slice(0,9);
 if(!nodes.length)return;
 const vertical=data.vertical??E.vertical;
 const n=nodes.length;const columns=vertical?1:Math.min(n,3),rows=Math.ceil(n/columns);
 const points=nodes.map((d,i)=>{
   let col=i%columns,row=Math.floor(i/columns);
   let x=X(.15)+col*(X(.7)/Math.max(1,columns-1));if(columns===1)x=X(.5);
   let y=Y(.28)+row*(Y(.54)/Math.max(1,rows-1));if(rows===1)y=Y(.53);
   return [x,y];
 });
 for(let i=0;i<points.length-1;i++){
   const p=points[i],q=points[i+1];
   const diff=(Math.abs(q[1]-p[1])>Math.abs(q[0]-p[0]));
   arrow(g,diff?[p[0],p[1]+55]:[p[0]+X(.09),p[1]],diff?[q[0],q[1]-55]:[q[0]-X(.09),q[1]],alpha(ui.gold,.85));
 }
 points.forEach((p,i)=>node(g,p[0],p[1],columns===1?Math.min(560,X(.64)):Math.min(440,X(.24)),106,
    nodes[i].label||`STEP ${i+1}`,nodes[i].value??'',{accent:i===0?ui.gold:ui.blueprint}));
}
function barsDiagram(g,data){
 const ui=themes(),items=(data.items||[]).filter(d=>finite(d.value)).slice(0,10);
 const max=Math.max(1,...items.map(d=>Math.abs(d.value)));
 if(!items.length)return;
 const left=X(.17),right=X(.87),top=Y(.26),bottom=Y(.84),height=bottom-top;
 const barH=Math.min(68,height/(items.length*1.65)),gap=height/items.length;
 items.forEach((d,i)=>{
   const y=top+i*gap;
   text(g,safeText(d.label),left-X(.024),y+barH/2,{size:Math.min(25,X(.08)),font:FONTS.ui,align:'right',color:ui.cream,weight:800});
   rounded(g,left,y,right-left,barH,7,alpha(ui.blueprint,.12));
   const w=(right-left)*clamp(Math.abs(d.value)/max);
   rounded(g,left,y,Math.max(2,w),barH,7,i===0?ui.gold:ui.blueprint);
   text(g,`${d.value}${data.unit||''}`,Math.min(right-18,left+w+15),y+barH/2,{size:Math.min(25,X(.08)),font:FONTS.ui,
      color:ui.cream,align:w<right-left-120?'left':'right',weight:900});
 });
}
function lineDiagram(g,data){
 const ui=themes(),items=(data.items||[]).filter(d=>finite(d.value)).slice(0,40);
 if(items.length<2)return;
 const vals=items.map(x=>x.value),low=Math.min(...vals),high=Math.max(...vals),span=Math.max(1,high-low);
 const L=X(.17),R=X(.87),T=Y(.30),B=Y(.81);
 for(let i=0;i<5;i++)line(g,[[L,T+(B-T)*i/4],[R,T+(B-T)*i/4]],2,alpha(ui.blueprint,.22));
 const points=vals.map((v,i)=>[L+(R-L)*i/(vals.length-1),B-(v-low)/span*(B-T)]);
 line(g,points,7,ui.gold);
 points.forEach((p,i)=>{circle(g,...p,7,ui.blueprint);if(i===0||i===items.length-1||i%Math.max(1,Math.round(items.length/4))===0)
     text(g,safeText(items[i].label),p[0],B+44,{font:FONTS.ui,size:20,color:ui.cream});});
}
export const BLUEPRINT_KINDS=Object.freeze(['flow','bars','line','steps']);
export function drawBlueprint(g,data,opt={}) {
 if(!data||typeof data!=='object'||Array.isArray(data))throw new TypeError('data object required');
 const requestedKind=data.kind||'flow';
 if(!BLUEPRINT_KINDS.includes(requestedKind)) noteMissingVisual({type:'blueprint',name:requestedKind,
   fallback:Array.isArray(data.items)?'bars':'flow',reason:'No reusable diagram renderer for this kind.',
   suggestion:'Develop a data-driven 2D diagram for this chart type.'});
 const kind=BLUEPRINT_KINDS.includes(requestedKind)?requestedKind:(Array.isArray(data.items)?'bars':'flow');
 const ui=themes();g.save();background(g,opt);
 text(g,safeText(data.title||'EXPLANATION'),X(.5),Y(.115),{font:FONTS.title,size:Math.min(62,X(.065)),color:ui.cream,weight:900});
 if(data.subtitle)text(g,safeText(data.subtitle),X(.5),Y(.183),{font:FONTS.ui,size:Math.min(28,X(.034)),color:ui.blueprint,weight:700});
 if(kind==='flow'||kind==='steps')flowDiagram(g,{...data,vertical:kind==='steps'?true:data.vertical},opt);
 else if(kind==='bars')barsDiagram(g,data);
 else lineDiagram(g,data);
 if(data.footer)text(g,safeText(data.footer),X(.5),Y(.94),{font:FONTS.ui,size:25,color:ui.gold,weight:800});
 g.restore();return {kind,count:(data.nodes||data.items||[]).length};
}
