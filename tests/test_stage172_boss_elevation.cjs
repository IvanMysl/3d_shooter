'use strict';
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert/strict');
const base=path.resolve(__dirname,'..');
const ai=fs.readFileSync(path.join(base,'src','18-ai-and-abilities.js'),'utf8');
const c={console,Math,Number,Array,TAU:2*Math.PI,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),
 sound:()=>{},floorHeight:()=>0,game:{t:0,bullets:[],p:{x:10,z:0,feetY:0,slowBullets:1}}};
vm.createContext(c);vm.runInContext(ai.slice(ai.indexOf('function enemyFire('),ai.indexOf('// Stage 8: damage')),c);
let checks=0;const check=(ok,msg)=>{assert.ok(ok,msg);checks++};
const near=(x,y,msg,eps=1e-7)=>check(Math.abs(x-y)<eps,`${msg}: ${x} versus ${y}`);
for(let level=5;level<=100;level+=5)for(let pattern=0;pattern<=10;pattern++)for(let ground of [0,4,10])for(let delta of [-25,-10,0,2,8,16,32])for(let horizontal of [2,7,15,18]){
 const p=c.game.p;p.x=horizontal;p.z=0;p.feetY=ground+delta;c.game.bullets=[];
 const e={x:0,z:0,feetY:ground,boss:true,megaBoss:false,airborne:false,
  damage:35,color:[1,.4,.2],attackPulse:0};
 c.enemyFire(e,pattern);
 const rise=p.feetY+1.05-(ground+1.1),raw=Math.atan2(rise,horizontal);
 const angleLimit=70*Math.PI/180;
 const radial=[1,3,5].includes(pattern),aim=radial&&Math.abs(rise)<1.35?0:Math.max(-angleLimit,Math.min(angleLimit,raw));
 const expectedPitch=aim;
 check(c.game.bullets.length===([1,10,5,12,3,8,1,2][pattern]|| (pattern===9?3:pattern===10?2:1)),`count at L${level}, p${pattern}`);
 for(const b of c.game.bullets){
  const flat=Math.hypot(b.vx,b.vz),total=Math.hypot(flat,b.vy),pitch=Math.atan2(b.vy,flat);
  near(pitch,expectedPitch,`pitch level${level} mode${pattern}`,1e-8);
  check(Math.abs(pitch)<=angleLimit+1e-8,'max pitch 70deg');
  check([b.vx,b.vy,b.vz,b.x,b.y,b.z,b.life,b.radius,b.damage].every(Number.isFinite),'finite');
  const expectedSpeed=2.7*(pattern===6?.56:pattern===8?1.5:pattern===3?.88:pattern===7?1.45:pattern===9?1.23:pattern===10?1.14:1);
  near(total,expectedSpeed,'normalized speed',1e-8);
  check(b.life>= (pattern===6?10:7)-1e-9 && b.life <= (radial?9:13)+1e-9,'bounded lifetime');
  if(!radial && Math.abs(raw)<=angleLimit && b.life+1e-7>=Math.hypot(horizontal,rise)/total){
   const t=horizontal/flat;near(b.y+b.vy*t,p.feetY+1.05,'reaches flight height',1e-6);
  }
 }
}
// Core mechanical isolation: old ordinary ground fire is unchanged; flyers still have full 3D aim.
for(const pattern of [0,1,2,3,4,5,6,7,8])for(const feetY of [0,8,16]){
 const p=c.game.p;p.x=8;p.feetY=feetY;c.game.bullets=[];
 const norm={x:0,z:0,feetY:0,boss:false,airborne:false,damage:12,color:[1,0,0]};
 c.enemyFire(norm,pattern);const radial=[1,3,5].includes(pattern);
 for(const b of c.game.bullets){const speed=3*(pattern===6?.56:pattern===8?1.5:pattern===3?.88:pattern===7?1.45:1);
  near(Math.hypot(b.vx,b.vz),speed,'normal robots old horizontal speed');
  if(radial)near(b.vy,0,'normal ground radial remains flat');
  else check(Math.abs(b.vy)<=speed*.60+1e-9,'normal robot old vertical clamp');
 }
 c.game.bullets=[];c.enemyFire({...norm,airborne:true,feetY:3},0);
 const b=c.game.bullets[0];const targetDiff=feetY+1.05-4.1;
 near(b.vy/Math.hypot(b.vx,b.vz),targetDiff/8,'flight enemy remains true 3D');
}
// At exactly 70+ degrees the cone is capped, including above and below.
c.game.p.x=1;c.game.p.feetY=40;c.game.bullets=[];
c.enemyFire({x:0,z:0,feetY:0,boss:true,airborne:false,damage:40,color:[1,1,1]},0);
near(Math.atan2(c.game.bullets[0].vy,Math.hypot(c.game.bullets[0].vx,c.game.bullets[0].vz))*180/Math.PI,70,'upper angle limit');
c.game.p.feetY=-40;c.game.bullets=[];
c.enemyFire({x:0,z:0,feetY:0,boss:true,airborne:false,damage:40,color:[1,1,1]},0);
near(Math.atan2(c.game.bullets[0].vy,Math.hypot(c.game.bullets[0].vx,c.game.bullets[0].vz))*180/Math.PI,-70,'lower angle limit');
console.log('STAGE172 BOSS ELEVATION',checks,'PASS');
// Full real projectile-step integration: these are not merely direction vectors.
const cast=fs.readFileSync(path.join(base,'src','14-combat-raycast.js'),'utf8');
const phys=cast.slice(cast.indexOf('function rayEllipsoid('),cast.indexOf('// Robot Foundry renders',cast.indexOf('function rayEllipsoid(')));
const gameSim={t:0,bullets:[],loot:[],particles:[],tracers:[],scorch:[],sector:95,
 p:{x:14,z:0,feetY:18,slowBullets:1,hp:100,maxhp:100}};
const sim={Math,Number,Array,TAU:2*Math.PI,
 clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),
 floorHeight:()=>0,sound:()=>{},v3:(x,y,z)=>({x,y,z}),
 sweepWorldSphere:()=>null,damagePlayer(d){gameSim.p.hp-=d;},burst:()=>{},
 advanceSharedWorldFx:()=>{},worldLootPickupClear:()=>false,game:gameSim};
vm.createContext(sim);
vm.runInContext(phys+ai.slice(ai.indexOf('function enemyFire('),ai.indexOf('// Stage 8: damage'))+
 ai.slice(ai.indexOf('function updateBullets(')),
 sim);
for(const ground of [0,7,20])for(const [dist,delta] of [[8,8],[8,14],[14,18],[15,25],[8,-6],[14,-13]]){
 // Tests real swept ellipsoid hits without obstacles; real game wall collisions
 // are checked separately below and by the existing projectile suites.
 gameSim.p.x=dist;gameSim.p.feetY=ground+delta;gameSim.p.hp=100;gameSim.bullets=[];
 sim.enemyFire({x:0,z:0,feetY:ground,boss:true,airborne:false,damage:7,color:[1,0,0]},0);
 let hits=0;
 for(let j=0;j<420 && gameSim.bullets.length && gameSim.p.hp===100;j++){
  sim.updateBullets(.04);
 }
 check(gameSim.p.hp<100,`real swept projectile must hit hovering player at ${ground}m / ${dist}m / ${delta}m`);
 // A steel wall/deck in the direct ray must block the exact same shot.
 gameSim.p.hp=100;gameSim.bullets=[];
 sim.enemyFire({x:0,z:0,feetY:ground,boss:true,airborne:false,damage:7,color:[1,0,0]},0);
 sim.sweepWorldSphere=(o,d,len)=>({t:Math.min(len*.5,.02),x:o.x+d.x*.02,y:o.y+d.y*.02,z:o.z+d.z*.02});
 for(let j=0;j<60 && gameSim.bullets.length;j++)sim.updateBullets(.04);
 check(gameSim.p.hp===100,`real world sweep shields player at ${ground}m / ${dist}m / ${delta}m`);
 sim.sweepWorldSphere=()=>null;
}
console.log('STAGE172 projectile collision & physical cover',checks,'PASS');
