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


// Physical street scene: a 0.70m-wide corridor with an open bay at each end.
let street=null;
for(let Z=10.5;Z<96&&!street;Z+=3)for(let X=10.5;X<96&&!street;X+=3){
 if([[-4,-2],[-4,2],[4,-2],[4,2],[0,0],[-4,0],[4,0]].every(([dx,dz])=>valid(place(X+dx,Z+dz,0))&&c.worldActorSweepPlan(X,Z,X+dx,Z+dz,.22,0,true,true,1.68)?.feet===0))street={x:X,z:Z};
}
ok(street,'test street');const X=street.x,Z=street.z;
for(const side of [-1,1]){const z1=Z+side*.35,z2=Z+side*.6;c.worldSolidBox([],X-2,0,Math.min(z1,z2),X+2,4,Math.max(z1,z2),[1,1,1]);}
const scenario=process.env.CASE||'all';
if(['all','corridor'].includes(scenario))for(const fps of [30,60,120]){
 const a=place(X-1.5,Z,0),b=place(X+1.5,Z,0);a.id=1;b.id=2;game(a,{x:54.5,z:54.5,feetY:6});c.game.enemies=[a,b];
 let used=false;const goals=[{x:X+3.5,z:Z,feetY:0,grounded:true},{x:X-3.5,z:Z,feetY:0,grounded:true}],actors=[a,b],reached=new Set();
 for(let j=0;j<fps*30;j++){
  c.game.t+=1/fps;
  for(let i=0;i<2;i++){if(reached.has(i))continue;const e=actors[i],p=goals[i],ax=e.x,az=e.z;const h=c.enemyHeading(e,p),d=Math.min(1.8/fps,h.cityStep??Infinity);c.enemyMove(e,h.dx*d,h.dz*d);
   ok(valid(e),'hull');ok(Math.hypot(e.x-ax,e.z-az)<=d+1e-8,'budget');if(Math.hypot(e.x-p.x,e.z-p.z)<.2)reached.add(i);
  }
  ok(Math.hypot(a.x-b.x,a.z-b.z)>=c.enemyCrowdRadius(a)+c.enemyCrowdRadius(b)-.006-1e-7,'crowd');
  if(typeof c.cityTrafficActive==='function'){c.actor=a;used ||= ev('cityTrafficPair.has(actor)');}
  if(reached.size===2)break;
 }
 console.log('CORRIDOR',fps,street,actors.map(e=>[e.x-X,e.z-Z]),reached.size);ok(reached.size===2,'both opposing robots pass');if(fps===120&&typeof c.cityTrafficActive==='function')ok(used,'yield coordination was exercised');
}
// Real game catalog, all nineteen ordinary ground species and elite variants.
if(['all','profiles'].includes(scenario)){
 const text=read('12-arsenal-and-game.js');const catalog=vm.runInNewContext(text.slice(text.indexOf('const enemies='),text.indexOf('const bossNames='))+';({enemies,enemyBehaviorRole})');
 c.enemyBehaviorRole=catalog.enemyBehaviorRole;const types=Object.keys(catalog.enemies).filter(k=>!['drone','skyhunter','skyguard','stormray'].includes(k)&&!catalog.enemies[k].airborne);
 ok(types.length===19,'all ground species');let passed=0;
 for(const type of types.filter(t=>!process.env.TYPE||t===process.env.TYPE))for(const elite of [false,true]){
  const prop=catalog.enemies[type],a=place(X-1.5,Z,0,.42),b=place(X+1.5,Z,0,prop.radius*(elite?1.13:1),type);a.id=1;b.id=2;b.elite=elite;
  const radius=c.enemyBodyRadius(b);if(radius>=.35){ok(c.worldActorSweepPlan(X+3.5,Z,X-3.5,Z,radius,0,true,true,c.enemyBodyHeight(b))===null,'oversize body must not cross narrow corridor');console.log('PHYSICALLY TOO WIDE',type,elite,radius);continue;}
  game(a,{x:54.5,z:54.5,feetY:6});c.game.enemies=elite?[b,a]:[a,b];
  const goals=[{x:X+3.5,z:Z,feetY:0,grounded:true},{x:X-3.5,z:Z,feetY:0,grounded:true}],actors=[a,b],reached=new Set(),speed=[1.38*2.5,prop.speed*2.5*(elite?1.12:1)];
  ok(valid(a)&&valid(b),'initial profile hull');
  for(let j=0;j<60*30;j++){
   c.game.t+=1/60;
   for(const e of c.game.enemies){const i=actors.indexOf(e);if(reached.has(i))continue;const p=goals[i],ax=e.x,az=e.z,h=c.enemyHeading(e,p),d=Math.min(speed[i]/60,h.cityStep??Infinity);c.enemyMove(e,h.dx*d,h.dz*d);
    ok(valid(e),'profile hull '+type);ok(Math.hypot(e.x-ax,e.z-az)<=d+1e-8,'profile budget');if(Math.hypot(e.x-p.x,e.z-p.z)<.23)reached.add(i);}
   ok(Math.hypot(a.x-b.x,a.z-b.z)>=c.enemyCrowdRadius(a)+c.enemyCrowdRadius(b)-.006-1e-7,'profile crowd');if(process.env.DEBUG&&j%Number(process.env.DEBUG)===0){c.actor=a;const s=ev('cityTrafficPair.get(actor)');console.log(j,actors.map(e=>[e.x-X,e.z-Z]),s&&[s.yield.id,s.distance,s.slot,s.ux,s.uz], [...reached]);}if(reached.size===2)break;
  }
  console.log('PROFILE',type,elite,reached.size);ok(reached.size===2,'profile passage '+type+' '+elite);passed++;
 }
 console.log('PROFILE ROUTES',passed);
}
// Compare original exact collision oracle with the broadphase on genuine
// terrain and solid boxes, including vertically separated and overlapping actors.
if(['all','broadphase'].includes(scenario)){
 const original=c.worldActorSweepPlan.toString().replace('function worldActorSweepPlan','function oldSweep').replace('blockers=worldSweepNearbyBlockers(x,z,X,Z,blockers);','');
 vm.runInContext(original,c);const real=c.worldActorPairClear;let calls=0;c.worldActorPairClear=(...args)=>{calls++;return real(...args);};
 let seed=189;const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);let oldCalls=0,newCalls=0;
 try{for(let i=0;i<1800;i++){
  const A=X-4+rnd()*8,B=Z-2+rnd()*4,U=A+(rnd()-.5)*3,V=B+(rnd()-.5)*3,feet=i%4===0?1.2:0,r=.22+rnd()*.4,height=1.68+rnd()*2;
  const blockers=Array.from({length:48},(_,j)=>({x:A+(rnd()-.5)*(j<4?3:90),z:B+(rnd()-.5)*(j<4?3:90),feet:(rnd()-.5)*7,height:.3+rnd()*4,radius:.1+rnd()*1.3}));
  calls=0;const before=c.oldSweep(A,B,U,V,r,feet,true,true,height,blockers);oldCalls+=calls;
  calls=0;const after=c.worldActorSweepPlan(A,B,U,V,r,feet,true,true,height,blockers);newCalls+=calls;
  ok(JSON.stringify(before)===JSON.stringify(after),'identical sweep result '+i);
 }}finally{c.worldActorPairClear=real;}
 console.log('BROADPHASE',oldCalls,newCalls);ok(newCalls<oldCalls*.3,'fewer exact pair tests');
}
if(['all','lifecycle'].includes(scenario)){
 const start=()=>{const a=place(X-.32,Z,0),b=place(X+.35,Z,0);a.id=1;b.id=2;game(a,{x:54.5,z:54.5,feetY:6});c.game.enemies=[a,b];c.enemyMove(a,.04,0);c.game.t+=1/60;c.enemyMove(b,-.04,0);c.actor=a;ok(ev('cityTrafficPair.has(actor)'),'pair created');return [a,b];};
 for(const cancel of ['dead','stale','turn','world','timeout']){
  const [a,b]=start();if(cancel==='dead')b.dead=true;if(cancel==='stale')c.game.t+=.3;if(cancel==='world')c.game.nodesDestroyed++;if(cancel==='timeout'){c.game.t+=15;c.enemyMove(b,-.02,0);}
  c.enemyMove(a,cancel==='turn'?-.02:.02,0);c.actor=a;ok(!ev('cityTrafficPair.has(actor)'),'cancel '+cancel);c.actor=b;ok(!ev('cityTrafficPair.has(actor)'),'both pair entries cleared '+cancel);
 }
}
console.log('STAGE189',checks,'PASS');
