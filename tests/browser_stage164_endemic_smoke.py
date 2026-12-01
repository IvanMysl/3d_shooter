#!/usr/bin/env python3
"""Focused browser smoke of the real standalone and module builds."""
from pathlib import Path
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parents[1]
HOOK=r'''
window.__stage163Smoke=()=>{
 startGame(false,1);
 const results=[];
 for(const level of [9,24,37,56,64,79,88,99,100]){
  enterSector(level);
  const biome=endemicBlock(level),high=ceilingHeight()>=7.4;
  const pool=stage163EnemyPool(level);
  const a=spawnEnemy(biome.ground),b=biome.air&&level!==100?spawnEnemy(biome.air):null;
  results.push({level,high,ground:a?.type,air:b?.type,airborne:!!b?.airborne,
    pool:pool.length,locals:pool.filter(x=>x===biome.ground).length,
    style:sectorStyle,ceiling:ceilingHeight()});
 }
 return {build:GAME_BUILD,results,glReady,visualGround:Object.keys(endemicGroundMeshes).length,
  visualAir:Object.keys(airRobotVariantsLite).length};
};
'''
def test(browser,mobile=False):
 context=browser.new_context(viewport={'width':820 if mobile else 1280,'height':360 if mobile else 720},has_touch=mobile,is_mobile=mobile)
 try:
  page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  js=(R/'dist/game.js').read_text('utf8')
  html=(R/'index.html').read_text('utf8')
  assert html.count(js)==1
  split=js.rindex('})();');html=html.replace(js,js[:split]+HOOK+js[split:],1)
  page.set_content(html,wait_until='load',timeout=90000)
  page.set_default_timeout(90000)
  result=page.evaluate('window.__stage163Smoke()')
  assert int(result['build'])>=164,result
  if result['glReady']:
   assert result['visualGround']==10 and result['visualAir']==8,result
  else:
   assert result['visualGround']==0 and result['visualAir']==0,result
  assert not errors,errors[:3]
  for r in result['results']:
   assert r['ground'] and r['locals']>=4,r
   if r['air']:
    assert r['airborne']==r['high'],r
  print('BROWSER Stage164', 'mobile' if mobile else 'desktop',len(result['results']),'maps PASS')
 finally:context.close()
if __name__=='__main__':
 with sync_playwright() as p:
  browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
  try:
   for mobile in (False,True):test(browser,mobile)
  finally:browser.close()
