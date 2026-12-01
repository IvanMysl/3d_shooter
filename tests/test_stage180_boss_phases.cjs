'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..','src');
const src=['17b-tactical-intelligence.js','17c-tactical-cover.js','17d-tactical-command.js','17e-tactical-boss-phases.js']
 .map(n=>fs.readFileSync(path.join(root,n),'utf8')).join('\n');
let count=0,occupancy=0,routes=0,pass=true;
function check(v,msg){assert.ok(v,msg);count++;}
const g={t:20,p:{x:18,z:14,feetY:0},sector:45,enemies:[]};
const context={console,Math,Number,Map,Set,Int16Array,Int32Array,game:g,
 mapSize:45,mapCells:Array.from({length:45},(_,z)=>Array.from({length:45},(_,x)=>(!x||!z||x===44||z===44)?1:0)),
 heightCells:null,deckCells:null,worldSolidGrid:null,worldSolidCount:0,glReady:false,
 worldEquipmentGrid:()=>null,enemyNavEdge:()=>true,enemyDirectRoute:(e,p)=>{routes++;return pass&&Math.abs(p.feetY-e.feetY)<1.5;},
 enemyCanOccupy:(e,x,z)=>{occupancy++;return pass&&x>1&&z>1&&x<43&&z<43;},
 enemyCombatClear:()=>true,enemyBodyHeight:()=>2,enemyBehaviorRole:t=>t,
 floorHeight:()=>0,deckHeight:()=>0,
 enemyHeading:(e,p)=>{const dx=p.x-e.x,dz=p.z-e.z,d=Math.hypot(dx,dz)||1;return {dx:dx/d,dz:dz/d};},
 clamp:(v,l,h)=>Math.max(l,Math.min(h,v))};
vm.createContext(context);vm.runInContext(src,context);
const make=(id=10,variant=0,health=100)=>({id,x:10,z:14,feetY:0,boss:true,airborne:false,megaBoss:false,
 aiEnabled:true,aiVisible:true,aiKnownX:g.p.x,aiKnownZ:g.p.z,aiKnownY:g.p.feetY,
 aiKnownAt:g.t,aiLastSightAt:g.t,variant,maxhp:100,hp:health,damage:35,speed:.8,attack:0,dead:false,radius:1.03});
const palette=[[1,4],[2,6],[2],[5,7],[2,6],[3],[1,6],[0,1,2,3,4,5,6]];
for(let v=0;v<8;v++)for(const health of [100,71,70,50,36,35,1]){
 const e=make(v+10,v,health);g.enemies=[e];
 const phase=health>70?1:health>35?2:3;
 check(context.tacticalBossPhase(e)===phase,`boss ${v} HP${health} -> protocol ${phase}`);
 for(let distance of [2.5,6,12,20])for(const rise of [0,4,9]){
  const target={x:e.x+distance,z:e.z,feetY:rise};
  for(let last=0;last<8;last++){
   e.aiPhaseVolleys=last;
   const base=palette[v][last%palette[v].length];
   const result=context.tacticalBossPhaseAttack(e,target,base,g.t);
   check(palette[v].includes(result),`variant ${v} has original attack ${result}`);
   if(phase===1)check(result===base,'untouched stage179 first phase');
  }
 }
 check(e.damage===35&&e.speed===.8&&e.attack===0,'no hidden combat-stat scaling');
}
let e=make(102,1,30);g.enemies=[e];
check(context.tacticalBossPhaseObserve(e,g.t)===3,'critical protocol recorded');
for(let i=0;i<6;i++){g.t+=.45;e.aiKnownAt=g.t;context.tacticalBossPhaseObserve(e,g.t);}
check(e.aiPhaseStationary>=1.2,'stationary classification needs multiple observed samples');
const area=context.tacticalBossPhaseAttack(e,{x:18,z:14,feetY:0},2,g.t);
check(area===6,'visible camper pressured using owned barrage weapon');
const lastX=e.aiPhaseSampleX,lastZ=e.aiPhaseSampleZ;
e.aiVisible=false;g.t+=.45;
context.tacticalBossPhaseObserve(e,g.t);
check(e.aiPhaseStationary===0,'lost visual contact resets camper suspicion');
check(e.aiPhaseSampleAt===null,'lost visual contact invalidates motion sample');
check(e.aiPhaseSampleX===lastX&&e.aiPhaseSampleZ===lastZ,'no unseen player coordinate leak');
check(context.tacticalBossPhaseAttack(e,{x:40,z:40,feetY:8},2,g.t)===2,'unseen player cannot drive attack choice');
check(context.tacticalBossPhaseMove(e,{x:40,z:40,feetY:0},g.t)===null,'unseen player cannot provoke reposition');
e.aiVisible=true;e.aiKnownAt=g.t;e.aiKnownX=18;e.aiKnownZ=14;
for(let i=0;i<5;i++){g.t+=.45;e.aiKnownAt=g.t;context.tacticalBossPhaseObserve(e,g.t);}
const plan=context.tacticalBossPhaseMove(e,{x:18,z:14,feetY:0},g.t);
check(!!plan&&Math.hypot(plan.target.x-e.x,plan.target.z-e.z)<3.6,'real short observed movement');
check(plan.target.aiMemory===true,'movement uses observed target marker');
check(Math.abs(plan.heading.dx**2+plan.heading.dz**2-1)<.001,'heading unit length');
check(e.aiPhaseGoalUntil>g.t,'bounded temporary goal state');
const before=routes;
check(!!context.tacticalBossPhaseMove(e,{x:18,z:14,feetY:0},g.t+.2),'planned path reused');
check(routes===before,'goal reuse has no new ray/path cost');
pass=false;e.aiPhaseGoalUntil=0;g.t+=3;e.aiPhaseGoalRetry=0;
check(context.tacticalBossPhaseMove(e,{x:18,z:14,feetY:0},g.t)===null,'occupied or blocked path disables maneuver');
pass=true;
const frozen={hp:e.hp,damage:e.damage,speed:e.speed,attack:e.attack};
for(let n=0;n<8;n++)context.tacticalBossPhaseShot(e,n%2?2:6);
check(e.aiPhaseVolleys===8&&e.aiPhaseLastPattern===2,'only shots actually fired advance sequence');
check(e.hp===frozen.hp&&e.damage===frozen.damage&&e.speed===frozen.speed&&e.attack===frozen.attack,
 'shot bookkeeping never changes damage, cooldown or HP');
const saved=JSON.parse(JSON.stringify(e));
check(saved.aiPhaseVolleys===8&&saved.aiPhaseLastPattern===2&&Number.isFinite(saved.aiPhaseGoalX),
 'plain JSON checkpoint preserves protocol state');
for(const [key,flags] of [
 ['megaBoss', {megaBoss:true}],['airborne',{airborne:true}],['boss',{boss:false}],['dead',{dead:true}]]){
 const unsupported={...make(80,0,25),...flags};
 check(context.tacticalBossPhase(unsupported)===0,`${key} not subject to tactical protocols`);
 check(context.tacticalBossPhaseMove(unsupported,g.p,g.t)===null,`${key} receives no new movement`);
 check(context.tacticalBossPhaseAttack(unsupported,g.p,4,g.t)===4,
  `${key} cannot receive new attacks`);
}
// Timestamp from Stage177 must be fresh; never use stale shared radio or
// post-save observations to infer a real player's movement.
e=make(125,3,25);e.aiKnownAt=g.t-8;g.enemies=[e];
check(context.tacticalBossPhaseAttack(e,g.p,5,g.t)===5,'expired intelligence cannot choose attacks');
check(context.tacticalBossPhaseMove(e,g.p,g.t)===null,'expired intelligence cannot drive movement');
context.tacticalBossPhaseObserve(e,g.t);
check(e.aiPhaseStationary===0,'expired intelligence cannot generate a stationary target');
for(let i=0;i<40;i++)context.tacticalBossPhaseShot(e,5);
check(e.aiPhaseVolleys===40,'shot counter bounded and deterministic');
// No changes to 3D megaboss controller, bullet creation, save currency,
// player movement, or the fixed combat damage formulas in the new module.
const pure=fs.readFileSync(path.join(root,'17e-tactical-boss-phases.js'),'utf8');
check(!/\b(?:damagePlayer|enemyFire|spawnEnemy|moveEntity|saveRun)\s*\(/.test(pure),
 'phase controller does not spawn, fire, damage, teleport or touch save journal');
check(routes>0&&occupancy>0,'real physical checks invoked');
console.log(`Stage180 BOSS PROTOCOL: ${count} assertions PASS; ${routes} route checks, ${occupancy} solid probes`);
