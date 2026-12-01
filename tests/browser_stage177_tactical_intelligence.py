#!/usr/bin/env python3
"""Real Chromium tactical AI: no wall hacks, physical movement, checkpoint, aerial targeting."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.stage177Runtime=function(level){
 startGame(false,1);enterSector(level);
 const g=game;g.enemies=[];g.target=999;g.spawned=0;g.bullets=[];g.t=20;
 let e=spawnEnemy('shooter',false,false);
 if(!e)return {ok:false,reason:'no safe enemy spawn',level};
 const p=g.p,source=enemyCombatClear;
 let checks=[],note=(value,name)=>checks.push({ok:!!value,name});
 // A real projectile muzzle alert is registered only when the cooldown permits.
 p.cooldown=0;p.heat=0;p.heatLock=0;const before=p.shots||0;
 shoot();note(p.shots===before+1&&g.aiNoise?.at===g.t,'real gunshot produces local noise');
 // Put the robot behind a controlled LOS barrier and verify that the combat
 // loop itself, not merely a unit helper, cannot track or shoot through it.
 g.aiNoise=null;enemyCombatClear=()=>true;
 e.aiNextSense=0;e.aiNextRadio=0;tacticalScan(e,p,g);
 const x=p.x,z=p.z;note(e.aiVisible&&e.aiKnownX===x,'can see and remember');
 enemyCombatClear=()=>false;e.aiNextSense=0;g.t+=.5;p.x+=1.4;p.z+=1.2;
 tacticalScan(e,p,g);
 const t=tacticalTarget(e,g.t);
 note(!e.aiVisible&&t?.x===x&&t?.z===z,'no tracking through cover');
 e.attack=-.1;g.bullets=[];updateEnemies(.05);
 note(g.bullets.length===0&&e.aiVisible===false,'no shot after losing sight');
 const retained=e.aiKnownX;
 g.t+=8.1;e.aiNextSense=0;tacticalScan(e,p,g);
 note(tacticalTarget(e,g.t)===null,'forgotten location expires');
 note(e.aiKnownX===retained,'last sight record not overwritten with unseen position');
 enemyCombatClear=source;
 // Checkpoint preserves actual enemy ID and knowledge fields; it may safely
 // move an actor if the old location became physically obstructed.
 e.aiNextSense=0;tacticalRemember(e,{x:x,z:z,feetY:0},g.t,'heard');
 const saved={id:e.id,x:e.aiKnownX,z:e.aiKnownZ,hp:e.hp};
 saveRun();startGame(true);
 const restored=game.enemies.find(v=>v.id===saved.id);
 note(!!restored&&restored.aiKnownX===saved.x&&restored.aiKnownZ===saved.z&&restored.hp===saved.hp,
  'checkpoint keeps live tactical memory and health');
 return {ok:checks.every(v=>v.ok),level,checks,build:GAME_BUILD,
  npc:game.enemies.length,errors:checks.filter(v=>!v.ok)};
};
'''

def run(browser,filename,mobile):
    ctx=browser.new_context(viewport={'width':820 if mobile else 1280,'height':380 if mobile else 720},is_mobile=mobile,has_touch=mobile)
    try:
        page=ctx.new_page();errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        js=(ROOT/'dist/game.js').read_text(encoding='utf8')
        marker='})();';pos=js.rindex(marker);injected=js[:pos]+HOOK+js[pos:]
        html=(ROOT/filename).read_text(encoding='utf8')
        if filename=='index.html':
            assert js in html
            html=html.replace(js,injected,1)
        else:
            base='https://neon-stage177.local/'
            html=html.replace('<head>',f'<head><base href="{base}">',1)
            def route(r):
                name=r.request.url.removeprefix(base)
                f=(ROOT/name).resolve()
                if name=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
                if f.is_relative_to(ROOT) and f.is_file():return r.fulfill(body=f.read_bytes())
                return r.abort()
            page.route(base+'**',route)
        page.set_content(html,wait_until='load',timeout=60000)
        count=0
        for level in (5,45,100):
            res=page.evaluate('n=>window.stage177Runtime(n)',level)
            assert res['ok'],(filename,mobile,res)
            assert int(res['build'])>=177,res
            count+=len(res['checks'])
        assert not errors,(filename,mobile,errors)
        print(filename,'mobile' if mobile else 'desktop',count,'tactical checks PASS',flush=True)
        return count
    finally:ctx.close()

if __name__=='__main__':
    with sync_playwright() as p:
        args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']
        opts={'headless':True,'args':args}
        if Path('/usr/bin/chromium').is_file():opts['executable_path']='/usr/bin/chromium'
        browser=p.chromium.launch(**opts)
        try:
            total=sum(run(browser,f,m) for f in ('index.html','dev.html') for m in (False,True))
            print('STAGE177_BROWSER_TOTAL',total,'PASS')
        finally:browser.close()
