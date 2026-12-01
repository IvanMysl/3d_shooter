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
if(mode==='all'||mode==='stairs'){
 for(const spec of towers.filter((v,i)=>!process.env.TOWERS||process.env.TOWERS.split(',').map(Number).includes(i))){
  const x=C+spec.dx-2.45,z=C+spec.dz+2.45;
  for(const [a,b] of [[0,6],[6,0],[6,12],[12,6]]){
   const e=make(x,z,a),p={x,z,feetY:b,grounded:true};
   const n=follow(e,p,Number(process.env.FPS)||60,36);ok(n>0,`${spec.id} ${a}->${b} autonomous staircase`);console.log(spec.id,a,b,n);
  }
 }
}
if(mode==='all'||mode==='local'){
 // Actual floors on opposite sides of an opaque central tower shaft.
 for(const spec of [towers[0],towers[4],towers[6]]){
  const x=C+spec.dx,z=C+spec.dz;
  for(const y of [0,6,12]){
   let pair=null;
   for(const dz of [0,.5,-.5,1,-1])for(const dx of [4.4,4.8,3.7,5.1]){
    if(pair)continue;
    const a=make(x-dx,z+dz,y),b={x:x+dx,z:z+dz,feetY:y,grounded:true};game(a,b);
    const legal=(x,z)=>Math.abs(c.worldActorGround(x,z,.23,y)-y)<.05&&!c.worldSolidBodyCollision(x,z,c.enemyBodyRadius(a),y,c.enemyBodyHeight(a));
    if(legal(a.x,a.z)&&legal(b.x,b.z)&&!c.enemyDirectRoute(a,b))pair=[a,b];
   }
   ok(pair,`${spec.id} ${y} legal blocked start/goal`);const [e,p]=pair;
   const n=follow(e,p,60,32);ok(n>0,`${spec.id} ${y} around shaft`);console.log('shaft',spec.id,y,n);
  }
 }
}
if(mode==='all'||mode==='budget'){
 // Multiple robots attempt to navigate in a single tick. No more than the
 // shared per-1/60-second budget, even if a caller asks twice per frame.
 let e=make(x,z,0);game(e,p);
 const actors=Array.from({length:12},(_,i)=>({...e,id:i+1}));
 for(let i=0;i<6;i++)for(const a of actors)c.cityLocalHeading(a,p);
 ok(ev('cityNavWork')===24,'shared budget');
 c.game.t=1/120;for(const a of actors)c.cityLocalHeading(a,p);
 ok(ev('cityNavWork')===24,'120Hz cannot double the shared budget');
 c.game.t=1/60;for(const a of actors)c.cityLocalHeading(a,p);
 ok(ev('cityNavWork')===24,'new time bucket');
 c.actor=actors[0];const first=ev('cityNavStates.get(actor)');
 c.cityLocalHeading(c.actor,{...p,x:p.x-1.1});
 ok(ev('cityNavStates.get(actor)')!==first,'target movement invalidates search');
 ok(!Object.keys(c.actor).some(k=>k.startsWith('cityNav')),'search never serialized');
 // Isolated legal support platform above the street. A robot cannot fly
 // onto it: exhaust search, release memory, never retry an unchanged failure.
 const at={x:54.5,z:54.5,feetY:8,grounded:true};
 c.worldSolidBox([],53.5,7.7,53.5,55.5,8,55.5,[1,1,1]);
 e=make(54.5,54.5,0);game(e,at);c.actor=e;
 for(let i=0;i<500;i++){
  c.game.t=i/60;c.cityLocalHeading(e,at);
  const s=ev('cityNavStates.get(actor)');if(s?.failed)break;
 }
 const failed=ev('cityNavStates.get(actor)');ok(failed?.failed,'unreachable support terminates');
 ok(failed.expanded<=2400&&failed.heap.length===0&&failed.best.size===0,'bounded exhausted search frees frontier');
 c.game.t+=60;c.cityLocalHeading(e,at);ok(ev('cityNavStates.get(actor)')===failed,'no repeated unchanged search');
 c.worldSolidBox([],52,0,52,52.1,1,52.1,[1,1,1]);
 c.cityLocalHeading(e,at);ok(ev('cityNavStates.get(actor)')!==failed,'geometry change invalidates failure');
 ok(c.cityLocalHeading({...e,airborne:true},at)===null,'no flying AI alteration');
 ok(c.cityLocalHeading(e,{...at,grounded:false})===null,'no fictitious floating target');
}
console.log('STAGE184 CITY NAVIGATION',checks,'PASS');
