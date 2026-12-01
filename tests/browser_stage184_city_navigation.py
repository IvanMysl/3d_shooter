#!/usr/bin/env python3
"""Stage184: actual combat update climbs and descends the real final-city staircases."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.stage184Runtime=function(){
 startGame(false,1);enterSector(100);
 const g=game,p=g.p;g.enemies=[];g.nodes=[];g.devices=[];g.boss=null;
 g.mission={type:'purge'};g.spawned=0;g.target=999;g.waveDelay=999;g.bullets=[];p.iframes=9999;
 let checks=0,failures=[],moves=0,results=[];
 const check=(v,msg)=>{checks++;if(!v&&failures.length<12)failures.push(msg);};
 check(Number(GAME_BUILD)>=184,'stage184 loaded');check(worldSolidCount>1000,'actual final city geometry');
 for(const [idx,from,to] of [[0,0,6],[0,6,0],[4,6,12],[6,12,6]]){
  g.enemies=[];g.t+=10;
  const spec=FINAL_CITY_TOWERS[idx],x=FINAL_ARENA_SIZE/2+spec.dx-2.45,z=FINAL_ARENA_SIZE/2+spec.dz+2.45;
  let e=null;for(let tries=0;tries<10&&!e;tries++)e=spawnEnemy('scout',false,false,{silent:true});
  check(!!e,'scout spawn');if(!e)continue;
  Object.assign(p,{x,z,feetY:to,grounded:true,flying:false,vy:0});
  Object.assign(e,{x,z,feetY:from,aiEnabled:true,aiVisible:false,aiNextSense:1e9,attack:999,guardAwake:true});
  check(!enemyDirectRoute(e,p),'different floors not direct');
  const begin={x,z};let arrived=false,steps=0;
  for(let j=0;j<1800;j++){
   g.t+=1/60;
   // Controlled, refreshed LAST KNOWN contact. It is not live hidden tracking.
   if(j%120===0)tacticalRemember(e,{x,z,feetY:to},g.t,'heard');
   const a=e.x,b=e.z,y=e.feetY;updateEnemies(1/60);steps++;
   const moved=Math.hypot(e.x-a,e.z-b);if(moved>1e-7)moves++;
   check(moved<=e.speed/60+1e-8,'real update respects speed');
   check(!worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e))&&!collide(e.x,e.z,enemyBodyRadius(e)),'real update body safe');
   check(Math.abs(e.feetY-y)<=.24501+1e-8,'real update step bound');
   if(Math.abs(e.feetY-to)<.35&&Math.hypot(e.x-x,e.z-z)<.90){arrived=true;break;}
  }
  check(arrived,'real update navigates '+spec.id+' '+from+' -> '+to+' end '+[e.x,e.z,e.feetY]);
  results.push({id:spec.id,from,to,steps,arrived});
  // Once memory expires, there is no pursuit of the hidden live location.
  g.t+=8.25;const before=[e.x,e.z,e.feetY];Object.assign(p,{x:x+1,z:z+1,feetY:to+6});updateEnemies(1/60);
  check(Math.hypot(e.x-before[0],e.z-before[1])<1e-8&&e.feetY===before[2],'expired contact not pursued');
  check(!Object.keys(e).some(k=>k.startsWith('cityNav')),'transient search state not saved');
 }
 return {ok:!failures.length,checks,failures,moves,results,gl:glReady};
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
       base='https://neon-stage184.local/';html=html.replace('<head>',f'<head><base href="{base}">',1)
       def route(r):
        rel=r.request.url.removeprefix(base)
        if rel=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
        f=(ROOT/rel).resolve()
        if f.is_relative_to(ROOT) and f.is_file():return r.fulfill(body=f.read_bytes())
        return r.abort()
       page.route(base+'**',route)
      page.set_content(html,wait_until='load',timeout=60000)
      result=page.evaluate('window.stage184Runtime()');print(name,result,flush=True)
      assert result['ok'] and not errors and result['gl']==gl,(result,errors)
      total+=result['checks']
     finally:ctx.close()
   finally:browser.close()
  print('STAGE184 BROWSER',total,'PASS',flush=True)
