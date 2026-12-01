#!/usr/bin/env python3
"""Actual aim, hitboxes, updateEnemies and swept movement; both HTML builds."""
import os
import browser_stage209_damage_survival as base
EXTRA=r'''
 const dodge=e=>e.aiTactic==='survival-aim-dodge'&&g.t<e.aiDodgeUntil;
 const sight=e=>{const o=v3(p.x,p.feetY+1.47,p.z),d=aimFromOperator(o);return robotRayHit(o,d,80,e);};
 const wound=(e,band=.15)=>{
  e.attack=999;if(e.boss){e.enraged=true;e.phase3=true;e.ultTimer=999;}
  hurtEnemy(e,e.maxhp*(1-band),{penetration:1,source:{kind:'shot',x:p.x,z:p.z,feetY:p.feetY,at:g.t}});
 };
 const init=(type='shooter',elite=false,band=.15)=>{
  setup();save.settings.cameraMode='first';const boss=type==='boss',air=!boss&&!!(enemies[type]?.airborne||['drone','skyhunter','skyguard','stormray'].includes(type));
  p.x=28.5;p.z=20.5;p.feetY=air?3:0;
  const e=spawn(type,boss,elite,20.5,20.5,air?3:0);wound(e,band);aim(e);return e;
 };
 if(caseName==='aim-species'){
  for(const type of [...Object.keys(enemies),'boss'])for(const elite of type==='boss'?[false]:[false,true])for(const fps of [30,60,120])for(const band of [.15,.30]){
   const e=init(type,elite,band),first=[e.x,e.z,e.feetY],stats=[e.maxhp,e.speed,e.damage,e.range],hp=e.hp;
   check(!!sight(e),'initial exact ray '+type);let firstDodge=null,off=null,combat=false,used=0;
   for(let i=0;i<fps*4;i++){
    const old=[e.x,e.z,e.feetY];tick(1/fps);
    if(dodge(e)){used++;if(firstDodge===null)firstDodge=i;}
    if(!sight(e)&&off===null)off=i;
    if(g.t>=10+3.4&&!dodge(e)&&e.aiResponseMode!=='survival')combat=true;
    check(legal(e),'physical hull '+type+' '+i);check(Math.hypot(e.x-old[0],e.z-old[1])<=e.speed/fps+1e-7,'speed cap '+type);check([e.x,e.z,e.feetY].every(Number.isFinite),'finite');
   }
   check(firstDodge===0,'first frame evade '+type+' '+fps+' '+band+' '+elite);check(off!==null,'eventually leaves fixed aim '+type);check(combat,'mandatory combat resumes '+type);
   check(Math.abs(e.hp-hp)<1e-7&&e.maxhp===stats[0]&&e.speed===stats[1]&&e.damage===stats[2]&&e.range===stats[3],'stats unchanged');
   results.push({type,elite,band,fps,firstDodge,off:off===null?null:(off+1)/fps,used,first,end:[e.x,e.z,e.feetY]});
  }
 }
 if(caseName==='gating'){
  for(const kind of ['miss','wall','node','healthy','stun','combat-window','other-robot','far-hit','camera-third','camera-second','side-blocked','no-exit','fly-vertical']){
   const e=init(kind==='fly-vertical'?'drone':'shooter',false,kind==='healthy'?.75:.15);
   if(kind==='miss')p.yaw+=.5;
   if(kind==='wall')registerWorldSolid(24,0,19,24.5,4,22);
   if(kind==='node')g.nodes.push({x:24.5,z:20.5,radius:.61,hp:100,maxhp:100,dead:false,type:0});
   if(kind==='stun')e.stun=1.5;
   if(kind==='combat-window'){e.aiSurvivalLevel=2;e.aiSurvivalUntil=g.t-1;e.aiSurvivalNext=g.t+2;}
   if(kind==='other-robot')spawn('brute',false,false,24.5,20.5,0);
   if(kind==='far-hit'){p.x=53.5;aim(e);tacticalDamageNotice(e,{kind:'shot',x:p.x,z:p.z,feetY:0,at:g.t},g.t);}
   if(kind==='camera-third'){save.settings.cameraMode='third';p.yaw=Math.atan2(e.x-p.x,e.z-p.z);p.pitch=0;}
   if(kind==='camera-second')save.settings.cameraMode='second';
   if(kind==='side-blocked'){e.orbit=-1;registerWorldSolid(18,0,21.05,23,4,21.4);}
   if(kind==='no-exit'||kind==='fly-vertical'){
    const r=enemyBodyRadius(e);const q=r+.025;
    registerWorldSolid(e.x-q-.2,0,e.z-2,e.x-q,kind==='fly-vertical'?8:4,e.z+2);
    registerWorldSolid(e.x+q,0,e.z-2,e.x+q+.2,kind==='fly-vertical'?8:4,e.z+2);
    registerWorldSolid(e.x-2,0,e.z-q-.2,e.x+2,kind==='fly-vertical'?8:4,e.z-q);
    registerWorldSolid(e.x-2,0,e.z+q,e.x+2,kind==='fly-vertical'?8:4,e.z+q+.2);
   }
   const sample=tacticalAimSample(p),before=[e.x,e.z,e.feetY];
   // direct function is only observational, so no new target memory on a miss
   const expected=['far-hit','camera-third','camera-second','side-blocked','fly-vertical'].includes(kind);
   if(expected||kind==='no-exit')check(sample?.hit.enemy===e,'exact aimed exposed '+kind);
   if(['miss','wall','node','other-robot'].includes(kind))check(sample?.hit.enemy!==e,'blocked/unaimed ray '+kind);
   tick(1/60);
   check(dodge(e)===expected,'correct dodge gate '+kind+' got '+dodge(e));
   check(legal(e),'legal after gate '+kind);
   if(kind==='side-blocked'&&expected)check(e.aiDodgeZ<before[1],'choose free side');
   results.push({kind,aim:sample?.hit.enemy.id??null,actor:e.id,dodge:dodge(e),goal:[e.aiDodgeX,e.aiDodgeZ,e.aiDodgeY],before,after:[e.x,e.z,e.feetY]});
  }
  // Two narrow lateral walls (without blocking the incoming aim) force an
  // aircraft to use its vertical escape if no usable diagonal exists.
  const e=init('drone');const r=enemyBodyRadius(e),gap=r+.025;
  registerWorldSolid(18,0,e.z-gap-.2,23,8,e.z-gap);
  registerWorldSolid(18,0,e.z+gap,23,8,e.z+gap+.2);
  const y=e.feetY;check(tacticalAimSample(p)?.hit.enemy===e,'vertical escape still exposed');tick(1/60);
  check(dodge(e)&&Math.abs(e.aiDodgeY-y)>.4,'vertical-only evade');check(Math.abs(e.feetY-y)>0&&legal(e),'vertical escape moves legally');
  results.push({kind:'vertical-only',dodge:dodge(e),y,goal:e.aiDodgeY,after:e.feetY});
 }
 if(caseName==='tracking'){
  for(const fps of [30,60,120])for(const type of ['scout','shooter','brute','sniper','drone','boss']){
   const e=init(type),hp=e.hp,counts={active:0,combat:0,changes:0};let last=null;
   for(let i=0;i<fps*9;i++){
    aim(e);const before=[e.x,e.z,e.feetY];tick(1/fps);
    if(dodge(e)){counts.active++;const goal=[e.aiDodgeX,e.aiDodgeZ,e.aiDodgeY].join(',');if(goal!==last){counts.changes++;last=goal;}}
    else if(g.t>13.3&&g.t<15.8)counts.combat++;
    check(legal(e),'tracking legal');check(Math.hypot(e.x-before[0],e.z-before[1])<=e.speed/fps+1e-7,'tracking speed');
   }
   check(counts.active>0&&counts.combat>0&&counts.changes<50,'bounded repeated tracking '+type+' '+fps);check(e.hp===hp,'no automatic heal');
   results.push({type,fps,...counts});
  }
 }
 if(caseName==='leviathan-aim'){
  startGame(false,100);dc.splashUntil=0;g=game;p=g.p;p.iframes=99999;g.waveDelay=0;save.settings.cameraMode='first';
  for(let i=0;i<60&&!g.enemies.some(e=>e.megaBoss);i++)update(1/30);
  const e=g.enemies.find(e=>e.megaBoss);check(!!e,'real finale boss');
  if(e){
   // A controlled, physically free pilot position with an open firing ray.
   // Does not change the boss or map geometry.
   let found=false;
   for(const dist of [12,17,22,28]){
    if(found)break;
    for(let k=0;k<32&&!found;k++){
     const angle=k*Math.PI/16;
     for(const dy of [0,-4,3,-8]){
      const x=e.x+Math.cos(angle)*dist,z=e.z+Math.sin(angle)*dist,y=e.feetY+dy;
      if(y<worldTerrainFootprint(x,z,.23)||y+PLAYER_SOLID_HEIGHT>ceilingHeight()||collide(x,z,.23)||worldSolidBodyCollision(x,z,.23,y,PLAYER_SOLID_HEIGHT))continue;
      Object.assign(p,{x,z,feetY:y,grounded:false,vy:0});aim(e);
      if(tacticalAimSample(p)?.hit.enemy===e){found=true;break;}
     }
    }
   }
   check(found,'exposed pilot position on real finale');
   if(found){
    wound(e);const before=[e.x,e.z,e.feetY],hp=e.hp;let used=0,first=null,off=null,normal=0;
    for(let i=0;i<180;i++){
     const old=[e.x,e.z,e.feetY];tick(1/60);
     if(dodge(e)){used++;if(first===null)first=i;}else if(i>170)normal++;
     if(!sight(e)&&off===null)off=i;
     check(legal(e),'real Leviathan legal hull');check(Math.hypot(e.x-old[0],e.z-old[1])<=6/60+1e-8,'real Leviathan horizontal budget');check(Math.abs(e.feetY-old[2])<=4.7/60+1e-8,'real Leviathan vertical budget');
    }
    check(first===0&&used>0,'Leviathan starts actual dodge immediately');check(off!==null,'Leviathan leaves fixed aim');check(normal>0,'Leviathan resumes orbit');check(e.hp===hp,'Leviathan health unchanged');
    results.push({kind:'leviathan-aim',first,used,off,normal,before,after:[e.x,e.z,e.feetY],pilot:[p.x,p.z,p.feetY]});
   }
  }
 }
 if(caseName==='variants-aim'){
  for(let variant=0;variant<bossNames.length;variant++)for(const band of [.15,.30]){
   const e=init('boss',false,band);e.variant=variant;let first=null,off=null;
   for(let i=0;i<120;i++){const old=[e.x,e.z];tick(1/30);if(dodge(e)&&first===null)first=i;if(!sight(e)&&off===null)off=i;check(legal(e),'boss variant physical');check(Math.hypot(e.x-old[0],e.z-old[1])<=e.speed/30+1e-8,'boss variant speed');}
   check(first===0&&off!==null,'boss variant dodges '+variant);results.push({variant,band,first,off});
  }
 }
 if(caseName==='accessory'){
  const e=init('drone');let found=false,part=null;
  // Select an actual hit on an accessory rather than a torso/head aim.
  for(let i=-30;i<=30&&!found;i++)for(let j=-20;j<=20&&!found;j++){
   p.yaw=Math.atan2(e.x-p.x,e.z-p.z)+i*.006;p.pitch=Math.atan2(e.feetY+1-p.feetY-1.47,8)+j*.006;
   const hit=tacticalAimSample(p)?.hit;
   if(hit?.enemy===e&&hit.part!=='torso'&&hit.part!=='head'){found=true;part=hit.part;}
  }
  check(found,'actual wing/appendage hit');if(found){tick(1/60);check(dodge(e),'accessory triggers dodge');}
  results.push({kind:'accessory',found,part,dodge:dodge(e)});
 }
 if(caseName==='budget'){
  setup();p.x=50.5;p.z=20.5;const group=[];
  for(let i=0;i<24;i++){const e=spawn('shooter',false,i%2===0,16.5+Math.floor(i/6)*4.8,10.5+(i%6)*4);wound(e);group.push(e);}
  const old=tacticalAimSample;let calls=0,maxCalls=0,active=0;
  tacticalAimSample=(p)=>{calls++;return old(p);};
  try{for(let i=0;i<360;i++){
   aim(group[(i/30|0)%group.length]);calls=0;tick(1/60);maxCalls=Math.max(maxCalls,calls);check(calls<=1,'one aim sample per tick');
   for(const e of group){check(legal(e),'budget hull');if(dodge(e))active++;}
   for(let a=0;a<group.length;a++)for(let b=a+1;b<group.length;b++){const e=group[a],f=group[b];check(Math.hypot(e.x-f.x,e.z-f.z)>=enemyCrowdRadius(e)+enemyCrowdRadius(f)-.0060001,'budget pair contact');}
  }}finally{tacticalAimSample=old;}
  check(active>0&&maxCalls===1,'crowd aim evasion exercised');results.push({kind:'budget',active,maxCalls});
 }

 if(caseName==='mid-retreat'){
  for(const fps of [30,60,120]){
   const e=init('shooter');p.yaw+=.8;let retreat=false;
   for(let i=0;i<Math.ceil(fps*.25);i++){tick(1/fps);if(e.aiResponseMode==='survival')retreat=true;check(!dodge(e),'no dodge on unaimed retreat');}
   check(retreat,'already executing retreat');const old=[e.x,e.z];aim(e);check(tacticalAimSample(p)?.hit.enemy===e,'new aim intersects retreating robot');tick(1/fps);
   check(dodge(e)&&Math.hypot(e.x-old[0],e.z-old[1])>0,'new aim interrupts existing retreat immediately');
   check(legal(e),'mid retreat hull');results.push({fps,retreat,dodge:dodge(e),old,after:[e.x,e.z]});
  }
 }

'''
base.HOOK=base.HOOK.replace(' return {build:GAME_BUILD,caseName,checks,failures,results};',EXTRA+'\n return {build:GAME_BUILD,caseName,checks,failures,results};')
if __name__=='__main__':
 os.environ.setdefault('CASES','gating,aim-species,tracking,variants-aim,leviathan-aim,accessory,budget,mid-retreat')
 base.main()
