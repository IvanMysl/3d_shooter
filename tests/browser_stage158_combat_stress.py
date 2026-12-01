#!/usr/bin/env python3
"""Stage158: multi-actor live AI with indoor sentries and a flying finale boss."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.__stage158Stress=()=>{
 startGame(false,1);enterSector(100);
 const g=game,p=g.p,c=FINAL_ARENA_SIZE/2;
 p.x=c;p.z=c-19;p.feetY=0;p.grounded=true;p.iframes=99999;
 g.waveDelay=0;spawnWave(.05);
 const first=g.enemies.filter(e=>e.buildingGuard).length;
 let hits=0,shots=0,minY=999,maxY=-1;
 for(let i=0;i<240;i++){
  g.t+=.033;updateEnemies(.033);
  if(i%8===0)for(const e of g.enemies)if(!e.dead&&
   worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e)))hits++;
  if(g.boss){minY=Math.min(minY,g.boss.feetY);maxY=Math.max(maxY,g.boss.feetY);}
  shots+=g.bullets.filter(b=>b.megaBomb).length;g.bullets=[];
 }
 const upper=g.enemies.find(e=>e.buildingGuard==='NW');
 p.x=upper.x+2.5;p.z=upper.z;p.feetY=upper.feetY;
 for(let i=0;i<140;i++){
  g.t+=.033;updateEnemies(.033);
  if(i%8===0)for(const e of g.enemies)if(!e.dead&&
    worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e)))hits++;
  g.bullets=[];
 }
 return {first,hits,shots,minY,maxY,awake:upper.guardAwake,
  total:g.enemies.filter(e=>!e.dead).length,
  minorAir:g.enemies.filter(e=>!e.dead&&e.airborne&&!e.boss).length};
};
'''

def run(browser,filename,mobile):
 ctx=browser.new_context(viewport={'width':820 if mobile else 1365,'height':360 if mobile else 768},
                        is_mobile=mobile,has_touch=mobile)
 try:
  pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  js=(ROOT/'dist/game.js').read_text();html=(ROOT/filename).read_text()
  injected=js[:js.rindex('})();')]+HOOK+js[js.rindex('})();'):]
  if filename=='index.html':html=html.replace(js,injected,1)
  else:
   base='https://stress158.test/'
   html=html.replace('<head>',f'<head><base href="{base}">',1)
   def route(r):
    rel=r.request.url.removeprefix(base)
    if rel=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
    f=(ROOT/rel).resolve()
    return r.fulfill(body=f.read_bytes()) if f.is_relative_to(ROOT) and f.is_file() else r.abort()
   pg.route(base+'**',route)
  pg.set_content(html,wait_until='load',timeout=90000)
  pg.set_default_timeout(120000)
  info=pg.evaluate('window.__stage158Stress()')
  # Stage174: 16 initial building guards + 3 original bosses + 1 minor
  # flying escort. Verify the new aircraft, not just the sum.
  assert info['first']==16 and info['total']==20 and info['minorAir']==1,info
  assert info['hits']==0,info
  assert info['shots']>0 and info['maxY']-info['minY']>4,info
  assert info['awake'] is True,info
  assert not errors,errors
  print(filename,'mobile='+str(mobile),info,'PASS')
  return 6
 finally:ctx.close()

if __name__=='__main__':
 with sync_playwright() as p:
  b=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
  try:
   checks=sum(run(b,f,m) for f in ('index.html','dev.html') for m in (False,True))
   print('STAGE158 COMBAT STRESS',checks,'PASS')
  finally:b.close()
