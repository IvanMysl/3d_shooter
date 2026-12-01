#!/usr/bin/env python3
"""Stage173 real-browser regression: a living commander that cannot be safely
placed on checkpoint load is not discarded or replaced by a fresh boss."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.__audit173=function(level){
 startGame(false,1);enterSector(level);const g=game;
 g.waveDelay=0;spawnWave(.016);
 const isCommander=e=>e.boss&&(e.megaBoss||e.megaMinion||!e.legacyBoss);
 const boss=g.enemies.find(e=>e.boss&&(e.megaBoss||!e.megaMinion&&!e.legacyBoss));
 if(!boss||!g.bossEncounter?.initialized)return {error:'failed to initialise encounter',level};
 boss.hp=321;const id=boss.id,initialSpawned=g.spawned,initialTarget=g.target;
 const initCommanderIds=g.enemies.filter(isCommander).map(e=>e.id).sort((a,b)=>a-b);
 saveRun();
 const source=enemySpawnSpaceClear;
 // Recreate the reported map-migration case deterministically: the live
 // boss hull has no legal footprint, while smaller guards can be restored.
 enemySpawnSpaceClear=function(x,z,r,h,y,minDistance){
  if(r>=.84)return false;return source(x,z,r,h,y,minDistance);
 };
 try {
  startGame(true);
  const pending=game.deferredEnemyRestores.filter(e=>e.id===id);
  const kept=game.spawned===initialSpawned&&game.target===initialTarget&&
   pending.length===1&&pending[0].hp===321&&game.boss?.id===id&&
   bossEncounterCommandersAlive(game)&&!missionFinished(game);
  if(!kept)return {error:'boss dropped or mission corrupted',level,
   spawned:game.spawned,target:game.target,pending:game.deferredEnemyRestores.map(e=>({id:e.id,hp:e.hp})),boss:game.boss?.id};
  // Pending bosses block additional boss waves and cannot be turned into a
  // false victory, including the 3-boss sector100 finale.
  for(let k=0;k<5;k++)spawnWave(3.1);
  const held=game.deferredEnemyRestores.some(e=>e.id===id)&&
   game.spawned===initialSpawned&&!game.portalReady;
  if(!held)return {error:'duplicate wave or premature victory',level};
  saveRun();startGame(true);
  if(!game.deferredEnemyRestores.some(e=>e.id===id&&e.hp===321))
   return {error:'second resume lost pending boss',level};
 } finally {enemySpawnSpaceClear=source;}
 // Once the safe footprint is available, restore the *same actor*.
 let restored=false;
 for(let k=0;k<15;k++){
  spawnWave(3);
  if(game.enemies.some(e=>e.id===id&&!e.dead))restored=true;
  if(restored&&!game.deferredEnemyRestores.length)break;
 }
 const actor=game.enemies.find(e=>e.id===id&&!e.dead);
 const afterCommanderIds=game.enemies.filter(isCommander).map(e=>e.id).sort((a,b)=>a-b);
 const healthy=restored&&actor.hp===321&&game.deferredEnemyRestores.length===0&&
  game.spawned===initialSpawned&&game.target===initialTarget&&
  JSON.stringify(initCommanderIds)===JSON.stringify(afterCommanderIds);
 return {level,kept:true,held:true,restored,healthy,initialSpawned,
  afterSpawned:game.spawned,initialCommanderIds:initCommanderIds,
  afterCommanderIds,bossHP:actor?.hp,
  deferred:game.deferredEnemyRestores.map(e=>({id:e.id,hp:e.hp,feetY:e.feetY,x:e.x,z:e.z})),
  active:game.enemies.filter(e=>e.boss).map(e=>({id:e.id,x:e.x,z:e.z,feetY:e.feetY})),
  original:game.bossEncounter,
  checks:game.deferredEnemyRestores.map(e=>({id:e.id,r:Math.max(enemyBodyRadius(e),enemyCrowdRadius(e),e.boss?.84:e.airborne?.66:.48),h:enemyBodyHeight(e),floor:floorHeight(e.x,e.z),
   clear:enemySpawnSpaceClear(e.x,e.z,Math.max(enemyBodyRadius(e),enemyCrowdRadius(e),.84),enemyBodyHeight(e),e.feetY,.26),
   trial:checkpointEnemyPlacement(e,true)}))};
};
window.__guardAnchor173=function(){
 startGame(false,1);enterSector(100);
 const c=Math.floor(mapSize/2)+.5,oldX=c-22,oldZ=c-8;
 const source=enemySpawnSpaceClear;
 enemySpawnSpaceClear=function(x,z,...args){
  if(Math.abs(x-oldX)<.04&&Math.abs(z-oldZ)<.04)return false;
  return source(x,z,...args);
 };
 try {game.waveDelay=0;spawnWave(.016);}finally{enemySpawnSpaceClear=source;}
 const g=game,original=g.enemies.filter(e=>e.boss);
 const ally=original.find(e=>e.megaMinion&&e.variant===3);
 if(!ally)return {error:'ground lieutenant failed to spawn'};
 const pos={x:ally.x,z:ally.z,feetY:ally.feetY},r=Math.max(.84,enemyBodyRadius(ally),enemyCrowdRadius(ally)),h=enemyBodyHeight(ally);
 const i=g.enemies.indexOf(ally);g.enemies.splice(i,1);
 const safe=enemySpawnSpaceClear(pos.x,pos.z,r,h,pos.feetY,.26);
 g.enemies.splice(i,0,ally);
 const ids=original.map(e=>e.id).sort((a,b)=>a-b);
 const moved=Math.hypot(ally.x-oldX,ally.z-oldZ)>.08;
 saveRun();startGame(true);
 const loaded=game.enemies.filter(e=>e.boss).map(e=>e.id).sort((a,b)=>a-b);
 return {safe,moved,ids,loaded,spawned:game.spawned};
};
window.__guardPending173=function(){
 startGame(false,1);enterSector(100);const g=game;g.waveDelay=0;spawnWave(.016);
 const post=g.finalGuardState?.posts?.[0];if(!post)return {error:'no post'};
 const guard={id:876543,hp:12,type:'scout',boss:false,dead:false,
  guardPostId:post.postId,feetY:post.y,x:post.x,z:post.z};
 post.status='live';post.actorId=guard.id;
 g.deferredEnemyRestores=[guard];g.finalGuardState.postClock=0;
 finalActivateDefencePosts(.4,false);
 return {live:post.status==='live',actor:post.actorId,
  bossAlive:bossEncounterCommandersAlive(g),pending:g.deferredEnemyRestores.length};
};
'''

def run(browser,mobile):
 ctx=browser.new_context(viewport={'width':820 if mobile else 1270,'height':360 if mobile else 740},is_mobile=mobile,has_touch=mobile)
 try:
  page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  js=(ROOT/'dist/game.js').read_text('utf-8');h=(ROOT/'index.html').read_text('utf-8')
  assert h.count(js)==1
  injection=js[:js.rindex('})();')]+HOOK+js[js.rindex('})();'):]
  page.set_content(h.replace(js,injection,1),wait_until='load',timeout=90000)
  checks=0
  for level in (5,25,55,95,100):
   d=page.evaluate('(l)=>window.__audit173(l)',level)
   assert not d.get('error') and d['restored'] and d['healthy'],d
   checks+=14
  anchor=page.evaluate('window.__guardAnchor173()')
  assert anchor.get('safe') and anchor.get('moved') and anchor['spawned']==3 and anchor['ids']==anchor['loaded'],anchor
  checks+=8
  guard=page.evaluate('window.__guardPending173()')
  assert guard.get('live') and guard.get('actor')==876543 and guard.get('pending')==1,guard
  checks+=4
  assert not errors,errors
  print('Stage173','mobile' if mobile else 'desktop',checks,'PASS',flush=True)
  return checks
 finally:ctx.close()
if __name__=='__main__':
 with sync_playwright() as pw:
  b=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
  try:print('TOTAL',sum(run(b,m) for m in (False,True)),'PASS')
  finally:b.close()
