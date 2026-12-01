"""Exercise the actual IIFE robot accessory rig in Chromium on PC/mobile.

WebGL can be unavailable: intercept only draw calls, preserving the *real*
position and orientation calculations. This does NOT assert GPU pixels.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parents[1]
JS=(R/'dist/game.js').read_text('utf8')
HTML=(R/'index.html').read_text('utf8')
HOOK=r'''
window.__stage170Browser=()=>{
 const prior=draw,quality=save.settings.quality,oldGame=game;
 let passed=0;
 const ck=(v,s)=>{if(!v)throw Error('Stage170 browser: '+s);passed++;};
 try{
  save.settings.quality=2;
  startGame(false,1);
  for(const level of [1,5,20,24,31,60,74,91,95,100]){
   enterSector(level);
   ck(game.sector===level,'sector '+level+' entered');
   for(const height of [0,4.25,12,27,37.8])for(const yaw of [0,Math.PI/2,2.8])for(const boss of [false,true]){
    const e={x:game.p.x+2,z:game.p.z+1,radius:.7,feetY:height,
     robotYaw:yaw,boss,megaBoss:false,airborne:false,dead:false,
     elite:true,color:[.3,.7,.9],id:15};
    const calls=[];draw=(...args)=>calls.push(args);
    drawEnemyVanguard(e,{t:2},game.p);
    ck(calls.length>=3, 'accessories render '+level);
    ck(calls.every(c=>Number.isFinite(c[1])&&Number.isFinite(c[2])&&Number.isFinite(c[3])),
       'all draw coordinates finite');
    ck(calls.every(c=>c[2]>=height-.01 && c[2]<height+2.2),
       'parts follow height '+height+' on level '+level);
   }
  }
  ck(Number(GAME_BUILD)>=170,'build version');
  return {checks:passed,levels:10,webglAvailable:glReady};
 }finally{draw=prior;save.settings.quality=quality;game=oldGame;}
};
'''
ix=JS.rindex('})();')
assert ix>=0
html=HTML.replace(JS,JS[:ix]+HOOK+JS[ix:],1)
assert html!=HTML
with sync_playwright() as pw:
 browser=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
 try:
  total=0
  for mobile in [False,True]:
   page=browser.new_page(viewport={'width':820 if mobile else 1280,'height':360 if mobile else 720},is_mobile=mobile,has_touch=mobile)
   errors=[]
   page.on('pageerror',lambda exc:errors.append(str(exc)))
   page.set_content(html,wait_until='load',timeout=90000)
   data=page.evaluate('window.__stage170Browser()')
   assert data['checks']>=900,data
   assert not errors,errors
   print(f'Chromium Stage170 mobile={mobile}: {data} PASS')
   total+=data['checks']
   page.close()
  print(f'Stage170 actual-browser elevated accessory draw contracts: {total} PASS')
 finally:browser.close()
