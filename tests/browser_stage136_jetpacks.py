#!/usr/bin/env python3
"""Stage136 real game UI, campaign energy, hold-to-thrust, hover and gravity flight."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.__jet136={
 shop(){
  mpMatchAbort();menu();save.credits=18000;
  save.jetpacks={owned:[false,false,false],equipped:-1};save.bodyArmor.equipped=-1;
  normalizeLoadoutSave();hangar('jetpacks');
  const sections=[...document.querySelectorAll('.gearCategory')].map(e=>({id:e.dataset.section,opened:e.open}));
  const names=JETPACK_CATALOG.map(j=>j.name);
  let purchases=[];
  for(let i=0;i<3;i++){
   const btn=document.querySelector(`[data-buy-pack="${i}"]`);if(!btn)throw Error('missing buy pack '+i);
   btn.click();purchases.push({i,owned:save.jetpacks.owned[i],equipped:save.jetpacks.equipped,armor:save.bodyArmor.equipped,
     open:document.querySelector('[data-section="jetpacks"]')?.open});
  }
  save.bodyArmor.owned[9]=0;
  hangar('armor');const equip=document.querySelector('[data-equip-armor="9"]');equip?.click();
  const armor={armor:save.bodyArmor.equipped,jetpack:save.jetpacks.equipped};
  document.querySelector('[data-section="jetpacks"]').open=true;
  document.querySelector('[data-equip-pack="1"]').click();
  const pack={armor:save.bodyArmor.equipped,jetpack:save.jetpacks.equipped};
  return {sections,names,purchases,armor,pack,catalog:JETPACK_CATALOG.map(p=>({price:p.price,drain:p.drain})),
   jumpHeightRatio:(JUMP_VELOCITY*JUMP_VELOCITY)/(4.8*4.8)};
 },
 physics(){
  startGame(false,1);if(!game||game.state!=='playing')return {error:'game did not start'};
  const p=game.p;game.enemies=[];game.spawned=game.target;
  const startFloor=worldActorGround(p.x,p.z,.23,p.feetY);const data={floor:startFloor};
  p.jetpackType=0;p.flightUnlocked=true;p.grounded=false;p.feetY=startFloor+12;p.vy=-7;p.energy=p.maxEnergy;
  input.keys.Space=true;input.jumpHeld=true;
  const basicBefore=p.vy;updateVertical(p,1/60);
  data.basic={before:basicBefore,after:p.vy,stillFalling:p.vy<0,y:p.feetY,energy:p.energy};
  p.jetpackType=1;p.jetpackHover=false;p.vy=-7;p.feetY=startFloor+12;p.grounded=false;p.energy=p.maxEnergy;
  updateVertical(p,1/60);data.enhanced={after:p.vy,energy:p.energy};
  input.keys.Space=false;input.jumpHeld=false;
  p.jetpackHover=true;p.vy=-8;p.feetY=startFloor+13;p.grounded=false;p.energy=p.maxEnergy;
  updateVertical(p,1/60);const hoverAfterFirst=p.vy;
  for(let i=0;i<26;i++)updateVertical(p,1/60);
  data.hover={initial:-8,afterFirst:hoverAfterFirst,after26:p.vy,energy:p.energy};
  // Simulate the game frame after a large passive recharge: powered thrust
  // must cancel the regeneration instead of using it as free engine fuel.
  p.jetpackType=0;p.jetpackHover=false;p.jetpackLocked=false;p.feetY=startFloor+12;
  p.grounded=false;p.vy=-1;p.energy=81.5;p.jetpackRegenApplied=1.5;
  input.keys.Space=true;updateVertical(p,1/60);
  data.regenCancellation={energy:p.energy,expected:80-JETPACK_CATALOG[0].drain/60};
  p.jetpackType=0;p.jetpackHover=false;p.jetpackLocked=false;p.energy=1.5;p.jetpackRegenApplied=0;
  input.keys.Space=true;p.vy=-1;p.feetY=startFloor+10;p.grounded=false;
  for(let i=0;i<20;i++)updateVertical(p,1/60);
  data.exhaust={energy:p.energy,locked:p.jetpackLocked};
  p.energy=19;p.jetpackRegenApplied=0;
  updateVertical(p,1/60);data.recovery={locked:p.jetpackLocked,energy:p.energy};
  input.keys.Space=false;
  p.jetpackType=2;p.energy=3;p.jetpackLocked=false;p.flying=false;p.grounded=true;p.feetY=startFloor;
  toggleFlight();data.gravityOn={flying:p.flying};
  for(let i=0;i<240;i++)updateVertical(p,1/60);
  data.gravityOff={flying:p.flying,energy:p.energy,locked:p.jetpackLocked};
  p.jetpackType=1;p.flying=false;p.jetpackHover=false;p.energy=100;
  refreshFlightButtons();
  const btn=$('flightToggle');
  btn.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:73,pointerType:'touch'}));
  data.touchDown={active:input.flyUp,text:btn.textContent};
  btn.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:73,pointerType:'touch'}));
  data.touchUp={active:input.flyUp};
  $('hoverToggle').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:74,pointerType:'touch'}));
  data.touchHover={hover:p.jetpackHover};
  input.keys.Space=false;input.jumpHeld=false;input.flyUp=false;
  return data;
 },
 importOld(){
  save.jetpacks={owned:[true,true,true],equipped:2};
  save.jetpacks={owned:[],equipped:-1};normalizeLoadoutSave();
  return {equipped:jetpackEquipped(),inventory:save.jetpacks.owned};
 }
};
'''

def run(browser,which,mobile):
 context=browser.new_context(viewport={'width':(800 if mobile else 1365),'height':(360 if mobile else 768)},is_mobile=mobile,has_touch=mobile)
 page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 try:
  game=(ROOT/'dist/game.js').read_text('utf-8');html=(ROOT/which).read_text('utf-8')
  instrumented=game[:game.rindex('})();')]+HOOK+game[game.rindex('})();'):]
  if which=='index.html':
   assert html.count(game)==1
   html=html.replace(game,instrumented,1)
  else:
   prefix='https://neon136.test/'
   html=html.replace('<head>',f'<head><base href="{prefix}">',1)
   def router(route):
    rel=route.request.url.removeprefix(prefix)
    if rel=='dist/game.js':return route.fulfill(status=200,body=instrumented,content_type='text/javascript')
    path=(ROOT/rel).resolve()
    if path.is_relative_to(ROOT) and path.is_file():return route.fulfill(status=200,body=path.read_bytes(),content_type='text/css' if rel.endswith('.css') else 'text/javascript')
    return route.abort()
   page.route(prefix+'**',router)
  page.set_content(html,wait_until='load',timeout=60000)
  shop=page.evaluate('window.__jet136.shop()')
  assert [s['id'] for s in shop['sections']]==['jetpacks','armor'],shop
  assert shop['sections'][0]['opened'] and len(shop['names'])==3,shop
  assert shop['catalog'][0]['price']<shop['catalog'][1]['price']<shop['catalog'][2]['price']<6900
  assert abs(shop['catalog'][0]['drain']-9.6)<1e-12 and abs(shop['catalog'][1]['drain']-3.2)<1e-12 and abs(shop['catalog'][2]['drain']-16/15)<1e-12
  assert all(v['owned'] and v['equipped']==v['i'] and v['armor']==-1 and v['open'] for v in shop['purchases']),shop
  assert shop['armor']=={'armor':9,'jetpack':-1} and shop['pack']=={'armor':-1,'jetpack':1},shop
  assert abs(shop['jumpHeightRatio']-1.2)<1e-10,shop
  physics=page.evaluate('window.__jet136.physics()')
  assert physics['basic']['before']<physics['basic']['after']<0,physics
  assert physics['enhanced']['after']>physics['basic']['after'],physics
  assert -8<physics['hover']['afterFirst']<-4 and physics['hover']['after26']>physics['hover']['afterFirst'],physics
  assert physics['exhaust']['locked'] and physics['gravityOn']['flying'] and not physics['gravityOff']['flying'] and physics['gravityOff']['locked'],physics
  assert physics['recovery']['locked'] is False,physics
  assert abs(physics['regenCancellation']['energy']-physics['regenCancellation']['expected'])<1e-9,physics
  if mobile:assert physics['touchDown']['active'] and not physics['touchUp']['active'] and physics['touchHover']['hover'],physics
  clean=page.evaluate('window.__jet136.importOld()')
  assert clean['equipped']==-1 and clean['inventory']==[False,False,False],clean
  assert not errors,errors
  print(which,'mobile' if mobile else 'desktop','PASS 30',physics['basic'],physics['hover'])
  return 30
 finally:context.close()
if __name__=='__main__':
 with sync_playwright() as p:
  launch={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage']}
  if os.path.isfile('/usr/bin/chromium'):launch['executable_path']='/usr/bin/chromium'
  browser=p.chromium.launch(**launch)
  try:
   total=sum(run(browser,file,m) for file in ['index.html','dev.html'] for m in [False,True]);print('Stage136',total,'PASS')
  finally:browser.close()
