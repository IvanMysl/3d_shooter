#!/usr/bin/env python3
"""Stage162 old checkpoints on newly vertical levels restart safely, retaining earnings."""
from pathlib import Path
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parents[1]
HOOK=r'''
window.__stage162SaveCheck=(lev)=>{
 startGame(false,1);enterSector(lev);
 game.p.hp=79;game.p.energy=54;
 game.spawned=5;game.target=12;
 save.credits=823;save.kills=18;
 saveRun();
 save.checkpoint.mapSchema='v18';
 save.checkpoint.live.spawned=5;
 save.checkpoint.live.enemies=[];
 save.checkpoint.player.x=spawnX+2;
 save.checkpoint.player.z=spawnZ+2;
 const expected=stage162Converted(lev);
 startGame(true);
 return {sector:game.sector,roof:ceilingHeight(),schema:save.checkpoint?.mapSchema,
  spawned:game.spawned,player:{x:game.p.x,z:game.p.z},spawn:{x:spawnX,z:spawnZ},
  credits:save.credits,kills:save.kills,expected};
};
'''
def run(browser,form,mobile):
 c=browser.new_context(viewport={'width':820 if mobile else 1280,'height':360 if mobile else 720},is_mobile=mobile,has_touch=mobile)
 try:
  page=c.new_page();errs=[];page.on('pageerror',lambda e:errs.append(str(e)))
  js=(R/'dist/game.js').read_text('utf8');html=(R/form).read_text('utf8');patch=js[:js.rindex('})();')]+HOOK+js[js.rindex('})();'):]
  if form=='index.html':
   assert html.count(js)==1
   html=html.replace(js,patch,1)
  else:
   base='https://stage162saves.test/'
   html=html.replace('<head>',f'<head><base href="{base}">',1)
   def route(r):
    name=r.request.url.removeprefix(base)
    if name=='dist/game.js':return r.fulfill(body=patch,content_type='text/javascript')
    f=(R/name).resolve()
    return r.fulfill(body=f.read_bytes()) if f.is_relative_to(R) and f.is_file() else r.abort()
   page.route(base+'**',route)
  page.set_content(html,wait_until='load',timeout=90000)
  n=0
  for level in (24,44,81,99):
   d=page.evaluate('lev=>window.__stage162SaveCheck(lev)',level)
   assert d['sector']==level and d['expected'] and d['schema']=='v35',d;n+=3
   assert d['spawned']==0 and abs(d['player']['x']-d['spawn']['x'])<.001 and abs(d['player']['z']-d['spawn']['z'])<.001,d;n+=3
   assert d['roof']>=15.4 and d['credits']==823 and d['kills']==18,d;n+=3
  assert not errs,errs;n+=1
  print(form,'mobile',mobile,n,'PASS')
  return n
 finally:c.close()
if __name__=='__main__':
 with sync_playwright() as p:
  browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
  try:print('TOTAL',sum(run(browser,f,m) for f in ('index.html','dev.html') for m in (False,True)),'PASS')
  finally:browser.close()
