from pathlib import Path
from playwright.sync_api import sync_playwright
import base64
R=Path(__file__).resolve().parents[1]
js=(R/'dist/game.js').read_text('utf8');html=(R/'index.html').read_text('utf8')
hook=r'''
window.__stage165Gallery=()=>{
 const C=document.createElement('canvas');C.width=1500;C.height=930;
 const ctx=C.getContext('2d');ctx.fillStyle='#101927';ctx.fillRect(0,0,C.width,C.height);
 const active=[];
 for(let i=0;i<19;i++){
  const x=145+(i%5)*300,y=115+Math.floor(i/5)*223;
  ctx.save();ctx.translate(x,y);
  const e={type:'boss',boss:true,bossSkin:i,airborne:false,id:i+1,x:0,z:0,
   hp:2000,maxhp:2000,protection:100,maxProtection:100,
   radius:1.03,robotCycle:1,robotMotion:0,hitReact:0,flash:0,color:[1,.3,.4]};
  drawFallbackRobot(ctx,e,65,.5);ctx.restore();
  ctx.fillStyle='#eaf0f5';ctx.font='bold 16px sans-serif';
  ctx.textAlign='center';ctx.fillText('BOSS '+String(i+1).padStart(2,'0')+'  |  LEVEL '+((i+1)*5),x,y+88);
  active.push(bossSkinIndex(e,100));
 }
 return {pic:C.toDataURL('image/png').split(',')[1],indices:active};
};
'''
ix=js.rindex('})();');assert ix>=0
html=html.replace(js,js[:ix]+hook+js[ix:],1)
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
 try:
  page=browser.new_page(viewport={'width':1300,'height':900})
  errors=[];page.on('pageerror',lambda err:errors.append(str(err)))
  page.set_content(html,wait_until='load',timeout=90000)
  info=page.evaluate('window.__stage165Gallery()')
  assert info['indices']==list(range(19)),info['indices']
  (R/'description/audits/STAGE165_NINETEEN_BOSSES_CANVAS.png').write_bytes(base64.b64decode(info['pic']))
  print({'distinctIndices':len(set(info['indices'])),'pageErrors':errors[:5], 'canvasBytes':(R/'description/audits/STAGE165_NINETEEN_BOSSES_CANVAS.png').stat().st_size})
  assert not errors,errors
 finally:browser.close()
