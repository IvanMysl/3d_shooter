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


// Four-way intersection, narrow arms and open central crossing.
let street=null;
for(let Z=10.5;Z<96&&!street;Z+=3)for(let X=10.5;X<96&&!street;X+=3){
 if([[0,0],[-4,-4],[-4,4],[4,-4],[4,4],[-4,0],[4,0],[0,-4],[0,4]].every(([dx,dz])=>valid(place(X+dx,Z+dz,0))&&c.worldActorSweepPlan(X,Z,X+dx,Z+dz,.22,0,true,true,1.68)?.feet===0))street={x:X,z:Z};
}
ok(street,'intersection fixture');const X=street.x,Z=street.z;
const armEnd=Number(process.env.ARM_END)||2,halfWidth=Number(process.env.HALF_WIDTH)||.5;
for(const sx of [-1,1])for(const sz of [-1,1]){
 const xs=[X+sx*halfWidth,X+sx*armEnd],zs=[Z+sz*halfWidth,Z+sz*armEnd];c.worldSolidBox([],Math.min(...xs),0,Math.min(...zs),Math.max(...xs),4,Math.max(...zs),[1,1,1]);
}
let scenarios=0,maxProbes=0,maxBatches=0;
for(const mixed of (process.env.MIXED!==undefined?[process.env.MIXED==='1']:[false,true]))for(const memory of (process.env.MEMORY!==undefined?[process.env.MEMORY==='1']:[false,true]))
for(const fps of (process.env.FPS?[Number(process.env.FPS)]:[30,60,120]))for(const reverse of (process.env.ORDER?[process.env.ORDER==='reverse']:[false,true]))for(const n of (process.env.N?[Number(process.env.N)]:[10,12])){
 const starts=[[-3,0],[3,0],[0,-3],[0,3],[0,-3.8],[0,3.8],[-3.8,0],[3.8,0],[0,-4.6],[0,4.6],[-4.6,0],[4.6,0]].slice(0,n),actors=starts.map(([x,z],i)=>({...place(X+x*(i<4?(Number(process.env.INBOUND_FACTOR)||.5):1),Z+z*(i<4?(Number(process.env.INBOUND_FACTOR)||.5):1),0,.42),id:i+1,...(mixed?{radius:[.36,.48,.42,.39,.53,.45,.46,.38][i%8]}:{})})),goals=starts.map(([x,z])=>({x:X-x,z:Z-z,feetY:0,grounded:true,aiMemory:memory}));
 game(actors[0],{x:54.5,z:54.5,feetY:6});c.game.enemies=reverse?[...actors].reverse():actors;const reached=new Set();let used=false,steps=0;
 if(process.env.PLAN_ONLY){c.game.t=1;for(const a of c.game.enemies)c.cityDenseHeading(a,goals[actors.indexOf(a)],1);const plan=ev('game.enemies.map(a=>cityDenseMember.get(a)).find(Boolean)');console.log('PLAN ONLY',n,plan?.members.length||0);ok(plan&&plan.members.length===n&&plan.probes<=600,'all participants reserved within the original probe limit');scenarios++;continue;}

 for(let j=0;j<fps*65;j++){
  c.game.t+=1/fps;steps++;
  for(const a of c.game.enemies){const i=actors.indexOf(a);if(reached.has(i))continue;const p=goals[i],h=c.enemyHeading(a,p),d=Math.min((mixed?[1.8,1.45,2.1,1.6,1.3,1.9,1.55,2.2][i%8]:1.8)/fps,h.cityStep??Infinity),ax=a.x,az=a.z;c.enemyMove(a,h.dx*d,h.dz*d);ok(valid(a),'intersection hull');ok(Math.hypot(a.x-ax,a.z-az)<=d+1e-8,'intersection budget');if(Math.hypot(a.x-p.x,a.z-p.z)<(memory?.70:.20))reached.add(i);}
  for(let i=0;i<n;i++)for(let k=i+1;k<n;k++)ok(Math.hypot(actors[i].x-actors[k].x,actors[i].z-actors[k].z)>=c.enemyCrowdRadius(actors[i])+c.enemyCrowdRadius(actors[k])-.006-1e-7,'intersection crowd');const plan=ev('typeof cityDenseMember!=="undefined"&&game.enemies.map(a=>cityDenseMember.get(a)).find(Boolean)');if(plan){used=true;maxProbes=Math.max(maxProbes,plan.probes);maxBatches=Math.max(maxBatches,plan.batches.length);}if(reached.size===n)break;
 }
 console.log('DENSE',fps,reverse,n,mixed?'mixed':'same',memory?'memory':'direct',reached.size+'/'+n,'time',+(steps/fps).toFixed(3),'plan',used);if(!process.env.DIAGNOSTIC){ok(reached.size===n,'all robots reach their goals');ok(used,'reservation exercised');}scenarios++;
}
console.log('STAGE198 LARGE JUNCTION',scenarios,'scenarios',checks,'checks','max probes',maxProbes,'max batches',maxBatches,process.env.DIAGNOSTIC?'SAFETY ONLY':'PASS');
// Lifecycle: actual heading registration, bounded reservation, cancellation.
if(!process.env.SKIP_LIFECYCLE&&!process.env.DIAGNOSTIC){
 function setup(change){
  const starts=[[-3,0],[3,0],[0,-3],[0,3],[0,-3.8],[0,3.8],[-3.8,0],[3.8,0],[0,-4.6],[0,4.6],[-4.6,0],[4.6,0]],actors=starts.map(([x,z],i)=>({...place(X+x*(i<4?.5:1),Z+z*(i<4?.5:1),0,.42),id:i+1})),goals=starts.map(([x,z])=>({x:X-x,z:Z-z,feetY:0,grounded:true,aiMemory:true}));
  game(actors[0],{x:54.5,z:54.5,feetY:6});c.game.enemies=actors;c.game.t=1;
  if(change)change(actors,goals);
  for(let i=0;i<actors.length;i++)c.cityDenseHeading(actors[i],goals[i],1);
  c.actor=actors[0];return {actors,goals,plan:ev('cityDenseMember.get(actor)')};
 }
 const reasons=['death','removed','stun','floor','radius','height','geometry','stale','goal','memory-mode','clock','timeout','off-segment','no-progress','external-motion','old-pair'];
 for(const reason of reasons){
  const {actors,goals,plan}=setup();ok(plan&&plan.members.length===12,'plan '+reason);ok(plan.probes<=600,'bounded sweeps');
  const active=plan.batches[plan.index][0].a,other=actors.find(a=>!plan.batches[plan.index].some(v=>v.a===a))||actors[0];
  c.actor=actors[0];
  switch(reason){
   case 'death':actors[0].dead=true;break;
   case 'removed':c.game.enemies=c.game.enemies.slice(1);break;
   case 'stun':actors[0].stun=.1;break;
   case 'floor':actors[0].feetY=6;break;
   case 'radius':actors[0].radius*=1.2;break;
   case 'height':actors[0].type='sniper';break;
   case 'geometry':c.game.nodesDestroyed=1;break;
   case 'stale':c.game.t=1.23;break;
   case 'goal':c.cityDenseHeading(actors[0],{...goals[0],x:goals[0].x+1},1);break;
   case 'memory-mode':c.cityDenseHeading(actors[0],{...goals[0],aiMemory:false},1);break;
   case 'clock':c.game.t=.9;break;
   case 'timeout':c.game.t=77;break;
   case 'off-segment':active.x+=2;active.z+=2;break;
   case 'no-progress':c.game.t=3.1;ev('for(const a of game.enemies)cityDenseGoal.get(a).time=game.t');break;
   case 'external-motion':other.x+=2;other.z+=2;break;
   case 'old-pair':ev('cityTrafficPair.set(actor,{game})');break;
  }
  c.cityDensePrune(c.game,c.game.t);c.actors=actors;
  ok(ev('actors.every(a=>!cityDenseMember.has(a))'),'cancel '+reason);ok(ev('!cityDenseActive.get(game)?.size'),'no active reservation '+reason);
 }
 for(const [name,modify] of [['common goal',(a,g)=>g.forEach(p=>Object.assign(p,{x:X,z:Z}))],['different floor',(a,g)=>a[0].feetY=6],['too few',(a,g)=>{a.splice(4);g.splice(4);}],['guard',(a,g)=>a[0].guardPostId=1]]){
  const {actors,plan}=setup(modify);c.actors=actors;if(name==='guard'||name==='different floor')ok(!ev('cityDenseMember.has(actors[0])'),'exclude '+name);else ok(!plan&&!ev('actors.some(a=>cityDenseMember.has(a))'),'reject '+name);
 }
 // A distant actor scanned first must not consume the local crossing's
 // light-scan allowance. The expensive-plan budget remains global.
 let outsider;
 const isolated=setup((actors,goals)=>{outsider={...place(X+12,Z+12,0,.42),id:99};c.game.enemies=[outsider,...actors];c.cityDenseHeading(outsider,{x:X+17,z:Z+12,feetY:0,aiMemory:true},1);});
 c.outsider=outsider;ok(isolated.plan&&isolated.plan.members.length===12,'unrelated actor cannot starve local plan');ok(!ev('cityDenseMember.has(outsider)'),'outsider not reserved');
 // Check the batch dependency invariant, including same-actor ordering.
 for(const batch of isolated.plan.batches)for(let i=0;i<batch.length;i++)for(let j=i+1;j<batch.length;j++){
  const a=batch[i],b=batch[j],gap=c.enemyCrowdRadius(a.a)+c.enemyCrowdRadius(b.a)+.12;
  ok(a.a!==b.a&&['x','z'].some(k=>Math.max(a.from[k],a.q[k])+gap<Math.min(b.from[k],b.q[k])||Math.max(b.from[k],b.q[k])+gap<Math.min(a.from[k],a.q[k])),'independent concurrent segments');
 }
 const oldGame=c.game;c.oldGame=oldGame;c.actors=isolated.actors;c.game={...oldGame,t:1};c.cityDenseHeading(isolated.actors[0],isolated.goals[0],1);
 ok(ev('actors.every(a=>!cityDenseMember.has(a))&&!cityDenseActive.get(oldGame)?.size'),'new game releases old plan');
 const extended=setup();c.game.t=57;ev('for(const a of game.enemies)cityDenseGoal.get(a).time=game.t;for(const act of cityDenseMember.get(game.enemies[0]).batches[0])act.progress=game.t');c.cityDensePrune(c.game,c.game.t);ok(ev('game.enemies.every(a=>cityDenseMember.has(a))'),'large plan remains valid after old 55 second TTL with fresh goals and progress');
 console.log('STAGE198 LARGE JUNCTION LIFECYCLE',reasons.length+1,'cancellations + 4 exclusions + independent local scan and batches PASS',checks,'total checks');
}
