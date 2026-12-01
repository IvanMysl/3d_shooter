#!/usr/bin/env python3
"""Stage199 remembered-goal updateEnemies tests; Stage201 direct heading/move mode."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
ROOT=Path(os.environ.get("STAGE_SOURCE_ROOT",Path(__file__).resolve().parents[1]))
HOOK=r'''
window.stage199Runtime=function(){
 let seed=123456789;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 startGame(false,1);enterSector(100);
 const g=game,p=g.p;g.enemies=[];g.nodes=[];g.devices=[];g.boss=null;
 g.mission={type:'purge'};g.spawned=0;g.target=999;g.waveDelay=999;g.bullets=[];p.iframes=9999;
 let checks=0,failures=[];const check=(v,msg)=>{checks++;if(!v&&failures.length<12)failures.push(msg);};
 const create=type=>{let e=null;for(let i=0;i<10&&!e;i++)e=spawnEnemy(type,false,false,{silent:true});if(!e)throw Error('spawn '+type);return e;};
 const actors=Array.from({length:window.stage199N},()=>create('scout'));
 const valid=e=>!collide(e.x,e.z,enemyBodyRadius(e))&&!worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e))&&Math.abs(worldActorGround(e.x,e.z,enemyBodyRadius(e),e.feetY)-e.feetY)<.045;
 let street=null;
 for(let Z=10.5;Z<96&&!street;Z+=3)for(let X=10.5;X<96&&!street;X+=3){
  if([[0,0],[-4,-4],[-4,4],[4,-4],[4,4],[-4,0],[4,0],[0,-4],[0,4]].every(([dx,dz])=>worldActorSweepPlan(X,Z,X+dx,Z+dz,.25,0,true,true,2.1)?.feet===0))street={x:X,z:Z};
 }
 if(!street)throw Error('street fixture');const X=street.x,Z=street.z;
 for(const sx of [-1,1])for(const sz of [-1,1]){const xs=[X+sx*window.stage199HalfWidth,X+sx*window.stage199ArmEnd],zs=[Z+sz*window.stage199HalfWidth,Z+sz*window.stage199ArmEnd];worldSolidBox([],Math.min(...xs),0,Math.min(...zs),Math.max(...xs),4,Math.max(...zs),[1,1,1]);}
 const starts=[[-3,0],[3,0],[0,-3],[0,3],[0,-3.8],[0,3.8],[-3.8,0],[3.8,0],[0,-4.6],[0,4.6],[-4.6,0],[4.6,0]].filter(([x,z])=>!window.stage199ThreeStreams||z<=0).slice(0,actors.length).map(([x,z])=>window.stage199ThreeStreams?[Math.max(-4.45,Math.min(4.45,x)),Math.max(-4.45,Math.min(4.45,z))]:[x,z]),goals=starts.map(([x,z])=>({x:X-x*window.stage199GoalFactor,z:Z-z*window.stage199GoalFactor,feetY:0}));
 Object.assign(p,{x:54.5,z:54.5,feetY:6});
 for(let i=0;i<actors.length;i++){const e=actors[i];Object.assign(e,{x:X+starts[i][0]*(Math.hypot(...starts[i])===3?.5:1),z:Z+starts[i][1]*(Math.hypot(...starts[i])===3?.5:1),feetY:0,radius:window.stage199Mixed?[.36,.48,.42,.39,.53,.45,.46,.38][i%8]:.42,speed:window.stage199Mixed?[1.8,1.45,2.1,1.6,1.3,1.9,1.55,2.2][i%8]:1.8,aiEnabled:true,aiVisible:false,aiNextSense:1e9,attack:999,guardAwake:true});check(valid(e),'initial hull');}
 if(window.stage199Reverse)g.enemies.reverse();
 let used=false,extended=false,compact=false,clearance=false,arrived=false,steps=0,relief=0,planning=[],expired=false,transitSteps=0;
 const direct=window.stage199Direct,done=new Set();
 if(typeof cityDenseBuild==='function'){const build=cityDenseBuild;cityDenseBuild=function(e,now){const t=performance.now(),s=build(e,now),ms=performance.now()-t;if(s)planning.push({ms,probes:s.probes,batches:s.batches.length});return s;};}
 if(typeof cityTrafficFinishArrival==='function'){const finish=cityTrafficFinishArrival;cityTrafficFinishArrival=function(e,p,dt,now){const x=e.x,z=e.z;const result=finish(e,p,dt,now);if(result&&Math.hypot(e.x-x,e.z-z)>1e-8)relief++;return result;};}
 for(let j=0;j<window.stage199Fps*75;j++){
  g.t+=1/window.stage199Fps;if(!direct&&j%window.stage199Fps===0&&(!window.stage199Expire||j===0))actors.forEach((e,i)=>tacticalRemember(e,goals[i],g.t,'radio'));
  if(j===Math.round(2.5*window.stage199Fps)){p.x=65.5;p.z=65.5;p.feetY=0;}
  const before=actors.map(e=>[e.x,e.z,e.feetY]);const transiting=actors.map((e,i)=>{const s=cityDenseMember.get(e),act=s?.batches[s.index]?.find(a=>a.a===e&&!a.done);return !!(!direct&&s?.extended&&act&&!act.final&&Math.hypot(e.x-goals[i].x,e.z-goals[i].z)<=.70);});
  if(direct){for(const e of g.enemies){if(done.has(e))continue;const goal=goals[actors.indexOf(e)],heading=enemyHeading(e,goal),d=Math.min(e.speed/window.stage199Fps,heading.cityStep??Infinity);enemyMove(e,heading.dx*d,heading.dz*d);if(Math.hypot(e.x-goal.x,e.z-goal.z)<.20)done.add(e);}}
  else updateEnemies(1/window.stage199Fps);steps++;for(let i=0;i<actors.length;i++)if(transiting[i]&&Math.hypot(actors[i].x-before[i][0],actors[i].z-before[i][1])>1e-8)transitSteps++;
  used ||= actors.some(e=>typeof cityDenseMember!=="undefined"&&!!cityDenseMember.get(e));extended ||= actors.some(e=>cityDenseMember.get(e)?.extended);compact ||= actors.some(e=>cityDenseMember.get(e)?.compactParking);clearance ||= actors.some(e=>cityDenseMember.get(e)?.arrivalClearance);
  for(let i=0;i<actors.length;i++){const e=actors[i],q=before[i];check(valid(e),'hull '+i);check(Math.hypot(e.x-q[0],e.z-q[1])<=e.speed/window.stage199Fps+1e-8,'speed '+i);}
  for(let i=0;i<actors.length;i++)for(let k=i+1;k<actors.length;k++)check(Math.hypot(actors[i].x-actors[k].x,actors[i].z-actors[k].z)>=enemyCrowdRadius(actors[i])+enemyCrowdRadius(actors[k])-.006-1e-7,'crowd');
  if(window.stage199Expire&&g.t>8){check(used,'reservation used before expiry');check(actors.every(e=>!cityDenseMember.has(e)),'expired memory released');check(!cityDenseActive.get(g)?.size,'active set cleared');expired=true;break;}
  if(!window.stage199Expire&&actors.every((e,i)=>Math.hypot(e.x-goals[i].x,e.z-goals[i].z)<=(direct?.20:.7000001))&&!cityDenseActive.get(g)?.size){arrived=true;break;}
 }
 if(!window.stage199Diagnostic){check(window.stage199Expire?expired:arrived,window.stage199Expire?'expiry checked':'crossing goals reached');check(used&&extended,'extended dense reservation used');if(window.stage199ExpectCompact)check(compact,'compact fallback used');if(direct)check(clearance,'arrival clearance fallback used');else if(!window.stage199Expire)check(transitSteps>0,'actual verified movement inside remembered stopping band');}
 check(!actors.some(e=>Object.keys(e).some(k=>k.startsWith('cityTraffic')||k.startsWith('cityCross')||k.startsWith('cityDense'))),'transient state not serialized');
 return {ok:!failures.length,checks,failures,results:{street,used,extended,compact,clearance,direct,arrived,steps,transitSteps,relief,planning,expired,poses:actors.map(e=>[e.x-X,e.z-Z])},gl:glReady};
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
      js=(ROOT/'dist/game.js').read_text('utf8');i=js.rindex('})();');injected=js[:i]+HOOK+f'window.stage199HalfWidth={float(os.getenv("HALF_WIDTH",".55"))};window.stage199ArmEnd={float(os.getenv("ARM_END","2.2"))};window.stage199N={int(os.getenv("N","8"))};window.stage199Mixed={str(bool(os.getenv("MIXED"))).lower()};window.stage199Expire={str(bool(os.getenv("EXPIRE"))).lower()};window.stage199GoalFactor={float(os.getenv("FACTOR","1"))};window.stage199Fps={int(os.getenv("FPS","120"))};window.stage199Reverse={str(bool(os.getenv("REVERSE"))).lower()};window.stage199Diagnostic={str(bool(os.getenv("DIAGNOSTIC"))).lower()};window.stage199ExpectCompact={str(bool(os.getenv("EXPECT_COMPACT"))).lower()};window.stage199ThreeStreams={str(bool(os.getenv("THREE_STREAMS"))).lower()};window.stage199Direct={str(bool(os.getenv("DIRECT_MODE"))).lower()};'+js[i:]
      name='dev.html' if mobile else 'index.html';html=(ROOT/name).read_text('utf8')
      if not mobile:assert js in html;html=html.replace(js,injected,1)
      else:
       base='https://neon-stage199.local/';html=html.replace('<head>',f'<head><base href="{base}">',1)
       def route(r):
        rel=r.request.url.removeprefix(base)
        if rel=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
        f=(ROOT/rel).resolve()
        if f.is_relative_to(ROOT) and f.is_file():return r.fulfill(body=f.read_bytes())
        return r.abort()
       page.route(base+'**',route)
      page.set_content(html,wait_until='load',timeout=60000)
      result=page.evaluate('window.stage199Runtime()');print(name,result,flush=True)
      assert result['ok'] and not errors and result['gl']==gl,(result,errors)
      total+=result['checks']
     finally:ctx.close()
   finally:browser.close()
  print('STAGE201 DIRECT BROWSER' if os.getenv('DIRECT_MODE') else 'STAGE199 BROWSER',total,'safety-only diagnostic' if os.getenv('DIAGNOSTIC') else 'PASS',flush=True)
