#!/usr/bin/env python3
"""Stage133: real browser IIFE, real sector 5 upper walkways, two render layouts."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.__stage133={
  test(){
    mpMatchAbort();menu();startGame(false,1);enterSector(5);
    if(!game||game.state!=='playing')return {error:'campaign not active'};
    const spots=[];
    for(let z=3;z<mapSize-3;z++)for(let x=3;x<mapSize-3;x++){
      const y=deckAtCell(x,z);if(y>1.5&&mapCells[z]?.[x]===0)spots.push({x:x+.5,z:z+.5,y});
    }
    let top=0,rails=0,unders=0,blocked=0,results=[];
    // Real swept sphere contacts, not fabricated points with radius errors.
    for(let i=0;i<Math.min(spots.length,75);i++){
      const p=spots[Math.floor(i*spots.length/Math.min(spots.length,75))];
      for(let dir=0;dir<3;dir++){
        const o=dir===0?{x:p.x,y:p.y+3,z:p.z}:dir===1?{x:p.x-1.5,y:p.y+.7,z:p.z}:
          {x:p.x,y:p.y-.13,z:p.z+1.5};
        const d=dir===0?{x:0,y:-1,z:0}:dir===1?{x:1,y:0,z:0}:{x:0,y:0,z:-1};
        const hit=sweepWorldSphere(o,d,3,.165);if(!hit)continue;
        const pose=phaseTeleportCandidate(game.p,hit,[]);
        if(!pose){blocked++;continue;}
        if(collide(pose.x,pose.z,.25)||worldSolidBodyCollision(pose.x,pose.z,.25,pose.feetY,PLAYER_SOLID_HEIGHT))
          return {error:'invalid physical body'};
        if(Math.hypot(pose.x-hit.x,pose.z-hit.z)>1.35)return {error:'far teleport'};
        if(dir===0&&hit.kind==='bridge'){
          top++;if(Math.abs(pose.feetY-hit.y)>.035)return {error:'feet intersect or hover above real deck',pose,hit};
        }
        if(dir===1&&hit.kind==='structure')rails++;
        if(dir===2&&hit.kind==='bridge'&&pose.feetY<hit.y)unders++;
        if(results.length<5)results.push({kind:hit.kind,impactY:hit.y,feetY:pose.feetY});
      }
    }
    // Test the actual player mutation and a non-damaging transfer.
    const landing=spots.map(q=>{const h=sweepWorldSphere({x:q.x,y:q.y+3,z:q.z},{x:0,y:-1,z:0},3,.165);
      return h&&h.kind==='bridge'?[h,phaseTeleportCandidate(game.p,h,[])]:null;})
     .find(q=>q&&q[1]);
    if(!landing)return {error:'no playable bridge impact'};
    const hp=game.p.hp,feet=landing[0].y;
    const moved=phaseTeleportActor(game.p,landing[0],[],false);
    return {map:game.sector,deckCount:spots.length,top,rails,unders,blocked,results,
      moved,x:game.p.x,z:game.p.z,grounded:game.p.grounded,feetY:game.p.feetY,target:feet,
      hpBefore:hp,hpAfter:game.p.hp,solid:worldSolidBodyCollision(game.p.x,game.p.z,.25,game.p.feetY,1.95),
      wall:collide(game.p.x,game.p.z,.25),protocol:MP_VERSION,webgl:glReady};
  }
};
'''

def check(browser, file, mobile):
    dims=(800,360) if mobile else (1365,768)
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
            base='https://neon133.invalid/'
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
        data=page.evaluate('window.__stage133.test()')
        assert not data.get('error'),data
        assert data['deckCount']>100 and data['top']>20 and data['unders']>20,data
        if data['webgl']:assert data['rails']>5,data
        assert data['moved'] and data['grounded'] and abs(data['feetY']-data['target'])<.035,data
        assert not data['solid'] and not data['wall'] and data['hpBefore']==data['hpAfter'],data
        assert data['protocol']==45 and not errors,errors[:5]
        print(file,'mobile' if mobile else 'desktop',data['top'],data['rails'],'valid upper contacts, PASS')
        return 12
    finally:
        context.close()

if __name__=='__main__':
    with sync_playwright() as p:
        args={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage']}
        if os.path.isfile('/usr/bin/chromium'):args['executable_path']='/usr/bin/chromium'
        browser=p.chromium.launch(**args)
        try:
            total=0
            for file in ('index.html','dev.html'):
                for mobile in (False,True):total+=check(browser,file,mobile)
            print('Stage133 browser:',total,'PASS')
        finally:browser.close()
