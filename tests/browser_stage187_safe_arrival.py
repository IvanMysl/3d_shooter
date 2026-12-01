#!/usr/bin/env python3
"""Stage187: occupied landing and narrow known target in the real game update."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.stage187Runtime=function(){
 let seed=123456789;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 startGame(false,1);enterSector(100);
 const g=game,p=g.p;g.enemies=[];g.nodes=[];g.devices=[];g.boss=null;
 g.mission={type:'purge'};g.spawned=0;g.target=999;g.waveDelay=999;g.bullets=[];p.iframes=9999;
 let checks=0,failures=[],results=[];
 const check=(v,msg)=>{checks++;if(!v&&failures.length<12)failures.push(msg);};
 const valid=e=>!collide(e.x,e.z,enemyBodyRadius(e))&&!worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e))&&Math.abs(worldActorGround(e.x,e.z,enemyBodyRadius(e),e.feetY)-e.feetY)<.05;
 const at=FINAL_CITY_TOWERS[0],x=FINAL_ARENA_SIZE/2+at.dx-2.45,z=FINAL_ARENA_SIZE/2+at.dz+2.45;
 const goal={x,z,feetY:6};
 const create=(type,pose)=>{
  let e=null;for(let i=0;i<10&&!e;i++)e=spawnEnemy(type,false,false,{silent:true});
  if(!e)throw Error('spawn '+type);
  Object.assign(e,pose,{aiEnabled:true,aiVisible:false,aiNextSense:1e9,attack:999,guardAwake:true});
  check(valid(e),'initial hull '+type);return e;
 };
 const blocker=create('scout',goal);blocker.stun=1e6;
 const actors=[create('scout',{x:x-2,z:z+1.5,feetY:6}),create('brute',{x:x-3.3,z:z+1.5,feetY:6})];
 const travel=[0,0];
 const near=()=>actors.every(e=>Math.hypot(e.x-x,e.z-z)<1.85&&Math.abs(e.feetY-6)<.12);
 for(let j=0;j<900;j++){
  g.t+=1/60;if(j%120===0)for(const e of actors)tacticalRemember(e,goal,g.t,'radio');
  if(j===480){p.x=54.5;p.z=54.5;p.feetY=0;}
  const before=actors.map(e=>[e.x,e.z,e.feetY]);updateEnemies(1/60);
  for(let i=0;i<actors.length;i++){
   const e=actors[i],b=before[i],m=Math.hypot(e.x-b[0],e.z-b[1]);
   check(m<=e.speed/60+1e-8,'speed');check(valid(e),'hull');
   check(Math.abs(e.feetY-b[2])<=.24501+1e-8,'step');
   if(j>=780)travel[i]+=m;
  }
  for(const [a,b] of [[actors[0],actors[1]],[actors[0],blocker],[actors[1],blocker]]){
   if(a.feetY+enemyBodyHeight(a)<=b.feetY+.004||b.feetY+enemyBodyHeight(b)<=a.feetY+.004)continue;
   check(Math.hypot(a.x-b.x,a.z-b.z)>=enemyCrowdRadius(a)+enemyCrowdRadius(b)-.006-1e-7,'crowd clearance');
  }
  check(cityNavWork<=24,'route budget');check(cityArrivalWork<=24,'arrival budget');
 }
 check(near(),'two safe arrivals');check(travel.every(v=>v<.10),'stable positions');
 results.push({travel,actors:actors.map(e=>[e.type,e.x,e.z,e.feetY,Math.hypot(e.x-x,e.z-z)])});
 check(!actors.some(e=>Object.keys(e).some(k=>k.startsWith('cityArrival'))),'transient state not serialized');
 // Freeing the destination restores the ordinary heading, including when the
 // hidden target location differs from the last recorded observation.
 blocker.dead=true;
 const scout=actors[0],brute=actors[1];
 const hs=enemyHeading(scout,goal);check(hs.dx*(x-scout.x)+hs.dz*(z-scout.z)>.45,'small robot released target');
 // The larger brute is still obstructed by the scout's real body. Only
 // when that body is removed is this an unobstructed goal for the brute.
 const hb=enemyHeading(brute,goal);check(Math.hypot(hb.dx,hb.dz)<.01,'larger hull still blocked by scout');
 scout.dead=true;const hr=enemyHeading(brute,goal);check(hr.dx*(x-brute.x)+hr.dz*(z-brute.z)>.45,'large robot released target');scout.dead=false;
 const before=actors.map(e=>[e.x,e.z,e.feetY]);g.t+=8;updateEnemies(1/60);
 for(let i=0;i<actors.length;i++){const e=actors[i],b=before[i];check(Math.hypot(e.x-b[0],e.z-b[1],e.feetY-b[2])<1e-8,'expired memory');}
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
       base='https://neon-stage187.local/';html=html.replace('<head>',f'<head><base href="{base}">',1)
       def route(r):
        rel=r.request.url.removeprefix(base)
        if rel=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
        f=(ROOT/rel).resolve()
        if f.is_relative_to(ROOT) and f.is_file():return r.fulfill(body=f.read_bytes())
        return r.abort()
       page.route(base+'**',route)
      page.set_content(html,wait_until='load',timeout=60000)
      result=page.evaluate('window.stage187Runtime()');print(name,result,flush=True)
      assert result['ok'] and not errors and result['gl']==gl,(result,errors)
      total+=result['checks']
     finally:ctx.close()
   finally:browser.close()
  print('STAGE187 BROWSER',total,'PASS',flush=True)
