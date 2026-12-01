#!/usr/bin/env python3
"""Profile actual campaign geometry and spawn configuration in Chromium Canvas.
Grid distances are approximate, not physical path proofs or human playthroughs.
"""
import json, os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.stage214Profile=(n)=>{
 let seed=(214000+n)>>>0;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 save.campaign.highestUnlocked=100;startGame(false,n);dc.splashUntil=0;
 const g=game,m=g.mission,sz=mapSize;
 const q=[Math.floor(g.p.z)*sz+Math.floor(g.p.x)],dist=new Int32Array(sz*sz);dist.fill(-1);dist[q[0]]=0;
 for(let i=0;i<q.length;i++){const k=q[i],x=k%sz,z=(k/sz)|0;
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const X=x+dx,Z=z+dz,j=Z*sz+X;
   if(X>=0&&Z>=0&&X<sz&&Z<sz&&mapCells[Z][X]===0&&dist[j]<0){dist[j]=dist[k]+1;q.push(j);}}}
 const ds=o=>dist[Math.floor(o.z)*sz+Math.floor(o.x)];
 const pool=stage163EnemyPool(n),count={};for(const type of pool)count[type]=(count[type]||0)+1;
 const profile={level:n,arch:sectorArchitecture,size:sz,ceiling:ceilingHeight(),walkCells:q.length,openCells:mapCells.flat().filter(c=>c===0).length,rooms:mapRooms.length,deckCells:Array.from(deckCells).filter(h=>h>0).length,portalCellDistance:ds(portal),meanCellDistance:q.reduce((s,k)=>s+dist[k],0)/q.length,farCellDistance:Math.max(...q.map(k=>dist[k])),target:g.target,mission:m.type,required:m.required,holdSeconds:m.surviveRemaining||0,coils:m.coilsRequired||0,signals:m.signalRequired||0,surge:m.surgeRequired||0,nodes:m.nodesRequired||0,pool:count,initialEnemies:[],guardPosts:0,types:{}};
 const actor=e=>({type:e.type,hp:e.maxhp,damage:e.damage,protection:e.maxProtection||0,rating:e.protectionRating||0,elite:!!e.elite,boss:!!e.boss,megaBoss:!!e.megaBoss,megaMinion:!!e.megaMinion,guard:!!e.bossCoreGuard,air:!!e.airborne});
 for(const [type,prop] of Object.entries(enemies))profile.types[type]={hp:prop.hp*(1+(n-1)*.055),damage:prop.damage*campaignEnemyDamageMultiplier(type,n),inPool:!!count[type],weight:count[type]||0,air:!!prop.airborne||['drone','skyhunter','skyguard','stormray'].includes(type)};
 if(n%5===0){g.waveDelay=0;spawnWave(.05);profile.initialEnemies=g.enemies.map(actor);profile.guardPosts=g.finalGuardState?.posts?.length||0;profile.bossEncounter=g.bossEncounter?{initialHeavy:g.bossEncounter.initialHeavy,initialGuards:g.bossEncounter.initialGuards}:null;}
 return profile;
};
'''
with sync_playwright() as pw:
 b=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-webgl'])
 try:
  page=b.new_page(viewport={'width':1280,'height':720});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  js=(ROOT/'dist/game.js').read_text();html=(ROOT/'index.html').read_text();i=js.rindex('})();');html=html.replace(js,js[:i]+HOOK+js[i:],1).replace('<head>','<head><script>window.requestAnimationFrame=()=>0;</script>',1)
  page.set_content(html,wait_until='load',timeout=90000)
  out=[]
  for n in range(1,101):
   r=page.evaluate('n=>stage214Profile(n)',n);assert r['level']==n and r['walkCells']>0 and len(r['types'])==31 and r['portalCellDistance']>=0,r
   if n%5==0: assert sum(e['boss'] for e in r['initialEnemies'])==(3 if n==100 else 1),r
   out.append(r)
   if n%10==0:print(f'Profile {n}/100',flush=True)
  assert not errors,errors
  dest=ROOT/'description/balance/STAGE214_ACTUAL_LEVEL_PROFILES.json';dest.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
  print(f'PASS {len(out)} maps, {sum(len(r["types"]) for r in out)} species/level pairs; {sum(len(r["initialEnemies"]) for r in out)} actual initial boss actors; {dest.name}',flush=True)
 finally:b.close()
