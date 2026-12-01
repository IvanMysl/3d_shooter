'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path');
const R=path.resolve(__dirname,'..'),src=f=>fs.readFileSync(path.join(R,'src',f),'utf8');
const c={Math,Number,Array,console,clamp:(x,a,b)=>Math.max(a,Math.min(b,x)),hypot:Math.hypot,
 game:{t:0},ceilingHeight:()=>18,enemyBodyRadius:()=>.24,enemyBodyHeight:()=>1.5,
 worldTerrainFootprint:()=>0,worldDeckHeadBarrier:()=>null,worldSolidHeadBarrier:()=>null,
 worldLowestContact:()=>null,worldDeckFeetBarrier:()=>null,worldSolidFeetBarrier:()=>null,
 worldHighestContact:()=>null,worldActorBlockers:()=>[],worldActorVerticalLimit:(_x,_z,_old,next)=>next,
 worldSolidBodyCollision:()=>false,enemyHeading:(e,p)=>({dx:p.x>e.x?1:-1,dz:0}),
 enemyMove:(e,x,z)=>{e.x+=x;e.z+=z;},enemyCombatClear:()=>true,
 enemyFire:(e,p)=>{e.shots=(e.shots||0)+1;e.lastPattern=p;}};
vm.createContext(c);
const raw=src('12-arsenal-and-game.js'),fn='function enemyBehaviorRole(type){return ENDEMIC_GROUND[type]?.role||type;}';
vm.runInContext(raw.slice(raw.indexOf('const enemies='),raw.indexOf(fn)+fn.length),c);
const ai=src('18-ai-and-abilities.js');
vm.runInContext(ai.slice(ai.indexOf('function updateFlyingRobot('),ai.indexOf('// Stage140:')),c);
const types=vm.runInContext('Object.keys(ENDEMIC_AIR)',c),profiles=vm.runInContext('ENDEMIC_AIR',c);
let checks=0;
function check(x,m){assert.ok(x,m);checks++;}
for(const targetY of [0,6,12,14.5])for(const type of types){
 const spec=profiles[type],e={type,airborne:true,x:3,z:10,feetY:.15,
  speed:spec.speed,range:spec.range,radius:spec.radius,attack:0,id:checks+1,
  orbit:1,stun:0,airLiftBlocked:0,shots:0};
 const p={x:9,z:10,feetY:targetY};
 let maxY=e.feetY;
 for(let i=0;i<140;i++){
  c.game.t+=.05;e.attack-=.05;c.updateFlyingRobot(e,p,.05);
  maxY=Math.max(maxY,e.feetY);
  check(Number.isFinite(e.x)&&Number.isFinite(e.feetY),'finite flight '+type);
  check(e.feetY>=.12&&e.feetY+1.5<=18,'vertical room collision '+type);
 }
 check(e.shots>=1,'does not fire at player altitude '+targetY+' '+type);
 check(maxY>=targetY-.65 || maxY>=16.20,'cannot follow height '+targetY+' '+type);
}
console.log(JSON.stringify({stage:163,checks,types:types.length,heightTargets:[0,6,12,14.5]}));
