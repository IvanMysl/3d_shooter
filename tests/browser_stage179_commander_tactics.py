#!/usr/bin/env python3
"""Stage179: real Chromium world, observed boss tactics and actual swept movement."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.stage179Runtime=function(level){
 startGame(false,1);enterSector(level);
 const g=game,p=g.p;g.enemies=[];g.spawned=0;g.target=999;g.waveDelay=999;g.t=20;
 g.bullets=[];g.aiNoise=null;
 let checks=[],note=(v,n)=>checks.push({ok:!!v,name:n});
 let e=null,legal=null,tried=0;
 // Boss spawn is intentionally randomized and physically constrained. Search
 // several LEGALLY SPAWNED commanders rather than assuming a particular
 // unoccupied corridor exists beside the first spawn on an elaborate map.
 for(let attempt=0;attempt<8&&!legal;attempt++){
  g.enemies=[];g.boss=null;
  e=spawnEnemy('boss',true,false,{silent:true});
  if(!e)continue;
  g.enemies=[e];
  for(const r of [2.8,3.5,5,7.5,10,12,15])for(let j=0;j<24&&!legal;j++){
   const angle=Math.PI*2*j/24,x=e.x+Math.cos(angle)*r,z=e.z+Math.sin(angle)*r;
   if(x<2||z<2||x>mapSize-2||z>mapSize-2)continue;
   const feet=floorHeight(x,z);tried++;
   if(Math.abs(feet-(e.feetY||0))>.4||
    worldSolidBodyCollision(x,z,.30,feet,1.72)||collide(x,z,.30))continue;
   const t={x,z,feetY:feet};
   if(!enemyCombatClear(e,t,Math.min(2.4,enemyBodyHeight(e)*.62),1.05))continue;
   legal=t;
  }
 }
 if(!e)return {ok:false,level,error:'no collision-safe original boss position'};
 note(Number(GAME_BUILD)>=179,'Stage179 build identifier');
 note(typeof tacticalBossGuidance==='function'&&typeof tacticalCommandFlank==='function',
  'new command module is actually loaded');
 const originalRole=e.variant,originalDamage=e.damage,originalSpeed=e.speed;
 note(!!legal,'real combat sightline to a collision-safe player location');
 let moved=false,found=false,retained=true,safe=true;
 if(legal){
  Object.assign(p,{x:legal.x,z:legal.z,feetY:legal.feetY,grounded:true,flying:false,vy:0});
  e.aiEnabled=true;e.aiNextSense=0;tacticalScan(e,p,g);
  note(e.aiVisible,'real physical line-of-sight acquired');
  const observed=tacticalTarget(e,g.t);
  note(!!observed&&observed.x===p.x&&observed.z===p.z,'no fabricated target evidence');
  e.variant=3;e.bossSkin=3;e.attack=100;
  const before={x:e.x,z:e.z};
  const guided=tacticalBossGuidance(e,observed,g.t);
  found=!!guided;
  if(guided){
   note(tacticalPositionOK(e,guided.target.x,guided.target.z),
      'boss target fits actual physical body and deck');
   note(enemyDirectRoute(e,guided.target),'boss route is actually walkable');
   const target=guided.target;
   let previous=Math.hypot(e.x-target.x,e.z-target.z);
   e.aiNextSense=g.t+6;
   for(let k=0;k<60;k++){
    g.t+=.04;updateEnemies(.04);
    safe=safe&&!worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e));
   }
   moved=Math.hypot(e.x-target.x,e.z-target.z)<previous-.16;
   note(moved,'boss uses real enemyMove and approaches physical lateral/reposition goal');
   note(safe,'boss does not cross solid body collision on the route');
  }
  e.aiVisible=true;e.variant=0;
  const normal=tacticalBossAttack(e,{x:legal.x,z:legal.z,feetY:e.feetY},1);
  const above=tacticalBossAttack(e,{x:legal.x,z:legal.z,feetY:e.feetY+8},1);
  note(normal===1||normal===4,'classic boss keeps only original repertoire');
  note(above===4,'observed high pilot selects direct anti-air boss volley');
  e.aiVisible=false;
  note(tacticalBossAttack(e,p,1)===1,'no unseen adaptive attack');
  const stale={x:e.aiKnownX,z:e.aiKnownZ};
  p.x+=1.3;p.z+=1.2;g.t+=.65;e.aiNextSense=0;
  const line=enemyCombatClear;enemyCombatClear=()=>false;
  try{tacticalScan(e,p,g);}finally{enemyCombatClear=line;}
  note(!e.aiVisible&&e.aiKnownX===stale.x&&e.aiKnownZ===stale.z,
   'boss does not know unseen moved player coordinates');
  note(tacticalBossGuidance(e,tacticalTarget(e,g.t),g.t)===null,
   'flanking based on current unseen position is forbidden');
  note(e.damage===originalDamage&&e.speed===originalSpeed,
   'tactics do not secretly scale boss combat stats');
  e.variant=originalRole;
  // Tactical snapshots must survive the actual campaign checkpoint, not just
  // an isolated JSON roundtrip in a mocked VM.
  e.aiBossGoalX=e.x;e.aiBossGoalZ=e.z;e.aiBossGoalUntil=g.t+2;
  e.aiBossTactic='reposition';
  const snapshot={id:e.id,x:e.aiBossGoalX,z:e.aiBossGoalZ,
    time:e.aiBossGoalUntil,hp:e.hp,damage:e.damage};
  saveRun();startGame(true);
  const restored=game.enemies.find(a=>a.id===snapshot.id);
  note(!!restored&&restored.aiBossGoalX===snapshot.x&&
       restored.aiBossGoalZ===snapshot.z&&restored.aiBossGoalUntil===snapshot.time,
       'real checkpoint preserves commander physical goal and expiry');
  note(!!restored&&restored.hp===snapshot.hp&&restored.damage===snapshot.damage,
       'checkpoint keeps commander HP and pre-existing damage');
 }
 return {ok:checks.every(t=>t.ok),level,tried,found,moved,safe,checks};
};
'''
def run(browser,name,mobile):
    ctx=browser.new_context(viewport={'width':820 if mobile else 1280,'height':380 if mobile else 720},
                            is_mobile=mobile,has_touch=mobile)
    try:
        page=ctx.new_page();errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        js=(ROOT/'dist/game.js').read_text('utf8');pos=js.rindex('})();')
        injected=js[:pos]+HOOK+js[pos:]
        html=(ROOT/name).read_text('utf8')
        if name=='index.html':
            assert js in html
            html=html.replace(js,injected,1)
        else:
            base='https://neon-stage179.local/'
            html=html.replace('<head>',f'<head><base href="{base}">',1)
            def route(r):
                rel=r.request.url.removeprefix(base)
                if rel=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
                f=(ROOT/rel).resolve()
                if f.is_relative_to(ROOT) and f.is_file():return r.fulfill(body=f.read_bytes())
                return r.abort()
            page.route(base+'**',route)
        page.set_content(html,wait_until='load',timeout=60000)
        total=0,0
        for level in (5,45,95,100):
            data=page.evaluate('n=>window.stage179Runtime(n)',level)
            assert data['ok'],(name,mobile,level,data)
            total=(total[0]+len(data['checks']),total[1]+int(data['found']))
        assert not errors,(name,mobile,errors)
        print(name,'mobile' if mobile else 'desktop',total[0],
              'real boss checks PASS;',total[1],'/4 physically guided',flush=True)
        return total
    finally:ctx.close()
if __name__=='__main__':
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
        try:
            results=[run(browser,n,m) for n in ('index.html','dev.html') for m in (False,True)]
            assert sum(b for _,b in results)>0,'no real boss physical maneuver observed anywhere'
            print('STAGE179 CHROMIUM TOTAL',sum(a for a,_ in results),
                  'assertions PASS;',sum(b for _,b in results),'guided maneuvers',flush=True)
        finally:browser.close()
