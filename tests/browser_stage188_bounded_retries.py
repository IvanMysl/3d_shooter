#!/usr/bin/env python3
"""Stage188: unreachable portal and stable failure in the actual game loop."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.stage188Runtime=function(){
 let seed=123456789;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 startGame(false,1);enterSector(100);
 const g=game,p=g.p;g.enemies=[];g.nodes=[];g.devices=[];g.boss=null;
 g.mission={type:'purge'};g.spawned=0;g.target=999;g.waveDelay=999;g.bullets=[];p.iframes=9999;
 let checks=0,failures=[];const check=(v,msg)=>{checks++;if(!v&&failures.length<12)failures.push(msg);};
 let e=null;for(let i=0;i<10&&!e;i++)e=spawnEnemy('scout',false,false,{silent:true});if(!e)throw Error('scout spawn');
 const r=enemyBodyRadius(e),h=enemyBodyHeight(e);
 const valid=(X,Z,Y)=>!collide(X,Z,r)&&!worldSolidBodyCollision(X,Z,r,Y,h)&&Math.abs(worldActorGround(X,Z,r,Y)-Y)<.045;
 let street=null;for(let Z=10.5;Z<96&&!street;Z+=3)for(let X=10.5;X<96&&!street;X+=3){
  if(!valid(X,Z,0))continue;
  if([[X-2,Z-2],[X+2,Z-2],[X-2,Z+2],[X+2,Z+2],[X+4,Z]].every(([A,B])=>valid(A,B,0)&&worldActorSweepPlan(X,Z,A,B,r,0,true,true,h)?.feet===0))street={x:X,z:Z};
 }
 if(!street)throw Error('street fixture');const X=street.x,Z=street.z;
 for(const b of [[X-2,Z-2,X+2,Z-1.8],[X-2,Z+1.8,X+2,Z+2],[X-2,Z-2,X-1.8,Z+2],[X+1.8,Z-2,X+2,Z+2]])worldSolidBox([],b[0],0,b[1],b[2],5,b[3],[1,1,1]);
 const dest=FINAL_CITY_TOWERS[3],goal={x:FINAL_ARENA_SIZE/2+dest.dx-2.45,z:FINAL_ARENA_SIZE/2+dest.dz+2.45,feetY:6};
 Object.assign(e,{x:X,z:Z,feetY:0,aiEnabled:true,aiVisible:false,aiNextSense:1e9,attack:999,guardAwake:true});
 check(valid(X,Z,0)&&valid(goal.x,goal.z,6),'legal actor and target poses');
 let anchor=null,actual=null,travel=0;
 for(let j=0;j<600;j++){
  g.t+=1/60;if(j%120===0)tacticalRemember(e,goal,g.t,'radio');
  if(j===300){p.x=54.5;p.z=54.5;p.feetY=0;}
  const ax=e.x,az=e.z,ay=e.feetY;updateEnemies(1/60);
  const s=cityNavStates.get(e),leg=cityNavLegs.get(e);
  if(s&&s.ty===0&&!anchor)anchor=s;
  if(s&&s.ty===6&&!actual)actual=s;
  if(j>=180){check(s===actual&&s?.failed&&leg?.rejected,'stable rejected anchor and exhausted actual target');check(cityNavWork===0,'no repeated search');}
  check(cityNavWork<=24&&cityArrivalWork<=24,'bounded budgets');
  const m=Math.hypot(e.x-ax,e.z-az);check(m<=e.speed/60+1e-8,'speed');check(valid(e.x,e.z,e.feetY),'hull');check(Math.abs(e.feetY-ay)<=.24501,'step');
  if(j>=180)travel+=m;
 }
 check(anchor?.failed&&actual?.failed&&anchor!==actual,'both physical searches exhausted');
 check(actual?.best.size===0&&actual?.heap.length===0,'failed frontier released');check(travel<1e-8,'stationary when target physically inaccessible');
 const before=[e.x,e.z,e.feetY];g.t+=8;updateEnemies(1/60);check(Math.hypot(e.x-before[0],e.z-before[1],e.feetY-before[2])<1e-8,'expired memory stops pursuit');
 return {ok:!failures.length,checks,failures,results:{street,anchor:anchor?.expanded,actual:actual?.expanded,travel},gl:glReady};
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
       base='https://neon-stage188.local/';html=html.replace('<head>',f'<head><base href="{base}">',1)
       def route(r):
        rel=r.request.url.removeprefix(base)
        if rel=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
        f=(ROOT/rel).resolve()
        if f.is_relative_to(ROOT) and f.is_file():return r.fulfill(body=f.read_bytes())
        return r.abort()
       page.route(base+'**',route)
      page.set_content(html,wait_until='load',timeout=60000)
      result=page.evaluate('window.stage188Runtime()');print(name,result,flush=True)
      assert result['ok'] and not errors and result['gl']==gl,(result,errors)
      total+=result['checks']
     finally:ctx.close()
   finally:browser.close()
  print('STAGE188 BROWSER',total,'PASS',flush=True)
