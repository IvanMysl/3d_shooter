#!/usr/bin/env python3
"""Resting building sentries skip servo animation, then wake normally."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.__stage159Sentry=()=>{
 startGame(false,1);enterSector(100);const g=game,p=g.p;
 g.waveDelay=0;spawnWave(.05);p.iframes=99999;
 const sentry=g.enemies.find(e=>e.buildingGuard==='NW');
 const pose=()=>[sentry.robotYaw,sentry.robotEyeYaw,sentry.robotCycle,
  sentry.robotMotion,sentry.robotStrafe,sentry.robotLean];
 const before=pose(),coords=[sentry.x,sentry.z,sentry.feetY];
 for(let i=0;i<120;i++){g.t+=.016;updateEnemies(.016);}
 const after=pose(),stationary=coords[0]===sentry.x&&coords[1]===sentry.z&&coords[2]===sentry.feetY;
 p.x=sentry.x+2.3;p.z=sentry.z;p.feetY=sentry.feetY;
 for(let i=0;i<4;i++){g.t+=.016;updateEnemies(.016);}
 return {build:GAME_BUILD,before,after,awake:sentry.guardAwake,
  scene:g.enemies.filter(e=>e.buildingGuard).length,
  stationary,
  headRotation:sentry.robotEyeYaw!==after[1]};
};
'''

def run(b,form,mobile):
 ctx=b.new_context(viewport={'width':820 if mobile else 1320,'height':360 if mobile else 768},is_mobile=mobile,has_touch=mobile)
 try:
  pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  js=(ROOT/'dist/game.js').read_text();html=(ROOT/form).read_text()
  injected=js[:js.rindex('})();')]+HOOK+js[js.rindex('})();'):]
  if form=='index.html':html=html.replace(js,injected,1)
  else:
   base='https://sleep159.test/';html=html.replace('<head>',f'<head><base href="{base}">',1)
   def route(r):
    rel=r.request.url.removeprefix(base)
    if rel=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
    f=(ROOT/rel).resolve();return r.fulfill(body=f.read_bytes()) if f.is_relative_to(ROOT) and f.is_file() else r.abort()
   pg.route(base+'**',route)
  pg.set_content(html,wait_until='load',timeout=90000)
  d=pg.evaluate('window.__stage159Sentry()')
  assert int(d['build'])>=160 and d['scene']==16,d
  assert d['before']==d['after'] and d['stationary'],d
  assert d['awake'] and d['headRotation'],d
  assert not errors,errors
  print(f'{form} touch={mobile}: 7 PASS')
  return 7
 finally:ctx.close()

if __name__=='__main__':
 with sync_playwright() as p:
  b=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
  try:print('STAGE159 SENTRY',sum(run(b,f,m) for f in ['index.html','dev.html'] for m in [False,True]),'PASS')
  finally:b.close()
