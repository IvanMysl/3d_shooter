'use strict';
// Stage132: phase-orb safe landing on the actual one hundred generated worlds,
// including physical steel surfaces, roof decks and 100 seeded PvP spawn regions.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),src=n=>fs.readFileSync(path.join(root,'src',n),'utf8');
const world={Math,console,Number,Set,Map,Array,Float32Array,Int8Array,Int16Array,Int32Array,Uint8Array,
 TAU:Math.PI*2,hypot:Math.hypot,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),
 rand:(a,b)=>a+Math.random()*(b-a),mapSize:0,mapCells:[],mapRooms:[],mapFeatures:[],
 legacyResumeSector:-1,legacyResumeDivisor:18,glReady:false,touchOnly:false,
 gl:{deleteBuffer(){}},worldMesh:null,worldChunks:[],meshStats:{},
 toMesh:v=>({b:{},n:v.length/10}),box(){},quad(){},rcolor:v=>v,
 save:{settings:{quality:0,audio:false}},sound(){},burst(){},
 input:{jumpQueued:false},arsenalOpened:false,navField:null,navClock:0,
 themes:Array.from({length:18},()=>({wall:[.25,.29,.32],floor:[.15,.18,.2],accent:[.2,.8,.75]})),
 enemies:{scout:{hp:100,radius:.48,speed:1,damage:5,range:10,color:[1,.5,.2],score:5}},
 bossNames:['boss'],robotPalette(){},toast(){},game:null};
vm.createContext(world);const ev=s=>vm.runInContext(s,world);
for(const n of ['03-height-and-collision.js','04a-static-world-solids.js','04-map-generation.js',
 '05-world-mesh.js','13-enemy-navigation-spawn.js','13a-enemy-world-navigation.js',
 '14-combat-raycast.js','15-mission-system.js','17a-phase-teleport.js'])vm.runInContext(src(n),world,{filename:n});
world.setTimeout=()=>0;vm.runInContext(src('21b-multiplayer-lobby.js'),world);
const movement=src('21d-multiplayer-movement.js');
vm.runInContext(movement.slice(movement.indexOf('function mpMatchSpawnPositions('),movement.indexOf('function mpMatchActor(')),world);
let checks=0,accepted=0,levels=0;function check(value,msg){assert.ok(value,msg);checks++;}
for(let level=1;level<=100;level++){
 world.buildMap(level);const roster=[{id:0,team:0},{id:1,team:1}];
 const spawns=world.mpMatchSpawnPositions(roster,{mode:'ffa'});
 check(spawns.size===2,`L${level} two physical starts`);
 for(const point of spawns.values()){
  const feet=world.supportHeight(point,point.x,point.z);
  const shooter={x:point.x+.5,z:point.z+.5,feetY:feet,grounded:true,flying:false,vy:0,hp:100};
  // SweptSphereAABB reports the physical contact face (not sphere center).
  const impact={x:point.x,y:feet,z:point.z,nx:0,ny:1,nz:0,kind:'floor'};
  const result=world.phaseTeleportActor(shooter,impact,[],false);
  if(result){accepted++;check(!world.collide(shooter.x,shooter.z,.25),'L'+level+' no wall penetration');
   check(!world.worldSolidBodyCollision(shooter.x,shooter.z,.25,shooter.feetY,1.95),'L'+level+' no steel penetration');
   check(Math.abs(shooter.x-point.x)<.5&&Math.abs(shooter.z-point.z)<.5,'L'+level+' contact is close to impact');
   check(shooter.grounded&&Math.abs(shooter.feetY-feet)<.035,'L'+level+' boots on the contact surface');
   check(shooter.hp===100,'L'+level+' zero teleport damage');}
 }
 levels++;
}
check(accepted>=170,`large majority of safe PvP spawn floor points permit physical teleport (${accepted}/200)`);
console.log(`Stage132 real-world phase teleport: ${levels} maps, ${accepted}/200 valid landings, ${checks} assertions PASS`);
