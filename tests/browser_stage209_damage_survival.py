#!/usr/bin/env python3
"""Actual shot/hit/updateEnemies/mover paths in controlled physical test arenas.
No stubs of physics or tactical logic. A synthetic flat map isolates the defect;
actual campaign map stress/regressions are separate. BASELINE=1 reproduces Stage208.
"""
import json,os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(os.environ.get('STAGE_SOURCE_ROOT',Path(__file__).resolve().parents[1]))
HOOK=r'''
window.stage209Test=(caseName,baseline=false)=>{
 let seed=209031;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 save.campaign.highestUnlocked=100;save.settings.cameraMode='first';startGame(false,95);dc.splashUntil=0;
 let g,p,checks=0,failures=[],results=[];
 const check=(v,msg)=>{checks++;if(!v&&failures.length<40)failures.push(msg);};
 function setup(){
  cityNavigationLeave();tacticalNavigationLeave();groundChassisLeave();campaignSceneGeometryLeave();
  g=game=freshGame();p=g.p;g.sector=95;g.t=10;g.target=999;g.waveDelay=999;g.mission={type:'purge',caches:[]};
  mapSize=64;mapCells=Array.from({length:mapSize},(_,z)=>Array.from({length:mapSize},(_,x)=>x===0||z===0||x===mapSize-1||z===mapSize-1?1:0));
  heightCells=new Float32Array(mapSize*mapSize);deckCells=new Float32Array(mapSize*mapSize);
  stairStages=[];bridgeSpecs=[];skyDeckSpecs=[];balconySpecs=[];gallerySpecs=[];skyFeatureSpecs=[];midlevelSpecs=[];landmarkSpecs=[];tacticalRiseSpecs=[];
  worldMapBoss=true;sectorStyle=14;resetWorldSolids();
  Object.assign(p,{x:50.5,z:20.5,feetY:0,grounded:true,vy:0,flying:false,iframes:1e6,damage:1,crit:0,slowBullets:1});
 }
 const legal=e=>!collide(e.x,e.z,enemyBodyRadius(e))&&!worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e))&&(!e.airborne||e.feetY+enemyBodyHeight(e)<=ceilingHeight()+.005);
 const spawn=(type,boss=false,elite=false,x=12.5,z=20.5,feetY=0)=>spawnEnemy(type,boss,elite,{silent:true,place:{x,z,feetY}});
 const aim=e=>{p.yaw=Math.atan2(e.x-p.x,e.z-p.z);p.pitch=Math.atan2(e.feetY+enemyBodyHeight(e)*.42-p.feetY-1.47,Math.hypot(e.x-p.x,e.z-p.z));};
 function tick(dt){g.t+=dt;updateEnemies(dt);}
 function fireRail(e){aim(e);const before=e.hp;shootPellet(weapons[2]);return before-e.hp;}
 if(caseName==='long'||caseName==='all'){
  for(const blocked of [false,true])for(const fps of [30,60,120]){
   setup();p.x=53.5;
   if(blocked)registerWorldSolid(32,0,0,32.8,.7,64);
   const e=spawn('boss',true);check(!!e,'boss spawn');if(!e)continue;
   e.attack=999;const origin=[e.x,e.z],gap=Math.hypot(p.x-e.x,p.z-e.z);tacticalScan(e,p,g);
   check(gap>34&&!e.aiVisible,'beyond normal boss visual range');
   check(blocked?!enemyDirectRoute(e,p):enemyDirectRoute(e,p),'controlled inaccessible/accessible corridor');
   const initialHp=e.hp,hit=fireRail(e);check(hit>0,'actual long railgun hit');
   check(!e.aiVisible,'hit does not magically enable sight');
   let moved=0,manoeuvre=0,shots=1,firstMove=null,initialYaw=e.robotYaw;
   for(let i=0;i<fps*4;i++){
    if(i>0&&i%(fps*1.3|0)===0){if(fireRail(e)>0)shots++;}
    const before=[e.x,e.z];tick(1/fps);const step=Math.hypot(e.x-before[0],e.z-before[1]);moved+=step;
    if(step>.001&&firstMove===null)firstMove=i/fps;
    if(e.aiResponseMode==='under-fire')manoeuvre++;
    check(legal(e),'long-range physical hull '+fps+' '+i);
    check(!e.aiVisible,'no range cheat during distant reaction');
    check(step<=e.speed/fps+.0001,'movement budget long');
   }
   const r={case:'long',blocked,fps,shots,damage:initialHp-e.hp,moved,displacement:Math.hypot(e.x-origin[0],e.z-origin[1]),manoeuvre,firstMove,initialYaw,yaw:e.robotYaw};results.push(r);
   check(shots>=3,'actual repeated hits');
   if(!baseline){check(moved>.35,'boss must react to long hit');check(blocked?manoeuvre>0:Math.hypot(p.x-e.x,p.z-e.z)<gap-1,'blocked evasive move / open chase');}
  }
 }
 if(caseName==='survival'||caseName==='all'){
  const types=Object.keys(enemies);
  for(const type of [...types,'boss'])for(const elite of type==='boss'?[false]:[false,true])for(const band of [.30,.15]){
   setup();const boss=type==='boss',air=!boss&&(!!enemies[type].airborne||['drone','skyhunter','skyguard','stormray'].includes(type));
   const e=spawn(type,boss,elite,20.5,20.5,air?3:0);check(!!e&&e.type===type&&e.elite===elite,'actual type/elite spawn '+type);if(!e)continue;
   const role=enemyBehaviorRole(type);p.x=e.x+(['scout','brute','charger','raider'].includes(role)?4.4:8);p.z=e.z;p.feetY=air?3:0;
   e.attack=999;if(boss){e.enraged=true;e.phase3=true;e.ultTimer=999;}
   const stats=[e.hp,e.maxhp,e.speed,e.damage,e.range,e.protection],before=[e.x,e.z,e.feetY];
   hurtEnemy(e,e.maxhp*(1-band),{penetration:1,source:{kind:'shot',x:p.x,z:p.z,feetY:p.feetY,at:g.t}});
   check(Math.abs(e.hp/e.maxhp-band)<1e-9,'health band '+type);
   let active=0,combat=0,dist=0,vertical=0,firstGoal=null;const fps=30;
   for(let i=0;i<fps*4;i++){
    const old=[e.x,e.z,e.feetY];tick(1/fps);
    const step=Math.hypot(e.x-old[0],e.z-old[1]);dist+=step;vertical+=Math.abs(e.feetY-old[2]);
    if(e.aiResponseMode==='survival'){active++;if(!firstGoal)firstGoal=[e.aiResponseGoalX,e.aiResponseGoalZ,e.aiResponseAirY];}
    if(!e.aiResponseMode&&i>=Math.ceil(fps*3.3))combat++;
    check(legal(e),'survival hull '+type+' '+i);
    check(step<=e.speed/fps+.0001,'ordinary movement budget '+type);
    check([e.x,e.z,e.feetY,e.hp,e.attack].every(Number.isFinite),'finite '+type);
   }
   check(e.maxhp===stats[1]&&e.speed===stats[2]&&e.damage===stats[3]&&e.range===stats[4]&&Math.abs(e.hp-stats[1]*band)<1e-7,'no new buffs/heal '+type);
   if(!baseline){check(active>0&&firstGoal&&dist>.18,'active survival '+type+' '+elite+' '+band);check(combat>0,'finite survival window '+type);if(air)check(vertical>.2,'airborne vertical manoeuvre '+type);}
   results.push({case:'survival',type,elite,band,air,active,combat,dist,vertical,firstGoal,end:[e.x,e.z,e.feetY],before});
  }
 }
 if(caseName==='evidence'||caseName==='all'){
  setup();const e=spawn('boss',true, false,20.5,20.5);p.x=53.7;p.z=20.3;p.feetY=0;
  e.attack=999;tacticalScan(e,p,g);const oldHp=e.hp;
  const launch={x:p.x,z:p.z,feetY:p.feetY};aim(e);shootPellet(weapons[4]);
  check(g.projectiles.length===1,'real launched rocket');
  p.x=55.7;p.z=42.8;p.feetY=0;
  const shot=g.projectiles[0];if(!baseline)check(shot.attackOrigin?.x===launch.x&&shot.attackOrigin?.z===launch.z,'rocket recorded real launch snapshot');
  for(let i=0;i<180&&g.projectiles.length;i++){g.t+=1/60;updatePlayerOrdnance(1/60);}
  check(e.hp<oldHp,'rocket really hit');
  if(!baseline){check(e.aiKnownSource==='hit'&&e.aiKnownX===Math.floor(launch.x)+.5&&e.aiKnownZ===Math.floor(launch.z)+.5,'direct rocket remembers old launch, not moved player');
   check(e.aiKnownX!==p.x&&e.aiKnownZ!==p.z,'not tracking hidden pilot');}
  results.push({case:'rocket',launch,current:[p.x,p.z],known:[e.aiKnownX,e.aiKnownZ],damage:oldHp-e.hp});
  setup();const b=spawn('boss',true,false,20.5,20.5);b.attack=999;const before=b.hp;
  p.x=53.7;p.z=53.8;tacticalScan(b,p,g);
  splash(b.x+1.3,b.feetY+1.2,b.z,weapons[4]);
  check(b.hp<before,'indirect actual blast dealt damage');
  if(!baseline){check(!Number.isFinite(b.aiKnownAt)&&b.aiImpactKind==='blast','indirect blast does not reveal remote player');
   const hazard=tacticalDamageThreat(b,g.t);check(hazard?.hazard&&Math.abs(hazard.x-b.x-1.3)<1e-9,'real explosion evidence');}
  results.push({case:'blast',damage:before-b.hp,known:[b.aiKnownX,b.aiKnownZ],impact:[b.aiImpactX,b.aiImpactZ]});
  setup();const s=spawn('shooter',false,false,20.5,20.5);p.x=27.5;p.z=20.5;
  // A low continuous barricade forbids walking but not a plasma bolt.
  registerWorldSolid(23,0,0,23.5,.55,64);s.attack=0;tacticalScan(s,p,g);
  check(s.aiVisible&&!enemyDirectRoute(s,p),'visible but unreachable pilot');
  tick(1/60);check(baseline||g.bullets.length>0,'ranged robot fires over low barricade');
  results.push({case:'barricade',bullets:g.bullets.length});
 }
 if(caseName==='policy'||caseName==='all'){
  for(const fps of [30,60,120]){
   setup();const actors=Array.from({length:30},(_,i)=>({id:i+1})),served=new Set();let slot=-1,grants=0;
   for(let i=0;i<fps*8;i++){
    const now=10+i/fps,ns=Math.floor(now*2);if(ns!==slot){slot=ns;grants=0;}
    for(const a of actors)if(!served.has(a.id)&&tacticalResponseBudget(a,now)){served.add(a.id);grants++;check(grants<=2,'search cap');}
   }
   check(served.size===30,'FIFO serves all 30 actors');results.push({case:'budget',fps,served:served.size});
  }
  setup();const s=spawn('shooter',false,false,20.5,20.5);p.x=27.5;p.z=20.5;
  registerWorldSolid(19.8,0,19.8,20.1,.55,21.2);registerWorldSolid(20.9,0,19.8,21.2,.55,21.2);
  registerWorldSolid(20.1,0,19.8,20.9,.55,20.1);registerWorldSolid(20.1,0,20.9,20.9,.55,21.2);
  s.attack=0;hurtEnemy(s,s.maxhp*.85,{penetration:1,source:{kind:'shot',x:p.x,z:p.z,feetY:0,at:g.t}});
  const goal=tacticalResponseFind(s,tacticalDamageThreat(s,g.t),'survival',2,g.t);
  check(!goal,'sealed room has no safe escape');tick(1/60);check(g.bullets.length>0,'trapped wounded shooter can fire');check(legal(s),'trapped shooter physical hull');
  results.push({case:'trapped',goal,bullets:g.bullets.length});
  setup();const b=spawn('boss',true,false,20.5,20.5);p.x=26.5;p.z=20.5;
  tacticalScan(b,p,g);check(b.aiKnownSource==='seen','optical fix');const seen=[b.aiKnownX,b.aiKnownZ];g.t+=.8;
  tacticalDamageNotice(b,{kind:'shot',x:53.7,z:42.8,feetY:0,at:g.t-2},g.t);
  check(b.aiKnownX===seen[0]&&b.aiKnownZ===seen[1]&&b.aiKnownSource==='seen','old projectile does not erase fresher sight');
  results.push({case:'old-projectile',seen,known:[b.aiKnownX,b.aiKnownZ]});
 }
 if(caseName==='variants'){
  for(let variant=0;variant<bossNames.length;variant++)for(const band of [.30,.15]){
   setup();const e=spawn('boss',true,false,20.5,20.5);e.variant=variant;e.enraged=true;e.phase3=true;e.ultTimer=999;e.attack=999;
   p.x=28.5;p.z=20.5;hurtEnemy(e,e.maxhp*(1-band),{penetration:1,source:{kind:'shot',x:p.x,z:p.z,feetY:0,at:g.t}});
   let active=0,combat=0,dist=0;
   for(let i=0;i<120;i++){const old=[e.x,e.z];tick(1/30);const step=Math.hypot(e.x-old[0],e.z-old[1]);dist+=step;check(legal(e),'boss variant hull');check(step<=e.speed/30+.0001,'boss variant speed');if(e.aiResponseMode==='survival')active++;else if(i>100)combat++;}
   check(active>0&&combat>0&&dist>.18,'boss variant finite response');results.push({case:'variant',variant,band,active,combat,dist});
  }
  setup();const e=spawn('shooter',false,false,20.5,20.5);p.x=28.5;p.z=20.5;
  registerWorldSolid(22,0,21.3,22.5,4,24.5);e.attack=999;
  hurtEnemy(e,e.maxhp*.85,{penetration:1,source:{kind:'shot',x:p.x,z:p.z,feetY:0,at:g.t}});
  let shelter=0,hidden=0;
  for(let i=0;i<120;i++){tick(1/30);check(legal(e),'cover physical hull');if(e.aiResponseShelter)shelter++;if(!enemyCombatClear(e,p,1.18,1.05))hidden++;}
  check(shelter>0&&hidden>0,'real cover chosen and blocks sight');results.push({case:'cover',shelter,hidden});
 }
 if(caseName==='leviathan'){
  startGame(false,100);dc.splashUntil=0;g=game;p=g.p;p.iframes=99999;g.waveDelay=0;
  for(let i=0;i<60&&!g.enemies.some(e=>e.megaBoss);i++)update(1/30);
  const e=g.enemies.find(e=>e.megaBoss);check(!!e,'real final boss');
  if(e){
   hurtEnemy(e,e.maxhp*.85,{penetration:1,source:{kind:'shot',x:p.x,z:p.z,feetY:p.feetY,at:g.t}});
   const old=[e.x,e.z,e.feetY],hp=e.hp;let active=0,combat=0;
   for(let i=0;i<120;i++){update(1/30);check(legal(e),'leviathan hull');check(Number.isFinite(e.feetY),'finite altitude');if(e.aiTactic==='survival-air-orbit')active++;else combat++;}
   check(active>0&&combat>0,'leviathan finite survival');check(Math.abs(e.hp-hp)<1e-7,'leviathan no heal');
   const id=e.id;saveRun();startGame(true);dc.splashUntil=0;g=game;p=g.p;p.iframes=99999;
   const restored=[...g.enemies,...g.deferredEnemyRestores].find(a=>a.id===id);check(restored&&restored.megaBoss&&Math.abs(restored.hp-hp)<1e-7,'saved injured boss');
   for(let i=0;i<30;i++){update(1/30);check(g.enemies.every(a=>a.dead||[a.x,a.z,a.feetY,a.hp].every(Number.isFinite)),'resume finite');}
   results.push({case:'leviathan',active,combat,hp,old,end:[e.x,e.z,e.feetY],restored:!!restored});
  }
 }
 return {build:GAME_BUILD,caseName,checks,failures,results};
};
'''
def main():
 cases=os.environ.get('CASES','long,evidence,survival').split(',')
 baseline=bool(os.environ.get('BASELINE'))
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-webgl'])
  try:
   for filename in os.environ.get('FILES','index.html').split(','):
    ctx=browser.new_context(viewport={'width':820,'height':380},is_mobile=filename=='dev.html',has_touch=filename=='dev.html')
    try:
     pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
     js=(ROOT/'dist/game.js').read_text();html=(ROOT/filename).read_text();i=js.rindex('})();');injected=js[:i]+HOOK+js[i:]
     html=html.replace('<head>','<head><script>window.requestAnimationFrame=()=>0;window.setTimeout=()=>0;</script>',1)
     if filename=='index.html':assert js in html;html=html.replace(js,injected,1)
     else:
      base='https://stage209-test.invalid/';html=html.replace('<head>',f'<head><base href="{base}">',1)
      def route(r):
       rel=r.request.url.removeprefix(base)
       if rel=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
       f=(ROOT/rel).resolve();return r.fulfill(body=f.read_bytes()) if f.is_relative_to(ROOT) and f.is_file() else r.abort()
      pg.route(base+'**',route)
     pg.set_content(html,wait_until='load',timeout=90000)
     for case in cases:
      r=pg.evaluate('([c,b])=>window.stage209Test(c,b)',[case,baseline]);print(filename,json.dumps(r),flush=True)
      assert not errors,errors
      if not os.environ.get('DIAGNOSTIC'):assert not r['failures'],r['failures']
    finally:ctx.close()
  finally:browser.close()
if __name__=='__main__':main()
