// The lighthouse workshop: the plan specifies action and geometry, not drawing.
const light={sky:'#193944',horizon:'#cdaa7c',glow:'#f9ddaa',wall:'#536b67',floor:'#3b3642',floorDark:'#1c2531'};
const materials={
 amber:{body:'#d49c48',edge:'#ffe7a6',shade:'#986539'},
 walnut:{body:'#5a4150',edge:'#c18366',shade:'#2e2b36'},
 ocean:{body:'#335167',edge:'#99b3aa',shade:'#1f3549'},
 linen:{body:'#cebd9f',edge:'#e7d7af',shade:'#8f7c6c'},
 moss:{body:'#586458',edge:'#9aa779',shade:'#3c4841'},
};
const q=(id,kind,material,x,y,w,h,extra={})=>({id,kind,material,x,y,w,h,...extra});
export const storyPlan={schema:1,sets:{workshop:{world:{x:-650,y:-720,w:2600,h:1900},floor:700,light,materials,objects:[
 q('west-window','window','ocean',137,255,154,192,{layer:0}),
 q('sea-window','window','ocean',522,219,211,193,{layer:0}),
 q('west-shelf','panel','walnut',148,478,151,183,{layer:4,trim:true}),
 q('shelf-divider','panel','linen',156,553,136,8,{layer:5}),
 q('coast-map','panel','linen',352,247,112,127,{layer:4,trim:true}),
 q('bench','seat','moss',445,528,138,172,{depth:674,shadow:true}),
 q('desk','surface','walnut',605,542,105,158,{depth:682,shadow:true}),
 q('signal-vessel','vessel','amber',618,524,21,18,{depth:682}),
 q('notebook','panel','linen',647,531,43,11,{depth:682}),
 q('sliding-door','door','ocean',742,307,132,393,{layer:5}),
 q('east-post','panel','walnut',939,435,45,265,{depth:760,trim:true}),
]}},shots:[{id:'lighthouse_workshop',set:'workshop',start:0,end:8,line:'The keeper checks the signal, then opens the workshop door.',
 actor:{x:346,scale:1.2,facing:1,depth:700,ink:'#f3ecdc',top:'#287a9c',legs:'#c9d6d2'},
 camera:{mode:'follow',height:640},beats:[
  {type:'walk',to:562.9,end:1.5},{type:'sit',target:'bench',end:2.25},
  {type:'handle-prop',target:'signal-vessel',lift:[580.9,502],end:4.75},
  {type:'stand',end:5.5},{type:'walk',to:709,end:6.65},
  {type:'open-door',target:'sliding-door',end:8}
 ]}]};
