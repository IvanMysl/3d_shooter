// Persistent armory: each gun has its own 20-level research paths.
// Penetration is the unmitigated fraction of damage, NOT railgun target count.
const WEAPON_MAX_LEVEL=20;
const PHASE_WEAPON_INDEX=10,PHASE_WEAPON_PRICE=420,PHASE_SPEED_GROWTH=1.04;
function phaseWeaponAvailable(){return !!save.phaseWeaponOwned||!!(typeof mpMatch!=='undefined'&&mpMatch?.active);}
// Stage 22 balance constants: all shop, tooltip and combat formulas below use
// the same values. Percent reductions for precision/rate are multiplicative;
// penetration adds percentage POINTS, never 'percent of a percent'.
const ECONOMY_BALANCE={
 gunPower:1.055,gunPenetrationPoints:.018,railgunPenetrationPoints:.0135,
 gunRate:.978,gunRateHeat:.975,
 gunCooling:.974,gunPrecision:.968,gunBlast:.032,gunFreeze:.06,
 armorDurabilityPerLevel:.08,legacyArmorStep:.0045,
 armorUpgradeBase:18,armorUpgradePriceShare:.005
};
// Campaign-only jetpack equipment. PvP deliberately keeps its equal baseline
// equipment/flight system and does not inherit single-player purchases.
const JETPACK_CATALOG=[
 {name:'Реактивный ранец',price:2400,drain:9.6,acceleration:22.5,maxRise:6.0,
  detail:'Удерживай Space / ТЯГА. Плавное ускорение вверх; падение не останавливается мгновенно.'},
 {name:'Улучшенный реактивный ранец',price:4200,drain:3.2,acceleration:31.25,maxRise:8.8,
  detail:'Более сильная тяга. Клавиша H / ПАРЕНИЕ удерживает медленное снижение после разгона.'},
 {name:'Гравитационный ранец',price:6000,drain:16/15,acceleration:0,maxRise:0,
  detail:'Творческий полёт: V / двойной Space или кнопка ПОЛЁТ; Space вверх, Shift вниз.'}
];
const JETPACK_RESTART_FUEL=18;
function jetpackEquipped(){const v=save.jetpacks?.equipped;return Number.isInteger(v)&&v>=0&&v<JETPACK_CATALOG.length&&save.jetpacks.owned?.[v]===true?v:-1;}
function equipJetpack(id){
 if(!Number.isInteger(id)||id<0||!save.jetpacks?.owned?.[id])return false;
 save.jetpacks.equipped=id;save.bodyArmor.equipped=-1;return true;
}
function equippedFlightKind(){return jetpackEquipped();}
const FLIGHT_MOD_MAX_LEVEL=20;
const FLIGHT_HORIZONTAL_GROWTH=1.05,FLIGHT_VERTICAL_GROWTH=1.05;
const GUN_PATHS=[
 ['power','penetration','cooling'],       // carbine
 ['power','penetration','precision'],     // shotgun
 ['power','penetration','rate'],          // railgun
 ['power','penetration','cooling'],       // machine gun
 ['power','penetration','blast'],         // rocket launcher
 ['power','penetration','rate'],          // vector SMG
 ['power','penetration','precision'],     // triad
 ['power','penetration','blast'],         // ion launcher
 ['power','penetration','blast'],         // grenade launcher
 ['power','penetration','freeze'],        // cryo beam
 ['velocity']                          // phase orb: speed = travel reach, no damage
];
const GUN_PATH_LABELS={
 power:['Ударный модуль','Урон ×1,055 за уровень (+5,5% к предыдущему)'],
 penetration:['Пробиваемость','Доля урона, обходящая броню: +1,8 п.п. за LVL; рельсотрон +1,35 п.п. (потолок 94%)'],
 cooling:['Термостабилизатор','Нагрев ×0,974 за уровень (−2,6%)'],
 precision:['Стабилизация','Разброс ×0,968 за уровень (−3,2%)'],
 rate:['Механизм перезарядки','Интервал между залпами ×0,978 (−2,2%); нагрев −2,5% за LVL — проверено при перегреве'],
 blast:['Радиус взрыва','Радиус ×1,032 за уровень (+3,2% к предыдущему)'],
 freeze:['Криоконтур','Заморозка ×1,06 за уровень (+6% к предыдущему)'],
 velocity:['Фазовый ускоритель','Начальная скорость зелёной сферы ×1,04 за уровень (+4%); полёт по дуге, дальше точка телепортации']
};
const GUN_BASE_PENETRATION=[.20,.13,.67,.16,.27,.12,.26,.43,.24,.38,0];
// A gun's research price depends on combat role, not its arbitrary position
// in the inventory. Close-range and control weapons should not cost twice as
// much as stronger long-range weapons solely because their index is larger.
const GUN_RESEARCH_BASE_PRICE=[39,49,60,60,68,51,65,73,77,56,128];
function normalizeLoadoutSave(){
 const raw=save.jetpacks;
 const owned=Array.from({length:JETPACK_CATALOG.length},(_,i)=>raw?.owned?.[i]===true);
 const selected=Number(raw?.equipped);
 save.jetpacks={owned,equipped:Number.isInteger(selected)&&selected>=0&&selected<owned.length&&owned[selected]?selected:-1};
 save.phaseWeaponOwned=save.phaseWeaponOwned===true;
 if(!save.weaponMods||typeof save.weaponMods!=='object'||Array.isArray(save.weaponMods))save.weaponMods={};
 for(let i=0;i<weapons.length;i++){
  const entry=save.weaponMods[i];
  if(!entry||typeof entry!=='object'||Array.isArray(entry)){save.weaponMods[i]={};continue;}
  const clean={};for(const path of GUN_PATHS[i])clean[path]=clamp(Math.floor(Number(entry[path])||0),0,WEAPON_MAX_LEVEL);
  save.weaponMods[i]=clean;
 }
 const old=save.bodyArmor;
 if(!old||typeof old!=='object'||Array.isArray(old))save.bodyArmor={owned:{},equipped:-1};
 if(!save.bodyArmor.owned||typeof save.bodyArmor.owned!=='object'||Array.isArray(save.bodyArmor.owned))save.bodyArmor.owned={};
 for(const key of Object.keys(save.bodyArmor.owned)){
  const id=Number(key);
  if(!Number.isInteger(id)||id<0||id>=BODY_ARMOR_CATALOG.length)delete save.bodyArmor.owned[key];
  else save.bodyArmor.owned[key]=clamp(Math.floor(Number(save.bodyArmor.owned[key])||0),0,20);
 }
 let equipped=Number(save.bodyArmor.equipped);
 if(!Number.isInteger(equipped)||!(equipped in save.bodyArmor.owned))equipped=-1;
 save.bodyArmor.equipped=equipped;
 if(save.jetpacks.equipped>=0)save.bodyArmor.equipped=-1;
 if(!save.bodyArmor.flightMods||typeof save.bodyArmor.flightMods!=='object'||Array.isArray(save.bodyArmor.flightMods))save.bodyArmor.flightMods={};
 for(const key of Object.keys(save.bodyArmor.flightMods)){
  const id=Number(key),entry=save.bodyArmor.flightMods[key];
  if(!Number.isInteger(id)||id<0||id>=BODY_ARMOR_CATALOG.length||!Object.prototype.hasOwnProperty.call(save.bodyArmor.owned,id)){
   delete save.bodyArmor.flightMods[key];continue;
  }
  save.bodyArmor.flightMods[key]={horizontal:clamp(Math.floor(Number(entry?.horizontal)||0),0,FLIGHT_MOD_MAX_LEVEL),vertical:clamp(Math.floor(Number(entry?.vertical)||0),0,FLIGHT_MOD_MAX_LEVEL)};
 }
}
function gunPathLevel(index,path){return clamp(Math.floor(Number(save.weaponMods?.[index]?.[path])||0),0,WEAPON_MAX_LEVEL);}
function gunPrice(index,path){
 const lv=gunPathLevel(index,path),factor=path==='power'?1.30:path==='penetration'?1.20:path==='blast'?1.16:1;
 return stage214Premium(Math.round(GUN_RESEARCH_BASE_PRICE[index]*factor*(1+lv*.22+lv*lv*.022)),lv,8,19,.40);
}
function combatWeapon(index){
 const b=weapons[index],up=id=>gunPathLevel(index,id),w={...b};
 w.damage=b.phase?0:b.damage*Math.pow(ECONOMY_BALANCE.gunPower,up('power'));
 if(b.phase)w.speed=b.speed*Math.pow(PHASE_SPEED_GROWTH,up('velocity'));
 // All 20 research ranks must improve the stat. Railgun starts at 67%:
 // 1.8 pp/level would hit the 94% cap at rank 15, wasting five purchases.
 const penetrationStep=index===2?ECONOMY_BALANCE.railgunPenetrationPoints:ECONOMY_BALANCE.gunPenetrationPoints;
 w.penetration=clamp(GUN_BASE_PENETRATION[index]+penetrationStep*up('penetration'),0,.94);
 w.rate=b.rate*Math.pow(ECONOMY_BALANCE.gunRate,up('rate'));
 // Railgun and SMG are heat-limited. A pure firing-interval upgrade would
 // produce ZERO long-run DPS there; the mechanism also improves heat recovery
 // efficiency by lowering heat per shot (1.4% per research rank).
 w.heat=b.heat*Math.pow(ECONOMY_BALANCE.gunCooling,up('cooling'))*
  Math.pow(ECONOMY_BALANCE.gunRateHeat,up('rate'));
 w.spread=b.spread*Math.pow(ECONOMY_BALANCE.gunPrecision,up('precision'));
 if(b.blast)w.blast=b.blast*Math.pow(1+ECONOMY_BALANCE.gunBlast,up('blast'));
 if(b.freeze)w.freeze=b.freeze*Math.pow(1+ECONOMY_BALANCE.gunFreeze,up('freeze'));
 return w;
}
// Weapon-specific operational descriptions shown alongside numeric stats.
// These deliberately describe the actual combat code, not imagined effects.
const GUN_TACTICS=[
 'Карабин: точные одиночные импульсы, дальний бой и стабильный нагрев.',
 'Дробовик: 9 отдельных дробин за спуск; вблизи суммарный урон выше.',
 'Рельсотрон: прямой луч без разброса проходит до четырёх роботов; сильный обход защиты.',
 'Пулемёт: долгий непрерывный огонь, постепенный перегрев.',
 'Ракетница: прямолинейный снаряд; прямое попадание и взрыв по площади.',
 'Вектор: короткая дистанция, минимальный интервал и высокий разброс.',
 'Триада: три быстрых выстрела в очереди, хороший средний и дальний бой.',
 'Ионный излучатель: быстрый заряд с небольшим взрывом и электрошоком роботов.',
 'Гром: тяжёлая граната летит по дуге и создаёт самый широкий базовый взрыв.',
 'Крио-луч: быстрый точный выстрел, временно обездвиживающий роботов.',
 'Фазовая сфера: зелёный шар по баллистической дуге, нулевой урон; при контакте мгновенный перенос в физически свободную точку рядом с поверхностью. Без опоры игрок падает.'
];
function gunNumericStats(index){
 const w=combatWeapon(index);
 const parts=[w.phase?'Без урона · телепортация':`Урон ${Math.round(w.damage*10)/10}${w.shots>1?' × '+w.shots+' дробин':''}`,
  `Дальность ${w.range} м`,`Задержка ${w.rate.toFixed(3)} с`,
  `Нагрев ${w.heat.toFixed(1)}`,`Пробиваемость ${Math.round(w.penetration*100)}%`];
 if(w.spread)parts.push(`Разброс ${(w.spread*180/Math.PI).toFixed(2)}°`);
 if(w.blast)parts.push(`Взрыв ${w.blast.toFixed(2)} м`);
 if(w.speed)parts.push(`Скорость ${w.speed.toFixed(1)} м/с`);
 if(w.freeze)parts.push(`Заморозка ${w.freeze.toFixed(2)} с`);
 if(w.ionStun)parts.push(`Электрошок ${w.ionStun.toFixed(2)} с`);
 if(w.burst)parts.push(`Очередь ${w.burst} × ${w.burstGap.toFixed(3)} с`);
 if(w.pierce)parts.push(`До ${w.pierce} целей`);
 return parts.join(' · ');
}
// Sixteen purchasable physical suits; these are SEPARATE from the rechargeable
// energy barrier. None is available to a new player until purchased.
const BODY_ARMOR_CATALOG=[
 {name:'Патрульный жилет',price:45,durability:65,reduction:.13,color:[.23,.43,.51]},
 {name:'Усиленный композит',price:150,durability:90,reduction:.19,color:[.28,.47,.59]},
 {name:'Керамический дозор',price:290,durability:125,reduction:.25,color:[.57,.64,.66]},
 {name:'Титановый каркас',price:510,durability:165,reduction:.32,color:[.43,.57,.65]},
 {name:'Вольфрамовый бастион',price:820,durability:210,reduction:.38,color:[.30,.39,.44]},
 {name:'Экзопанцирь «Атлас»',price:1230,durability:260,reduction:.45,color:[.57,.53,.42]},
 {name:'Гравитон-X',price:1800,durability:315,reduction:.51,color:[.39,.53,.78]},
 {name:'Фазовая мантия',price:2750,durability:375,reduction:.57,color:[.62,.41,.82]},
 {name:'Адамантовый корпус',price:4100,durability:455,reduction:.64,color:[.67,.73,.79]},
 {name:'Вакуумный бастион',price:5900,durability:535,reduction:.70,color:[.31,.39,.64]},
 {name:'Архонтов панцирь',price:8500,durability:655,reduction:.76,color:[.94,.70,.31]},
 {name:'Сингулярный экзокостюм',price:12500,durability:840,reduction:.81,color:[.43,.94,.92]},
 // Endgame plating trades high upfront cost for a stronger reduction AND a
 // lower durability cost per absorbed hit. Near-100% reduction is real, but
 // the suit still wears down and must be repaired by sector transitions.
 {name:'Квантовый рубеж',price:17300,durability:1250,reduction:.915,armorStep:.00275,maxReduction:.970,wear:.72,color:[.33,.58,.88]},
 {name:'Сфера нулевого импульса',price:24500,durability:2100,reduction:.955,armorStep:.00190,maxReduction:.993,wear:.35,color:[.65,.43,.95]},
 {name:'Оболочка горизонта',price:34000,durability:3600,reduction:.994,armorStep:.00020,maxReduction:.998,wear:.50,color:[.88,.52,.72]},
 // Compounding 8% durability on the previous tier made its maxed version
 // outperform this more expensive base tier in both lifetime and reduction.
 // A lighter wear coefficient preserves a real, non-dominated final choice.
 {name:'Сингулярность Ω',price:49000,durability:5600,reduction:.9945,armorStep:.00025,maxReduction:.9995,wear:.16,color:[.97,.88,.50]}
];
function armorProgress(id,level=0){
 const b=BODY_ARMOR_CATALOG[id],lv=clamp(Number(level)||0,0,20);
 // Keep fractional durability internally: +8% must be mathematically exact
 // even for a 65-point starter suit (65 × 1.08 = 70.2, not 70).
 return{maxDurability:b.durability*Math.pow(1+ECONOMY_BALANCE.armorDurabilityPerLevel,lv),
  reduction:Math.min(b.maxReduction??.90,b.reduction+(b.armorStep??ECONOMY_BALANCE.legacyArmorStep)*lv),
  wear:b.wear??1.12};
}
function flightResearchLevel(id,axis){return clamp(Math.floor(Number(save.bodyArmor?.flightMods?.[id]?.[axis])||0),0,FLIGHT_MOD_MAX_LEVEL);}
function flightResearchPrice(id,axis){
 const lv=flightResearchLevel(id,axis),base=BODY_ARMOR_CATALOG[id];
 return Math.round((43+Math.sqrt(base.price)*3.2)*(1+lv*.18+lv*lv*.017));
}
function flightSpeedMultiplier(axis,level=flightResearchLevel(save.bodyArmor?.equipped,axis)){
 return Math.pow(axis==='vertical'?FLIGHT_VERTICAL_GROWTH:FLIGHT_HORIZONTAL_GROWTH,level);
}
function equippedArmorStats(){
 const id=save.bodyArmor?.equipped;
 if(!Number.isInteger(id)||id<0||!BODY_ARMOR_CATALOG[id]||!Object.prototype.hasOwnProperty.call(save.bodyArmor.owned,id))return{id:-1,level:0,maxDurability:0,reduction:0,wear:1.12};
 const b=BODY_ARMOR_CATALOG[id],level=clamp(Number(save.bodyArmor.owned[id])||0,0,20);
 return{id,level,...armorProgress(id,level)};
}
// A suit from catalog tier 10+ already has flight hardware. Earlier suits
// can acquire it through ten levels of their own purchased upgrades.
// No suit means no flight, even when an old checkpoint says otherwise.
function armorGrantsFlight(suit=equippedArmorStats()){
 return suit.id>=9 || suit.id>=0&&suit.level>=10;
}
function armorUpgradePrice(id){
 const lv=save.bodyArmor?.owned?.[id]||0;
 const b=BODY_ARMOR_CATALOG[id];
 return stage214Premium(Math.round((ECONOMY_BALANCE.armorUpgradeBase+b.price*ECONOMY_BALANCE.armorUpgradePriceShare)*(1+lv*.12+lv*lv*.012)),lv,10,19,.25);
}
// A hint, not a gate: skilled players can use lighter equipment, and players
// who struggle are free to buy the next tier sooner.
function recommendedArmorId(level){
 // The hangar recommends only deliberate milestones, not EVERY intervening
 // suit. Buying 16 suits in sequence would steal the funds for gun research.
 const milestones=[[1,0],[11,3],[20,6],[40,10],[60,12],[80,14],[98,15]];
 let target=0;
 for(const [sector,id] of milestones){if(level>=sector)target=id;else break;}
 return target;
}
normalizeLoadoutSave();
