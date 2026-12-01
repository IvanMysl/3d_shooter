#!/usr/bin/env python3
"""Stage139 real runtime test: actual acceleration during a fall in both HTML builds."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.__jet139=function(){
 const prior=game;
 try{
  startGame(false,1);
  buildMap(15);game.p.x=spawnX;game.p.z=spawnZ;
  const p=game.p, floor=worldActorGround(p.x,p.z,.23,p.feetY);
  const models=JETPACK_CATALOG.map(j=>({acceleration:j.acceleration,drain:j.drain,maxRise:j.maxRise}));
  const trials=[];
  for(let kind=0;kind<2;kind++){
   Object.assign(p,{jetpackType:kind,jetpackLocked:false,jetpackHover:false,energy:80,maxEnergy:100,
     jetpackRegenApplied:0,feetY:floor+3,vy:-5,grounded:false,flying:false,flightUnlocked:true});
   input.keys.Space=true;input.jumpHeld=true;
   updateVertical(p,1/120);
   trials.push({kind,vy:p.vy,energy:p.energy,grounded:p.grounded,feetY:p.feetY,
    expectedVy:-5+(models[kind].acceleration-JUMP_GRAVITY)/120,
    expectedEnergy:80-models[kind].drain/120});
  }
  input.keys.Space=false;input.jumpHeld=false;
  return {models, trials,build:GAME_BUILD,ceiling:ceilingHeight(),jump:(JUMP_VELOCITY/4.8)**2};
 }finally{game=prior;input.keys.Space=false;input.jumpHeld=false;}
};
'''
def run(browser,which,mobile):
 ctx=browser.new_context(viewport={'width':800 if mobile else 1365,'height':360 if mobile else 768},
                         is_mobile=mobile,has_touch=mobile)
 try:
  page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  game=(ROOT/'dist/game.js').read_text('utf8');html=(ROOT/which).read_text('utf8')
  instrumented=game[:game.rindex('})();')]+HOOK+game[game.rindex('})();'):]
  if which=='index.html':
   assert html.count(game)==1;html=html.replace(game,instrumented,1)
  else:
   prefix='https://neon139.example/'
   html=html.replace('<head>',f'<head><base href="{prefix}">',1)
   def route(r):
    rel=r.request.url.removeprefix(prefix)
    if rel=='dist/game.js':return r.fulfill(status=200,body=instrumented,content_type='text/javascript')
    target=(ROOT/rel).resolve()
    if target.is_relative_to(ROOT) and target.is_file():return r.fulfill(status=200,body=target.read_bytes())
    return r.abort()
   page.route(prefix+'**',route)
  page.set_content(html,wait_until='load',timeout=60000)
  data=page.evaluate('window.__jet139()');n=0
  def test(cond,what):
   nonlocal n
   assert cond,f'{what}: {data}';n+=1
  test(int(data['build'])>=139,'version')
  test(abs(data['ceiling']-20.5)<1e-10,'boss ceiling')
  test(abs(data['jump']-1.2)<1e-10,'jump unchanged')
  for kind,(acc,rate,top) in enumerate(((22.5,9.6,6.0),(31.25,3.2,8.8),(0,16/15,0))):
   m=data['models'][kind]
   test(abs(m['acceleration']-acc)<1e-10,f'acc{kind}')
   test(abs(m['drain']-rate)<1e-10,f'drain{kind}')
   test(abs(m['maxRise']-top)<1e-10,f'limit{kind}')
  for trial in data['trials']:
   test(abs(trial['vy']-trial['expectedVy'])<1e-8,'velocity')
   test(abs(trial['energy']-trial['expectedEnergy'])<1e-8,'energy')
   test(trial['vy']<0,'gradual brake')
   test(not trial['grounded'],'still airborne')
  test(not errors,'js errors')
  print(which,'mobile' if mobile else 'desktop',n,'PASS')
  return n
 finally:ctx.close()
if __name__=='__main__':
 with sync_playwright() as p:
  browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
  try:
   n=0
   for which in ('index.html','dev.html'):
    for mobile in (False,True):n+=run(browser,which,mobile)
   print('Stage139 browser thrust',n,'PASS')
  finally:browser.close()
