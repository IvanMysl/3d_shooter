#!/usr/bin/env python3
"""Real touch pinch, viewport rotation and controlled host simulation."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_stage212_sector_map import HOOK,ROOT
EXTRA=r'''
window.stage212Host=()=>{
 menu();const roster=[{id:0,peerId:'host-test',nick:'HOST',team:0,host:true},{id:1,peerId:'guest-test',nick:'GUEST',team:1,host:false}];
 const settings=mpSettings({mapId:'sector-100',mode:'ffa',equipment:'equal',weapon:0,scoreLimit:50,timeLimitSec:900});
 mpRoom={code:'TEST212',host:true,hostPeer:'host-test',players:roster,settings};mpWire={peerId:'host-test'};
 if(!mpMatchOpen('stage212-test',roster,settings))throw Error('local host init failed');
 const m=mpMatch,g=game,p=g.p;input.keys.KeyW=true;input.fire=true;
 if(!openSectorMap())throw Error('host map open failed');
 const before=g.t,firstTick=m.tick;
 if(sectorMapPauses())throw Error('network simulation paused');
 // Deliberately inject stale input to verify the network input gate itself.
 input.keys.KeyW=true;input.fire=true;input.mx=1;input.jumpHeld=true;
 const cmd=mpMatchInput();if(cmd.mx||cmd.mz||cmd.f||cmd.j||cmd.u||cmd.dn)throw Error('non-neutral command');
 for(let i=0;i<5;i++)frame(lastFrame+35);
 if(g.t<=before||m.tick<=firstTick||m.actors.get(0).cmd.f||m.actors.get(0).cmd.mz)throw Error('host simulation frozen or moving');
 if(!sectorMapActive()||!$('sectorMapLayer').textContent.includes('СЕТЕВОЙ БОЙ ПРОДОЛЖАЕТСЯ'))throw Error('network map state');
 if(mpChatOpen())throw Error('chat opened over map');
 closeSectorMap();input.keys.KeyW=true;if(mpMatchInput().mz!==1)throw Error('input not restored');
 return {tick:m.tick-firstTick,time:g.t-before,map:mapSize,neutral:cmd.f===false,chatBlocked:true};
};
'''
def page(b,mobile):
 ctx=b.new_context(viewport={'width':820 if mobile else 1280,'height':360 if mobile else 720},is_mobile=mobile,has_touch=mobile,device_scale_factor=2 if mobile else 1)
 pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
 js=(ROOT/'dist/game.js').read_text();html=(ROOT/'index.html').read_text();i=js.rindex('})();');html=html.replace(js,js[:i]+HOOK+EXTRA+js[i:],1).replace('<head>','<head><script>window.requestAnimationFrame=()=>0;</script>',1)
 pg.set_content(html,wait_until='load',timeout=90000);return ctx,pg,errors
if __name__=='__main__':
 with sync_playwright() as pw:
  b=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-webgl'])
  try:
   ctx,pg,errors=page(b,True)
   pg.evaluate('stage212Test.level(100)');pg.locator('#minimap').tap();pg.locator('#minimap').tap();assert pg.evaluate('stage212Test.info().active')
   box=pg.locator('#sectorMapCanvas').bounding_box();x=box['x']+box['width']/2;y=box['y']+box['height']/2
   cdp=ctx.new_cdp_session(pg)
   cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x-20,'y':y,'id':1},{'x':x+20,'y':y,'id':2}]})
   for k in range(1,6):cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x-20-8*k,'y':y,'id':1},{'x':x+20+8*k,'y':y,'id':2}]})
   cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
   zoom=pg.evaluate('stage212Test.info().zoom');assert zoom>2,zoom
   pg.set_viewport_size({'width':360,'height':820});pg.wait_for_timeout(300)
   box=pg.locator('#sectorMapCanvas').bounding_box();assert box and box['width']>200 and abs(box['width']-box['height'])<1 and box['x']>=0 and box['x']+box['width']<=360.5,box
   pg.locator('#sectorMapClose').tap();assert not pg.evaluate('stage212Test.info().active');assert not errors,errors
   print('real mobile pinch zoom',zoom,'portrait square',box,'PASS',flush=True);ctx.close()
   ctx,pg,errors=page(b,False);result=pg.evaluate('stage212Host()');assert not errors,errors;print('controlled host live tick, input neutral, chat exclusive:',result,'PASS',flush=True);ctx.close()
  finally:b.close()
