#!/usr/bin/env python3
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.boss171=function(level,legacy=false,saved=false){
 startGame(false,1);enterSector(level);const g=game;
 g.waveDelay=0;spawnWave(.016);const state=g.bossEncounter;
 const start={ready:!!state?.initialized,target:g.target,spawned:g.spawned,
  leaders:g.enemies.filter(e=>!e.dead&&(e.megaBoss||e.megaMinion||(e.boss&&!e.legacyBoss))).length,
  helpers:g.enemies.filter(e=>e.bossCoreGuard&&!e.dead).length,
  alive:g.enemies.filter(e=>!e.dead).length,
  done:missionFinished(g)};
 if(saved){state.timer=7.25;state.reinforcements=6;const before=g.enemies.filter(e=>e.bossCoreGuard||e.megaMinion||e.megaBoss).map(e=>e.id);saveRun();startGame(true);
  return {start,before,after:game.enemies.filter(e=>e.bossCoreGuard||e.megaMinion||e.megaBoss).map(e=>e.id),
   state:game.bossEncounter};}
 g.boss.dead=true;
 const active=bossEncounterCommandersAlive(g);
 if(legacy){const before=g.enemies.filter(e=>e.boss&&!e.dead).length;const original=g.boss;
  const spawned=bossLegacyReinforcement(g,state),after=g.enemies.filter(e=>e.boss&&!e.dead).length;
  const old=g.enemies.find(e=>e.legacyBoss);
  for(const e of g.enemies)if(!e.legacyBoss)e.dead=true;
  state.timer=0;spawnWave(20);
  return {start,active,spawned,before,after,unchanged:g.boss===original,
   old:old&&{skin:old.bossSkin,boss:old.boss,hp:old.hp,name:old.legacyName},
   stopped:state.stopped,ready:missionFinished(g)};
 }
 state.timer=0;const count0=g.enemies.filter(e=>e.bossWaveUnit&&!e.dead).length;
 spawnWave(20);const count1=g.enemies.filter(e=>e.bossWaveUnit&&!e.dead).length;
 for(const e of g.enemies)if(e.megaBoss||e.megaMinion||e.bossCoreGuard||(e.boss&&!e.legacyBoss))e.dead=true;
 const leadersGone=!bossEncounterCommandersAlive(g);
 state.timer=0;const count2=g.enemies.filter(e=>!e.dead).length;
 spawnWave(20);const count3=g.enemies.filter(e=>!e.dead).length;
 const premature=missionFinished(g);
 for(const e of g.enemies)e.dead=true;
 const win=maybeFinishMission(g),once=maybeFinishMission(g);
 return {start,active,count0,count1,count2,count3,leadersGone,premature,win,once,ready:g.portalReady,stopped:state.stopped};
};
'''
def run(b,which,mobile):
 ctx=b.new_context(viewport={'width':820 if mobile else 1280,'height':360 if mobile else 720},is_mobile=mobile,has_touch=mobile)
 try:
  p=ctx.new_page();errs=[];p.on('pageerror',lambda e:errs.append(str(e)))
  js=(ROOT/'dist/game.js').read_text();h=(ROOT/which).read_text();injected=js[:js.rindex('})();')]+HOOK+js[js.rindex('})();'):]
  if which=='index.html':h=h.replace(js,injected,1)
  else:
   base='https://stage171.test/';h=h.replace('<head>',f'<head><base href="{base}">',1)
   def route(r):
    path=r.request.url.removeprefix(base);file=(ROOT/path).resolve()
    return r.fulfill(body=injected,content_type='text/javascript') if path=='dist/game.js' else r.fulfill(body=file.read_bytes()) if file.is_relative_to(ROOT) and file.is_file() else r.abort()
   p.route(base+'**',route)
  p.set_content(h,wait_until='load',timeout=60000)
  count=0
  for level in (range(5,101,5) if which=='index.html' and not mobile else (5,25,55,100)):
   d=p.evaluate('v=>window.boss171(v)',level);a=d['start'];target=3 if level==100 else 1
   assert a['ready'] and a['target']==a['spawned']==a['leaders']==target and not a['done'],(which,level,d)
   assert d['active'] and d['leadersGone'] and d['count1']>=d['count0'] and d['count2']==d['count3'],(which,level,d)
   assert (not d['premature'] if d['count3'] else True) and d['win'] and d['ready'] and not d['once'] and d['stopped'],(which,level,d)
   if level<100:assert a['helpers']>=1,(level,d)
   count+=11
  for level in ((10,25,55,85,100) if which=='index.html' and not mobile else (25,100)):
   d=p.evaluate('v=>window.boss171(v,true)',level)
   assert d['active'] and d['spawned'] and d['after']>d['before'] and d['unchanged'],(which,level,d)
   assert d['old'] and 0<=d['old']['skin']<level//5-1 and d['old']['hp']>0 and d['stopped'] and not d['ready'],(which,level,d)
   count+=8
  for level in ((5,25,100) if which=='index.html' and not mobile else (25,100)):
   d=p.evaluate('v=>window.boss171(v,false,true)',level)
   assert d['before']==d['after'] and d['state']['initialized'] and d['state']['timer']==7.25 and d['state']['reinforcements']==6,(which,level,d)
   count+=4
  assert not errs,errs
  print(which,'mobile' if mobile else 'desktop',count,'PASS',flush=True)
  return count
 finally:ctx.close()
if __name__=='__main__':
 with sync_playwright() as p:
  b=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
  try:print('TOTAL',sum(run(b,f,m) for f in ('index.html','dev.html') for m in (False,True)),'PASS')
  finally:b.close()
