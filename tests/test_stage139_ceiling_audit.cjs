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

// Stage139/140: auditable classification using the SAME real buildMap,
// ceilingHeight, visible mesh and body/metal head-collision functions.
const tiers=new Map(),detail=[];let checked=0;
const expected=new Map([[4.25,46],[7.4,18],[12,16],[17.5,10],[18.5,5],[20.5,4],[42,1]]);
const selected=process.env.LEVELS?process.env.LEVELS.split(',').map(Number):Array.from({length:100},(_,i)=>i+1);
for(const level of selected){
 c.glReady=true;c.buildMap(level);
 const roof=c.ceilingHeight();
 assert.ok(expected.has(roof),`Unknown ceiling ${roof} on map ${level}`);
 const worldHigh=roof>=7.4;
 tiers.set(roof,(tiers.get(roof)||0)+1);
 let freeColumns=0,walkable=0;
 const tested=new Set();
 const positions=[[c.spawnX,c.spawnZ]];
 for(let z=3;z<c.mapSize-3;z+=6)for(let x=3;x<c.mapSize-3;x+=6)
  positions.push([x+.5,z+.5]);
 for(const [x,z] of positions){
  const k=`${x},${z}`;if(tested.has(k))continue;tested.add(k);
  if(c.collide(x,z,.23))continue;
  const base=c.worldActorGround(x,z,.23,c.floorHeight(x,z)+.004);
  if(!Number.isFinite(base))continue;
  walkable++;
  // 2.5m ABOVE the walking surface: >2x the baseline jump (~1.02m).
  // Requiring a swept head path rejects solid bridge undersides/metal.
  const desired=base+2.5;
  if(desired+1.95+.2>=roof)continue;
  if(c.worldSolidBodyCollision(x,z,.23,desired,1.95))continue;
  if(c.worldDeckHeadBarrier(x,z,.23,base+1.95,desired+1.95)!==null)continue;
  if(c.worldSolidHeadBarrier(x,z,.23,base+1.95,desired+1.95)!==null)continue;
  freeColumns++;
  break; // One proven vertical corridor per map suffices for eligibility.
 }
 if(worldHigh)assert.ok(freeColumns>0,`Map ${level}: tall nominal ceiling but no measured free vertical access`);
 detail.push({level,roof,walkable,freeColumns,boss:c.worldMapBoss,style:c.sectorStyle});checked++;
}
if(selected.length===100)for(const [h,n] of expected)assert.equal(tiers.get(h),n,`Ceiling ${h}m maps`);
const high=detail.filter(x=>x.roof>=7.4);
const veryHigh=detail.filter(x=>x.roof>=12);
if(selected.length===100){assert.equal(high.length,54);assert.equal(veryHigh.length,36);}
assert.equal(checked,selected.length);
const output={version:140,scope:'100 generated levels, actual mesh + vertical sweep',
 criterion:'ceiling >=7.4m AND at least 1 sampled climbable vertical corridor of 2.5m above ground',
 highCount:high.length,highLevels:high.map(x=>x.level),veryHighCount:veryHigh.length,
 ceilingCounts:Object.fromEntries([...tiers].sort((a,b)=>a[0]-b[0])),
 levels:detail};
if(process.env.AUDIT_OUTPUT)fs.writeFileSync(process.env.AUDIT_OUTPUT,JSON.stringify(output,null,2)+'\n');
console.log('Stage140 ceiling '+selected.length+' real maps: high='+high.length+', >=12m='+veryHigh.length+', scanned columns='+detail.reduce((v,x)=>v+x.walkable,0)+', successful vertical columns='+detail.reduce((v,x)=>v+x.freeColumns,0)+' PASS');
