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

// Stage139: verify exact changed catalog, precise rates and acceleration
// from real updateVertical on an elevated real boss map.
let checks=0;function near(a,b,desc,eps=1e-9){assert.ok(Math.abs(a-b)<eps,`${desc}: ${a} != ${b}`);checks++}
function ok(a,desc){assert.ok(a,desc);checks++}
const expected=[{acceleration:22.5,drain:9.6,maxRise:6},
 {acceleration:31.25,drain:3.2,maxRise:8.8},
 {acceleration:0,drain:16/15,maxRise:0}];
for(let kind=0;kind<3;kind++){
 const actual=vm.runInContext(`JETPACK_CATALOG[${kind}]`,c);
 near(actual.acceleration,expected[kind].acceleration,`pack ${kind} acceleration`);
 near(actual.drain,expected[kind].drain,`pack ${kind} drain`);
 near(actual.maxRise,expected[kind].maxRise,`pack ${kind} maxRise`);
}
for(const level of [5,15,35,70,90]){
 c.glReady=true;c.buildMap(level);
 const x=c.spawnX,z=c.spawnZ,ground=c.worldActorGround(x,z,.23,c.floorHeight(x,z)+.004);
 for(let kind=0;kind<2;kind++){
  const p={x,z,feetY:ground+3,vy:-5,grounded:false,flying:false,
    flightUnlocked:true,jetpackType:kind,jetpackHover:false,jetpackLocked:false,
    energy:80,maxEnergy:100,hp:100};
  c.game={state:'playing',p,enemies:[],nodes:[],devices:[],particles:[],t:0};
  c.input.keys.Space=true;c.input.jumpHeld=true;
  const dt=1/120;
  c.updateVertical(p,dt);
  near(p.vy,-5+(expected[kind].acceleration-13.6)*dt,`level ${level}, pack ${kind} fall velocity`,1e-8);
  near(p.energy,80-expected[kind].drain*dt,`level ${level}, pack ${kind} energy`,1e-8);
  ok(p.vy<0,`level ${level}, pack ${kind} cannot reverse downward velocity in 1 frame`);
 }
 c.input.keys.Space=false;c.input.jumpHeld=false;
}
near(expected[0].drain/8,1.2,'ordinary +20%');near(expected[1].drain/(8/3),1.2,'improved +20%');
near(expected[2].drain/(8/9),1.2,'gravity +20%');
near(expected[0].acceleration/18,1.25,'ordinary +25%');
near(expected[1].acceleration/25,1.25,'improved +25%');
console.log(`Stage139 thrust and energy real world: ${checks} PASS`);
