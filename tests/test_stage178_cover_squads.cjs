'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=['17b-tactical-intelligence.js','17c-tactical-cover.js'].map(f=>
 fs.readFileSync(path.join(__dirname,'../src',f),'utf8')).join('\n');
let checks=0;const ok=(c,n)=>{assert.ok(c,n);checks++;};
const size=30,mapCells=Array.from({length:size},(_,z)=>Array.from({length:size},(_,x)=>
 x===0||z===0||x===size-1||z===size-1?1:0));
const p={x:15,z:12,feetY:0},g={t:10,p,enemies:[],sector:45,nodesDestroyed:0};
let exposed=(actor)=>actor.x>7.05,visited=0,moveCaps=0;
const env={console,Math,Number,Map,Int16Array,Int32Array,
 game:g,mapSize:size,mapCells,heightCells:null,deckCells:null,worldSolidGrid:null,
 worldSolidCount:0,glReady:false,worldEquipmentGrid:()=>null,
 enemyNavEdge:()=>true,enemyCanOccupy:(e,x,z)=>x>=1&&z>=1&&x<size-1&&z<size-1,
 enemyCombatClear:(e,t)=>{visited++;return exposed(e,t);},
 enemyDirectRoute:()=>true,enemyBodyHeight:()=>1.75,enemyBehaviorRole:t=>t,
 floorHeight:()=>0,deckHeight:()=>0,
 enemyHeading:(e,t)=>{const dx=t.x-e.x,dz=t.z-e.z,d=Math.hypot(dx,dz)||1;return {dx:dx/d,dz:dz/d};},
 clamp:(a,l,h)=>Math.max(l,Math.min(h,a))};
vm.createContext(env);vm.runInContext(src,env);
const bot=(id,x=8.8,z=12,type='shooter')=>({id,x,z,type,radius:.5,feetY:0,
 aiEnabled:true,aiVisible:true,aiLastSightAt:g.t,dead:false,airborne:false,
 boss:false,elite:false,orbit:1,hp:100,maxhp:100,attack:-.1,range:13,stun:0});
let e=bot(3);g.enemies=[e];env.tacticalRemember(e,p,g.t,'seen');
let c=env.tacticalFindCover(e,g.t);
ok(!!c,'a physically accessible actual shadow has a cover and exposed peek');
ok(c.x<=7.05,'cover has no clear muzzle sightline');
ok(c.peekX>7.05,'peek restores muzzle visibility');
ok(Math.hypot(c.x-e.x,c.z-e.z)<=3.16,'local cover only');
// Planning stores an observed target: the player's unobserved later movement
// must not alter the chosen cover threat point.
e.aiNextSense=100;env.tacticalPlan(e,p,g.t);
ok(e.aiTactic==='seek-cover','planned movement into protection');
ok(e.aiCoverThreatX===15&&e.aiCoverThreatZ===12,'threat recorded from observation');
ok(Number.isFinite(e.aiCoverX)&&Number.isFinite(e.aiPeekX),'both stances serialisable');
const originalX=e.aiCoverX,originalZ=e.aiCoverZ;
p.x=27;p.z=25;e.aiVisible=false;
let dest=env.tacticalHeading(e,p,false,g.t+.2);
ok(dest.target.x===originalX&&dest.target.z===originalZ,'no omniscient retarget through solid cover');
e.x=originalX;e.z=originalZ;g.t+=.8;
dest=env.tacticalHeading(e,p,false,g.t);
ok(e.aiPeekActive&&e.aiTactic==='peek','leaves cover when weapon is ready');
ok(dest.target.x===e.aiPeekX&&dest.target.z===e.aiPeekZ,'peeks through checked nearby lane');
e.x=e.aiPeekX;e.z=e.aiPeekZ;e.attack=1.65;g.t+=.15;
dest=env.tacticalHeading(e,p,true,g.t);
ok(!e.aiPeekActive&&e.aiTactic==='cover','withdraws after actual shot');
ok(dest.target.x===originalX,'returns to protection');
g.t+=8;
ok(env.tacticalMaintainCover(e,g.t)===false,'cover expires when last real contact expires');
ok(e.aiCoverX===null,'stale cover safely cleared');
// A blocked peek or a different elevation must never yield a tactical point.
p.x=15;p.z=12;g.t+=2;exposed=()=>false;
const blocked=bot(9,8.8,12);blocked.aiLastSightAt=g.t;env.tacticalRemember(blocked,p,g.t,'seen');
ok(env.tacticalFindCover(blocked,g.t)===null,'no magic firing slit through an opaque wall');
exposed=(a)=>a.x>7.05;
const high=bot(7,8.8,12);high.feetY=12;high.aiLastSightAt=g.t;env.tacticalRemember(high,p,g.t,'seen');
ok(env.tacticalFindCover(high,g.t)===null,'upper-deck robots do not choose unreachable ground cover');
// Verify squad roles and non-global contact sharing: three nearby allies split
// anchor/left/right, while a far robot with no information cannot join.
const a=bot(11,9,10),b=bot(12,9,12),d=bot(13,9,14),far=bot(15,26,25);
g.enemies=[a,b,d,far];for(const v of [a,b,d])env.tacticalRemember(v,p,g.t,'seen');
ok(env.tacticalSquadLane(a,g.t)===0,'team leader holds lane');
ok(env.tacticalSquadLane(b,g.t)===-1,'second member assigned left flank');
ok(env.tacticalSquadLane(d,g.t)===1,'third member assigned right flank');
ok(env.tacticalSquadLane(far,g.t)===-1+15%3,'uninformed distant robot uses only local role');
// Even when shade exists, a medic with a wounded neighbour must retain
// Stage177's medical support path instead of hiding for personal benefit.
g.t+=1;const medic=bot(31,8.8,12,'medic'),patient=bot(32,9.2,15);
patient.hp=25;medic.aiLastSightAt=g.t;g.enemies=[medic,patient];
env.tacticalRemember(medic,p,g.t,'seen');
ok(!env.tacticalCoverEligible(medic,g.t),'medical triage outranks cover selection');
medic.aiVisible=true;env.tacticalPlan(medic,p,g.t);
ok(medic.aiTactic==='support'&&Number.isFinite(medic.aiGoalX),
 'medic preserves the physical path to a wounded teammate');
// New injuries can arise while the medic is ALREADY under cover. It must
// abandon that stance on its next planning tick, not delay treatment for 7s.
medic.aiCoverX=8.4;medic.aiCoverZ=12.0;medic.aiPeekX=8.9;medic.aiPeekZ=12.2;
medic.aiCoverThreatX=15;medic.aiCoverThreatZ=12;medic.aiCoverUntil=g.t+7;
medic.aiPlanUntil=g.t+5; // forced existing plan should be interrupted immediately
env.tacticalHeading(medic,p,true,g.t+.1);
ok(medic.aiCoverX===null&&medic.aiTactic==='support',
 'ongoing cover is pre-empted by a newly wounded ally');
// Hard cap independent of robot count and real-time frame rate.
g.t+=2;let baseline=vm.runInContext('tacticalCoverBudgetCount',env);
for(let i=0;i<40;i++){
 const v=bot(100+i,8.8,12);v.aiLastSightAt=g.t;env.tacticalRemember(v,p,g.t,'seen');
 env.tacticalFindCover(v,g.t);
}
let attempts=vm.runInContext('tacticalCoverBudgetCount',env);
ok(attempts===2&&attempts>=baseline,'at most 2 expensive cover searches in 500 ms');
// No direct player damage, economic rubber-banding or teleportation in cover AI.
ok(!/damagePlayer\(|\.damage\s*\*=|save\.credits|Math\.random\(|moveEntity\(/.test(
 fs.readFileSync(path.join(__dirname,'../src/17c-tactical-cover.js'),'utf8')),
 'cover planner does not modify damage, economy, or move actors');
console.log('STAGE178 COVER/SQUADS',checks,'assertions PASS; ray checks:',visited);
