#!/usr/bin/env python3
"""Real game test: sector100 streamed-out live guards block victory and return."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.__guard171=function(){
 startGame(false,1);enterSector(100);const g=game;
 g.waveDelay=0;spawnWave(.016);
 const all=g.enemies.length;
 for(const e of g.enemies)e.dead=true;
 const state=g.finalGuardState;
 const post=state.posts.find(post=>post.status==='pending'&&finalPostPlace(post));
 if(!post)return {error:'no physically valid post'};
 const oldId=900001;
 post.status='pending';post.snapshot={id:oldId,hp:27,protection:0,attack:1.1,elite:false,stun:0,guardAwake:true};
 const notOriginal=state.posts.filter(p=>p.status==='pending'&&!p.snapshot).length;
 const pending=bossEncounterPendingSurvivors(g);
 const before=missionFinished(g);
 updateHud(true);
 const guide=document.getElementById('navSignal').textContent;
 const sectorHUD=document.getElementById('killText').textContent;
 g.p.x=post.x;g.p.z=post.z;g.p.feetY=post.y;
 state.postClock=0;spawnWave(.5);
 const reactivated=g.enemies.find(e=>!e.dead&&e.guardPostId===post.postId);
 const loaded={status:post.status,actor:post.actorId,
  restored:!!reactivated,sameId:reactivated?.id===oldId,
  hp:reactivated?.hp};
 const remaining=missionFinished(g);
 if(reactivated){reactivated.dead=true;awardKill(reactivated);}
 const after=bossEncounterPendingSurvivors(g);
 const win=maybeFinishMission(g);
 return {all,notOriginal,pending,before,guide,sectorHUD,loaded,
  remaining,after,win,ready:g.portalReady,postStatus:post.status};
};
window.__guard171OldSave=function(){
 startGame(false,1);enterSector(100);const g=game;
 g.waveDelay=0;spawnWave(.016);
 for(const e of g.enemies)e.dead=true;
 const post=g.finalGuardState.posts[0];
 post.status='pending';post.snapshot={id:900005,hp:13,protection:0,attack:.5,elite:false,stun:0,guardAwake:true};
 g.portalReady=true;saveRun();
 // Emulate a true Stage170 checkpoint: the field did not exist then.
 delete save.checkpoint.live.bossEncounter;
 startGame(true);
 return {portal:game.portalReady,pending:bossEncounterPendingSurvivors(game),
  complete:missionFinished(game),initialized:game.bossEncounter?.initialized,
  stopped:game.bossEncounter?.stopped,sector:game.sector};
};
'''
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
 try:
  src=(ROOT/'dist/game.js').read_text(encoding='utf-8');h=(ROOT/'index.html').read_text(encoding='utf-8')
  injected=src[:src.rindex('})();')]+HOOK+src[src.rindex('})();'):]
  assert h.count(src)==1
  h=h.replace(src,injected,1)
  total=0
  for mobile in (False,True):
   ctx=b.new_context(viewport={'width':820 if mobile else 1300,'height':360 if mobile else 740},is_mobile=mobile,has_touch=mobile)
   try:
    page=ctx.new_page();err=[];page.on('pageerror',lambda e:err.append(str(e)))
    page.set_content(h,wait_until='load',timeout=90000)
    d=page.evaluate('window.__guard171()')
    assert not d.get('error'),d
    assert d['all']>=19 and d['notOriginal']>0 and d['pending']==1 and d['before'] is False,d
    assert d['loaded']['restored'] and d['loaded']['sameId'] and d['loaded']['hp']==27 and d['loaded']['status']=='live',d
    assert d['remaining'] is False and d['after']==0 and d['postStatus']=='cleared',d
    assert d['ready'] and 'ОСТАЛАСЬ ОХРАНА' in d['guide'] and 'ВРАГИ' in d['sectorHUD'],d
    assert not err,err
    old=page.evaluate('window.__guard171OldSave()')
    assert old=={'portal':False,'pending':1,'complete':False,'initialized':True,'stopped':True,'sector':100},old
    total+=20
    print('Stage171 streamed guard', 'mobile' if mobile else 'desktop', '20 PASS',flush=True)
   finally:ctx.close()
  print('Stage171 streamed guard total',total,'PASS')
 finally:b.close()
