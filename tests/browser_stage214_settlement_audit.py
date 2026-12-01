#!/usr/bin/env python3
"""Controlled browser runtime audit; Storage shim, not real disk durability."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.audit214=()=>{
 let checks=0; const check=(x,m)=>{checks++;if(!x)throw Error(m);};
 const disk=()=>JSON.parse(localStorage.getItem(SAVE_KEY));
 const clear=()=>{game=null;saveConflict=false;storageAvailable=true;save.checkpoint=null;save.credits=0;save.campaign={schema:1,highestUnlocked:100,completedThrough:0,records:{},totalVictories:0,latestCompleted:0};persist();};
 clear();startGame(false,1);let g=game,c=stage214Config(1);
 portalNext();check(game.state==='playing'&&save.credits===0,'portal must be ready');
 g.rewardDamage=c.damageAllowance*2;g.sectorTime=c.timeAllowance*2;g.portalReady=true;portalNext();let b=stage214Reward(c,c.damageAllowance*2,c.timeAllowance*2);check(save.credits===b.total&&game.rewardResult.delta===b.total,'partial win');
 check(disk().credits===b.total&&disk().checkpoint.live.rewardResult.delta===b.total,'atomic reward');portalNext();check(save.credits===b.total,'double portal');
 startGame(true);check(game.rewardResult.delta===b.total&&save.credits===b.total,'resume result');
 startGame(false,1);game.rewardDamage=3*c.damageAllowance;game.sectorTime=3*c.timeAllowance;game.portalReady=true;portalNext();check(save.credits===b.total&&game.rewardResult.delta===0,'worse replay');
 startGame(false,1);game.portalReady=true;portalNext();check(save.credits===c.maxCredits&&game.rewardResult.delta===c.maxCredits-b.total,'better replay only difference');
 clear();startGame(false,2);c=stage214Config(2);saveRun();let ck=JSON.parse(JSON.stringify(save.checkpoint));delete ck.live.rewardDamage;delete ck.live.sectorTime;save.checkpoint=ck;startGame(true);check(!game.rewardDamageKnown&&!game.rewardTimeKnown,'missing evidence');game.portalReady=true;portalNext();check(save.credits===Math.floor(c.maxCredits*.5),'missing evidence floor only');
 startGame(false,2);saveRun();ck=JSON.parse(JSON.stringify(save.checkpoint));ck.live.rewardDamage=-3;ck.live.sectorTime='bad';save.checkpoint=ck;startGame(true);check(!game.rewardDamageKnown&&!game.rewardTimeKnown&&game.rewardDamage===0&&game.sectorTime===0,'malformed evidence');
 clear();startGame(false,3);c=stage214Config(3);saveRun();ck=JSON.parse(JSON.stringify(save.checkpoint));delete ck.rewardSchema;delete ck.live.rewardDamage;ck.live.sectorTime=10;save.checkpoint=ck;startGame(true);check(!game.rewardDamageKnown&&game.rewardTimeKnown,'legacy known time');game.portalReady=true;portalNext();check(game.rewardResult.breakdown.timeBonus===c.maxCredits-Math.floor(c.maxCredits*.5)-Math.floor(c.maxCredits*.3)&&game.rewardResult.breakdown.damageBonus===0,'legacy time only');
 clear();startGame(false,4);c=stage214Config(4);saveRun();ck=JSON.parse(JSON.stringify(save.checkpoint));ck.version=2;delete ck.rewardSchema;delete ck.live;save.checkpoint=ck;startGame(true);check(!game.rewardDamageKnown&&!game.rewardTimeKnown,'v2 evidence unknown');game.portalReady=true;portalNext();check(save.credits===Math.floor(c.maxCredits*.5),'v2 floor');
 clear();startGame(false,5);c=stage214Config(5);saveRun();const pre=disk();window.storageFail=true;game.portalReady=true;portalNext();check(game.state==='upgrade'&&save.credits===c.maxCredits,'failed write retained in memory');check(disk().credits===pre.credits&&disk().checkpoint.state===pre.checkpoint.state,'failed write not partly committed');check($('panel').textContent.includes('Сохранение недоступно'),'failure label');window.storageFail=false;check(saveRun(),'retry write');check(disk().credits===c.maxCredits&&disk().checkpoint.state==='upgrade','retry atomic');startGame(true);check(save.credits===c.maxCredits,'no duplicate after retry');
 clear();startGame(false,1);g=game;c=stage214Config(1);g.spawned=g.target;g.enemies=[];window.storageFail=true;gameOver();check($('panel').textContent.includes('Сохранение недоступно')&&!!document.querySelector('[data-export-save]'),'defeat failure export');window.storageFail=false;check(persist(),'retry defeat');check(disk().credits===save.credits&&disk().checkpoint===null,'defeat retry atomic');
 clear();startGame(false,1);g=game;const foreign={...disk(),_savedAt:lastSavedAt+1000,credits:333};localStorage.setItem(SAVE_KEY,JSON.stringify(foreign));const oldCheckpoint=save.checkpoint,oldRuns=save.runs;check(startGame(false,2)===false&&save.checkpoint.sector===oldCheckpoint.sector&&save.checkpoint.live.rewardDamage===oldCheckpoint.live.rewardDamage&&save.runs===oldRuns,'late conflict preserves previous encounter');check(!persist()&&saveConflict,'stale tab rejected');check(startGame(false,2)===false&&game===g,'stale start blocked');check(!developerCanAfford(0),'stale purchase blocked');check(disk().credits===333,'foreign save intact');
 saveConflict=false;lastSavedAt=foreign._savedAt;$('saveConflictBanner')?.remove();clear();startGame(false,1);game.preview=true;game.portalReady=true;portalNext();check(save.credits===0&&game.state==='playing','preview no payout');game.preview=false;
 // Gold point pickups exercise actual pickup loop; no permanent credit gain.
 const p=game.p;game.loot=[{x:p.x,z:p.z,feetY:p.feetY,type:'credits',life:10}];const score=game.score;updateBullets(.01);check(game.score>score&&save.credits===0,'gold pickup score only');
 // Actual UI purchases between two levels; no arbitrary mutation of ranks.
 clear();save.credits=100000;save.perms=Array(12).fill(0);save.bodyArmor={owned:{},equipped:-1,flightMods:{}};save.jetpacks={owned:[false,false,false],equipped:-1};normalizeLoadoutSave();persist();
 startGame(false,19);game.p.hp=75;game.portalReady=true;portalNext();const won=save.credits,oldHP=game.p.maxhp,oldLevel=save.perms[0],price=permPrice(0);
 $('winHangar').click();check(!game&&save.checkpoint.state==='upgrade','hangar retains results');document.querySelector('[data-up="0"]').click();check(save.credits===won-price&&save.perms[0]===oldLevel+1,'actual general purchase');
 const suitPrice=BODY_ARMOR_CATALOG[0].price;document.querySelector('[data-buy-armor="0"]').click();check(save.credits===won-price-suitPrice&&save.bodyArmor.equipped===0,'actual suit purchase');const afterBuy=save.credits;
 startGame(true);check(game.state==='upgrade'&&save.credits===afterBuy&&game.p.maxhp>oldHP&&game.p.bodyArmorType===0,'purchases applied on result resume');$('winNext').click();check(game.sector===20&&game.rewardDamage===0&&game.rewardTimeKnown&&game.rewardDamageKnown,'new level evidence reset');check(save.credits===afterBuy,'no duplicate after buying');
 const maxHp=game.p.maxhp;saveRun();startGame(true);check(game.p.maxhp===maxHp&&save.credits===afterBuy,'no double permanent upgrade after resume');
 clear();startGame(false,1);game.rewardDamageKnown=false;game.rewardTimeKnown=false;saveRun();startGame(true);check(!game.rewardDamageKnown&&!game.rewardTimeKnown,'unknown flags survive new schema');
 // Foreign write with no storage event yet: every monetary UI action must
 // check the primary journal, not just the cached conflict flag.
 function foreignWrite(){const next={...disk(),_savedAt:lastSavedAt+1000,credits:777};localStorage.setItem(SAVE_KEY,JSON.stringify(next));return next;}
 function recover(f){saveConflict=false;lastSavedAt=f._savedAt;$('saveConflictBanner')?.remove();clear();}
 clear();startGame(false,1);game.portalReady=true;portalNext();g=game;const resultCP=save.checkpoint;let f=foreignWrite();$('winNext').click();
 check(game===g&&game.state==='upgrade'&&save.checkpoint===resultCP&&game.sector===1,'late conflict blocks next before map generation');check(disk().credits===777&&saveConflict,'next foreign branch intact');recover(f);
 clear();save.credits=10000;persist();hangar();const oldRank=save.perms[0],oldMoney=save.credits;f=foreignWrite();document.querySelector('[data-up="0"]').click();
 check(save.credits===oldMoney&&save.perms[0]===oldRank&&saveConflict,'late conflict blocks purchase and rank mutation');check(disk().credits===777,'purchase foreign branch intact');recover(f);
 clear();startGame(false,1);game.portalReady=true;f=foreignWrite();portalNext();check(save.credits===0&&game.state!=='upgrade'&&!save.campaign.records[1].rewardLedger,'late conflict blocks settlement');recover(f);
 clear();startGame(false,1);const cp=save.checkpoint;game.preview=true;gameOver();check(game.state==='playing'&&save.checkpoint===cp&&save.credits===0,'preview cannot clear campaign on defeat');game.preview=false;
 // Foreign write DURING generation (controlled injection, no real second tab).
 clear();startGame(false,1);game.portalReady=true;portalNext();const savedResult=save.checkpoint;const oldEnter=enterSector;let injected=null;
 enterSector=function(n){oldEnter(n);injected=foreignWrite();};try{$('winNext').click();}finally{enterSector=oldEnter;}
 check(game===null&&save.checkpoint===savedResult&&save.checkpoint.state==='upgrade'&&saveConflict,'late transition conflict keeps won checkpoint for export');check(disk().credits===777,'mid-transition foreign branch intact');recover(injected);

 return checks;
};
'''
with sync_playwright() as pw:
 b=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium' if Path('/usr/bin/chromium').exists() else None,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-webgl'])
 try:
  for mobile in [False,True]:
   pg=b.new_page(viewport={'width':820 if mobile else 1280,'height':360 if mobile else 720},has_touch=mobile,is_mobile=mobile);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
   js=(ROOT/'dist/game.js').read_text();html=(ROOT/'index.html').read_text();i=js.rindex('})();');html=html.replace(js,js[:i]+HOOK+js[i:],1)
   shim='''<script>window.requestAnimationFrame=()=>0;for(const key of ['localStorage','sessionStorage']){const m=new Map();Object.defineProperty(window,key,{value:{getItem:k=>m.get(k)??null,setItem:(k,v)=>{if(window.storageFail&&key==='localStorage'&&k==='neonrift3d-save-protected-v1')throw Error('test failure');m.set(k,String(v))},removeItem:k=>m.delete(k),clear:()=>m.clear()}});}</script>'''
   pg.set_content(html.replace('<head>','<head>'+shim,1),wait_until='load',timeout=90000);n=pg.evaluate('audit214()');assert not errors,errors;print(f'PASS {n} conditions mobile={mobile}',flush=True);pg.close()
 finally:b.close()
