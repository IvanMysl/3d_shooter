#!/usr/bin/env python3
"""Stage135: real generated world + actual renderer in 4 Chromium profiles."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.__landing135={test(){
 mpMatchAbort();menu();startGame(false,1);
 if(!game||game.state!=='playing')return {error:'game did not start'};
 game.enemies=[];game.particles=[];game.spawned=game.target;
 const start={x:game.p.x,z:game.p.z,ground:worldActorGround(game.p.x,game.p.z,.23,game.p.feetY)};
 const a=game.p;a.feetY=start.ground+4.4;a.vy=0;a.grounded=false;a.flying=false;
 let iterations=0;while(!a.grounded&&iterations++<260)updateVertical(a,1/60);
 const dust=game.particles.filter(p=>p.fxDust);
 if(!a.grounded||dust.length<8)return {error:'landing missed',iterations,dust:dust.length,start,feet:a.feetY};
 const landing=a.feetY;
 if(dust.some(p=>Math.abs(p.fxBaseY-landing-.044)>.02))return {error:'particle below/above surface'};
 render();
 const before=dust.length;
 for(let i=0;i<70;i++)updateVertical(a,1/60);
 if(game.particles.filter(p=>p.fxDust).length!==before)return {error:'standing spams dust'};
 // Landing on genuine raised steel, if any. Do not invent/modify the level.
 let found=null;
 for(let z=2;z<mapSize-2&&!found;z++)for(let x=2;x<mapSize-2;x++){
  const sx=x+.5,sz=z+.5,top=worldActorGround(sx,sz,.23,6);
  if(top>1.2&&top<6.8&&!collide(sx,sz,.23)&&
   !worldSolidBodyCollision(sx,sz,.23,top,1.95)){
   found={x:sx,z:sz,y:top};break;
  }
 }
 return {ok:true,iterations,particles:dust.length,landing,webgl:glReady,found,gameBuild:GAME_BUILD,mpProtocol:MP_VERSION};
}};
'''
def run(browser,filename,mobile):
    viewport={'width':800,'height':360} if mobile else {'width':1365,'height':768}
    context=browser.new_context(viewport=viewport,is_mobile=mobile,has_touch=mobile)
    page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    try:
        js=(ROOT/'dist/game.js').read_text(encoding='utf-8')
        instrumented=js[:js.rindex('})();')]+HOOK+js[js.rindex('})();'):]
        html=(ROOT/filename).read_text(encoding='utf-8')
        if filename=='index.html':
            assert html.count(js)==1
            html=html.replace(js,instrumented,1)
        else:
            base='https://neon135.invalid/'
            html=html.replace('<head>',f'<head><base href="{base}">',1)
            def serve(route):
                rel=route.request.url.removeprefix(base)
                if rel=='dist/game.js':return route.fulfill(status=200,body=instrumented,content_type='text/javascript')
                target=(ROOT/rel).resolve()
                if target.is_relative_to(ROOT) and target.is_file() and (rel.startswith('styles/') or rel=='dist/legacy-notes.js'):
                    return route.fulfill(status=200,body=target.read_bytes(),content_type='text/css' if rel.endswith('.css') else 'text/javascript')
                return route.abort()
            page.route(base+'**',serve)
        page.set_content(html,wait_until='load',timeout=60000)
        data=page.evaluate('window.__landing135.test()')
        assert data.get('ok') and data['particles']>=8 and data['mpProtocol']==45 and data['gameBuild']=='155' and not errors,(data,errors[:5])
        print(filename,'mobile' if mobile else 'desktop',data)
        return 8
    finally:context.close()
if __name__=='__main__':
    with sync_playwright() as p:
        cfg={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage']}
        if os.path.isfile('/usr/bin/chromium'):cfg['executable_path']='/usr/bin/chromium'
        browser=p.chromium.launch(**cfg)
        try:
            results=sum(run(browser,f,m) for f in ('index.html','dev.html') for m in (False,True))
            print('Stage135 browser real-map landing:',results,'PASS')
        finally:browser.close()
