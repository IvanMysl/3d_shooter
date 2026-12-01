#!/usr/bin/env python3
"""Game UI, actual export Blob and browser file-input import; storage shim, no RTC.
Manual frame timing measures simulated time, not real FPS or wall-clock speed."""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.backup214={
 checks:0,check(v,label){this.checks++;if(!v)throw Error(label);},
 clear(){game=null;saveConflict=false;storageAvailable=true;save.checkpoint=null;save.credits=0;save.campaign={schema:1,highestUnlocked:100,completedThrough:0,records:{},totalVictories:0,latestCompleted:0};persist();},
 timing(){
  this.clear();startGame(false,3);dc.splashUntil=0;const g=game,p=g.p;g.waveDelay=1e8;g.arenaEvent.countdown=1e8;
  const check=(v,m)=>this.check(v,m),near=(a,b)=>Math.abs(a-b)<1e-6;
  let t=g.sectorTime;for(let i=0;i<5;i++)frame(lastFrame+1000/60);check(near(g.sectorTime-t,5/60),'60Hz elapsed simulation');
  t=g.sectorTime;save.settings.fpsLimit=30;for(let i=0;i<5;i++)frame(lastFrame+1000/60);check(near(g.sectorTime-t,5/60),'render limit independent of simulation');
  t=g.sectorTime;frame(lastFrame+100);check(near(g.sectorTime-t,.035),'slow frame clamp documented');
  t=g.sectorTime;openSectorMap();for(let i=0;i<5;i++)frame(lastFrame+16);check(g.sectorTime===t,'map freezes reward time');closeSectorMap();
  toggleArsenal();for(let i=0;i<5;i++)frame(lastFrame+16);check(g.sectorTime===t,'arsenal freezes reward time');closeArsenal();
  p.shield=0;p.iframes=0;const hp=p.hp,damage=g.rewardDamage;damagePlayer(20);check(g.rewardDamage>damage&&p.hp<hp,'actual weighted damage');const d=g.rewardDamage;p.energy=p.maxEnergy;useAbility('heal');check(p.hp>hp-20&&g.rewardDamage===d,'repair does not reset damage');
  p.shield=4;p.iframes=0;damagePlayer(100);check(g.rewardDamage===d,'sphere does not count');p.shield=0;
  pause();check(!!$('campaignRewardEstimate')&&$('campaignRewardEstimate').textContent.includes('Доплата'),'pause displays estimate');t=g.sectorTime;for(let i=0;i<5;i++)frame(lastFrame+100);check(g.sectorTime===t,'pause freezes reward time');check(unpauseGame(),'resume from pause');
  saveRun();startGame(true);check(near(game.sectorTime,t)&&near(game.rewardDamage,d),'resume evidence exact');
  showCampaignMap();check($('campaignStageDetail').textContent.includes('Без штрафа за урон'),'map threshold brief');document.querySelector('[data-stage="3"]').click();check($('campaignStageDetail').textContent.includes('30')&&$('campaignStageDetail').textContent.includes('140 с'),'individual thresholds shown');
  this.clear();startGame(false,1);pause();const f={...JSON.parse(localStorage.getItem(SAVE_KEY)),_savedAt:lastSavedAt+1000};localStorage.setItem(SAVE_KEY,JSON.stringify(f));check(!unpauseGame()&&game.state==='paused'&&saveConflict,'foreign write blocks unpause');saveConflict=false;lastSavedAt=f._savedAt;$('saveConflictBanner')?.remove();
  return this.checks;
 },
 async prepare(){
  this.clear();startGame(false,1);const c=stage214Config(1);game.rewardDamage=c.damageAllowance*2;game.sectorTime=c.timeAllowance*2;game.portalReady=true;portalNext();
  this.check(save.credits>0&&save.credits<c.maxCredits&&game.state==='upgrade','partial reward');
  let blob=null;const real=URL.createObjectURL,click=HTMLAnchorElement.prototype.click;
  URL.createObjectURL=b=>{blob=b;return 'blob:controlled-export';};HTMLAnchorElement.prototype.click=function(){if(!this.download)click.call(this);};
  try{document.querySelector('[data-export-save]').click();}finally{URL.createObjectURL=real;HTMLAnchorElement.prototype.click=click;}
  this.check(blob instanceof Blob&&blob.type==='application/json','actual export blob');
  const backup=JSON.parse(await blob.text());this.check(backup.saved.credits===save.credits&&backup.saved.checkpoint.state==='upgrade','backup saved result');this.check(backup.saved.campaign.records[1].rewardLedger.credited===save.credits,'backup ledger');
  restoreInput.id='qa214Import';this.clear();menu();return backup;
 },
 afterImport(expected){
  this.check(save.credits===expected&&save.campaign.records[1].rewardLedger.credited===expected,'import retained credited record');
  this.check(save.checkpoint.state==='upgrade'&&save.checkpoint.live.rewardResult.delta===expected,'import retained result');startGame(true);this.check(save.credits===expected&&game.state==='upgrade','restore no duplicate');
  startGame(false,1);game.portalReady=true;portalNext();const max=stage214Config(1).maxCredits;this.check(save.credits===max&&game.rewardResult.delta===max-expected,'post import pays delta only');
  return this.checks;
 },
 isolation(){
  menu();const normal=save,blob=localStorage.getItem(SAVE_KEY),balance=save.credits;
  developerEnter();startGame(false,1);game.portalReady=true;portalNext();this.check(devMode&&save!==normal&&localStorage.getItem(SAVE_KEY)===blob,'developer reward isolated');developerLeave();this.check(save===normal&&save.credits===balance,'normal wallet restored');
  const roster=[{id:0,peerId:'host-test',nick:'HOST',team:0,host:true},{id:1,peerId:'guest-test',nick:'GUEST',team:1,host:false}],settings=mpSettings({mapId:'sector-100',mode:'ffa',equipment:'equal',weapon:0,scoreLimit:50,timeLimitSec:900});
  mpRoom={code:'TEST214',host:true,hostPeer:'host-test',players:roster,settings};mpWire={peerId:'host-test'};
  this.check(mpMatchOpen('stage214-test',roster,settings),'controlled PvP host opens');const cp=save.checkpoint;game.portalReady=true;portalNext();gameOver();this.check(game.state==='playing'&&save.credits===balance&&save.checkpoint===cp&&!saveRun(),'PvP cannot settle or clear campaign');
  this.check(localStorage.getItem(SAVE_KEY)===blob,'PvP journal unchanged');return this.checks;
 }
};
'''
def main():
 with sync_playwright() as pw:
  b=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-webgl'])
  try:
   for mobile in [False,True]:
    pg=b.new_page(viewport={'width':820 if mobile else 1280,'height':360 if mobile else 720},is_mobile=mobile,has_touch=mobile);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('dialog',lambda d:d.accept())
    js=(ROOT/'dist/game.js').read_text();html=(ROOT/'index.html').read_text();i=js.rindex('})();');html=html.replace(js,js[:i]+HOOK+js[i:],1)
    shim='''<script>window.requestAnimationFrame=()=>0;for(const key of ['localStorage','sessionStorage']){const m=new Map();Object.defineProperty(window,key,{value:{getItem:k=>m.get(k)??null,setItem:(k,v)=>{if(window.storageFail&&key==='localStorage'&&k==='neonrift3d-save-protected-v1')throw Error('test failure');m.set(k,String(v))},removeItem:k=>m.delete(k),clear:()=>m.clear()}});}</script>'''
    pg.set_content(html.replace('<head>','<head>'+shim,1),wait_until='load',timeout=90000)
    print('timing',mobile,pg.evaluate('backup214.timing()'),flush=True)
    data=pg.evaluate('backup214.prepare()');expected=data['saved']['credits']
    pg.locator('#qa214Import').set_input_files({'name':'backup.json','mimeType':'application/json','buffer':json.dumps(data).encode()});pg.wait_for_function("document.getElementById('campaignStageDetail')!==null",timeout=10000)
    print('import',mobile,pg.evaluate('x=>backup214.afterImport(x)',expected),flush=True)
    print('isolation',mobile,pg.evaluate('backup214.isolation()'),flush=True);assert not errors,errors;pg.close()
  finally:b.close()
if __name__=='__main__':main()
