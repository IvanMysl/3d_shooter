#!/usr/bin/env python3
"""Stage182: real wall/mesh/AI movement in rendered maps, both rendering paths."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.stage182Runtime=function(level){
 startGame(false,1);enterSector(level);
 const g=game,p=g.p;g.t=20;g.enemies=[];g.boss=null;g.spawned=0;g.target=999;
 g.waveDelay=999;g.bullets=[];g.aiNoise=null;p.iframes=99999;
 let count=0,wallRuns=0,steelRuns=0,liveRuns=0,liveMoved=0;
 const failures=[],check=(ok,label,e=null)=>{count++;if(!ok&&failures.length<12)failures.push({label,type:e?.type,x:e?.x,z:e?.z,y:e?.feetY});};
 const clear=e=>Number.isFinite(e.x)&&Number.isFinite(e.z)&&Number.isFinite(e.feetY)&&
  !collide(e.x,e.z,enemyBodyRadius(e))&&!worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e));
 const pose=(e,x,z)=>{
  const r=enemyBodyRadius(e),h=enemyBodyHeight(e);
  if(collide(x,z,r))return null;
  let y=worldTerrainFootprint(x,z,r);
  if(e.airborne)y+=.65;
  else{
   const q=worldActorMovePlan(x,z,r,y,true,true);if(!q)return null;y=q.feet;
  }
  return y+h<=ceilingHeight()-.08&&!worldSolidBodyCollision(x,z,r,y,h)?y:null;
 };
 const actor=(type,elite=false)=>{
  g.enemies=[];g.boss=null;g.spawned=0;
  const e=spawnEnemy(type,type==='boss',elite,{silent:true,groundOnly:true});
  if(!e)return null;e.attack=1e6;e.aiEnabled=true;return e;
 };
 const exercise=(e,x,z,y,dx,dz)=>{
  Object.assign(e,{x,z,feetY:y,navBlockedTime:0});g.enemies=[e];
  check(clear(e),'clear initial pose',e);
  const oldX=e.x,oldZ=e.z;
  for(let i=0;i<12;i++){
   enemyMove(e,dx*.045,dz*.045,e.radius*.45);
   check(clear(e),'continuous full-radius movement',e);
  }
  return Math.hypot(e.x-oldX,e.z-oldZ);
 };
 const findWall=e=>{
  const r=enemyBodyRadius(e),h=enemyBodyHeight(e);
  for(let z=2;z<mapSize-2;z++)for(let x=2;x<mapSize-2;x++){
   if(mapCells[z][x])continue;
   for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
    if(!mapCells[z+dz]?.[x+dx])continue;
    const X=x+.5+dx*(.5-r-.10),Z=z+.5+dz*(.5-r-.10),y=pose(e,X,Z);
    if(y===null||Math.hypot(p.x-X,p.z-Z)<2.8||!collide(X+dx*.20,Z+dz*.20,r))continue;
    return [X,Z,y,dx,dz];
   }
  }return null;
 };
 const findSteel=e=>{
  if(!worldSolidCount)return null;
  const r=enemyBodyRadius(e),h=enemyBodyHeight(e),seen=new Set();
  for(const bucket of worldSolidGrid){if(!bucket)continue;for(const solid of bucket){
   if(seen.has(solid))continue;seen.add(solid);const b=solid.box;
   if(!worldEquipmentActive(solid)||b[4]-b[1]<.6||Math.min(b[3]-b[0],b[5]-b[2])>.6)continue;
   for(const [x,z,dx,dz] of [[b[0]-r-.10,(b[2]+b[5])/2,1,0],[b[3]+r+.10,(b[2]+b[5])/2,-1,0],
                            [(b[0]+b[3])/2,b[2]-r-.10,0,1],[(b[0]+b[3])/2,b[5]+r+.10,0,-1]]){
    if(x<2||z<2||x>mapSize-2||z>mapSize-2||Math.hypot(p.x-x,p.z-z)<2.8)continue;
    const y=pose(e,x,z);if(y===null||b[4]<y+.26||b[1]>=y+h-.01)continue;
    const X=x+dx*.20,Z=z+dz*.20;
    if(collide(X,Z,r)||!worldSolidBodyCollision(X,Z,r,y,h))continue;
    return [x,z,y,dx,dz];
   }
  }}return null;
 };
 // All existing ground profiles and, on tall maps, all air profiles; boss
 // radius and elite scale included separately. No fake geometry inserted.
 const types=Object.keys(enemies).filter(t=>enemyTypeForCeiling(t)===t);
 check(Number(GAME_BUILD)>=182,'current build');
 check(types.length>=19,'original enemy catalog available');
 for(const type of [...types,'boss']){
  const e=actor(type);check(!!e,'spawn '+type);if(!e)continue;
  const w=findWall(e);check(!!w,'wall fixture '+type,e);
  if(w){exercise(e,...w);wallRuns++;}
  if(worldSolidCount&&['scout','brute','boss','drone'].includes(type)){
   const s=findSteel(e);if(s){exercise(e,...s);steelRuns++;}
  }
 }
 // Real pursuit/retreat controller, not just direct calls to the mover.
 // All mutations below are test-only; never included in the playable HTML.
 for(const type of ['scout','sniper','charger','brute','boss','drone']){
  if(type!=='boss'&&enemyTypeForCeiling(type)!==type)continue;
  const e=actor(type,type==='scout');check(!!e,'live spawn '+type);if(!e)continue;
  const w=findWall(e);if(!w)continue;
  const [x,z,y,dx,dz]=w;Object.assign(e,{x,z,feetY:y});
  // Keep the real player in an adjacent legal, visible location.
  const old={x:p.x,z:p.z,feetY:p.feetY};let target=null;
  for(const a of [Math.PI/2,-Math.PI/2,Math.PI,Math.PI*.75,-Math.PI*.75]){
   const vx=dx*Math.cos(a)-dz*Math.sin(a),vz=dx*Math.sin(a)+dz*Math.cos(a);
   for(const d of [5,7,9,3]){
    const X=x+vx*d,Z=z+vz*d,Y=floorHeight(X,Z);
    if(collide(X,Z,.23)||worldSolidBodyCollision(X,Z,.23,Y,1.95)||!lineClear(x,z,X,Z))continue;
    target={x:X,z:Z,feetY:Y};break;
   }if(target)break;
  }
  if(!target)continue;
  Object.assign(p,target);tacticalRemember(e,p,g.t,'seen');e.aiVisible=true;e.aiNextSense=1e6;
  for(let i=0;i<22;i++){
   g.t+=.04;updateEnemies(.04);check(clear(e),'live AI full-radius movement',e);
  }
  liveRuns++;if(Math.hypot(e.x-x,e.z-z)>.025||Math.abs(e.feetY-y)>.025)liveMoved++;
  Object.assign(p,old);
 }
 return {ok:failures.length===0,failures,level,count,wallRuns,steelRuns,liveRuns,liveMoved,gl:glReady,solids:worldSolidCount,types:types.length};
};
'''

def run(browser,name,mobile,require_gl):
 ctx=browser.new_context(viewport={'width':820 if mobile else 1280,'height':380 if mobile else 720},
                         is_mobile=mobile,has_touch=mobile)
 try:
  page=ctx.new_page();errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  js=(ROOT/'dist/game.js').read_text('utf8');pos=js.rindex('})();')
  injected=js[:pos]+HOOK+js[pos:]
  html=(ROOT/name).read_text('utf8')
  if name=='index.html':
   assert js in html;html=html.replace(js,injected,1)
  else:
   base='https://neon-stage182.local/'
   html=html.replace('<head>',f'<head><base href="{base}">',1)
   def route(r):
    rel=r.request.url.removeprefix(base)
    if rel=='dist/game.js':return r.fulfill(body=injected,content_type='text/javascript')
    file=(ROOT/rel).resolve()
    if file.is_relative_to(ROOT) and file.is_file():return r.fulfill(body=file.read_bytes())
    return r.abort()
   page.route(base+'**',route)
  page.set_content(html,wait_until='load',timeout=60000)
  total=0;steel=0;live=0;movement=0
  for level in (5,45,100):
   data=page.evaluate('n=>window.stage182Runtime(n)',level)
   print(name,'mobile' if mobile else 'desktop',data,flush=True)
   assert data['ok'] and data['wallRuns']>=19,(name,mobile,level,data)
   assert bool(data['gl'])==require_gl,(name,mobile,'renderer not exercised',data)
   total+=data['count'];steel+=data['steelRuns'];live+=data['liveRuns'];movement+=data['liveMoved']
  assert live>=3 and movement>=2,(live,movement)
  assert steel>=3,('real steel coverage missing',steel)
  assert not errors,(name,mobile,errors)
  return total
 finally:ctx.close()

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
     probe=browser.new_page()
     available=probe.evaluate("()=>!!document.createElement('canvas').getContext('webgl')")
     probe.close()
     if not available:
      print('SKIP native WebGL: this Chromium cannot create even a blank WebGL context; Canvas finale mesh still tested',flush=True)
      continue
    total+=run(browser,'index.html',False,gl)
    total+=run(browser,'dev.html',True,gl)
   finally:browser.close()
  print('STAGE182 CHROMIUM:',total,'checks PASS',flush=True)
