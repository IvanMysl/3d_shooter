'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=['17b-tactical-intelligence.js','17c-tactical-cover.js','17d-tactical-command.js']
 .map(name=>fs.readFileSync(path.join(__dirname,'..','src',name),'utf8')).join('\n');
let checks=0,routeChecks=0,solidChecks=0;
const check=(value,label)=>{assert.ok(value,label);checks++;};
const size=42,mapCells=Array.from({length:size},(_,z)=>Array.from({length:size},(_,x)=>
 x===0||z===0||x===size-1||z===size-1?1:0));
const p={x:19,z:12,feetY:0},g={t:20,p,sector:55,enemies:[]};
let pass=true;
const env={console,Math,Number,Map,Int16Array,Int32Array,game:g,mapSize:size,mapCells,
 heightCells:null,deckCells:null,worldSolidGrid:null,worldSolidCount:0,glReady:false,
 worldEquipmentGrid:()=>null,enemyNavEdge:()=>true,
 enemyCanOccupy:(e,x,z)=>{solidChecks++;return pass&&x>=1&&z>=1&&x<size-1&&z<size-1;},
 enemyDirectRoute:(e,q)=>{routeChecks++;return pass&&Math.abs((q.feetY||0)-(e.feetY||0))<1.5;},
 enemyCombatClear:()=>true,enemyBodyHeight:()=>2,enemyBehaviorRole:t=>t,
 floorHeight:()=>0,deckHeight:()=>0,
 enemyHeading:(e,q)=>{const dx=q.x-e.x,dz=q.z-e.z,d=Math.hypot(dx,dz)||1;return {dx:dx/d,dz:dz/d};},
 clamp:(x,a,b)=>Math.max(a,Math.min(b,x))};
vm.createContext(env);vm.runInContext(source,env);
const bot=(id,x=10,z=12,type='shooter')=>({id,x,z,feetY:0,aiEnabled:true,aiVisible:true,
 aiLastSightAt:g.t,type,boss:false,airborne:false,dead:false,radius:.48,
 attack:1,stun:0,range:16,hp:100,maxhp:100,orbit:1});
const a=bot(11,10,10),b=bot(12,10,12),c=bot(13,10,14),far=bot(99,36,35);
g.enemies=[a,b,c,far];
for(const e of [a,b,c])env.tacticalRemember(e,p,g.t,'seen');
check(env.tacticalSquadLane(a,g.t)===0,'stable anchor assigned by local known data');
check(env.tacticalSquadLane(b,g.t)===-1,'left flank distinct from anchor');
check(env.tacticalSquadLane(c,g.t)===1,'right flank distinct from anchor');
check(env.tacticalCommandFlank(a,p,0,g.t)===null,'anchor does not flank');
const left=env.tacticalCommandFlank(b,p,-1,g.t);
check(!!left&&Number.isFinite(left.x)&&Number.isFinite(left.z),'physical left flank found');
check(Math.hypot(left.x-b.x,left.z-b.z)<3.9,'flank kept within a short step');
b.aiGoalX=left.x;b.aiGoalZ=left.z;
const right=env.tacticalCommandFlank(c,p,1,g.t);
check(!!right&&Math.hypot(right.x-left.x,right.z-left.z)>=1.4,'two flanks do not reserve same lane');
check(env.tacticalCommandFlank(far,p,1,g.t)===null,'distant unit cannot join uninformed squad');
const solo=bot(17,10,20);g.enemies=[solo];env.tacticalRemember(solo,p,g.t,'seen');
check(env.tacticalCommandFlank(solo,p,1,g.t)===null,'solo unit cannot invent a squad');
const high=bot(20,10,20);high.feetY=9;g.enemies=[a,high];env.tacticalRemember(high,p,g.t,'seen');
check(env.tacticalCommandFlank(high,p,-1,g.t)===null,'distant deck cannot cooperate through ceiling');
const guard=bot(21,10,20);guard.guardPostId='post';g.enemies=[a,guard];env.tacticalRemember(guard,p,g.t,'seen');
check(env.tacticalCommandFlank(guard,p,-1,g.t)===null,'garrison cannot abandon assigned station');
const medic=bot(22,10,12,'medic'),wounded=bot(23,10,15);wounded.hp=19;
g.enemies=[medic,wounded];env.tacticalRemember(medic,p,g.t,'seen');
check(env.tacticalCommandFlank(medic,p,-1,g.t)===null,'triage outranks flanking');
p.x=15;
const e=bot(31,10,12,'boss');e.boss=true;e.variant=3;e.bossSkin=3;
g.enemies=[e];env.tacticalRemember(e,p,g.t,'seen');
check(env.tacticalBossStyle(e)==='interceptor','boss identity determines tactical style');
const first=env.tacticalBossGuidance(e,p,g.t);
check(!!first&&first.target.aiMemory===true,'boss makes small bounded physical reposition');
check(Math.hypot(first.target.x-e.x,first.target.z-e.z)<4,'boss manoeuvre is local');
check(first.heading.dx*first.heading.dx+first.heading.dz*first.heading.dz>.95,
 'boss heading is normalised');
check(e.aiBossTactic==='reposition','near interceptor withdraws to fire from distance');
const was=e.aiBossGoalUntil,prior=routeChecks;
const repeated=env.tacticalBossGuidance(e,p,g.t+.12);
check(!!repeated&&e.aiBossGoalUntil===was&&routeChecks===prior,'plan reused without extra path search');
e.aiVisible=false;
check(env.tacticalBossGuidance(e,p,g.t+.3)===null,'boss loses flanking guidance without visual confirmation');
check(e.aiBossGoalUntil===0,'loss of visibility cancels future planned live target');
e.aiVisible=true;pass=false;g.t+=1;
check(env.tacticalBossGuidance(e,p,g.t)===null,'blocked path cancels boss manoeuvre');
pass=true;g.t+=1;e.variant=0;e.aiBossGoalUntil=0;g.enemies=[e];
check(env.tacticalBossGuidance(e,p,g.t)!==null,'hunter can move to a real flank when visible');
e.aiVisible=false;const saved=env.tacticalBossAttack(e,p,4);
check(saved===4,'no new attack decision without line-of-sight');
e.aiVisible=true;
const patterns=[4,6,2,7,6,3,6,6];
for(let i=0;i<8;i++){
 e.variant=i;
 const result=env.tacticalBossAttack(e,{x:18,z:12,feetY:9},i===5?3:i===2?2:4);
 check(result===patterns[i],`flying-player counterfire stays within style ${i} repertoire`);
}
const closePatterns=[1,2,2,5,2,3,1,1];
for(let i=0;i<8;i++){
 e.variant=i;
 check(env.tacticalBossAttack(e,{x:e.x+2,z:e.z,feetY:e.feetY},4)===closePatterns[i],
  `close-range choice from original variant ${i} attacks`);
}
e.megaBoss=true;
check(env.tacticalBossGuidance(e,p,g.t)===null,'scripted flying Leviathan remains isolated');
check(env.tacticalBossAttack(e,p,4)===4,'Leviathan keeps own attack controller');
e.megaBoss=false;e.variant=3;e.aiVisible=true;e.aiKnownAt=g.t;
const assistant=bot(42,12,12),remote=bot(43,34,34),dormant=bot(44,11,11);
dormant.buildingGuard=true;dormant.guardAwake=false;
const old=bot(45,10,14);old.aiKnownAt=g.t+1;old.aiKnownX=25;old.aiKnownZ=25;
g.enemies=[e,assistant,remote,dormant,old];
const shared=env.tacticalBossSignal(e,g.t);
check(shared===1,'commander transmits only to eligible local ally');
check(assistant.aiKnownX===p.x&&assistant.aiKnownSource==='commander',
 'nearby teammate receives observed position with original timestamp');
check(assistant.aiKnownAt===e.aiKnownAt,'radio timestamp cannot refresh an old sighting');
check(!Number.isFinite(remote.aiKnownAt),'remote robot receives no magical contact');
check(!Number.isFinite(dormant.aiKnownAt),'inactive garrison is not woken by commander radio');
check(old.aiKnownX===25,'commander never overwrites fresher ally observation');
check(env.tacticalBossSignal(e,g.t+.1)===0,'radio commands are throttled');
// The budget is shared by all big robots for each real half-second, not per actor.
g.t+=2;const budgetBots=[];g.enemies=budgetBots;
for(let i=0;i<12;i++){const boss=bot(100+i,10,10+i*.35,'boss');
 boss.boss=true;boss.variant=3;boss.bossSkin=i;budgetBots.push(boss);
 env.tacticalRemember(boss,p,g.t,'seen');env.tacticalBossGuidance(boss,p,g.t);}
check(vm.runInContext('tacticalCommandCount',env)===2,'hard cap of two expensive command searches per 500 ms');
check(solidChecks>0&&routeChecks>0,'actual physical occupancy and route checks were used');
check(!/damagePlayer\(|\.damage\s*\*=|\.speed\s*\*=|save\.credits|Math\.random\(|moveEntity\(/.test(
 fs.readFileSync(path.join(__dirname,'../src/17d-tactical-command.js'),'utf8')),
 'new tactics neither scale enemy damage nor teleport / rubber-band');
console.log('Stage179 commander and squads:',checks,'assertions PASS;',routeChecks,'routes,',solidChecks,'occupancy probes');
