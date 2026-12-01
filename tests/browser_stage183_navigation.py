#!/usr/bin/env python3
"""Stage183: verify route graph against actual registered finale solids in Chromium."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.stage183Runtime=function(){
 startGame(false,1);enterSector(100);
 let g=game;g.enemies=[];g.nodes=[];g.devices=[];g.boss=null;g.mission={type:'purge'};
 const profile=groundStandardProfile;
 const failures=[];let checks=0,blocked=0,open=0,upperBlocked=0,upperOpen=0,moves=0;
 const check=(v,msg)=>{checks++;if(!v&&failures.length<12)failures.push(msg);};
 const probe=(x,z,X,Z,y=null)=>{
  const feet=navStandingFeet(x+.5,z+.5,profile,y);
  const end=navStandingFeet(X+.5,Z+.5,profile,y);
  if(feet===null||end===null||Math.abs(feet-end)>.001)return;
  if(y===null&&floorHeightAtCell(x,z)!==floorHeightAtCell(X,Z))return;
  const ax=x+.5,az=z+.5,bx=X+.5,bz=Z+.5;
  // Compare against the exact physical NPC body sweep, not the flow cache.
  const forward=worldActorSweepPlan(ax,az,bx,bz,profile.radius,feet,true,true,profile.height);
  const reverse=worldActorSweepPlan(bx,bz,ax,az,profile.radius,end,true,true,profile.height);
  const clear=!!forward&&!!reverse&&Math.abs(forward.feet-end)<.001&&Math.abs(reverse.feet-feet)<.001;
  if(y!==null){
   if(clear&&upperOpen>=12||!clear&&upperBlocked>=12)return;
   check(upperDeckEdgeClear(x,z,X,Z,y,profile)===clear,'upper edge '+[x,z,X,Z,y,clear]);
   if(clear)upperOpen++;else upperBlocked++;
  }else{
   if(clear&&open>=24||!clear&&blocked>=24)return;
   check(enemyNavEdge(x,z,X,Z)===clear,'ground edge '+[x,z,X,Z,clear]);
   if(clear)open++;else blocked++;
   // Real scout actor; direct route uses its actual hull and feet.
   const e={id:900,x:ax,z:az,feetY:feet,radius:.48,type:'scout',maxhp:100,hp:100,orbit:1};
   const p={x:bx,z:bz,feetY:end};
   const exact=enemyPathClear(e,bx,bz);
   check(enemyDirectRoute(e,p)===exact,'direct route parity '+[x,z,X,Z,exact]);
   if(!exact){
    g.enemies=[e];
    for(let i=0;i<12;i++){
     const x0=e.x,z0=e.z,dx=(X-x)*.048,dz=(Z-z)*.048;
     enemyMove(e,dx,dz);moves++;
     check(Math.hypot(e.x-x0,e.z-z0)<=.04800001,'actual motion budget');
     check(!collide(e.x,e.z,enemyBodyRadius(e))&&!worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e)),'actual motion hull');
    }
   }
  }
 };
 // Use the actual city's grid, including solid geometry present in Canvas.
 for(let z=2;z<mapSize-2;z++)for(let x=2;x<mapSize-2;x++){
  if(mapCells[z][x])continue;
  for(const [dx,dz] of [[1,0],[0,1]]){
   const X=x+dx,Z=z+dz;if(mapCells[Z][X])continue;
   if(blocked<24||open<24)probe(x,z,X,Z);

  }
 }
 const solids=worldSolidCount;
 check(solids>1000,'final real mesh');check(blocked>=8,'blocked ground coverage');check(open>=12,'open ground coverage');
 check(moves>=12,'real blocked actor coverage');
 // Generic gallery levels have explicit deck cells; the final city uses its
 // own static building platforms rather than those generic deck cells.
 for(const level of [2,4,6,9,42,64]){
  if(upperOpen>=12&&upperBlocked>=12)break;
  enterSector(level);g=game;g.enemies=[];g.nodes=[];g.devices=[];g.mission={type:'purge'};
  for(let z=2;z<mapSize-2;z++)for(let x=2;x<mapSize-2;x++){
   const y=deckAtCell(x,z);if(y<=1.5||mapCells[z][x])continue;
   for(const [dx,dz] of [[1,0],[0,1]]){
    const X=x+dx,Z=z+dz;if(!mapCells[Z][X]&&Math.abs(deckAtCell(X,Z)-y)<.05&&(upperBlocked<12||upperOpen<12))probe(x,z,X,Z,y);
   }
  }
 }
 check(upperOpen>=4,'open upper coverage');
 return {ok:!failures.length,failures,checks,blocked,open,upperBlocked,upperOpen,moves,solids,gl:glReady};
};
'''
if __name__=='__main__':
 with sync_playwright() as p:
  total=0
  for gl in (False,True):
   args=['--no-sandbox','--disable-dev-shm-usage']+(['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] if gl else ['--disable-gpu','--disable-webgl'])
   opts={'headless':True,'args':args}
   if Path('/usr/bin/chromium').is_file():opts['executable_path']='/usr/bin/chromium'
   browser=p.chromium.launch(**opts)
   try:
    if gl:
     probe=browser.new_page();available=probe.evaluate("()=>!!document.createElement('canvas').getContext('webgl')");probe.close()
     if not available:print('SKIP WebGL: context unavailable',flush=True);continue
    for mobile in (False,True):
     ctx=browser.new_context(viewport={'width':820 if mobile else 1280,'height':380 if mobile else 720},is_mobile=mobile,has_touch=mobile)
     try:
      page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
      js=(ROOT/'dist/game.js').read_text('utf8');i=js.rindex('})();');injected=js[:i]+HOOK+js[i:]
      name='dev.html' if mobile else 'index.html';html=(ROOT/name).read_text('utf8')
      if not mobile:assert js in html;html=html.replace(js,injected,1)
      else:
       base='https://neon-stage183.local/';html=html.replace('<head>',f'<head><base href="{base}">',1)
       def route(r):
        rel=r.request.url.removeprefix(base)
        if rel=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
        f=(ROOT/rel).resolve()
        if f.is_relative_to(ROOT) and f.is_file():return r.fulfill(body=f.read_bytes())
        return r.abort()
       page.route(base+'**',route)
      page.set_content(html,wait_until='load',timeout=60000)
      result=page.evaluate('window.stage183Runtime()');print(name,result,flush=True)
      assert result['ok'] and not errors and result['gl']==gl,(result,errors)
      total+=result['checks']
     finally:ctx.close()
   finally:browser.close()
  print('STAGE183 BROWSER',total,'PASS',flush=True)
