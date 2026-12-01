#!/usr/bin/env python3
"""Stage205 sequential campaign replay and controlled multi-airframe stress."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
ROOT=Path(os.environ.get('STAGE_SOURCE_ROOT',Path(__file__).resolve().parents[1]))
HOOK=r'''
window.stage205Live=(opts)=>{
 let seed=opts.seed>>>0;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 startGame(false,1);enterSector(opts.level);
 let g=game,p=g.p;dc.splashUntil=0;g.waveDelay=0;p.iframes=99999;
 const dt=1/opts.fps,frames=opts.fps*opts.seconds;
 let maxActors=0,maxAwake=0,maxBullets=0,checks=0,moved=new Set(),types=new Set(),ids=new Set(),killIds=[],failures=[],initialBad=[],hullEvents=[],crowdEvents=[],prevBad=new Set(),prevCrowd=new Set(),latencies=[],maxWork=0,maxArrival=0,maxWaiting=0,maxQueue=0,maxMemo=0,shots=0,visible=0,hidden=0;
 const fail=(msg)=>{if(failures.length<20)failures.push(msg);};const check=(ok,msg)=>{checks++;if(!ok)fail(msg);};
 let added=[];
 if(opts.mass){
  // Test fixture only: place every airframe through the real spawn API, no
  // collider changes and no modifications to campaign wave limits.
  const types=['drone','skyhunter','skyguard','stormray',...Object.keys(ENDEMIC_AIR)];
  for(const [i,type] of types.entries()){
   let placed=null;
   for(const y of [3,6,9,12,15]){
    for(const d of [7,9,11,13,16,19]){
     for(let j=0;j<32;j++){
      const a=(j+i*7)*Math.PI/16,x=p.x+d*Math.cos(a),z=p.z+d*Math.sin(a);
      if(x<2||z<2||x>mapSize-2||z>mapSize-2)continue;
      placed=spawnEnemy(type,false,i%2===1,{place:{x,z,feetY:y}});
      if(placed)break;
     }if(placed)break;
    }if(placed)break;
   }
   if(!placed||!placed.airborne)throw Error('air stress fixture spawn failed '+type);
   added.push([placed.id,placed.type,placed.elite]);
  }
 }
 let visits=[],trace=2166136261,airFrames=0,airTypes=new Set(),airPairs=0,airHullEvents=[],airCrowdEvents=[],airInitialBad=[],maxAir=0;
 const perf={};let fieldQueries=0,fieldRequests=0,fieldActual=0,fieldReused=0,fieldMs=0;
 const oldRebuild=rebuildNavigation,oldEdge=enemyNavEdge;
 let withinField=false;enemyNavEdge=function(...args){if(withinField)fieldQueries++;return oldEdge.apply(this,args);};
 rebuildNavigation=function(...args){const f=navField,t=performance.now();withinField=true;try{return oldRebuild.apply(this,args);}finally{withinField=false;fieldRequests++;fieldMs+=performance.now()-t;if(f===navField)fieldReused++;else fieldActual++;}};
 const measured=(name,fn)=>{const v=perf[name]??(perf[name]={calls:0,ms:0,max:0,accepted:0});return function(...args){const t=performance.now(),result=fn.apply(this,args),elapsed=performance.now()-t;v.calls++;v.ms+=elapsed;v.max=Math.max(v.max,elapsed);if(result)v.accepted++;return result;};};
 if(opts.profile){updateEnemies=measured('updateEnemies',updateEnemies);rebuildNavigation=measured('rebuildNavigation',rebuildNavigation);cityNavRunSlice=measured('cityNavRunSlice',cityNavRunSlice);cityDenseBuild=measured('cityDenseBuild',cityDenseBuild);tacticalMemoryField=measured('tacticalMemoryField',tacticalMemoryField);if(typeof cityNavEndFrame==='function')cityNavEndFrame=measured('cityNavEndFrame',cityNavEndFrame);}
 const traceValue=v=>{const s=JSON.stringify(v);for(let k=0;k<s.length;k++)trace=Math.imul(trace^s.charCodeAt(k),16777619)>>>0;};
 const q=(e)=>({x:e.x,z:e.z,y:e.feetY,type:e.type,id:e.id,boss:!!e.boss,air:!!e.airborne});
 for(let i=0;i<frames;i++){
  if(opts.mode==='tour'&&i>0&&i%Math.round(opts.fps*3)===0){
   const guards=g.enemies.filter(e=>!e.dead&&e.buildingGuard&&!e.guardAwake);
   const candidates=[...guards,...(g.finalGuardState?.posts||[]).filter(v=>v.status==='pending')];let placed=false;
   for(const e of candidates){const feet=e.feetY??e.y;for(const d of [2,3,4]){for(let k=0;k<16;k++){const a=k*Math.PI/8,x=e.x+d*Math.cos(a),z=e.z+d*Math.sin(a);
    if(collide(x,z,.23)||worldSolidBodyCollision(x,z,.23,feet,PLAYER_SOLID_HEIGHT)||Math.abs(worldActorGround(x,z,.23,feet)-feet)>.045)continue;
    if(worldActorBlockers(p,.23,true,false).some(b=>feet+PLAYER_SOLID_HEIGHT>b.feet+.004&&feet<b.feet+b.height-.004&&Math.hypot(b.x-x,b.z-z)<b.radius+.10))continue;
    Object.assign(p,{x,z,feetY:feet,vy:0,grounded:true,flying:false});visits.push([i,x,z,feet]);placed=true;break;}if(placed)break;}if(placed)break;}
  }
  if(i===opts.fps*5||i===opts.fps*12||i===opts.fps*19){const victim=g.enemies.find(e=>!e.dead&&!e.boss&&(!e.buildingGuard||e.guardAwake));if(victim){hurtEnemy(victim,1e7,{penetration:1});killIds.push(victim.id);}}
  // Scripted player controls, no forced enemy positions or synthetic walls.
  if(i%Math.round(opts.fps*2.4)===0){p.yaw+=.93;input.mx=0;input.mz=opts.stationary?0:1;}
  const before=new Map(g.enemies.map(e=>[e.id,q(e)]));
  input.fire=(i%Math.round(opts.fps*3))<opts.fps;
  const t=performance.now();update(dt);latencies.push(performance.now()-t);
  check(g.state==='playing','test pilot survived');
  const live=g.enemies.filter(e=>!e.dead);maxActors=Math.max(maxActors,live.length);maxAwake=Math.max(maxAwake,live.filter(e=>!e.buildingGuard||e.guardAwake).length);maxBullets=Math.max(maxBullets,g.bullets.length);
  const currentBad=new Set(),currentCrowd=new Set();maxAir=Math.max(maxAir,live.filter(e=>e.airborne).length);
  const cap=cityNavRevision?.[0]===g;
  if(cap){maxWork=Math.max(maxWork,cityNavWork);maxArrival=Math.max(maxArrival,cityArrivalWork);maxWaiting=Math.max(maxWaiting,cityNavWaiting.size);maxQueue=Math.max(maxQueue,cityArrivalQueue.size);check(cityNavWork<=24&&cityArrivalWork<=24,'navigation budgets');for(const s of cityNavWaiting)maxMemo=Math.max(maxMemo,s.edgeMemo?.size||0);}
  for(const e of live){types.add(e.type);ids.add(e.id);const old=before.get(e.id);check([e.x,e.z,e.feetY,e.hp,e.speed,e.attack].every(Number.isFinite),'nonfinite actor '+e.id);if(old&&Math.hypot(old.x-e.x,old.z-e.z)>.00001)moved.add(e.id);if(e.aiVisible)visible++;else if(e.aiEnabled)hidden++;
   if(e.airborne){airFrames++;airTypes.add(e.megaBoss?'leviathan':e.type);const r=enemyBodyRadius(e),h=enemyBodyHeight(e);checks++;
    if(collide(e.x,e.z,r)||worldSolidBodyCollision(e.x,e.z,r,e.feetY,h)||e.feetY+h>ceilingHeight()+.004){if(airHullEvents.length<20)airHullEvents.push({i,old,actor:q(e),h,r,ceiling:ceilingHeight()});if(!old&&airInitialBad.length<20)airInitialBad.push(q(e));}
   }else{const r=enemyBodyRadius(e),h=enemyBodyHeight(e);const bad=collide(e.x,e.z,r)||worldSolidBodyCollision(e.x,e.z,r,e.feetY,h);checks++;
    if(bad){currentBad.add(e.id);if(!prevBad.has(e.id)&&hullEvents.length<20)hullEvents.push({i,old,actor:q(e)});if(!old)initialBad.push(q(e));}
   }
  }
  for(let a=0;a<live.length;a++)for(let b=a+1;b<live.length;b++){
   const e=live[a],f=live[b];if(e.airborne||f.airborne){airPairs++;checks++;
    if(e.feetY+enemyBodyHeight(e)>f.feetY+.004&&f.feetY+enemyBodyHeight(f)>e.feetY+.004){
     const d=Math.hypot(e.x-f.x,e.z-f.z),limit=Math.max(enemyCrowdRadius(e),enemyBodyRadius(e))+Math.max(enemyCrowdRadius(f),enemyBodyRadius(f))-.006;
     if(d<limit-1e-7&&airCrowdEvents.length<20)airCrowdEvents.push({i,d,limit,a:q(e),b:q(f)});
    }continue;
   }
   checks++;if(e.feetY+enemyBodyHeight(e)<=f.feetY+.004||f.feetY+enemyBodyHeight(f)<=e.feetY+.004)continue;
   const d=Math.hypot(e.x-f.x,e.z-f.z),limit=enemyCrowdRadius(e)+enemyCrowdRadius(f)-.006;
   if(d<limit-1e-7){const key=[e.id,f.id].sort((x,y)=>x-y).join(':');currentCrowd.add(key);if(!prevCrowd.has(key)&&crowdEvents.length<20)crowdEvents.push({i,d,limit,a:q(e),b:q(f)});}
  }
  prevBad=currentBad;prevCrowd=currentCrowd;
  traceValue([p.x,p.z,p.feetY,p.shots,g.spawned,g.kills,g.bullets.length,live.map(e=>[e.id,e.x,e.z,e.feetY,e.hp,e.attack,e.stun,!!e.aiVisible])]);
  check(new Set(live.map(e=>e.id)).size===live.length,'unique ids');
  check(killIds.every(id=>!live.some(e=>e.id===id)),'dead removed');
  shots=Math.max(shots,p.shots||0);
 }
 input.fire=false;input.mx=input.mz=0;
 let resume=null;
 if(opts.resume){
  const prior={sector:g.sector,spawned:g.spawned,target:g.target,kills:g.kills,score:g.score,waves:g.bossEncounter?.reinforcements||0,commanders:g.enemies.filter(e=>e.boss&&!e.dead).map(e=>[e.id,e.hp,e.protection]).sort((a,b)=>a[0]-b[0])};
  saveRun();const serialized=JSON.parse(JSON.stringify(save.checkpoint));
  check(!serialized.live.enemies.some(e=>Object.keys(e).some(k=>k.startsWith('cityNav')||k.startsWith('cityDense')||k.startsWith('cityArrival'))),'transient navigation not serialized');
  startGame(true);dc.splashUntil=0;const restored=game;
  const commanders=[...restored.enemies,...restored.deferredEnemyRestores].filter(e=>e.boss&&!e.dead).map(e=>[e.id,e.hp,e.protection]).sort((a,b)=>a[0]-b[0]);
  check(restored!==g&&restored.sector===prior.sector&&restored.spawned===prior.spawned&&restored.target===prior.target&&restored.kills===prior.kills&&restored.score===prior.score,'checkpoint combat progress preserved');
  check(JSON.stringify(commanders)===JSON.stringify(prior.commanders),'all active/deferred boss identities and health preserved');
  check(!cityNavRevision&&!cityNavWaiting.size&&!cityArrivalQueue.size&&!cityArrivalReserved.size,'resume does not retain previous navigation state');
  restored.p.iframes=99999;for(let j=0;j<opts.fps*3;j++){update(dt);check(game.state==='playing','resumed simulation running');for(const e of game.enemies)check([e.x,e.z,e.feetY,e.hp].every(Number.isFinite),'finite actor after resume');}
  resume={prior,commanders,active:restored.enemies.length,deferred:restored.deferredEnemyRestores.length,waves:restored.bossEncounter?.reinforcements||0};
 }
 latencies.sort((a,b)=>a-b);const pct=f=>latencies[Math.min(latencies.length-1,Math.floor(latencies.length*f))];
 return {opts,added,fieldQueries,fieldRequests,fieldActual,fieldReused,fieldMs,checks,failures,visits,perf,resume,airFrames,airTypes:[...airTypes].sort(),airPairs,airHullEvents,airCrowdEvents,airInitialBad,maxAir,trace:trace.toString(16),maxActors,maxAwake,maxBullets,uniqueActors:ids.size,moved:moved.size,types:[...types].sort(),killIds,shots,visible,hidden,maxWork,maxArrival,maxWaiting,maxQueue,maxMemo,hullEvents,crowdEvents,initialBad,ms:{p50:pct(.5),p95:pct(.95),max:pct(1)},gl:glReady,final:{spawned:g.spawned,kills:g.kills,waves:g.bossEncounter?.reinforcements||0,active:g.enemies.length,player:[p.x,p.z,p.feetY]}};
};
'''
def run(browser,filename,opts):
 mobile=filename=='dev.html';ctx=browser.new_context(viewport={'width':820 if mobile else 1280,'height':380 if mobile else 720},is_mobile=mobile,has_touch=mobile)
 try:
  pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  js=(ROOT/'dist/game.js').read_text();html=(ROOT/filename).read_text();i=js.rindex('})();');injected=js[:i]+HOOK+js[i:]
  if not mobile:
   assert js in html;html=html.replace(js,injected,1)
  else:
   base='https://stage204.test/';html=html.replace('<head>',f'<head><base href="{base}">',1)
   def route(r):
    rel=r.request.url.removeprefix(base)
    if rel=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
    f=(ROOT/rel).resolve();return r.fulfill(body=f.read_bytes()) if f.is_relative_to(ROOT) and f.is_file() else r.abort()
   pg.route(base+'**',route)
  pg.set_content(html,wait_until='load',timeout=90000)
  result=pg.evaluate('window.stage205Live',opts);result['pageErrors']=errors
  import json;print(filename,json.dumps(result,ensure_ascii=False),flush=True)
  assert not result['failures'] and not errors,result
  assert result['airFrames']>0,result
  if opts['mass']:assert len(result['added'])==12 and len(result['airTypes'])>=12,result
  assert result['maxActors']>0 and result['moved']>0 and result['shots']>0,result
  if not os.getenv('DIAGNOSTIC'):assert not result['hullEvents'] and not result['crowdEvents'] and not result['initialBad'] and not result['airHullEvents'] and not result['airCrowdEvents'] and not result['airInitialBad'],result
  return result
 finally:ctx.close()
if __name__=='__main__':
 with sync_playwright() as p:
  b=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-webgl'])
  try:
   for level in [int(os.getenv('LEVEL','100'))]:
    for filename in os.getenv('FILES','index.html,dev.html').split(','):
     run(b,filename,dict(level=level,seed=int(os.getenv('SEED','314159')),fps=int(os.getenv('FPS','30')),seconds=int(os.getenv('SECONDS_SIM','25')),mode=os.getenv('MODE','normal'),profile=bool(os.getenv('PROFILE')),resume=bool(os.getenv('RESUME')),mass=bool(os.getenv('MASS')),stationary=bool(os.getenv('STATIONARY'))))
  finally:b.close()
