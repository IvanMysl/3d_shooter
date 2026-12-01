'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.resolve(__dirname,'..');
const src=fs.readFileSync(path.join(root,'src/13-enemy-navigation-spawn.js'),'utf8');
const region=src.slice(src.indexOf('function bossEncounterPendingSurvivors(g){'),src.indexOf('// Stage95',src.indexOf('function bossEncounterPendingSurvivors(g){')));
const early=new Set(['drone','skyhunter','skyguard','stormray']);
const local=['kestrel','cinderwing','aegisfly','prismray','sickle','mantaray','zenith','nightjar'];
const airTypes=new Set([...early,...local]);
let checks=0,seq=0;
const t=(condition,msg)=>{assert(condition,msg);checks++;};
const math=Object.create(Math);math.random=()=>.6;
const ctx={Math:math,game:null,bossNames:Array.from({length:20},(_,i)=>'BOSS '+i),
 sectorStyle:0,toast(){}, ceilingHeight(){return 17.5;}, endemicBlock(level){
  return {air:level<21?null:local[Math.max(0,Math.min(7,Math.floor((level-21)/10)))]};
 },spawnEnemy(type,boss,elite,options){
   const air=airTypes.has(type);const e={id:++seq,type,boss,airborne:air,dead:false,
    hp:200,maxhp:200,damage:20,score:30,attack:1,protection:0,maxProtection:0};
   ctx.game.enemies.push(e);return e;
 }};
vm.createContext(ctx);vm.runInContext(region,ctx);
for(let level=5;level<=100;level+=5){
 const boss={id:++seq,type:'boss',boss:true,dead:false,megaBoss:level===100};
 const guards=level===100?[{id:++seq,boss:true,megaMinion:true,dead:false},{id:++seq,boss:true,megaMinion:true,dead:false}]:[];
 let g={sector:level,enemies:[boss,...guards],boss,spawned:level===100?3:1,target:level===100?3:1,
  bossEncounter:null,portalReady:false};ctx.game=g;
 if(level===100){const s=ctx.bossEncounterState(g);s.initialized=true;s.initialHeavy=3;}
 else ctx.bossStartRegularGuards(g);
 const s=g.bossEncounter;
 const started=level===100?ctx.bossStartAirEscort(g):g.enemies.find(e=>e.bossAirEscort);
 t(started&&started.airborne,`air escort level ${level}`);
 t(started.bossWaveUnit===true&&started.bossAirEscort===true,`escort flagged ${level}`);
 t(!started.bossCoreGuard&&!started.boss&&!started.legacyBoss,`escort not commander ${level}`);
 t(ctx.bossEncounterCommandersAlive(g),`real boss sustains ${level}`);
 const prevSpawned=g.spawned,prevTarget=g.target;
 s.reinforcements=1;s.timer=0;ctx.bossReinforcementWave(.5);
 const flying=g.enemies.filter(e=>e.airborne&&!e.dead);
 t(flying.length===2,`second flying unit level ${level}`);
 t(flying.every(e=>airTypes.has(e.type)),`only genuine flyers ${level}`);
 if(level===100){s.reinforcements=4;s.timer=0;ctx.bossReinforcementWave(.5);}
 s.reinforcements=level===100?7:4;s.timer=0;ctx.bossReinforcementWave(.5);
 t(g.enemies.filter(e=>e.airborne&&!e.dead).length===(level===100?3:2),`airborne cap ${level}`);
 t(g.enemies.some(e=>e.bossWaveUnit&&!e.airborne),`ground fallback at air cap ${level}`);
 t(g.spawned===prevSpawned&&g.target===prevTarget,`objective counters unchanged ${level}`);
 // Original commanders die, regardless of flyers. A flying escort must
 // not become a permanent boss or spawn waves on its own.
 for(const e of g.enemies)if(e.boss||e.bossCoreGuard)e.dead=true;
 s.timer=0;const before=g.enemies.length;ctx.bossReinforcementWave(5);
 t(s.stopped&&g.enemies.length===before,`no waves with only flyers ${level}`);
}
// Saturated floor/sky must never force a third flying unit.
for(let airCount=0;airCount<=7;airCount++){
 const g={sector:100,spawned:3,target:3,portalReady:false,
  enemies:[{boss:true,megaBoss:true,dead:false},...Array.from({length:airCount},(_,i)=>({id:++seq,bossWaveUnit:true,airborne:true,dead:false,type:'drone'}))],
  bossEncounter:{initialized:true,timer:0,reinforcements:1,initialHeavy:3,stopped:false}};
 ctx.game=g;ctx.bossReinforcementWave(1);
 t(g.enemies.filter(e=>e.airborne&&!e.dead).length<=Math.max(airCount,3),`no extra flyers beyond cap (${airCount})`);
}
// Future low-deck boss map: no aircraft in insufficient vertical space.
ctx.ceilingHeight=()=>4.25;
const g={sector:25,spawned:1,target:1,portalReady:false,enemies:[{boss:true,dead:false}],
 bossEncounter:{initialized:true,timer:0,reinforcements:1,stopped:false,initialHeavy:1}};
ctx.game=g;t(ctx.bossStartAirEscort(g)===null,'low deck does not force aerial escort');
ctx.bossReinforcementWave(.1);
t(g.enemies.at(-1)?.airborne===false,'low deck aerial wave falls back to ground');
console.log(`Stage174 boss air escort, waves, caps and commander isolation: ${checks} PASS`);
