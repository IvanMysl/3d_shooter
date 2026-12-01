

const weapons=[
 {name:'ИМПУЛЬСНЫЙ КАРАБИН',short:'ИМПУЛЬС',icon:'⚡',damage:18,rate:.16,heat:8,range:32,shots:1,spread:.009,color:[.23,.91,1],mode:'hitscan',recoil:.32},
 {name:'ПЛАЗМЕННЫЙ ДРОБОВИК',short:'ДРОБОВИК',icon:'✷',damage:12,rate:.72,heat:21,range:13,shots:9,spread:.105,color:[1,.67,.32],mode:'hitscan',recoil:.96},
 {name:'РЕЛЬСОВЫЙ УСКОРИТЕЛЬ',short:'РЕЛЬСОТРОН',icon:'⌁',damage:110,rate:1.25,heat:37,range:57,shots:1,spread:0,color:[.78,.55,1],mode:'hitscan',pierce:4,recoil:1.12},
 {name:'АВТО-ПУЛЕМЁТ',short:'ШТОРМ',icon:'⟁',damage:11,rate:.077,heat:4.4,range:28,shots:1,spread:.037,color:[1,.82,.36],mode:'hitscan',recoil:.19},
 {name:'РАКЕТНАЯ УСТАНОВКА',short:'РАКЕТЫ',icon:'◈',damage:88,rate:1.10,heat:27,range:44,shots:1,spread:.009,color:[1,.42,.17],mode:'projectile',speed:17,blast:3.4,recoil:.95},
 {name:'ВЕКТОР · ПИСТОЛЕТ-ПУЛЕМЁТ',short:'ВЕКТОР',icon:'⇶',damage:12,rate:.058,heat:3.0,range:23,shots:1,spread:.056,color:[.27,1,.73],mode:'hitscan',recoil:.16},
 {name:'ТРИАДА · ШТУРМОВАЯ ВИНТОВКА',short:'ТРИАДА',icon:'≋',damage:24,rate:.52,heat:22,range:39,shots:1,spread:.016,color:[.58,1,.32],mode:'hitscan',burst:3,burstGap:.085,recoil:.38},
 {name:'ИОННЫЙ ИЗЛУЧАТЕЛЬ',short:'ИОННЫЙ',icon:'✦',damage:42,rate:.37,heat:16,range:40,shots:1,spread:.014,color:[.25,.75,1],mode:'projectile',speed:24,blast:1.15,ionStun:.75,recoil:.39},
 {name:'ГРОМ · ГРАНАТОМЁТ',short:'ГРОМ',icon:'⬡',damage:105,rate:1.35,heat:33,range:38,shots:1,spread:.022,color:[1,.58,.19],mode:'projectile',speed:12.3,blast:4.1,gravity:3.5,recoil:1.08},
 {name:'КРИО-ЛУЧ',short:'КРИО',icon:'❄',damage:34,rate:.23,heat:11,range:25,shots:1,spread:.007,color:[.55,.96,1],mode:'hitscan',freeze:1.45,recoil:.19},
 // Premium mobility weapon: a non-damaging ballistic green sphere.
 {name:'ФАЗОВАЯ СФЕРА',short:'ФАЗА',icon:'◉',damage:0,rate:2.50,heat:29,range:125,shots:1,spread:0,color:[.21,1,.43],mode:'projectile',speed:13.2,gravity:12.8,phase:true,recoil:.37}
];
const enemies={scout:{name:'СКАРАБЕЙ',hp:43,speed:1.38,damage:7,range:1.2,color:[.5,1,.88],radius:.42,score:45},shooter:{name:'ТУРЕЛЬ',hp:75,speed:.64,damage:9,range:11,color:[.92,.37,.95],radius:.52,score:85},brute:{name:'КОЛОСС',hp:165,speed:.55,damage:17,range:1.4,color:[1,.52,.3],radius:.69,score:180},sniper:{name:'ПРИЗРАК',hp:70,speed:.92,damage:21,range:17,color:[1,.24,.48],radius:.47,score:140},charger:{name:'ТОРНАДО',hp:78,speed:1.73,damage:11,range:1.35,color:[.95,.81,.29],radius:.47,score:90},medic:{name:'РЕГЕНЕРАТОР',hp:85,speed:.79,damage:7,range:9,color:[.34,1,.52],radius:.5,score:140},warden:{name:'СТРАЖ БАРЬЕРА',hp:175,speed:.58,damage:11,range:9,color:[.27,.67,1],radius:.68,score:230},artillery:{name:'АРТИЛЛЕРИСТ',hp:125,speed:.55,damage:16,range:12,color:[1,.53,.23],radius:.61,score:190},raider:{name:'КВАНТОВЫЙ РЕЙДЕР',hp:100,speed:1.48,damage:12,range:1.5,color:[.75,.31,1],radius:.53,score:175},drone:{name:'НЕБЕСНЫЙ ПЕРЕХВАТЧИК',hp:94,speed:1.26,damage:13,range:12,color:[.30,.81,1],radius:.48,score:170},skyhunter:{name:'ФАЗОВЫЙ ОХОТНИК',hp:125,speed:1.47,damage:16,range:14,color:[.80,.38,1],radius:.55,score:230},skyguard:{name:'НЕБЕСНЫЙ СТРАЖ',hp:220,speed:.91,damage:22,range:16,color:[1,.54,.26],radius:.70,score:365},stormray:{name:'ГРОЗОВОЙ СКАТ',hp:150,speed:1.77,damage:19,range:17,color:[.31,1,.79],radius:.59,score:290}};
// Stage163: ten geographical ground endemics plus eight genuinely aerial
// endemic families. Their rigs are baked at startup, never regenerated in AI.
// `role` selects the established movement/attack contract; art remains unique.
const ENDEMIC_GROUND=Object.freeze({
 dockrat:{role:'scout',name:'ПАЛУБНЫЙ КЛЕЩ',hp:48,speed:1.45,damage:8,range:1.3,radius:.43,color:[.92,.71,.27],score:60},
 riveter:{role:'shooter',name:'КЛЁПАЛЬЩИК',hp:83,speed:.66,damage:10,range:11,radius:.53,color:[.30,.84,.77],score:95},
 rammer:{role:'charger',name:'ТАРАН СБОРОЧНОГО ЦЕХА',hp:96,speed:1.6,damage:12,range:1.5,radius:.50,color:[1,.48,.25],score:120},
 forgeguard:{role:'warden',name:'ЛИТЕЙНЫЙ ЧАСОВОЙ',hp:150,speed:.59,damage:12,range:10,radius:.63,color:[.99,.60,.21],score:185},
 railstalker:{role:'sniper',name:'РЕЛЬСОВЫЙ ДОЗОРНЫЙ',hp:78,speed:.94,damage:17,range:17,radius:.48,color:[.54,.80,1],score:160},
 sapper:{role:'artillery',name:'САПЁР РЕАКТОРА',hp:117,speed:.62,damage:14,range:13,radius:.59,color:[.89,.48,.28],score:190},
 bastion:{role:'brute',name:'ПАЛУБНЫЙ БАСТИОН',hp:174,speed:.57,damage:18,range:1.5,radius:.68,color:[.39,.82,1],score:215},
 vaultkeeper:{role:'warden',name:'ХРАНИТЕЛЬ ШЛЮЗА',hp:185,speed:.55,damage:14,range:11,radius:.67,color:[.59,.94,.68],score:235},
 voidrunner:{role:'raider',name:'ПРОВОДНИК ПУСТОТЫ',hp:105,speed:1.45,damage:14,range:1.6,radius:.52,color:[.81,.43,1],score:215},
 eclipseguard:{role:'sniper',name:'ЭКЛИПС-СТРАЖ',hp:123,speed:.92,damage:20,range:18,radius:.54,color:[1,.52,.77],score:270}
});
const ENDEMIC_AIR=Object.freeze({
 kestrel:{name:'КЕСТРЕЛЬ-ПЕРЕХВАТЧИК',hp:87,speed:1.38,damage:11,range:15,radius:.48,color:[.33,.94,1],score:185,offset:.65,amplitude:.36,vertical:3.6,fire:1.88,pattern:0},
 cinderwing:{name:'ЖАР-КРЫЛО',hp:141,speed:1.05,damage:13,range:17,radius:.63,color:[1,.50,.20],score:235,offset:2.1,amplitude:.48,vertical:2.6,fire:2.85,pattern:6},
 aegisfly:{name:'ЭГИДА НЕБА',hp:189,speed:.96,damage:14,range:17,radius:.66,color:[.37,.72,1],score:300,offset:1.55,amplitude:.26,vertical:2.8,fire:2.40,pattern:0},
 prismray:{name:'ПРИЗМАТИЧЕСКИЙ СКАТ',hp:100,speed:1.26,damage:17,range:19,radius:.50,color:[.75,.56,1],score:235,offset:2.35,amplitude:.18,vertical:4.1,fire:2.95,pattern:0},
 sickle:{name:'СЕРП-ОХОТНИК',hp:109,speed:1.62,damage:14,range:16,radius:.49,color:[.45,1,.68],score:255,offset:.35,amplitude:.73,vertical:5.1,fire:1.65,pattern:10},
 mantaray:{name:'МАНТА ПЕРЕГРУЗКИ',hp:183,speed:1.17,damage:15,range:17,radius:.66,color:[.33,.88,.85],score:315,offset:1.85,amplitude:.45,vertical:3.2,fire:2.55,pattern:9},
 zenith:{name:'ЗЕНИТНЫЙ СНАЙПЕР',hp:123,speed:1.35,damage:19,range:21,radius:.52,color:[.72,.84,1],score:320,offset:2.7,amplitude:.20,vertical:4.6,fire:3.05,pattern:0},
 nightjar:{name:'НОЧНОЙ ГРИФОН',hp:167,speed:1.58,damage:19,range:19,radius:.58,color:[1,.45,.78],score:360,offset:.85,amplitude:.70,vertical:4.7,fire:2.05,pattern:10}
});
const ENDEMIC_BLOCKS=Object.freeze([
 Object.freeze({range:'01–10',ground:'dockrat',air:null}),
 Object.freeze({range:'11–20',ground:'riveter',air:null}),
 Object.freeze({range:'21–30',ground:'rammer',air:'kestrel'}),
 Object.freeze({range:'31–40',ground:'forgeguard',air:'cinderwing'}),
 Object.freeze({range:'41–50',ground:'railstalker',air:'aegisfly'}),
 Object.freeze({range:'51–60',ground:'sapper',air:'prismray'}),
 Object.freeze({range:'61–70',ground:'bastion',air:'sickle'}),
 Object.freeze({range:'71–80',ground:'vaultkeeper',air:'mantaray'}),
 Object.freeze({range:'81–90',ground:'voidrunner',air:'zenith'}),
 Object.freeze({range:'91–100',ground:'eclipseguard',air:'nightjar'})
]);
for(const [type,p] of Object.entries(ENDEMIC_GROUND))enemies[type]={...p};
for(const [type,p] of Object.entries(ENDEMIC_AIR))enemies[type]={...p,airborne:true};
function endemicBlock(level){return ENDEMIC_BLOCKS[Math.max(0,Math.min(9,Math.floor((level-1)/10)))];}
function enemyBehaviorRole(type){return ENDEMIC_GROUND[type]?.role||type;}

const bossNames=['ПОЛИГОННЫЙ ЖНЕЦ','ЛЕВИАФАН РАЗЛОМА','МАТКА УЛЬЯ','ХРОНО-СТРАЖ','ПРОТОКОЛЬНЫЙ ТИТАН','АПОСТОЛ ПУСТОТЫ','РАСКОЛОТАЯ СИНГУЛЯРНОСТЬ','ВЕЧНЫЙ АРХОНТ'];
const upgrades=[{id:'damage',icon:'✹',name:'Критический резонанс',desc:'Урон всех орудий +18% к предыдущему значению.',fn:g=>g.p.damage*=1.18},{id:'health',icon:'♥',name:'Бронеконтур',desc:'Макс. прочность +30, лечение 30.',fn:g=>{g.p.maxhp+=30;g.p.hp=Math.min(g.p.maxhp,g.p.hp+30)}},{id:'rapid',icon:'ϟ',name:'Разогнанный затвор',desc:'Базовая скорострельность +15%. При перегреве эффективность ограничена охлаждением.',fn:g=>g.p.rate/=1.15},{id:'capacitor',icon:'◇',name:'Квантовая батарея',desc:'Макс. энергия +25 и восстановление +18% к предыдущему значению.',fn:g=>{g.p.maxEnergy+=25;g.p.energy=g.p.maxEnergy;g.p.regen*=1.18}},{id:'armor',icon:'⬡',name:'Композитные бронеплиты',desc:'Броня +30, защита корпуса и восстановление брони.',fn:g=>{g.p.maxArmor+=30;g.p.armor+=30;g.p.armorTier=Math.min(4,(g.p.armorTier||0)+1);g.p.armorRegen=(g.p.armorRegen||2.6)+.65;}},{id:'pierce',icon:'➳',name:'Сквозной заряд',desc:'Шанс критического попадания +7 процентных пунктов.',fn:g=>g.p.crit+=.07},{id:'cool',icon:'❄',name:'Сверхохлаждение',desc:'Нагрев оружия −20% к предыдущему значению.',fn:g=>g.p.heatMod*=.8},{id:'dash',icon:'➤',name:'Фазовый след',desc:'Энергозатраты рывка −23%, скорость +8%.',fn:g=>{g.p.dashCost*=.77;g.p.speed*=1.08}},{id:'magnet',icon:'◉',name:'Магнит материи',desc:'Радиус сбора трофеев увеличен.',fn:g=>g.p.magnet+=1.3},{id:'lifesteal',icon:'✚',name:'Вампир-наниты',desc:'Восстановление 3 HP за убийство.',fn:g=>g.p.vamp+=3},{id:'shock',icon:'✺',name:'Сверхимпульс',desc:'Импульс наносит на 40% больше урона.',fn:g=>g.p.shock*=1.4},{id:'energyshield',icon:'✧',name:'Нестабильная броня',desc:'Длительность барьера +25% к предыдущему значению.',fn:g=>g.p.shieldDuration*=1.25},{id:'bullet',icon:'☄',name:'Усиленные снаряды',desc:'Скорость пуль врагов −12% к предыдущему значению.',fn:g=>g.p.slowBullets*=.88},{id:'repair',icon:'⚕',name:'Полевой ремонт',desc:'Восстановить 60 HP немедленно.',fn:g=>g.p.hp=Math.min(g.p.maxhp,g.p.hp+60)},{id:'fieldarmor',icon:'⚒',name:'Экстренная бронеподдержка',desc:'Немедленно восстановить 35% прочности физического костюма и 25 единиц энергобарьера.',fn:g=>{const p=g.p;p.bodyArmor=Math.min(p.bodyArmorMax||0,(p.bodyArmor||0)+(p.bodyArmorMax||0)*.35);p.armor=Math.min(p.maxArmor,p.armor+25)}},{id:'crit',icon:'✦',name:'Слабые точки',desc:'Критический урон: +25 процентных пунктов к обычному урону (×1,75 → ×2,00).',fn:g=>g.p.critDamage+=.25},{id:'walk',icon:'⇶',name:'Лёгкий экзоскелет',desc:'Скорость движения +16% к предыдущему значению.',fn:g=>g.p.speed*=1.16},{id:'regen',icon:'❖',name:'Самосборка',desc:'Постепенно восстанавливает HP.',fn:g=>g.p.healRegen+=.45},{id:'fieldkit',icon:'⚒',name:'Полевой инженер',desc:'Ремонт и заряд от станций +35%, восстановление брони +20%.',fn:g=>{g.p.devicePower=(g.p.devicePower||1)*1.35;g.p.armorRegen=(g.p.armorRegen||2.6)*1.2;}},{id:'super',icon:'◎',name:'Перегрузка',desc:'Урон +12% к предыдущему значению, энергия +15.',fn:g=>{g.p.damage*=1.12;g.p.maxEnergy+=15;g.p.energy+=15}}];
// Multiplicative permanent bonuses have intentionally restrained per-rank
// percentages: 40 ranks must not create infinite energy or invincible HP.
const PERM_COMPOUND={health:1.08,damage:1.04,barrier:1.09,regen:1.04,capacity:1.04,pulseRadius:1.012,pulseDamage:1.04,repairHull:1.03,repairSuit:1.025,repairBarrier:1.02,shieldDuration:1.006};
// Purchase ranks are clamped by normalizePerms before reaching gameplay.
// Keep this pure formula independently testable by the economy audit tools.
const permanentStat=(base,multiplier,level)=>base*Math.pow(multiplier,Math.max(0,Math.floor(Number(level)||0)));
function newPlayer(){const suit=equippedArmorStats(),pack=typeof jetpackEquipped==='function'?jetpackEquipped():-1,hp=permanentStat(100,PERM_COMPOUND.health,save.perms[0]),barrier=permanentStat(30,PERM_COMPOUND.barrier,save.perms[2]),energy=permanentStat(100,PERM_COMPOUND.capacity,save.perms[4]);return{x:spawnX,z:spawnZ,yaw:1.2,pitch:0,hp,maxhp:hp,armor:barrier,maxArmor:barrier,armorTier:Math.min(4,Math.floor(save.perms[2]/2)),armorDelay:0,armorRegen:2.6,bodyArmorType:suit.id,bodyArmorMax:suit.maxDurability,bodyArmor:suit.maxDurability,bodyArmorReduction:suit.reduction,bodyArmorWear:suit.wear,energy,maxEnergy:energy,regen:permanentStat(16,PERM_COMPOUND.regen,save.perms[3]),damage:permanentStat(1,PERM_COMPOUND.damage,save.perms[1]),speed:3.05,rate:1,heatMod:1,heat:0,heatLock:0,cooldown:0,weapon:0,crit:.06,critDamage:1.75,shield:0,shieldDuration:permanentStat(3.5,PERM_COMPOUND.shieldDuration,save.perms[11]),abilityCooldowns:{dash:0,pulse:0,shield:0,heal:0},dashCost:25,dashRange:DASH_DISTANCE_BASE+save.perms[5]*DASH_UPGRADE_STEP,magnet:1.1,vamp:0,shock:1,slowBullets:1,healRegen:0,recoil:0,shotGlow:0,equipAnim:0,iframes:0,flying:false,jetpackType:pack,jetpackHover:false,jetpackLocked:false,flightUnlocked:armorGrantsFlight(suit)||pack>=0,walk:0,shots:0,aimAssist:true,devicePower:1,feetY:0,vy:0,grounded:true}}
function freshGame(){const p=newPlayer();return{state:'playing',sector:1,p,appliedPerms:[...save.perms],score:0,kills:0,target:0,spawned:0,waveDelay:0,enemies:[],bullets:[],particles:[],tracers:[],scorch:[],decals:[],impactFx:[],projectiles:[],burstQueue:[],loot:[],nodes:[],nodesDestroyed:0,t:0,sectorTime:0,portalReady:false,boss:null,upgrades:{},idCounter:0,combo:0,comboAt:0,helpTime:0,totalCredits:0,mission:null,arenaEvent:null,devices:[],robotDebris:[],finalGuardState:null,bossEncounter:null,deferredEnemyRestores:[],deferredRestoreClock:0}}
function normalizeCheckpointWeapon(p){const w=Number(p.weapon);p.weapon=Number.isInteger(w)&&w>=0&&w<weapons.length&&(w!==PHASE_WEAPON_INDEX||save.phaseWeaponOwned)?w:0;}
function startGame(resume=false,chosenStage=null){
 if(!saveBranchCurrent())return false;
 if(resume&&!checkpointShapeOK(save.checkpoint)){alert('Контрольная точка повреждена. Экспортируй резервную копию прогресса или выбери новый уровень.');return false;}

 const selected=chosenStage===null?1:Math.floor(Number(chosenStage));
 if(!resume){
   if(!developerStageAccessible(selected)){showCampaignMap();return;}
   const prior={checkpoint:save.checkpoint,lastSelected:save.campaign.lastSelected,runs:save.runs,record:save.campaign.records[selected]};
   save.checkpoint=null;save.campaign.lastSelected=selected;save.runs++;
   const rec=prior.record||{};
   save.campaign.records[selected]={...rec,attempts:(Number(rec.attempts)||0)+1};
   if(!persist()&&saveConflict&&!devMode){
    // A storage event may not have arrived yet. Keep the local recovery branch
    // intact if the conflict is discovered during the new-attempt commit.
    save.checkpoint=prior.checkpoint;save.runs=prior.runs;save.campaign.lastSelected=prior.lastSelected;
    if(prior.record===undefined)delete save.campaign.records[selected];else save.campaign.records[selected]=prior.record;
    return false;
   }
 }
 let g=freshGame(),ck=resume?save.checkpoint:null;
 if(!ck)g.sector=selected;
 legacyResumeSector=(ck?.sector>=11&&(ck?.mapSchema==='v10'||ck?.mapSchema==='v12'||ck?.mapSchema==='v14'||ck?.mapSchema==='v16'||!ck.mapSchema))?ck.sector:-1;legacyResumeDivisor=(ck?.mapSchema==='v16'?16:ck?.mapSchema==='v14'?14:(ck?.mapSchema==='v10'||!ck?.mapSchema)?10:12);
 if(ck){g.sector=clamp(Number(ck.sector)||1,1,CAMPAIGN_MAX_LEVEL);if(ck.player)Object.assign(g.p,ck.player);g.score=ck.score||0;g.kills=ck.kills||0;g.upgrades=ck.upgrades||{};}
 normalizeCheckpointWeapon(g.p);
 game=g;
$('gun').dataset.gun=String(g.p.weapon);$('gun').style.setProperty('--weapon-glow',`rgb(${weapons[g.p.weapon].color.map(v=>Math.round(v*255)).join(',')})`);enterSector(g.sector);
// The finale was a completely different geometry and one ground boss before
// Stage141. Loading that obsolete live-combat snapshot would skip the new
// three-boss encounter or resurrect coordinates inside fresh obstacles.
if(ck?.sector===100&&ck?.mapSchema!=='v34'){
 ck={...ck,live:null};
 Object.assign(g,{enemies:[],bullets:[],tracers:[],projectiles:[],burstQueue:[],
  spawned:0,target:3,waveDelay:.25,boss:null,portalReady:false,sectorTime:0});
 g.p.x=spawnX;g.p.z=spawnZ;g.p.feetY=floorHeight(spawnX,spawnZ);
 g.p.vy=0;g.p.grounded=true;g.p.flying=false;
}
// Stage162: old checkpoints on newly raised maps must not restore a drone
// inside a fresh suspended deck. Preserve earnings/equipment, restart only
// the current encounter from the original safe spawn.
if(ck&&stage162Converted(g.sector)&&ck.mapSchema!=='v35'){
 ck={...ck,live:null};g.spawned=0;g.enemies=[];g.portalReady=false;
 g.p.x=spawnX;g.p.z=spawnZ;g.p.feetY=floorHeight(spawnX,spawnZ);
 g.p.vy=0;g.p.grounded=true;g.p.flying=false;
}
if(ck?.version>=3)restoreLiveCheckpoint(ck);
 if(ck){
  // Do not turn missing or corrupt evidence into a perfect score on resume.
  const evidence=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
  const live=ck.live;
  g.rewardDamageKnown=ck.rewardSchema===1&&!!live&&live.rewardDamageKnown!==false&&evidence(live.rewardDamage);
  g.rewardTimeKnown=!!live&&live.rewardTimeKnown!==false&&evidence(live.sectorTime);
  if(!evidence(g.rewardDamage))g.rewardDamage=0;
  if(!evidence(g.sectorTime))g.sectorTime=0;
  if(ck.rewardSchema!==1&&live)g.legacyEconomyEncounter=true;
  if(!live&&ck.state==='upgrade')g.state='upgrade';
 }if(ck?.version<3&&ck?.player){Object.assign(g.p,ck.player);if(!Number.isFinite(g.p.x)||!Number.isFinite(g.p.z)||collide(g.p.x,g.p.z,.3)||worldSolidBodyCollision(g.p.x,g.p.z,.23,Number(g.p.feetY)||0,PLAYER_SOLID_HEIGHT)){g.p.x=spawnX;g.p.z=spawnZ;g.p.feetY=floorHeight(spawnX,spawnZ);g.p.vy=0;g.p.grounded=true;g.p.flying=false;}}normalizeCheckpointWeapon(g.p);$('gun').dataset.gun=String(g.p.weapon);$('gun').style.setProperty('--weapon-glow',`rgb(${weapons[g.p.weapon].color.map(v=>Math.round(v*255)).join(',')})`);g.p.jetpackType=jetpackEquipped();g.p.flightUnlocked=newPlayer().flightUnlocked;
if(g.sector===100&&g.p.jetpackType<0&&!g.p.flightUnlocked){
 g.p.finalArenaFlight=true;g.p.flightUnlocked=true;
}else g.p.finalArenaFlight=false;if(g.p.jetpackType<0||g.p.jetpackType!==ck?.player?.jetpackType){g.p.jetpackHover=false;g.p.jetpackLocked=false;}if(g.p.jetpackType>=0&&g.p.jetpackType<2)g.p.flying=false;g.p.bodyArmorWear=equippedArmorStats().wear;g.p.flying=!!g.p.flying&&g.p.flightUnlocked;refreshFlightButtons();if(g.state==='upgrade'){if(g.sector>=CAMPAIGN_MAX_LEVEL){save.checkpoint=null;persist();showFinalVictory();}else showUpgrade(g.pendingUpgrade);return;}saveRun();$('overlay').classList.add('hidden');$('hud').classList.add('show');$('bossWrap').style.display=g.boss?'block':'none';if(g.boss)$('bossTitle').textContent=g.boss.megaBoss?'КОЛОСС НЕБЕСНОГО РАЗЛОМА':bossNames[(Math.floor(g.sector/5)-1)%bossNames.length];lastFrame=performance.now();audioStart();toast('СЕКТОР '+g.sector+' · '+themes[sectorStyle%themes.length].name,2.8);updateHud(true)}
// Stage transition is a field resupply, not a reset to full equipment. Earned
// suit plates and repair stations matter, but a long run must not inevitably
// degrade into a one-hit death after a dozen otherwise successful missions.
const SECTOR_RESUPPLY={hp:.20,barrier:.28,suit:.34,postBossSuit:.12};
function enterSector(n){if(typeof closeSectorMap==='function')closeSectorMap(false);if(typeof cityNavigationLeave==='function')cityNavigationLeave();if(typeof tacticalNavigationLeave==='function')tacticalNavigationLeave();if(typeof groundChassisLeave==='function')groundChassisLeave();if(typeof campaignSceneGeometryLeave==='function')campaignSceneGeometryLeave();const g=game,previous=g.sector;g.aiNoise=null;g.mission=null;g.arenaEvent=null;g.sector=n;g.sectorTime=0;g.rewardDamage=0;g.rewardDamageKnown=true;g.rewardTimeKnown=true;g.rewardResult=null;g.legacyEconomyEncounter=false;g.pendingUpgrade=null;g.spawned=0;g.enemies=[];g.bullets=[];g.particles=[];g.tracers=[];g.scorch=[];g.decals=[];decalDirty=true;g.impactFx=[];g.nodes=[];g.nodesDestroyed=0;g.projectiles=[];g.burstQueue=[];g.loot=[];g.devices=[];g.robotDebris=[];g.portalReady=false;g.boss=null;g.deferredEnemyRestores=[];g.deferredRestoreClock=0;g.finalGuardState=n===100?{initialized:false,initialCount:0,reinforcements:0,timer:10.5}:null;g.bossEncounter=null;g.waveDelay=1.3;g.p.x=spawnX;g.p.z=spawnZ;
 if(n!==previous){
  g.p.hp=Math.min(g.p.maxhp,g.p.hp+g.p.maxhp*SECTOR_RESUPPLY.hp);
  g.p.armor=Math.min(g.p.maxArmor,g.p.armor+g.p.maxArmor*SECTOR_RESUPPLY.barrier);
  const extra=previous%5===0?SECTOR_RESUPPLY.postBossSuit:0;
  g.p.bodyArmor=Math.min(g.p.bodyArmorMax||0,(g.p.bodyArmor||0)+(g.p.bodyArmorMax||0)*(SECTOR_RESUPPLY.suit+extra));
 }else{
  // New runs already start at full health and with an intact purchased suit.
  g.p.armor=clamp(g.p.armor,0,g.p.maxArmor);
  g.p.bodyArmor=clamp(g.p.bodyArmor||0,0,g.p.bodyArmorMax||0);
 }
 g.p.energy=g.p.maxEnergy;g.p.heat=0;buildMap(n);if(typeof stageName==='function')sectorArchitecture=stageName(n);g.p.x=spawnX;g.p.z=spawnZ;g.p.feetY=floorHeight(spawnX,spawnZ);g.p.vy=0;g.p.grounded=true;g.p.flying=false;g.p.abilityCooldowns={dash:0,pulse:0,shield:0,heal:0};g.p.yaw=chooseEntranceYaw();
 g.p.finalArenaFlight=n===100&&!g.p.flightUnlocked&&g.p.jetpackType<0;
 if(g.p.finalArenaFlight)g.p.flightUnlocked=true;
 g.p.finalFlightLocked=false;g.p.blastVX=0;g.p.blastVZ=0;g.p.blastLift=0;
 refreshFlightButtons();spawnPowerNodes(n);startMission(g);if(n===100&&g.arenaEvent){g.arenaEvent.countdown=1e8;}
 initDevices(g);closeArsenal();g.target=n===100?3:n%5===0?1:Math.min(30,7+Math.floor(n*1.2));$('sectorText').textContent=String(n).padStart(2,'0')+' · '+sectorArchitecture; $('zoneText').textContent=sectorArchitecture;$('bossWrap').style.display='none';$('killText').textContent='УНИЧТОЖЕНО 0 / '+g.target;}
function chooseEntranceYaw(){
  // Face a genuine corridor instead of the nearest blank wall. This also makes
  // the entry shot look more like a new level, not a fixed grey corner.
  const desired=Math.atan2(portal.x-spawnX,portal.z-spawnZ);
  let best=desired,bestScore=-Infinity;
  for(let i=0;i<48;i++){
    let a=TAU*i/48,dx=Math.sin(a),dz=Math.cos(a),clear=0;
    for(let t=.6;t<=14;t+=.35){
      if(collide(spawnX+dx*t,spawnZ+dz*t,.23))break;
      clear=t;
    }
    let alignment=Math.cos(a-desired);
    let score=clear+alignment*.42;
    if(score>bestScore){bestScore=score;best=a;}
  }
  return best;
}
