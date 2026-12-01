from pathlib import Path
import base64
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parents[1]
js=(R/'dist/game.js').read_text('utf8'); html=(R/'index.html').read_text('utf8')
hook=r'''
window.__stage164Preview=()=>{
 const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=420;
 const ctx=canvas.getContext('2d');ctx.fillStyle='#162433';ctx.fillRect(0,0,1280,420);
 const types=Object.keys(ENDEMIC_AIR);
 for(let i=0;i<types.length;i++){
  const type=types[i],p=ENDEMIC_AIR[type],x=80+(i%4)*320,y=92+Math.floor(i/4)*200;
  ctx.save();ctx.translate(x,y);
  const e={type,airborne:true,feetY:4,radius:p.radius,color:p.color,hp:p.hp,maxhp:p.hp,
   robotCycle:1,robotMotion:0,hitReact:0,flash:0};
  drawFallbackRobot(ctx,e,50,1.0);ctx.restore();
  ctx.fillStyle='#edf4f7';ctx.font='19px sans-serif';ctx.fillText(p.name.slice(0,26),x-68,y+88);
 }
 return canvas.toDataURL('image/png').split(',')[1];
};
'''
ix=js.rindex('})();');html=html.replace(js,js[:ix]+hook+js[ix:],1)
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
 try:
  page=browser.new_page();page.set_content(html,wait_until='load',timeout=90000)
  img=base64.b64decode(page.evaluate('window.__stage164Preview()'))
  (R/'description/audits/STAGE164_SILHOUETTES_CANVAS.png').write_bytes(img)
  print('CANVAS PREVIEW',len(img),'bytes')
 finally:browser.close()
