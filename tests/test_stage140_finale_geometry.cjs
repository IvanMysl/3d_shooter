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

// Live physical registration with a fake WebGL context; graphics primitives
// are mocked, physics and AABB registry are NOT mocked.
let checks=0;const ok=(x,msg)=>{assert.ok(x,msg);checks++;};
let previous=[];
for(const level of [15,35,70,90]){ c.buildMap(level);previous.push(c.ceilingHeight()); }
c.buildMap(100);
const stats=vm.runInContext('worldSolidStats()',c);
ok(c.mapSize===109,'mega arena is 109x109');
ok(c.ceilingHeight()===42,'42m roof');
ok(previous.every(x=>x<42),'unprecedented roof');
ok(stats.boxes<5100,'expanded but bounded AABB budget (Stage142 skyforge)');
ok(stats.gridReferences<55000,'expanded but bounded spatial index (Stage142 skyforge)');
ok(vm.runInContext("worldSolidGrid.flat().some(s=>s?.box[1]>=42&&s?.box[3]<=100)",c),'solid collision roof');
ok(vm.runInContext('FINAL_SKY_ISLANDS.length',c)===0,'legacy z-fighting sky islands removed');
ok(vm.runInContext('FINAL_CITY_TOWERS.length',c)===10,'ten real city buildings');
for(const spec of vm.runInContext('skyDeckSpecs',c)){
 ok(spec.airborneOnly&&spec.y>=12,'ground cannot jump to island');
 ok(c.worldDeckBodyCollision(spec.x,spec.z,.23,spec.y-.2,1.95),'physical deck body collision');
 ok(c.worldDeckHeadBarrier(spec.x,spec.z,.23,spec.y-1.2,spec.y-.16)!==null,'physical underside');
 ok(c.worldDeckFeetBarrier(spec.x,spec.z,.23,spec.y+1,spec.y-.1)!==null,'physical landing');
}
console.log(`Stage140 geometry ${checks} PASS; boxes=${stats.boxes}, refs=${stats.gridReferences}, decks=${vm.runInContext('deckCells.filter(v=>v>0).length',c)}`);
