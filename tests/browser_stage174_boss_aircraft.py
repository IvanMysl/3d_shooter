#!/usr/bin/env python3
"""Stage174 genuine browser runtime test of aerial enemies in all boss fights."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.stage174Air=function(level){
 startGame(false,1);enterSector(level);const g=game;
 g.waveDelay=0;spawnWave(.016);
 const s=g.bossEncounter;
 if(!s?.initialized)return {error:'boss encounter not initialized',level,spawned:g.spawned,target:g.target};
 const first=g.enemies.filter(e=>!e.dead&&e.airborne&&!e.boss);
 const before={level,build:GAME_BUILD,target:g.target,spawned:g.spawned,
  ceiling:ceilingHeight(),air:first.map(e=>({id:e.id,type:e.type,escort:!!e.bossAirEscort,
    feetY:e.feetY,role:!!e.bossCoreGuard,ground:e.boss})),
  originals:g.enemies.filter(e=>!e.dead&&(e.boss||e.bossCoreGuard)).length,
  total:g.enemies.filter(e=>!e.dead).length};
 // Exercise the real scheduled wave function, including the current game's
 // physical spawn clearance and wave limits.
 const preserved=Math.random;
 let added=null;
 try{
  Math.random=()=>.6;
  s.reinforcements=1;s.timer=0;
  for(let i=0;i<5;i++){
   s.timer=0;bossReinforcementWave(.1);
   const later=g.enemies.filter(e=>!e.dead&&e.airborne&&!e.boss&&
     !before.air.some(a=>a.id===e.id));
   if(later.length){added=later[0];break;}
  }
 }finally{Math.random=preserved;}
 const after={total:g.enemies.filter(e=>!e.dead).length,
  air:g.enemies.filter(e=>!e.dead&&e.airborne&&!e.boss).length,
  waveType:added?.type,airCount:g.enemies.filter(e=>!e.dead&&e.airborne&&!e.boss).length,
  ids:g.enemies.filter(e=>e.airborne&&!e.boss).map(e=>e.id),
  spawned:g.spawned,target:g.target};
 // Re-entering via checkpoint must keep their individual identity and not
 // accidentally convert the aircraft into commanders.
 const airIds=g.enemies.filter(e=>!e.dead&&e.airborne&&!e.boss).map(e=>e.id).sort((a,b)=>a-b);
 saveRun();startGame(true);
 const restored=game.enemies.filter(e=>!e.dead&&e.airborne&&!e.boss).map(e=>e.id).sort((a,b)=>a-b);
 const restoredTypes=game.enemies.filter(e=>!e.dead&&e.airborne&&!e.boss).map(e=>e.type);
 const exact=JSON.stringify(airIds)===JSON.stringify(restored);
 const g2=game;
 // Main bosses and original guards have died; remaining flyers alone must
 // NOT keep generating infinite waves. They still block premature victory.
 for(const e of g2.enemies)if(e.boss||e.bossCoreGuard)e.dead=true;
 const airLeft=g2.enemies.some(e=>!e.dead&&e.airborne&&!e.boss);
 const blocked=airLeft&&!missionFinished(g2);
 const n=g2.enemies.length;
 const s2=g2.bossEncounter;s2.timer=0;bossReinforcementWave(25);
 const stopped=s2.stopped&&g2.enemies.length===n;
 for(const e of g2.enemies)e.dead=true;
 const cleared=missionFinished(g2);
 return {before,after,exact,restoredTypes,blocked,stopped,cleared};
};
'''

def run(browser,which,mobile):
    ctx=browser.new_context(viewport={'width':820 if mobile else 1280,'height':360 if mobile else 720},is_mobile=mobile,has_touch=mobile)
    try:
        page=ctx.new_page();errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        js=(ROOT/'dist/game.js').read_text()
        split=js.rindex('})();')
        injected=js[:split]+HOOK+js[split:]
        html=(ROOT/which).read_text()
        if which=='index.html':
            assert js in html
            html=html.replace(js,injected,1)
        else:
            base='https://stage174.test/'
            html=html.replace('<head>',f'<head><base href="{base}">',1)
            def route(r):
                name=r.request.url.removeprefix(base);file=(ROOT/name).resolve()
                if name=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
                if file.is_relative_to(ROOT) and file.is_file():return r.fulfill(body=file.read_bytes())
                return r.abort()
            page.route(base+'**',route)
        page.set_content(html,wait_until='load',timeout=60000)
        total=0
        levels=range(5,101,5) if which=='index.html' and not mobile else (5,25,45,65,85,100)
        for level in levels:
            result=page.evaluate('n=>window.stage174Air(n)',level)
            assert 'error' not in result,(which,mobile,level,result)
            before,after=result['before'],result['after']
            assert int(before['build'])>=174 and before['ceiling']>=7.4,(which,level,result)
            assert before['air'] and all(a['escort'] and not a['role'] and not a['ground'] for a in before['air']),(which,level,result)
            assert after['airCount']>=2 and after['waveType'],(which,level,result)
            assert before['spawned']==after['spawned']==before['target']==after['target']==(3 if level==100 else 1),(which,level,result)
            assert result['exact'] and result['restoredTypes'] and result['blocked'] and result['stopped'] and result['cleared'],(which,level,result)
            total+=12
        assert not errors,errors
        print(which,'mobile' if mobile else 'desktop',total,'PASS',flush=True)
        return total
    finally:ctx.close()

if __name__=='__main__':
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
        try:print('STAGE174_BOSS_AIR_TOTAL',sum(run(browser,f,m) for f in ('index.html','dev.html') for m in (False,True)),'PASS')
        finally:browser.close()
