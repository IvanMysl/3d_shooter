'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {stage214BonusFactor:f,stage214WeightedDamage:weighted,stage214Reward:reward}=require('../tools/stage214_reward_formula.cjs');
const model=JSON.parse(fs.readFileSync(path.join(__dirname,'../description/balance/STAGE214_REWARD_MODEL_DRAFT.json'),'utf8'));
let checks=0;const ok=(condition,message)=>{assert.ok(condition,message);checks++;};
ok(model.levels.length===100,'100 levels');ok(weighted(10,20,30)===28,'loss weights');
ok(f(0,10)===1&&f(10,10)===1&&f(20,10)===.5&&f(30,10)===0&&f(300,10)===0,'smoothstep boundaries');
for(const invalid of [NaN,Infinity,-1,undefined])ok(f(invalid,10)===0,'fail-safe invalid measurement');
assert.throws(()=>weighted(-1,0,0));checks++;assert.throws(()=>reward({maxCredits:5,damageAllowance:0,timeAllowance:1},0,0));checks++;
let floor=0,maximum=0;
for(const [i,r] of model.levels.entries()){
 ok(r.level===i+1&&r.maxCredits>0&&r.timeAllowance>0&&r.damageAllowance>0,'configuration completeness');
 ok(r.requiredBefore<=floor&&r.floorBefore===floor,'no future funds');
 ok(r.styles.length===3&&r.styles.every(s=>s.planCost+s.accessories+s.extraPerms<=r.requiredBefore),'all strategies covered');
 const d=r.damageAllowance,t=r.timeAllowance,N=r.maxCredits;
 for(const fixed of [0,.6,1,1.37,2,3,5]){
  let lastDamage=N,lastTime=N;
  for(let step=0;step<=120;step++){
   const x=step/40,a=reward(r,d*x,t*fixed),b=reward(r,d*fixed,t*x);
   ok(a.total<=lastDamage&&b.total<=lastTime,'independent monotonicity');lastDamage=a.total;lastTime=b.total;
   for(const c of [a,b])ok(Number.isInteger(c.total)&&c.total>=Math.floor(N*.5)&&c.total<=N&&c.victory+c.damageBonus+c.timeBonus===c.total,'bounds and integer accounting');
  }
 }
 ok(reward(r,d,t).total===N&&reward(r,d*3,t*3).total===Math.floor(N*.5),'threshold inclusivity');
 ok(reward(r,d*3,0).damageBonus===0&&reward(r,0,t*3).timeBonus===0,'independent loss');
 floor+=Math.floor(N*.5);maximum+=N;
}
ok(floor===model.totals.minimum&&maximum===model.totals.maximum,'campaign sums');
console.log(`Stage214 draft: ${checks} assertions PASS (formula and budgets only; not integrated)`);
