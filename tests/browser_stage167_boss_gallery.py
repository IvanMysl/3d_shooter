"""Real autonomous game + Canvas: 19 healthy and broken commanders, no WebGL required."""
from pathlib import Path
import base64
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parents[1]
js=(R/'dist/game.js').read_text('utf8');html=(R/'index.html').read_text('utf8')
hook=r'''
window.__stage167Gallery=()=>{
 const C=document.createElement('canvas');C.width=1500;C.height=1830;
 const ctx=C.getContext('2d');ctx.fillStyle='#101927';ctx.fillRect(0,0,C.width,C.height);
 let differences=[],uniqueHealthy=new Set(),uniqueBroken=new Set(),uniqueCrests=new Set();
 for(let i=0;i<19;i++){
  uniqueCrests.add(JSON.stringify(BOSS_EMBLEMS[i]));
  const fragments=[];
  for(let phase=0;phase<2;phase++){
   const col=i%5,row=Math.floor(i/5)+4*phase;
   const x=145+col*300,y=115+row*223;
   ctx.save();ctx.translate(x,y);
   const e={type:'boss',boss:true,bossSkin:i,airborne:false,id:i+1,x:0,z:0,
    hp:2000,maxhp:2000,protection:phase?40:100,maxProtection:100,
    radius:1.03,robotCycle:1,robotMotion:0,hitReact:0,flash:0,color:[1,.3,.4]};
   drawFallbackRobot(ctx,e,65,.5);ctx.restore();
   ctx.fillStyle='#eaf0f5';ctx.font='bold 15px sans-serif';ctx.textAlign='center';
   ctx.fillText('BOSS '+String(i+1).padStart(2,'0')+' | LEVEL '+((i+1)*5)+(phase?' | BROKEN':''),x,y+88);
   const roi=ctx.getImageData(x-28,y-43,56,45).data;
   let hash=0;for(let p=0;p<roi.length;p++)hash=(Math.imul(hash,31)+(roi[p]||0))|0;
   fragments.push(roi);(phase?uniqueBroken:uniqueHealthy).add(hash);
  }
  let changed=0;
  for(let k=0;k<fragments[0].length;k+=4){
   if(Math.abs(fragments[0][k]-fragments[1][k])+
      Math.abs(fragments[0][k+1]-fragments[1][k+1])+
      Math.abs(fragments[0][k+2]-fragments[1][k+2])>80)changed++;
  }
  differences.push(changed);
 }
 return {pic:C.toDataURL('image/png').split(',')[1],differentPixels:differences,
  uniqueHealthy:uniqueHealthy.size,uniqueBroken:uniqueBroken.size,uniqueCrests:uniqueCrests.size};
};
'''
ix=js.rindex('})();');assert ix>=0
html=html.replace(js,js[:ix]+hook+js[ix:],1)
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
 try:
  page=browser.new_page(viewport={'width':1500,'height':1024});errors=[]
  page.on('pageerror',lambda err:errors.append(str(err)))
  page.set_content(html,wait_until='load',timeout=90000)
  res=page.evaluate('window.__stage167Gallery()')
  (R/'description/audits/STAGE167_BOSSES_INTACT_BROKEN_CANVAS.png').write_bytes(base64.b64decode(res.pop('pic')))
  assert len(res['differentPixels'])==19,res
  assert all(x>30 for x in res['differentPixels']),res
  assert res['uniqueHealthy']==19 and res['uniqueBroken']==19 and res['uniqueCrests']==19,res
  assert not errors,errors
  print({'gallery': '38 real rendered bosses',**res,'pageErrors':errors})
 finally:browser.close()
