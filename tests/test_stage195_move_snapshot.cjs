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


// Exact old algorithm, independent of the candidate implementation.
const original=`function oldMove(a,dx,dz,r=.23,measure=false){
 if(!Number.isFinite(dx)||!Number.isFinite(dz))return;
 const player=!!game&&a===game.p;
 const enemy=!player&&!!a.maxhp&&(!!a.type||a.boss);
 const length=Math.hypot(dx,dz),steps=Math.max(1,Math.ceil(length/Math.max(.13,r*.72)));
 const sx=dx/steps,sz=dz/steps;let travelled=0;
 for(let i=0;i<steps;i++){
  const startX=a.x,startZ=a.z;
  for(const [ax,az] of [[sx,0],[0,sz]]){
   if(ax===0&&az===0)continue;
   const x=a.x+ax,z=a.z+az,feet=Number.isFinite(a.feetY)?a.feetY:worldTerrainFootprint(a.x,a.z,r);
   const walking=player?!!a.grounded&&!a.flying:enemy?!a.airborne:true;
   const blockers=player||enemy?worldActorBlockers(a,r,player,enemy):[];
   const pose=oldAdvance(a.x,a.z,x,z,r,feet,walking,enemy&&!a.airborne,player?PLAYER_SOLID_HEIGHT:enemy?enemyBodyHeight(a):0,blockers);
   if(!pose)continue;a.x=pose.x;a.z=pose.z;a.feetY=pose.feet;
   if(player&&walking&&!pose.grounded){a.grounded=false;a.vy=0;}
  }if(measure)travelled+=Math.hypot(a.x-startX,a.z-startZ);
 }if(measure)return travelled;
}`;
vm.runInContext(original,c);
vm.runInContext(`function oldAdvance(x,z,X,Z,r,feet,grounded,strictDrop,height,blockers=[]){
 const plan=t=>worldActorSweepPlan(x,z,x+(X-x)*t,z+(Z-z)*t,r,feet,grounded,strictDrop,height,blockers);
 const whole=plan(1);if(whole)return {...whole,x:X,z:Z,complete:true};
 const first=plan(1/4096);if(!first)return null;
 let lo=1/4096,hi=1,best=first;
 for(let i=0;i<12;i++){const t=(lo+hi)/2,q=plan(t);if(q){lo=t;best=q;}else hi=t;}
 return best&&lo>1e-5?{...best,x:x+(X-x)*lo,z:z+(Z-z)*lo,complete:false}:null;
}`,c);
let seed=195;const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
let calls=0,oldCalls=0,newCalls=0;const real=c.worldActorBlockers;c.worldActorBlockers=(...args)=>{calls++;return real(...args);};
for(let i=0;i<900;i++){
 const tower=towers[i%towers.length],X=C+tower.dx-2.45+(rnd()-.5)*6,Z=C+tower.dz+2.45+(rnd()-.5)*6,Y=[0,6,12][i%3];
 const actor={...place(X,Z,Y,.3+rnd()*.45),grounded:true,vy:0,airborne:i%7===0};
 const player=i%5===0,dx=(rnd()-.5)*(i%2? .12:1.5),dz=i%9===0?0:(rnd()-.5)*(i%2?.12:1.5),r=player?.23:c.enemyBodyRadius(actor);
 const others=Array.from({length:32},(_,k)=>({...place(X+(rnd()-.5)*(k<6?3:90),Z+(rnd()-.5)*(k<6?3:90),Y+(k%3===0?6:0),.24+rnd()*.5),dead:k%17===0}));
 const a={...actor},b={...actor};const setup=e=>{game(e,player?e:{x:X+1,z:Z+1,feetY:Y});c.game.enemies=player?[...others]:[e,...others];};
 setup(a);calls=0;const v=c.oldMove(a,dx,dz,r,true);oldCalls+=calls;
 setup(b);calls=0;const w=c.tryMoveEntity(b,dx,dz,r,true);newCalls+=calls;
 ok(JSON.stringify(a)===JSON.stringify(b),'identical pose '+i);ok(Object.is(v,w),'identical movement budget '+i);
}
c.worldActorBlockers=real;
// Fresh snapshots between independent actors: a moved neighbour must be seen.
const a=place(x,z,6,.42),b=place(x+2,z,6,.42);game(a,{x:54.5,z:54.5,feetY:0});c.game.enemies=[a,b];
const q1=c.worldActorBlockers(a,c.enemyBodyRadius(a),false,true);b.x+=1;const q2=c.worldActorBlockers(a,c.enemyBodyRadius(a),false,true);ok(q2[0].x===q1[0].x+1,'no cross-call cache');
// Count snapshots at the real move boundary, including a different caller and
// a zero-length request. Other positions are changed between invocations.
const originalBlockers=c.worldActorBlockers;let samples=[];
c.worldActorBlockers=(...args)=>{const list=originalBlockers(...args);samples.push(list.map(v=>v.x));return list;};
c.tryMoveEntity(a,.01,.01,c.enemyBodyRadius(a));b.x+=.5;c.tryMoveEntity(a,.01,.01,c.enemyBodyRadius(a));c.tryMoveEntity(a,0,0,c.enemyBodyRadius(a));
ok(samples.length===2&&samples[1][0]===samples[0][0]+.5,'fresh actual per-call snapshots; zero motion no allocation');c.worldActorBlockers=originalBlockers;
console.log('STAGE195 SNAPSHOTS' ,checks,'old',oldCalls,'new',newCalls);ok(newCalls<=900&&newCalls<oldCalls*.65,'snapshot workload reduction');
// Test the prefix optimization separately, including a blocker crossing
// the segment, vertical separation, existing overlap and long empty runs.
let visits=0,oldVisits=0,newVisits=0;const realFilter=c.worldSweepNearbyBlockers;
c.worldSweepNearbyBlockers=(...args)=>{if(args[4].length>=4)visits+=args[4].length;return realFilter(...args);};
for(let i=0;i<600;i++){
 const A=x+(rnd()-.5)*2,B=z+(rnd()-.5)*2,U=A+(rnd()-.5)*1.5,V=B+(rnd()-.5)*1.5;
 const blockers=Array.from({length:40},(_,k)=>({x:A+(rnd()-.5)*(k<3?1.5:90),z:B+(rnd()-.5)*(k<3?1.5:90),feet:k%4===0?12:6,height:1.68,radius:.22+rnd()*.4}));
 visits=0;const old=c.oldAdvance(A,B,U,V,.23,6,true,true,1.68,blockers);oldVisits+=visits;
 visits=0;const next=c.worldActorAdvance(A,B,U,V,.23,6,true,true,1.68,blockers);newVisits+=visits;
 ok(JSON.stringify(old)===JSON.stringify(next),'identical prefix '+i);
}
c.worldSweepNearbyBlockers=realFilter;console.log('STAGE195 FILTER VISITS',oldVisits,newVisits);ok(newVisits<oldVisits,'fewer broadphase visits');
console.log('STAGE195 PASS',checks);
