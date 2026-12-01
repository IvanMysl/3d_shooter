'use strict';
// The Stage163 vertical movement test stubs enemyFire; check actual spawned
// projectiles aim at the correct height and live long enough to reach it.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const R=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(R,'src',f),'utf8');
const c={Math,Number,Array,console,TAU:Math.PI*2,
 clamp:(v,a,b)=>Math.max(a,Math.min(v,b)),sound:()=>{},
 floorHeight:()=>0,game:{t:0,bullets:[],p:{x:12,z:0,feetY:0,slowBullets:1}}};
vm.createContext(c);
let defs=read('12-arsenal-and-game.js');
let f='function enemyBehaviorRole(type){return ENDEMIC_GROUND[type]?.role||type;}';
vm.runInContext(defs.slice(defs.indexOf('const enemies='),defs.indexOf(f)+f.length),c);
let ai=read('18-ai-and-abilities.js');
vm.runInContext(ai.slice(ai.indexOf('function enemyFire('),ai.indexOf('// Stage 8: damage')),c);
const checks={};let count=0;const ck=(v,m)=>{assert.ok(v,m);count++};
for(const type of vm.runInContext('Object.keys(ENDEMIC_AIR)',c)){
 const config=vm.runInContext('ENDEMIC_AIR['+JSON.stringify(type)+']',c);
 for(const y of [0,4,8,12,14.5])for(const horiz of [6,12]){
  c.game.bullets=[];c.game.p.x=horiz;c.game.p.z=0;c.game.p.feetY=y;
  const enemy={type,airborne:true,x:0,z:0,feetY:5,color:config.color,attackPulse:0,
    damage:config.damage,range:config.range,orbit:1};
  c.enemyFire(enemy,config.pattern);
  ck(c.game.bullets.length>0,'fires real projectiles '+type);
  const targetY=y+1.05;
  const maxAllowedError=.72;
  let nearest=Infinity,inLifetime=false;
  for(const b of c.game.bullets){
   const vx=horiz,vy=targetY-(enemy.feetY+1.1);
   const speed=Math.hypot(b.vx,b.vy,b.vz);
   const targetDistance=Math.hypot(vx,vy),t=targetDistance/speed;
   if(t<=b.life)inLifetime=true;
   const px=b.x+b.vx*t,py=b.y+b.vy*t,pz=b.z+b.vz*t;
   nearest=Math.min(nearest,Math.hypot(px-horiz,py-targetY,pz));
  }
  ck(nearest<maxAllowedError,'muzzle vector 3D aim '+type+' at '+y+' error='+nearest);
  ck(inLifetime,'projectile reaches target before expiry '+type+' '+y+' '+horiz);
 }
 checks[type]='PASS';
}
console.log(JSON.stringify({checks:count,types:checks,heights:5,distances:2}));
