from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
hook=r'''window.__testsave=function(){
 startGame(false,1);enterSector(100);game.waveDelay=0;spawnWave(.02);
 saveRun();const current=structuredClone(save.checkpoint);
 const persisted={schema:current.mapSchema,bosses:current.live.enemies.length};
 startGame(true);
 const reloaded={bosses:game.enemies.length,mega:!!game.boss?.megaBoss,
   target:game.target,spawned:game.spawned,schema:save.checkpoint?.mapSchema};
 const migrations=[];
 for(const oldSchema of ['v31','v30','v29','v28','v27','v26','v25','v24','v23','v22','v21','v20','v19','v18']){
  save.checkpoint={...current,mapSchema:oldSchema,live:{...current.live,
   spawned:1,target:1,enemies:[{boss:true,variant:0,x:30,z:35,feetY:0,maxhp:9000,hp:4000}],
   bullets:[{x:24,y:1,z:25,life:10}]},player:{...current.player,x:35,z:36,feetY:0}};
  startGame(true);
  migrations.push({oldSchema,size:mapSize,roof:ceilingHeight(),p:[game.p.x,game.p.z],
   goal:[spawnX,spawnZ],bosses:game.enemies.length,boss:game.boss,
   spawned:game.spawned,target:game.target,checkpointSchema:save.checkpoint.mapSchema,
   waveDelay:game.waveDelay,bullets:game.bullets.length});
 }
 const migration=migrations[0];
 // Verify a new boss appears once after migration.
 game.waveDelay=0;spawnWave(.016);
 const after={total:game.enemies.length,main:game.enemies.filter(e=>e.megaBoss).length,
  aids:game.enemies.filter(e=>e.megaMinion).length};
 // Verify all three are required to open the exit.
 game.enemies=[];game.spawned=3;game.target=3;game.mission={type:'boss',required:0,done:0};
 const exit=maybeFinishMission(game);
 return {persisted,reloaded,migration,migrations,after,exit};};'''
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
 try:
  for name in ['index.html','dev.html']:
   for mobile in [False,True]:
    ctx=b.new_context(viewport={'width':800 if mobile else 1365,'height':360 if mobile else 768},is_mobile=mobile,has_touch=mobile)
    page=ctx.new_page();js=(root/'dist/game.js').read_text();h=(root/name).read_text();inst=js[:js.rindex('})();')]+hook+js[js.rindex('})();'):]
    if name=='index.html':h=h.replace(js,inst,1)
    else:
     url='https://save157.example/';h=h.replace('<head>',f'<head><base href="{url}">',1)
     def route(r):
      rel=r.request.url.removeprefix(url)
      if rel=='dist/game.js':return r.fulfill(body=inst,content_type='text/javascript')
      f=(root/rel).resolve()
      return r.fulfill(body=f.read_bytes()) if f.is_relative_to(root) and f.is_file() else r.abort()
     page.route(url+'**',route)
    page.set_content(h,wait_until='load',timeout=45000)
    d=page.evaluate('window.__testsave()');print(name,'mobile' if mobile else 'desktop',d)
    assert d['persisted']=={'schema':'v32','bosses':3}
    assert d['reloaded']=={'bosses':3,'mega':True,'target':3,'spawned':3,'schema':'v32'}
    assert {x['oldSchema'] for x in d['migrations']}=={'v18','v19','v20','v21','v22','v23','v24','v25','v26','v27','v28','v29','v31','v30'}
    m=d['migration'];assert m['size']==109 and m['roof']==42 and m['p']==m['goal'] and m['bosses']==0 and m['spawned']==0 and m['target']==3 and m['checkpointSchema']=='v32' and m['bullets']==0
    assert all(v['checkpointSchema']=='v32' and v['bosses']==0 and v['p']==v['goal'] for v in d['migrations'])
    assert d['after']=={'total':3,'main':1,'aids':2}
    assert d['exit'] is True
    ctx.close()
 finally:b.close()
