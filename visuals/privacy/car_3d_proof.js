
// Experimental 3D opening for privacy1 and privacy2.
// Uses the native, version-guarded aiTrends Three.js toolkit only.
function strengthCar3D(T){
  const car=new T.THREE.Group();
  const M=(c,metal=0)=>T.mat(c,{roughness:metal?.34:.72,metalness:metal});
  car.add(T.box(4.4,.55,1.93,M('#286078',.37),0,.71,0));
  car.add(T.box(2.45,.59,1.68,M('#3c6b7e',.28),.11,1.24,0));
  car.add(T.box(1.0,.13,1.72,M('#23394b',.18),-1.60,.47,0));
  // windshield and window panels
  car.add(T.box(.80,.45,1.50,M('#85b4c8',.18),-.85,1.28,.01));
  car.add(T.box(.92,.45,1.55,M('#9dc0c7',.18),.65,1.28,.01));
  for(const x of [-1.5,1.45]){
    for(const z of [-1.01,1.01]){
      const tyre=T.cyl(.37,.37,.19,'#151924',x,.37,z,22);tyre.rotation.x=Math.PI/2;car.add(tyre);
      const cap=T.cyl(.18,.18,.205,'#9da7b3',x,.37,z*1.002,22);cap.rotation.x=Math.PI/2;car.add(cap);
    }
  }
  for(const z of [-.64,.64]){
    car.add(T.box(.13,.17,.33,M('#fff1d6'),-2.22,.85,z));
    car.add(T.box(.12,.13,.30,M('#da5960'),2.22,.84,z));
  }
  car.add(T.box(4.2,.045,.07,M('#d3e7eb'),0,.89,1.004));
  return car;
}
function strengthCarStreet(T,info){
  const st=T.stage({mood:'golden',fov:48,fog:[22,90],keyPos:[-4,11,7],keyIntensity:2.7,ambient:1.08,bloom:.28,shadowSize:24});
  const groundMat=T.mat('#222d3e',{roughness:1});
  st.add(T.ground(150,100,'#232d3c'));
  st.add(T.box(150,.24,8,'#353844',0,-.12,5));
  for(let i=-10;i<=10;i++){
    st.add(T.box(1.55,.012,.10,'#a9a59a',i*4.5,.018,3.2));
  }
  st.add(T.box(65,.20,2.5,'#64717b',0,.11,-5.7));
  for(const x of [-19,-11,-6,6,13,20]){
    const building=T.building(6.4,12+(Math.abs(x)*3)%9,4,{color:x%2?'#293449':'#32475b',win:'#d4a879',lit:.51,seed:Math.abs(x)+13});
    building.position.set(x,0,-15-Math.abs(x%5));st.add(building);
  }
  for(const x of [-7.5,8]){
    st.add(T.cyl(.06,.08,6,'#293447',x,3,-6.0,12));
    const bulb=T.sphere(.19,T.mat('#f3d7a2',{emissive:'#ffd394',emissiveIntensity:1.7}),x,5.92,-6);
    st.add(bulb);
  }
  const car=strengthCar3D(T);
  car.position.set(.27,0,-.05);
  st.add(car);
  const hero=T.figure3D(MAX,{pose:POSES.crouch,rim:'#eac094'});
  hero.position.set(-2.48,0,.25);
  hero.rotation.y=.12;
  st.add(hero);
  const observer=T.figure3D(STRANGER,{pose:POSES.phone,rim:'#a9e6f9',s:.92});
  observer.position.set(3.08,0,1.2);
  observer.rotation.y=Math.PI*.85;
  st.add(observer);
  // A real phone mesh in the witness's raised hand.
  const phone=T.box(.13,.24,.032,T.mat('#0b101a',{metalness:.3,roughness:.2}),3.13,1.26,1.3);
  phone.rotation.z=.08;st.add(phone);
  const lamps=[];
  for(const [x,y,z,color] of [[-4,3,5,0xffad67],[5,3,-6,0x73c9f6]]){
    const light=new T.THREE.PointLight(color,12,14,2);light.position.set(x,y,z);st.add(light);lamps.push(light);
  }
  return {stage:st,car,hero,observer,phone,lamps};
}
function animateStrength3D(s,t,info,T){
  const global=info.globalT;
  const k=ease.inOut(Math.max(0,Math.min(1,global/1.22)));
  const release=ease.inOut(Math.max(0,Math.min(1,(global-2.65)/1.2)));
  const lift=.69*k*(1-release);
  s.car.position.y=lift;
  s.car.rotation.z=-.05*k+.047*release+.006*Math.sin(global*18)*k*(1-release);
  const p=blendPose(POSES.crouch,POSES.ready,k*(1-release));
  // physical hand contact with the lifted front bumper
  p.hF=[73,-76-lift*140];
  p.hB=[66,-85-lift*132];
  p.eF=[43,-120-lift*45];
  p.eB=[27,-125-lift*39];
  s.hero.setPose(p);
  s.observer.setPose(POSES.phone);
  s.phone.rotation.z=.12*Math.sin(global*2.8);
  s.lamps[0].intensity=10+Math.sin(global*3)*1.2;
  // portrait framing, cinematic dolly rather than a fixed flat side view
  const c=s.stage.camera;
  const push= Math.max(0,Math.min(1,global/3.0));
  c.position.set(5.3-2.1*push,3.55-.28*push,12.4-1.35*push);
  c.lookAt(-.1,1.2,.05);
}
for(const id of ['privacy1','privacy2']){
 registerShot(id,{kind:'3d',init:strengthCarStreet,draw:animateStrength3D});
}
