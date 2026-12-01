'use strict';
// Phase B: source-backed purchasing trajectories and fixed campaign tuning.
// No runtime changes. All hit/contact assumptions are explicit and synthetic.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert/strict');
const {simulateFire}=require('./combat_model.cjs');
const {stage214Reward,stage214WeightedDamage}=require('./stage214_reward_formula.cjs');
const root=path.resolve(__dirname,'..'),read=n=>fs.readFileSync(path.join(root,'src',n),'utf8'),load=n=>JSON.parse(fs.readFileSync(path.join(root,'description/balance',n),'utf8'));
const profiles=load('STAGE214_ACTUAL_LEVEL_PROFILES.json'),draft=load('STAGE214_REWARD_MODEL_DRAFT.json').levels;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),round5=x=>Math.ceil(x/5)*5,round10=x=>Math.ceil(x/10)*10;
const ctx={Math,Number,Array,Set,Map,clamp,spawnX:5,spawnZ:5,save:{perms:Array(12).fill(0),weaponMods:{},bodyArmor:{owned:{},equipped:-1},jetpacks:{owned:[false,false,false],equipped:-1}}};vm.createContext(ctx);
const run=s=>vm.runInContext(s,ctx);run('function stage214Premium(base){return base;}'); // Phase B uses baseline prices, then applies the premium once.
run('const DASH_DISTANCE_BASE=2.52,DASH_UPGRADE_STEP=.30,CAMPAIGN_MAX_LEVEL=100,PERM_MAX_LEVEL=40;');
const a=read('12-arsenal-and-game.js'),m=read('22-menus-and-upgrades.js');
run(a.slice(0,a.indexOf('function newPlayer(')));run(read('12a-loadout-economy.js'));run(a.slice(a.indexOf('function newPlayer('),a.indexOf('function freshGame(')));run(m.slice(m.indexOf('const PERM_PRICE_BASE='),m.indexOf('function weaponShopHTML(')));
const suits=run('BODY_ARMOR_CATALOG'),packs=run('JETPACK_CATALOG'),guns=run('GUN_PATHS'),phasePrice=run('PHASE_WEAPON_PRICE'),baseWeapons=run('weapons');
const basePerm=Array.from({length:12},(_,i)=>Array.from({length:40},(_,r)=>{ctx.save.perms[i]=r;return run(`permPrice(${i})`)}));
const baseGun=guns.map((paths,i)=>Object.fromEntries(paths.map(p=>[p,Array.from({length:20},(_,r)=>{ctx.save.weaponMods[i]={[p]:r};return run(`gunPrice(${i},'${p}')`)})])));
const baseArmor=suits.map((s,i)=>Array.from({length:20},(_,r)=>{ctx.save.bodyArmor.owned[i]=r;return run(`armorUpgradePrice(${i})`)}));
const baseFlight=suits.map((s,i)=>Array.from({length:20},(_,r)=>{ctx.save.bodyArmor.flightMods={[i]:{horizontal:r,vertical:r}};return run(`flightResearchPrice(${i},'horizontal')`)}));
// No change to the accepted equipment attributes or base item prices. Higher
// research ranks have a moderate optional premium; early core progression unchanged.
const premium=(r,start,end,extra)=>1+extra*Math.pow(clamp((r-start)/(end-start),0,1),2);
const prices={perm:basePerm.map(x=>x.map((v,r)=>Math.round(v*premium(r,12,39,.55)))),gun:baseGun.map(x=>Object.fromEntries(Object.entries(x).map(([p,arr])=>[p,arr.map((v,r)=>Math.round(v*premium(r,8,19,.40)))]))),armor:baseArmor.map(x=>x.map((v,r)=>Math.round(v*premium(r,10,19,.25)))),flight:baseFlight, suit:suits.map(x=>x.price),pack:[1100,2650,5050],phase:phasePrice};
const styles={
 balanced:{gun:2,weights:[.31,.31,.23,.07,.05,.05,.03,.05,.07,.07,.04,.04],weapon:[.23,.14,.14],suit:[ [2,0],[11,3],[20,6],[40,10],[60,12],[80,14],[98,15]],armor:.22,flight:true},
 defensive:{gun:9,weights:[.42,.19,.36,.06,.07,.03,.02,.04,.12,.11,.08,.05],weapon:[.21,.12,.11],suit:[[2,0],[12,3],[24,6],[40,10],[60,12],[80,14],[98,15]],armor:.28,flight:true},
 aggressive:{gun:2,weights:[.19,.44,.23,.06,.04,.07,.02,.08,.05,.03,.04,.03],weapon:[.32,.16,.25],suit:[[3,0],[15,4],[28,6],[45,10],[70,12],[90,14]],armor:.12,flight:false},
 jetpack:{gun:0,weights:[.40,.30,.34,.15,.13,.08,.04,.05,.13,0,.08,.05],weapon:[.26,.16,.20],suit:[],armor:0,jetpack:true,flight:false},
 glass:{gun:2,weights:[.08,1,.06,0,0,0,0,0,0,0,0,0],weapon:[.85,.26,.45],suit:[],armor:0,flight:false,stress:true},
 fortress:{gun:9,weights:[.75,.09,.65,.05,.04,0,0,0,.09,.10,.07,.05],weapon:[.09,.04,.04],suit:[[2,0],[6,3],[14,6],[24,10],[40,12],[55,13],[70,14],[80,15]],armor:.7,flight:false,stress:true}
};
// Heat simulation is cached by weapon and research paths (damage/penetration
// don't affect clock); test all guns and use their actual shot multipliers.
const dpsCache=new Map();
function pilot(s){ctx.save.perms=s.perm.slice();ctx.save.weaponMods={[s.gun]:{...s.mods}};ctx.save.bodyArmor={owned:{...s.owned},equipped:s.equipped,flightMods:{}};ctx.save.jetpacks={owned:s.packs.slice(),equipped:s.pack};
 const p=run('newPlayer()'),w=run(`combatWeapon(${s.gun})`),key=[s.gun,w.rate,w.heat].join(':');
 if(!dpsCache.has(key))dpsCache.set(key,simulateFire(w,{seconds:120}).shotsPerSecond);
 return {p,w,dps:w.damage*p.damage*dpsCache.get(key)*(w.shots||1)*(w.burst||1)*1.045};}
const newState=(style)=>({cash:0,spent:0,perm:Array(12).fill(0),gun:style.gun,mods:Object.fromEntries(guns[style.gun].map(p=>[p,0])),owned:{},equipped:-1,packs:[false,false,false],pack:-1,phase:false,flight:{},purchases:[]});
function buy(s,cost,label,fn){if(!Number.isSafeInteger(cost)||cost<=0)throw Error('bad price');if(s.cash<cost)return false;s.cash-=cost;s.spent+=cost;fn();s.purchases.push({cost,label});return true;}
function shop(s,style,n,nextReward){
 s.purchases=[];
 const buySuit=id=>buy(s,prices.suit[id],`suit:${id}`,()=>{s.owned[id]=0;s.equipped=id;s.pack=-1;});
 // Never purchase a future item on credit. Hold a fraction of wallet for next
 // desired suit, but cannot freeze early defensive/weapon research entirely.
 const wanted=style.suit.filter(x=>x[0]<=n).at(-1)?.[1];
 if(wanted!==undefined&&s.equipped<wanted){if(wanted in s.owned)s.equipped=wanted;else buySuit(wanted);}
 if(style.jetpack){const target=n>=65?2:n>=40?1:n>=20?0:-1;
  if(target>=0&&!s.packs[target])buy(s,prices.pack[target],`pack:${target}`,()=>{s.packs[target]=true;s.pack=target;s.equipped=-1;});}
 if(!style.stress&&n>=12&&!s.phase)buy(s,prices.phase,'phase',()=>s.phase=true);
 const reserve=Math.min(s.cash,Math.floor(nextReward*.10));
 let desired=style.suit.find(x=>x[0]>n&&x[0]-n<=7)?.[1];
 if(wanted!==undefined&&s.equipped<wanted)desired=wanted;
 const saving=desired===undefined?0:Math.min(Math.floor(prices.suit[desired]*.45),Math.floor(s.cash*.60));
 const budget=Math.max(reserve,saving);
 for(let j=0;j<300;j++){
  const options=[];const add=(cost,priority,fn,label)=>{if(cost<=s.cash-budget&&priority>0)options.push({cost,priority,fn,label});};
  for(let i=0;i<12;i++){const r=s.perm[i],target=Math.min(40,Math.floor(n*style.weights[i]+(n>2&&style.weights[i]>0?1:0)));if(r<target)add(prices.perm[i][r],style.weights[i]*(target-r)/Math.sqrt(prices.perm[i][r]),()=>s.perm[i]++,`perm:${i}`);}
  for(const [i,p] of guns[s.gun].entries()){const r=s.mods[p],target=Math.min(20,Math.floor(n*style.weapon[i]+1));if(r<target)add(prices.gun[s.gun][p][r],style.weapon[i]*(target-r)/Math.sqrt(prices.gun[s.gun][p][r]),()=>s.mods[p]++,`gun:${p}`);}
  if(s.equipped>=0){const id=s.equipped,r=s.owned[id],target=Math.min(20,Math.floor(n*style.armor));if(r<target)add(prices.armor[id][r],style.armor*(target-r)/Math.sqrt(prices.armor[id][r]),()=>s.owned[id]++,`armor:${id}`);
   if(style.flight&&(id>=9||r>=10)){s.flight[id]??=[0,0];for(let axis=0;axis<2;axis++){const rank=s.flight[id][axis],goal=Math.min(8,Math.floor(n/14));if(rank<goal)add(prices.flight[id][rank],.035*(goal-rank)/Math.sqrt(prices.flight[id][rank]),()=>s.flight[id][axis]++,`flight:${id}:${axis}`);}}
  }
  if(!options.length)break;options.sort((a,b)=>b.priority-a.priority);const o=options[0];buy(s,o.cost,o.label,o.fn);
 }
}
const armorClass={brute:[145,.56],warden:[200,.69],artillery:[110,.48],skyguard:[145,.56]};
function stats(p,type,elite=false){const base=p.types[type],scale=1+(p.level-1)*.055,hp=base.hp*(elite?2.1:1),armor=armorClass[type]||(elite?[Math.round(hp*.43),.42]:[0,0]);return {type,hp,damage:base.damage*(elite?1.28:1),protection:Math.round(armor[0]*scale),rating:armor[1],air:base.air,elite};}
function ehp(a,pen){const r=a.rating*(1-pen);return a.hp+Math.min(a.protection/1.18,a.hp*r/(1-r));}
function tuned(a,c){const hp=a.boss?c.bossHP:c.hp,damage=a.boss?c.bossDamage:c.damage;return {...a,hp:a.hp*hp,protection:a.protection*hp,damage:a.damage*damage};}
function applyHit(state,p,d){const barrier=Math.min(d*clamp(.72+(p.armorTier||0)*.035,.72,.86),state.barrier);state.barrier-=barrier;d-=barrier;const suit=Math.min(d*p.bodyArmorReduction,state.suit/p.bodyArmorWear);state.suit=Math.max(0,state.suit-suit*p.bodyArmorWear);d=Math.max(0,d-suit);if(state.hp>=p.maxhp*.8)d=Math.min(d,p.maxhp*.72);const hp=Math.min(state.hp,d);state.hp-=hp;if(![hp,barrier,suit].every(v=>Number.isFinite(v)&&v>=0))throw Error(JSON.stringify({hp,barrier,suit,d,p,state}));return stage214WeightedDamage(hp,barrier,suit);}
function survivability(p,hit,suitFraction=1){const s={hp:p.maxhp,barrier:p.maxArmor,suit:p.bodyArmorMax*suitFraction};for(let i=1;i<=10000;i++){applyHit(s,p,hit);if(s.hp<=1e-8)return i;}return 10001;}
function metrics(p,build,c){const {p:pilot,w,dps}=build;const pool=Object.entries(p.pool),sum=pool.reduce((s,x)=>s+x[1],0);const avg=f=>pool.reduce((s,[t,k])=>s+k*f(t),0)/sum;
 const normal=avg(t=>ehp(tuned(stats(p,t),c),w.penetration)),elite=avg(t=>ehp(tuned(stats(p,t,true),c),w.penetration));
 const worst=Math.max(...pool.map(([t])=>tuned(stats(p,t,true),c).damage));
 const bosses=p.initialEnemies.map(e=>tuned(e,c));const bossBurden=bosses.filter(e=>e.boss).reduce((s,e)=>s+ehp(e,w.penetration),0);const bossWorst=Math.max(0,...bosses.filter(e=>e.boss).map(e=>e.damage*1.22*1.12*1.5));
 const elites=p.level>=3?Math.floor(p.target/5):0;let ordinary=(p.target-elites)*normal+elites*elite;
 if(['hunt','signal'].includes(p.mission)){const e=tuned(stats(p,p.level>8?'warden':'brute',true),c);e.hp*=2.45;e.protection=Math.max(e.protection,e.hp*.45);e.rating=Math.max(e.rating,.44);ordinary+=ehp(e,w.penetration)-normal;}
 const initial=p.level%5===0?bosses.reduce((s,e)=>s+ehp(e,w.penetration),0):ordinary;
 const movement=15+p.portalCellDistance/3.05+p.meanCellDistance/3.05*(p.level%5===0?1.4:2.2)+p.rooms*.65+p.deckCells*.009+Math.max(0,p.ceiling-7.4)*.6;
 const overhead=({sabotage:16,recovery:35,hunt:12,containment:30,signal:35,relay:24,conduit:30,surge:45})[p.mission]||0;
 const contact=p.level%5===0?.40:.46;
 const reinf=p.level%5===0?(Math.ceil(initial/dps/contact/12)+3)*normal:0;
 const garrison=p.level===100?Math.max(0,p.guardPosts*.5-bosses.filter(e=>!e.boss).length)*normal:0;
 const elapsed=Math.max(p.holdSeconds+movement*.5,(initial+reinf+garrison)/dps/contact+movement+overhead+(p.level===100?150:0));
 const hit=avg(t=>tuned(stats(p,t),c).damage);
 const full={hp:pilot.maxhp,barrier:pilot.maxArmor,suit:pilot.bodyArmorMax};const weighted=applyHit(full,pilot,hit);
 return {ordinaryTTK:normal/dps,eliteTTK:elite/dps,bossIdealSeconds:bossBurden/dps,elapsed,weightedHit:weighted,rawHit:hit,eliteWorst:worst,bossSpike:bossWorst,eliteHitsBare:survivability(pilot,worst,0),eliteHitsWorn:survivability(pilot,worst,.15),eliteHitsFull:survivability(pilot,worst),bossHitsBare:bossWorst?survivability(pilot,bossWorst,0):null,bossHitsWorn:bossWorst?survivability(pilot,bossWorst,.15):null,bossHitsFull:bossWorst?survivability(pilot,bossWorst):null,hp:pilot.maxhp,barrier:pilot.maxArmor,suitDurability:pilot.bodyArmorMax,suitReduction:pilot.bodyArmorReduction,dps,pen:w.penetration};}
// Start with less money than A, recalibrate with actual owned portfolio rather
// than assume all aspirational ranks are bought. Early level 1 unchanged.
const configs=draft.map((r,i)=>({level:i+1,maxCredits:round5(r.maxCredits*(.96-.15*i/99)),damageAllowance:r.damageAllowance,timeAllowance:r.timeAllowance,hp:1,damage:1,bossHP:1,bossDamage:1}));
function trajectories(configs,record=true){const result={};for(const [name,style] of Object.entries(styles))for(const grade of (style.stress?['floor','max']:['floor','typical','max'])){
 const s=newState(style),levels=[];let earned=0;
 for(const [i,c] of configs.entries()){
  shop(s,style,i+1,c.maxCredits);const build=pilot(s),metric=metrics(profiles[i],build,c);
  const factor=grade==='floor'?3:grade==='typical'?1.9:0;
  const pay=stage214Reward(c,c.damageAllowance*factor,c.timeAllowance*factor).total;
  const before=s.cash; s.cash+=pay;earned+=pay;
  assert.equal(s.spent+s.cash,earned);assert.ok(before>=0);
  levels.push({level:i+1,paid:pay,earned,cashBefore:before,cashAfter:s.cash,spent:s.spent,perm:s.perm.slice(),mods:{...s.mods},suit:s.equipped,suitRank:s.owned[s.equipped]||0,pack:s.pack,phase:s.phase,purchases:s.purchases.slice(),...metric});
 }
 result[`${name}_${grade}`]={levels,spent:s.spent,remaining:s.cash,earned};
 }return result;}
const baseline=trajectories(configs);
// Static level-indexed parameters, never read player's wallet/inventory at runtime.
// A broad smooth growth curve compensates fast permanent research, bounded so
// a floor-budget or alternate gun user isn't turned into a bullet sponge.
// Use a 9-level median to avoid local spikes as weapon/armor purchases happen.
const median=a=>a.slice().sort((x,y)=>x-y)[Math.floor(a.length/2)];
for(let i=0;i<100;i++){
 const n=i+1,c=configs[i],q=i/99;
 const reference=baseline.balanced_typical.levels[i];
 const typicalTTK=median(baseline.balanced_typical.levels.slice(Math.max(0,i-4),i+5).map(x=>x.ordinaryTTK));
 const floorTTK=median(baseline.balanced_floor.levels.slice(Math.max(0,i-4),i+5).map(x=>x.ordinaryTTK));
 const target=.70+1.35*q;
 c.hp=+(clamp(target/typicalTTK, .90, Math.min(2.35,3.2/floorTTK))).toFixed(4);
 if(n<=4)c.hp=1;
 // Incoming damage should not compensate for nearly invulnerable suits by
 // crushing the unsuited path. Limit even the weakest reference bare pilot's
 // raw elite hit relative to its HP+barrier. Never buff early damage.
 const weak=Math.min(...['balanced','defensive','aggressive','jetpack'].map(s=>{const x=baseline[`${s}_floor`].levels[i];return (x.hp+x.barrier)/Math.max(1,x.eliteWorst)}));
 c.damage=+clamp(Math.min(1+.15*q,weak/4.5),.72,1.15).toFixed(4);
 // Late bosses already have long fights on low-DPS defensive builds. Keep
 // their durability separate from the ordinary robot curve and cap the
 // ideal sustained core-fight duration on the three standard floor builds.
 if(n%5===0){const slow=Math.max(...['balanced','defensive','aggressive','jetpack'].map(s=>baseline[`${s}_floor`].levels[i].bossIdealSeconds));const fast=reference.bossIdealSeconds;const desired=n===100?85:10+45*q;c.bossHP=+clamp(Math.min(desired/Math.max(1,fast),(n===100?170:95)/Math.max(1,slow)),.55,1.25).toFixed(4);
  const ratio=Math.min(...['balanced','defensive','aggressive','jetpack'].map(s=>{const x=baseline[`${s}_floor`].levels[i];return (x.hp+x.barrier)/Math.max(1,x.bossSpike)}));c.bossDamage=+clamp(Math.min(1,ratio/2.1),.52,1).toFixed(4);
 }
}
// Smooth ordinary factors over adjacent levels; protect beginner band and
// never raise per-level damage beyond the local survivability cap.
const raw=configs.map(c=>({...c}));for(let i=4;i<100;i++){const window=raw.slice(Math.max(0,i-3),i+4);configs[i].hp=+(window.reduce((s,r)=>s+r.hp,0)/window.length).toFixed(4);configs[i].damage=+Math.min(raw[i].damage,window.reduce((s,r)=>s+r.damage,0)/window.length).toFixed(4);}
let result=trajectories(configs);
// Allowances based on fixed reference scenarios, not on the live inventory.
// Damage tolerance is in equivalent damage, not % of the player's current HP.
for(let i=0;i<100;i++){
 const p=profiles[i],c=configs[i],ref=result.balanced_typical.levels[i];
 const comparators=['balanced','defensive','aggressive','jetpack'].map(s=>result[`${s}_typical`].levels[i]);
 const typical=median(comparators.map(x=>x.elapsed));
 const boss=p.level%5===0;
 const weighted=median(comparators.map(x=>x.weightedHit));
 // Budget several ordinary exposures and some boss peak hits. Final boss
 // base damage is intentionally lower, but the multi-front fight lasts longer.
 const exposure=boss?(p.level===100?14:5.5+3*i/99):3.5+Math.min(3,p.target/10);
 const bossTerm=boss?median(comparators.map(x=>x.bossSpike))*.32*(p.level===100?4:1.4):0;
 c.damageAllowance=Math.max(15,round5(weighted*exposure+bossTerm));
 c.timeAllowance=Math.max(60,round10(Math.max(typical*1.12,ref.elapsed*1.18,p.holdSeconds+20)));
}
result=trajectories(configs);
// All ten lethal weapons: baseline and max-rank actual single-target sustained
// DPS; these are not rankings of total area/control utility.
const allGuns=Array.from({length:10},(_,gun)=>{const one=r=>pilot({perm:Array(12).fill(r?40:0),gun,mods:Object.fromEntries(guns[gun].map(p=>[p,r?20:0])),owned:{},equipped:-1,packs:[false,false,false],pack:-1});const b=one(0),m=one(1);return {gun,name:baseWeapons[gun].name,baseDps:b.dps,maxDps:m.dps,basePen:b.w.penetration,maxPen:m.w.penetration,allResearchPrice:Object.values(prices.gun[gun]).flat().reduce((s,v)=>s+v,0)};});
let checks=0;const check=(b,msg)=>{assert.ok(b,msg);checks++;};
for(const c of configs){check(Number.isSafeInteger(c.maxCredits)&&c.maxCredits>0,'N');check(c.damageAllowance>0&&c.timeAllowance>0,'threshold');check(c.hp>=.9&&c.hp<=2.35&&c.damage>=.72&&c.damage<=1.15,'bounded stats');let previous=Infinity;for(let i=0;i<=300;i++){const r=stage214Reward(c,c.damageAllowance*i/100,c.timeAllowance*i/100);check(r.total<=previous,'monotone');check(r.total>=Math.floor(c.maxCredits*.5)&&r.total<=c.maxCredits,'bounds');previous=r.total;}}
for(const [key,track] of Object.entries(result)){
 let sum=0,spend=0;for(const x of track.levels){sum+=x.paid;spend+=x.purchases.reduce((s,p)=>s+p.cost,0);check(x.spent===spend&&x.cashAfter+spend===sum,'ledger '+key);check(x.cashBefore>=0&&x.cashAfter>=0,'affordable '+key);check(x.perm.every(v=>v>=0&&v<=40),'ranks');check(x.suit<0||x.pack<0,'mutual exclusive');check(x.eliteHitsFull>=x.eliteHitsWorn&&x.eliteHitsWorn>=x.eliteHitsBare,'wear monotonicity');check(Number.isFinite(x.elapsed)&&x.elapsed>0&&x.ordinaryTTK>0,'metric');}
}
// Closed-loop stress: unlike fixed-grade trajectories, actual synthetic hit
// sequences and elapsed estimates determine the reward and next purchases.
// The model is not a spatial combat bot: explicit impact counts/timing and
// energy availability assumptions represent deliberately different patterns.
const {stage214Settlement}=require('./stage214_reward_ledger.cjs');
const bands={careful:{time:.87,hits:.65,repair:.85},standard:{time:1.15,hits:1.15,repair:.6},struggling:{time:1.65,hits:1.8,repair:.35}};
function feedback(name,band,adapt=false){
 const style=styles[name],s=newState(style),history=[];let prev=null,earned=0,attempts=0,failures=0,blocked=null;
 for(const [i,c] of configs.entries()){
  const level=i+1,profile=profiles[i];let rec=null,won=false;const tier=level%5===0;
  for(let attempt=0;attempt<4;attempt++){
   shop(s,style,level,c.maxCredits);
   if(adapt&&attempt>0){
    // A struggling player can deliberately spend their reserve after defeat.
    // Keep the chosen equipment/weapon, target defense and repair; no secret
    // reduction of enemy damage, no extra credits and no change to input skill.
    for(let k=0;k<60;k++){
     const options=[0,2,3,4,8,9,10].filter(id=>s.perm[id]<40&&!(id===9&&s.equipped<0)).map(id=>({id,cost:prices.perm[id][s.perm[id]],value:([1.1,0,.8,.3,.3,0,0,0,.4,.35,.3][id]||.2)/Math.sqrt(prices.perm[id][s.perm[id]])})).filter(o=>o.cost<=s.cash);
     options.sort((a,b)=>b.value-a.value);const o=options[0];if(!o)break;
     buy(s,o.cost,'recoveryPerm:'+o.id,()=>s.perm[o.id]++);
    }
   }
   const build=pilot(s),p=build.p,m=metrics(profile,build,c);attempts++;
   const old=attempt===0?prev:null;
   // Conservative proportional carry when purchasing a larger maximum;
   // equipping another physical suit resets only suit durability.
   const state={hp:old?Math.min(p.maxhp,old.hp/old.maxhp*p.maxhp+p.maxhp*.20):p.maxhp,
    barrier:old?Math.min(p.maxArmor,old.barrier/old.maxArmor*p.maxArmor+p.maxArmor*.28):p.maxArmor,
    suit:old&&old.suitId===s.equipped&&old.suitMax>0?Math.min(p.bodyArmorMax,old.suit/old.suitMax*p.bodyArmorMax+p.bodyArmorMax*(.34+(i%5===0?.12:0))):p.bodyArmorMax};
   let energy=p.maxEnergy,weighted=0,heals=0,hitCount=0;
   const expected=tier?(level===100?26:10+level*.09):5+Math.min(8,profile.target*.23);
   const hits=Math.max(1,Math.ceil(expected*band.hits*(1+attempt*.05)));
   const elapsed=m.elapsed*band.time*(1+attempt*.05),gap=elapsed/(hits+(hits%2?.8:0));
   const pool=Object.entries(profile.pool).flatMap(([t,w])=>Array(w).fill(t));
   let seed=(level*99991+attempt*7717+name.length*251+Math.round(band.hits*100))>>>0;
   const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   for(let j=0;j<hits;j++){
    // Pair attacks in clusters; some gaps are short enough that repair is
    // impossible. Assume only a fraction of energy is available for F.
    const dt=gap*(j%2===0?1.8:.2),regen=p.regen*dt*band.repair;
    energy=Math.min(p.maxEnergy,energy+regen);
    const restored=Math.min(p.maxArmor-state.barrier,2.6*dt/1.5,Math.max(0,energy-12)*2);state.barrier+=restored;energy-=restored*.5;
    const stages=[['hp',p.maxhp,49*Math.pow(1.03,s.perm[8]),50],['suit',p.bodyArmorMax,p.bodyArmorMax*.07*Math.pow(1.025,s.perm[9]),50],['barrier',p.maxArmor,p.maxArmor*.30*Math.pow(1.02,s.perm[10]),40]];
    // F prioritizes hull. A bounded opportunity budget prevents the model
    // from assuming players repair infinitely during contact.
    if(dt>1&&random()<band.repair){for(let k=0;k<2;k++){
      const stage=stages.find(([key,max])=>max-state[key]>1e-5);if(!stage)break;
      const [key,max,amount,cost]=stage,added=Math.min(max-state[key],amount),price=added/amount*cost;
      if(!(energy>=price))break;energy-=price;state[key]+=added;heals++;
     }}
    let hit=tuned(stats(profile,pool[Math.floor(random()*pool.length)],random()<.20),c).damage;
    if(tier&&j%4===3){const primary=profile.initialEnemies.filter(x=>x.boss);const boss=primary[j%primary.length];hit=boss.damage*c.bossDamage*(boss.megaBoss?1:(j%8===7?1.22*1.12*1.5:1));}
    weighted+=applyHit(state,p,hit);hitCount++;
    if(state.hp<=1e-8)break;
   }
   won=state.hp>1e-8;
   const event=won?{kind:'victory',damage:weighted,time:elapsed}:{kind:'defeat',progress:Math.min(.95,hitCount/hits*.75)};
   const txn=stage214Settlement(c,rec,event);rec=txn.record;s.cash+=txn.delta;earned+=txn.delta;
   assert.equal(s.cash+s.spent,earned);assert.ok(rec.credited<=c.maxCredits);
   history.push({level,attempt:attempt+1,won,weighted,elapsed,hits:hitCount,heals,credits:txn.delta,entitlement:txn.entitlement,remainingHP:state.hp,remainingSuit:state.suit,remainingBarrier:state.barrier,wallet:s.cash});
   if(won){prev={...state,maxhp:p.maxhp,maxArmor:p.maxArmor,suitMax:p.bodyArmorMax,suitId:s.equipped};break;}
   failures++;
  }
  if(!won){blocked=level;break;}
 }
 return {name,earned,spent:s.spent,cash:s.cash,attempts,failures,blocked,completed:blocked===null?100:blocked-1,history};
}
const feedbackRuns={};for(const name of ['balanced','defensive','aggressive','jetpack'])for(const [key,band] of Object.entries(bands))feedbackRuns[name+'_'+key]=feedback(name,band);
const adaptiveRuns={};for(const name of ['balanced','defensive','aggressive','jetpack'])for(const [key,band] of Object.entries(bands))adaptiveRuns[name+'_'+key]=feedback(name,band,true);
const out={status:'PHASE_B_CANDIDATE_NOT_RUNTIME',sourceBuild:213,assumptions:{revenue:['minimum 50%','example D/T=1.9 thresholds','maximum'],accuracyContact:'0.40 boss, 0.46 normal; synthetic',garrison:'50% posts',repair:'full, 15% suit, no suit; repeated hits no recharge/repair',price:'base prices unchanged, late rank premiums; not implemented',difficulty:'fixed per-level factors, scale every base species and protection proportionally; boss overrides apply separately, not double scaled'},checks,configs,prices,allGuns,trajectories:result,feedbackRuns,adaptiveRuns};
const dir=path.join(root,'description/balance');fs.writeFileSync(path.join(dir,'STAGE214_PHASE_B_CALIBRATION.json'),JSON.stringify(out,null,2)+'\n');
const csv=['level;max_credits;minimum;damage_allowance;time_seconds;robot_hp_factor;robot_damage_factor;boss_hp_factor;boss_damage_factor;balanced_floor_ttk;balanced_typical_ttk;balanced_max_ttk;jetpack_floor_elite_hits;defensive_floor_boss_ideal_seconds'];for(const c of configs){const i=c.level-1;csv.push([c.level,c.maxCredits,Math.floor(c.maxCredits*.5),c.damageAllowance,c.timeAllowance,c.hp,c.damage,c.bossHP,c.bossDamage,...['floor','typical','max'].map(k=>result[`balanced_${k}`].levels[i].ordinaryTTK.toFixed(2)),result.jetpack_floor.levels[i].eliteHitsBare,result.defensive_floor.levels[i].bossIdealSeconds.toFixed(2)].join(';'));}fs.writeFileSync(path.join(dir,'STAGE214_PHASE_B_CALIBRATION.csv'),'\ufeff'+csv.join('\n')+'\n');
console.log(JSON.stringify({checks,tracks:Object.fromEntries(Object.entries(result).map(([k,v])=>[k,{earned:v.earned,spent:v.spent,remaining:v.remaining,finalSuit:v.levels.at(-1).suit,finalPack:v.levels.at(-1).pack,finalDps:Math.round(v.levels.at(-1).dps),minEliteHits:Math.min(...v.levels.map(x=>x.eliteHitsBare)),maxBossSec:Math.round(Math.max(...v.levels.map(x=>x.bossIdealSeconds)))}])),milestones:[1,5,20,40,60,80,95,100].map(n=>({config:configs[n-1],floor:result.balanced_floor.levels[n-1].ordinaryTTK,typical:result.balanced_typical.levels[n-1].ordinaryTTK,max:result.balanced_max.levels[n-1].ordinaryTTK})),allGuns},null,2));
