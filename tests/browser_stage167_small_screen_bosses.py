#!/usr/bin/env python3
"""Independent mobile-scale Canvas silhouette audit (alpha masks ignore colors)."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64,hashlib
R=Path(__file__).resolve().parents[1]
js=(R/'dist/game.js').read_text('utf-8');html=(R/'index.html').read_text('utf-8')
hook=r'''
window.__boss167Thumbs=()=>{
 const sz=[24,36,56];let results={};
 for(const size of sz){
  let masks=[];let rgb=[];
  for(let i=0;i<19;i++){
   const canvas=document.createElement('canvas');canvas.width=160;canvas.height=160;
   const ctx=canvas.getContext('2d');ctx.translate(80,83);
   const e={id:i+1,type:'boss',boss:true,bossSkin:i,x:0,z:0,hp:1000,maxhp:1000,
     protection:0,maxProtection:100,radius:1.03,robotCycle:1,robotMotion:0,
     hitReact:0,flash:0,color:[.5,.5,.5]};
   drawFallbackRobot(ctx,e,size,.3);
   const data=ctx.getImageData(0,0,160,160).data;
   let mask='',rgba='';
   for(let p=0;p<data.length;p+=4){
    mask+=data[p+3]>=48?'1':'0';
    if(data[p+3]>=48)rgba+=String.fromCharCode(data[p],data[p+1],data[p+2]);
   }
   masks.push(mask);rgb.push(rgba);
  }
  let identical=0,minHamming=1e9,maxHamming=0;
  for(let i=0;i<19;i++)for(let j=i+1;j<19;j++){
   let d=0;for(let k=0;k<masks[i].length;k++)if(masks[i][k]!==masks[j][k])d++;
   if(!d)identical++;
   minHamming=Math.min(minHamming,d);maxHamming=Math.max(maxHamming,d);
  }
  results[size]={distinctSilhouetteMasks:new Set(masks).size,minHamming,maxHamming,identicalPairs:identical};
 }
 return results;
};
'''
pos=js.rindex('})();');assert pos!=-1
html=html.replace(js,js[:pos]+hook+js[pos:],1)
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
 try:
  page=browser.new_page(viewport={'width':800,'height':360},is_mobile=True,has_touch=True)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.set_content(html,wait_until='load',timeout=90000)
  res=page.evaluate('window.__boss167Thumbs()')
  print(res)
  assert all(x['distinctSilhouetteMasks']==19 and x['identicalPairs']==0 for x in res.values()),res
  assert not errors,errors
  print('Stage167 mobile silhouette diversity: PASS')
 finally:browser.close()
