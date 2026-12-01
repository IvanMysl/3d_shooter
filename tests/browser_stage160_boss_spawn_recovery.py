#!/usr/bin/env python3
"""Stage159: injected one-shot boss-spawn failures cannot strand the finale."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.__stage159Failure=(failedBoss,saveMidway)=>{
 startGame(false,1);enterSector(100);
 const g=game,original=spawnEnemy;let bossCalls=0;
 spawnEnemy=function(...args){
  if(args[1]===true && ++bossCalls===failedBoss)return null;
  return original(...args);
 };
 g.waveDelay=0;
 try{spawnWave(.05);}finally{spawnEnemy=original;}
 const first={bossCalls,spawned:g.spawned,target:g.target,
  enemies:g.enemies.length,king:!!g.boss,initialized:g.finalGuardState.initialized,
  guards:g.enemies.filter(e=>e.buildingGuard).length,delay:g.waveDelay,
  hud:document.getElementById("bossWrap").style.display};
 if(saveMidway){saveRun();startGame(true);}
 const resumed=game;
 resumed.waveDelay=0;spawnWave(.05);
 const after={spawned:resumed.spawned,target:resumed.target,
  bosses:resumed.enemies.filter(e=>e.boss&&!e.dead).length,
  guards:resumed.enemies.filter(e=>e.buildingGuard&&!e.dead).length,
  king:!!resumed.boss?.megaBoss,initialized:resumed.finalGuardState?.initialized,
  dead:resumed.enemies.some(e=>e.dead),
  hud:document.getElementById("bossWrap").style.display,
  badBodies:resumed.enemies.filter(e=>!e.dead&&
    worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e))).length};
 const pre=missionFinished(resumed);
 for(const e of resumed.enemies)if(e.boss)e.dead=true;
 const denied=maybeFinishMission(resumed);
 // Stage171 requires ALL materialised robots, not just the three bosses.
 for(const e of resumed.enemies)e.dead=true;
 const win=maybeFinishMission(resumed);
 return {first,after,pre,denied,win,portal:resumed.portalReady,build:GAME_BUILD};
};
'''

def run(browser,form,mobile):
 context=browser.new_context(viewport={'width':820 if mobile else 1320,'height':360 if mobile else 768},
                             is_mobile=mobile,has_touch=mobile)
 try:
  pg=context.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  js=(ROOT/'dist/game.js').read_text(encoding='utf-8')
  html=(ROOT/form).read_text(encoding='utf-8')
  injected=js[:js.rindex('})();')]+HOOK+js[js.rindex('})();'):]
  if form=='index.html':
   assert html.count(js)==1
   html=html.replace(js,injected,1)
  else:
   base='https://stage159.test/'
   html=html.replace('<head>',f'<head><base href="{base}">',1)
   def route(r):
    rel=r.request.url.removeprefix(base)
    if rel=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
    file=(ROOT/rel).resolve()
    return r.fulfill(body=file.read_bytes()) if file.is_relative_to(ROOT) and file.is_file() else r.abort()
   pg.route(base+'**',route)
  pg.set_content(html,wait_until='load',timeout=90000)
  assertions=0
  for failure in (1,2,3):
   for saved in (False,True):
    result=pg.evaluate('(v)=>window.__stage159Failure(v.failure,v.saved)',{'failure':failure,'saved':saved})
    first=result['first'];after=result['after']
    assert first['spawned']==0 and first['target']==3 and first['enemies']==0 and not first['king'] and not first['initialized'] and first['guards']==0 and first['hud']=='none', (failure,saved,result)
    assertions+=7
    assert after=={'spawned':3,'target':3,'bosses':3,'guards':16,'king':True,'initialized':True,'dead':False,'badBodies':0,'hud':'block'}, (failure,saved,result)
    assertions+=9
    assert result['pre'] is False and result['denied'] is False and result['win'] and result['portal'] and int(result['build'])>=171,result
    assertions+=4
  assert not errors,errors
  print(f'{form} touch={mobile}: {assertions+1} PASS, all forced failures recover')
  return assertions+1
 finally:context.close()

if __name__=='__main__':
 with sync_playwright() as p:
  b=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
  try:print('STAGE159 FORCED-FAILURE',sum(run(b,f,m) for f in ('index.html','dev.html') for m in (False,True)),'PASS')
  finally:b.close()
