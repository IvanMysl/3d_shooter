#!/usr/bin/env python3
"""Real Chromium: spawned enemy damage, hangar price text and checkpoint parity."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.stage175Runtime=function(level){
 startGame(false,1);enterSector(level);const g=game;
 const types=['scout','shooter','brute','sniper','drone','skyguard','nightjar','eclipseguard'];
 const checks=[];
 for(const type of types){
  g.enemies=[];g.spawned=0;
  let e=spawnEnemy(type,false,false);
  if(!e)continue;
  const raw=enemies[e.type].damage*campaignEnemyDamageMultiplier(e.type,level,false);
  checks.push({type:e.type,damage:e.damage,expected:raw,airborne:!!e.airborne});
 }
 g.enemies=[];g.spawned=0;
 let boss=null;
 if(level%5===0){
  const e=spawnEnemy('boss',true,false,{silent:true});
  if(e)boss={actual:e.damage,expected:(17+level*1.2)*campaignEnemyDamageMultiplier('boss',level,true)};
 }
 const rank=save.perms[0],p0=permPrice(0),suit=BODY_ARMOR_CATALOG[0].price;
 const pricetext=armorShopHTML().includes(String(suit)+' ◈ КУПИТЬ')&&
   weaponShopHTML().includes(String(gunPrice(0,'power'))+' ◈');
 const advise=recommendedArmorId(level);
 const beforeCredits=save.credits;
 // Verify a new checkpoint does not reinterpret locked-in damage on reload.
 const first=checks[0];g.enemies=[];
 if(first){const e=spawnEnemy(first.type,false,false);if(e){saveRun();startGame(true);
  const found=game.enemies.find(x=>x.id===e.id);
  first.restore=!!found&&Math.abs(found.damage-e.damage)<1e-8;}}
 return {build:GAME_BUILD,level,checks,boss,prices:{rank,p0,suit,pricetext},advise,
  creditInvariant:save.credits===beforeCredits};
};
'''

def run(browser,which,mobile):
    ctx=browser.new_context(viewport={'width':840 if mobile else 1280,'height':384 if mobile else 720},is_mobile=mobile,has_touch=mobile)
    try:
        page=ctx.new_page();errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        js=(ROOT/'dist/game.js').read_text(encoding='utf8');pos=js.rindex('})();');injected=js[:pos]+HOOK+js[pos:]
        html=(ROOT/which).read_text(encoding='utf8')
        if which=='index.html':
            assert js in html
            html=html.replace(js,injected,1)
        else:
            base='https://stage175.local/'
            html=html.replace('<head>',f'<head><base href="{base}">',1)
            def route(r):
                name=r.request.url.removeprefix(base);f=(ROOT/name).resolve()
                if name=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
                if f.is_relative_to(ROOT) and f.is_file():return r.fulfill(body=f.read_bytes())
                return r.abort()
            page.route(base+'**',route)
        page.set_content(html,wait_until='load',timeout=60000)
        levels=[1,2,5,10,15,20,25,30,40,50,60,70,80,90,95,100] if not mobile else [1,5,20,40,60,80,100]
        total=0
        for level in levels:
            res=page.evaluate('n=>window.stage175Runtime(n)',level)
            assert int(res['build'])>=175,(which,mobile,res)
            assert res['checks'],(which,mobile,res)
            assert all(abs(c['damage']-c['expected'])<1e-7 for c in res['checks']),res
            assert res['checks'][0].get('restore') is True,(which,mobile,res)
            assert res['prices']['pricetext'] and res['creditInvariant'],(which,mobile,res)
            assert 0<=res['advise']<=15,(which,mobile,res)
            if level%5==0:assert res['boss'] and abs(res['boss']['actual']-res['boss']['expected'])<1e-7,res
            total+=len(res['checks'])+5
        assert not errors,errors
        print(which,'mobile' if mobile else 'desktop',total,'PASS',flush=True)
        return total
    finally:ctx.close()

if __name__=='__main__':
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
        try:print('STAGE175_BROWSER_TOTAL',sum(run(browser,x,m) for x in ('index.html','dev.html') for m in (False,True)),'PASS')
        finally:browser.close()
