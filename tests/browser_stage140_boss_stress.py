from pathlib import Path
from playwright.sync_api import sync_playwright
p=Path(__file__).resolve().parents[1];src=(p/'dist/game.js').read_text()
hook=r'''window.__stage140Stress=()=>{
 startGame(false,1);enterSector(100);const g=game,p=g.p;
 // Stage152+ spawns the player under a REAL transit-terminal roof. For an
 // outdoor boss stress test, place the target in the open plaza, so the
 // Leviathan has line of fire without shooting through a building.
 p.x=54.5;p.z=54.5-20;p.feetY=0;p.grounded=true;
 g.waveDelay=0;spawnWave(.02);p.iframes=10000;
 const boss=g.boss;let fired=0,steps=0,collided=0,maxBullets=0,
    minAltitude=Infinity,maxAltitude=0,minHP=Infinity,maxDistance=0;
 const start=performance.now();
 for(let i=0;i<500;i++){
  g.t+=.04;updateEnemies(.04);maxBullets=Math.max(maxBullets,g.bullets.length);
  fired+=g.bullets.filter(b=>b.megaBomb).length;
  updateBullets(.04);steps++;
  if(worldSolidBodyCollision(boss.x,boss.z,enemyBodyRadius(boss),boss.feetY,enemyBodyHeight(boss)))collided++;
  minAltitude=Math.min(minAltitude,boss.feetY);maxAltitude=Math.max(maxAltitude,boss.feetY);
  minHP=Math.min(minHP,boss.hp);maxDistance=Math.max(maxDistance,Math.hypot(boss.x-54.5,boss.z-54.5));
 }
 return {elapsedMs:performance.now()-start,steps,collided,fired,maxBullets,minAltitude,maxAltitude,
   minHP,maxDistance,bossDead:boss.dead,number:g.enemies.length,build:GAME_BUILD};
};'''
with sync_playwright() as sw:
 b=sw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 for mobile in (False,True):
  c=b.new_context(viewport={'width':800 if mobile else 1365,'height':360 if mobile else 768},is_mobile=mobile,has_touch=mobile)
  page=c.new_page();text=(p/'index.html').read_text().replace(src,src[:src.rindex('})();')]+hook+src[src.rindex('})();'):],1)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.set_content(text,wait_until='load',timeout=60000)
  d=page.evaluate('window.__stage140Stress()');print('mobile' if mobile else 'desktop',d,'errors',errors)
  assert d['steps']==500 and d['collided']==0 and d['maxAltitude']>d['minAltitude']+1 and d['maxBullets']>0 and not errors
  c.close()
 b.close()
