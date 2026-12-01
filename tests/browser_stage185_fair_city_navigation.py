#!/usr/bin/env python3
"""Stage185: ten simultaneous real combat updates on different final-city staircases."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.stage185Runtime=function(){
 startGame(false,1);enterSector(100);
 const g=game,p=g.p;g.enemies=[];g.nodes=[];g.devices=[];g.boss=null;
 g.mission={type:'purge'};g.spawned=0;g.target=999;g.waveDelay=999;g.bullets=[];p.iframes=9999;
 let checks=0,failures=[],results=[];
 const check=(v,msg)=>{checks++;if(!v&&failures.length<12)failures.push(msg);};
 check(Number(GAME_BUILD)>=185,'stage185 loaded');check(worldSolidCount>1000,'real geometry');
 const actors=[];
 for(const spec of FINAL_CITY_TOWERS){
  const x=FINAL_ARENA_SIZE/2+spec.dx-2.45,z=FINAL_ARENA_SIZE/2+spec.dz+2.45;
  let e=null;for(let tries=0;tries<10&&!e;tries++)e=spawnEnemy('scout',false,false,{silent:true});
  check(!!e,'scout spawn');if(!e)continue;
  Object.assign(e,{x,z,feetY:0,aiEnabled:true,aiVisible:false,aiNextSense:1e9,attack:999,guardAwake:true});
  actors.push({e,x,z,id:spec.id,done:0});
 }
 check(actors.length===10,'ten concurrent actors');
 for(let j=0;j<2200;j++){
  g.t+=1/60;
  if(j%120===0)for(const a of actors)tacticalRemember(a.e,{x:a.x,z:a.z,feetY:6},g.t,'heard');
  const before=actors.map(a=>[a.e.x,a.e.z,a.e.feetY]);
  updateEnemies(1/60);
  check(cityNavWork<=24,'shared runtime budget');
  for(let i=0;i<actors.length;i++){
   const a=actors[i],e=a.e,[x,z,y]=before[i];
   check(Math.hypot(e.x-x,e.z-z)<=e.speed/60+1e-8,'speed');
   check(!worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e))&&!collide(e.x,e.z,enemyBodyRadius(e)),'body');
   check(Math.abs(e.feetY-y)<=.24501+1e-8,'step');
   if(!a.done&&Math.abs(e.feetY-6)<.35&&Math.hypot(e.x-a.x,e.z-a.z)<.9)a.done=j+1;
  }
  if(actors.every(a=>a.done))break;
 }
 for(const a of actors){check(a.done>0,'arrived '+a.id);results.push({id:a.id,steps:a.done});}
 return {ok:!failures.length,checks,failures,results,gl:glReady};
};
'''
if __name__=='__main__':
 with sync_playwright() as p:
  total=0
  for gl in (False,True):
   args=['--no-sandbox','--disable-dev-shm-usage']+(['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] if gl else ['--disable-gpu','--disable-webgl'])
   opts={'headless':True,'args':args}
   if Path('/usr/bin/chromium').is_file():opts['executable_path']='/usr/bin/chromium'
   browser=p.chromium.launch(**opts)
   try:
    if gl:
     probe=browser.new_page();available=probe.evaluate("()=>!!document.createElement('canvas').getContext('webgl')");probe.close()
     if not available:print('SKIP WebGL: context unavailable',flush=True);continue
    for mobile in (False,True):
     ctx=browser.new_context(viewport={'width':820 if mobile else 1280,'height':380 if mobile else 720},is_mobile=mobile,has_touch=mobile)
     try:
      page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
      js=(ROOT/'dist/game.js').read_text('utf8');i=js.rindex('})();');injected=js[:i]+HOOK+js[i:]
      name='dev.html' if mobile else 'index.html';html=(ROOT/name).read_text('utf8')
      if not mobile:assert js in html;html=html.replace(js,injected,1)
      else:
       base='https://neon-stage185.local/';html=html.replace('<head>',f'<head><base href="{base}">',1)
       def route(r):
        rel=r.request.url.removeprefix(base)
        if rel=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
        f=(ROOT/rel).resolve()
        if f.is_relative_to(ROOT) and f.is_file():return r.fulfill(body=f.read_bytes())
        return r.abort()
       page.route(base+'**',route)
      page.set_content(html,wait_until='load',timeout=60000)
      result=page.evaluate('window.stage185Runtime()');print(name,result,flush=True)
      assert result['ok'] and not errors and result['gl']==gl,(result,errors)
      total+=result['checks']
     finally:ctx.close()
   finally:browser.close()
  print('STAGE185 BROWSER',total,'PASS',flush=True)
