#!/usr/bin/env python3
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.__stage140=function(){
 startGame(false,1);enterSector(100);
 const g=game,p=g.p;
 const c=Math.floor(mapSize/2)+.5;
 const initial={size:mapSize,roof:ceilingHeight(),c,spawn:[spawnX,spawnZ],
   portal:[portal.x,portal.z],decks:deckCells.filter(x=>x>0).length,
   sky:skyDeckSpecs.map(s=>({x:s.x,z:s.z,y:s.y})),towers:FINAL_CITY_TOWERS.length,above:finalArenaPropBoxes().filter(s=>s.kind==='deck').length,
   padFlight:p.finalArenaFlight,flightUnlocked:p.flightUnlocked};
 const visited=new Uint8Array(mapSize*mapSize),q=[Math.floor(p.z)*mapSize+Math.floor(p.x)];
 visited[q[0]]=1;
 for(let i=0;i<q.length;i++){
  const k=q[i],x=k%mapSize,z=Math.floor(k/mapSize);
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const X=x+dx,Z=z+dz,key=Z*mapSize+X;
   if(X<0||Z<0||X>=mapSize||Z>=mapSize||mapCells[Z][X]||visited[key])continue;
   visited[key]=1;q.push(key);
  }
 }
 initial.reachable=q.length;
 initial.totalFree=mapCells.reduce((n,row)=>n+row.filter(x=>x===0).length,0);
 g.waveDelay=0;spawnWave(.016);
 const before=g.enemies.map(e=>({main:!!e.megaBoss,aid:!!e.megaMinion,boss:!!e.boss,
   y:e.feetY,x:e.x,z:e.z,hp:e.hp,collided:worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e)),
   body:enemyBodyHeight(e)}));
 const e=g.boss;g.t=10;e.attack=-1;
 p.iframes=999;updateFinalMegaBoss(e,p,.033);
 let volleys=g.bullets.filter(b=>b.megaBomb).length;
 const oldPosition=[e.x,e.z,e.feetY];
 for(let i=0;i<120;i++){g.t+=.05;e.attack=Math.min(0,e.attack);updateFinalMegaBoss(e,p,.05);volleys+=g.bullets.filter(b=>b.megaBomb).length;}
 const bossMotion={before:oldPosition,after:[e.x,e.z,e.feetY],bullets:volleys,
   collision:worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e))};
 // Real shock, near enough to hit the torso; no invulnerability.
 p.iframes=0;p.shield=0;p.hp=p.maxhp;p.armor=0;p.bodyArmor=0;
 const hp=p.hp;
 finalMegaBlast({x:p.x+1,y:p.feetY+1.1,z:p.z,vx:-14,vy:0,vz:0,
    blastRadius:3.15,blastImpulse:8,damage:40});
 const blast={hpBefore:hp,hpAfter:p.hp,vx:p.blastVX,vz:p.blastVZ,vy:p.vy,
    blastedAt:p.lastMegaBlastAt};
 // Stage 100 temporary arena flight has a real cost and shutdown.
 p.energy=60;p.jetpackRegenApplied=.12;
 const toggled=toggleFlight(),hadFlight=p.flying;
 const energyBefore=p.energy;updateVertical(p,.1);
 const energyAfter=p.energy;
 p.energy=0;updateVertical(p,.016);
 const flightStop=!p.flying&&p.finalFlightLocked;
 p.energy=18;updateVertical(p,.016);
 const restarted=!p.finalFlightLocked;
 return {initial,before,bossMotion,blast,flight:{toggled,hadFlight,energyBefore,energyAfter,flightStop,restarted},
   gBoss:g.boss?.megaBoss,target:g.target,spawned:g.spawned,build:GAME_BUILD};
};
'''

def test(browser,which,mobile):
 ctx=browser.new_context(viewport={'width':800 if mobile else 1365,'height':360 if mobile else 768},is_mobile=mobile,has_touch=mobile)
 try:
  page=ctx.new_page(); errors=[];page.on('pageerror',lambda err:errors.append(str(err)))
  src=(ROOT/'dist/game.js').read_text();html=(ROOT/which).read_text()
  instrumented=src[:src.rindex('})();')]+HOOK+src[src.rindex('})();'):]
  if which=='index.html':
   assert html.count(src)==1;html=html.replace(src,instrumented,1)
  else:
   root='https://neon140.example/'
   html=html.replace('<head>',f'<head><base href="{root}">',1)
   def router(route):
    rel=route.request.url.removeprefix(root);f=(ROOT/rel).resolve()
    if rel=='dist/game.js':return route.fulfill(status=200,body=instrumented,content_type='text/javascript')
    if f.is_relative_to(ROOT) and f.is_file():return route.fulfill(status=200,body=f.read_bytes())
    return route.abort()
   page.route(root+'**',router)
  page.set_content(html,wait_until='load',timeout=60000)
  data=page.evaluate('window.__stage140()')
  n=0
  def yes(condition,msg):
   nonlocal n
   assert condition,f'{which} mobile={mobile}: {msg}: {data}'
   n+=1
  a=data['initial'];yes(int(data['build'])>=140,'build');yes(a['size']==109,'size');yes(a['roof']==42,'roof')
  yes(a['reachable']==a['totalFree'],'connected terrain')
  yes(a['decks']==0,'legacy overlapping islands removed');yes(len(a['sky'])==0,'old island mesh removed');
  yes(a['towers']==10 and a['above']>=100,'real upper building storeys');
  yes(a['padFlight'] and a['flightUnlocked'],'fallback flight')
  yes(len(data['before'])==3,'three enemies');yes(data['target']==3 and data['spawned']==3,'mission targets')
  yes(data['gBoss'] is True,'primary boss');yes(sum(e['main'] for e in data['before'])==1,'one main boss')
  yes(sum(e['aid'] for e in data['before'])==2,'two legacy bosses');
  yes(all(not e['collided'] for e in data['before']),'collision-safe spawns')
  yes(data['before'][0]['y']>=12 and all(e['y']==0 for e in data['before'][1:]),'3D and ground')
  b=data['bossMotion'];yes(b['bullets']>=1,'live explosive volley')
  yes(not b['collision'],'boss physical collision')
  yes(sum(abs(a-b) for a,b in zip(b['before'],b['after']))>1,'boss moves in XYZ')
  blast=data['blast'];yes(blast['hpAfter']<blast['hpBefore'],'blast damage');
  yes(abs(blast['vx'])+abs(blast['vz'])>1,'blast knockback');
  fl=data['flight'];yes(fl['hadFlight'],'arena flight toggles');
  yes(fl['energyAfter']<fl['energyBefore'],'arena flight fuel drains');
  yes(fl['flightStop'],'arena stops at 0');yes(fl['restarted'],'arena restart at 18');
  yes(not errors,'no page errors')
  print(which,'mobile' if mobile else 'desktop',n,'PASS');return n
 finally:ctx.close()
if __name__=='__main__':
 with sync_playwright() as p:
  browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
  try:
   n=0
   for which in ('index.html','dev.html'):
    for mobile in (False,True):n+=test(browser,which,mobile)
   print('Stage140 browser',n,'PASS')
  finally:browser.close()
