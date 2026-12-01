#!/usr/bin/env python3
"""Stage180: true-world boss protocol progression and collision-controlled manoeuvres."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.stage180Runtime=function(level){
 startGame(false,1);enterSector(level);
 const g=game,p=g.p;g.enemies=[];g.spawned=0;g.target=999;g.waveDelay=999;g.t=20;
 g.bullets=[];g.aiNoise=null;p.iframes=1000;
 const checks=[],note=(v,n)=>checks.push({ok:!!v,name:n});
 let e=null,legal=null,tried=0;
 for(let attempt=0;attempt<9&&!legal;attempt++){
  g.enemies=[];g.boss=null;
  e=spawnEnemy('boss',true,false,{silent:true});
  if(!e)continue;
  g.enemies=[e];
  for(const r of [7.2,9.0,10.5,12,14,6,5])for(let j=0;j<36&&!legal;j++){
   const angle=Math.PI*2*j/36,x=e.x+Math.cos(angle)*r,z=e.z+Math.sin(angle)*r;
   if(x<2||z<2||x>mapSize-2||z>mapSize-2)continue;
   const feet=floorHeight(x,z);tried++;
   if(Math.abs(feet-(e.feetY||0))>.4||
      worldSolidBodyCollision(x,z,.30,feet,1.72)||collide(x,z,.30))continue;
   const t={x,z,feetY:feet};
   if(!enemyCombatClear(e,t,Math.min(2.4,enemyBodyHeight(e)*.62),1.05))continue;
   legal=t;
  }
 }
 if(!e)return {ok:false,level,error:'no genuine original boss spawn'};
 note(Number(GAME_BUILD)>=180,'Stage180 loaded');
 note(typeof tacticalBossPhaseAttack==='function'&&typeof tacticalBossPhaseMove==='function',
  'actual new tactical module bound');
 note(!!legal,'real unobstructed player position on actual deck');
 let moved=false,physical=true,found=false;
 if(legal){
  Object.assign(p,{x:legal.x,z:legal.z,feetY:legal.feetY,grounded:true,flying:false,vy:0});
  e.aiEnabled=true;e.aiNextSense=0;tacticalScan(e,p,g);
  note(!!e.aiVisible,'genuine physical line-of-sight established');
  e.variant=1;e.bossSkin=1;e.attack=999;
  // Existing pre-Stage180 enrage/ground-wave buffs are not under test.
  e.enraged=true;e.phase3=true;
  const originalDamage=e.damage,originalSpeed=e.speed;
  for(const [fraction,expected] of [[.95,1],[.70,2],[.46,2],[.35,3],[.12,3]]){
   e.hp=e.maxhp*fraction;
   note(tacticalBossPhaseObserve(e,g.t)===expected,
        `protocol stage ${expected} threshold ${fraction}`);
  }
  e.aiNextSense=g.t+100;
  for(let n=0;n<6;n++){
   g.t+=.46;e.aiKnownAt=g.t;
   tacticalBossPhaseObserve(e,g.t);
  }
  note(e.aiPhaseStationary>=1.1,'stationary behaviour inferred from multiple observations');
  note(tacticalBossPhaseAttack(e,legal,2,g.t)===6,
   'critical-phase existing area attack for camper');
  const choices=[ [1,4],[2,6],[2],[5,7],[2,6],[3],[1,6],[0,1,2,3,4,5,6] ];
  for(let type=0;type<8;type++){
   e.variant=type;
   for(const target of [legal,{...legal,feetY:legal.feetY+8}]){
    const baseline=choices[type][0],next=tacticalBossPhaseAttack(e,target,baseline,g.t);
    note(choices[type].includes(next),`boss ${type} only fires authorised old attack`);
   }
  }
  e.variant=1;
  const start={x:e.x,z:e.z};const goal=tacticalBossPhaseMove(e,legal,g.t);
  found=!!goal;
  if(goal){
   note(tacticalPositionOK(e,goal.target.x,goal.target.z),'real footprint clears target');
   note(enemyDirectRoute(e,goal.target),'short goal is physically reachable');
   let prev=Math.hypot(e.x-goal.target.x,e.z-goal.target.z),best=prev;
   e.aiNextSense=0;
   for(let k=0;k<35;k++){
    g.t+=.04;updateEnemies(.04);
    physical=physical&&!worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e));
    best=Math.min(best,Math.hypot(e.x-goal.target.x,e.z-goal.target.z));
   }
   moved=best<prev-.12;
   var movementDebug={start,finish:{x:e.x,z:e.z},goal:goal.target,prev,after:Math.hypot(e.x-goal.target.x,e.z-goal.target.z),phase:e.aiProtocolPhase,visible:e.aiVisible,stationary:e.aiPhaseStationary,until:e.aiPhaseGoalUntil,t:g.t};
   note(physical,'boss actual body avoids real 3D solids during manoeuvre');
   note(moved||!e.aiVisible,'boss progresses to target OR properly cancels after loss of sight');
  }
  e.aiVisible=false;const oldX=e.aiKnownX,oldZ=e.aiKnownZ;
  p.x+=1.2;p.z+=1.0;g.t+=.8;e.aiNextSense=0;
  const clear=enemyCombatClear;enemyCombatClear=()=>false;
  try{tacticalScan(e,p,g);}finally{enemyCombatClear=clear;}
  tacticalBossPhaseObserve(e,g.t);
  note(!e.aiVisible&&e.aiPhaseStationary===0,'out-of-sight camper classification dropped');
  note(e.aiKnownX===oldX&&e.aiKnownZ===oldZ,'hidden player coordinates not leaked');
  note(tacticalBossPhaseMove(e,p,g.t)===null,'cannot reposition using hidden player location');
  note(tacticalBossPhaseAttack(e,p,2,g.t)===2,'cannot retarget old attack using unseen player');
  note(e.damage===originalDamage&&e.speed===originalSpeed,
      'tactical code never scales original damage or movement');
  e.aiPhaseVolleys=11;e.aiPhaseLastPattern=6;
  const stamp={id:e.id,volleys:e.aiPhaseVolleys,last:e.aiPhaseLastPattern,
   phase:e.aiProtocolPhase,hp:e.hp,damage:e.damage};
  saveRun();startGame(true);
  const restored=game.enemies.find(q=>q.id===stamp.id);
  note(!!restored&&restored.aiPhaseVolleys===stamp.volleys&&
       restored.aiPhaseLastPattern===stamp.last&&restored.aiProtocolPhase===stamp.phase,
       'actual checkpoint preserves tactical phase, volley counter and last attack');
  note(!!restored&&restored.hp===stamp.hp&&restored.damage===stamp.damage,
       'checkpoint preserves original HP and damage unchanged');
  if(restored){
   // A true Stage179 radial volley would pause 2.8s. Stage180 may change
   // its projectile to a faster direct shot but MUST NOT gain a shorter wait.
   const active=game;
   Object.assign(active.p,{x:legal.x,z:legal.z,feetY:legal.feetY,grounded:true,vy:0,iframes:1000});
   restored.x=start.x;restored.z=start.z;
   restored.feetY=e.feetY;restored.variant=0;restored.bossSkin=0;
   restored.bossPhase=1;restored.attack=0;restored.stun=0;
   restored.hp=restored.maxhp*.60;
   restored.enraged=true;restored.phase3=true;
   restored.aiNextSense=0;restored.aiVisible=true;restored.aiEnabled=true;
   restored.aiKnownAt=active.t;restored.aiKnownX=legal.x;restored.aiKnownZ=legal.z;
   restored.aiPhaseVolleys=2;
   note(enemyCombatClear(restored,active.p,Math.min(2.4,enemyBodyHeight(restored)*.62),1.05),
      'real sightline for cooldown fairness regression');
   updateEnemies(.016);
   note(restored.aiPhaseLastPattern===4,
      'Phase II actually selects a different owned direct volley');
   note(restored.attack>=2.799&&restored.attack<=2.801,
      'selected faster volley preserves the previous 2.8s minimum cooldown');
  }
 }
 return {ok:checks.every(x=>x.ok),level,found,moved,physical,tried,movementDebug,checks};
};
'''

def run(browser,name,mobile):
 ctx=browser.new_context(viewport={'width':820 if mobile else 1280,
                                   'height':380 if mobile else 720},
                         is_mobile=mobile,has_touch=mobile)
 try:
  page=ctx.new_page();errors=[]
  page.on('pageerror',lambda ex:errors.append(str(ex)))
  js=(ROOT/'dist/game.js').read_text('utf8')
  point=js.rindex('})();');script=js[:point]+HOOK+js[point:]
  html=(ROOT/name).read_text('utf8')
  if name=='index.html':
   assert js in html
   html=html.replace(js,script,1)
   page.set_content(html,wait_until='load',timeout=60000)
  else:
   base='https://neon-stage180.test/'
   html=html.replace('<head>',f'<head><base href="{base}">',1)
   def route(r):
    rel=r.request.url.removeprefix(base)
    if rel=='dist/game.js':return r.fulfill(body=script,content_type='text/javascript')
    f=(ROOT/rel).resolve()
    if f.is_relative_to(ROOT) and f.is_file():return r.fulfill(body=f.read_bytes())
    return r.abort()
   page.route(base+'**',route)
   page.set_content(html,wait_until='load',timeout=60000)
  results=[]
  for level in (range(5,101,5) if name=='index.html' and not mobile else (5,45,95,100)):
   result=page.evaluate('n=>window.stage180Runtime(n)',level)
   assert result['ok'],(name,mobile,result)
   results.append(result)
  assert not errors,(name,mobile,errors)
  checks=sum(len(r['checks']) for r in results)
  moves=sum(int(r['moved']) for r in results)
  print(name,'mobile' if mobile else 'desktop',checks,'checks PASS',moves,'real boss moves',flush=True)
  return checks,moves
 finally:ctx.close()

if __name__=='__main__':
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,
                            args=['--no-sandbox','--disable-dev-shm-usage'])
  try:
   result=[run(browser,name,m) for name in ('index.html','dev.html') for m in (False,True)]
   assert sum(n for _,n in result)>=1,'physical manoeuvre not observed on ANY of 16 real arenas'
   print('STAGE180 CHROMIUM',sum(n for n,_ in result),'assertions PASS,',
         sum(n for _,n in result),'physical manoeuvres',flush=True)
  finally:browser.close()
