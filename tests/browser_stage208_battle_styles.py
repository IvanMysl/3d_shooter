#!/usr/bin/env python3
"""Scripted aim, stationary fire, strafe/retreat and final-arena flight.
Protected runs isolate AI physics; unprotected runs may legitimately die.
No enemy spawns, collision functions or map geometry are overridden.
"""
import json, os
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_stage207_campaign_matrix import HOOK as BASE
ROOT=Path(os.environ.get('STAGE_SOURCE_ROOT',Path(__file__).resolve().parents[1]))
HOOK=BASE.replace('window.stage207Campaign=(level,seconds,fps,seed)=>','window.stage208Style=(level,seconds,fps,seed,style,protectedPilot)=>').replace('p.iframes=99999;','if(protectedPilot)p.iframes=99999;let maxHeight=p.feetY,minHP=p.hp,maxBullets=0,airFrames=0,maxKills=0;').replace('if(i%(fps*2)===0){p.yaw+=.93;input.mx=0;input.mz=1;}\n  input.fire=i%fps<fps/2;', '''if(g.state!=='playing')break;
  if(i%Math.max(1,Math.round(fps/5))===0){
   const targets=g.enemies.filter(e=>!e.dead).sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z));
   const target=targets.find(e=>enemyCombatClear(e,p,Math.min(enemyBodyHeight(e)*.6,1.2),1.47));
   if(target){p.yaw=Math.atan2(target.x-p.x,target.z-p.z);p.pitch=clamp(Math.atan2(target.feetY+enemyBodyHeight(target)*.55-p.feetY-1.47,Math.hypot(target.x-p.x,target.z-p.z)),-1,1);}
   else {p.yaw+=.37;p.pitch=0;}
  }
  input.fire=true;
  input.mx=style==='stationary'?0:(Math.floor(i/(fps*3))%2?-.8:.8);
  input.mz=style==='stationary'?0:(Math.floor(i/(fps*5))%2?-.6:.6);
  if(style==='flight'){
   if(!p.flying&&i%fps===0)toggleFlight();
   input.flyUp=Math.floor(i/(fps*3))%3!==2;input.flyDown=!input.flyUp;
  }''').replace("check(game===g&&g.sector===level&&g.state==='playing',['state',i,g.state]);", "check(game===g&&g.sector===level&&['playing','dead','victory','upgrade'].includes(g.state),['state',i,g.state]);\n  maxHeight=Math.max(maxHeight,p.feetY);minHP=Math.min(minHP,p.hp);airFrames+=p.flying?1:0;maxKills=Math.max(maxKills,g.kills);maxBullets=Math.max(maxBullets,g.bullets.length);\n  for(const b of g.bullets)check([b.x,b.y,b.z,b.vx,b.vy,b.vz,b.life].every(Number.isFinite),['bullet finite',i]);").replace('input.fire=false;input.mx=input.mz=0;','input.fire=false;input.mx=input.mz=0;input.flyUp=input.flyDown=false;').replace("if(level%5===0)check(maxBosses===(level===100?3:1),['boss count',maxBosses]);", "if(level%5===0)check(maxBosses===(level===100?3:1),['boss count',maxBosses]);if(style==='flight')check(airFrames>0,['flight never enabled']);").replace('return {level,seconds,fps,seed:initialSeed,','return {style,protectedPilot,state:g.state,maxHeight,minHP,maxBullets,airFrames,maxKills,level,seconds,fps,seed:initialSeed,')
if __name__=='__main__':
 cases=[(5,60,30,8128,'stationary',True),(45,60,30,2718,'strafe',True),(95,60,30,4242,'strafe',True),(100,60,30,314159,'flight',True),(45,90,30,1729,'stationary',False),(100,60,30,8484,'flight',False)]
 with sync_playwright() as p:
  b=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-webgl'])
  try:
   pg=b.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
   js=(ROOT/'dist/game.js').read_text();html=(ROOT/'index.html').read_text();i=js.rindex('})();');assert js in html
   html=html.replace(js,js[:i]+HOOK+js[i:],1).replace('<head>','<head><script>window.requestAnimationFrame=()=>0;</script>',1)
   pg.set_content(html,wait_until='load',timeout=90000)
   failed=[]
   for case in cases:
    r=pg.evaluate('args=>window.stage208Style(...args)',case);print(json.dumps(r),flush=True)
    if r['issues']:failed.append(case)
   print(json.dumps({'cases':len(cases),'failed':failed,'pageErrors':errors}),flush=True);assert not failed and not errors,(failed,errors)
  finally:b.close()
