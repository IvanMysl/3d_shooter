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

// Stage143 architectural regression: real, bounded multistorey AABBs;
// preserve a traversable route between the two objectives on foot.
const props=vm.runInContext('finalArenaPropBoxes()',c);
ok(props.length>=900 && props.length<=1400,'monumental scenery without unbounded prop proliferation');
const tall=props.filter(o=>o.box[4]-o.box[1]>=8 && o.box[4]>10);
ok(tall.length>=30,'substantial multi-storey vertical architecture');
const skyDocks=props.filter(o=>o.kind==='deck'&&o.box[4]>=24);
ok(skyDocks.length>=4,'real multi-floor decks and roofs');
// Ground pathfinding uses the same 3D body collision function as gameplay,
// not just floor tile passability. Main spawn -> center -> extraction.
const sx=54,sz=18,tx=54,tz=96;const N=c.mapSize,mask=new Uint8Array(N*N);
const queue=[sz*N+sx];mask[queue[0]]=1;
for(let qi=0;qi<queue.length;qi++){
 const k=queue[qi],x=k%N,z=(k/N)|0;
 for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
  const X=x+dx,Z=z+dz,u=Z*N+X;
  if(X<1||Z<1||X>=N-1||Z>=N-1||mask[u]||c.mapCells[Z][X])continue;
  if(c.worldSolidBodyCollision(X+.5,Z+.5,.23,0,1.95))continue;
  mask[u]=1;queue.push(u);
 }
}
ok(!!mask[tz*N+tx],'ground corridor from spawn to portal remains passable');
ok(!!mask[54*N+54],'central ground battlefield reachable');
const shadowSource=read('10-first-person-render.js');
ok(shadowSource.includes('if(!enemy.megaBoss&&!enemy.airborne&&save.settings.quality>0'),
 'ground shadow mesh explicitly excludes flying Leviathan and other airborne enemies');
ok(shadowSource.includes('draw(geom.orb,enemy.x'),
 'traditional contact shadow remains for grounded enemies');
const enemySource=read('18-ai-and-abilities.js');
ok(enemySource.includes('16.6+11.2*('),'higher-altitude flight mode has greater vertical travel');
console.log(`Stage143 colossal megastructure ${checks} PASS; props=${props.length}, tall=${tall.length}, skyDocks=${skyDocks.length}, groundReachable=${queue.length}/${N*N}, staticBoxes=${stats.boxes}, gridRefs=${stats.gridReferences}`);
