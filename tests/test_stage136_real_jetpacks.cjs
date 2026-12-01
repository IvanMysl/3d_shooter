'use strict';
// Stage136: genuine 3D world collisions during jetpack takeoff and hover.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const ROOT=path.resolve(__dirname,'..'),read=n=>fs.readFileSync(path.join(ROOT,'src',n),'utf8');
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
const packDrains=vm.runInContext('JETPACK_CATALOG.map(v=>v.drain)',c);
for(const f of ['03-height-and-collision.js','04a-static-world-solids.js','04-map-generation.js','05-world-mesh.js',
 '13-enemy-navigation-spawn.js','13a-enemy-world-navigation.js','14-combat-raycast.js'])vm.runInContext(read(f),c,{filename:f});
let checks=0,samples=0,ascents=0,hoverSamples=0;
function ok(v,msg){assert.ok(v,msg);checks++}
const levels=process.env.LEVELS?process.env.LEVELS.split(',').map(Number):Array.from({length:100},(_,i)=>i+1);
for(const level of levels){
 c.glReady=true;c.buildMap(level);
 const x=c.spawnX,z=c.spawnZ,terrain=c.floorHeight(x,z),floor=c.worldActorGround(x,z,.23,terrain+.004);
 ok(!c.collide(x,z,.23),`L${level}: spawn not blocked`);
 const make=kind=>({x,z,feetY:floor,vy:0,grounded:true,flying:false,flightUnlocked:true,
   jetpackType:kind,jetpackHover:false,jetpackLocked:false,energy:100,maxEnergy:100,hp:100});
 const rise=[];
 for(const kind of [0,1]){
  const p=make(kind);c.game={state:'playing',p,enemies:[],nodes:[],devices:[],particles:[],t:0};
  c.input.keys.Space=true;c.input.jumpHeld=true;
  let highest=p.feetY;
  for(let k=0;k<90;k++){
   c.updateVertical(p,1/60);
   highest=Math.max(highest,p.feetY);
   ok(!c.worldSolidBodyCollision(p.x,p.z,.23,p.feetY,1.95),`L${level}: pack${kind} no body overlap, frame ${k}`);
   ok(p.feetY>=floor-.015,`L${level}: pack${kind} no underground position`);
   ok(p.energy>=0&&p.energy<=100,`L${level}: pack${kind} energy bounded`);
  }
  rise.push(highest-floor);
  ok(Math.abs(p.energy-(100-packDrains[kind]*1.5))<1e-8,`L${level}: pack${kind} consumed exact energy over 90 frames`);
  samples++;
 }
 c.input.keys.Space=false;c.input.jumpHeld=false;
 if(rise[0]>.15&&rise[1]>rise[0]+.02)ascents++;
 const q=make(1);
 let hoverHeight=null;
 for(const rise of [.14,.24,.40,.8,1.4,2.0]){
  if(c.worldSolidBodyCollision(x,z,.23,floor+rise,1.95))continue;
  if(c.worldDeckHeadBarrier(x,z,.23,floor+1.95,floor+rise+1.95)!==null)continue;
  if(c.worldSolidHeadBarrier(x,z,.23,floor+1.95,floor+rise+1.95)!==null)continue;
  hoverHeight=floor+rise;break;
 }
 if(hoverHeight!==null){
  q.feetY=hoverHeight;q.vy=-5;q.grounded=false;q.jetpackHover=true;
  c.game={state:'playing',p:q,enemies:[],nodes:[],devices:[],particles:[],t:0};
  const initialVy=q.vy;
  c.updateVertical(q,1/60);
  ok(q.vy>initialVy&&q.vy<0,`L${level}: hover gradually slows fall`);
  ok(!c.worldSolidBodyCollision(q.x,q.z,.23,q.feetY,1.95),`L${level}: hover doesn't cross obstacle`);
  hoverSamples++;
 }
}
console.log(`Stage136 REAL jets: maps=${levels.length}, launches=${samples}, hover=${hoverSamples}, greater-rise=${ascents}, ${checks} PASS`);
