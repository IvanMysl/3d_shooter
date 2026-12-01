'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const ROOT=process.env.STAGE_SOURCE_ROOT||path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(ROOT,'src',f),'utf8');
const c={Math,console,Number,Set,Map,Array,Float32Array,Int8Array,Int16Array,Int32Array,Uint8Array,
 TAU:Math.PI*2,hypot:Math.hypot,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),rand:(a,b)=>a+(b-a)*.51,
 mapSize:0,mapCells:[],mapRooms:[],mapFeatures:[],legacyResumeSector:-1,legacyResumeDivisor:18,
 glReady:true,touchOnly:false,gl:{deleteBuffer(){}},worldMesh:null,worldChunks:[],meshStats:{},
 toMesh:v=>({b:{},n:v.length/10}),box(){},quad(){},rcolor:v=>v,
 save:{settings:{quality:1,audio:false,flightVertical:1}},sound(){},burst(){},toast(){},refreshFlightButtons(){},
 input:{keys:{},jumpHeld:false,jumpQueued:false,flyUp:false},arsenalOpened:false,navField:null,navClock:0,
 flightSpeedMultiplier:()=>1,normalizeFlightThrottle:()=>1,
 themes:Array.from({length:18},()=>({wall:[.25,.29,.32],floor:[.15,.18,.20],accent:[.2,.8,.75]})),
 enemies:{scout:{hp:100,radius:.48,speed:1,damage:5,range:10,color:[1,.5,.2],score:5}},
 bossNames:['boss'],robotPalette(){},game:null,mpMatch:null};
vm.createContext(c);
const loadout=read('12a-loadout-economy.js');
vm.runInContext(loadout.slice(loadout.indexOf('const JETPACK_CATALOG='),loadout.indexOf('const FLIGHT_MOD_MAX_LEVEL=')),c);
for(const f of ['03-height-and-collision.js','04a-static-world-solids.js','04-map-generation.js','05-world-mesh.js',
 '13-enemy-navigation-spawn.js','13a-enemy-world-navigation.js','14-combat-raycast.js'])vm.runInContext(read(f),c,{filename:f});
let checks=0;function ok(x,msg){assert.ok(x,msg);checks++;}
c.buildMap(100);
const props=vm.runInContext('finalArenaPropBoxes()',c),towers=vm.runInContext('FINAL_CITY_TOWERS',c),stats=vm.runInContext('worldSolidStats()',c),C=109/2;
const ev=s=>vm.runInContext(s,c);
const make=(x,z,y,radius=.48)=>({id:7,x,z,feetY:y,radius,type:'scout',hp:100,maxhp:100,orbit:1});
const game=(e,p)=>{c.game={sector:100,t:0,p,enemies:[e],nodes:[],devices:[],nodesDestroyed:0,mission:{type:'purge'}};};
const center=towers[0],x=C+center.dx-2.45,z=C+center.dz+2.45;
// Real upper landing, two seekers and a stationary ally occupying the goal.
const goal={x,z,feetY:6,grounded:true};
const place=(X,Z,Y,r=.48,type='scout',boss=false)=>({...make(X,Z,Y,r),type,boss});
const valid=a=>!c.collide(a.x,a.z,c.enemyBodyRadius(a))&&!c.worldSolidBodyCollision(a.x,a.z,c.enemyBodyRadius(a),a.feetY,c.enemyBodyHeight(a))&&Math.abs(c.worldActorGround(a.x,a.z,c.enemyBodyRadius(a),a.feetY)-a.feetY)<.045;

// A deterministic adversarial fan: force all candidate poses to fail, while
// the genuine known goal and actor coordinates are on the city landing.
// Probe instrumentation is local to this test; the physical dense crowd
// regression runs separately, unmodified.
if(!process.env.CASE||process.env.CASE==='fan')for(const fps of [30,60,120]){
 const seekers=Array.from({length:12},(_,i)=>place(x-2,z+1.5,6));
 seekers.forEach((a,i)=>a.id=i+100);const block=place(x,z,6);block.id=300;
 game(seekers[0],{x:54.5,z:54.5,feetY:0});c.game.enemies=[...seekers,block];
 const original=c.cityStandingPose;let active=-1;const seen=seekers.map(()=>[]);
 c.cityStandingPose=(X,Z,Y,r,h)=>{
  if(active>=0&&Math.hypot(X-x,Z-z)>1e-7)seen[active].push(X.toFixed(6)+','+Z.toFixed(6));
  return false;
 };
 try{
  for(let j=0;j<Math.ceil(fps*.31);j++){
   c.game.t=j/fps;
   for(let i=0;i<seekers.length;i++){active=i;c.cityArrivalHeading(seekers[i],goal);ok(ev('cityArrivalWork')<=24,'budget cap');}
  }
 }finally{c.cityStandingPose=original;}
 console.log('FAN',fps,seen.map(v=>[v.length,new Set(v).size]));
 ok(seen.every(v=>v.length===16&&new Set(v).size===16),'each fan tests each candidate exactly once before cooldown');
 // Inactive queued owners must expire. A world revision discards reservations.
 c.game.t+=1;c.cityNavRefresh();
 ok(ev('cityArrivalQueue.size')===0&&ev('cityArrivalReserved.size')===0,'inactive queues released');
}
// A real pending queue (not an already completed fan) must release dead,
// stale and invalidated requests before reserving future work.
if(!process.env.CASE||process.env.CASE==='fan'){
 const actors=Array.from({length:12},(_,i)=>({...place(x-2,z+1.5,6),id:500+i}));
 const block=place(x,z,6);game(actors[0],{x:54.5,z:54.5,feetY:0});c.game.enemies=[...actors,block];
 const original=c.cityStandingPose;c.cityStandingPose=()=>false;
 try{
  for(const a of actors)c.cityArrivalHeading(a,goal);
  const pending=ev('cityArrivalQueue');ok(pending.size>0,'pending queue exists');
  const dead=pending.keys().next().value;dead.dead=true;
  c.game.t=1/60;c.cityNavRefresh();c.actor=dead;
  ok(!ev('cityArrivalQueue.has(actor)')&&!ev('cityArrivalReserved.has(actor)'),'dead actor gets no work');
  c.game.t=.5;c.cityNavRefresh();ok(ev('cityArrivalQueue.size')===0&&ev('cityArrivalReserved.size')===0,'unrenewed requests expire');
  for(const a of actors.filter(a=>!a.dead))c.cityArrivalHeading(a,goal);
  ok(ev('cityArrivalQueue.size')>0,'new pending work');
  game(actors[0],{x:54.5,z:54.5,feetY:0});c.cityNavRefresh();ok(ev('cityArrivalQueue.size')===0&&ev('cityArrivalReserved.size')===0,'new world invalidates old requests');
 }finally{c.cityStandingPose=original;}
}
// Real physical dead end: place a four-wall test enclosure on an open street.
if(!process.env.CASE||['failed','portal','rejoin'].includes(process.env.CASE)){
 let street=null;
 for(let Z=10.5;Z<96&&!street;Z+=3)for(let X=10.5;X<96&&!street;X+=3){
  const a=place(X,Z,0);
  if(!valid(a))continue;
  const points=[[X-2,Z-2],[X+2,Z-2],[X-2,Z+2],[X+2,Z+2],[X+4,Z]];
  if(points.every(([A,B])=>valid(place(A,B,0))&&c.worldActorSweepPlan(X,Z,A,B,c.enemyBodyRadius(a),0,true,true,c.enemyBodyHeight(a))?.feet===0))street={x:X,z:Z};
 }
 ok(street,'actual open street');const X=street.x,Z=street.z;
 if(!process.env.CASE||process.env.CASE==='rejoin'){
 const a=place(X,Z,0),target={x:X+4,z:Z,feetY:0,grounded:true};game(a,{x:54.5,z:54.5,feetY:6});c.actor=a;
 let route;for(let i=0;i<500;i++){c.game.t=i/60;c.cityLocalHeading(a,target);route=ev('cityNavStates.get(actor)');if(route.route)break;}
 ok(route.route&&route.route.length>=5,'actual path to street goal');
 c.game.t+=1/60;c.cityLocalHeading(a,target);const oldIndex=route.index;
 const q=route.route[oldIndex+2];ok(q&&Math.hypot(q.x-route.route[oldIndex].x,q.z-route.route[oldIndex].z)>.77,'valid later waypoint');
 const sweep=c.worldActorSweepPlan(a.x,a.z,q.x,q.z,c.enemyBodyRadius(a),a.feetY,true,true,c.enemyBodyHeight(a));
 ok(sweep&&Math.abs(sweep.feet-q.y)<.12,'legal relocation through verified street');
 a.x=q.x;a.z=q.z;a.feetY=q.y;ok(valid(a),'relocated hull valid');
 c.game.t+=1/60;c.cityLocalHeading(a,target);ok(ev('cityNavStates.get(actor)')===route&&route.index>oldIndex,'rejoin later waypoint without discarding route');
 for(let i=0;i<240;i++){
  c.game.t+=1/60;const h=c.cityLocalHeading(a,target),ax=a.x,az=a.z,step=Math.min(1.8/60,h.cityStep??Infinity);c.enemyMove(a,h.dx*step,h.dz*step);
  ok(valid(a)&&Math.hypot(a.x-ax,a.z-az)<=step+1e-8,'safe motion after rejoin');
  if(Math.hypot(a.x-target.x,a.z-target.z)<.9)break;
 }
 ok(Math.hypot(a.x-target.x,a.z-target.z)<.9,'rejoined route reaches destination');
 console.log('REJOIN',oldIndex,route.index,'preserved route');
 }
 if(process.env.CASE!=='rejoin'){
 for(const b of [[X-2,Z-2,X+2,Z-1.8],[X-2,Z+1.8,X+2,Z+2],[X-2,Z-2,X-1.8,Z+2],[X+1.8,Z-2,X+2,Z+2]])c.worldSolidBox([],b[0],0,b[1],b[2],5,b[3],[1,1,1]);
 const a=place(X,Z,0),target={x:X+4,z:Z,feetY:0,grounded:true};game(a,{x:54.5,z:54.5,feetY:6});c.actor=a;
 ok(valid(a)&&valid(place(target.x,target.z,0)),'both poses valid');
 if(process.env.CASE!=='portal'){
 let first;
 for(let i=0;i<500;i++){c.game.t=i/60;c.cityLocalHeading(a,target);first=ev('cityNavStates.get(actor)');if(first.failed)break;}
 console.log('ENCLOSURE',street,first.expanded,first.failed,c.game.t);
 ok(first.failed&&first.heap.length===0&&first.best.size===0,'search exhausted and memory freed');
 const initialTime=c.game.t;
 // Actual legal fallback movements across the enclosed room must not reset
 // the exhausted search on every 0.49m of oscillation.
 for(let j=0;j<60;j++){
  a.x=X+(j%2?.49:-.49);c.game.t=initialTime+(j+1)/60;
  ok(valid(a),'fallback pose valid');c.cityLocalHeading(a,target);
  ok(ev('cityNavStates.get(actor)')===first,'small origin drift cannot restart exhausted search');
  ok(ev('cityNavWork')===0,'no new search work');
 }
 a.x=X+.49;c.game.t=initialTime+1.25;ok(valid(a),'legal new lattice origin');c.cityLocalHeading(a,target);
 const second=ev('cityNavStates.get(actor)');ok(second!==first,'meaningful relocation retries after cooldown');
 for(let i=0;i<500&&!second.failed;i++){c.game.t+=1/60;c.cityLocalHeading(a,target);}
 ok(second.failed&&second.failedOrigins.length===2,'new origin fails independently and both are remembered');
 for(let j=0;j<180;j++){
  a.x=X+(j%2?.49:0);c.game.t+=1/60;c.cityLocalHeading(a,target);
  ok(ev('cityNavStates.get(actor)')===second&&ev('cityNavWork')===0,'oscillation among failed origins cannot restart search');
 }
 a.x=X+1.35;c.game.t+=1.25;c.cityLocalHeading(a,target);
 const fresh=ev('cityNavStates.get(actor)');ok(fresh!==second,'untried origin still gets a retry');
 // A changed goal and world geometry invalidate the old failed result.
 c.game.t+=1/60;c.cityLocalHeading(a,{...target,z:Z+1.5});ok(ev('cityNavStates.get(actor)')!==fresh,'changed observation replans');
 const third=ev('cityNavStates.get(actor)');c.worldSolidBox([],X-1,0,Z+5,X-.8,2,Z+5.2,[1,1,1]);c.game.t+=1/60;c.cityLocalHeading(a,{...target,z:Z+1.5});ok(ev('cityNavStates.get(actor)')!==third,'geometry change invalidates cache');
 }
 if(process.env.CASE!=='failed'){
 // From the same sealed enclosure, a distant upper floor first requests
 // a suggested entry landing. A failed anchor must not pin the goal.
 const b=place(X,Z,0),destination=towers[3],upper={x:C+destination.dx-2.45,z:C+destination.dz+2.45,feetY:6,grounded:true};
 game(b,{x:54.5,z:54.5,feetY:0});c.actor=b;
 ok(Math.hypot(b.x-upper.x,b.z-upper.z)>30&&valid(place(upper.x,upper.z,6)),'distant legal upper goal');
 c.cityLocalHeading(b,upper);const leg=ev('cityNavLegs.get(actor)'),initial=ev('cityNavStates.get(actor)');
 ok(leg?.kind==='entry'&&initial.ty===0,'suggested landing selected');
 for(let i=0;i<500&&!initial.failed;i++){c.game.t+=1/60;c.cityLocalHeading(b,upper);}
 ok(initial.failed,'sealed enclosure exhausts anchor search');
 c.game.t+=1/60;c.cityLocalHeading(b,upper);const actual=ev('cityNavStates.get(actor)');
 ok(actual!==initial&&actual.ty===6&&leg.rejected,'failed anchor falls back to actual known upper goal');
 for(let i=0;i<500&&!actual.failed;i++){c.game.t+=1/60;c.cityLocalHeading(b,upper);}
 ok(actual.failed,'actual goal is also unreachable in sealed enclosure');
 for(let i=0;i<120;i++){c.game.t+=1/60;c.cityLocalHeading(b,upper);ok(ev('cityNavStates.get(actor)')===actual&&ev('cityNavWork')===0,'no anchor/goal retry loop');}
 console.log('PORTAL',initial.expanded,actual.expanded,'both bounded, no loop');
 }
 }
}
console.log('STAGE188',checks,'PASS');
