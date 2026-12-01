#!/usr/bin/env python3
"""Actual HUD, boss damage, map geometry and browser input in both launchers.
Tests use deterministic/manual game frames; no renderer/physics mocks.
"""
from pathlib import Path
import os, json
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.stage212Test={
 level(n){
  let seed=212001+n;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  save.campaign.highestUnlocked=100;startGame(false,n);dc.splashUntil=0;
  const g=game,p=g.p;let checks=0;const check=(x,m)=>{checks++;if(!x)throw Error(n+': '+m);};
  check(!sectorMapActive()&&$('sectorMapLayer').hidden,'closed on start');
  check($('bossWrap').style.display==='none','no boss before spawn');
  g.waveDelay=0;spawnWave(.05);updateHud();
  const boss=g.boss;
  if(n%5===0){
   check(boss&&!boss.dead,'actual boss spawned');check($('bossWrap').style.display==='block','living bar');
   const title=$('bossTitle').textContent;check(!!title,'name');
   boss.hp=boss.maxhp*.47;updateHud();check(Math.abs(parseFloat($('bossFill').style.width)-47)<.001,'health exact');
   // Damage through real game combat path, not a presentation stub.
   p.crit=0;hurtEnemy(boss,1e9,{penetration:1});
   check(boss.dead,'boss killed');check($('bossWrap').style.display==='none'&&$('bossFill').style.width==='0%','immediate bar removal');
   check(g.boss===boss,'encounter reference retained');
   updateHud();check($('bossWrap').style.display==='none','no reappearance');
   if(n===100)check(g.enemies.filter(e=>e.megaMinion&&!e.dead).length===2,'lieutenants not affected');
   saveRun();startGame(true);updateHud();check($('bossWrap').style.display==='none','no stale bar on reload');
  }
  const before=JSON.stringify([game.sector,game.t,game.p.x,game.p.z,game.p.hp,game.p.energy,game.enemies.map(e=>[e.id,e.hp,e.x,e.z]),worldSolidCount]);
  const map=mapCells,grid=worldSolidGrid,mini=miniZoom;
  check(openSectorMap(),'open');check(sectorMapActive()&&sectorMapPauses()&&$('hud').inert&&!$('sectorMapLayer').hidden,'modal pause');
  const c=$('sectorMapCanvas'),rect=c.getBoundingClientRect();check(rect.width>=100&&Math.abs(rect.width-rect.height)<1,'square fitted map');
  check(c.width>=100&&c.width===c.height,'square backing');
  check(sectorMapView.zoom===1&&sectorMapView.x===0&&sectorMapView.z===0,'whole sector');
  const ctx=c.getContext('2d'),bytes=ctx.getImageData(0,0,c.width,c.height).data,colors=new Set();
  for(let i=0;i<bytes.length;i+=64)colors.add((bytes[i]<<16)|(bytes[i+1]<<8)|bytes[i+2]);
  check(colors.size>=5,'not blank / meaningful colors');
  check(sectorMapSolidsCache?.count===worldSolidCount&&sectorMapSolidsCache.items.length===worldSolidCount,'registered physical boxes represented');
  sectorMapZoom(2);check(sectorMapView.zoom>1,'zoom');sectorMapPan(-1e6,1e6);check(sectorMapView.x===0&&Math.abs(sectorMapView.z-(mapSize-mapSize/sectorMapView.zoom))<1e-7,'clamped pan');
  sectorMapReset(true);check(sectorMapView.x<=game.p.x&&game.p.x<=sectorMapView.x+mapSize/sectorMapView.zoom&&sectorMapView.z<=game.p.z&&game.p.z<=sectorMapView.z+mapSize/sectorMapView.zoom,'center player visible');
  $('sectorMapSlice').click();check(sectorMapView.slice,'height slice');
  // Real frame entry point must freeze gameplay, not merely show an overlay.
  frame(lastFrame+16);frame(lastFrame+16);
  check(before===JSON.stringify([game.sector,game.t,game.p.x,game.p.z,game.p.hp,game.p.energy,game.enemies.map(e=>[e.id,e.hp,e.x,e.z]),worldSolidCount]),'view is read-only and freezes actual frame');
  check(mapCells===map&&worldSolidGrid===grid&&miniZoom===mini,'same map / mini mode');
  check(closeSectorMap()&&!sectorMapActive()&&$('sectorMapLayer').hidden&&!$('hud').inert,'close');
  check(sectorMapSolidsCache===null,'release cache');
  return {n,checks,colors:colors.size,boxes:worldSolidCount,side:rect.width,boss:!!boss};
 },
 info(){return {active:sectorMapActive(),mini:miniZoom,zoom:sectorMapView.zoom,x:sectorMapView.x,z:sectorMapView.z,keys:Object.keys(input.keys).filter(k=>input.keys[k]),fire:input.fire,hidden:$('sectorMapLayer').hidden,paused:game?.state,sector:game?.sector}},
 transition(n){enterSector(n);return this.info()},
 open(){return openSectorMap()},
 close(){return closeSectorMap()},
 menu(){menu();return this.info()},
 reload(){saveRun();startGame(true);return this.info()}
};
'''
def run(browser,form,mobile,levels):
 ctx=browser.new_context(viewport={'width':820 if mobile else 1280,'height':360 if mobile else 720},is_mobile=mobile,has_touch=mobile,device_scale_factor=2 if mobile else 1)
 try:
  pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  js=(ROOT/'dist/game.js').read_text();html=(ROOT/form).read_text();i=js.rindex('})();');injected=js[:i]+HOOK+js[i:]
  html=html.replace('<head>','<head><script>window.requestAnimationFrame=()=>0;</script>',1)
  if form=='index.html':html=html.replace(js,injected,1)
  else:
   base='https://stage212.test/'
   html=html.replace('<head>',f'<head><base href="{base}">',1)
   def route(r):
    rel=r.request.url.removeprefix(base)
    if rel=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
    p=(ROOT/rel).resolve();return r.fulfill(path=p) if p.is_relative_to(ROOT) and p.is_file() else r.abort()
   pg.route(base+'**',route)
  pg.set_content(html,wait_until='load',timeout=90000)
  checks=0
  for n in levels:
   a=pg.evaluate('n=>stage212Test.level(n)',n);checks+=a['checks'];print(json.dumps(a),flush=True)
  def state():return pg.evaluate('stage212Test.info()')
  a=state();radar=pg.locator('#minimap')
  if mobile:radar.tap()
  else:radar.click()
  pg.wait_for_timeout(390);assert state()['mini']!=a['mini'] and not state()['active'],state();checks+=1
  a=state()
  if mobile:
   radar.tap();radar.tap()
  else:radar.dblclick(delay=40)
  assert state()['active'] and state()['mini']==a['mini'],state();checks+=1
  pg.wait_for_timeout(400);assert state()['mini']==a['mini'],state();checks+=1
  pg.locator('#sectorMapZoomIn').click();assert state()['zoom']>1;checks+=1
  c=pg.locator('#sectorMapCanvas');b=c.bounding_box();assert b and abs(b['width']-b['height'])<1;checks+=1
  # Real desktop drag and wheel; mobile zoom controls and taps.
  if not mobile:
   before=state();pg.mouse.move(b['x']+b['width']/2,b['y']+b['height']/2);pg.mouse.wheel(0,-200);assert state()['zoom']>before['zoom'];checks+=1
   before=state();pg.mouse.down();pg.mouse.move(b['x']+b['width']/2+40,b['y']+b['height']/2+25,steps=3);pg.mouse.up();assert state()['x']<before['x'] and state()['z']<before['z'];checks+=1
   pg.keyboard.press('KeyW');pg.keyboard.press('KeyE');assert not state()['keys'] and not state()['fire'];checks+=1
  pg.locator('#sectorMapCenter').click();assert state()['zoom']>=1;checks+=1
  pg.locator('#sectorMapClose').click();assert not state()['active'];checks+=1
  pg.keyboard.press('KeyM');pg.keyboard.press('KeyM');assert state()['active'];checks+=1
  pg.keyboard.press('Escape');assert not state()['active'] and state()['paused']=='playing';checks+=1
  pg.keyboard.press('Shift+KeyM');assert not state()['active'];checks+=1
  pg.keyboard.press('KeyM');pg.keyboard.press('KeyM');pg.evaluate('stage212Test.transition(1)');assert not state()['active'] and state()['hidden'];checks+=1
  pg.keyboard.press('KeyM');pg.keyboard.press('KeyM');pg.evaluate('stage212Test.reload()');assert not state()['active'];checks+=1
  pg.keyboard.press('KeyM');pg.keyboard.press('KeyM');pg.evaluate('stage212Test.menu()');assert not state()['active'];checks+=1
  assert not errors,errors
  print(json.dumps({'form':form,'mobile':mobile,'levels':len(levels),'checks':checks,'pageErrors':errors}),flush=True)
 finally:ctx.close()
if __name__=='__main__':
 levels=[int(x) for x in os.getenv('LEVELS','1,5,45,95,100').split(',')]
 with sync_playwright() as pw:
  b=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-webgl'])
  try:run(b,os.getenv('FORM','index.html'),bool(os.getenv('MOBILE')),levels)
  finally:b.close()
