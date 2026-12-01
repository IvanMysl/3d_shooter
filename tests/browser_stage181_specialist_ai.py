#!/usr/bin/env python3
"""Stage181: actual world collision, cover-aware species and hidden-air-height regression."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.stage181Runtime=function(level){
 startGame(false,1);enterSector(level);
 let g=game,p=g.p;g.t=20;g.enemies=[];g.spawned=0;g.target=999;
 g.waveDelay=999;g.bullets=[];g.aiNoise=null;p.iframes=9999;
 const checks=[],note=(v,n)=>checks.push({ok:!!v,name:n});
 note(Number(GAME_BUILD)>=181,'Stage181 running in genuine world');
 note(typeof tacticalSpeciesHeading==='function'&&typeof tacticalAirBand==='function',
  'specialist module compiled into final game');
 const all=['scout','shooter','brute','sniper','charger','medic','warden','artillery','raider',
  'dockrat','riveter','rammer','forgeguard','railstalker','sapper','bastion',
  'vaultkeeper','voidrunner','eclipseguard','drone','skyhunter','skyguard','stormray',
  'kestrel','cinderwing','aegisfly','prismray','sickle','mantaray','zenith','nightjar'];
 note(all.length===31&&all.every(t=>tacticalSpeciesProfile({type:t})),
  'all 31 original enemy classes have separate tactical parameters');
 let seen=0,moved=0,collisionFree=true,collisions=[],lastRole=null;
 for(const type of ['sniper','scout','raider','railstalker']){
  let e=null,goal=null,legal=null;
  for(let attempt=0;attempt<5&&!goal;attempt++){
   g.enemies=[];
   e=spawnEnemy(type,false,false,{silent:true});
   if(!e)continue;
   g.enemies=[e];e.attack=999;e.aiEnabled=true;
   for(const range of (type==='sniper'||type==='railstalker'?[4.9,6.0,7.0]:[6.5,8.0,10.0])){
    if(goal)break;
    for(let k=0;k<24&&!goal;k++){
     const a=6.2831853*k/24,x=e.x+Math.cos(a)*range,z=e.z+Math.sin(a)*range;
     if(x<2||z<2||x>mapSize-2||z>mapSize-2)continue;
     const feet=floorHeight(x,z),candidate={x,z,feetY:feet};
     if(Math.abs(feet-(e.feetY||0))>.35||collide(x,z,.30)||
      worldSolidBodyCollision(x,z,.3,feet,1.72)||
      !enemyCombatClear(e,candidate,1.18,1.05))continue;
     Object.assign(p,{x,z,feetY:feet,vy:0,grounded:true,flying:false});
     g.t+=.61;e.aiNextSense=9999;e.aiVisible=true;
     tacticalRemember(e,p,g.t,'seen');
     e.aiTactic='hold';e.aiPlanUntil=g.t+100;e.aiSpeciesNext=0;
     const tryGoal=tacticalSpeciesHeading(e,g.t);
     if(tryGoal){goal=tryGoal;legal=candidate;}
    }
   }
  }
  if(!goal)continue;seen++;
  note(tacticalPositionOK(e,goal.target.x,goal.target.z),`${type}: body fits chosen ground`);
  note(enemyDirectRoute(e,goal.target),`${type}: real traversable goal`);
  const before={x:e.x,z:e.z},initial=Math.hypot(e.x-goal.target.x,e.z-goal.target.z);
  let best=initial;
  e.aiNextSense=1e6;
  if(worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e)))
   collisions.push({type,frame:-1,x:e.x,z:e.z,feetY:e.feetY});
  for(let j=0;j<34;j++){
   g.t+=.04;updateEnemies(.04);
   best=Math.min(best,Math.hypot(e.x-goal.target.x,e.z-goal.target.z));
   // Once the specialised goal is complete, the legacy pursuit controller
   // takes over; its movement is not a Stage181 specialist manoeuvre.
   if(Number.isFinite(e.aiSpeciesGoalX)&&
      worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e))){
    collisionFree=false;if(collisions.length<10)collisions.push({type,frame:j,x:e.x,z:e.z,feetY:e.feetY});
   }
   if(!Number.isFinite(e.aiSpeciesGoalX))break;
  }
  const end=Math.hypot(e.x-goal.target.x,e.z-goal.target.z);
  if(best<initial-.07)moved++;
  note(best<initial-.07,`${type}: reaches species goal by real swept movement`);
  note(e.damage>0&&e.speed>0&&e.type===type,`${type}: original identity retained`);
  lastRole=e;

 }
 note(collisionFree,'no specialist body passed through a solid obstacle');
 note(seen>0&&moved>0,'at least one physically real class manoeuvre on this map');
 if(lastRole){
  g.enemies=[lastRole];
  lastRole.aiSpeciesGoalX=lastRole.x+.2;lastRole.aiSpeciesGoalZ=lastRole.z+.1;
  lastRole.aiSpeciesUntil=g.t+2;lastRole.aiSpeciesMode='standoff';
  const saved={id:lastRole.id,x:lastRole.aiSpeciesGoalX,z:lastRole.aiSpeciesGoalZ,
   until:lastRole.aiSpeciesUntil};
  saveRun();startGame(true);
  const restored=game.enemies.find(a=>a.id===saved.id);
  note(!!restored&&restored.aiSpeciesGoalX===saved.x&&
   restored.aiSpeciesGoalZ===saved.z&&restored.aiSpeciesUntil===saved.until,
   'checkpoint persists bounded species tactics without schema migration');
  // Continue against the currently active game, not the old game object.
  g=game;p=g.p;g.enemies=[];g.spawned=0;g.target=999;g.waveDelay=999;
 }
 // Test the historic privacy bug: a flying robot behind a ceiling must not
 // adapt vertical pursuit to the live hidden player's feetY.
 let fly=null;
 for(let i=0;i<8&&!fly;i++){
  g.enemies=[];fly=spawnEnemy('drone',false,false,{silent:true});
 }
 note(!!fly,'real flying enemy can spawn');
 if(fly){
  fly.airborne=true;fly.aiEnabled=true;fly.aiVisible=false;
  fly.aiKnownX=p.x;fly.aiKnownZ=p.z;fly.aiKnownY=p.feetY;
  fly.aiKnownAt=g.t;fly.attack=999;fly.aiNextSense=1e6;
  const base={...fly};
  const run=(y)=>{
   const actor={...base};g.enemies=[actor];p.feetY=y;
   updateFlyingRobot(actor,p,.10);
   return actor.feetY;
  };
  const same=run(base.aiKnownY),up=run(base.aiKnownY+12);
  note(Math.abs(same-up)<1e-8,
   'hidden pilot changing height cannot steer drone vertical controller');
  g.t+=8.25;
  const expired=run(base.aiKnownY+19),otherExpired=run(base.aiKnownY-9);
  note(Math.abs(expired-otherExpired)<1e-8,
   'expired memory causes drone to ignore both upward and downward hidden pilots');
 }
 return {ok:checks.every(c=>c.ok),level,checks,seen,moved,collisions};
};
'''
def run(browser,name,mobile):
 ctx=browser.new_context(viewport={'width':820 if mobile else 1280,'height':380 if mobile else 720},
                         is_mobile=mobile,has_touch=mobile)
 try:
  page=ctx.new_page();errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  js=(ROOT/'dist/game.js').read_text('utf8');pos=js.rindex('})();')
  injected=js[:pos]+HOOK+js[pos:]
  html=(ROOT/name).read_text('utf8')
  if name=='index.html':
   assert js in html
   html=html.replace(js,injected,1)
  else:
   base='https://neon-stage181.local/'
   html=html.replace('<head>',f'<head><base href="{base}">',1)
   def route(r):
    rel=r.request.url.removeprefix(base)
    if rel=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
    file=(ROOT/rel).resolve()
    if file.is_relative_to(ROOT) and file.is_file():return r.fulfill(body=file.read_bytes())
    return r.abort()
   page.route(base+'**',route)
  page.set_content(html,wait_until='load',timeout=60000)
  count=0;move=0
  for level in (5,45,100):
   data=page.evaluate('n=>window.stage181Runtime(n)',level)
   assert data['ok'],(name,mobile,level,data)
   count+=len(data['checks']);move+=data['moved']
  assert not errors,(name,mobile,errors)
  print(name,'mobile' if mobile else 'desktop',count,'checks PASS;',move,'physical specialist moves',flush=True)
  return count
 finally:ctx.close()
if __name__=='__main__':
 with sync_playwright() as p:
  opts={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}
  if Path('/usr/bin/chromium').is_file():opts['executable_path']='/usr/bin/chromium'
  browser=p.chromium.launch(**opts)
  try:
   total=sum(run(browser,n,m) for n in ('index.html','dev.html') for m in (False,True))
   print('STAGE181 CHROMIUM:',total,'checks PASS')
  finally:browser.close()
