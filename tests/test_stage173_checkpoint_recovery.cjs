'use strict';
// Independent VM contract for the real Stage173 physical placement/retry
// functions. The browser suite exercises the entire playable game too.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync(path.join(__dirname,'../src/20-minimap-and-checkpoint.js'),'utf8');
const part=source.slice(0,source.indexOf('function drawMinimap(){'));
assert(part.includes('function checkpointEnemyPlacement(e,exhaustive=true)'));
assert(part.includes('function retryDeferredEnemyRestores(dt)'));
let blocked=true,checks=0;
const T=(condition,label)=>{assert(condition,label);checks++;};
const ctx={Math,Number,Array,Set,Map,game:null,spawnX:7.5,spawnZ:7.5,mapSize:15,
 mapCells:Array.from({length:15},()=>Array(15).fill(0)),TAU:Math.PI*2,
 enemyBodyRadius:()=>.84,enemyCrowdRadius:()=>.84,enemyBodyHeight:()=>3.2,
 ceilingHeight:()=>42,floorHeight:()=>0,
 supportHeight:()=>0,
 enemySpawnSpaceClear:(x,z)=>!blocked&&x>=2&&x<=13&&z>=2&&z<=13,
 worldActorMovePlan:(x,z,r,y)=>({feet:y,grounded:true})};
vm.createContext(ctx);vm.runInContext(part,ctx);
for(let i=0;i<120;i++){
 const bot={id:i+1,boss:true,bossCoreCommander:true,
  hp:300+i,damage:30+i/10,feetY:0,x:3.5+(i%9),z:3.5+(i%6),
  bossSkin:i%19,maxhp:500+i,dead:false};
 const g={enemies:[],deferredEnemyRestores:[bot],deferredRestoreClock:0};
 ctx.game=g;blocked=true;
 T(ctx.checkpointEnemyPlacement(bot,true)===null,'no phantom placement '+i);
 ctx.retryDeferredEnemyRestores(3.0);
 T(g.deferredEnemyRestores.length===1&&g.enemies.length===0,'blocked remains pending '+i);
 blocked=false;
 ctx.retryDeferredEnemyRestores(3.0);
 T(g.deferredEnemyRestores.length===0&&g.enemies.length===1,'unblocked restores actor '+i);
 T(g.enemies[0]===bot&&g.enemies[0].hp===300+i,'identity and HP intact '+i);
 T(g.enemies[0].bossSkin===i%19&&g.enemies[0].damage===30+i/10,'cosmetics and combat intact '+i);
}
// Older renderers that migrate one actor at a time must not create duplicate
// bosses or erase the serialised data when the tile is still blocked.
blocked=true;
const e={id:700,boss:true,dead:false,hp:37,feetY:0,x:7.5,z:7.5};
ctx.game={enemies:[],deferredEnemyRestores:[e],deferredRestoreClock:0};
for(let i=0;i<25;i++){
 ctx.retryDeferredEnemyRestores(3.5);
 T(ctx.game.deferredEnemyRestores.length===1&&ctx.game.enemies.length===0,'no phantom '+i);
}
blocked=false;ctx.retryDeferredEnemyRestores(3.5);
T(ctx.game.enemies.length===1&&ctx.game.enemies[0]===e&&e.hp===37,'recover after long obstruction');
console.log('Stage173 checkpoint recovery VM',checks,'PASS');
