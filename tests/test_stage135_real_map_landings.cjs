'use strict';
// Real generated geometry: independent landing sampling on all 100 arenas.
// No fake floors or scripted landing positions. Actual vertical collision code.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const ROOT=path.resolve(__dirname,'..'),read=n=>fs.readFileSync(path.join(ROOT,'src',n),'utf8');
const c={Math,console,Number,Set,Map,Array,Float32Array,Int8Array,Int16Array,Int32Array,Uint8Array,
 TAU:Math.PI*2,hypot:Math.hypot,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),rand:(a,b)=>a+(b-a)*.51,
 mapSize:0,mapCells:[],mapRooms:[],mapFeatures:[],legacyResumeSector:-1,legacyResumeDivisor:18,
 glReady:true,touchOnly:false,gl:{deleteBuffer(){}},worldMesh:null,worldChunks:[],meshStats:{},
 toMesh:v=>({b:{},n:v.length/10}),box(){},quad(){},rcolor:v=>v,
 save:{settings:{quality:1,audio:false,flightVertical:1}},sound(){},burst(){},toast(){},
 input:{keys:{},jumpHeld:false,jumpQueued:false},arsenalOpened:false,navField:null,navClock:0,
 themes:Array.from({length:18},()=>({wall:[.25,.29,.32],floor:[.15,.18,.20],accent:[.2,.8,.75]})),
 enemies:{scout:{hp:100,radius:.48,speed:1,damage:5,range:10,color:[1,.5,.2],score:5}},
 bossNames:['boss'],robotPalette(){},game:null,mpMatch:null};
vm.createContext(c);
for(const f of ['03-height-and-collision.js','04a-static-world-solids.js','04-map-generation.js','05-world-mesh.js',
 '13-enemy-navigation-spawn.js','13a-enemy-world-navigation.js','14-combat-raycast.js'])vm.runInContext(read(f),c,{filename:f});
let checks=0,samples=0,metals=0,raisedSamples=0,skips=0,particleTotal=0;
const ok=(v,msg)=>{assert.ok(v,msg);checks++};
const levels=process.env.LEVELS?process.env.LEVELS.split(',').map(Number):Array.from({length:100},(_,i)=>i+1);
for(const level of levels){
 c.glReady=true;c.buildMap(level);
 let accepted=0;
 const cells=[];
 for(let z=2;z<c.mapSize-2;z+=4)for(let x=2;x<c.mapSize-2;x+=4)cells.push([x+.5,z+.5]);
 cells.unshift([c.spawnX,c.spawnZ]);
 for(const [x,z] of cells){
  if(accepted>=4)break;
  if(c.collide(x,z,.23))continue;
  const base=c.floorHeight(x,z),support=c.worldActorGround(x,z,.23,base+.008);
  if(!Number.isFinite(support)||support<0||support>c.ceilingHeight()-4.2)continue;
  const fromY=support+2.2;
  if(c.worldSolidBodyCollision(x,z,.23,support+.01,1.95)||
     c.worldSolidBodyCollision(x,z,.23,fromY,1.95)||
     c.worldSolidHeadBarrier(x,z,.23,support+1.95,fromY+1.95)!==null)continue;
  const p={x,z,feetY:fromY,vy:0,grounded:false,flying:false,hp:100,energy:100};
  c.game={p,enemies:[],nodes:[],devices:[],particles:[],t:0};
  let n=0;
  while(!p.grounded&&n++<200)c.updateVertical(p,1/60);
  ok(p.grounded,`L${level} ${x} ${z}: fell to a real surface`);
  ok(!c.collide(p.x,p.z,.23)&&!c.worldSolidBodyCollision(p.x,p.z,.23,p.feetY,1.95),
   `L${level} ${x} ${z}: no solid-body intersection`);
  const dust=c.game.particles.filter(v=>v.fxDust);
  ok(dust.length>=4,`L${level}: impact has visible dust`);
  for(const d of dust){
   ok(Math.abs(d.fxBaseY-(p.feetY+.044))<.02,`L${level} dust anchored at contact`);
  }
  c.updateVertical(p,1/60);
  ok(c.game.particles.length===dust.length,`L${level}: no duplicate plume`);
  metals+=p.feetY>c.floorHeight(x,z)+.065?1:0;
  particleTotal+=dust.length;accepted++;samples++;
 }
 ok(accepted>0,`L${level} has at least one actual falling surface`);
 // Also sample ACTUAL elevated decks, not merely the default ground cells.
 // Their top is read from the game's own floor/deck/solid geometry.
 if(level===5||level%10===0){
  let raised=0;
  for(let z=3;z<c.mapSize-3&&raised<3;z+=2)for(let x=3;x<c.mapSize-3&&raised<3;x+=2){
   const dx=x+.5,dz=z+.5,raw=c.deckAtCell(x,z);
   if(!(raw>1.2)||c.collide(dx,dz,.23))continue;
   const feet=c.worldActorGround(dx,dz,.23,raw+.006),terrain=c.floorHeight(dx,dz);
   if(!(feet>terrain+.75)||feet>c.ceilingHeight()-4.3)continue;
   const altitude=feet+1.9;
   if(c.worldSolidBodyCollision(dx,dz,.23,feet+.004,1.95)||
      c.worldSolidBodyCollision(dx,dz,.23,altitude,1.95)||
      c.worldDeckHeadBarrier(dx,dz,.23,feet+1.95,altitude+1.95)!==null||
      c.worldSolidHeadBarrier(dx,dz,.23,feet+1.95,altitude+1.95)!==null)continue;
   const p={x:dx,z:dz,feetY:altitude,vy:0,grounded:false,flying:false,hp:100,energy:100};
   c.game={p,enemies:[],nodes:[],devices:[],particles:[],t:0};
   let ticks=0;while(!p.grounded&&ticks++<200)c.updateVertical(p,1/60);
   ok(p.grounded,`L${level}: falls onto raised visible deck`);
   ok(Math.abs(p.feetY-feet)<.04,`L${level}: particles land on deck, not ground below`);
   const fx=c.game.particles.filter(p=>p.fxDust);
   ok(fx.length>=4,`L${level}: raised landing visible`);
   ok(fx.every(b=>Math.abs(b.fxBaseY-(feet+.044))<.04),`L${level}: raised particle positions`);
   raised++;raisedSamples++;metals++;samples++;particleTotal+=fx.length;
  }
 }
 if(process.env.VERBOSE)console.error(`L${level} landings=${accepted}`);
}
console.log(`Stage135 real-map landing dust: ${levels.length} maps, ${samples} real landings, ${metals} raised supports, ${checks} PASS, ${particleTotal} particles`);
