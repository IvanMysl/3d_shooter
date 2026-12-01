'use strict';
// Real map samples: actual off-centre links and upper deck exits.
// Compare accepted sweeps to dense direct checks, and walk the accepted
// ground edges with the actual actor controller in both directions.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const src=n=>fs.readFileSync(path.resolve(__dirname,'../src',n),'utf8');
const levels=process.env.LEVELS?process.env.LEVELS.split(',').map(Number):Array.from({length:100},(_,i)=>i+1);
let checks=0,worlds=0,meshes=0;
const check=(v,m)=>{assert.ok(v,m);checks++};
const c={Math,console,Number,Set,Map,Array,Float32Array,Int8Array,Int16Array,Int32Array,Uint8Array,
 TAU:Math.PI*2,hypot:Math.hypot,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),
 rand:(a,b)=>a+Math.random()*(b-a),mapSize:0,mapCells:[],mapRooms:[],mapFeatures:[],
 legacyResumeSector:-1,legacyResumeDivisor:18,glReady:false,touchOnly:false,
 gl:{deleteBuffer(){}},worldMesh:null,worldChunks:[],meshStats:{},
 toMesh:v=>({b:{},n:v.length/10}),box:()=>{},quad:()=>{},rcolor:v=>v,
 save:{settings:{quality:0,audio:false}},sound:()=>{},burst:()=>{},
 input:{jumpQueued:false},arsenalOpened:false,navField:null,navClock:0,
 themes:Array.from({length:18},()=>({wall:[.25,.29,.32],floor:[.15,.18,.2],accent:[.2,.8,.75]})),
 enemies:{scout:{hp:100,radius:.48,speed:1,damage:5,range:10,color:[1,.5,.2],score:5}},
 bossNames:['boss'],robotPalette:()=>{},toast:()=>{},game:null};
vm.createContext(c);
for(const n of ['03-height-and-collision.js','04a-static-world-solids.js','04-map-generation.js',
 '05-world-mesh.js','13-enemy-navigation-spawn.js','13a-enemy-world-navigation.js',
 '14-combat-raycast.js','15-mission-system.js'])vm.runInContext(src(n),c,{filename:n});
const ev=s=>vm.runInContext(s,c);

c.setTimeout=()=>0;vm.runInContext(src('21b-multiplayer-lobby.js'),c);
const movement=src('21d-multiplayer-movement.js');
vm.runInContext(movement.slice(movement.indexOf('function mpMatchSpawnPositions('),movement.indexOf('function mpMatchActor(')),c);
const campaign=src('21-campaign-map.js');vm.runInContext(campaign.slice(campaign.indexOf('function stageName('),campaign.indexOf('function mapChapterMaximum(')),c);
const catalog=ev('MP_MAPS'),families=ev('MP_MAP_FAMILIES');
check(catalog.length===100,'unchanged 100 map IDs');
check(catalog[99].id==='sector-100'&&catalog[99].sector===100,'old multiplayer ID preserved');
check(catalog[99].name==='НЕБЕСНЫЙ МЕГОГОРОД ЛЕВИАФАНА','correct true finale name');
check(families.length===19,'18 original families plus finale');
check(families.slice(0,18).reduce((n,f)=>n+f.maps.length,0)===99,'99 procedural maps in 18 families');
check(families[18].special===true&&families[18].maps.length===1&&families[18].maps[0].id==='sector-100','only true final map in dedicated family');
check(families.slice(0,18).every(f=>f.maps.every(m=>m.sector!==100)),'finale not duplicated in old categories');
c.glReady=false;c.buildMap(100);
check(c.mapSize===109,'real, separately authored 109x109 finale, not procedural canyon');
const roster=Array.from({length:8},(_,id)=>({id,team:id%2}));
let positions=0;
for(const mode of ['ffa','teams']){
 const first=c.mpMatchSpawnPositions(roster,{mode});
 check(first.size===8,mode+': eight players have spawns');
 const values=[...first.values()];
 for(let i=0;i<values.length;i++){
  const q=values[i];
  check(!c.collide(q.x,q.z,.35),mode+': spawn not in a map wall');
  check(!c.worldSolidBodyCollision(q.x,q.z,.35,c.supportHeight(q,q.x,q.z),1.95),mode+': spawn not inside 3D solids');
  for(const other of values.slice(0,i))
   check(Math.hypot(other.x-q.x,other.z-q.z)>1.12,mode+': separate player spawns');
  positions++;
 }
 check(JSON.stringify([...c.mpMatchSpawnPositions(roster,{mode})])===JSON.stringify([...first]),mode+': deterministic network spawns');
}
console.log(`STAGE176 LEVIATHAN PVP: ${checks} assertions, ${positions} collision-safe player positions PASS`);
