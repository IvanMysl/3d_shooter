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
   ok(next!==null,`${label}: blocked at x=${X.toFixed(3)}, z=${Z.toFixed(3)}, feet=${feet.toFixed(3)}`);
   X=next.x;Z=next.z;feet=next.feet;grounded=next.grounded;steps++;
  }
  ok(Math.hypot(tx-X,tz-Z)<.03,`${label}: reached waypoint ${tx},${tz}`);
 }
 ok(grounded,`${label}: grounded at destination`);
 return feet;
}
for(const sign of [-1,1]){
 const id=sign<0?'transit-link-north':'transit-link-south';
 const link=P.filter(p=>p.group===id),Z=C+sign*34;
 ok(link.filter(p=>p.kind==='stair').length===20,`${id}: exactly 20 physical steps`);
 ok(link.filter(p=>p.kind==='landing').length===1,`${id}: switchback landing`);
 ok(link.filter(p=>p.kind==='skyway').length===1,`${id}: rooftop exit`);
 ok(link.every(p=>p.box[4]<=15),`${id}: stays below arena ceiling and crane`);
 const y=walk(id,C+1,Z+sign*6,8,[[C+1,Z+sign*10.72],[C-1,Z+sign*10.72],[C-1,Z+sign*1.3]]);
 ok(Math.abs(y-12)<.03,`${id}: physically walked from 8m roof to 12m gallery`);
 ok(!c.worldSolidBodyCollision(C-1,Z+sign*1.3,.23,12,1.95),`${id}: free gallery headroom`);
}
for(const [id,dx,dz] of [['WEST-EXCHANGE',-17,9],['EAST-EXCHANGE',17,-7]]){
 const station=P.filter(p=>p.group==='exchange-'+id),X=C+dx,Z=C+dz;
 ok(station.filter(p=>p.kind==='stair').length===25,`${id}: 25 solid roof risers`);
 ok(station.filter(p=>p.kind==='deck').length===4,`${id}: roof split into four non-overlapping sections`);
 ok(station.filter(p=>p.kind==='facade').length>=5,`${id}: genuine walls and doorways`);
 ok(station.some(p=>p.kind==='console')&&station.some(p=>p.kind==='barricade'),`${id}: cover and equipment`);
 const feet=walk(id,X+2.4,Z-4.55,0,[[X+2.4,Z-3.55],[X+2.4,Z+3.8],[X,Z+3.75]]);
 ok(Math.abs(feet-5)<.03,`${id}: walked from 0 to 5m terrace`);
 ok(!c.worldSolidBodyCollision(X,Z+3.75,.23,5,1.95),`${id}: rooftop gun deck headroom`);
 for(const targetX of [C-4,C,C+4]){
  const oy=6.4,dy=22-oy,d=Math.hypot(targetX-X,C-(Z+3.75),dy);
  const obstruction=c.rayWall({x:X,y:oy,z:Z+3.75},
   {x:(targetX-X)/d,y:dy/d,z:(C-(Z+3.75))/d},d);
  ok(!obstruction||obstruction.t>=d-.05,`${id}: clear high-angle line of fire to central airspace`);
 }
}
ok(snap.boxes<7400&&snap.gridReferences<76000,'bounded collision index');
for(const n of [1,35,60,90,99]){c.buildMap(n);ok(c.ceilingHeight()<=20.5,`map ${n} unchanged`);}
console.log(`Stage153 real routes ${checks} PASS; walked steps=${steps}, authored AABBs=${P.length}, physical AABBs=${snap.boxes}, grid refs=${snap.gridReferences}`);
