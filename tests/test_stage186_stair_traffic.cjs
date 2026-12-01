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
const mode=process.env.NAV_TEST||'all';
if(process.env.CANVAS)c.glReady=false;
function follow(e,p,fps=60,seconds=36){
 game(e,p);let count=0;
 for(let i=0;i<fps*seconds;i++){
  c.game.t+=1/fps;
  const h=c.enemyHeading(e,p),x0=e.x,z0=e.z,y0=e.feetY;
  const step=Math.min((Number(process.env.SPEED)||1.8)/fps,h.cityStep??Infinity);
  c.enemyMove(e,h.dx*step,h.dz*step);
  ok(Math.hypot(e.x-x0,e.z-z0)<=step+1e-8,'motion budget');
  ok(!c.collide(e.x,e.z,c.enemyBodyRadius(e))&&!c.worldSolidBodyCollision(e.x,e.z,c.enemyBodyRadius(e),e.feetY,c.enemyBodyHeight(e)),'physical hull');
  ok(Math.abs(e.feetY-y0)<=.24501+1e-8,'legal step');
  if(Math.hypot(e.x-p.x,e.z-p.z)<.90&&Math.abs(e.feetY-p.feetY)<.35)return i+1;
  if(i%180===0&&process.env.DEBUG_NAV)console.log(i,e.x,e.z,e.feetY,ev('cityNavWork'),h);
 }
 console.log('UNREACHED',e,p);return 0;
}
// Three walkers on a single actual stair, same-direction and opposing.
const scenario=process.env.CROWD||'same';
const actors=scenario==='same'?[make(x,z,0),make(x+.9,z,6/28*2),make(x+1.8,z,6/28*4)]:[make(x,z,0),make(x,z,6)];
actors.forEach((a,i)=>a.id=i+1);const goals=actors.map((a,i)=>({x:scenario==='same'?x-2-i*1.1:x,z:scenario==='same'?z+1.5:z,feetY:scenario==='same'||i===0?6:0,grounded:true}));
for(const a of actors){
 if(scenario==='same'){
  const pose=c.worldActorSweepPlan(x,z,a.x,a.z,c.enemyBodyRadius(a),0,true,true,c.enemyBodyHeight(a));
  ok(pose,'legal approach to initial pose');a.feetY=pose.feet;
 }
 ok(!c.worldSolidBodyCollision(a.x,a.z,c.enemyBodyRadius(a),a.feetY,c.enemyBodyHeight(a)),'legal initial hull');
}
for(const p of goals)ok(Math.abs(c.worldActorGround(p.x,p.z,.23,p.feetY)-p.feetY)<.1&&!c.worldSolidBodyCollision(p.x,p.z,.22,p.feetY,1.68),'legal target');
game(actors[0],{x:54.5,z:54.5,feetY:0});c.game.enemies=actors;
const reached=new Set();for(let i=0;i<60*60;i++){
 c.game.t+=1/60;
 for(let j=0;j<actors.length;j++){
 const a=actors[j],p=goals[j];if(reached.has(j))continue;
 const h=c.enemyHeading(a,p),ax=a.x,az=a.z,ay=a.feetY,step=Math.min(1.8/60,h.cityStep??Infinity);
 c.enemyMove(a,h.dx*step,h.dz*step);
 ok(Math.hypot(a.x-ax,a.z-az)<=step+1e-8,'speed');
 ok(!c.worldSolidBodyCollision(a.x,a.z,c.enemyBodyRadius(a),a.feetY,c.enemyBodyHeight(a)),'hull '+i+' '+j+' '+JSON.stringify(a));
 ok(Math.abs(a.feetY-ay)<=.24501,'step');
 if(Math.abs(a.feetY-p.feetY)<.35&&Math.hypot(a.x-p.x,a.z-p.z)<.9){reached.add(j);console.log('arrival',scenario,j,i);}
 }
 for(let j=0;j<actors.length;j++)for(let k=j+1;k<actors.length;k++){
  const a=actors[j],b=actors[k];if(a.feetY+c.enemyBodyHeight(a)<=b.feetY+.004||b.feetY+c.enemyBodyHeight(b)<=a.feetY+.004)continue;
  ok(Math.hypot(a.x-b.x,a.z-b.z)>=c.enemyCrowdRadius(a)+c.enemyCrowdRadius(b)-.006-1e-7,'no crowd penetration');
 }
 ok(ev('cityNavWork')<=24,'shared budget');
 if(reached.size===actors.length)break;
}
console.log('CROWD',scenario,actors.map(a=>[a.x,a.z,a.feetY]),reached.size,checks);ok(reached.size===actors.length,'crowd reaches goals');
