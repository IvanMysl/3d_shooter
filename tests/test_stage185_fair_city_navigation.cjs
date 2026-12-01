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
// These exact X/Z coordinates are the real start and landing of a helical staircase.
const p={x,z,feetY:6,grounded:true};let e=make(x,z,0);game(e,p);
ok(!c.enemyDirectRoute(e,p),'different-floor same-column route cannot shortcut');
e=make(x,z,6);game(e,{x,z,feetY:0,grounded:true});
ok(!c.enemyDirectRoute(e,c.game.p),'upper-to-lower same-column is not a physical shortcut');
// Use twelve requests in fixed iteration order, as in updateEnemies.
// Each robot has a distinct state; the static graph is intentionally shared.
if(process.env.NAV_TEST!=='moving'){
for(const fps of [30,60,120]){
const actors=Array.from({length:12},(_,i)=>make(x,z,0));actors.forEach((a,i)=>a.id=i+1);
game(actors[0],p);c.game.enemies=actors;
const states=()=>actors.map(a=>{c.actor=a;return ev('cityNavStates.get(actor)');});
for(let i=0;i<12*fps/60;i++){
 c.game.t=i/fps;
 for(const a of actors)c.cityLocalHeading(a,p);
 ok(ev('cityNavWork')<=24,'global budget');
 // A duplicate call in the same bucket may not grant an additional slice.
 const before=ev('cityNavWork');for(const a of actors)c.cityLocalHeading(a,p);
 ok(ev('cityNavWork')===before,'duplicate calls stay bounded');
}
const progress=states().map(s=>s.expanded);console.log('Fixed-order search progress',progress);
ok(progress.every(n=>n>= (fps===30?12:18)),'all twelve robots obtain search work');
// Expiry: callers that stop requesting must not run perpetually.
c.game.t+=1;const old=states().map(s=>s.expanded);
c.cityLocalHeading(actors[0],p);
ok(states().slice(1).every((s,i)=>s.expanded===old[i+1]),'inactive deferred requests expire');
}
}
// A continuously moving known target on one real floor may drift over .85m
// without discarding a valid frontier/route. A sudden jump still invalidates.
e=make(x,z,0);game(e,p);c.actor=e;c.cityLocalHeading(e,p);
const first=ev('cityNavStates.get(actor)');
let direction=null;
for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
 let valid=true;for(let i=0;i<=30;i++){
  const a=x+dx*i*.04,b=z+dz*i*.04;
  if(Math.abs(c.worldActorGround(a,b,.23,6)-6)>.1||c.worldSolidBodyCollision(a,b,.23,6,1.68)){valid=false;break;}
 }if(valid){direction=[dx,dz];break;}
}
ok(direction,'legal observed target motion on tower landing');
let target;
for(let i=1;i<=30;i++){
 c.game.t=i/60;target={...p,x:x+direction[0]*i*.04,z:z+direction[1]*i*.04};c.cityLocalHeading(e,target);
 ok(ev('cityNavStates.get(actor)')===first,'smooth observation does not reset snapshot');
}
// Follow the planned route in the same physical movement engine as the game.
let arrived=false;
for(let j=0;j<2200;j++){
 c.game.t+=1/60;const h=c.enemyHeading(e,target),ax=e.x,az=e.z,ay=e.feetY;
 const step=Math.min(1.8/60,h.cityStep??Infinity);c.enemyMove(e,h.dx*step,h.dz*step);
 ok(Math.hypot(e.x-ax,e.z-az)<=step+1e-8,'bounded motion');
 ok(!c.worldSolidBodyCollision(e.x,e.z,c.enemyBodyRadius(e),e.feetY,c.enemyBodyHeight(e)),'legal body');
 ok(Math.abs(e.feetY-ay)<=.24501,'legal step');
 if(Math.abs(e.feetY-target.feetY)<.35&&Math.hypot(e.x-target.x,e.z-target.z)<.9){arrived=true;console.log('Moving goal arrived after',j+1,'steps');break;}
}
ok(arrived,'arrival at the last observed moving goal');
// Fresh state, abrupt changed target: do not use stale snapshot.
e=make(x,z,0);game(e,p);c.actor=e;c.cityLocalHeading(e,p);const fresh=ev('cityNavStates.get(actor)');
c.game.t+=1/60;c.cityLocalHeading(e,target);
ok(ev('cityNavStates.get(actor)')!==fresh,'abrupt jump invalidates');
const jump={...p};c.game.t+=1/60;c.cityLocalHeading(e,jump);
// Now target equals the original snapshot; keeping that route is correct.
ok(ev('cityNavStates.get(actor)')!==fresh,'abrupt return has fresh search');
const beforeFloor=ev('cityNavStates.get(actor)');
// Different floor, even at the same X/Z, must immediately invalidate.
c.game.t+=1/60;c.cityLocalHeading(e,{...p,feetY:12});
ok(ev('cityNavStates.get(actor)')!==beforeFloor,'floor change invalidates');
console.log('STAGE185 FAIR CITY NAVIGATION',checks,'PASS');
