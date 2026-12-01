'use strict';
// Production multi-map ceiling collision audit: upward fired *swept* spheres,
// actual generated roof/bridge/steel solids, no invented contact heights.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),read=n=>fs.readFileSync(path.join(root,'src',n),'utf8');
const w={Math,console,Number,Set,Map,Array,Float32Array,Int8Array,Int16Array,Int32Array,Uint8Array,
 TAU:Math.PI*2,hypot:Math.hypot,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),rand:(a,b)=>a+(b-a)*.51,
 mapSize:0,mapCells:[],mapRooms:[],mapFeatures:[],legacyResumeSector:-1,legacyResumeDivisor:18,
 glReady:true,touchOnly:false,gl:{deleteBuffer(){}},worldMesh:null,worldChunks:[],meshStats:{},
 toMesh:v=>({b:{},n:v.length/10}),box(){},quad(){},rcolor:v=>v,
 save:{settings:{quality:1,audio:false}},sound(){},burst(){},toast(){},input:{},arsenalOpened:false,navField:null,navClock:0,
 themes:Array.from({length:18},()=>({wall:[.25,.29,.32],floor:[.15,.18,.2],accent:[.2,.8,.75]})),
 enemies:{scout:{hp:100,radius:.48,speed:1,damage:5,range:10,color:[1,.5,.2],score:5}},bossNames:['boss'],robotPalette(){},game:null};
vm.createContext(w);
for(const n of ['03-height-and-collision.js','04a-static-world-solids.js','04-map-generation.js','05-world-mesh.js',
 '13-enemy-navigation-spawn.js','13a-enemy-world-navigation.js','14-combat-raycast.js','15-mission-system.js',
 '17a-phase-teleport.js'])vm.runInContext(read(n),w,{filename:n});
const ev=x=>vm.runInContext(x,w);let checks=0,accepted=0,declined=0,ceiling=0,bridge=0,level5Count=0;
const ok=(v,label)=>{assert.ok(v,label);checks++;};
const levels=process.env.LEVELS?process.env.LEVELS.split(',').map(Number):Array.from({length:100},(_,i)=>i+1);
for(const level of levels){
 w.glReady=true;w.buildMap(level);
 w.game={nodes:[],devices:[],enemies:[],mission:{},p:{x:w.spawnX,z:w.spawnZ,feetY:0},t:0};
 const solids=new Set();for(const group of ev('worldSolidGrid'))for(const ob of group||[])solids.add(ob);
 const eligible=[...solids].filter(s=>s.box[1]>.85&&s.box[1]<w.ceilingHeight()&&
  s.box[4]-s.box[1]>.02&&s.box[3]-s.box[0]>.04&&s.box[5]-s.box[2]>.04);
 // Exhaustive relevant solid sampling on the reported map; broad, evenly
 // distributed real-scene coverage across the other 99 generated maps.
 const cap=level===5?eligible.length:Math.min(30,eligible.length);
 let touched=0;
 for(let i=0;i<cap;i++){
  const b=eligible[Math.floor(i*eligible.length/cap)].box;
  for(const [u,v] of [[.5,.5],[.16,.5],[.84,.5],[.5,.16],[.5,.84]]){
   const x=b[0]+u*(b[3]-b[0]),z=b[2]+v*(b[5]-b[2]),originY=b[1]-.32;
   if(originY<.30||x<.28||z<.28||x>w.mapSize-.28||z>w.mapSize-.28||w.collide(x,z,.165))continue;
   const hit=w.sweepWorldSphere({x,y:originY,z},{x:0,y:1,z:0},.9,.165);
   if(!hit||hit.ny>=-.55)continue;
   touched++;ceiling++;if(level===5)level5Count++;
   if(hit.kind==='bridge')bridge++;
   const p={x:w.spawnX,z:w.spawnZ,feetY:0,vy:0,grounded:true,flying:false,hp:97};
   const pose=w.phaseTeleportCandidate(p,hit,[]);
   if(!pose){declined++;continue;}
   accepted++;
   ok([pose.x,pose.z,pose.feetY].every(Number.isFinite),`L${level} finite ceiling landing`);
   ok(!w.collide(pose.x,pose.z,.25),`L${level} no tile-wall penetration`);
   ok(!w.worldSolidBodyCollision(pose.x,pose.z,.25,pose.feetY,1.95),`L${level} no ceiling/metal penetration`);
   ok(Math.hypot(pose.x-hit.x,pose.z-hit.z)<1.3,`L${level} remains near actual hit`);
   ok(pose.feetY<=hit.y+.15,`L${level} no uplift through ceiling`);
   ok(pose.feetY>=0&&pose.feetY+1.95<=w.ceilingHeight()-.02,`L${level} stays inside legal map airspace`);
  }
 }
 if(level===5)ok(touched>4000,`L5 exhaustive real overhead samples ${touched}`);
 else ok(eligible.length>0&&touched>5,`L${level} actual overhead contacts ${touched}`);
 if(process.env.VERBOSE)console.error(`L${level} ceiling ${touched} total ${ceiling} declined ${declined}`);
}
// Reproduce previously rejected real roof joint, hit upward from below.
if(levels.includes(5)){
 w.buildMap(5);w.game={nodes:[],devices:[],enemies:[],mission:{},p:{}};
 const h=w.sweepWorldSphere({x:27.5,y:3.58,z:9.5},{x:0,y:1,z:0},.9,.165);
 ok(h&&h.ny<-.55&&h.kind==='structure','real L5 underside joint collision');
 const pose=w.phaseTeleportCandidate({x:w.spawnX,z:w.spawnZ,feetY:0},h,[]);
 ok(!!pose,'real L5 overhead joint must teleport after correction');
 ok(!w.worldSolidBodyCollision(pose.x,pose.z,.25,pose.feetY,1.95),'L5 overhead joint full body physically clear');
 const flyer={x:w.spawnX,z:w.spawnZ,feetY:0,vy:0,grounded:true,flying:true,hp:100};
 ok(w.phaseTeleportActor(flyer,h,[],false)&&flyer.flying&&flyer.hp===100,'flying orb preserves flight and zero damage');
 const blocked={x:w.spawnX,z:w.spawnZ,feetY:0,vy:0,grounded:true,hp:100};
 const before={...blocked};
 const crowd=[{x:h.x,z:h.z,feet:0,height:100,radius:20}];
 ok(!w.phaseTeleportActor(blocked,h,crowd,false),'actor overlap rejected even under ceiling');
 ok(blocked.x===before.x&&blocked.z===before.z&&blocked.hp===100,'failed teleport has no effects');
}
// Synthetic map tests: no false placement inside a low, physically solid
// ceiling covering an entire neighborhood, and never through a tall panel.
ev(`mapSize=48;mapCells=Array.from({length:48},(_,z)=>Array.from({length:48},(_,x)=>+(x===0||z===0||x===47||z===47)));
 heightCells=new Float32Array(48*48);deckCells=new Float32Array(48*48);
 worldMapBoss=true;sectorStyle=14;resetWorldSolids();glReady=true;`);
w.registerWorldSolid(18,1.35,18,23,1.56,23,'low-ceiling');
const lowHit=w.sweepWorldSphere({x:20.5,y:.7,z:20.5},{x:0,y:1,z:0},1.1,.165);
ok(lowHit&&lowHit.ny<-.55,'synthetic low ceiling ray hits underside');
ok(!w.phaseTeleportCandidate({x:20,z:17,feetY:0},lowHit,[]),'low ceiling with no room correctly refuses');
// A tall 3D partition must not allow transferring to its opposite face.
ev('resetWorldSolids()');
w.registerWorldSolid(19.97,0,17,20.07,5,23,'full-height-partition');
w.registerWorldSolid(18,3,17,22,3.16,23,'roof');
const partitionImpact=w.sweepWorldSphere({x:19.5,y:2.4,z:20},{x:0,y:1,z:0},1,.165);
ok(partitionImpact&&partitionImpact.ny<-.55,'roof beside real full-height partition');
const near=w.phaseTeleportCandidate({x:18,z:20,feetY:0},partitionImpact,[]);
ok(!near||near.x<19.72,'ceiling teleport never crosses tall steel partition');
// The actual ballistic orb, not merely a fabricated upward ray, must hit
// an overhead surface and resolve its lower-side placement without damage.
ev('resetWorldSolids()');
w.registerWorldSolid(18,3.2,18,23,3.45,23,'ballistic-roof');
const shot={x:20.5,y:1.6,z:20.5,vx:0,vy:13.2,vz:0,life:6.8,rad:.165};
let ballisticHit=null;
for(let t=0;t<180&&!ballisticHit;t++)ballisticHit=w.phaseAdvanceProjectile(shot,1/90,false);
if(process.env.DEBUG)console.error('BALLISTIC',ballisticHit,shot);
ok(ballisticHit&&ballisticHit.ny<-.55&&ballisticHit.kind==='ballistic-roof',
 'real 13.2m/s arc strikes roof from below');
const airborne={x:20.5,z:17.5,feetY:0,grounded:true,vy:0,hp:84,flying:false};
ok(w.phaseTeleportActor(airborne,ballisticHit,[],false),
 'actual ballistic roof shot leads to transfer');
ok(!w.worldSolidBodyCollision(airborne.x,airborne.z,.25,airborne.feetY,1.95),
 'after real ballistic hit actor does not intersect roof');
ok(airborne.hp===84,'roof teleport does not inflict damage');
// Canvas fallback has a taller visual/ballistic ceiling than the actor's
// maximum feet elevation; the destination must be lowered accordingly.
ev('resetWorldSolids();glReady=false;worldMapBoss=false;sectorStyle=0;');
const canvasRoof=w.sweepWorldSphere({x:20.5,y:3.6,z:20.5},{x:0,y:1,z:0},1.3,.165);
ok(canvasRoof&&canvasRoof.kind==='ceiling'&&canvasRoof.ny<-.55,'Canvas fallback real roof hit');
const fallbackPose=w.phaseTeleportCandidate({x:20,z:20,feetY:0},canvasRoof,[]);
ok(fallbackPose&&!w.worldSolidBodyCollision(fallbackPose.x,fallbackPose.z,.25,fallbackPose.feetY,1.95),'Canvas fallback ceiling permits a safe lower pose');
console.log(JSON.stringify({stage:134,levels:levels.length,ceilingContacts:ceiling,accepted,declined,bridge,level5Count,checks,pass:true}));
