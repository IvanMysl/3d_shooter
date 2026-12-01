#!/usr/bin/env python3
"""All campaign sectors: real startup, wave spawning, combat/AI and physical hulls.
Scripted pilot protected from death. No changed maps, actors or wave quotas.
The browser is Canvas by default; optional software WebGL is not hardware QA.
"""
from pathlib import Path
import json, os
from playwright.sync_api import sync_playwright
ROOT=Path(os.environ.get('STAGE_SOURCE_ROOT',Path(__file__).resolve().parents[1]))
HOOK=r'''
window.stage207Campaign=(level,seconds,fps,seed)=>{
 const initialSeed=seed;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 save.campaign.highestUnlocked=100;startGame(false,level);
 const g=game,p=g.p;dc.splashUntil=0;p.iframes=99999;
 const seen=new Set(),moved=new Set(),types=new Set();let checks=0,frames=0,maxActors=0,maxAir=0,maxBosses=0,shots=0;
 const issues=[];const check=(ok,info)=>{checks++;if(!ok&&issues.length<20)issues.push(info);};
 const snap=e=>[e.id,e.type,e.x,e.z,e.feetY,e.hp];
 for(let i=0;i<seconds*fps;i++){
  if(i%(fps*2)===0){p.yaw+=.93;input.mx=0;input.mz=1;}
  input.fire=i%fps<fps/2;
  const before=new Map(g.enemies.map(e=>[e.id,[e.x,e.z,e.feetY]]));
  update(1/fps);frames++;
  check(game===g&&g.sector===level&&g.state==='playing',['state',i,g.state]);
  check([p.x,p.z,p.feetY,p.hp,p.energy].every(Number.isFinite),['pilot finite',i]);
  const live=g.enemies.filter(e=>!e.dead);maxActors=Math.max(maxActors,live.length);maxAir=Math.max(maxAir,live.filter(e=>e.airborne).length);maxBosses=Math.max(maxBosses,live.filter(e=>e.boss).length);shots=Math.max(shots,p.shots||0);
  check(new Set(live.map(e=>e.id)).size===live.length,['duplicate id',i]);
  if(cityNavRevision?.[0]===g)check(cityNavWork<=24&&cityArrivalWork<=24,['budget',i,cityNavWork,cityArrivalWork]);
  for(const e of live){
   seen.add(e.id);types.add(e.type);const old=before.get(e.id);if(old&&Math.hypot(e.x-old[0],e.z-old[1],e.feetY-old[2])>1e-5)moved.add(e.id);
   const r=enemyBodyRadius(e),h=enemyBodyHeight(e);
   check([e.x,e.z,e.feetY,e.hp,e.speed,e.attack,r,h].every(Number.isFinite),['actor finite',i,snap(e)]);
   check(!collide(e.x,e.z,r)&&!worldSolidBodyCollision(e.x,e.z,r,e.feetY,h),['solid',i,snap(e),r,h]);
   if(e.airborne)check(e.feetY+h<=ceilingHeight()+.005,['ceiling',i,snap(e),h]);
  }
  for(let a=0;a<live.length;a++)for(let b=a+1;b<live.length;b++){
   const e=live[a],f=live[b],gap=enemyCrowdRadius(e)+enemyCrowdRadius(f)-.006;
   if(e.feetY+enemyBodyHeight(e)<=f.feetY+.004||f.feetY+enemyBodyHeight(f)<=e.feetY+.004){checks++;continue;}
   check(Math.hypot(e.x-f.x,e.z-f.z)>=gap-1e-7,['pair',i,snap(e),snap(f),gap]);
  }
 }
 input.fire=false;input.mx=input.mz=0;
 check(seen.size>0,['no opponents spawned']);check(shots>0,['no shots']);
 if(level%5===0)check(maxBosses===(level===100?3:1),['boss count',maxBosses]);
 return {level,seconds,fps,seed:initialSeed,checks,frames,issues,maxActors,maxAir,maxBosses,shots,seen:seen.size,moved:moved.size,types:[...types].sort(),gl:glReady};
};
'''
def run():
 levels=[int(n) for n in os.getenv('LEVELS',','.join(map(str,range(1,101)))).split(',')]
 mobile=bool(os.getenv('MOBILE'));software_gl=bool(os.getenv('SOFTWARE_GL'))
 js=(ROOT/'dist/game.js').read_text();html=(ROOT/'index.html').read_text();assert js in html
 i=js.rindex('})();');html=html.replace(js,js[:i]+HOOK+js[i:],1)
 # Manual simulation ticks only. Disable the independent live animation clock.
 html=html.replace('<head>','<head><script>window.requestAnimationFrame=()=>0;</script>',1)
 args=['--no-sandbox','--disable-dev-shm-usage']+(['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] if software_gl else ['--disable-gpu','--disable-webgl'])
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=args)
  try:
   page=browser.new_page(viewport={'width':820 if mobile else 1280,'height':380 if mobile else 720},is_mobile=mobile,has_touch=mobile)
   errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.set_content(html,wait_until='load',timeout=90000)
   failures=[]
   for level in levels:
    result=page.evaluate('([level,seconds,fps,seed])=>window.stage207Campaign(level,seconds,fps,seed)',[level,int(os.getenv('SECONDS_SIM','4')),int(os.getenv('FPS','30')),int(os.getenv('SEED','314159'))])
    print(json.dumps(result,ensure_ascii=False),flush=True)
    if result['issues'] or (software_gl and not result['gl']):failures.append(level)
   print(json.dumps({'levels':len(levels),'failed':failures,'pageErrors':errors,'softwareGL':software_gl,'mobile':mobile}),flush=True)
   assert not failures and not errors,(failures,errors)
  finally:browser.close()
if __name__=='__main__':run()
