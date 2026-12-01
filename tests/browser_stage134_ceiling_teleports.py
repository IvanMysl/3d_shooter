#!/usr/bin/env python3
"""Stage133: real browser IIFE, real sector 5 upper walkways, two render layouts."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.__stage134={test(){
 mpMatchAbort();menu();startGame(false,1);enterSector(5);
 if(!game||game.state!=='playing')return {error:'campaign not started'};
 const samples=[];
 for(let z=3;z<mapSize-3;z++)for(let x=3;x<mapSize-3;x++){
  const y=deckAtCell(x,z);if(y>1.6&&mapCells[z]?.[x]===0)samples.push({x:x+.5,z:z+.5,y});
 }
 let ceilingHits=0,accepted=0,blocked=0,validated=0,mutated=0;
 for(let i=0;i<Math.min(70,samples.length);i++){
  const s=samples[Math.floor(i*samples.length/Math.min(70,samples.length))];
  const from={x:s.x,y:s.y-.6,z:s.z};
  if(from.y<.30)continue;
  const hit=sweepWorldSphere(from,{x:0,y:1,z:0},1.3,.165);
  if(!hit||hit.ny>=-.55)continue;
  ceilingHits++;
  const pose=phaseTeleportCandidate(game.p,hit,[]);
  if(!pose){blocked++;continue;}
  accepted++;
  if(collide(pose.x,pose.z,.25)||worldSolidBodyCollision(pose.x,pose.z,.25,pose.feetY,PLAYER_SOLID_HEIGHT))
   return {error:'body embedded in real ceiling or steel',hit,pose};
  if(Math.hypot(pose.x-hit.x,pose.z-hit.z)>1.3)return {error:'teleported too far',hit,pose};
  validated++;
  if(!mutated){const hp=game.p.hp;
   if(!phaseTeleportActor(game.p,hit,[],false)||game.p.hp!==hp)return {error:'actor mutation/damage'};
   mutated++;
  }
 }
 const ceilingStart={x:spawnX,y:ceilingHeight()-1.3,z:spawnZ};
 const upper=sweepWorldSphere(ceilingStart,{x:0,y:1,z:0},2,.165);
 let upperAccept=null;
 if(upper&&upper.ny<-.55){const pos=phaseTeleportCandidate(game.p,upper,[]);
  if(pos){upperAccept=!collide(pos.x,pos.z,.25)&&!worldSolidBodyCollision(pos.x,pos.z,.25,pos.feetY,PLAYER_SOLID_HEIGHT)}
 }
 return {ceilingHits,accepted,blocked,validated,mutated,webgl:glReady,
  upperKind:upper?.kind||null,upperAccept,protocol:MP_VERSION};
}};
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
        data=page.evaluate('window.__stage134.test()')
        assert not data.get('error'),data
        assert data['ceilingHits']>25 and data['accepted']>15 and data['validated']==data['accepted'],data
        assert data['mutated'] and data['protocol']==45 and not errors,errors[:5]
        if not data['webgl'] and data['upperKind']=='ceiling':assert data['upperAccept'],data
        print(file,'mobile' if mobile else 'desktop',data['ceilingHits'],data['accepted'],'valid ceiling contacts, PASS')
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
            print('Stage134 browser:',total,'PASS')
        finally:browser.close()
