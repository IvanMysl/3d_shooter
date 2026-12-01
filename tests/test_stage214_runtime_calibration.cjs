'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),read=n=>fs.readFileSync(path.join(root,'src',n),'utf8');
const data=JSON.parse(fs.readFileSync(path.join(root,'description/balance/STAGE214_PHASE_B_CALIBRATION.json'),'utf8'));
const {stage214Reward}=require('../tools/stage214_reward_formula.cjs');
const {stage214Settlement}=require('../tools/stage214_reward_ledger.cjs');
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
const ctx={clamp,Math,Number,Array,Set,Map,save:{perms:Array(12).fill(0),weaponMods:{},bodyArmor:{owned:{},equipped:-1},jetpacks:{owned:[false,false,false],equipped:-1}}};vm.createContext(ctx);const run=s=>vm.runInContext(s,ctx);
run('const DASH_DISTANCE_BASE=2.52,DASH_UPGRADE_STEP=.30,CAMPAIGN_MAX_LEVEL=100,PERM_MAX_LEVEL=40;');
const a=read('12-arsenal-and-game.js'),m=read('22-menus-and-upgrades.js');
run(a.slice(0,a.indexOf('function newPlayer(')));run(read('12a-loadout-economy.js'));run(read('12b-campaign-rewards.js'));run(m.slice(m.indexOf('const PERM_PRICE_BASE='),m.indexOf('function weaponShopHTML(')));
let checks=0;const eq=(a,b,msg)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),b,msg);checks++;};
eq(run('STAGE214_CONFIGS'),data.configs,'exact config');
for(let i=0;i<data.prices.perm.length;i++)for(let r=0;r<40;r++){ctx.save.perms[i]=r;eq(run(`permPrice(${i})`),data.prices.perm[i][r],`perm ${i}/${r}`);}
for(let i=0;i<data.prices.gun.length;i++)for(const [p,arr] of Object.entries(data.prices.gun[i]))for(let r=0;r<arr.length;r++){ctx.save.weaponMods[i]={[p]:r};eq(run(`gunPrice(${i},${JSON.stringify(p)})`),arr[r],`gun ${i}/${p}/${r}`);}
for(let i=0;i<data.prices.armor.length;i++)for(let r=0;r<20;r++){ctx.save.bodyArmor.owned[i]=r;eq(run(`armorUpgradePrice(${i})`),data.prices.armor[i][r],`suit ${i}/${r}`);}
for(let i=0;i<data.prices.flight.length;i++)for(let r=0;r<data.prices.flight[i].length;r++){ctx.save.bodyArmor.flightMods={[i]:{horizontal:r,vertical:r}};eq(run(`flightResearchPrice(${i},'horizontal')`),data.prices.flight[i][r],`flight ${i}/${r}`);}
for(const c of data.configs){let record=null;ctx.c=c;for(let j=0;j<101;j++){const damage=c.damageAllowance*j/25,time=c.timeAllowance*(100-j)/25;ctx.event={kind:'victory',damage,time,damageKnown:j%3!==0};ctx.record=record;eq(run('stage214Reward(c,event.damage,event.time)'),stage214Reward(c,damage,time),'formula parity');const tx=stage214Settlement(c,record,ctx.event);eq(run('stage214Settlement(c,record,event)'),tx,'settlement parity');record=tx.record;}}
console.log(`Stage214 runtime calibration parity: ${checks} PASS`);
