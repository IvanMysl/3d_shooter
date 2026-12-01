'use strict';
// True Stage151 renderer-culling regression: build the actual 100th map, generate
// the real mesh geometry with mock GPU buffers and inspect its per-chunk AABBs.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const ROOT=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(ROOT,'src',f),'utf8');
const c={Math,console,Number,Set,Map,Array,Float32Array,Int8Array,Int16Array,Int32Array,Uint8Array,
 TAU:Math.PI*2,hypot:Math.hypot,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),rand:(a,b)=>a+(b-a)*.51,
 mapSize:0,mapCells:[],mapRooms:[],mapFeatures:[],legacyResumeSector:-1,legacyResumeDivisor:18,
 glReady:true,touchOnly:false,gl:{deleteBuffer(){}},worldMesh:null,worldChunks:[],meshStats:{},
 rcolor:v=>v,
 save:{settings:{quality:1,audio:false,flightVertical:1}},sound(){},burst(){},toast(){},refreshFlightButtons(){},
 input:{keys:{},jumpHeld:false,jumpQueued:false,flyUp:false},arsenalOpened:false,navField:null,navClock:0,
 flightSpeedMultiplier:()=>1,normalizeFlightThrottle:()=>1,
 themes:Array.from({length:18},()=>({wall:[.25,.29,.32],floor:[.15,.18,.20],accent:[.2,.8,.75]})),
 enemies:{scout:{hp:100,radius:.48,speed:1,damage:5,range:10,color:[1,.5,.2],score:5}},
 bossNames:['boss'],robotPalette(){},game:null,mpMatch:null,innerWidth:1280,innerHeight:720};
vm.createContext(c);
vm.runInContext(read('02-geometry.js'),c,{filename:'02-geometry.js'});
c.toMesh=v=>({b:{},n:v.length/10}); // preserve all real vertices; mock GPU allocation
const loadout=read('12a-loadout-economy.js');
vm.runInContext(loadout.slice(loadout.indexOf('const JETPACK_CATALOG='),loadout.indexOf('const FLIGHT_MOD_MAX_LEVEL=')),c);
for(const f of ['03-height-and-collision.js','04a-static-world-solids.js','04-map-generation.js','05-world-mesh.js',
 '13-enemy-navigation-spawn.js','13a-enemy-world-navigation.js','14-combat-raycast.js'])
 vm.runInContext(read(f),c,{filename:f});
let checks=0;const ok=(val,msg)=>{assert.ok(val,msg);checks++};
c.buildMap(100);
const chunks=c.worldChunks;
ok(chunks.length>100,'real mesh has tile batches and city groups');
ok(chunks.every(ch=>Number.isFinite(ch.x)&&Number.isFinite(ch.y)&&Number.isFinite(ch.z)&&
 Number.isFinite(ch.radius)&&Number.isFinite(ch.sphereRadius)&&ch.sphereRadius>=ch.radius&&ch.mesh.n>0),
 'every static batch has finite, conservative 3D bounds');
const heights=[1.5,18.0,34.5];
const locations=[[54.5,54.5],[54.5,18.5],[20.5,20.5],[83.5,54.5],[38.5,38.5]];
const yawSamples=Array.from({length:16},(_,i)=>i*Math.PI/8),pitchSamples=[-1.12,-.45,0,.55,1.10];
let baselineVertices=0,cullVertices=0,removed=0,visibleCandidates=0,forwardCulled=0;
const aspect=1280/720,tanVertical=Math.tan(73*Math.PI/360),tanHorizontal=tanVertical*aspect,
 tanDiagonal=tanVertical*Math.hypot(aspect,1);
for(const [x,z] of locations)for(const y of heights)for(const pitch of pitchSamples)for(const yaw of yawSamples){
 const eye=[x,y,z],forward=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
 const right=[Math.cos(yaw),0,-Math.sin(yaw)];
 const up=[-Math.sin(yaw)*Math.sin(pitch),Math.cos(pitch),-Math.cos(yaw)*Math.sin(pitch)];
 for(const chunk of chunks){
  const oldX=chunk.distanceX===undefined?chunk.x:chunk.distanceX,
   oldZ=chunk.distanceZ===undefined?chunk.z:chunk.distanceZ,
   oldR=chunk.distanceRadius===undefined?chunk.radius:chunk.distanceRadius;
  if(Math.hypot(oldX-x,oldZ-z)>47+oldR)continue; // unchanged distance step
  baselineVertices+=chunk.mesh.n;visibleCandidates++;
  const keep=c.worldChunkInCameraCone(chunk,eye,forward,tanDiagonal);
  if(keep){cullVertices+=chunk.mesh.n;continue;}
  removed++;if(chunk.x*forward[0]+chunk.y*forward[1]+chunk.z*forward[2]<0)forwardCulled++;
  // Test the actual rectangular 3D frustum against corners of the encompassing
  // AABB; no sampled front-of-camera vertex may be rejected by the sphere cone.
  for(const xx of [chunk.x-chunk.halfX,chunk.x+chunk.halfX])
  for(const zz of [chunk.z-chunk.halfZ,chunk.z+chunk.halfZ])
  for(const yy of [chunk.y-chunk.halfY,chunk.y+chunk.halfY]){
   const dx=xx-x,dy=yy-y,dz=zz-z;
   const depth=dx*forward[0]+dy*forward[1]+dz*forward[2];
   if(depth<.045||depth>60)continue;
   const side=Math.abs((dx*right[0]+dz*right[2])/depth),vertical=Math.abs((dx*up[0]+dy*up[1]+dz*up[2])/depth);
   ok(side>tanHorizontal||vertical>tanVertical,
    `false-negative culling at [${x},${y},${z}] yaw ${yaw}, pitch ${pitch}, chunk ${chunk.x},${chunk.y},${chunk.z}`);
  }
 }
}
ok(removed>0&&cullVertices<baselineVertices*.85, 'angular culling discards meaningful off-screen geometry');
// The real user plays landscape Android. Check that FOV/aspect adjustments
// preserve exact on-screen corners on both landscape and portrait viewports.
const mobileProfiles=[];
for(const [width,height] of [[820,360],[360,820]]){
 const a=width/height,fov=height>width?79:73;
 const tv=Math.tan(fov*Math.PI/360),th=tv*a,td=tv*Math.hypot(a,1);
 let before=0,after=0,checked=0;
 for(const [x,z] of locations)for(const y of heights)for(const pitch of pitchSamples)
 for(let yi=0;yi<8;yi++){
  const yaw=yi*Math.PI/4,eye=[x,y,z],
   forward=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)],
   right=[Math.cos(yaw),0,-Math.sin(yaw)],
   up=[-Math.sin(yaw)*Math.sin(pitch),Math.cos(pitch),-Math.cos(yaw)*Math.sin(pitch)];
  for(const q of chunks){
   const bx=q.distanceX===undefined?q.x:q.distanceX,
    bz=q.distanceZ===undefined?q.z:q.distanceZ,br=q.distanceRadius===undefined?q.radius:q.distanceRadius;
   if(Math.hypot(bx-x,bz-z)>47+br)continue;
   before+=q.mesh.n;
   if(c.worldChunkInCameraCone(q,eye,forward,td)){after+=q.mesh.n;continue;}
   for(const xx of [q.x-q.halfX,q.x+q.halfX])
   for(const zz of [q.z-q.halfZ,q.z+q.halfZ])
   for(const yy of [q.y-q.halfY,q.y+q.halfY]){
    const dx=xx-x,dy=yy-y,dz=zz-z,depth=dx*forward[0]+dy*forward[1]+dz*forward[2];
    if(depth<.045||depth>60)continue;
    const side=Math.abs((dx*right[0]+dz*right[2])/depth),vertical=Math.abs((dx*up[0]+dy*up[1]+dz*up[2])/depth);
    ok(side>th||vertical>tv,`mobile ${width}x${height} incorrectly culled visible AABB corner`);checked++;
   }
  }
 }
 ok(after<before*.9,`mobile ${width}x${height} culls useful invisible batches`);
 mobileProfiles.push({width,height,renderedPercent:Math.round(after/before*1000)/10,checked});
}

// Validate the actual drawWorld() integration, not just the math helper:
// the old distance pass remains unchanged for non-finale sectors, while
// the finale invokes the conservative angular pass on camera coordinates.
let calls=0,countedVertices=0;
c.draw=mesh=>{calls++;countedVertices+=mesh.n};
c.game={sector:100,p:{x:54.5,z:54.5}};
const eye=[54.5,18,54.5],forward=[0,0,1];
const eligible=chunks.filter(q=>Math.hypot(
 q.distanceX===undefined?q.x:q.distanceX, q.distanceZ===undefined?q.z:q.distanceZ-0) >= 0 &&
 Math.hypot((q.distanceX===undefined?q.x:q.distanceX)-54.5,
  (q.distanceZ===undefined?q.z:q.distanceZ)-54.5)<=47+
  (q.distanceRadius===undefined?q.radius:q.distanceRadius));
const expected=eligible.filter(q=>c.worldChunkInCameraCone(q,eye,forward,tanDiagonal));
c.drawWorld(eye,forward);
let telemetry=vm.runInContext('worldVisibilityStats',c);
ok(telemetry.total===chunks.length&&telemetry.drawn===expected.length&&
 telemetry.coneCulled===eligible.length-expected.length&&calls===expected.length+1,
 'actual drawWorld camera-filter integration');
ok(countedVertices===telemetry.verticesDrawn&&telemetry.verticesDrawn<c.meshStats.triangles*3,
 'draw telemetry matches generated visible mesh geometry');
c.game={sector:99,p:{x:54.5,z:54.5}};
calls=0;countedVertices=0;c.drawWorld(eye,forward);
telemetry=vm.runInContext('worldVisibilityStats',c);
ok(telemetry.coneCulled===0&&telemetry.drawn===eligible.length,
 'levels 1-99 keep their old distance-only behavior');

console.log(JSON.stringify({test:'Stage151 actual geometry conservative visibility',checks,chunks:chunks.length,
 totalTriangles:c.meshStats.triangles,totalMeshVertices:chunks.reduce((s,q)=>s+q.mesh.n,0),
 baselineVertices,cullVertices,renderedPercent:Math.round(cullVertices/baselineVertices*1000)/10,
 culledCandidates:removed,visibleCandidates,forwardCulled,mobileProfiles}));
// Actual non-final map meshes (not merely a changed sector flag on map 100):
// legacy distance-only draw eligibility must be identical after Stage151.
for(const level of [1,35,99]){
 c.buildMap(level);
 const center=(c.mapSize/2)|0;
 c.game={sector:level,p:{x:center+.5,z:center+.5}};
 let drawn=0;c.draw=()=>drawn++;
 const pose=[center+.5,1.45,center+.5];
 c.drawWorld(pose,[0,0,1]);
 const eligibleOld=c.worldChunks.filter(q=>{
  const dx=(q.distanceX===undefined?q.x:q.distanceX)-c.game.p.x;
  const dz=(q.distanceZ===undefined?q.z:q.distanceZ)-c.game.p.z;
  const radius=q.distanceRadius===undefined?q.radius:q.distanceRadius;
  return Math.hypot(dx,dz)<=47+radius;
 });
 const metrics=vm.runInContext('worldVisibilityStats',c);
 ok(metrics.coneCulled===0&&metrics.drawn===eligibleOld.length&&
  drawn===eligibleOld.length+(c.worldMesh?1:0),
  `real map ${level} unchanged drawing eligibility`);
}
console.log('Stage151 non-finale real map visibility: levels 1, 35, 99 PASS');
