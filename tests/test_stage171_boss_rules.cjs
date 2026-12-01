'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const src=path.join(__dirname,'../src');
const spawn=fs.readFileSync(path.join(src,'13-enemy-navigation-spawn.js'),'utf8');
const mission=fs.readFileSync(path.join(src,'15-mission-system.js'),'utf8');
const spawnPart=spawn.slice(spawn.indexOf('function bossEncounterPendingSurvivors(g){'),spawn.indexOf('// Stage95',spawn.indexOf('function bossEncounterPendingSurvivors(g){')));
const missionPart=mission.slice(mission.indexOf('function missionFinished(g){'),mission.indexOf('function maybeFinishMission(g){'));
assert(spawnPart.includes('function bossLegacyReinforcement'));
assert(missionPart.includes('function missionFinished'));
let checks=0,randomValue=.6,created=0;
const myMath=Object.create(Math);myMath.random=()=>randomValue;
const ctx={Math:myMath,game:null,bossNames:Array.from({length:8},(_,i)=>'BOSS '+i),
 sectorStyle:0,toast(){},spawnEnemy(type,boss,elite,opts){
  const g=ctx.game;let e={id:++created,type:boss?'boss':type,boss,dead:false,elite,
   hp:1000,maxhp:1000,protection:500,maxProtection:500,damage:42,score:800,attack:2};
  if(boss && !opts?.legacyBoss)g.boss=e;
  g.enemies.push(e);return e;
 }};
vm.createContext(ctx);vm.runInContext(spawnPart+'\n'+missionPart,ctx);
const test=(x,msg)=>{assert(x,msg);checks++};
const aliveCommander=l=>({boss:true,dead:false,bossCoreCommander:true});
for(let level=5;level<=100;level+=5){
 const heavyCap=level===100?3:1;
 const first=aliveCommander();if(level===100)first.megaBoss=true;
 const orig=level===100?[first,{boss:true,megaMinion:true,dead:false},{boss:true,megaMinion:true,dead:false}]:[first,{bossCoreGuard:true,dead:false},{bossCoreGuard:true,dead:false}];
 const initialCount=orig.length;
 const g={sector:level,state:'playing',enemies:orig,boss:first,spawned:heavyCap,target:heavyCap,portalReady:false,
  bossEncounter:{initialized:true,version:1,initialHeavy:heavyCap,timer:0,reinforcements:0,legacyBosses:0,stopped:false}};
 ctx.game=g;test(ctx.bossEncounterCommandersAlive(g),`core alive ${level}`);
 test(!ctx.missionFinished(g),`no early victory ${level}`);
 randomValue=.5;ctx.bossReinforcementWave(.1);
 test(g.bossEncounter.reinforcements===1&&g.enemies.length===initialCount+1,`small wave ${level}`);
 test(g.enemies[g.enemies.length-1].bossWaveUnit===true,`small wave flagged ${level}`);
 test(g.spawned===heavyCap&&g.target===heavyCap,`objective counters fixed ${level}`);
 // A dead main boss does not silence original defenders.
 first.dead=true;g.bossEncounter.timer=0;
 test(ctx.bossEncounterCommandersAlive(g),`original helpers sustain ${level}`);
 ctx.bossReinforcementWave(.1);test(g.bossEncounter.reinforcements===2,`after-main small wave ${level}`);
 if(level>=10){
  // A past boss may take a genuinely available heavyweight slot.
  randomValue=.039;g.bossEncounter.timer=0;
  const oldMain=g.boss;ctx.bossReinforcementWave(.1);
  const legacy=g.enemies.filter(e=>e.legacyBoss);test(legacy.length===1,`legacy appeared ${level}`);
  test(legacy[0].bossSkin<level/5-1,`past sector only ${level}`);
  test(g.boss===oldMain,`main pointer immutable ${level}`);
  test(legacy[0].hp===legacy[0].maxhp&&legacy[0].maxhp>=320,`tuned legacy ${level}`);
 }
 // A fallen commander and original guards disable the spawner even while
 // an independent legacy boss is still alive.
 for(const e of g.enemies)if(!e.legacyBoss)e.dead=true;
 const before=g.enemies.length;
 g.bossEncounter.timer=0;ctx.bossReinforcementWave(100);
 test(g.bossEncounter.stopped&&g.enemies.length===before,`stop after original leaders ${level}`);
 if(level>=10)test(!ctx.missionFinished(g),`legacy boss blocks victory ${level}`);
 // Any living ordinary bot, airborne or otherwise, also blocks completion.
 g.enemies.push({type:'scout',dead:false,airborne:true});
 test(!ctx.missionFinished(g),`live airborne blocks victory ${level}`);
 for(const e of g.enemies)e.dead=true;
 test(ctx.missionFinished(g),`all robots clear level ${level}`);
 g.bossEncounter.initialized=false;
 test(!ctx.missionFinished(g),`uninitialized encounter can't win ${level}`);
}
// Extreme saturation: small robot cap must not suppress a possible big-boss roll.
const gg={sector:100,state:'playing',spawned:3,target:3,portalReady:false,
 bossEncounter:{initialized:true,initialHeavy:3,timer:0,reinforcements:2,stopped:false},
 enemies:[{boss:true,megaBoss:true,dead:true},{boss:true,megaMinion:true,dead:false},
 {boss:true,megaMinion:true,dead:false},...Array.from({length:27},()=>({boss:false,dead:false}))]};
ctx.game=gg;randomValue=.039;ctx.bossReinforcementWave(1);
test(gg.enemies.some(e=>e.legacyBoss), 'heavy wave is possible even at small-bot cap');
test(gg.enemies.filter(e=>!e.dead&&e.boss).length===3,'cannot exceed original 3 heavy slots');
// Checkpoint migration with an old live boss, and with no remaining commander.
for(const bossAlive of [true,false]){
 const g={sector:25,enemies:[{boss:true,dead:!bossAlive}],bossEncounter:null,spawned:1,target:1};
 ctx.restoreBossEncounter(g);test(g.bossEncounter.initialized,'checkpoint original stage migrated');
 test(g.bossEncounter.stopped===!bossAlive,'checkpoint old core state');
}
// Previously spawned guards that were streamed out retain their health and
// must NOT be silently discounted at the end of the level. Untouched virtual
// post slots (which never spawned a robot) are explicitly not mandatory.
const finalG={sector:100,state:'playing',target:3,spawned:3,
 bossEncounter:{initialized:true,stopped:true},enemies:[],
 finalGuardState:{posts:[
  {status:'pending',snapshot:{hp:24},x:5,z:7,y:6},
  {status:'pending',x:8,z:7,y:6},
  {status:'cleared',snapshot:{hp:9},x:9,z:8,y:6}]}};
test(ctx.bossEncounterPendingSurvivors(finalG)===1,'pending live guard counted');
test(!ctx.missionFinished(finalG),'cannot win with a streamed out live guard');
finalG.finalGuardState.posts[0].status='cleared';
test(ctx.bossEncounterPendingSurvivors(finalG)===0,'cleared guard excluded');
test(ctx.missionFinished(finalG),'unused virtual posts do not soft-lock victory');
// Stage170 checkpoint migration preserves living helper identity rather than
// resurrecting dead commanders or inserting enemies at arbitrary coordinates.
const legacySave={sector:25,spawned:1,target:1,bossEncounter:null,
 enemies:[{id:4,boss:true,dead:false},{id:5,type:'scout',hp:17,dead:false},
 {id:6,type:'shooter',hp:29,dead:false},{id:7,type:'scout',dead:true}]};
ctx.restoreBossEncounter(legacySave);
test(legacySave.enemies.length===4,'migration does not create enemies');
test(legacySave.bossEncounter.initialGuards===2,'migration tags only 2 surviving helpers');
test(legacySave.enemies[1].hp===17&&legacySave.enemies[2].hp===29,'HP preserved on migration');
legacySave.enemies[0].dead=true;
test(ctx.bossEncounterCommandersAlive(legacySave),'old checkpoint surviving helper sustains waves');
legacySave.enemies[1].dead=true;legacySave.enemies[2].dead=true;
test(!ctx.bossEncounterCommandersAlive(legacySave),'old helpers depleted, waves stop');
// Non-boss levels must never accidentally spawn an encounter.
for(let n=1;n<=100;n++)if(n%5!==0){test(ctx.bossEncounterState({sector:n,enemies:[]})===null,`non-boss ${n}`);}
console.log(`Stage171 commander/legacy/reinforcement/victory VM contract: ${checks} PASS`);
