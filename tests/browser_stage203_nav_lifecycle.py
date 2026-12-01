#!/usr/bin/env python3
"""Regression: queued city work is released even when nobody requests another heading."""
import os, json
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(os.environ.get('STAGE_SOURCE_ROOT',Path(__file__).resolve().parents[1]))
HOOK=r'''
window.stage203Lifecycle=()=>{
 let seed=7182818;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 startGame(false,1);enterSector(100);dc.splashUntil=0;
 let g=game;const check=(v,msg)=>{if(!v)failures.push(msg);checks++;};let failures=[],checks=0,results=[];
 const setup=()=>{
  g=game;g.enemies=[];g.portalReady=true;g.p.iframes=99999;
  const C=109/2,t=FINAL_CITY_TOWERS[0],p={x:C+t.dx-2.45,z:C+t.dz+2.45,feetY:6,grounded:true};
  for(let i=0;i<12;i++){const a=spawnEnemy('scout',false,false,{groundOnly:true,silent:true});if(!a)throw Error('real spawn failed '+i);}
  // Real actors, real world, bounded search; only the known target is scripted.
  for(const a of g.enemies)cityLocalHeading(a,p);
  const pending=[...cityNavWaiting];check(pending.length>0,'real pending requests');return pending;
 };
 let pending=setup();let expanded=pending.map(s=>s.expanded);for(const a of [...g.enemies])hurtEnemy(a,1e8,{penetration:1});g.t+=1/60;updateEnemies(1/60);
 results.push({scenario:'death',before:pending.length,after:cityNavWaiting.size,live:g.enemies.length});
 check(g.enemies.length===0,'real death processing');check(cityNavWaiting.size===0,'no dead pending owners retained');check(pending.every((s,i)=>s.expanded===expanded[i]),'no dead owner expanded');
 enterSector(100);pending=setup();enterSector(99);results.push({scenario:'sector change',before:pending.length,after:cityNavWaiting.size,revision:!!cityNavRevision});
 check(cityNavWaiting.size===0&&!cityNavRevision,'sector transition clears pending work and old world references');
 enterSector(100);pending=setup();menu();frame(performance.now());results.push({scenario:'menu',before:pending.length,after:cityNavWaiting.size,revision:!!cityNavRevision});
 check(cityNavWaiting.size===0&&!cityNavRevision,'menu clears pending work and old game references');
 return {checks,failures,results};
};
'''
if __name__=='__main__':
 with sync_playwright() as p:
  b=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-webgl'])
  try:
   for filename in os.getenv('FILES','index.html,dev.html').split(','):
    ctx=b.new_context(viewport={'width':820,'height':380},is_mobile=filename=='dev.html',has_touch=filename=='dev.html')
    try:
     pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
     js=(ROOT/'dist/game.js').read_text();html=(ROOT/filename).read_text();i=js.rindex('})();');injected=js[:i]+HOOK+js[i:]
     if filename=='index.html':assert js in html;html=html.replace(js,injected,1)
     else:
      base='https://stage203-lifecycle.test/';html=html.replace('<head>',f'<head><base href="{base}">',1)
      def route(r):
       rel=r.request.url.removeprefix(base)
       if rel=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
       f=(ROOT/rel).resolve();return r.fulfill(body=f.read_bytes()) if f.is_relative_to(ROOT) and f.is_file() else r.abort()
      pg.route(base+'**',route)
     pg.set_content(html,wait_until='load',timeout=90000)
     result=pg.evaluate('window.stage203Lifecycle()');print(filename,json.dumps(result),flush=True)
     assert not errors,errors
     assert not result['failures'],result
    finally:ctx.close()
  finally:b.close()
