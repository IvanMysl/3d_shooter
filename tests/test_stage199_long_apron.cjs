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
const armEnd=Number(process.env.ARM_END)||2.2,halfWidth=Number(process.env.HALF_WIDTH)||.55;
const arms=process.env.ARMS?.split(',').map(Number)||Array(4).fill(armEnd);let wall=0;
for(const sx of [-1,1])for(const sz of [-1,1]){
 const end=arms[wall++],xs=[X+sx*halfWidth,X+sx*end],zs=[Z+sz*halfWidth,Z+sz*end];c.worldSolidBox([],Math.min(...xs),0,Math.min(...zs),Math.max(...xs),4,Math.max(...zs),[1,1,1]);
}
// Missing exit: a true closed arm must never be treated as traversable.
if(process.env.CLOSED_EXIT){ok(!!process.env.THREE_STREAMS,'closed arm fixture');c.worldSolidBox([],X-halfWidth,0,Z+1.25,X+halfWidth,4,Z+1.55,[1,1,1]);}
let scenarios=0,maxProbes=0,maxBatches=0;
for(const mixed of (process.env.MIXED!==undefined?[process.env.MIXED==='1']:[false,true]))for(const memory of (process.env.MEMORY!==undefined?[process.env.MEMORY==='1']:[false,true]))
for(const fps of (process.env.FPS?[Number(process.env.FPS)]:[30,60,120]))for(const reverse of (process.env.ORDER?[process.env.ORDER==='reverse']:[false,true]))for(const n of (process.env.N?[Number(process.env.N)]:[8])){
 const starts=[[-3,0],[3,0],[0,-3],[0,3],[0,-3.8],[0,3.8],[-3.8,0],[3.8,0],[0,-4.6],[0,4.6],[-4.6,0],[4.6,0]].filter(([x,z])=>!process.env.THREE_STREAMS||z<=0).slice(0,n).map(([x,z])=>process.env.THREE_STREAMS?[Math.max(-4.45,Math.min(4.45,x)),Math.max(-4.45,Math.min(4.45,z))]:[x,z]),actors=starts.map(([x,z],i)=>({...place(X+x*(Math.hypot(x,z)===3?(Number(process.env.INBOUND_FACTOR)||.5):1),Z+z*(Math.hypot(x,z)===3?(Number(process.env.INBOUND_FACTOR)||.5):1),0,.42),id:i+1,...(mixed?{radius:[.36,.48,.42,.39,.53,.45,.46,.38][i%8]}:{})})),goals=starts.map(([x,z])=>({x:X-x,z:Z-z,feetY:0,grounded:true,aiMemory:memory}));
 game(actors[0],{x:54.5,z:54.5,feetY:6});c.game.enemies=reverse?[...actors].reverse():actors;const reached=new Set();let used=false,usedExtended=false,usedCompact=false,usedClearance=false,steps=0;
 if(process.env.PLAN_ONLY){const initial=actors.map(a=>[a.x,a.z,a.feetY]);const sweep=c.worldActorSweepPlan,movePlan=c.worldActorMovePlan,motionProbes=c.worldMotionProbes;let sweepCount=0,poseCount=0,boundaryCount=0;c.worldActorSweepPlan=(...args)=>{sweepCount++;return sweep(...args);};if(process.env.TRACE_COUNTS){c.worldActorMovePlan=(...args)=>{poseCount++;return movePlan(...args);};c.worldMotionProbes=(...args)=>{boundaryCount++;return motionProbes(...args);};}c.game.t=1;for(const a of c.game.enemies)c.cityDenseHeading(a,goals[actors.indexOf(a)],1);const plan=ev('game.enemies.map(a=>cityDenseMember.get(a)).find(Boolean)');console.log('PLAN ONLY',n,plan?.members.length||0,plan?.probes??0,!!plan?.extended,'physical sweeps',sweepCount);ok(sweepCount<=600+3*n,'physical sweep bound including initial classification');if(process.env.CLOSED_EXIT)ok(sweepCount>0,'closed exit rejected after real geometry checks');ok(actors.every((a,i)=>a.x===initial[i][0]&&a.z===initial[i][1]&&a.feetY===initial[i][2]),'planning never moves actors');c.worldActorSweepPlan=sweep;c.worldActorMovePlan=movePlan;c.worldMotionProbes=motionProbes;if(process.env.TRACE_COUNTS)console.log("TRACE WORK",poseCount,boundaryCount);if(process.env.EXPECT_COMPACT)ok(plan?.compactParking===true,"compact fallback used");if(process.env.EXPECT_CLEARANCE){ok(plan?.arrivalClearance===true,"clearance fallback used");ok(plan.batches.every(b=>b.every(a=>Math.hypot(a.q.x-a.from.x,a.q.z-a.from.z)>1e-8)),"nonempty direct actions");ok(actors.every(a=>plan.batches.flat().filter(v=>v.a===a&&v.final).length===1),"one final action per direct member");}if(process.env.SIGNATURE&&plan)console.log(JSON.stringify(plan.batches.map(b=>b.map(a=>[a.a.id,a.from,a.q,a.final]))));if(process.env.EXPECT_NO_PLAN){ok(!plan,'unresolved configuration safely rejected');ok(!ev('cityDenseActive.get(game)?.size'),'no partial plan committed');}else ok(plan&&(process.env.LEGACY?!plan.extended:plan.extended)&&plan.members.length===n&&plan.probes<=600,'all participants reserved within the original probe limit');if(process.env.CHECK_CLEARANCE_LIFECYCLE){ok(!!plan?.arrivalClearance,'direct lifecycle fixture');c.cityDenseHeading(actors[0],{...goals[0],x:goals[0].x+.6},1);c.cityDensePrune(c.game,1);ok(!ev('cityDenseActive.get(game)?.size')&&actors.every(a=>{c.a=a;return !ev('cityDenseMember.has(a)');}),'changed direct goal releases all members');ok(actors.every((a,i)=>a.x===initial[i][0]&&a.z===initial[i][1]&&a.feetY===initial[i][2]),'canceled plan moves nobody');}scenarios++;continue;}

 for(let j=0;j<fps*65;j++){
  c.game.t+=1/fps;steps++;
  for(const a of c.game.enemies){const i=actors.indexOf(a);if(reached.has(i))continue;const p=goals[i],h=c.enemyHeading(a,p),d=Math.min((mixed?[1.8,1.45,2.1,1.6,1.3,1.9,1.55,2.2][i%8]:1.8)/fps,h.cityStep??Infinity),ax=a.x,az=a.z;c.enemyMove(a,h.dx*d,h.dz*d);ok(valid(a),'intersection hull');ok(Math.hypot(a.x-ax,a.z-az)<=d+1e-8,'intersection budget');if(Math.hypot(a.x-p.x,a.z-p.z)<(memory?.70:.20)){c.a=a;if(!ev('cityDenseMember.get(a)?.extended&&!cityDenseMember.get(a)?.done.has(a)'))reached.add(i);}}
  for(let i=0;i<n;i++)for(let k=i+1;k<n;k++)ok(Math.hypot(actors[i].x-actors[k].x,actors[i].z-actors[k].z)>=c.enemyCrowdRadius(actors[i])+c.enemyCrowdRadius(actors[k])-.006-1e-7,'intersection crowd');const plan=ev('typeof cityDenseMember!=="undefined"&&game.enemies.map(a=>cityDenseMember.get(a)).find(Boolean)');if(plan){used=true;usedExtended||=!!plan.extended;usedCompact||=!!plan.compactParking;usedClearance||=!!plan.arrivalClearance;maxProbes=Math.max(maxProbes,plan.probes);maxBatches=Math.max(maxBatches,plan.batches.length);}if(reached.size===n)break;
 }
 console.log('DENSE',fps,reverse,n,mixed?'mixed':'same',memory?'memory':'direct',reached.size+'/'+n,'time',+(steps/fps).toFixed(3),'plan',used);if(!process.env.DIAGNOSTIC){ok(reached.size===n,'all robots reach their goals');ok(used&&(process.env.LEGACY?!usedExtended:usedExtended),'expected reservation exercised');ok(actors.every((a,i)=>Math.hypot(a.x-goals[i].x,a.z-goals[i].z)<(memory?.70:.20)),'all final positions inside their bands');ok(!ev('cityDenseActive.get(game)?.size'),'completed plan released');if(process.env.EXPECT_COMPACT)ok(usedCompact,'compact parking exercised');if(process.env.EXPECT_CLEARANCE)ok(usedClearance,'arrival clearance fallback exercised');}scenarios++;
}
console.log('STAGE199 LONG APRON',scenarios,'scenarios',checks,'checks','max probes',maxProbes,'max batches',maxBatches,process.env.DIAGNOSTIC?'SAFETY ONLY':'PASS');

if(process.env.LIFECYCLE){
 function setup(reason){
  const n=Number(process.env.N)||8,starts=[[-3,0],[3,0],[0,-3],[0,3],[0,-3.8],[0,3.8],[-3.8,0],[3.8,0],[0,-4.6],[0,4.6],[-4.6,0],[4.6,0]].slice(0,n);
  const actors=starts.map(([x,z],i)=>({...place(X+x*(i<4?.5:1),Z+z*(i<4?.5:1),0,.42),id:i+1})),goals=starts.map(([x,z])=>({x:X-x,z:Z-z,feetY:0,grounded:true,aiMemory:true}));
  game(actors[0],{x:54.5,z:54.5,feetY:6});c.game.enemies=actors;c.game.t=1;
  for(let i=0;i<n;i++)c.cityDenseHeading(actors[i],goals[i],1);
  c.actors=actors;const plan=ev('cityDenseMember.get(actors[0])');ok(plan?.extended&&plan.members.length===n,'extended lifecycle '+reason);if(process.env.EXPECT_COMPACT)ok(plan.compactParking===true,'compact lifecycle '+reason);
  ok(plan.probes<=600,'shared probe budget');ok(plan.batches.every(b=>b.every(a=>Math.hypot(a.q.x-a.from.x,a.q.z-a.from.z)>1e-8)),'no zero-length actions');
  ok(actors.every(a=>plan.batches.flat().filter(v=>v.a===a&&v.final).length===1),'one final action per member');
  return {actors,goals,plan};
 }
 const reasons=['death','removed','stun','floor','radius','height','geometry','stale','goal','memory-mode','clock','timeout','off-segment','no-progress','external-motion','old-pair'];
 for(const reason of reasons){
  const {actors,goals,plan}=setup(reason),a=actors[0],active=plan.batches[plan.index][0].a;c.actor=a;
  switch(reason){
   case 'death':a.dead=true;break;case 'removed':c.game.enemies=c.game.enemies.slice(1);break;
   case 'stun':a.stun=.1;break;case 'floor':a.feetY=6;break;case 'radius':a.radius*=1.2;break;case 'height':a.type='sniper';break;
   case 'geometry':c.game.nodesDestroyed=1;break;case 'stale':c.game.t=1.23;break;
   case 'goal':c.cityDenseHeading(a,{...goals[0],x:goals[0].x+1},1);break;
   case 'memory-mode':c.cityDenseHeading(a,{...goals[0],aiMemory:false},1);break;
   case 'clock':c.game.t=.9;break;case 'timeout':c.game.t=77;break;case 'off-segment':active.x+=2;active.z+=2;break;
   case 'no-progress':c.game.t=3.1;ev('for(const a of game.enemies)cityDenseGoal.get(a).time=game.t');break;
   case 'external-motion':{const at=plan.batches.findIndex(b=>b.length<actors.length);ok(at>=0,'waiting member exists');for(let k=0;k<at;k++)for(const act of plan.batches[k]){Object.assign(act.a,act.q);plan.poses.set(act.a,{...act.q});act.done=true;if(act.final)plan.done.add(act.a);}plan.index=at;const waiting=actors.find(o=>!plan.batches[at].some(v=>v.a===o));ok(!!waiting&&c.cityDenseValid(plan,1),'valid waiting-member fixture');waiting.x+=2;waiting.z+=2;break;}case 'old-pair':ev('cityTrafficPair.set(actor,{game})');break;
  }
  c.cityDensePrune(c.game,c.game.t);ok(ev('actors.every(a=>!cityDenseMember.has(a))'),'cancel '+reason);ok(ev('!cityDenseActive.get(game)?.size'),'active set cleared '+reason);
 }
 const {actors,goals,plan}=setup('transit');const act=plan.batches[0][0],a=act.a,i=actors.indexOf(a);
 const h=c.cityDenseHeading(a,goals[i],1);ok(h.cityTransit&&h.cityStep>0&&!act.final,'verified transit flag');
 const old=c.game;c.old=old;c.game={...old};c.cityDenseHeading(a,goals[i],1);ok(ev('actors.every(a=>!cityDenseMember.has(a))&&!cityDenseActive.get(old)?.size'),'new game releases reservation');
 console.log('STAGE199 LIFECYCLE',reasons.length+1,'cancellations + transit and action invariants PASS',checks,'total checks');
}
