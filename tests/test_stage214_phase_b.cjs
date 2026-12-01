'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {stage214Settlement,normalizeRewardRecord}=require('../tools/stage214_reward_ledger.cjs');
const {stage214Reward}=require('../tools/stage214_reward_formula.cjs');
const data=JSON.parse(fs.readFileSync(path.join(__dirname,'../description/balance/STAGE214_PHASE_B_CALIBRATION.json'),'utf8'));
const profiles=JSON.parse(fs.readFileSync(path.join(__dirname,'../description/balance/STAGE214_ACTUAL_LEVEL_PROFILES.json'),'utf8'));
let checks=0;const check=(condition,message)=>{assert.ok(condition,message);checks++};
check(data.configs.length===100,'100 configs');check(data.allGuns.length===10,'10 weapons + separate phase orb');
const prices=data.prices;
for(const arr of [...prices.perm,...prices.gun.flatMap(Object.values),...prices.armor,...prices.flight]){
 for(let i=0;i<arr.length;i++)check(Number.isSafeInteger(arr[i])&&arr[i]>0&&(i===0||arr[i]>=arr[i-1]),'positive monotonic prices');
}
for(const c of data.configs){
 const n=c.level,N=c.maxCredits;check(c===data.configs[n-1],'index');
 const p=profiles[n-1];check(Object.keys(p.types).length===31,'species coverage');
 for(const [t,s] of Object.entries(p.types))for(const elite of [false,true]){
  const h=s.hp*c.hp*(elite?2.1:1),d=s.damage*c.damage*(elite?1.28:1);
  check(Number.isFinite(h)&&h>0&&Number.isFinite(d)&&d>0,`${n}/${t}`);
 }
 for(const a of p.initialEnemies){const hp=a.boss?c.bossHP:c.hp,damage=a.boss?c.bossDamage:c.damage;
  check(a.hp*hp>0&&Number.isFinite(a.damage*damage)&&a.protection*hp>=0,'actual actor');
 }
 // Independent deterministic sequence: thousands of repeat clears and losses,
 // serialized between each event to model journal reload. No second payment.
 let seed=n,record=null,credits=0,peak=0;
 for(let i=0;i<300;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;const u=seed/4294967296;
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;const v=seed/4294967296;
  const event=i%3===0?{kind:'defeat',progress:u}:{kind:'victory',damage:c.damageAllowance*u*4,time:c.timeAllowance*v*4,damageKnown:i%17!==0};
  const t=stage214Settlement(c,record,event);
  peak=Math.max(peak,t.entitlement);credits+=t.delta;record=JSON.parse(JSON.stringify(t.record));
  check(t.delta>=0&&credits===peak&&credits<=N&&record.credited===credits,'monotone capped ledger');
  check(stage214Settlement(c,record,event).delta===0,'repeat/reload no payout');
 }
 const max=stage214Settlement(c,record,{kind:'victory',damage:0,time:0});credits+=max.delta;check(credits===N,'eventual exact max');
 const old=normalizeRewardRecord(null,c,true);check(old.credited===Math.floor(N*.5),'legacy base');
 check(stage214Settlement(c,old,{kind:'defeat',progress:1}).delta===0,'legacy loss no payout');
 check(stage214Settlement(c,old,{kind:'victory',damage:0,time:0}).delta===N-old.credited,'legacy top-up');
 const first=stage214Settlement(c,null,{kind:'defeat',progress:1});check(first.delta<=Math.floor(N*.12),'recovery cap');
 check(stage214Settlement(c,null,{kind:'defeat',progress:.25}).delta===0,'recovery threshold');
 const migrated=stage214Settlement(c,null,{kind:'victory',damage:0,time:0,damageKnown:false});check(migrated.breakdown.damageBonus===0&&migrated.delta===migrated.breakdown.victory+migrated.breakdown.timeBonus,'unknown historical damage');
 const fresh=stage214Settlement(c,null,{kind:'victory',damage:0,time:0});check(fresh.delta===N,'fresh full reward');
 check(stage214Reward(c,3*c.damageAllowance,3*c.timeAllowance).total===Math.floor(N*.5),'floor');
 // Model constraints for normal (not deliberately glass-cannon/fortress) floor-budget paths.
 for(const k of ['balanced','defensive','aggressive','jetpack']){
  const x=data.trajectories[k+'_floor'].levels[n-1];check(x.eliteHitsBare>=4,'ordinary survivability '+k+' '+n);
  if(n%5===0)check(x.bossHitsBare>=2,'no one-shot boss '+k+' '+n);
 }
}
for(const group of ['feedbackRuns','adaptiveRuns']){
 check(Object.keys(data[group]).length===12,'12 feedback cases');
 for(const [key,x] of Object.entries(data[group])){
  const byLevel=new Map();let credits=0,completed=0,failures=0;
  for(const a of x.history){const c=data.configs[a.level-1];const total=(byLevel.get(a.level)||0)+a.credits;byLevel.set(a.level,total);credits+=a.credits;
   check(a.credits>=0&&total<=c.maxCredits,'feedback per-level cap');check(Number.isFinite(a.weighted)&&a.weighted>=0&&a.wallet>=0,'feedback event');
   if(a.won)completed++;else failures++;
  }
  check(credits===x.earned&&credits===x.spent+x.cash,'feedback ledger');check(completed===x.completed&&failures===x.failures&&x.history.length===x.attempts,'feedback counts');
  if(group==='adaptiveRuns')check(x.completed===100,'adaptive trajectory blocked '+key);
 }
}
for(const malformed of [NaN,Infinity,-1,1.01,'1'])assert.throws(()=>stage214Settlement(data.configs[0],null,{kind:'defeat',progress:malformed}));
console.log(`STAGE214 PHASE B: ${checks} independent checks, 30000 serialized reward events, PASS`);
