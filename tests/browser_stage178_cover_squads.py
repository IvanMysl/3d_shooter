#!/usr/bin/env python3
"""Stage178 Chromium: authentic full game maps, cover geometry, squads, saves."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.stage178Runtime=function(level){
 startGame(false,1);enterSector(level);
 const g=game;g.enemies=[];g.target=999;g.spawned=0;g.waveDelay=999;g.t=20;
 let e=spawnEnemy('shooter',false,false);
 if(!e)return {ok:false,reason:'spawn unavailable',level};
 g.enemies=[e];
 const p=g.p,tests=[],note=(v,n)=>tests.push({ok:!!v,name:n});
 e.aiEnabled=true;e.aiVisible=true;e.aiNextSense=999;e.aiLastSightAt=g.t;e.stun=0;
 let found=0,candidates=0;
 // All actual terrain, room solids and stair/deck collisions remain active.
 // Search around an existing, legally spawned ground robot and test only
 // targets to which the game's real 3D line-of-sight check succeeds.
 for(let i=0;i<8;i++){
  const angle=i*Math.PI/4;
  const tx=e.x+Math.cos(angle)*7,tz=e.z+Math.sin(angle)*7;
  if(tx<2||tz<2||tx>mapSize-2||tz>mapSize-2)continue;
  const t={x:tx,z:tz,feetY:e.feetY};
  if(!enemyCombatClear(e,t,1.18,1.05))continue;
  candidates++;g.t+=.56;e.aiLastSightAt=g.t;
  tacticalRemember(e,t,g.t,'seen');
  const cover=tacticalFindCover(e,g.t);
  if(!cover)continue;
  const probe={...e,x:cover.x,z:cover.z};
  const peek={...e,x:cover.peekX,z:cover.peekZ};
  note(tacticalPositionOK(e,cover.x,cover.z),'real cover position has collision-free hull');
  note(tacticalPositionOK(e,cover.peekX,cover.peekZ),'real peek position has collision-free hull');
  note(enemyDirectRoute(e,{x:cover.x,z:cover.z,feetY:e.feetY}),
   'real route from soldier to cover is physically reachable');
  note(enemyDirectRoute(probe,{x:cover.peekX,z:cover.peekZ,feetY:e.feetY}),
   'real route from shelter to firing slit is physically reachable');
  note(!enemyCombatClear(probe,t,1.18,1.05),
   'actual world ray hits solid cover from the witnessed position');
  note(enemyCombatClear(peek,t,1.18,1.05),
   'peek has actual unobstructed physical firing lane');
  // The planner is not allowed to teleport: run the real movement/combat
  // update with a real actor and retain the existing physics constraints.
  const before=Math.hypot(e.x-cover.x,e.z-cover.z);
  e.aiCoverX=cover.x;e.aiCoverZ=cover.z;
  e.aiPeekX=cover.peekX;e.aiPeekZ=cover.peekZ;
  e.aiCoverUntil=g.t+6;e.aiCoverThreatX=t.x;e.aiCoverThreatZ=t.z;
  e.aiPeekActive=false;e.aiPeekCooldown=g.t+5;
  e.aiPlanUntil=g.t+5;e.aiNextSense=g.t+5;
  e.attack=30;
  for(let j=0;j<55;j++){g.t+=.04;updateEnemies(.04);}
  const after=Math.hypot(e.x-cover.x,e.z-cover.z);
  note(after<before-.16,
   'robot advances toward physically connected shelter with real enemyMove');
  note(!worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e)),
   'arrived soldier body is not inside any solid obstacle');
  found++;break;
 }
 // Squad slots use explicit near/known information, never a global plan.
 const squad=[e,...[1,2].map((i)=>({...e,id:e.id+i,x:e.x+i*.3,z:e.z+i*.4}))];
 g.enemies=squad;
 for(const a of squad){a.aiEnabled=true;a.aiVisible=true;a.aiLastSightAt=g.t;
  tacticalRemember(a,{x:16,z:16,feetY:a.feetY},g.t,'seen');}
 note(tacticalSquadLane(squad[0],g.t)===0,'squad leader holds fire lane');
 note(tacticalSquadLane(squad[1],g.t)===-1,'squad member takes left flank');
 note(tacticalSquadLane(squad[2],g.t)===1,'squad member takes right flank');
 // Save and restore real serialisable cover and peek coordinates and tempo.
 g.enemies=[e];e.aiCoverX=e.x;e.aiCoverZ=e.z;
 e.aiPeekX=e.x+.15;e.aiPeekZ=e.z+.12;e.aiCoverUntil=g.t+4.5;
 e.aiPeekCooldown=g.t+.4;e.aiPeekActive=false;e.aiCoverThreatX=16;
 const before={id:e.id,x:e.aiCoverX,peek:e.aiPeekX,until:e.aiCoverUntil};
 const saved=saveRun();startGame(true);
 const restored=game.enemies.find(a=>a.id===before.id);
 note(!!restored,'real checkpoint restores robot identity (storage may be disabled in test browser)');
 note(restored?.aiCoverX===before.x&&restored?.aiPeekX===before.peek,
  'checkpoint stores exact cover and peek positions');
 note(restored?.aiCoverUntil===before.until,'cover decision timer survives checkpoint');
 note(Number(GAME_BUILD)>=178,'Stage178 cover system remains available in newer builds');
 return {ok:tests.every(t=>t.ok),level,tests,found,candidates,npc:game.enemies.length};
};
'''

def run(browser,filename,mobile):
    ctx=browser.new_context(viewport={'width':820 if mobile else 1280,'height':380 if mobile else 720},is_mobile=mobile,has_touch=mobile)
    try:
        page=ctx.new_page();errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        js=(ROOT/'dist/game.js').read_text(encoding='utf8')
        pos=js.rindex('})();');patched=js[:pos]+HOOK+js[pos:]
        html=(ROOT/filename).read_text(encoding='utf8')
        if filename=='index.html':
            assert js in html
            html=html.replace(js,patched,1)
        else:
            base='https://neon-stage178.local/'
            html=html.replace('<head>',f'<head><base href="{base}">',1)
            def route(r):
                name=r.request.url.removeprefix(base)
                if name=='dist/game.js':return r.fulfill(body=patched,content_type='text/javascript')
                f=(ROOT/name).resolve()
                if f.is_relative_to(ROOT) and f.is_file():return r.fulfill(body=f.read_bytes())
                return r.abort()
            page.route(base+'**',route)
        page.set_content(html,wait_until='load',timeout=60000)
        count=0;covers=0
        for lv in (5,45,100):
            res=page.evaluate('n=>window.stage178Runtime(n)',lv)
            assert res['ok'],(filename,mobile,res)
            count+=len(res['tests']);covers+=res['found']
        assert not errors,(filename,mobile,errors)
        print(filename,'mobile' if mobile else 'desktop',count,
              'Stage178 checks PASS; physical covers:',covers,flush=True)
        return count
    finally:ctx.close()

if __name__=='__main__':
    with sync_playwright() as p:
        opts={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}
        if Path('/usr/bin/chromium').is_file():opts['executable_path']='/usr/bin/chromium'
        browser=p.chromium.launch(**opts)
        try:
            total=sum(run(browser,f,m) for f in ('index.html','dev.html') for m in (False,True))
            print('STAGE178_BROWSER_TOTAL',total,'PASS')
        finally:browser.close()
