#!/usr/bin/env python3
"""Stage158: physical indoor garrisons, ground-only respawns, boss-gated completion."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1]
HOOK = r'''
window.__stage158 = () => {
 startGame(false,1);enterSector(100);
 const g=game;
 g.waveDelay=0;spawnWave(.04);
 const buildings=finalGarrisonBuildings();
 const guards=g.enemies.filter(e=>e.buildingGuard);
 const initial=guards.map(e=>({id:e.buildingGuard,feet:e.feetY,kind:e.type,
  x:e.x,z:e.z,guard:!e.guardAwake,
  clear:!worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e)),
  supported:e.feetY===0||Math.abs(worldSolidStandingSupport(e.x,e.z,enemyBodyRadius(e),e.feetY+.02)-e.feetY)<.04,
  inside:buildings.some(b=>b.id===e.buildingGuard&&Math.abs(e.x-b.x)<b.w/2&&Math.abs(e.z-b.z)<b.d/2)}));
 const frozen=guards.find(e=>e.buildingGuard==='NW');const x=frozen.x,z=frozen.z;
 // Guard remains on assignment until approached; not chasing the player at spawn.
 for(let i=0;i<25;i++)updateEnemies(.012);
 const idle=!frozen.guardAwake&&frozen.x===x&&frozen.z===z;
 // Live checkpoint must persist one-time garrison initialization.
 saveRun();const checkpoint=structuredClone(save.checkpoint);
 const saved={schema:checkpoint.mapSchema,guardCount:checkpoint.live.enemies.filter(e=>e.buildingGuard).length,
  initialized:checkpoint.live.finalGuardState?.initialized};
 startGame(true);
 const afterLoad={count:game.enemies.filter(e=>e.buildingGuard).length,
  initialized:game.finalGuardState?.initialized,main:game.enemies.filter(e=>e.megaBoss).length};
 game.waveDelay=0;spawnWave(.10);
 const noReseed=game.enemies.filter(e=>e.buildingGuard).length===initial.length;
 const death=game.enemies.find(e=>e.buildingGuard==='NW');
 death.dead=true;awardKill(death);game.enemies=game.enemies.filter(e=>!e.dead);
 game.finalGuardState.timer=0;
 spawnWave(.10);
 const reinforcements=game.enemies.filter(e=>e.finalReinforcement);
 const fresh=reinforcements.map(e=>({feet:e.feetY,building:!!e.buildingGuard,
  clear:!worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e)),
  outdoors:!finalGarrisonBuildings().some(b=>Math.abs(e.x-b.x)<b.w/2+1&&Math.abs(e.z-b.z)<b.d/2+1)}));
 const before=game.finalGuardState.reinforcements;
 game.boss.dead=true;game.finalGuardState.timer=0;spawnWave(.2);
 const afterStop=game.finalGuardState.reinforcements;
 // The other two bosses are not yet defeated: their deaths determine victory.
 const preVictory=missionFinished(game);
 for(const e of game.enemies)if(e.boss)e.dead=true;
 const liveGuards=game.enemies.filter(e=>!e.dead&&!e.boss).length;
 const victory=maybeFinishMission(game);
 const afterVictory=game.portalReady;
 return {build:GAME_BUILD,buildings:buildings.length,initial,initialCount:saved.guardCount,
  state:g.finalGuardState, bosses:game.enemies.filter(e=>e.boss).length,
  idle,saved,afterLoad,noReseed,reinforcements:fresh,reinforcementCount:before,
  stopped:afterStop,preVictory,victory,afterVictory,liveGuards,
  totalNow:game.enemies.filter(e=>!e.dead).length};
};
window.__stage158Early = () => {
 startGame(false,1);enterSector(100);game.waveDelay=0;spawnWave(.04);
 const g=game;
 const original=g.enemies.filter(e=>e.buildingGuard).length;
 g.finalGuardState.timer=0;spawnWave(.05);
 g.finalGuardState.timer=0;spawnWave(.05);
 const extra=g.enemies.filter(e=>e.finalReinforcement),count=g.enemies.filter(e=>!e.boss).length;
 g.finalGuardState.timer=0;spawnWave(.05);
 const capped=g.finalGuardState.reinforcements===2;
 g.boss.dead=true;
 g.finalGuardState.timer=0;spawnWave(.05);
 return {original,extra:extra.map(e=>({feet:e.feetY,
  building:!!e.buildingGuard})),count,capped,stopped:g.finalGuardState.reinforcements===2};
};
window.__stage158Migrate = () => {
 startGame(false,1);enterSector(100);game.waveDelay=0;spawnWave(.04);saveRun();
 const ck=structuredClone(save.checkpoint);
 const result=[];
 for(const ver of ['v32','v31','v30','v26','v18']){
  save.checkpoint={...ck,mapSchema:ver};startGame(true);
  const before={ver,spawned:game.spawned,enemies:game.enemies.length,
   state:game.finalGuardState?.initialized,x:game.p.x,z:game.p.z,spX:spawnX,spZ:spawnZ};
  game.waveDelay=0;spawnWave(.04);
  result.push({...before,after:game.enemies.filter(e=>e.buildingGuard).length});
 }
 return result;
};
'''

def run(browser, form, mobile):
    context=browser.new_context(viewport={'width':820 if mobile else 1320,
                                         'height':360 if mobile else 768},
                                is_mobile=mobile,has_touch=mobile)
    try:
        page=context.new_page(); errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        js=(ROOT/'dist/game.js').read_text(encoding='utf8')
        html=(ROOT/form).read_text(encoding='utf8')
        injected=js[:js.rindex('})();')]+HOOK+js[js.rindex('})();'):]
        if form=='index.html':
            assert html.count(js)==1
            html=html.replace(js,injected,1)
        else:
            base='https://stage158.test/'
            html=html.replace('<head>',f'<head><base href="{base}">',1)
            def route(r):
                rel=r.request.url.removeprefix(base)
                if rel=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
                f=(ROOT/rel).resolve()
                if f.is_relative_to(ROOT) and f.is_file():return r.fulfill(body=f.read_bytes())
                return r.abort()
            page.route(base+'**',route)
        page.set_content(html,wait_until='load',timeout=90000)
        d=page.evaluate('window.__stage158()')
        n=0
        def ok(value,desc):
            nonlocal n
            assert value, f'{form},mobile={mobile}: {desc}; diagnostic={d}; errors={errors}'
            n+=1
        ok(d['build']=='159','new build')
        ok(d['buildings']==16,'16 buildings')
        ok(len(d['initial'])==16,'all buildings garrisoned exactly once')
        ok(len(set(v['id'] for v in d['initial']))==16,'no duplicate building patrol')
        for v in d['initial']:
            ok(v['clear'] and v['supported'] and v['inside'],'physically safe interior guard '+v['id'])
            ok(v['guard'],'guard starts on sentry duty '+v['id'])
        ok(sum(v['feet']>0 for v in d['initial'])>=12,'mostly upper-level sentries')
        ok(d['idle'],'unalerted sentry stays at its assigned building')
        ok(d['saved']=={'schema':'v33','guardCount':16,'initialized':True},'checkpoint includes guards')
        ok(d['afterLoad']=={'count':16,'initialized':True,'main':1},'resume keeps garrison')
        ok(d['noReseed'],'resume never duplicates the original guards')
        ok(d['reinforcementCount']==1 and len(d['reinforcements'])==1,'one surface reinforcement after a casualty')
        ok(all(v['feet']==0 and not v['building'] and v['clear'] and v['outdoors'] for v in d['reinforcements']),
           'surface reinforcement is outside structures and physically valid')
        ok(d['stopped']==d['reinforcementCount'],'no new waves after main boss death')
        ok(d['preVictory'] is False,'main boss death alone does not erase assistants')
        ok(d['victory'] is True and d['afterVictory'] is True,'three bosses unlock the portal')
        ok(d['liveGuards']>0,'remaining sentries do not block mission victory')
        early=page.evaluate('window.__stage158Early()')
        ok(early['original']==16 and early['count']==18 and early['capped'] and early['stopped'],
           'two proactive ground reinforcements, live cap and boss-gated stop')
        ok(len(early['extra'])==2 and all(q['feet']==0 and not q['building'] for q in early['extra']),
           'proactive reinforcement only on ground')
        old=page.evaluate('window.__stage158Migrate()')
        ok(len(old)==5 and all(v['spawned']==0 and v['enemies']==0 and not v['state'] and v['after']==16 for v in old),
           'old checkpoint layouts trigger a fresh safe garrison')
        ok(all(abs(v['x']-v['spX'])<.01 and abs(v['z']-v['spZ'])<.01 for v in old),
           'old player coordinates reset safely')
        ok(not errors,'no uncaught JS exceptions')
        print(f'{form} mobile={mobile}: {n} PASS, 16 building guards, 1 surface reinforcement')
        return n
    finally:context.close()

if __name__=='__main__':
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
        try:
            total=sum(run(browser,f,m) for f in ['index.html','dev.html'] for m in [False,True])
            print('STAGE158 BROWSER PASS',total)
        finally:browser.close()
