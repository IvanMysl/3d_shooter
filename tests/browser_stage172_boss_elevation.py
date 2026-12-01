#!/usr/bin/env python3
"""Actual bundled-game browser checks of large-robot 70-degree 3D shooting."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.stage172BossFire=function(level){
 startGame(false,1);enterSector(level);const g=game;g.waveDelay=0;spawnWave(.016);
 let e=g.enemies.find(v=>v.boss&&!v.megaBoss&&!v.dead);
 if(!e)throw Error('No ground boss in sector '+level);
 const isLegacy=!!e.megaMinion||!!e.legacyBoss;
 const original=e.feetY,shots=[];
 for(const delta of [0,4,10,18,32,-12]){
  g.p.x=e.x+8;g.p.z=e.z;g.p.feetY=original+delta;g.p.slowBullets=1;
  for(const pattern of [0,1,2,3,5,6,7]){
   g.bullets=[];enemyFire(e,pattern);
   const a=g.bullets.map(b=>({pitch:Math.atan2(b.vy,Math.hypot(b.vx,b.vz))*180/Math.PI,
     speed:Math.hypot(b.vx,b.vy,b.vz),life:b.life,vy:b.vy,vx:b.vx,vz:b.vz,
     from:b.from}));
   shots.push({delta,pattern,shots:a});
  }
 }
 return {level,isLegacy,shots,build:GAME_BUILD};
};
'''

def check(browser,which,mobile,levels):
 ctx=browser.new_context(viewport={'width':820 if mobile else 1280,'height':360 if mobile else 720},is_mobile=mobile,has_touch=mobile)
 try:
  page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  js=(ROOT/'dist/game.js').read_text(encoding='utf-8');html=(ROOT/which).read_text(encoding='utf-8')
  injected=js[:js.rindex('})();')]+HOOK+js[js.rindex('})();'):]
  if which=='index.html':html=html.replace(js,injected,1)
  else:
   base='https://stage172.test/';html=html.replace('<head>',f'<head><base href="{base}">',1)
   def route(r):
    name=r.request.url.removeprefix(base);f=(ROOT/name).resolve()
    if name=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
    return r.fulfill(body=f.read_bytes()) if f.is_file() and f.is_relative_to(ROOT) else r.abort()
   page.route(base+'**',route)
  page.set_content(html,wait_until='load',timeout=60000)
  total=0
  for level in levels:
   res=page.evaluate('level=>window.stage172BossFire(level)',level)
   assert int(res['build'])>=172,(which,level,res['build'])
   assert len(res['shots'])==42,(which,level,len(res['shots']))
   for item in res['shots']:
    delta=item['delta'];pattern=item['pattern'];radial=pattern in (1,3,5)
    assert item['shots'],(level,delta,pattern)
    for shot in item['shots']:
     angle=shot['pitch']
     assert -70.0001<=angle<=70.0001,(level,delta,pattern,angle)
     assert shot['speed']>0 and 7-1e-7<=shot['life']<=13.0001,(level,delta,pattern,shot)
     assert shot['from']=='enemy',(level,delta,pattern)
     if delta==0 and radial:assert abs(angle)<1e-7,(level,delta,pattern,angle)
     if delta>=10:assert angle>40,(level,delta,pattern,angle)
     if delta==-12:assert angle<-40,(level,delta,pattern,angle)
     total+=5
  assert not errors,errors
  print(which,'mobile' if mobile else 'desktop',len(levels),'levels',total,'PASS',flush=True)
  return total
 finally:ctx.close()
if __name__=='__main__':
 with sync_playwright() as pl:
  br=pl.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
  try:
   total=check(br,'index.html',False,range(5,101,5))
   total+=check(br,'index.html',True,[5,25,55,75,95,100])
   total+=check(br,'dev.html',False,[10,55,100])
   total+=check(br,'dev.html',True,[25,100])
   print('STAGE172 browser',total,'PASS',flush=True)
  finally:br.close()
