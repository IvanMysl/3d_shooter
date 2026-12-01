'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path');
const R=path.resolve(__dirname,'..'),src=f=>fs.readFileSync(path.join(R,'src',f),'utf8');
const audit=JSON.parse(fs.readFileSync(path.join(R,'description/audits/STAGE162_CEILING_AUDIT.json')));
const low=new Set(audit.low_levels),high=audit.total-low.size;
let checks=0;const check=(v,msg)=>{assert.ok(v,msg);checks++;};
const c={Math,Number,Array,Map,Set,Float32Array,Int32Array,Int16Array,Int8Array,Uint8Array,console,
 game:{sector:1,p:{x:16,z:16,feetY:0,slowBullets:1},enemies:[],spawned:0,idCounter:0},
 mapSize:32,sectorStyle:1,save:{settings:{quality:0}},themes:[{accent:[.5,.8,1]}],bossNames:['BOSS'],
 pick:a=>a[0],rand:(a,b)=>(a+b)/2,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),hypot:Math.hypot,
 floorHeight:()=>0,ceilingHeight:()=>18,enemyBodyRadius:()=>.3,enemyBodyHeight:()=>1.5,
 enemyCrowdRadius:()=>.3,distance:(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),
 '$':()=>({style:{},textContent:''}),sound:()=>{},toast:()=>{}};
vm.createContext(c);
const def=src('12-arsenal-and-game.js'),start=def.indexOf('const enemies='),
 fn='function enemyBehaviorRole(type){return ENDEMIC_GROUND[type]?.role||type;}';
const finish=def.indexOf(fn)+fn.length;assert(finish>start);vm.runInContext(def.slice(start,finish),c);
vm.runInContext(src('13-enemy-navigation-spawn.js'),c);
// Avoid the heavyweight world-builder in this isolated spawning test. Its
// collision-aware placement is covered by the unchanged Stage162 tests.
vm.runInContext('randFloor=()=>({x:10,z:10,feetY:0});',c);
const get=x=>vm.runInContext(x,c);
check(get('Object.keys(ENDEMIC_GROUND).length')===10,'ground type total');
check(get('Object.keys(ENDEMIC_AIR).length')===8,'flying type total');
check(get('ENDEMIC_BLOCKS.length')===10,'ten ecological regions');
check(low.size===30&&high===70,'original 30/70 map ceiling rule');
for(let sector=1;sector<=100;sector++){
 c.game.sector=sector;c.game.enemies=[];c.game.idCounter=0;c.game.spawned=0;
 c.ceilingHeight=()=>low.has(sector)?4.25:18;
 const block=get('endemicBlock('+sector+')'),pool=c.stage163EnemyPool(sector);
 check(pool.includes(block.ground),'own endemic '+sector);
 check(!pool.includes(get('ENDEMIC_BLOCKS['+((Math.floor((sector-1)/10)+1)%10)+'].ground')),'no foreign endemic in region '+sector);
 const e=c.spawnEnemy(block.ground);check(e&&e.type===block.ground&&!e.airborne,'ground endemic spawn '+sector);
 if(block.air){
  check(pool.includes(block.air)===!low.has(sector),'flight pool on high only '+sector);
  const air=c.spawnEnemy(block.air);check(!!air,'air creation '+sector);
  check(air.airborne===!low.has(sector),'airborne flag altitude filter '+sector);
  check(air.type===(low.has(sector)?c.enemyTypeForCeiling(block.air):block.air),'air map conversion '+sector);
 }
 for(const kind of pool)check(!(low.has(sector)&&get('!!ENDEMIC_AIR['+JSON.stringify(kind)+']')),'no high flyer in low map');
 if(!low.has(sector)&&sector>=21){
  const flying=pool.filter(t=>get('!!ENDEMIC_AIR['+JSON.stringify(t)+']')||['drone','skyhunter','skyguard','stormray'].includes(t));
  check(flying.length/pool.length>.30,'aerial share >=30% on high maps '+sector);
 }
}
for(const t of get('Object.keys(ENDEMIC_AIR)')){
 check(get('ENDEMIC_AIR['+JSON.stringify(t)+'].vertical')>=2.6,'flyer changes height '+t);
 check(get('ENDEMIC_AIR['+JSON.stringify(t)+'].range')>=15,'long-range 3D battle '+t);
}
check(!src('13-enemy-navigation-spawn.js').includes("if(g.sector>11)pool.push('drone')"),'legacy global spawn pool removed');
check(src('09-robot-foundry-artifacts.js').includes('buildEndemicAirframe'),'air geometry exists');
check(src('09-robot-foundry-artifacts.js').includes('buildEndemicGroundSkin'),'ground geometry exists');
console.log(JSON.stringify({stage:163,checks,low:low.size,high,newGround:10,newAerial:8}));
