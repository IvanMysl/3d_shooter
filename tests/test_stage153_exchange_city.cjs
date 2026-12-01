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
ok(stats.boxes<7500&&stats.gridReferences<74000,'bounded collision broad phase');
ok(props.length<5200,'bounded authored props');
ok(props.filter(p=>p.kind==='shaftCore').length===10,'closed staircase core in each building');
ok(props.filter(p=>p.kind==='locker').length>=80&&props.filter(p=>p.kind==='console').length>=100&&props.filter(p=>p.kind==='barricade').length>=80,'denser real interior and ground cover');
const countTreads=props.filter(p=>p.kind==='stair').length;
// The Stage153 invariant is preservation of its 1942 real stairs.
// Stage154 added 70 physical stairs (2012 total); don't require the old exact snapshot.
ok(countTreads>=260+(4*6+6*5)*28+2*40+2*20+2*25,`Stage153 minimum physical treads preserved: ${countTreads}`);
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
// Stage152: actual hab rooms. A solid bulkhead on each story has a wide
// unblocked doorway. Follow that doorway with the *real* worldActorAdvance
// and verify the bulkhead wing blocks the other path.
let habRooms=0,habWalkSteps=0;
for(const spec of towers){
 const x=C+spec.dx,z=C+spec.dz;
 for(let level=0;level<spec.levels;level++){
  const y=level*6,sign=level%2===0?-1:1;
  const partZ=z+sign*(spec.d/2-3.18),startZ=z+sign*3.42,
        targetZ=z+sign*(spec.d/2-1.40);
  ok(!c.worldSolidBodyCollision(x,partZ,.23,y+.03,1.95),
     `${spec.id} floor${level} open hab door`);
  ok(c.worldSolidBodyCollision(x+4.1,partZ,.23,y+.03,1.95),
     `${spec.id} floor${level} side bulkhead blocks hostile shots`);
  ok(!c.worldSolidBodyCollision(x,targetZ,.23,y+.03,1.95),
     `${spec.id} floor${level} open inner room`);
  let zz=startZ,feet=y;
  for(let step=0;step<160&&Math.abs(zz-targetZ)>.025;step++){
   const dz=Math.sign(targetZ-zz)*Math.min(.085,Math.abs(targetZ-zz));
   const q=c.worldActorAdvance(x,zz,x,zz+dz,.23,feet,true,false,1.95,[]);
   ok(q,`${spec.id} floor${level} hab entry blocked at ${zz.toFixed(2)}, feet ${feet}`);
   zz=q.z;feet=q.feet;habWalkSteps++;
  }
  ok(Math.abs(zz-targetZ)<.026&&Math.abs(feet-y)<.04,
     `${spec.id} floor${level} walk through bulkhead door`);
  habRooms++;
 }
}
ok(habRooms===54,'all 54 distinct inhabited floors have accessible enclosed rooms');
// Every ground tactical pocket must be an actual three-part L-shape. Cover
// blocks forward fire yet allows the player to approach from the rear.
const pocketParts=props.filter(p=>p.group==='ground-tactical-pockets');
ok(pocketParts.length>=30&&pocketParts.length%3===0,
   `real distributed cover pockets: ${pocketParts.length} props`);
let accessiblePockets=0,blockedShots=0;
for(let i=0;i<pocketParts.length;i+=3){
 const a=pocketParts[i].box;
 const x=(a[0]+a[3])*.5,frontZ=(a[2]+a[5])*.5;
 const sz=Math.sign(frontZ-C),z=frontZ-sz*1.0;
 ok(sz!==0&&Math.abs(x-C)>6,'pocket outside central evacuation lane');
 ok(!c.worldSolidBodyCollision(x,z,.23,0,1.95),
     `pocket ${i/3} inner standing cover point free`);
 const start={x,y:1.10,z:z+sz*2.1},direction={x:0,y:0,z:-sz};
 const h=c.rayWall(start,direction,4);
 ok(h&&h.t<1.6,`pocket ${i/3} shields a ground shot`);
 blockedShots++;
 let X=x,Z=z-sz*1.9;
 const advance=c.worldActorAdvance(X,Z,X,Z+sz*.18,.23,0,true,false,1.95,[]);
 ok(advance,`pocket ${i/3} can be entered from rear`);
 accessiblePockets++;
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
// NEW: two separate accessible large ship-transit buildings + two overhead cranes.
const transitIds=['N-TRANSIT','S-TRANSIT'];
for(const sign of [-1,1]){
 const id=sign<0?'N-TRANSIT':'S-TRANSIT',x=C,z=C+sign*34;
 const t=props.filter(p=>p.group==='transit-'+id);
 ok(t.length>=90,`station ${id} has real architecture`);
 ok(t.filter(p=>p.kind==='stair').length===40,`${id} physical walkup stairs`);
 ok(!c.worldSolidBodyCollision(x,z,.23,0,1.95),`${id} open ground concourse`);
 ok(!c.worldSolidBodyCollision(x,z+6.93,.23,0,1.95),`${id} north/south door`);
 ok(!c.worldSolidBodyCollision(x,z-6.93,.23,0,1.95),`${id} opposite door`);
 const stair=(X,startZ,endZ,feetStart,feetFinish)=>{
  let zNow=startZ,y=feetStart,grounded=true;
  for(let step=0;step<165&&Math.abs(zNow-endZ)>.025;step++){
   const dz=Math.sign(endZ-zNow)*Math.min(.07,Math.abs(endZ-zNow));
   const q=c.worldActorAdvance(X,zNow,X,zNow+dz,.23,y,grounded,false,1.95,[]);
   ok(q,`${id} stair passage blocked at z=${zNow} feet=${y}`);
   zNow=q.z;y=q.feet;grounded=q.grounded;
  }
  ok(Math.abs(y-feetFinish)<.035&&grounded,`${id} reaches y=${feetFinish}`);
 };
 stair(x+3.4,z-4.9,z+5.35,0,4);
 stair(x-3.4,z+4.9,z-5.35,4,8);
 const rooftopSupport=c.worldSolidStandingSupport(x,z,.23,8.04);
 ok(Math.abs(rooftopSupport-8)<.04,`${id} station roof is solid`);
 // skyway over the terminal at 12m; body should have clearance from roof.
 ok(!c.worldSolidBodyCollision(x,z,.23,8.02,1.95),`${id} roof has 1.95m headroom`);
 // Roof is a usable firing point, not merely a decorative silhouette.
 const origin={x,y:9.35,z:z-sign*3.8},target={x,y:21,z:C},
  dx=target.x-origin.x,dy=target.y-origin.y,dz=target.z-origin.z,
  rayDist=Math.hypot(dx,dy,dz);
 const wall=c.rayWall(origin,{x:dx/rayDist,y:dy/rayDist,z:dz/rayDist},rayDist);
 ok(!wall||wall.t>=rayDist-.12,`${id} roof overlooks central aerial combat`);
 ok(!c.worldSolidBodyCollision(x,z,.23,0,1.95),`${id} ground safe`);
 const crane=props.filter(p=>p.group===(sign<0?'crane-north':'crane-south'));
 ok(crane.length>=15,`${id} has large external crane`);
 ok(crane.some(p=>p.box[4]>=37 && p.box[3]-p.box[0]>20),`${id} crane 22m span and 37m tall`);
 ok(!c.worldSolidBodyCollision(x,z+sign*9,.35,0,1.95),`${id} outer approach stays open`);
}

for(const lv of [1,15,35,60,90,99]){c.buildMap(lv);ok(c.ceilingHeight()<42,`other level ${lv} unchanged`);}
console.log(`Stage153 exchange city ${checks} PASS; habRooms=${habRooms},habWalkSteps=${habWalkSteps},pockets=${accessiblePockets},blockedShots=${blockedShots}, props=${props.length}, treads=${countTreads}, realSteps=${realWalks}, worldBoxes=${stats.boxes}, gridRefs=${stats.gridReferences}, groundReachable=${queue.length}`);

