#!/usr/bin/env python3
"""Compare direct entry and continuous-campaign entry, especially old archive plinths."""
import os,json
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(os.environ.get('STAGE_SOURCE_ROOT',Path(__file__).resolve().parents[1]))
HOOK=r'''
window.stage208SectorIsolation=(previous)=>{
 let seed=132123;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 let checks=0,failures=[];const check=(v,msg)=>{checks++;if(!v)failures.push(msg);};
 const level=previous+1;save.campaign.highestUnlocked=100;
 const snapshot=()=>JSON.stringify({nodes:game.nodes.map(n=>[n.x,n.z,n.type,n.hp]),devices:game.devices.map(d=>[d.id,d.x,d.z,d.kind]),mission:game.mission,spawn:[game.p.x,game.p.z,game.p.feetY]});
 startGame(false,level);const fresh=snapshot();
 startGame(false,previous);const g=game,old=g.mission,archives=old.caches.length;
 // All collected archive plinths remain solid UNTIL the sector is left.
 for(const c of old.caches)c.got=true;
 if(archives)check(worldEquipmentStats().archives===archives,'old plinths truly present before transition');
 g.score=4123;g.kills=77;g.idCounter=123;g.t=143.2;
 let during=null;const power=spawnPowerNodes;
 spawnPowerNodes=(n)=>{during={mission:game.mission?.type||null,archives:worldEquipmentStats().archives};return power(n);};
 try{enterSector(level);}finally{spawnPowerNodes=power;}
 check(game===g&&g.sector===level,'same run changes sector');
 check(g.score===4123&&g.kills===77&&g.idCounter===123&&g.t===143.2,'run-wide progress preserved');
 check(during!==null&&during.archives===0,'no old archive solids during new reactor placement');
 const transitioned=snapshot();check(transitioned===fresh,'same deterministic equipment and objectives for direct and continuous entry');
 return {previous,level,oldType:old.type,archives,during,equal:transitioned===fresh,checks,failures,
 freshNodes:JSON.parse(fresh).nodes,transitionedNodes:JSON.parse(transitioned).nodes};
};
'''
if __name__=='__main__':
 prev=[int(x) for x in os.getenv('PREVIOUS','3,8,18,28,38,48,58,68,78,88,98').split(',')]
 with sync_playwright() as p:
  b=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-webgl'])
  try:
   ctx=b.new_context();pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
   js=(ROOT/'dist/game.js').read_text();html=(ROOT/'index.html').read_text();i=js.rindex('})();');assert js in html
   html=html.replace(js,js[:i]+HOOK+js[i:],1).replace('<head>','<head><script>window.requestAnimationFrame=()=>0;</script>',1)
   pg.set_content(html,wait_until='load',timeout=90000)
   failed=[]
   for n in prev:
    result=pg.evaluate('window.stage208SectorIsolation',n);print(json.dumps(result),flush=True)
    if result['failures']:failed.append(n)
   print(json.dumps({'transitions':len(prev),'failed':failed,'pageErrors':errors}),flush=True)
   assert not errors,errors
   if not os.getenv('DIAGNOSTIC'):assert not failed,failed
  finally:b.close()
