#!/usr/bin/env python3
"""Stage194: close-goal crossing with known goals, actual updateEnemies."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
ROOT=Path(os.environ.get("STAGE_SOURCE_ROOT",Path(__file__).resolve().parents[1]))
HOOK=r'''
window.stage194Runtime=function(){
 let seed=123456789;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 startGame(false,1);enterSector(100);
 const g=game,p=g.p;g.enemies=[];g.nodes=[];g.devices=[];g.boss=null;
 g.mission={type:'purge'};g.spawned=0;g.target=999;g.waveDelay=999;g.bullets=[];p.iframes=9999;
 let checks=0,failures=[];const check=(v,msg)=>{checks++;if(!v&&failures.length<12)failures.push(msg);};
 const create=type=>{let e=null;for(let i=0;i<10&&!e;i++)e=spawnEnemy(type,false,false,{silent:true});if(!e)throw Error('spawn '+type);return e;};
 const a=create('scout'),b=create('scout'),c=create('scout'),d=create('scout');
 const valid=e=>!collide(e.x,e.z,enemyBodyRadius(e))&&!worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e))&&Math.abs(worldActorGround(e.x,e.z,enemyBodyRadius(e),e.feetY)-e.feetY)<.045;
 let street=null;
 for(let Z=10.5;Z<96&&!street;Z+=3)for(let X=10.5;X<96&&!street;X+=3){
  if([[0,0],[-4,-4],[-4,4],[4,-4],[4,4],[-4,0],[4,0],[0,-4],[0,4]].every(([dx,dz])=>worldActorSweepPlan(X,Z,X+dx,Z+dz,.25,0,true,true,2.1)?.feet===0))street={x:X,z:Z};
 }
 if(!street)throw Error('street fixture');const X=street.x,Z=street.z;
 for(const sx of [-1,1])for(const sz of [-1,1]){const xs=[X+sx*.5,X+sx*2],zs=[Z+sz*.5,Z+sz*2];worldSolidBox([],Math.min(...xs),0,Math.min(...zs),Math.max(...xs),4,Math.max(...zs),[1,1,1]);}
 const actors=[a,b,c,d],starts=[[-3,0],[3,0],[0,-3],[0,3]],goals=starts.map(([x,z])=>({x:X-x*window.stage194GoalFactor,z:Z-z*window.stage194GoalFactor,feetY:0}));
 Object.assign(p,{x:54.5,z:54.5,feetY:6});
 for(let i=0;i<4;i++){const e=actors[i];Object.assign(e,{x:X+starts[i][0],z:Z+starts[i][1],feetY:0,aiEnabled:true,aiVisible:false,aiNextSense:1e9,attack:999,guardAwake:true});check(valid(e),'initial hull');}
 if(window.stage194Reverse)g.enemies.reverse();
 let used=false,arrived=false,steps=0,relief=0;
 if(typeof cityTrafficFinishArrival==='function'){const finish=cityTrafficFinishArrival;cityTrafficFinishArrival=function(e,p,dt,now){const x=e.x,z=e.z;const result=finish(e,p,dt,now);if(result&&Math.hypot(e.x-x,e.z-z)>1e-8)relief++;return result;};}
 for(let j=0;j<window.stage194Fps*30;j++){
  g.t+=1/window.stage194Fps;if(j%window.stage194Fps===0)actors.forEach((e,i)=>tacticalRemember(e,goals[i],g.t,'radio'));
  if(j===Math.round(2.5*window.stage194Fps)){p.x=65.5;p.z=65.5;p.feetY=0;}
  const before=actors.map(e=>[e.x,e.z,e.feetY]);updateEnemies(1/window.stage194Fps);steps++;
  used ||= actors.some(e=>typeof cityCrossWait!=="undefined"&&!!cityCrossWait.get(e));
  for(let i=0;i<4;i++){const e=actors[i],q=before[i];check(valid(e),'hull '+i);check(Math.hypot(e.x-q[0],e.z-q[1])<=e.speed/window.stage194Fps+1e-8,'speed '+i);}
  for(let i=0;i<4;i++)for(let k=i+1;k<4;k++)check(Math.hypot(actors[i].x-actors[k].x,actors[i].z-actors[k].z)>=enemyCrowdRadius(actors[i])+enemyCrowdRadius(actors[k])-.006-1e-7,'crowd');
  if(actors.every((e,i)=>Math.hypot(e.x-goals[i].x,e.z-goals[i].z)<.85)){arrived=true;break;}
 }
 if(!window.stage194Diagnostic){check(arrived,'crossing goals reached');check(relief>0,'arrival relief used');}
 check(!actors.some(e=>Object.keys(e).some(k=>k.startsWith('cityTraffic')||k.startsWith('cityCross'))),'transient state not serialized');
 return {ok:!failures.length,checks,failures,results:{street,used,arrived,steps,relief,poses:actors.map(e=>[e.x-X,e.z-Z])},gl:glReady};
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
      js=(ROOT/'dist/game.js').read_text('utf8');i=js.rindex('})();');injected=js[:i]+HOOK+f'window.stage194GoalFactor=1;window.stage194Fps={int(os.getenv("FPS","120"))};window.stage194Reverse={str(bool(os.getenv("REVERSE"))).lower()};window.stage194Diagnostic={str(bool(os.getenv("DIAGNOSTIC"))).lower()};'+js[i:]
      name='dev.html' if mobile else 'index.html';html=(ROOT/name).read_text('utf8')
      if not mobile:assert js in html;html=html.replace(js,injected,1)
      else:
       base='https://neon-stage194.local/';html=html.replace('<head>',f'<head><base href="{base}">',1)
       def route(r):
        rel=r.request.url.removeprefix(base)
        if rel=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
        f=(ROOT/rel).resolve()
        if f.is_relative_to(ROOT) and f.is_file():return r.fulfill(body=f.read_bytes())
        return r.abort()
       page.route(base+'**',route)
      page.set_content(html,wait_until='load',timeout=60000)
      result=page.evaluate('window.stage194Runtime()');print(name,result,flush=True)
      assert result['ok'] and not errors and result['gl']==gl,(result,errors)
      total+=result['checks']
     finally:ctx.close()
   finally:browser.close()
  print('STAGE194 BROWSER',total,'safety-only diagnostic' if os.getenv('DIAGNOSTIC') else 'PASS',flush=True)
