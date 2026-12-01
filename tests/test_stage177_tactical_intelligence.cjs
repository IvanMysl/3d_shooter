'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../src/17b-tactical-intelligence.js'),'utf8');
let cases=0;const ok=(value,reason)=>{assert.ok(value,reason);cases++;};
const size=24,cells=Array.from({length:size},(_,z)=>Array.from({length:size},(_,x)=>
 x===0||z===0||x===size-1||z===size-1?1:0));
const player={x:12,z:12,feetY:0};
const g={t:0,p:player,enemies:[],sector:45,nodesDestroyed:0,aiNoise:null};
let sight=true,sensed=0;
const env={console,Math,Number,Map,Int16Array,Int32Array,game:g,mapSize:size,mapCells:cells,
 heightCells:null,deckCells:null,worldSolidGrid:null,worldSolidCount:0,glReady:false,
 worldEquipmentGrid:()=>null,enemyNavEdge:(x,z,X,Z)=>!cells[Z][X],
 enemyCombatClear:()=>{sensed++;return sight;},enemyCanOccupy:(e,x,z)=>!cells[Math.floor(z)]?.[Math.floor(x)],
 enemyDirectRoute:()=>true,enemyBodyHeight:()=>1.75,enemyBehaviorRole:type=>type,
 floorHeight:()=>0,deckHeight:()=>0,enemyHeading:(e,p)=>{
  const dx=p.x-e.x,dz=p.z-e.z,n=Math.hypot(dx,dz)||1;return {dx:dx/n,dz:dz/n};},
 clamp:(a,l,h)=>Math.max(l,Math.min(h,a))};
vm.createContext(env);vm.runInContext(source,env);
const bot=(id,type='shooter',x=5,z=8)=>({id,type,x,z,feetY:0,dead:false,boss:false,elite:false,
 airborne:false,hp:100,maxhp:100,radius:.5,orbit:id%2?1:-1});
let e=bot(1);g.enemies=[e];
env.tacticalScan(e,player,g);
ok(e.aiEnabled&&e.aiVisible,'physical sight acquired');
ok(e.aiKnownX===12&&e.aiKnownZ===12,'real sight snapshot');
const first=sensed;
for(let i=0;i<90;i++)env.tacticalScan(e,player,g);
ok(sensed===first,'per-frame raycast caching works');
g.t+=.6;sight=false;player.x=18;player.z=17;
env.tacticalScan(e,player,g);
ok(!e.aiVisible,'lost through wall');
const tracked=env.tacticalTarget(e,g.t);
ok(tracked.x===12&&tracked.z===12&&tracked.aiMemory,'does not track player through wall');
const lost=env.tacticalHeading(e,player,false,g.t);
ok(lost.target.x===12&&lost.target.z===12&&lost.seen===false,'investigate remembered position');
ok(env.tacticalCanFire(e)===false,'cannot fire at unseen player');
g.t+=8.0;
ok(env.tacticalTarget(e,g.t)===null,'memory expires');
ok(env.tacticalHeading(e,player,false,g.t).target===null,'no omniscient pursuit after memory loss');
// Acoustic evidence is a snapshot at the instant the player fired; it does not
// supply continuous position updates after the sound finishes.
g.aiNoise={x:11,z:13,feetY:0,at:g.t};g.t+=.2;e.aiNextSense=0;
env.tacticalScan(e,player,g);
ok(e.aiKnownSource==='heard'&&e.aiKnownX===11,'shot noise heard without visual sight');
player.x=18;player.z=18;g.t+=2;e.aiNextSense=0;
env.tacticalScan(e,player,g);
ok(e.aiKnownX===11,'stale noise is not live tracking');
// Radio reaches only nearby teammates; it cannot alert the other side of
// a huge multilevel map by magical shared knowledge.
sight=true;g.t+=1;e.aiNextSense=0;e.aiNextRadio=0;
const close=bot(2,'shooter',7,8),far=bot(3,'shooter',21,21);
g.enemies=[e,close,far];env.tacticalScan(e,player,g);
ok(close.aiKnownSource==='radio'&&close.aiKnownX===player.x,'nearby squad learns contact');
ok(!Number.isFinite(far.aiKnownAt),'distant enemy not magically informed');
// Decisions are spaced apart; two teammates adopt complementary lanes.
const left=bot(3,'shooter',6,12),right=bot(5,'shooter',6,14);
for(const unit of [left,right]){unit.aiEnabled=true;unit.aiVisible=true;
 env.tacticalRemember(unit,player,g.t,'seen');env.tacticalHeading(unit,player,true,g.t);}
ok(left.aiTactic==='flank-left'&&right.aiTactic==='flank-right','role lanes split');
ok(Number.isFinite(left.aiGoalX)&&Number.isFinite(right.aiGoalX),'physical flank goals');
const previous=left.aiPlanUntil;g.t+=.2;env.tacticalHeading(left,player,true,g.t);
ok(left.aiPlanUntil===previous,'tactical decisions are throttled');
const damaged=bot(9,'shooter',8,9);damaged.hp=18;
left.hp=20;left.aiPlanUntil=0;g.enemies=[left,damaged];g.t+=2;
env.tacticalHeading(left,player,true,g.t);
ok(left.aiTactic==='retreat','wounded combatant seeks retreat');
const medic=bot(6,'medic',6,8);g.enemies=[medic,damaged];medic.aiEnabled=true;medic.aiVisible=true;
env.tacticalRemember(medic,player,g.t,'seen');env.tacticalHeading(medic,player,true,g.t);
ok(medic.aiTactic==='support','medic assists injured ally');
// Memory flow-fields point at the remembered grid tile, not the live player.
const before=env.tacticalMemoryField({x:8,z:8,aiMemory:true});
ok(before[8*size+8]===0&&before[18*size+18]>0,'field anchored to memory');
cells[10][10]=1;g.nodesDestroyed++;
const newer=env.tacticalMemoryField({x:8,z:8,aiMemory:true});
ok(newer!==before&&newer[10*size+10]===32767,'cache invalidated by physical revision');
for(let i=0;i<12;i++){g.t+=.55;env.tacticalMemoryField({x:1+i,z:7,aiMemory:true});}
ok(vm.runInContext('tacticalFieldCache.size',env)<=8,'bounded navigation cache');
const builds=vm.runInContext('tacticalFieldBuilds',env);
for(let i=1;i<=9;i++)env.tacticalMemoryField({x:2+i,z:13,aiMemory:true});
ok(vm.runInContext('tacticalFieldBuilds',env)<=2&&builds<=2,'no navigation burst within one half-second');
// No unit creates or modifies a random rubber-band or bonus-damage rule.
ok(!/save\.credits|difficultyBonus|Math\.random\(/.test(source),'tactical module does not secretly scale damage');
console.log('Stage177 tactical intelligence:',cases,'unit assertions PASS');
