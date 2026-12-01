'use strict';
// Reuse the Stage214 purchasing model with its frozen level parameters.
// No historical calibration files are overwritten. Models are not real plays.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('node:assert/strict');
const file=path.join(__dirname,'stage214_calibrate.cjs'),source=fs.readFileSync(file,'utf8');
const cut=source.indexOf('const baseline=trajectories(configs);');
const feedbackStart=source.indexOf("const {stage214Settlement}=require('./stage214_reward_ledger.cjs');");
const feedbackEnd=source.indexOf('const feedbackRuns={};');
assert.ok(cut>0&&feedbackStart>cut&&feedbackEnd>feedbackStart);
const code=source.slice(0,cut)+source.slice(feedbackStart,feedbackEnd)+`
const historic=load('STAGE214_PHASE_B_CALIBRATION.json');
const fixed=historic.configs;configs.splice(0,configs.length,...fixed);
const old=historic.prices.pack,newPrices=Array.from(packs,p=>p.price);
assert.deepEqual(newPrices,[2400,4200,6000]);
const result={old,newPrices,profiles:{},tracks:{},feedback:{},suitFlight:suits.slice(0,9).map((p,i)=>p.price+prices.armor[i].slice(0,10).reduce((a,b)=>a+b,0))};
for(const grade of ['floor','typical','max']){
 let total=0;const cumulative=fixed.map(c=>{const f=grade==='floor'?3:grade==='typical'?1.9:0;return total+=stage214Reward(c,c.damageAllowance*f,c.timeAllowance*f).total;});
 const first=cost=>{const i=cumulative.findIndex(v=>v>=cost);return i<0?null:i+1;};
 result.profiles[grade]={old:old.map(first),newPrices:newPrices.map(first),oldAll:first(old.reduce((a,b)=>a+b,0)),newAll:first(newPrices.reduce((a,b)=>a+b,0)),saving40PercentOld:old.map(p=>first(Math.ceil(p/.4))),saving40PercentNew:newPrices.map(p=>first(Math.ceil(p/.4)))};
}
for(const [tag,ps] of [['old',old],['new',newPrices]]){
 prices.pack=ps;
 const all=trajectories(configs);result.tracks[tag]={};
 for(const [key,t] of Object.entries(all)){
  assert.equal(t.levels.length,100);assert.ok(t.levels.every(x=>x.cashBefore>=0&&x.cashAfter>=0));
  if(!key.startsWith('jetpack')){const b=historic.trajectories[key];assert.deepEqual(JSON.parse(JSON.stringify(t)),b,'unaffected '+key);continue;}
  result.tracks[tag][key]={buyLevels:[0,1,2].map(p=>t.levels.find(x=>x.pack===p)?.level??null),remaining:t.remaining,earned:t.earned,minEliteHits:Math.min(...t.levels.map(x=>x.eliteHitsBare)),maxBossSeconds:Math.max(...t.levels.map(x=>x.bossIdealSeconds))};
 }
 result.feedback[tag]={};for(const [key,band] of Object.entries(bands)){const t=feedback('jetpack',band,true);result.feedback[tag][key]={completed:t.completed,failures:t.failures,remaining:t.cash,earned:t.earned};}
}
console.log(JSON.stringify(result,null,2));`;
// Compile as CommonJS so relative imports resolve to the original tools folder.
const Module=require('module');const m=new Module(file,module);m.filename=file;m.paths=module.paths;m._compile(code,file);
