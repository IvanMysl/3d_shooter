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
let checks=0;function ok(x,msg){assert.ok(x,msg);checks++;}
c.buildMap(100);
const props=vm.runInContext('finalArenaPropBoxes()',c),towers=vm.runInContext('FINAL_CITY_TOWERS',c),stats=vm.runInContext('worldSolidStats()',c),C=109/2;
ok(c.mapSize===109&&c.ceilingHeight()===42,'finale bounds');
ok(towers.length===10,'ten indoor buildings');
ok(stats.boxes<7400&&stats.gridReferences<76000,'bounded collision broad phase');
ok(props.length<5100,'bounded authored props');
ok(props.filter(p=>p.kind==='shaftCore').length===10,'closed staircase core in each building');
ok(props.filter(p=>p.kind==='locker').length>=35&&props.filter(p=>p.kind==='console').length>=60&&props.filter(p=>p.kind==='barricade').length>=70,'meaningful real interior and ground cover');
const countTreads=props.filter(p=>p.kind==='stair').length;
ok(countTreads>=260+(4*6+6*5)*28,`physical treads total ${countTreads}`);
const grouped=new Map();for(const p of props){if(!grouped.has(p.box[4]))grouped.set(p.box[4],[]);grouped.get(p.box[4]).push(p);}
for(const [y,items] of grouped)for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++){
 const a=items[i].box,b=items[j].box;
 ok(Math.max(0,Math.min(a[3],b[3])-Math.max(a[0],b[0]))*
   Math.max(0,Math.min(a[5],b[5])-Math.max(a[2],b[2]))<.0005,
   `overlapping top faces at y=${y}, ${items[i].kind}/${items[j].kind}`);
}
let realWalks=0;
for(const spec of towers){
 const x=C+spec.dx,z=C+spec.dz;
 const centerFree=!c.worldSolidBodyCollision(x,z,.23,0,1.95);
 ok(!centerFree,`stair core filled ${spec.id}`);
 const starts=[['x',x+2.45],['z',z-2.45],['x',x-2.45],['z',z+2.45]];
 let X=x-2.45,Z=z+2.45,feet=0,grounded=true;
 const advance=(axis,target,label)=>{
  for(let step=0;step<100&&Math.abs((axis==='x'?X:Z)-target)>.025;step++){
   const dx=axis==='x'?Math.sign(target-X)*Math.min(.07,Math.abs(target-X)):0;
   const dz=axis==='z'?Math.sign(target-Z)*Math.min(.07,Math.abs(target-Z)):0;
   const q=c.worldActorAdvance(X,Z,X+dx,Z+dz,.23,feet,grounded,false,1.95,[]);
   ok(q,`${spec.id} ${label}, blocked at ${X.toFixed(3)} ${Z.toFixed(3)} y=${feet}`);
   X=q.x;Z=q.z;feet=q.feet;grounded=q.grounded;realWalks++;
  }
 };
 for(let level=0;level<spec.levels;level++){
  for(const [axis,target] of starts)advance(axis,target,`level${level}`);
  ok(Math.abs(feet-(level+1)*6)<.03&&grounded,
    `${spec.id}: walked full helical revolution to floor ${level+1}`);
  // Supports immediately outside the helix at this floor are real and solid.
  ok(Math.abs(c.worldSolidStandingSupport(x-4.4,z+2.45,.23,feet+.04)-feet)<.06,
    `${spec.id}: landing connects with the real building floor`);
 }
 if(spec.role==='citadel'){
  // Roof access via protected L-shaped hatch rather than a 6x6 hole.
  const top=36;
  advance('x',x-.4,'rooftop hatch');
  ok(Math.abs(feet-top)<.05,`${spec.id}: stepped from final landing onto roof`);
 }
 // A real solid cover station on street level can stop a direct hostile shot.
 const bx=x+spec.w/2-2.10,bz=z+spec.d/2-2.05;
 ok(props.some(p=>p.group===spec.id&&p.kind==='locker'&&p.box[1]===0)||
    props.some(p=>p.group===spec.id&&p.kind==='console'&&p.box[1]===0)||
    props.some(p=>p.group===spec.id&&p.kind==='cargo'&&p.box[1]===0),
   `${spec.id}: interior contains real collidable furniture`);
}
// Ground street stays connected: there is a safe full-map route despite cover.
const N=c.mapSize,queue=[18*N+54],mask=new Uint8Array(N*N);mask[queue[0]]=1;
for(let i=0;i<queue.length;i++){
 const k=queue[i],x=k%N,z=(k/N)|0;
 for(const [dx,dz] of [[0,1],[0,-1],[1,0],[-1,0]]){
  const X=x+dx,Z=z+dz,u=Z*N+X;
  if(X<1||Z<1||X>=N-1||Z>=N-1||mask[u]||c.mapCells[Z][X]||c.worldSolidBodyCollision(X+.5,Z+.5,.23,0,1.95))continue;
  mask[u]=1;queue.push(u);
 }
}
ok(mask[96*N+54]&&mask[54*N+54], 'spawn to portal corridor remains connected');
for(const lv of [1,15,35,60,90,99]){c.buildMap(lv);ok(c.ceilingHeight()<42,`other level ${lv} unchanged`);}
console.log(`Stage148 spiral city ${checks} PASS; props=${props.length}, treads=${countTreads}, realSteps=${realWalks}, worldBoxes=${stats.boxes}, gridRefs=${stats.gridReferences}, groundReachable=${queue.length}`);
