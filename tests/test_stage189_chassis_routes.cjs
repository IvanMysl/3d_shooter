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
function follow(e,p,fps=60,seconds=120){
 game(e,p);let count=0;c.actor=e;let last=null; 
 for(let i=0;i<fps*seconds;i++){
  c.game.t+=1/fps;
  const h=c.enemyHeading(e,p),x0=e.x,z0=e.z,y0=e.feetY; if(process.env.TRACE){const s=ev('cityNavStates.get(actor)');if(s!==last){console.log('STATE',i,e.x,e.z,e.feetY,s&&[s.x,s.z,s.feet,s.expanded,s.failed]);last=s;}if(s?.route&&i%5===0)console.log('WAY',i,e.x,e.z,e.feetY,s.index,s.route[s.index],h);}
  const step=Math.min(e.speed/fps,h.cityStep??Infinity);
  c.enemyMove(e,h.dx*step,h.dz*step);
  ok(Math.hypot(e.x-x0,e.z-z0)<=step+1e-8,'motion budget');
  ok(!c.collide(e.x,e.z,c.enemyBodyRadius(e))&&!c.worldSolidBodyCollision(e.x,e.z,c.enemyBodyRadius(e),e.feetY,c.enemyBodyHeight(e)),'physical hull');
  ok(Math.abs(e.feetY-y0)<=.24501+1e-8,'legal step');
  ok(ev('cityNavWork')<=24,'weighted search budget');
  ok(Math.abs(c.worldActorGround(e.x,e.z,c.enemyBodyRadius(e),e.feetY)-e.feetY)<.05,'supported feet');
  if(Math.hypot(e.x-p.x,e.z-p.z)<.90&&Math.abs(e.feetY-p.feetY)<.35)return i+1;
  if(i%180===0&&process.env.DEBUG_NAV)console.log(i,e.x,e.z,e.feetY,ev('cityNavWork'),h);
 }
 console.log('UNREACHED',e,p);return 0;
}
// Test the actual catalog's nineteen ground chassis, rather than a single scout proxy.
const text=read('12-arsenal-and-game.js');const catalog=vm.runInNewContext(text.slice(text.indexOf('const enemies='),text.indexOf('const bossNames='))+';({enemies,enemyBehaviorRole})');
c.enemyBehaviorRole=catalog.enemyBehaviorRole;const types=Object.keys(catalog.enemies).filter(k=>!['drone','skyhunter','skyguard','stormray'].includes(k)&&!catalog.enemies[k].airborne);
ok(types.length===19,'19 ground types');let routes=0;
for(const type of types.filter(t=>!process.env.TYPE||process.env.TYPE.split(',').includes(t)))for(const elite of (process.env.ELITE==='1'?[true]:[false])){
 const prop=catalog.enemies[type],A=towers[4],B=towers[5];
 const e={...make(C+A.dx-2.45,C+A.dz+2.45,0,prop.radius*(elite?1.13:1)),type,elite,speed:prop.speed*2.5*(elite?1.12:1)};
 const p={x:C+B.dx-2.45,z:C+B.dz+2.45,feetY:0,grounded:true};
 ok(Math.hypot(p.x-e.x,p.z-e.z)>13,'long route');ok(!c.worldSolidBodyCollision(e.x,e.z,c.enemyBodyRadius(e),e.feetY,c.enemyBodyHeight(e)),'valid start');
 const n=follow(e,p,60,Number(process.env.SECONDS)||120);console.log('CHASSIS',type,elite,n);ok(n>0,'actual ground chassis reaches distant city goal');routes++;
}
console.log('STAGE189 CHASSIS',routes,'routes',checks,'PASS');
