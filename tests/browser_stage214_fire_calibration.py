#!/usr/bin/env python3
"""Real weapon cooldown/heat, raycasts, enemy movement and hit path in a controlled
open arena. Model-derived owned equipment, automated aim, invulnerable pilot to
isolate offense. RISK=1 instead permits damage, normal critical hits and legal
repair/shield abilities. These are not campaign clear times or human accuracy data."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,json,statistics
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.fire214=(spec)=>{
 const {level,style,loadout,gun,type,elite,risk,moving}=spec;let seed=214900+level+gun*100+Number(elite);Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 save.perms=loadout.perm.slice();save.weaponMods={[gun]:{...loadout.mods}};save.bodyArmor={owned:loadout.suit>=0?{[loadout.suit]:loadout.suitRank}:{},equipped:loadout.suit,flightMods:{}};save.jetpacks={owned:[0,1,2].map(i=>i===loadout.pack),equipped:loadout.pack};normalizeLoadoutSave();
 save.settings.cameraMode='first';cityNavigationLeave();tacticalNavigationLeave();groundChassisLeave();campaignSceneGeometryLeave();
 const g=game=freshGame(),p=g.p;Object.assign(g,{sector:level,t:0,sectorTime:0,target:999,waveDelay:9999,mission:{type:'purge',done:0,required:0,caches:[]},rewardDamage:0,rewardDamageKnown:true,rewardTimeKnown:true});
 mapSize=48;mapCells=Array.from({length:mapSize},(_,z)=>Array.from({length:mapSize},(_,x)=>x===0||z===0||x===mapSize-1||z===mapSize-1?1:0));
 heightCells=new Float32Array(mapSize*mapSize);deckCells=new Float32Array(mapSize*mapSize);stairStages=[];bridgeSpecs=[];skyDeckSpecs=[];balconySpecs=[];gallerySpecs=[];skyFeatureSpecs=[];midlevelSpecs=[];landmarkSpecs=[];tacticalRiseSpecs=[];worldMapBoss=true;sectorStyle=14;resetWorldSolids();navField=null;navClock=0;
 Object.assign(p,{x:32.5,z:24.5,feetY:0,grounded:true,vy:0,flying:false,shield:risk?0:1e6,weapon:gun,crit:risk?p.crit:0});
 const isBoss=type==='boss';const e=spawnEnemy(type,isBoss,elite,{silent:true,place:{x:24.5,z:24.5,feetY:0}});if(!e)throw Error('spawn '+type);
 const startHP=e.maxhp,startArmor=e.maxProtection,baseDamage=e.damage,w=combatWeapon(gun),startShots=p.shots;
 let checks=0,aimed=0,steps=0,dead=false,previousDamage=0,heals=0,shields=0;const check=(v,m)=>{checks++;if(!v)throw Error(level+'/'+style+'/'+type+' '+m);};
 const dt=1/30,limit=risk?120:isBoss?180:45;
 // No artificial damage or firing-rate override; real aim and game update.
 input.keys={};input.mx=0;input.mz=0;input.fire=true;input.sprint=false;
 for(let i=0;i<limit/dt&&!e.dead&&g.state==='playing';i++){
  const dx=e.x-p.x,dz=e.z-p.z;p.yaw=Math.atan2(dx,dz);p.pitch=Math.atan2(e.feetY+enemyBodyHeight(e)*.42-p.feetY-1.47,Math.hypot(dx,dz));
  if(moving){const radius=Math.hypot(dx,dz);input.mx=.9;input.mz=radius<7?-.75:radius>12?.55:0;}
  const ray=tacticalAimSample(p);if(ray?.hit?.enemy===e)aimed++;
  if(risk&&i%15===0){if(p.hp<p.maxhp*.7&&p.energy>=50){if(useAbility('heal'))heals++;}else if(p.hp<p.maxhp*.85&&p.energy>=50&&!p.shield&&!p.abilityCooldowns?.shield){useAbility('shield');shields++;}}
  update(dt);steps++;
  check(Number.isFinite(e.hp)&&Number.isFinite(e.protection)&&Number.isFinite(p.heat),'finite combat');
  check(e.economyScale===1&&e.maxhp===startHP&&e.maxProtection===startArmor,'unchanged calibrated maximum');
  if(risk){check(Number.isFinite(p.hp)&&p.hp>=0&&p.hp<=p.maxhp+1e-5,'valid health');check(Number.isFinite(g.rewardDamage)&&g.rewardDamage>=previousDamage,'monotonic damage');previousDamage=g.rewardDamage;}else check(g.state==='playing'&&g.rewardDamage===0,'isolated shield blocks damage');
 }
 input.fire=false;input.mx=0;input.mz=0;dead=e.dead;
 check(p.shots>startShots,'actual shots');check(aimed>0,'actual target ray');
 return {level,style,type,elite,gun,dead,moving:!!moving,playerAlive:p.hp>0,playerHp:p.hp,maxHp:p.maxhp,rewardDamage:g.rewardDamage,heals,shields,elapsed:steps*dt,shots:p.shots-startShots,aimed,steps,checks,hp:startHP,protection:startArmor,baseDamage,remaining:e.hp,finalDamage:e.damage,damagePerTrigger:w.damage*p.damage,pen:w.penetration,modelOrdinary:loadout.ordinaryTTK,modelElite:loadout.eliteTTK,modelBoss:loadout.bossIdealSeconds};
};
'''
def main():
 calibration=json.loads((ROOT/'description/balance/STAGE214_PHASE_B_CALIBRATION.json').read_text())
 risk=os.getenv('RISK','0')=='1';moving=os.getenv('MOVING','0')=='1'
 levels=list(map(int,os.getenv('LEVELS','1,20,40,60,80,95,100').split(',')))
 styles={'balanced_floor':2,'defensive_floor':9,'aggressive_floor':2,'jetpack_floor':0}
 with sync_playwright() as pw:
  b=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-webgl'])
  try:
   pg=b.new_page(viewport={'width':1280,'height':720});errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
   js=(ROOT/'dist/game.js').read_text();html=(ROOT/'index.html').read_text();i=js.rindex('})();');html=html.replace(js,js[:i]+HOOK+js[i:],1)
   shim='''<script>window.requestAnimationFrame=()=>0;for(const key of ['localStorage','sessionStorage']){const m=new Map();Object.defineProperty(window,key,{value:{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),clear:()=>m.clear()}});}</script>'''
   pg.set_content(html.replace('<head>','<head>'+shim,1),wait_until='load',timeout=90000)
   rows=[]
   for n in levels:
    for style,gun in styles.items():
     types=[('scout',False),('warden',True)]
     if n in [20,60,95]:types.append(('boss',False))
     for typ,elite in types:
      if os.getenv('BOSS_ONLY')=='1' and typ!='boss':continue
      spec={'level':n,'style':style,'loadout':calibration['trajectories'][style]['levels'][n-1],'gun':gun,'type':typ,'elite':elite,'risk':risk,'moving':moving}
      r=pg.evaluate('s=>fire214(s)',spec);rows.append(r);print(json.dumps(r),flush=True)
   assert not errors,errors
   print('PASS',len(rows),'scenarios',sum(x['checks'] for x in rows),'conditions',sum(x['dead'] for x in rows),'kills',flush=True)
  finally:b.close()
if __name__=='__main__':main()
