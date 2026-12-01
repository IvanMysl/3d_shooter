#!/usr/bin/env python3
"""Compare unchanged minimap pixels and combat state against a Stage211 tree."""
from pathlib import Path
import sys,os,json,hashlib
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.stage212Parity=(n)=>{
 let seed=211002+n;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 save.campaign.highestUnlocked=100;startGame(false,n);dc.splashUntil=0;game.p.iframes=1e6;
 for(let i=0;i<30;i++){input.mx=.3;input.mz=.5;input.fire=i%2===0;game.p.yaw+=.02;update(1/30);}
 input.fire=false;input.mx=input.mz=0;
 const imgs=[];for(const local of [false,true]){miniZoom=local;drawMinimap();imgs.push($('minimap').toDataURL());}
 const g=game,p=g.p;
 return {imgs,state:[g.sector,g.t,g.spawned,g.kills,g.score,p.x,p.z,p.feetY,p.hp,p.energy,p.heat,p.yaw,g.enemies.map(e=>[e.id,e.type,e.x,e.z,e.feetY,e.hp,e.aiTactic,e.aiResponseMode]),g.projectiles.length,g.nodes.map(n=>[n.hp,n.dead])],bossVisible:$('bossWrap').style.display};
};
'''
def setup(b,root):
 p=b.new_page(viewport={'width':1280,'height':720});errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 js=(root/'dist/game.js').read_text();html=(root/'index.html').read_text();i=js.rindex('})();');html=html.replace(js,js[:i]+HOOK+js[i:],1).replace('<head>','<head><script>window.requestAnimationFrame=()=>0;</script>',1)
 p.set_content(html,wait_until='load',timeout=90000);return p,errors
if __name__=='__main__':
 baseline=Path(sys.argv[1]);levels=list(map(int,os.getenv('LEVELS',','.join(map(str,range(1,101)))).split(',')))
 with sync_playwright() as pw:
  b=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-webgl'])
  try:
   p1,e1=setup(b,baseline);p2,e2=setup(b,ROOT)
   for n in levels:
    a=p1.evaluate('n=>stage212Parity(n)',n);c=p2.evaluate('n=>stage212Parity(n)',n)
    assert a['imgs']==c['imgs'],('radar',n);assert a['state']==c['state'],('combat state',n,a['state'],c['state']);print(json.dumps({'level':n,'bothRadarModes':'identical','combat':'identical'}),flush=True)
   assert not e1 and not e2,(e1,e2);print(f'{len(levels)} levels, {2*len(levels)} pixel-identical minimaps, {len(levels)} identical combat states PASS',flush=True)
  finally:b.close()
