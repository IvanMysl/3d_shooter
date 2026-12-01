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
// Test the optional geometry cache against the ordinary, uncached solver.
// Every sweep uses current blockers; repeated endpoints alone cannot prove safety.
const poseEq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
let seed=0x56abc019;const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const cases=[];
// Real tower landings and shafts at three elevations, actual stair support.
for(const t of towers)for(const y of [0,6,12])for(const r of [.17,.23,.31,.43]){
 const x=C+t.dx-2.45,z=C+t.dz+2.45;
 for(const [dx,dz] of [[.4,0],[0,.4],[-.4,.3],[.7,-.45]])cases.push([x,z,x+dx,z+dz,r,y,true,true,1.68]);
}
// Find a real open street, then register a thin obstacle to exercise rejection.
let street=null;
for(let Z=10.5;Z<96&&!street;Z+=3)for(let X=10.5;X<96&&!street;X+=3){
 if([[0,0],[-4,-4],[-4,4],[4,-4],[4,4],[-4,0],[4,0],[0,-4],[0,4]].every(([dx,dz])=>c.worldActorSweepPlan(X,Z,X+dx,Z+dz,.25,0,true,true,1.68)?.feet===0))street={x:X,z:Z};
}
ok(street,'street exists');const X=street.x,Z=street.z;
const e=make(X,Z,0);game(e,{x:54.5,z:54.5,feetY:6});
c.worldSolidBox([],X+.9,0,Z-.2,X+.94,2,Z+.2,[1,1,1]);
for(let i=0;i<200;i++){
 const x=X+(rng()-.5)*3,z=Z+(rng()-.5)*3,dx=(rng()-.5)*2,dz=(rng()-.5)*2;
 cases.push([x,z,x+dx,z+dz,.14+rng()*.31,[0,.21,1.2,6][i%4],i%5!==0,i%3!==0,[0,.65,1.68,2.4][i%4]]);
}
// Count the expensive operations, not wall-clock timing. Each case is run
// with four distinct actor configurations, including early and late collision.
let motion=0,geometry=0;const move=c.worldActorMovePlan,probes=c.worldMotionProbes;
c.worldActorMovePlan=(...a)=>{geometry++;return move(...a);};
c.worldMotionProbes=(...a)=>{motion++;return probes(...a);};
let baseMove=0,newMove=0,baseProbes=0,newProbes=0,valid=0,blocked=0,early=0;
for(const a of cases){
 const [x,z,X,Z,r,y]=a,blockers=[[],[{x:(x+X)/2,z:(z+Z)/2,feet:y,height:1.8,radius:.3}],
  [{x:X,z:Z,feet:y,height:1.8,radius:.45}],[{x:X,z:Z,feet:y+5,height:1.8,radius:.45}],[]];
 const cache=new Map();motion=geometry=0;
 const expected=blockers.map(b=>c.worldActorSweepPlan(...a,b));baseMove+=geometry;baseProbes+=motion;
 motion=geometry=0;const actual=blockers.map(b=>c.worldActorSweepPlan(...a,b,cache));newMove+=geometry;newProbes+=motion;
 for(let i=0;i<blockers.length;i++){ok(poseEq(expected[i],actual[i]),'cached pose identical with changed blockers');if(actual[i])valid++;else blocked++;}
 if(expected[0]&&!expected[1])early++;
 ok(cache.size<=256,'bounded cache');
 // Returned pose is not an alias of the cached geometry.
 if(actual[4]){actual[4].feet+=100;ok(poseEq(c.worldActorSweepPlan(...a,[],cache),expected[0]),'caller cannot modify cache');}
}
ok(valid>0&&blocked>0&&early>0,'positive and negative cases, changing actor collisions');
console.log('TRACE COUNTS',cases.length,'segments',valid,'pass',blocked,'blocked',early,'dynamic blocks',baseMove,newMove,baseProbes,newProbes);
ok(newMove<baseMove*.8,'geometry pose work reduced');ok(newProbes<baseProbes*.5,'boundary enumeration reduced');
// A single memo can contain many different exact keys, but never more than 256.
const bounded=new Map();for(let i=0;i<310;i++){
 const x=X-.7+i*.0001,a=[x,Z-.65,x+.05,Z-.65,.2,0,true,true,1.68];
 ok(poseEq(c.worldActorSweepPlan(...a,[]),c.worldActorSweepPlan(...a,[],bounded)),'eviction preserves results');
 ok(bounded.size<=256,'eviction cap');
}
ok(bounded.size===256,'bounded memo exercised');
// The planner owns a new cache per synchronous call; after a world mutation,
// a new cache must see the wall rather than a previously clear result.
const args=[X-.6,Z-1,X+.6,Z-1,.17,0,true,true,1.68];
const old=c.worldActorSweepPlan(...args,[],new Map());ok(!!old,'clear fixture before world change');
c.worldSolidBox([],X-.02,0,Z-1.4,X+.02,2,Z-.6,[1,1,1]);
ok(c.worldActorSweepPlan(...args,[],new Map())===null,'new cache sees new wall');
// Oversized crowds cannot use a <=12-member reservation. Both the primary
// scan and its extended-radius scan must stop as soon as 13 are found.
const elig=c.cityTrafficEligible;let considered=0;c.cityTrafficEligible=(a)=>{considered++;return elig(a);};
for(const extended of [false,true]){
 const actors=Array.from({length:96},(_,i)=>({...make(X+(extended&&i>=9?9.6:0),Z,0),id:i+1}));
 game(actors[0],{x:X,z:Z,feetY:6});c.game.enemies=actors;
 considered=0;ok(c.cityDenseBuild(actors[0],1)===null,'oversized crowd rejected');
 const first=considered;ok(first===(extended?109:13),'stop on thirteenth eligible actor in final scan');
 // Primary radius sees only 9, so a full 96-item scan is necessary there;
 // the extended radius scan must stop at 13, not scan all 96 again.
 ok(c.cityDenseBuild(actors[0],1.05)===null&&considered===first,'light cooldown unchanged');
 console.log('CROWD SCAN',extended?'extended':'primary',first);
}
c.cityTrafficEligible=elig;
console.log('STAGE201 TRACE',checks,'PASS');
