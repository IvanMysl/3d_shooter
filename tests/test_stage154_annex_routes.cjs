'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const ROOT=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(ROOT,'src',f),'utf8');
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

let checks=0,steps=0;function ok(cond,label){assert.ok(cond,label);checks++;}
c.buildMap(100);
const C=54.5,P=vm.runInContext('finalArenaPropBoxes()',c);
const snap=c.worldSolidStats();
function walk(label,X,Z,feet,points){
 let grounded=true;
 for(const [tx,tz] of points){
  for(let i=0;i<1000&&Math.hypot(tx-X,tz-Z)>.018;i++){
   const dx=tx-X,dz=tz-Z,d=Math.hypot(dx,dz),f=Math.min(.06,d);
   const next=c.worldActorAdvance(X,Z,X+dx/d*f,Z+dz/d*f,.23,feet,grounded,false,1.95,[]);
   if(next===null) {let ob=P.filter(p=>{const b=p.box;return b[0]<X+.5&&b[3]>X-.8&&b[2]<Z+.5&&b[5]>Z-.5&&b[1]<feet+2.0&&b[4]>feet-.01;});console.log('obstacles',ob.map(o=>[o.kind,o.group,o.box]));}
   ok(next!==null,`${label}: blocked at x=${X.toFixed(3)}, z=${Z.toFixed(3)}, feet=${feet.toFixed(3)}`);
   X=next.x;Z=next.z;feet=next.feet;grounded=next.grounded;steps++;
  }
  ok(Math.hypot(tx-X,tz-Z)<.03,`${label}: reached waypoint ${tx},${tz}`);
 }
 ok(grounded,`${label}: grounded at destination`);
 return feet;
}
// Stage154 routes: two new multi-storey annexes and a true roof connection.
const ANNEX=[
 {id:'WEST-REPAIR',dx:-16,dz:-4,w:7,d:10,n:15,mid:3,top:6,long:3.85,outer:3.65,inner:2.13},
 {id:'EAST-CONTROL',dx:24,dz:-5,w:6,d:8,n:20,mid:4,top:8,long:2.85,outer:2.65,inner:1.13}
];
for(const a of ANNEX){
 const x=C+a.dx,z=C+a.dz;
 const ps=P.filter(p=>p.group==='annex-'+a.id);
 ok(ps.filter(p=>p.kind==='stair').length===a.n*2,`${a.id}: 2 physical stair flights`);
 ok(ps.filter(p=>p.kind==='deck').length===8,`${a.id}: 8 nonoverlapping deck plates`);
 ok(ps.filter(p=>p.kind==='facade').length>=8,`${a.id}: outer wall frames`);
 ok(ps.some(p=>p.kind==='console')&&ps.some(p=>p.kind==='locker'),`${a.id}: inhabited rooms`);
 ok(!c.worldSolidBodyCollision(x,z,.23,0,1.95),`${a.id}: ground passage accessible`);
 let feet=walk(a.id+' ground->mezz',x+(a.outer+a.inner)*.5,z-a.long-.12,0,
  [[x+(a.outer+a.inner)*.5,z+a.long+.30]]);
 ok(Math.abs(feet-a.mid)<.035,`${a.id}: walked to mezzanine ${a.mid}`);
 // Switch between the east and west flights at the real south mezzanine band.
 feet=walk(a.id+' mezz link',x+(a.outer+a.inner)*.5,z+a.long+.30,feet,
  [[x-(a.outer+a.inner)*.5,z+a.long+.30]]);
 ok(Math.abs(feet-a.mid)<.035,`${a.id}: mezzanine turn is walkable`);
 feet=walk(a.id+' mezz->roof',x-(a.outer+a.inner)*.5,z+a.long+.30,feet,
  [[x-(a.outer+a.inner)*.5,z-a.long-.12]]);
 ok(Math.abs(feet-a.top)<.035,`${a.id}: walked to roof ${a.top}`);
 const roofSupport=c.worldSolidStandingSupport(x,z+.14,.23,a.top+.04);
 ok(Math.abs(roofSupport-a.top)<.05,`${a.id}: real roof floor`);
 ok(!c.worldSolidBodyCollision(x,z+.14,.23,a.top,1.95),`${a.id}: roof headroom`);
 if(a.id==='WEST-REPAIR'){
  const link=P.filter(p=>p.group==='repair-sky-link');
  ok(link.length===3&&link.some(p=>p.kind==='skyway'), 'repair roof connects with west shipyard');
  // Walk across roof (inland), turn along north roof band, enter the shipyard
  // through its existing open facade. No flight or noclip.
  const midZ=z+a.long+.12;
  feet=walk('repair roof traverse',x-(a.outer+a.inner)*.5,z-a.long-.12,a.top,
   [[x,z-a.long-.12],[x,midZ],[x-a.w/2,midZ],[C-27.25,midZ],[C-27.25,C+1.25],[C-28.0,C+1.25]]);
  ok(Math.abs(feet-6)<.035,'repair roof -> shipyard floor physically connected');
  ok(!c.worldSolidBodyCollision(C-28.0,C+1.25,.23,6,1.95),'shipyard entry has headroom');
 }
}
// A gunner on either new roof must have a genuine unobstructed line to
// at least one point in the boss' airspace, not merely an attractive rooftop.
for(const [dx,dz,top] of [[-16,-4,6],[24,-5,8]]){
 const x=C+dx,z=C+dz,origin={x,y:top+1.35,z};let clear=0;
 for(const tx of [C-5,C,C+5]){
  const dy=22-origin.y,ex=tx-origin.x,ez=C-origin.z,range=Math.hypot(ex,dy,ez);
  const hit=c.rayWall(origin,{x:ex/range,y:dy/range,z:ez/range},range);
  if(!hit||hit.t>=range-.09)clear++;
 }
 ok(clear>=1,`annex roof ${dx} has an unobstructed anti-Leviathan firing lane`);
}
ok(snap.boxes<7900&&snap.gridReferences<78000,'bounded collision index stage154');
for(const n of [1,35,60,90,99]){c.buildMap(n);ok(c.ceilingHeight()<=20.5,`map ${n} unchanged`);}
console.log(`Stage154 real annex routes ${checks} PASS; walked steps=${steps}, props=${P.length}, physical AABBs=${snap.boxes}, grid refs=${snap.gridReferences}`);
