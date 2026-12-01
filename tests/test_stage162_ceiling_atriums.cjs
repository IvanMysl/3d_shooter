'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const src=n=>fs.readFileSync(path.join(__dirname,'../src',n),'utf8');
let checks=0,bots=0,bosses=0,equipment=0,mesh=0;
function check(value,message){assert.ok(value,message);checks++;}
const c={Math,console,Float32Array,Int16Array,Int32Array,Int8Array,Uint8Array,
 TAU:Math.PI*2,hypot:Math.hypot,clamp:(v,a,b)=>Math.min(b,Math.max(a,v)),
 rand:(a,b)=>a+Math.random()*(b-a),distance:(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),
 mapSize:0,mapCells:[],mapRooms:[],mapFeatures:[],legacyResumeSector:-1,legacyResumeDivisor:18,
 glReady:false,touchOnly:false,gl:{deleteBuffer(){}},worldMesh:null,worldChunks:[],meshStats:{},
 toMesh:v=>({b:{},n:v.length/10}),box:()=>{},quad:()=>{},rcolor:v=>v,
 save:{settings:{quality:0,audio:false},credits:0},sound:()=>{},burst:()=>{},saveRun:()=>{},
 '$':()=>({textContent:'',style:{}}),toast:()=>{},input:{jumpQueued:false},arsenalOpened:false,
 navField:null,navClock:0,game:null,
 themes:Array.from({length:18},()=>({wall:[.25,.29,.32],floor:[.15,.18,.2],accent:[.2,.8,.75]})),
 enemies:{scout:{hp:100,radius:.48,speed:2.2,damage:8,range:12,color:[1,.5,.2],score:10},
  brute:{hp:200,radius:.76,speed:1.3,damage:16,range:8,color:[1,.3,.1],score:20},
  drone:{hp:100,radius:.61,speed:2,damage:7,range:12,color:[.2,.7,1],score:18}},
 bossNames:['BOSS']};
vm.createContext(c);
for(const f of ['03-height-and-collision.js','04a-static-world-solids.js',
 '04-map-generation.js','05-world-mesh.js','13-enemy-navigation-spawn.js',
 '13a-enemy-world-navigation.js','14-combat-raycast.js','15-mission-system.js','16-mission-devices.js'])
 vm.runInContext(src(f),c,{filename:f});

const catalog=src('12-arsenal-and-game.js').match(/const enemies=(.*?);/)[1];
c.enemies=vm.runInContext('('+catalog+')',c);
let low=0,high=0,earlyLow=0,atriums=0,unique=new Set();
for(let level=1;level<=100;level++){
 c.buildMap(level);const roof=c.ceilingHeight();if(roof<7.4){low++;if(level<=20)earlyLow++;}else high++;
 const sky=c.stage162SkyPlan(level);
 if(sky){
  atriums++;check(roof>=15.4,'tall reimagined roof '+level);
  const tiles=Array.from(vm.runInContext("deckCells",c)).filter(y=>y>=6.5);
  check(tiles.length>=12,'usable sky decks '+level);
  const shape=vm.runInContext("stage162SkySpecs",c).map(t=>[t.x-c.mapSize/2,t.z-c.mapSize/2,t.y.toFixed(2)]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  unique.add(JSON.stringify(shape));
  for(const t of vm.runInContext("stage162SkySpecs",c)){
   check(c.mapCells[t.z][t.x]===0,'platform never intersects wall');
   check(Math.abs(c.deckAtCell(t.x,t.z)-t.y)<.001,'same physics and display deck cell');
   check(roof-t.y>2.3,'actor headroom');
   check(Math.abs(c.supportHeight({feetY:t.y+.02},t.x+.5,t.z+.5)-t.y)<.002,'flying actor can land on the high deck');
  }
 }
 c.game={sector:level,p:{x:c.spawnX,z:c.spawnZ,feetY:0},enemies:[],spawned:0,idCounter:0};
 for(const type of ['drone','skyhunter','skyguard','stormray']){
  const expected=roof<7.4?({drone:'shooter',skyhunter:'artillery',skyguard:'warden',stormray:'sniper'})[type]:type;
  assert.equal(c.enemyTypeForCeiling(type),expected);checks++;
  const e={type,airborne:true,x:c.spawnX,z:c.spawnZ,feetY:2,hp:42,id:8};c.normalizeLowDeckEnemy(e);
  assert.equal(e.type,expected);assert.equal(e.airborne,roof>=7.4);assert.equal(e.hp,42);checks+=3;
  c.game.enemies=[];const bot=c.spawnEnemy(type);assert.ok(bot,`spawn ${level} ${type}`);assert.equal(bot.type,expected);assert.equal(bot.airborne,roof>=7.4);checks+=3;
 }
}
assert.equal(low,30);assert.equal(high,70);assert.equal(earlyLow,11);
assert.equal(atriums,16);check(unique.size>=8,'skyline silhouettes distinct');
assert.ok(!src('10-first-person-render.js').includes('draw(geom.orb,enemy.x,.032+floorHeight'));
console.log(JSON.stringify({low,high,checks:checks+3}));
