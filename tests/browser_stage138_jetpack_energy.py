#!/usr/bin/env python3
"""Stage138: real game JS, HUD/shop and pack drain in desktop/mobile, index/dev."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.__jet138=function(){
 const prior=game;
 try{
  const data={rates:JETPACK_CATALOG.map(v=>v.drain),cards:[],sim:[],recharge:[],version:GAME_BUILD};
  const locale=JETPACK_CATALOG.map(v=>v.drain.toLocaleString('ru-RU',{maximumFractionDigits:4}));
  hangar('jetpacks');
  data.shop=document.querySelector('[data-section="jetpacks"]')?.innerText||'';
  data.sections=[...document.querySelectorAll('.gearCategory')].map(e=>e.dataset.section);
  for(let kind=0;kind<3;kind++){
   let p={jetpackType:kind,energy:75,maxEnergy:100,jetpackLocked:false,jetpackRegenApplied:0,flying:kind===2};
   for(let i=0;i<120;i++){
    const dt=1/120,applied=16*dt;
    p.energy+=applied;p.jetpackRegenApplied=applied;
    jetpackConsume(p,dt);
   }
   data.cards.push({remaining:p.energy,expected:75-JETPACK_CATALOG[kind].drain,label:locale[kind]});
  }
  startGame(false,1);
  const p=game.p;
  const floor=worldActorGround(p.x,p.z,.23,p.feetY);
  for(let kind=0;kind<3;kind++){
   p.jetpackType=kind;p.flightUnlocked=true;p.grounded=false;p.feetY=floor+9;
   p.vy=-2;p.energy=80;p.maxEnergy=100;p.jetpackLocked=false;p.jetpackHover=false;
   p.jetpackRegenApplied=0;p.flying=kind===2;
   input.keys.Space=kind!==2;input.jumpHeld=kind!==2;input.flyUp=false;
   for(let i=0;i<60;i++)updateVertical(p,1/60);
   data.sim.push({energy:p.energy,expected:80-JETPACK_CATALOG[kind].drain,
     locked:p.jetpackLocked,flight:kind===2?p.flying:true});
  }
  input.keys.Space=false;input.jumpHeld=false;
  for(let kind=0;kind<3;kind++){
   p.jetpackType=kind;p.jetpackLocked=false;p.energy=JETPACK_CATALOG[kind].drain/120;
   p.flying=kind===2;p.jetpackRegenApplied=0;
   jetpackConsume(p,1/60);
   const zero={energy:p.energy,locked:p.jetpackLocked,flight:p.flying};
   p.energy=17.99;
   const locked=jetpackFuelBlocked(p);
   p.energy=18;
   const unlocked=!jetpackFuelBlocked(p);
   data.recharge.push({zero,locked,unlocked});
  }
  return data;
 }finally{game=prior;input.keys.Space=false;input.jumpHeld=false;}
};
'''
def check_profile(page,which,mobile):
 game=(ROOT/'dist/game.js').read_text('utf8')
 html=(ROOT/which).read_text('utf8')
 instrumented=game[:game.rindex('})();')]+HOOK+game[game.rindex('})();'):]
 if which=='index.html':
  assert html.count(game)==1
  html=html.replace(game,instrumented,1)
 else:
  prefix='https://neon138.example/'
  html=html.replace('<head>',f'<head><base href="{prefix}">',1)
  def route(request):
   rel=request.request.url.removeprefix(prefix)
   if rel=='dist/game.js':return request.fulfill(status=200,body=instrumented,content_type='text/javascript')
   target=(ROOT/rel).resolve()
   if target.is_relative_to(ROOT) and target.is_file():return request.fulfill(status=200,body=target.read_bytes())
   return request.abort()
  page.route(prefix+'**',route)
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content(html,wait_until='load',timeout=60000)
 data=page.evaluate('window.__jet138()')
 count=0
 def yes(condition,detail):
  nonlocal count
  assert condition,detail
  count+=1
 yes(data['version']=='140',data)
 yes(data['sections']==['jetpacks','armor'],data)
 for i,drain in enumerate([9.6,3.2,16/15]):
  yes(abs(data['rates'][i]-drain)<1e-12,data)
  yes(data['cards'][i]['label'] in data['shop'],data)
  yes(abs(data['cards'][i]['remaining']-data['cards'][i]['expected'])<1e-9,data)
  yes(abs(data['sim'][i]['energy']-data['sim'][i]['expected'])<1e-9,data)
  yes(not data['sim'][i]['locked'] and data['sim'][i]['flight'],data)
  yes(data['recharge'][i]['zero']['energy']<1e-7 and data['recharge'][i]['zero']['locked'],data)
  yes(data['recharge'][i]['locked'] and data['recharge'][i]['unlocked'],data)
 yes(not errors,errors)
 print(which,'mobile' if mobile else 'desktop',count,'PASS')
 return count
if __name__=='__main__':
 with sync_playwright() as p:
  browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
  try:
   count=0
   for file in ('index.html','dev.html'):
    for mobile in (False,True):
     ctx=browser.new_context(viewport={'width':800 if mobile else 1365,'height':360 if mobile else 768},is_mobile=mobile,has_touch=mobile)
     try:count+=check_profile(ctx.new_page(),file,mobile)
     finally:ctx.close()
   print('Stage138 browser energy:',count,'PASS')
  finally:browser.close()
