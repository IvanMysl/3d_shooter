#!/usr/bin/env python3
"""Stage150: sustained ground-guardian navigation around tactical street cover."""
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
hook=r'''
window.__testGroundBosses=()=>{
 startGame(false,1);enterSector(100);game.waveDelay=0;spawnWave(.02);
 const g=game,c=FINAL_ARENA_SIZE/2,p=g.p;
 p.x=c-9;p.z=c-20;p.feetY=0;p.grounded=true;p.flying=false;p.iframes=99999;
 const minions=g.enemies.filter(e=>e.megaMinion),before=minions.map(e=>[e.x,e.z]);
 let collisions=0,nonfinite=0;
 for(let k=0;k<600;k++){
  g.t+=.044;updateEnemies(.044);
  for(const e of minions){
   if(![e.x,e.z,e.feetY,e.hp].every(Number.isFinite))nonfinite++;
   if(worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e)))collisions++;
  }
  g.bullets=[];g.particles=[];
 }
 return {minions:minions.length,frames:600,collisions,nonfinite,
  start:before,after:minions.map(e=>[e.x,e.z]),
  moved:minions.map((e,i)=>Math.hypot(e.x-before[i][0],e.z-before[i][1])),
  alive:minions.every(e=>!e.dead&&e.hp>0),boss:!!g.boss?.megaBoss};
};'''
with sync_playwright() as pw:
 b=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
 try:
  js=(root/'dist/game.js').read_text();base=(root/'index.html').read_text()
  compiled=js[:js.rindex('})();')]+hook+js[js.rindex('})();'):]
  assert base.count(js)==1
  html=base.replace(js,compiled,1)
  passed=0
  for mobile in (False,True):
   ctx=b.new_context(viewport={'width':820 if mobile else 1365,'height':360 if mobile else 768},is_mobile=mobile,has_touch=mobile)
   try:
    page=ctx.new_page();errors=[];page.on('pageerror',lambda err:errors.append(str(err)))
    page.set_content(html,wait_until='load',timeout=90000)
    d=page.evaluate('window.__testGroundBosses()')
    print('mobile' if mobile else 'desktop',d,'errors',errors)
    assert not errors and d['minions']==2 and d['frames']==600
    assert d['collisions']==0 and d['nonfinite']==0
    assert d['alive'] and d['boss']
    assert all(v>1.0 for v in d['moved']),d
    passed+=7
   finally:ctx.close()
  print('Stage150 ground guardian movement',passed,'PASS')
 finally:b.close()
