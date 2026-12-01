'use strict';
// Stage175 public, inspectable per-level per-robot balance. Every value is
// evaluated from the shipped formulas in src/ (no editorial spreadsheet data).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ROOT=path.resolve(__dirname,'..'),src=n=>fs.readFileSync(path.join(ROOT,'src',n),'utf8');
const {rows}=require('./balance_audit.cjs');
const ctx={Math,Number,Array,Map,Set,console,
 clamp:(v,a,b)=>Math.min(b,Math.max(a,v)),save:{perms:Array(12).fill(0),weaponMods:{},bodyArmor:{owned:{},equipped:-1}},spawnX:5,spawnZ:5};
vm.createContext(ctx);
vm.runInContext('const DASH_DISTANCE_BASE=2.52,DASH_UPGRADE_STEP=.30,CAMPAIGN_MAX_LEVEL=100,PERM_MAX_LEVEL=40;',ctx);
const a=src('12-arsenal-and-game.js');
vm.runInContext(a.slice(0,a.indexOf('function newPlayer(')),ctx);
vm.runInContext(src('12a-loadout-economy.js'),ctx);
const sp=src('13-enemy-navigation-spawn.js');
vm.runInContext(sp.slice(sp.indexOf('function stage163EnemyPool('),sp.indexOf('function enemyTypeForCeiling(')),ctx);
vm.runInContext(sp.slice(sp.indexOf('function campaignEnemyDamageMultiplier('),sp.indexOf('function spawnEnemy(')),ctx);
const menu=src('22-menus-and-upgrades.js');
vm.runInContext(menu.slice(menu.indexOf('const PERM_PRICE_BASE='),menu.indexOf('function weaponShopHTML(')),ctx);
const calc=s=>vm.runInContext(s,ctx),enemies=calc('enemies'),suits=calc('BODY_ARMOR_CATALOG'),guns=calc('weapons');
const high=new Set(JSON.parse(fs.readFileSync(path.join(ROOT,'description/audits/NEON_RIFT_3D_STAGE140_CEILING_AUDIT.json'),'utf8')).high_levels);
const esc=v=>String(v).replace(/;/g,',').replace(/[\r\n]/g,' ');
const columns=['Уровень','Боссовый уровень','Робот — ключ','Название','Роль','Летающий','В обычном пуле карты',
 'Базовый урон','Множитель уровня','Урон обычного попадания','Урон элитного попадания (×1.28)',
 'Урон охотничьего командира (×1.28×1.35)','Кредиты до уровня (гарантированно)',
 'Кредиты за первое прохождение без трофеев','Рекомендуемый костюм'];
const lines=[columns.join(';')];let count=0;
for(let level=1;level<=100;level++){
 const row=rows[level-1],pool=new Set(calc(`stage163EnemyPool(${level},${high.has(level)})`));
 const armor=calc(`recommendedArmorId(${level})`);
 for(const [type,p] of Object.entries(enemies)){
  const mult=calc(`campaignEnemyDamageMultiplier('${type}',${level},false)`),hit=p.damage*mult;
  const cell=[level,Number(level%5===0),type,p.name,p.role||type,Number(!!p.airborne||['drone','skyhunter','skyguard','stormray'].includes(type)),
   Number(pool.has(type)),p.damage,mult.toFixed(7),hit.toFixed(4),(hit*1.28).toFixed(4),
   (hit*1.28*1.35).toFixed(4),row.availableBefore,row.guaranteed-row.availableBefore,armor+1];
  lines.push(cell.map(esc).join(';'));count++;
 }
 if(level%5===0){
  const raw=(17+level*1.2)*calc(`campaignEnemyDamageMultiplier('boss',${level},true)`);
  lines.push([level,1,'boss','Обычный наземный босс','boss',0,0,17+level*1.2,
   calc(`campaignEnemyDamageMultiplier('boss',${level},true)`).toFixed(7),raw.toFixed(4),
   (raw*1.28).toFixed(4),0,row.availableBefore,row.guaranteed-row.availableBefore,armor+1].join(';'));count++;
 }
}
// Sector100 flagship and two lieutenants have authored overrides and should
// never be presented as the generic boss template's damage.
for(const [key,name,damage] of [['megaBoss','Левиафан (авторская атака)',48],['megaMinion','Наземный помощник финала',44]]){
 const r=rows[99];lines.push([100,1,key,name,'special',Number(key==='megaBoss'),0,damage,1,damage,damage,0,r.availableBefore,r.guaranteed-r.availableBefore,16].join(';'));count++;
}
fs.writeFileSync(path.join(ROOT,'description/balance/STAGE175_DAMAGE_ALL_100_LEVELS.csv'),'\ufeff'+lines.join('\n')+'\n','utf8');
const gunBases=calc('GUN_RESEARCH_BASE_PRICE'),jetpacks=calc('JETPACK_CATALOG');
const permBases=calc('PERM_PRICE_BASE');
const payload={build:175,source:'calculated from actual game src/ and tools/balance_audit.cjs',
 levels:100,distinctEnemyTypes:Object.keys(enemies).length,records:count,
 verifiedNoDropFirstClearCredits:rows.at(-1).guaranteed,
 allSuitPrices:suits.map((s,i)=>({tier:i+1,name:s.name,price:s.price})),
 gunResearchBases:guns.map((g,i)=>({id:i,name:g.name,priceBase:gunBases[i]})),
 permanentFirstRank:permBases.map((price,i)=>({index:i,price})),
 jetpacks:jetpacks.map((j,i)=>({index:i,price:j.price})),
 phaseWeaponPrice:calc('PHASE_WEAPON_PRICE'),
 milestones:[1,5,10,20,30,40,50,60,70,80,90,98,100].map(n=>({level:n,creditsBefore:rows[n-1].availableBefore,
 guaranteedAfter:rows[n-1].guaranteed,recommendedSuit:calc(`recommendedArmorId(${n})`)+1,
 plans:Object.fromEntries(Object.entries(rows[n-1].plans).map(([name,plan])=>[name,{totalCost:plan.cost.total,
 buffer:rows[n-1].availableBefore-plan.cost.total,bossWorstHits:plan.bossHits,
 bossIdealSeconds:plan.bossSec}]))}))};
fs.writeFileSync(path.join(ROOT,'description/balance/STAGE175_BALANCE_DATA.json'),JSON.stringify(payload,null,2)+'\n','utf8');
console.log('STAGE175 TABLE',count,'rows,',Object.keys(enemies).length,'enemy types, 100 levels, budget',payload.verifiedNoDropFirstClearCredits);
