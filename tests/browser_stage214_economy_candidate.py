#!/usr/bin/env python3
"""Real JS runtime, deterministic controlled scenarios, NOT human playthroughs."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, os
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.e214={
 init(){save.campaign.highestUnlocked=100;},
 test(n){let seed=214000+n;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 startGame(false,n);dc.splashUntil=0;const g=game,c=stage214Config(n);let checks=0;const check=(x,msg)=>{checks++;if(!x)throw Error(n+': '+msg);};const near=(a,b)=>Math.abs(a-b)<1e-6*Math.max(1,Math.abs(b));
 check(g.rewardDamage===0&&g.rewardDamageKnown===true,'fresh damage');const before=save.credits;g.p.iframes=0;g.p.shield=1;damagePlayer(10);check(g.rewardDamage===0,'sphere');g.p.shield=0;g.p.hp=100;g.p.maxhp=100;g.p.armor=50;g.p.armorTier=0;g.p.bodyArmor=100;g.p.bodyArmorReduction=.5;g.p.bodyArmorWear=1.5;
 damagePlayer(10);check(near(g.rewardDamage,1.4+7.2*.45+1.4*.30),'real weighted damage');const d=g.rewardDamage;damagePlayer(10);check(g.rewardDamage===d,'iframes');g.p.hp=100;check(g.rewardDamage===d,'heal not reset');g.sectorTime=c.timeAllowance+1;saveRun();check(save.checkpoint.live.rewardDamage===d,'checkpoint evidence');startGame(true);check(near(game.rewardDamage,d)&&game.sectorTime===c.timeAllowance+1,'resume evidence');
 // Actual initial boss spawn; compare to the Phase B source profile separately in Python.
 game.waveDelay=0;spawnWave(.05);const actors=game.enemies.map(e=>({type:e.type,boss:!!e.boss,megaBoss:!!e.megaBoss,megaMinion:!!e.megaMinion,hp:e.maxhp,damage:e.damage,protection:e.maxProtection}));
 check(game.enemies.every(e=>e.economyScale===1),'scaled once');
 game.rewardDamage=c.damageAllowance;game.sectorTime=c.timeAllowance;game.portalReady=true;portalNext();check(save.credits-before===c.maxCredits,'perfect settlement');check(save.campaign.records[n].rewardLedger.credited===c.maxCredits,'ledger');check(save.campaign.records[n].wins===1,'win count');check(game.state===(n===100?'victory':'upgrade'),'result state');check($('panel').textContent.includes('КРЕДИТЫ: +'),'screen');check(!document.querySelector('[data-pick]'),'no perk');const balance=save.credits;
 if(n!==100){check(save.checkpoint.state==='upgrade'&&save.checkpoint.live.rewardResult.delta===c.maxCredits,'atomic checkpoint');check(JSON.parse(localStorage.getItem(SAVE_KEY)).credits===balance,'disk credits');startGame(true);check(save.credits===balance&&game.rewardResult.delta===c.maxCredits,'resume no duplicate');check(game.state==='upgrade','resume result');}
 else check(save.checkpoint===null,'final checkpoint cleared');
 startGame(false,n);game.rewardDamage=0;game.sectorTime=0;game.portalReady=true;portalNext();check(save.credits===balance,'replay no farm');check(save.campaign.records[n].rewardLedger.credited===c.maxCredits,'cap');
 return {n,checks,actors};},
 extras(){let checks=0;const check=(x,msg)=>{checks++;if(!x)throw Error(msg)};save.campaign={schema:1,completedThrough:0,highestUnlocked:100,records:{},totalVictories:0,latestCompleted:0};save.credits=0;
 startGame(false,1);let g=game,c=stage214Config(1);g.spawned=g.target;g.enemies=[];g.score=1e9;g.kills=1e8;gameOver();const aid=save.credits;check(aid<=Math.floor(c.maxCredits*.12)&&aid>0,'bounded defeat');startGame(false,1);game.spawned=game.target;game.enemies=[];game.score=1e9;gameOver();check(save.credits===aid,'repeated defeat no farm');startGame(false,1);game.portalReady=true;portalNext();check(save.credits===c.maxCredits,'aid included');
 startGame(false,2);g=game;g.p.damage=1.18;g.upgrades={damage:1};g.sectorTime=12;saveRun();delete save.checkpoint.rewardSchema;delete save.checkpoint.live.rewardDamage;delete save.checkpoint.live.rewardDamageKnown;persist();startGame(true);check(game.rewardDamageKnown===false&&game.legacyEconomyEncounter,'legacy encounter');check(game.upgrades.damage===1&&game.p.damage===1.18,'legacy perk preserved');c=stage214Config(2);const pre=save.credits;game.portalReady=true;portalNext();check(game.rewardResult.breakdown.damageBonus===0&&save.credits-pre===Math.floor(c.maxCredits*.5)+c.maxCredits-Math.floor(c.maxCredits*.5)-Math.floor(c.maxCredits*.3),'legacy no invented damage');$('winNext').click();check(game.sector===3&&game.rewardDamageKnown&&game.rewardDamage===0&&!game.legacyEconomyEncounter,'fresh next sector');check(game.upgrades.damage===1,'legacy earned perk preserved');
 return checks;}
};'''
def main():
 profiles=json.loads((ROOT/'description/balance/STAGE214_ACTUAL_LEVEL_PROFILES.json').read_text())
 cfg=json.loads((ROOT/'description/balance/STAGE214_PHASE_B_CALIBRATION.json').read_text())['configs']
 with sync_playwright() as pw:
  b=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium' if Path('/usr/bin/chromium').exists() else None,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-webgl'])
  try:
   ctx=b.new_context(viewport={'width':1280,'height':720});pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
   js=(ROOT/'dist/game.js').read_text();html=(ROOT/'index.html').read_text();i=js.rindex('})();');html=html.replace(js,js[:i]+HOOK+js[i:],1).replace('<head>','<head><script>window.requestAnimationFrame=()=>0;</script>',1)
   # This environment blocks navigation; use a controlled Storage implementation
   # to exercise JSON commits and restoration, not browser storage durability.
   html=html.replace('<head>','<head><script>for(const key of ["localStorage","sessionStorage"]){const m=new Map();Object.defineProperty(window,key,{value:{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),clear:()=>m.clear()}});}</script>',1)
   pg.set_content(html,wait_until='load',timeout=90000);pg.evaluate('e214.init()');checks=0
   for n in map(int,os.environ.get('LEVELS','1,2,3,4,5,20,40,60,80,95,100').split(',')):
    result=pg.evaluate('n=>e214.test(n)',n);checks+=result['checks'];c=cfg[n-1]
    if n%5==0:
     a=[a for a in result['actors'] if a['boss']];p=[a for a in profiles[n-1]['initialEnemies'] if a['boss']];assert len(a)==len(p),(n,a,p)
     for x,y in zip(a,p):
      for k,mul in [('hp','bossHP'),('damage','bossDamage'),('protection','bossHP')]:assert abs(x[k]-y[k]*c[mul])<1e-5*max(1,y[k]),(n,k,x,y,c)
     checks+=3*len(a)
    print(n,result['checks'],'PASS',flush=True)
   checks+=pg.evaluate('e214.extras()');assert not errors,errors
   print(f'PASS {checks} runtime conditions; no pageerror',flush=True)
  finally:b.close()
if __name__=='__main__':main()
