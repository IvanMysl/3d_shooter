#!/usr/bin/env python3
"""Stage132: actual Chromium game code and DOM smoke for purchase, orbital shot and PvP."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.__phase132={
 catalog(){return {count:weapons.length,price:PHASE_WEAPON_PRICE,rate:weapons[10].rate,
  railRate:weapons[2].rate,phase:weapons[10].phase,damage:weapons[10].damage,
  paths:GUN_PATHS[10],mode:weapons[10].mode,gravity:weapons[10].gravity,
  protocol:MP_VERSION,baseSpeed:weapons[10].speed};},
 purchase(){
  mpMatchAbort();menu();save.credits=1000;save.phaseWeaponOwned=false;save.weaponMods[10]={velocity:0};
  hangar('gun-10');const buy=document.querySelector('[data-buy-phase]');
  if(!buy)return {error:'purchase button missing'};
  const section=document.querySelector('[data-section="gun-10"]');
  const pre={price:buy.textContent,locked:section?.textContent.includes('НЕ КУПЛЕНО')};
  buy.click();
  const after={owned:save.phaseWeaponOwned,credits:save.credits,
    upgrade:!!document.querySelector('[data-gun-up="10"]'),
    path:document.querySelector('[data-mod="velocity"]')?.textContent||''};
  const upgrade=document.querySelector('[data-gun-up="10"][data-mod="velocity"]');
  upgrade?.click();
  return {pre,after,level:gunPathLevel(10,'velocity'),speed:combatWeapon(10).speed,
   baseSpeed:weapons[10].speed};
 },
 campaign(){
  startGame(false,1);if(!game||game.state!=='playing')return {error:'not playing'};
  const before={x:game.p.x,z:game.p.z,feet:game.p.feetY,hp:game.p.hp};
  switchWeapon(10);game.p.cooldown=0;shoot();
  const orb=game.projectiles.find(p=>p.w?.phase);
  if(!orb)return {error:'no orb',weapon:game.p.weapon};
  const y=orb.y;updatePlayerOrdnance(1/60);
  const alive=game.projectiles.filter(p=>p.w?.phase);
  return {weapon:game.p.weapon,orbFound:true,life:orb.life,gravity:orb.w.gravity,damage:orb.w.damage,
   onScreen:!!document.querySelector('#weaponName'),yBefore:y,yAfter:orb.y,
   shots:game.p.shots,cd:game.p.cooldown,scene:game.sector,before,
   activeOrb:alive.length};
 },
 multiplayer(){
  mpMatchAbort();menu();
  mpWire={peerId:'host',close(){}};
  const roster=[{peerId:'host',id:0,nick:'Лидер',team:0,host:true},
                {peerId:'guest',id:1,nick:'Друг',team:1,host:false}];
  mpRoom={code:'NR-AAAAAAAAAAAAAAAAAAAAAAAAAA',host:true,hostPeer:'host',
    settings:mpSettings({mapId:'reactor',equipment:'equal',weapon:10}),players:roster,seq:1,nextId:2};
  if(!mpMatchOpen('phase132-test',roster,mpRoom.settings))return {error:'match did not open'};
  const actor=mpMatch.actors.get(0);
  actor.p.weapon=10;actor.p.cooldown=0;actor.p.heat=0;
  mpCombatShot(actor,weapons[10]);
  const orb=mpMatch.projectiles.find(s=>s.w?.phase);
  if(!orb)return {error:'no network orb',weapon:actor.p.weapon};
  const start={x:orb.pos.x,y:orb.pos.y,z:orb.pos.z};
  mpCombatProjectileStep(1/60);
  return {weapon:actor.p.weapon,orbFound:!!orb,damage:orb.w.damage,
   gravity:orb.w.gravity,life:orb.life,scene:mpRoom.settings.mapId,
   preview:!!mpMatch.preview,protocol:MP_VERSION,shots:mpMatch.projectiles.length,start};
 }
};
'''

def check(browser,file,mobile):
    dims=(390,844) if mobile else (1365,768)
    context=browser.new_context(viewport={'width':dims[0],'height':dims[1]},is_mobile=mobile,has_touch=mobile)
    page=context.new_page();errors=[];page.on('pageerror',lambda err:errors.append(str(err)))
    try:
        js=(ROOT/'dist/game.js').read_text(encoding='utf-8')
        instrumented=js[:js.rindex('})();')]+HOOK+js[js.rindex('})();'):]
        html=(ROOT/file).read_text(encoding='utf-8')
        if file=='index.html':
            assert html.count(js)==1
            html=html.replace(js,instrumented,1)
        else:
            base='https://neon132.invalid/'
            html=html.replace('<head>',f'<head><base href="{base}">',1)
            def serve(route):
                rel=route.request.url.removeprefix(base)
                if rel=='dist/game.js':return route.fulfill(status=200,body=instrumented,content_type='text/javascript')
                path=(ROOT/rel).resolve()
                if path.is_relative_to(ROOT) and path.is_file() and (rel.startswith('styles/') or rel=='dist/legacy-notes.js'):
                    return route.fulfill(status=200,body=path.read_bytes(),content_type='text/css' if rel.endswith('.css') else 'text/javascript')
                return route.abort()
            page.route(base+'**',serve)
        page.set_content(html,wait_until='load',timeout=60000)
        catalog=page.evaluate('window.__phase132.catalog()')
        assert catalog['count']==11 and catalog['phase'] and catalog['damage']==0 and catalog['protocol']==45,catalog
        assert catalog['rate']>=2*catalog['railRate'] and catalog['paths']==['velocity'],catalog
        purchased=page.evaluate('window.__phase132.purchase()')
        assert purchased.get('pre',{}).get('locked') and purchased.get('after',{}).get('owned') and purchased['after']['upgrade'],purchased
        assert purchased['level']==1 and purchased['speed']>purchased['baseSpeed'],purchased
        solo=page.evaluate('window.__phase132.campaign()')
        assert solo.get('orbFound') and solo.get('weapon')==10 and solo['shots']>=1 and solo['damage']==0,solo
        assert solo['gravity']>0 and solo['life']>0,solo
        if file=='index.html' and not mobile:
            page.screenshot(path=str(ROOT/'STAGE132_PHASE_ORB_DESKTOP.png'))
        multi=page.evaluate('window.__phase132.multiplayer()')
        assert multi.get('orbFound') and multi.get('weapon')==10 and multi['damage']==0 and multi['protocol']==45,multi
        assert multi['life']>0 and multi['gravity']>0,multi
        assert not errors,errors[:5]
        print(file,'mobile' if mobile else 'desktop','CANVAS/WEBGL scene',20,'PASS',purchased['level'],solo['activeOrb'])
        return 20
    finally:context.close()

if __name__=='__main__':
    with sync_playwright() as p:
        args={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage']}
        if os.path.isfile('/usr/bin/chromium'):args['executable_path']='/usr/bin/chromium'
        browser=p.chromium.launch(**args)
        try:
            total=0
            for file in ('index.html','dev.html'):
                for mobile in (False,True):total+=check(browser,file,mobile)
            print('Stage132 browser: ',total,'PASS')
        finally:browser.close()
