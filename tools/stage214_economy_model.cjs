'use strict';
// Stage214 phase A: source-backed calibration draft. No runtime integration.
// This is an inspectable budget/TTK model, not a full-playthrough benchmark.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {rows,POLICIES,pricePerm}=require('./balance_audit.cjs');
const {stage214Reward,stage214WeightedDamage}=require('./stage214_reward_formula.cjs');
const ROOT=path.resolve(__dirname,'..'),read=n=>fs.readFileSync(path.join(ROOT,'src',n),'utf8'),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const profiles=JSON.parse(fs.readFileSync(path.join(ROOT,'description/balance/STAGE214_ACTUAL_LEVEL_PROFILES.json'),'utf8'));
assert.equal(profiles.length,100);
const ctx={Math,Number,Array,Set,Map,console,clamp,spawnX:5,spawnZ:5,save:{perms:[],weaponMods:{},bodyArmor:{owned:{},equipped:-1}}};
vm.createContext(ctx);vm.runInContext('const DASH_DISTANCE_BASE=2.52,DASH_UPGRADE_STEP=.30,CAMPAIGN_MAX_LEVEL=100,PERM_MAX_LEVEL=40;',ctx);
const arsenal=read('12-arsenal-and-game.js'),menu=read('22-menus-and-upgrades.js');
vm.runInContext(arsenal.slice(0,arsenal.indexOf('function newPlayer(')),ctx);vm.runInContext(read('12a-loadout-economy.js'),ctx);
vm.runInContext(arsenal.slice(arsenal.indexOf('function newPlayer('),arsenal.indexOf('function freshGame(')),ctx);
vm.runInContext(menu.slice(menu.indexOf('const PERM_PRICE_BASE='),menu.indexOf('function weaponShopHTML(')),ctx);
const calc=s=>vm.runInContext(s,ctx),suits=calc('BODY_ARMOR_CATALOG'),packs=calc('JETPACK_CATALOG'),phasePrice=calc('PHASE_WEAPON_PRICE');
function playerFor(goal,policy){
 ctx.save.perms=Array.from({length:12},(_,i)=>goal.lv[i]||0);ctx.save.bodyArmor={owned:goal.suitId<0?{}:{[goal.suitId]:goal.armorLv},equipped:goal.suitId};
 ctx.save.weaponMods={[policy.gun]:{power:goal.gun[0],penetration:goal.gun[1],[calc(`GUN_PATHS[${policy.gun}][2]`)]:goal.gun[2]}};
 return {p:calc('newPlayer()'),w:calc(`combatWeapon(${policy.gun})`)};
}
const accessory=(n)=> (n>=12?phasePrice:0)+packs.reduce((s,p,i)=>s+(n>=[20,40,65][i]?p.price:0),0);
// Include all six additional permanent tracks missing from the old plans,
// with modest independently priced ranks; not an assumption they are free.
function extras(n){return [6,7,8,9,10,11].reduce((s,i)=>s+pricePerm(i,Math.floor(n*[.06,.08,.12,.09,.07,.04][i-6])),0);}
const round5=x=>Math.max(5,Math.ceil(x/5)*5),round10=x=>Math.max(10,Math.ceil(x/10)*10);
const fixedArmor={brute:[145,.56],warden:[200,.69],artillery:[110,.48],skyguard:[145,.56]};
// Actual authored ordinary HP and protection formulas (including double
// scale on elite fallback armour). Bosses use observed spawned HP/protection.
function stat(p,type,elite=false,commander=false){
 const scale=1+(p.level-1)*.055,base=p.types[type];let hp=base.hp*(elite?2.1:1);
 let a=fixedArmor[type]||(elite?[Math.round(hp*.43),.42]:[0,0]);let protection=Math.round(a[0]*scale),rating=a[1];
 if(commander){hp*=2.45;protection=Math.max(protection,Math.round(hp*.45));rating=Math.max(rating,.44);}
 return {type,hp,protection,rating,damage:base.damage*(elite?1.28:1)*(commander?1.35:1)};
}
function effectiveHp(a,penetration){const r=a.rating*(1-penetration);return a.hp+Math.min(a.protection/1.18,r<1?a.hp*r/(1-r):Infinity);}
function weightedHit(p,d){let hp=p.hp,armor=p.armor,suit=p.bodyArmor,amount=d;const absorbedBarrier=Math.min(amount*clamp(.72+(p.armorTier||0)*.035,.72,.86),armor);amount-=absorbedBarrier;const absorbedSuit=Math.min(amount*(p.bodyArmorReduction||0),suit/Math.max(.01,p.bodyArmorWear||1.12));amount-=absorbedSuit;if(hp>=p.maxhp*.8)amount=Math.min(amount,p.maxhp*.72);return stage214WeightedDamage(Math.min(hp,amount),absorbedBarrier,absorbedSuit);}
function estimate(p,row,style){
 const plan=row.plans[style],{p:pilot,w}=playerFor(plan.goal,POLICIES[style]);
 const totalWeight=Object.values(p.pool).reduce((a,b)=>a+b,0);
 const pool=Object.entries(p.pool).map(([type,weight])=>({type,weight,plain:stat(p,type),elite:stat(p,type,true)}));
 const avg=(f)=>pool.reduce((s,x)=>s+x.weight*f(x),0)/totalWeight;
 const eliteCount=p.level>=3?Math.floor(p.target/5):0;
 let ordinaryBurden=(p.target-eliteCount)*avg(x=>effectiveHp(x.plain,w.penetration))+eliteCount*avg(x=>effectiveHp(x.elite,w.penetration));
 if(['hunt','signal'].includes(p.mission)){const commander=stat(p,p.level>8?'warden':'brute',true,true);ordinaryBurden+=effectiveHp(commander,w.penetration)-avg(x=>effectiveHp(x.plain,w.penetration));}
 const bossBurden=p.initialEnemies.reduce((s,x)=>s+effectiveHp(x,w.penetration),0);
 const boss=p.level%5===0;
 const ordinaryTTK=avg(x=>effectiveHp(x.plain,w.penetration))/plan.dps;
 const eliteTTK=avg(x=>effectiveHp(x.elite,w.penetration))/plan.dps;
 const strongestTTK=Math.max(...pool.map(x=>effectiveHp(x.elite,w.penetration)/plan.dps));
 const initialCombatSeconds=(boss?bossBurden:ordinaryBurden)/plan.dps;
 // A fixed accuracy/contact fraction represents moving, cover, target search
 // and misses; not a measured hit-rate. The final garrison uses an explicit
 // scenario assumption (half posts activate); every post is not mandatory.
 const combatFraction=boss?.40:.46;
 const reinforcementBurden=boss?(Math.ceil(initialCombatSeconds/combatFraction/12)+3)*avg(x=>effectiveHp(x.plain,w.penetration)):0;
 const garrisonBurden=p.level===100?Math.max(0,p.guardPosts*.5-p.initialEnemies.filter(x=>!x.boss).length)*avg(x=>effectiveHp(x.plain,w.penetration)):0;
 const movement=15+p.portalCellDistance/3.05+p.meanCellDistance/3.05*(boss?1.4:2.2)+p.rooms*.65+p.deckCells*.009+Math.max(0,p.ceiling-7.4)*.6;
 const missionOverhead={purge:0,sabotage:16,recovery:35,hunt:12,holdout:0,containment:30,signal:35,relay:24,conduit:30,surge:45,boss:0}[p.mission]||0;
 const elapsed=Math.max(p.holdSeconds+movement*.50,(initialCombatSeconds+(reinforcementBurden+garrisonBurden)/plan.dps)/combatFraction+movement+missionOverhead+(p.level===100?150:0));
 const typicalHit=avg(x=>weightedHit(pilot,x.plain.damage));
 const bossImpact=p.initialEnemies.filter(x=>x.boss).reduce((s,x)=>Math.max(s,weightedHit(pilot,x.damage*1.25)),0);
 const allowance= boss?Math.max(16,typicalHit*3+bossImpact*(p.level===100?3:1.25)):Math.max(12,typicalHit*(2.8+Math.min(2.2,p.target/15)));
 return {style,planCost:plan.cost.total,accessories:accessory(p.level),extraPerms:extras(p.level),ordinaryTTK,eliteTTK,strongestTTK,initialCombatSeconds,elapsed,allowance,typicalHit,bossImpact,pilotHP:pilot.maxhp,pilotBarrier:pilot.maxArmor,suitId:plan.goal.suitId,dps:plan.dps,pen:w.penetration};
}
const result=[];
for(const p of profiles){const n=p.level,row=rows[n-1];assert.equal(row.level,n);
 const styles=Object.keys(POLICIES).map(style=>estimate(p,row,style));
 const ref=styles.find(x=>x.style==='steady'),slow=Math.max(...styles.map(x=>x.elapsed));
 // Fixed allowances depend on level, not on the user's current inventory.
 const damageAllowance=round5(ref.allowance),timeAllowance=round10(Math.max(ref.elapsed*1.12,slow*.87));
 const geometry=clamp((p.walkCells/2500-1)*.08+(p.portalCellDistance/40-1)*.04,-.09,.14);
 const taskPremium={purge:0,sabotage:.04,recovery:.07,hunt:.05,holdout:.05,containment:.09,signal:.10,relay:.06,conduit:.09,surge:.12,boss:.20}[p.mission]||0;
 // Roughly double the old first-clear payouts to make the 50% floor usable.
 // Real geometry and objectives add a mild premium; not tied to score/loot.
 const originalGain=row.guaranteed-row.availableBefore;
 const maxCredits=round5(2.08*originalGain*(1+geometry+taskPremium)*(n===100?1.65:1));
 const need=Math.max(...styles.map(x=>x.planCost+x.accessories+x.extraPerms));
 result.push({level:n,mission:p.mission,geometry:{size:p.size,walkCells:p.walkCells,portalCellDistance:p.portalCellDistance,ceiling:p.ceiling,deckCells:p.deckCells,guardPosts:p.guardPosts},maxCredits,damageAllowance,timeAllowance,oldGain:originalGain,requiredBefore:Math.ceil(need*1.08),styles});
}
// Enforce before-level purchasing constraints without borrowing from the
// level being entered. Spread any deficits over the preceding <=20 rewards.
for(let i=1;i<result.length;i++){
 const prior=result.slice(0,i),floor=prior.reduce((s,r)=>s+Math.floor(r.maxCredits/2),0);let missing=result[i].requiredBefore-floor;
 if(missing>0){const window=prior.slice(-20),total=window.reduce((s,r)=>s+r.maxCredits,0);for(const r of window){r.maxCredits+=round5(2*missing*r.maxCredits/total);}}
}
let floor=0,typical=0,max=0,checks=0;const verify=(ok,msg)=>{assert.ok(ok,msg);checks++;};
for(const r of result){r.floorBefore=floor;r.typicalBefore=typical;r.maxBefore=max;
 const min=stage214Reward(r,r.damageAllowance*3,r.timeAllowance*3).total;
 const mid=stage214Reward(r,r.damageAllowance*1.9,r.timeAllowance*1.9).total;
 const perfect=stage214Reward(r,0,0).total;
 verify(r.requiredBefore<=floor,`budget before level ${r.level}: ${floor} < ${r.requiredBefore}`);
 verify(min===Math.floor(r.maxCredits*.5)&&min<=mid&&mid<=perfect&&perfect===r.maxCredits,'reward bounds');
 let prev=Infinity;for(let d=0;d<=300;d++){const t=stage214Reward(r,r.damageAllowance*d/100,r.timeAllowance*d/100).total;verify(t<=prev,'reward monotonicity');prev=t;}
 floor+=min;typical+=mid;max+=perfect;r.minimum=min;r.typical=mid;r.floorAfter=floor;r.typicalAfter=typical;r.maxAfter=max;
}
const payload={status:'DRAFT_NOT_RUNTIME',sourceBuild:213,calibration:'Initial reference. Assumed contact/accuracy, not human measurements.',checks,totals:{minimum:floor,typical,maximum:max,oldGuaranteed:rows.at(-1).guaranteed},levels:result};
fs.writeFileSync(path.join(ROOT,'description/balance/STAGE214_REWARD_MODEL_DRAFT.json'),JSON.stringify(payload,null,2)+'\n');
const lines=['level;mission;max_credits;min_credits;illustrative_credits;damage_allowance;time_allowance_seconds;minimum_before;required_before;steady_ordinary_ideal_ttk;steady_elite_ideal_ttk;steady_combat_estimate_seconds;old_credits'];
for(const r of result){const s=r.styles[0];lines.push([r.level,r.mission,r.maxCredits,r.minimum,r.typical,r.damageAllowance,r.timeAllowance,r.floorBefore,r.requiredBefore,s.ordinaryTTK.toFixed(2),s.eliteTTK.toFixed(2),s.elapsed.toFixed(2),r.oldGain].join(';'));}
fs.writeFileSync(path.join(ROOT,'description/balance/STAGE214_REWARD_MODEL_DRAFT.csv'),'\ufeff'+lines.join('\n')+'\n');
console.log(JSON.stringify({checks,totals:payload.totals,milestones:[1,2,5,10,20,40,60,80,95,99,100].map(n=>{const r=result[n-1];return {n,max:r.maxCredits,min:r.minimum,D0:r.damageAllowance,T0:r.timeAllowance,available:r.floorBefore,needed:r.requiredBefore,ttk:r.styles[0].ordinaryTTK};})},null,2));
