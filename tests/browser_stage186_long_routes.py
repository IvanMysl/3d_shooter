#!/usr/bin/env python3
"""Stage186: distant multi-storey goals and changed observations in the actual combat loop."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.stage186Runtime=function(){
 startGame(false,1);enterSector(100);
 const g=game,p=g.p;g.enemies=[];g.nodes=[];g.devices=[];g.boss=null;
 g.mission={type:'purge'};g.spawned=0;g.target=999;g.waveDelay=999;g.bullets=[];p.iframes=9999;
 let checks=0,failures=[],results=[],multiContact=0;
 const check=(v,msg)=>{checks++;if(!v&&failures.length<12)failures.push(msg);};
 check(Number(GAME_BUILD)>=186,'stage186 loaded');check(worldSolidCount>1000,'real geometry');
 const at=(i,y)=>({x:FINAL_ARENA_SIZE/2+FINAL_CITY_TOWERS[i].dx-2.45,z:FINAL_ARENA_SIZE/2+FINAL_CITY_TOWERS[i].dz+2.45,feetY:y});
 // Explicit observations, not hidden player coordinates. The first target
 // changes storey while the actor is already pursuing across the city.
 const cases=[[0,3,6,6],[4,5,12,6],[1,7,0,12]];
 const actors=[];
 for(const [a,b,y,Y] of cases){
  let e=null;for(let tries=0;tries<10&&!e;tries++)e=spawnEnemy('scout',false,false,{silent:true});
  check(!!e,'scout spawn');if(!e)continue;
  Object.assign(e,at(a,y),{aiEnabled:true,aiVisible:false,aiNextSense:1e9,attack:999,guardAwake:true});
  actors.push({e,goal:at(b,Y),dest:b,id:FINAL_CITY_TOWERS[a].id+'->'+FINAL_CITY_TOWERS[b].id,done:0});
 }
 check(actors.length===3,'three simultaneous actors');
 for(let j=0;j<9000;j++){
  g.t+=1/60;
  if(j===240||j===480||j===720){actors[0].goal=at(3,j===480?6:12);actors[0].done=0;}
  if(j%120===0)for(const a of actors)tacticalRemember(a.e,a.goal,g.t,'radio');
  const before=actors.map(a=>[a.e.x,a.e.z,a.e.feetY]);
  updateEnemies(1/60);
  check(cityNavWork<=24,'weighted runtime budget');
  for(let i=0;i<actors.length;i++){
   const a=actors[i],e=a.e,[x,z,y]=before[i];
   check(Math.hypot(e.x-x,e.z-z)<=e.speed/60+1e-8,'speed');
   check(!worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e))&&!collide(e.x,e.z,enemyBodyRadius(e)),'body');
   // The 24.5cm cap applies to each physical contact interval, not a
   // whole rendered frame. Adjacent tread edges can be crossed in one
   // frame. For such an exceptional frame, independently replay both
   // axis sweeps and verify every contact and the exact ending altitude.
   if(Math.abs(e.feetY-y)>.24501+1e-8){
    multiContact++;const r=enemyBodyRadius(e),h=enemyBodyHeight(e);
    let feet=y,valid=true;
    for(const [X,Z,XX,ZZ] of [[x,z,e.x,z],[e.x,z,e.x,e.z]]){
     for(const t of worldMotionProbes(X,Z,XX,ZZ,r)){
      const xx=X+(XX-X)*t,zz=Z+(ZZ-Z)*t,pose=worldActorMovePlan(xx,zz,r,feet,true,true);
      if(!pose||Math.abs(pose.feet-feet)>.24501+1e-8||worldSolidBodyCollision(xx,zz,r,pose.feet,h)){valid=false;break;}
      feet=pose.feet;
     }
     if(!valid)break;
    }
    check(valid&&Math.abs(feet-e.feetY)<1e-8,'multi-contact physical sweep '+j+' '+a.id);
   }else check(true,'single contact frame');
   check(Math.abs(worldActorGround(e.x,e.z,enemyBodyRadius(e),e.feetY)-e.feetY)<.05,'support');
   if(!a.done&&Math.abs(e.feetY-a.goal.feetY)<.35&&Math.hypot(e.x-a.goal.x,e.z-a.goal.z)<.9)a.done=j+1;
  }
  if(j>720&&actors.every(a=>a.done))break;
 }
 for(const a of actors){check(a.done>0,'arrived '+a.id);results.push({id:a.id,steps:a.done,pos:[a.e.x,a.e.z,a.e.feetY],goal:a.goal});}
 // Let the last verified memory expire, and move the hidden live player.
 const prev=actors.map(a=>[a.e.x,a.e.z,a.e.feetY]);
 g.t+=8;for(const a of actors)a.e.aiNextSense=1e9;
 p.x=54.5;p.z=54.5;p.feetY=0;updateEnemies(1/60);
 for(let i=0;i<actors.length;i++){const e=actors[i].e;check(Math.hypot(e.x-prev[i][0],e.z-prev[i][1],e.feetY-prev[i][2])<1e-8,'expired observation stops pursuit');}
 return {ok:!failures.length,checks,failures,results,multiContact,gl:glReady};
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
       base='https://neon-stage186.local/';html=html.replace('<head>',f'<head><base href="{base}">',1)
       def route(r):
        rel=r.request.url.removeprefix(base)
        if rel=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
        f=(ROOT/rel).resolve()
        if f.is_relative_to(ROOT) and f.is_file():return r.fulfill(body=f.read_bytes())
        return r.abort()
       page.route(base+'**',route)
      page.set_content(html,wait_until='load',timeout=60000)
      result=page.evaluate('window.stage186Runtime()');print(name,result,flush=True)
      assert result['ok'] and not errors and result['gl']==gl,(result,errors)
      total+=result['checks']
     finally:ctx.close()
   finally:browser.close()
  print('STAGE186 BROWSER',total,'PASS',flush=True)
