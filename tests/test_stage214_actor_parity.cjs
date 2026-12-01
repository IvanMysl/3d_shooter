'use strict';
// Actual actor constructor; spawn geometry is stubbed, not verified here.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),read=n=>fs.readFileSync(path.join(root,'src',n),'utf8');
const p=JSON.parse(fs.readFileSync(path.join(root,'description/balance/STAGE214_ACTUAL_LEVEL_PROFILES.json'),'utf8'));
const ctx={Math,Number,Array,Map,Set,console,clamp:(v,a,b)=>Math.min(b,Math.max(a,v)),rand:(a,b)=>(a+b)/2,game:null,sectorStyle:0,ceilingHeight:()=>ctx.ceil,enemySpawnSpaceClear:()=>true,enemyBodyRadius:()=>.4,enemyCrowdRadius:()=>.4,enemyBodyHeight:()=>1.7,floorHeight:()=>0,randFloor:()=>({x:10,z:10,feetY:0}),toast:()=>{},sound:()=>{},mpMatch:null,mpMatchStarting:false};
vm.createContext(ctx);const run=s=>vm.runInContext(s,ctx);
const a=read('12-arsenal-and-game.js');run(a.slice(0,a.indexOf('function newPlayer(')));run(read('12b-campaign-rewards.js'));
const s=read('13-enemy-navigation-spawn.js');run(s.slice(s.indexOf('function enemyTypeForCeiling('),s.indexOf('// Stage173: the two ground lieutenants')));
let checks=0,actors=0,conversions=0;const near=(a,b,label)=>{assert.ok(Math.abs(a-b)<1e-7*Math.max(1,Math.abs(b)),`${label}: ${a} != ${b}`);checks++;};
for(const row of p){ctx.ceil=row.ceiling;const n=row.level;for(const type of Object.keys(row.types))for(const elite of [false,true]){
 ctx.game={sector:n,spawned:0,idCounter:0,p:{x:1,z:1},enemies:[],legacyEconomyEncounter:true};ctx.type=type;ctx.elite=elite;
 const base=run('spawnEnemy(type,false,elite)');assert.ok(base);const actualType=base.type;const b=row.types[actualType];if(actualType!==type)conversions++;
 near(base.maxhp,b.hp*(elite?2.1:1),`base hp ${n}/${type}/${elite}`);near(base.damage,b.damage*(elite?1.28:1),`base dmg ${n}/${type}/${elite}`);
 ctx.game={sector:n,spawned:0,idCounter:0,p:{x:1,z:1},enemies:[]};const actor=run('spawnEnemy(type,false,elite)');const c=run(`stage214Config(${n})`);assert.ok(actor&&actor.economyScale===1);checks++;
 for(const k of ['hp','maxhp','protection','maxProtection','damage'])near(actor[k],base[k]*(k==='damage'?c.damage:c.hp),`${n}/${type}/${elite}/${k}`);
 ctx.actor=actor;run('stage214ScaleActor(game,actor)');near(actor.maxhp,base.maxhp*c.hp,'idempotence');near(actor.damage,base.damage*c.damage,'idempotence damage');
 for(const k of ['radius','speed','range','protectionRating','score'])near(actor[k],base[k],`untouched ${k}`);
 ctx.game={sector:n,spawned:0,idCounter:0,p:{x:1,z:1},enemies:[],preview:true};const preview=run('spawnEnemy(type,false,elite)');near(preview.maxhp,base.maxhp,'preview HP');near(preview.damage,base.damage,'preview damage');actors++;
}}
for(let n=5;n<=100;n+=5){ctx.game={sector:n};ctx.actor={economyScale:1};const base=16+Math.min(22,n*.45);near(run('stage214BossWaveDamage(game,actor)'),base*run(`stage214Config(${n}).bossDamage`),'floor wave factor');ctx.game.legacyEconomyEncounter=true;near(run('stage214BossWaveDamage(game,actor)'),base,'legacy floor wave');ctx.game={sector:n,preview:true};near(run('stage214BossWaveDamage(game,actor)'),base,'preview floor wave');}
console.log(`PASS ${actors} actor scenarios, ${conversions} low-ceiling substitutions, ${checks} conditions; actual constructor, stubbed spawn geometry`);
