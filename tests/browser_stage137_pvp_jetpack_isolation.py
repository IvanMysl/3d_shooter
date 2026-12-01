#!/usr/bin/env python3
"""Stage137: campaign jetpacks never leak into PvP actors, UI or flight input."""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.__pvp137=function(){
  const prior=JSON.stringify(save.jetpacks), oldGame=game, oldMp=mpMatch;
  const results=[];
  try{
    buildMap(1);
    for(const kind of [0,1,2]){
      save.jetpacks={owned:[true,true,true],equipped:kind};
      game=freshGame();
      const before=game.p.jetpackType;
      Object.assign(game.p,mpMatchActor({x:spawnX,z:spawnZ}));
      const remote=mpMatchActor({x:spawnX,z:spawnZ});
      mpMatch={active:true,host:true,self:0,paused:false,round:{ended:false},
        actors:new Map([[0,{p:game.p}],[1,{p:remote}]])};
      mp6Init();refreshFlightButtons();
      const start={kind,before,after:game.p.jetpackType,remote:remote.jetpackType,
        hover:game.p.jetpackHover,locked:game.p.jetpackLocked,
        unlocked:game.p.flightUnlocked,
        thrustClass:document.body.classList.contains('jetpackThrust'),
        equippedClass:document.body.classList.contains('jetpackEquipped'),
        button:$('flightToggle').textContent};
      input.keys={};input.jumpHeld=false;input.jumpQueued=false;
      input.lastSpaceAt=-Infinity;
      window.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,code:'Space',key:' ',cancelable:true}));
      window.dispatchEvent(new KeyboardEvent('keyup',{bubbles:true,code:'Space',key:' ',cancelable:true}));
      window.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,code:'Space',key:' ',cancelable:true}));
      start.flightIntent=mpMatch.special.ft;
      results.push(start);
      window.dispatchEvent(new KeyboardEvent('keyup',{bubbles:true,code:'Space',key:' ',cancelable:true}));
    }
    return results;
  }finally{
    mpMatch=oldMp;game=oldGame;save.jetpacks=JSON.parse(prior);
    input.keys={};input.jumpHeld=false;input.jumpQueued=false;
    refreshFlightButtons();
  }
};
'''

def test(page,which,mobile):
    src=(ROOT/'dist/game.js').read_text(encoding='utf-8')
    html=(ROOT/which).read_text(encoding='utf-8')
    instrumented=src[:src.rindex('})();')]+HOOK+src[src.rindex('})();'):]
    if which=='index.html':
        assert html.count(src)==1
        html=html.replace(src,instrumented,1)
    else:
        root='https://neon137.example/'
        html=html.replace('<head>',f'<head><base href="{root}">',1)
        def router(route):
            rel=route.request.url.removeprefix(root)
            if rel=='dist/game.js':
                return route.fulfill(status=200,body=instrumented,content_type='text/javascript')
            local=(ROOT/rel).resolve()
            if local.is_relative_to(ROOT) and local.is_file():
                return route.fulfill(status=200,body=local.read_bytes(),content_type='text/css' if rel.endswith('.css') else 'text/javascript')
            return route.abort()
        page.route(root+'**',router)
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.set_content(html,wait_until='load',timeout=60000)
    results=page.evaluate('window.__pvp137()')
    assert len(results)==3, results
    count=0
    for item in results:
        checks=[item['before']==item['kind'],item['after']==-1,item['remote']==-1,
                item['hover'] is False,item['locked'] is False,item['unlocked'] is True,
                item['thrustClass'] is False,item['equippedClass'] is False,
                item['button']=='✈ ПОЛЁТ',item['flightIntent']==1]
        assert all(checks),item
        count+=len(checks)
    assert not errors,errors
    print(which,'mobile' if mobile else 'desktop',count,'PASS')
    return count

if __name__=='__main__':
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
        total=0
        try:
            for which in ['index.html','dev.html']:
                for mobile in [False,True]:
                    context=browser.new_context(viewport={'width':800 if mobile else 1365,'height':360 if mobile else 768},is_mobile=mobile,has_touch=mobile)
                    try:total+=test(context.new_page(),which,mobile)
                    finally:context.close()
            print('Stage137 PvP jetpack isolation:',total,'PASS')
        finally:browser.close()
