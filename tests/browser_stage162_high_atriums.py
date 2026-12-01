#!/usr/bin/env python3
"""Stage162 smoke test of real campaign maps, both HTML launchers and mobile profile."""
from pathlib import Path
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parents[1]
HOOK=r'''
window.__stage162Audit=()=>{
 startGame(false,1);
 const out=[];
 for(const level of [1,20,24,27,31,44,48,63,66,74,76,81,84,86,92,94,96,99,100]){
  enterSector(level);
  const roof=ceilingHeight(),sky=stage162SkyPlan(level),physical=[];
  if(sky){
   for(const s of stage162SkySpecs){
    const deck=deckAtCell(s.x,s.z),support=supportHeight({feetY:s.y+.02},s.x+.5,s.z+.5);
    physical.push({deck,support,roofClear:roof-s.y,walkable:mapCells[s.z][s.x]===0});
   }
  }
  const world=worldSolidCount;
  const hasSkyProps=sky?stage162HighProps(level).length:0;
  out.push({level,roof,sky:sky?.name||null,tiles:stage162SkySpecs.length,
   props:hasSkyProps,physical,world,gameLevel:game.sector});
 }
 return {build:GAME_BUILD,results:out};
};
'''
def run(browser,form,mobile):
 context=browser.new_context(viewport={'width':820 if mobile else 1280,'height':360 if mobile else 720},is_mobile=mobile,has_touch=mobile)
 try:
  page=context.new_page();errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  js=(R/'dist/game.js').read_text('utf8');html=(R/form).read_text('utf8')
  patch=js[:js.rindex('})();')]+HOOK+js[js.rindex('})();'):]
  if form=='index.html':
   assert html.count(js)==1
   html=html.replace(js,patch,1)
  else:
   base='https://stage162.test/'
   html=html.replace('<head>',f'<head><base href="{base}">',1)
   def route(r):
    path=r.request.url.removeprefix(base)
    if path=='dist/game.js':return r.fulfill(body=patch,content_type='text/javascript')
    f=(R/path).resolve()
    if f.is_relative_to(R) and f.is_file():return r.fulfill(body=f.read_bytes())
    return r.abort()
   page.route(base+'**',route)
  page.set_content(html,wait_until='load',timeout=90000)
  d=page.evaluate('window.__stage162Audit()');n=0
  def ck(test,message):
   nonlocal n
   assert test,f'{form} mobile={mobile}: {message}, errs={errors[:2]}';n+=1
  ck(int(d['build'])>=162,'correct game version')
  ck(len(d['results'])==19,'19 representative levels')
  for result in d['results']:
   lev=result['level'];ck(result['gameLevel']==lev,'level entered '+str(lev))
   if lev<=20:continue
   if lev==100:ck(result['roof']==42,'mega finale stays 42m');continue
   ck(result['roof']>=15.4,'converted arena height '+str(lev))
   ck(result['tiles']>=12,'functional high decks '+str(lev))
   ck(result['props']>=5,'physical overhead architecture '+str(lev))
   ck(result['world']>=result['props'],'overhead props registered physical '+str(lev))
   ck(all(v['walkable'] and v['roofClear']>2.3 and abs(v['support']-v['deck'])<.002 for v in result['physical']),
      'high deck landing and headroom '+str(lev))
  ck(not errors,'no browser JavaScript errors')
  print(form,'mobile',mobile,n,'PASS')
  return n
 finally:context.close()
if __name__=='__main__':
 with sync_playwright() as p:
  browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
  try:print('TOTAL',sum(run(browser,f,m) for f in ('index.html','dev.html') for m in (False,True)),'PASS')
  finally:browser.close()
