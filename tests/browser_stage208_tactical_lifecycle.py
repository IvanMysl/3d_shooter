#!/usr/bin/env python3
"""Exercise real campaign scene transitions, tactical hearing and cache ownership."""
import os,json
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(os.environ.get('STAGE_SOURCE_ROOT',Path(__file__).resolve().parents[1]))
HOOK=r'''
window.stage208Lifecycle=()=>{
 let seed=481516;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 let checks=0,failures=[],results=[];const check=(v,msg)=>{checks++;if(!v)failures.push(msg);};
 const snapshot=()=>({memory:tacticalFieldCache.size,chassis:groundChassisCache.size,edges:groundChassisEdges.size,refs:[!!tacticalFieldRevision,!!groundChassisRevision,!!tacticalCoverBudgetScene,!!tacticalCommandScene,!!tacticalSpeciesScene],noise:!!game?.aiNoise,builds:tacticalFieldBuilds});
 const geometryRefs=()=>[playerNavGraph,worldEquipmentIndexCache,missionWaypointGroundCache,missionGuideCache];
 const geometryCurrent=()=>geometryRefs().every((ref,i)=>!ref||(i===0?ref.revision[0]===game&&ref.revision[1]===mapCells:ref.game===game&&ref.map===mapCells));
 const prime=()=>{
  const g=game,p=g.p, target={x:p.x,z:p.z,feetY:p.feetY};
  check(!!tacticalMemoryField(target),'real memory field constructed');
  const e={id:17,type:'shooter',x:p.x+5,z:p.z,feetY:p.feetY,aiEnabled:true,aiVisible:true,aiLastSightAt:g.t,aiKnownAt:g.t,aiKnownX:p.x,aiKnownZ:p.z,aiKnownY:p.feetY,range:15,hp:100,maxhp:100,radius:.5};
  check(!!groundChassisField(e,target),'real chassis field constructed');
  tacticalFindCover(e,g.t);tacticalCommandBudget(g.t);tacticalSpeciesBudget(g.t);
  playerNavState();worldEquipmentGrid();missionWaypointGroundField(p);missionField(p);
  check(geometryRefs().every(Boolean),'four real geometry/mission caches primed');
  check(snapshot().refs.every(Boolean),'all five scene references primed');
  // Check actual shot path, not a fabricated noise object.
  p.cooldown=0;p.heat=0;p.heatLock=0;shoot();check(!!g.aiNoise&&g.aiNoise.at===g.t,'real shot produced noise');
  return g.aiNoise;
 };
 const cleared=(label,checkNoise=true)=>{const s=snapshot();results.push({label,...s});check(!s.memory&&!s.chassis&&!s.edges&&!s.refs.some(Boolean),label+' cache references cleared');if(checkNoise)check(!s.noise,label+' no stale shot');};
 save.campaign.highestUnlocked=100;startGame(false,45);dc.splashUntil=0;game.t=30.1;
 const old=prime(),before=snapshot(),oldGeometry=geometryRefs();results.push({label:'primed',...before});
 // No scene transition: cached fields and budgets must survive an ordinary frame.
 game.state='paused';frame(performance.now());game.state='playing';
 check(JSON.stringify(snapshot())===JSON.stringify(before),'pause preserves active scene cache and noise');
 check(geometryRefs().every((ref,i)=>ref===oldGeometry[i]),'pause preserves geometry cache identity');
 enterSector(46);cleared('sector');
 check(geometryCurrent()&&geometryRefs().every((ref,i)=>ref!==oldGeometry[i]),'sector geometry caches do not retain previous map');
 // Reproduce the former sound leak with a sensor isolated from visual contact:
 // time and coordinates of the shot are real. A nearby listener is controlled.
 const listener={id:8,type:'scout',x:old.x+1,z:old.z,feetY:old.feetY};
 const oldClear=enemyCombatClear;enemyCombatClear=()=>false;
 try{tacticalScan(listener,game.p,game);check(!Number.isFinite(listener.aiKnownAt),'new sector cannot hear prior sector shot');}finally{enemyCombatClear=oldClear;}
 // Reuse the same half-second bucket: first new scene build must be allowed.
 check(!!tacticalMemoryField(game.p),'new sector immediately permits memory field');
 game.t=31;prime();menu();frame(performance.now());cleared('menu');
 check(geometryRefs().every(ref=>!ref),'menu releases four additional scene references');
 startGame(false,45);dc.splashUntil=0;game.t=32;prime();const priorGeometry=geometryRefs();saveRun();startGame(true);dc.splashUntil=0;cleared('resume');
 check(geometryCurrent()&&geometryRefs().every((ref,i)=>ref!==priorGeometry[i]),'resume geometry caches belong only to restored scene');
 return {checks,failures,results};
};
'''
if __name__=='__main__':
 with sync_playwright() as p:
  b=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-webgl'])
  try:
   for filename in os.getenv('FILES','index.html,dev.html').split(','):
    ctx=b.new_context(viewport={'width':820,'height':380},is_mobile=filename=='dev.html',has_touch=filename=='dev.html')
    try:
     pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
     js=(ROOT/'dist/game.js').read_text();html=(ROOT/filename).read_text();i=js.rindex('})();');injected=js[:i]+HOOK+js[i:]
     html=html.replace('<head>','<head><script>window.requestAnimationFrame=()=>0;window.setTimeout=()=>0;</script>',1)
     if filename=='index.html':assert js in html;html=html.replace(js,injected,1)
     else:
      base='https://stage208-lifecycle.test/';html=html.replace('<head>',f'<head><base href="{base}">',1)
      def route(r):
       rel=r.request.url.removeprefix(base)
       if rel=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
       f=(ROOT/rel).resolve();return r.fulfill(body=f.read_bytes()) if f.is_relative_to(ROOT) and f.is_file() else r.abort()
      pg.route(base+'**',route)
     pg.set_content(html,wait_until='load',timeout=90000)
     result=pg.evaluate('window.stage208Lifecycle()');print(filename,json.dumps(result),flush=True)
     assert not errors,errors
     if not os.getenv('DIAGNOSTIC'):assert not result['failures'],result
    finally:ctx.close()
  finally:b.close()
