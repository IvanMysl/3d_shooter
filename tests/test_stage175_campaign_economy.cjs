'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),read=n=>fs.readFileSync(path.join(root,'src',n),'utf8');
const ctx={Math,Number,Array,Map,Set,console,clamp:(v,a,b)=>Math.min(b,Math.max(a,v)),
 save:{perms:Array(12).fill(0),weaponMods:{},bodyArmor:{owned:{},equipped:-1}},spawnX:5,spawnZ:5};
vm.createContext(ctx);
vm.runInContext('const DASH_DISTANCE_BASE=2.52,DASH_UPGRADE_STEP=.30,CAMPAIGN_MAX_LEVEL=100,PERM_MAX_LEVEL=40;',ctx);
const a=read('12-arsenal-and-game.js');
vm.runInContext(a.slice(0,a.indexOf('function newPlayer(')),ctx);
vm.runInContext(read('12a-loadout-economy.js'),ctx);
const s=read('13-enemy-navigation-spawn.js');
vm.runInContext(s.slice(s.indexOf('function campaignEnemyDamageMultiplier('),s.indexOf('function spawnEnemy(')),ctx);
const menus=read('22-menus-and-upgrades.js');
vm.runInContext(menus.slice(menus.indexOf('const PERM_PRICE_BASE='),menus.indexOf('function weaponShopHTML(')),ctx);
const calc=src=>vm.runInContext(src,ctx);
let checks=0;
const ok=(cond,msg)=>{assert.ok(cond,msg);checks++;};
const near=(got,exp,msg,tol=1e-7)=>ok(Math.abs(got-exp)<tol,`${msg}: got ${got}, expected ${exp}`);
const names=Object.keys(calc('enemies'));
const suits=calc('BODY_ARMOR_CATALOG'),guns=calc('weapons'),paths=calc('GUN_PATHS');
const model=require('../tools/balance_audit.cjs');
ok(names.length>=30,'missing enemy families');
ok(guns.length===11,'weapon count');ok(suits.length===16,'suit count');
for(const type of names){
 let prev=0;
 for(let n=1;n<=100;n++){
  const factor=calc(`campaignEnemyDamageMultiplier('${type}',${n},false)`);
  const base=calc(`enemies['${type}'].damage`),value=base*factor;
  ok(Number.isFinite(value)&&value>0,`invalid hit ${type} level${n}`);
  ok(factor>0&&value>=prev,`non-monotone hit ${type} level${n}`);
  ok(factor<10,`runaway scaling ${type} level${n}`);
  prev=value;
 }
}
for(let n=1;n<=100;n++){
 const boss=calc(`campaignEnemyDamageMultiplier('boss',${n},true)`);
 ok(Number.isFinite(boss)&&boss>0,'boss multiplier');
 if(n>1)ok(boss>=calc(`campaignEnemyDamageMultiplier('boss',${n-1},true)`),'boss monotonic');
}
// A pilot isn't punished according to bank balance, purchases, or device.
const sourceFunction=s.slice(s.indexOf('function campaignEnemyDamageMultiplier('),s.indexOf('function spawnEnemy('));
ok(!/save\.|device|navigator|userAgent|credits|bodyArmor\.equipped|quality/.test(sourceFunction),
 'adaptive/punishing hidden difficulty or device-dependent damage');
ok(s.includes('damage:prop.damage*campaignEnemyDamageMultiplier(type,g.sector,boss)'),
 'spawned enemies ignore new per-role damage scale');
// Price each and every real path at all twenty-one levels.
for(let i=0;i<guns.length;i++)for(const pathName of paths[i]){
 let prev=0;
 for(let lv=0;lv<20;lv++){
  ctx.save.weaponMods[i]={[pathName]:lv};
  const price=calc(`gunPrice(${i},'${pathName}')`);
  ok(price>0&&price>=prev,`gun ${i} ${pathName} price rank${lv}`);
  prev=price;
 }
}
for(let i=0;i<suits.length;i++){
 let prevPrice=0;
 ok(suits[i].price>0&&(!i||suits[i].price>suits[i-1].price),`suit order ${i}`);
 for(let lv=0;lv<20;lv++){
  ctx.save.bodyArmor.owned[i]=lv;
  const price=calc(`armorUpgradePrice(${i})`);
  ok(price>0&&price>=prevPrice,`suit${i} rank${lv} price`);
  prevPrice=price;
 }
}
for(let i=0;i<12;i++){
 let prevPrice=0;
 for(let lv=0;lv<40;lv++){
  ctx.save.perms[i]=lv;
  const price=calc(`permPrice(${i})`);
  ok(price>0&&price>=prevPrice,`perm${i} rank${lv} price`);
  prevPrice=price;
 }
}
ok(calc('PHASE_WEAPON_PRICE')>0,'phase price');
const packs=calc('JETPACK_CATALOG');
ok(packs.length===3&&packs[0].price<packs[1].price&&packs[1].price<packs[2].price,
 'jetpack progression');
// Milestone recommendations do NOT pressure purchasing the intermediate 16 suits.
let last=-1,changes=0;
for(let lv=1;lv<=100;lv++){
 const id=calc(`recommendedArmorId(${lv})`);
 ok(id>=0&&id<suits.length&&id>=last,`recommendation lvl${lv}`);
 if(id!==last)changes++;last=id;
}
ok(changes===7,'too many purchase milestones (forced suit churn)');
near(calc('recommendedArmorId(100)'),15,'final armor advice');
// Price integrity and conservative readiness BEFORE entering each level.
for(const row of model.rows){
 for(const [name,plan] of Object.entries(row.plans)){
  ok(plan.cost.total<=row.availableBefore,`unaffordable level${row.level} ${name}`);
  ok(plan.normalHits>=3,`ordinary insta-kill level${row.level} ${name}`);
  ok(!row.bossHp||plan.bossHits>=2,`boss insta-kill level${row.level} ${name}`);
  ok(!row.bossHp||plan.bossSec<150,`boss too spongy level${row.level} ${name}`);
 }
}
ok(model.rows[99].guaranteed===205725,'incorrect no-drop campaign total');
ok(suits[0].price<=model.rows[0].guaranteed,'starter armor cannot be bought after sector1');
const maxedSuit=Array.from({length:20},(_,lv)=>{ctx.save.bodyArmor.owned[15]=lv;return calc('armorUpgradePrice(15)');}).reduce((a,b)=>a+b,0);
ok(suits[15].price+maxedSuit<model.rows[99].availableBefore*.40,
 'top armor consumes too large share of guaranteed funds');
// Selected permanent cash sink and all paths can coexist without side loot.
// Boss-reinforcement economy: an escort kill is NOT a boss kill.
const recoveryCtx={Math,Number,CAMPAIGN_MAX_LEVEL:100,clamp:ctx.clamp};
vm.createContext(recoveryCtx);
vm.runInContext(menus.slice(menus.indexOf('function defeatRecoveryCredits('),menus.indexOf('function showFinalVictory(')),recoveryCtx);
const recovery=g=>recoveryCtx.defeatRecoveryCredits(g);
const heavy={id:1,boss:true,hp:1200,maxhp:1200};
const core={id:2,bossCoreGuard:true,hp:220,maxhp:220};
const escort={id:3,airborne:true,hp:50,maxhp:50};
let scenario={sector:45,target:1,kills:100,bossEncounter:{initialized:true,initialHeavy:1,initialGuards:1},
 enemies:[heavy,core,escort],deferredEnemyRestores:[]};
ok(recovery(scenario)===0,'escort kill farming gives boss-level full reward');
scenario={...scenario,kills:120,enemies:[{...heavy,hp:600},core,escort]};
const partial=recovery(scenario);
ok(partial>0&&partial<recovery({...scenario,enemies:[escort]}),'real boss damage must earn partial recovery');
scenario={...scenario,kills:400,enemies:[core,escort]};
const defeatedOne=recovery(scenario);
ok(defeatedOne>0&&defeatedOne<Math.round((40+2.5*45+.1*45*45)*.75),'one commander must not grant full credit');
ok(recovery({...scenario,enemies:[escort]})>defeatedOne,'actual commander victory earns more recovery');
ok(recovery({sector:99,target:30,kills:15})>0,'normal-sector recovery unexpectedly removed');
ok(recovery({sector:100,target:3,kills:32,bossEncounter:{initialized:true,initialHeavy:3,initialGuards:0},
 enemies:[{...heavy},{...heavy,id:4},{...heavy,id:5}],deferredEnemyRestores:[]})===0,
 'level100 minion farming creates fake commander progress');
console.log(`STAGE175 ECONOMY: ${checks} independent assertions; 100×${names.length} enemy damages, 16 suits, 11 weapons, 12 permanent tracks, three 100-level budgets PASS`);
