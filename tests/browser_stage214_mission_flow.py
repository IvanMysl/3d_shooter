#!/usr/bin/env python3
"""Controlled mission lifecycle. Oversized damage and controlled positioning,
not a player playthrough. Actual spawn, mission and extraction paths; storage shim."""
from pathlib import Path
import os,json
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.mission214=(n)=>{
 let seed=214500+n;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 save.campaign={schema:1,highestUnlocked:100,completedThrough:0,records:{},totalVictories:0,latestCompleted:0};save.credits=0;startGame(false,n);dc.splashUntil=0;
 const g=game,p=g.p,m=g.mission,c=stage214Config(n);let checks=0,kills=0,contacts=0,waves=0;
 const check=(v,label)=>{checks++;if(!v)throw Error('L'+n+' '+m.type+' '+label);};
 const before=save.credits;p.crit=0;p.shield=1e6;g.arenaEvent.countdown=1e8;
 const kill=e=>{check(!e.dead&&e.economyScale===1,'real scaled living actor');hurtEnemy(e,1e9,{penetration:1});check(e.dead,'kill actual damage path');kills++;};
 const clear=()=>{for(const e of [...g.enemies])if(!e.dead)kill(e);updateEnemies(.001);};
 const contact=(d,archive=false)=>{
  const kind=archive?'archive':'device';let site=null;
  for(const r of [.8,.9,1,1.05,1.1])for(let a=0;a<32&&!site;a++){
   const x=d.x+r*Math.cos(a*Math.PI/16),z=d.z+r*Math.sin(a*Math.PI/16),feetY=floorHeight(x,z),q={x,z,feetY};
   if(!collide(x,z,.23)&&!worldSolidBodyCollision(x,z,.23,feetY,PLAYER_SOLID_HEIGHT)&&missionInteractionClear(q,d,kind))site=q;
  }
  check(!!site,'physical contact '+kind+' '+d.id);Object.assign(p,site,{grounded:true,vy:0});
  if(archive){updateMission(.01);check(d.got,'archive actual contact');}
  else{for(let i=0;i<12&&!d.used;i++)updateDevices(.12);check(d.used,'device actual contact');}contacts++;
 };
 check(!g.portalReady&&!missionFinished(g),'cannot finish before spawn');
 if(m.type==='recovery')for(const id of (m.routeOrder.length?m.routeOrder:m.caches.map(d=>d.id)))contact(m.caches.find(d=>d.id===id),true);
 if(m.type==='relay')for(const id of (m.routeOrder.length?m.routeOrder:g.devices.filter(d=>d.kind==='relay').map(d=>d.id)))contact(g.devices.find(d=>d.id===id));
 if(m.type==='signal')for(const id of m.signalIds)contact(g.devices.find(d=>d.id===id));
 if(m.type==='conduit')for(const id of m.coilIds)contact(g.devices.find(d=>d.id===id));
 if(m.type==='surge')for(const id of m.surgeIds)contact(g.devices.find(d=>d.id===id));
 if(['sabotage','containment','conduit','surge'].includes(m.type))for(const d of g.nodes.filter(d=>!d.dead&&d.type!==2))damagePowerNode(d,d.hp+1);
 check(save.credits===before,'objectives no direct credits');
 if(m.type==='boss'){
  for(let i=0;i<20&&!g.bossEncounter?.initialized;i++){g.waveDelay=0;spawnWave(.1);}
  check(g.bossEncounter?.initialized,'initial encounter');check(!missionFinished(g),'boss alive blocks portal');
  for(let i=0;i<3;i++){g.bossEncounter.timer=0;spawnWave(.05);}
  waves=g.bossEncounter.reinforcements;check(g.enemies.every(e=>e.economyScale===1),'all waves scaled');
  const commanders=g.enemies.filter(e=>!e.dead&&(e.bossCoreGuard||e.boss&&!e.legacyBoss));
  for(const e of commanders){kill(e);if(bossEncounterCommandersAlive(g))check(!g.portalReady,'surviving commander blocks portal');}
  check(!bossEncounterCommandersAlive(g)&&g.bossEncounter.stopped,'commander wave stop');
  const prev=g.bossEncounter.reinforcements;spawnWave(20);check(g.bossEncounter.reinforcements===prev,'no extra surface waves');clear();
 }else{
  for(let i=0;i<g.target*5&&g.spawned<g.target;i++){g.waveDelay=0;spawnWave(.1);clear();}
  check(g.spawned===g.target,'all required waves materialized');
  if(['holdout','containment'].includes(m.type)){check(!g.portalReady,'timer still blocks');updateMission(.05);updateMission(m.surviveRemaining+.1);}
 }
 updateMission(.001);check(missionFinished(g)&&g.portalReady,'actual mission opens portal');check(save.credits===before,'no premature credits');
 let site=null;for(const r of [0,.25,.5,.75,1])for(let a=0;a<16&&!site;a++){
   const x=portal.x+r*Math.cos(a*Math.PI/8),z=portal.z+r*Math.sin(a*Math.PI/8),feetY=floorHeight(x,z),q={x,z,feetY};
   if(!collide(x,z,.23)&&!worldSolidBodyCollision(x,z,.23,feetY,PLAYER_SOLID_HEIGHT)&&physicalPortalContact(q))site=q;
 }
 check(!!site,'physical extraction position');Object.assign(p,site,{grounded:true,vy:0,flying:false});
 g.sectorTime=c.timeAllowance*1.5;g.rewardDamage=c.damageAllowance*1.5;
 const oldTime=g.sectorTime;update(.016);check(g.state===(n===100?'victory':'upgrade'),'actual update extracts');
 const expected=stage214Reward(c,g.rewardDamage,oldTime+.016).total;check(save.credits-before===expected,'exact settlement');check(g.rewardResult.delta===expected,'result delta');check(save.campaign.records[n].rewardLedger.credited===expected,'ledger committed');
 return {n,kind:m.type,kills,contacts,waves,checks,reward:expected};
};
'''
def main():
 with sync_playwright() as pw:
  b=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-webgl'])
  try:
   pg=b.new_page(viewport={'width':1280,'height':720});errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
   js=(ROOT/'dist/game.js').read_text();html=(ROOT/'index.html').read_text();i=js.rindex('})();');html=html.replace(js,js[:i]+HOOK+js[i:],1)
   shim='''<script>window.requestAnimationFrame=()=>0;for(const key of ['localStorage','sessionStorage']){const m=new Map();Object.defineProperty(window,key,{value:{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),clear:()=>m.clear()}});}</script>'''
   pg.set_content(html.replace('<head>','<head>'+shim,1),wait_until='load',timeout=90000)
   rows=[]
   for n in map(int,os.getenv('LEVELS','1,2,3,4,11,12,13,14,16,17,5,20,40,60,80,95,100').split(',')):
    row=pg.evaluate('n=>mission214(n)',n);rows.append(row);print(json.dumps(row),flush=True)
   assert not errors,errors
   print('PASS',len(rows),'levels',sum(x['checks'] for x in rows),'conditions',sum(x['kills'] for x in rows),'actual kills',flush=True)
  finally:b.close()
if __name__=='__main__':main()
