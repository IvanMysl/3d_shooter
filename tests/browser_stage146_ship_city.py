#!/usr/bin/env python3
"""Actual Chromium stage144 city access, boss fight and rendering regression."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.__stage146Test=()=>{
 startGame(false,1);enterSector(100);
 const g=game,p=g.p,c=FINAL_ARENA_SIZE/2;
 const specs=FINAL_CITY_TOWERS.map(v=>({...v})),parts=finalArenaPropBoxes();
 const isFree=(x,z,y)=>!worldSolidBodyCollision(x,z,.23,y,PLAYER_SOLID_HEIGHT)&&!collide(x,z,.23);
 const tower=specs[0],x=c+tower.dx,z=c+tower.dz;
 const door=[];
 for(let q=0;q<=12;q++){const Z=z+tower.d/2+1.5-q*.45;door.push(isFree(x,Z,0));}
 const shaft=[0,6.5,12.5,18.5,24.5,30.5].map(y=>isFree(x,z,y));
 const landing=[6,12,18,24,30,36].map(y=>({y,top:worldSolidStandingSupport(x,z+tower.d/2-2.2,.23,y+.04),
   blockingBelow:worldSolidBodyCollision(x,z+tower.d/2-2.2,.23,y-.3,1.95)}));
 const roof={floor:worldSolidStandingSupport(x,z+tower.d/2-2.2,.23,36.04),
  noObstruction:!worldSolidBodyCollision(x,z+tower.d/2-2.2,.23,36.1,1.95)};
 const spawnSafe=isFree(spawnX,spawnZ,0),portalSafe=isFree(portal.x,portal.z,0);
 // Phase-one boss, aerial movement and volley real world physics.
 g.waveDelay=0;spawnWave(.02);
 const enemySpawns=g.enemies.map(e=>({main:!!e.megaBoss,aid:!!e.megaMinion,
   collide:worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e))}));
 const e=g.boss;let shots=0,collisions=0,alts=[],poss=[];
 p.iframes=99999;
 for(let i=0;i<500;i++){
   g.t+=.044;e.attack=Math.min(e.attack,0);
   updateFinalMegaBoss(e,p,.044);
   shots+=g.bullets.filter(b=>b.megaBomb).length;
   g.bullets=[];
   collisions+=worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e))?1:0;
   if(i%80===0){alts.push(e.feetY);poss.push([e.x,e.z]);}
 }
 const helperRenderCode=drawWorld.toString?String(drawWorld).slice(0,30):'none';
 return {build:GAME_BUILD,roofH:ceilingHeight(),size:mapSize,props:parts.length,
    floors:landing,roof,door,shaft,towers:specs.length,spawnSafe,portalSafe,
    enemySpawns,shots,collisions,alts,poss,skyIslands:FINAL_SKY_ISLANDS.length,
    static:worldSolidStats(),flight:p.finalArenaFlight,helperRenderCode};
};
window.__stage146Preview=()=>{const p=game.p,c=FINAL_ARENA_SIZE/2;
 p.x=c-13;p.z=c+7;p.feetY=18;p.grounded=false;p.flying=true;
 p.yaw=-2.27;p.pitch=-.04;game.waveDelay=99999;};
'''

def run(browser, form, mobile, screenshot=False):
    ctx=browser.new_context(viewport={'width':800 if mobile else 1365,'height':360 if mobile else 768},is_mobile=mobile,has_touch=mobile)
    try:
        page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        js=(ROOT/'dist/game.js').read_text();html=(ROOT/form).read_text();inst=js[:js.rindex('})();')]+HOOK+js[js.rindex('})();'):]
        if form=='index.html':
            assert html.count(js)==1;html=html.replace(js,inst,1)
        else:
            url='https://stage146.test/'
            html=html.replace('<head>',f'<head><base href="{url}">',1)
            def handler(route):
                rel=route.request.url.removeprefix(url)
                if rel=='dist/game.js':return route.fulfill(body=inst,content_type='text/javascript')
                f=(ROOT/rel).resolve()
                if f.is_relative_to(ROOT) and f.is_file():return route.fulfill(body=f.read_bytes())
                return route.abort()
            page.route(url+'**',handler)
        page.set_content(html,wait_until='load',timeout=90000)
        d=page.evaluate('window.__stage146Test()')
        count=0
        def ok(v,label):
            nonlocal count
            assert v, f'{form} mobile={mobile} {label}: {d} errors={errors}'
            count+=1
        ok(d['build'] in ('146','147'),'version')
        ok(d['size']==109 and d['roofH']==42,'dimensions')
        ok(d['towers']==10 and d['props']>850,'city mega-building density')
        ok(d['skyIslands']==0,'old overlapping micro-platforms removed')
        ok(d['spawnSafe'] and d['portalSafe'],'safe spawn and exit')
        ok(all(d['door']),'walk from outside through actual ground entrance')
        ok(all(d['shaft']),'open floor-to-roof inner flight shaft')
        ok(all(o['top'] is not None and abs(o['top']-o['y'])<.06 and o['blockingBelow'] for o in d['floors']), 'six physical upper floors')
        ok(abs(d['roof']['floor']-36)<.06 and d['roof']['noObstruction'],'upper roof combat position')
        ok(len(d['enemySpawns'])==3 and sum(x['main'] for x in d['enemySpawns'])==1 and sum(x['aid'] for x in d['enemySpawns'])==2, 'three bosses')
        ok(all(not x['collide'] for x in d['enemySpawns']),'bosses spawn with free bodies')
        ok(d['collisions']==0,'Leviathan does not intersect city architecture')
        ok(d['shots']>=50,'boss can shoot through city')
        ok(max(d['alts'])-min(d['alts'])>=2,'boss maintains real vertical movement')
        ok(d['flight'],'temporary level flight')
        ok(not errors,'no browser page errors')
        if screenshot:
            page.evaluate('window.__stage146Preview()')
            page.wait_for_timeout(4300)
            page.screenshot(path='/mnt/data/stage146_city_preview.png')
        print(form,'mobile' if mobile else 'desktop',count,'PASS',
            'props',d['props'],'solids',d['static']['boxes'],'indexed',d['static']['gridReferences'],
            'flightRange',round(max(d['alts'])-min(d['alts']),2))
        return count
    finally:ctx.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
        try:
            n=0
            for form in ('index.html','dev.html'):
                for mobile in (False,True):n+=run(browser,form,mobile,screenshot=(form=='index.html' and not mobile))
            print('Stage146 browser',n,'PASS')
        finally:browser.close()
