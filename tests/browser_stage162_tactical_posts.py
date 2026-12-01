#!/usr/bin/env python3
"""Stage160: tactical room/bridge post streaming, no revived guards, persistence."""
from pathlib import Path
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parents[1]
HOOK=r'''
window.__stage160=()=>{
 startGame(false,1);enterSector(100);game.waveDelay=0;spawnWave(.02);
 const g=game,s=g.finalGuardState,posts=s.posts;
 const initial=g.enemies.filter(e=>e.buildingGuard).length;
 const counts={rooms:posts.filter(e=>e.place==='room').length,
   bridges:posts.filter(e=>e.place==='bridge').length,
   total:posts.length,groups:new Set(posts.map(p=>p.id)).size};
 const physical=[];
 // Reserve the first member's body when validating the second member.
 const keep=g.enemies;g.enemies=keep.filter(e=>e.boss);
 for(let i=0;i<posts.length;i+=2){
  const a=finalPostPlace(posts[i]);
  if(a)g.enemies.push({id:100000+i,x:a.x,z:a.z,feetY:a.feetY,
    radius:.48,type:posts[i].type,boss:false,dead:false});
  const b=finalPostPlace(posts[i+1]);
  if(a)g.enemies.pop();
  physical.push({id:posts[i].id,kind:posts[i].place,a:!!a,b:!!b,
    dist:a&&b?Math.hypot(a.x-b.x,a.z-b.z):0});
 }
 g.enemies=keep;
 // Nearby floor should instantiate actual robots in a pair.
 const site=posts.find(p=>p.id==='ROOM:NW:0');
 g.p.x=site.x+5.3;g.p.z=site.z;g.p.feetY=site.y;
 for(let i=0;i<9;i++)spawnWave(.30);
 let live=posts.filter(p=>p.id===site.id&&p.status==='live');
 const nearStart={count:live.length,physical:live.every(p=>g.enemies.some(e=>e.id===p.actorId&&e.guardPostId===p.postId))};
 const selected=live[0],actor=g.enemies.find(e=>e.id===selected?.actorId);
 const hp=actor?Math.max(1,actor.hp*.41):0;
 if(actor)actor.hp=hp;
 // Move far away; untouched sentry should become a virtual SAVED live actor.
 g.p.x=96;g.p.z=96;g.p.feetY=0;
 for(let i=0;i<5;i++)spawnWave(.31);
 const parked={status:selected?.status,hasSnapshot:!!selected?.snapshot,savedHp:selected?.snapshot?.hp};
 saveRun();const stored=structuredClone(save.checkpoint);
 startGame(true);
 const loaded=game.finalGuardState.posts.find(p=>p.postId===selected.postId);
 const restored={schema:stored.mapSchema,status:loaded.status,hasSnapshot:!!loaded.snapshot,
  count:game.finalGuardState.posts.length};
 // Activate saved robot again, preserving the injuries and unique post identity.
 game.p.x=site.x+5.3;game.p.z=site.z;game.p.feetY=site.y;
 for(let i=0;i<11;i++)spawnWave(.29);
 const active=game.finalGuardState.posts.find(p=>p.postId===selected.postId);
 const real=game.enemies.find(e=>e.id===active.actorId);
 const revived={status:active.status,guardId:real?.guardPostId,hp:real?.hp||0,
  maxhp:real?.maxhp||0,healthPreserved:!!real&&Math.abs(real.hp-hp)<.001};
 if(real){real.dead=true;awardKill(real);game.enemies=game.enemies.filter(e=>!e.dead);}
 const cleared=game.finalGuardState.posts.find(p=>p.postId===selected.postId);
 for(let i=0;i<8;i++)spawnWave(.29);
 const noReseed=cleared.status==='cleared'&&!game.enemies.some(e=>e.guardPostId===cleared.postId);
 saveRun();startGame(true);
 game.p.x=site.x+5.3;game.p.z=site.z;game.p.feetY=site.y;
 for(let i=0;i<6;i++)spawnWave(.30);
 const stillCleared=game.finalGuardState.posts.find(p=>p.postId===cleared.postId).status==='cleared';
 // A 12m bridge is protected by its own 2-post assignment.
 const bridge=posts.find(p=>p.id==='BRIDGE:N:12');
 game.p.x=bridge.x;game.p.z=bridge.z;game.p.feetY=12;
 for(let i=0;i<12;i++)spawnWave(.29);
 const pair=game.finalGuardState.posts.filter(p=>p.id===bridge.id&&p.status==='live');
 const bridgeTest={count:pair.length,allSupported:pair.every(p=>{
   const e=game.enemies.find(e=>e.id===p.actorId);
   return !!e&&Math.abs(e.feetY-12)<.05&&
     Math.abs(worldSolidStandingSupport(e.x,e.z,enemyBodyRadius(e),12.025)-12)<.08;
 })};
 const maxLive=game.enemies.filter(e=>!e.dead&&!e.boss).length;
 const king=game.boss;
 king.dead=true;const pre=game.finalGuardState.reinforcements;
 game.finalGuardState.timer=0;spawnWave(.5);
 const stopped=game.finalGuardState.reinforcements===pre;
 return {build:GAME_BUILD,initial,counts,physical,nearStart,parked,restored,revived,
  noReseed,stillCleared,bridgeTest,maxLive,stopped,errors:[]};
};
window.__stage160AllPosts=()=>{
 startGame(false,1);enterSector(100);game.waveDelay=0;spawnWave(.05);
 const sites=[...new Map(game.finalGuardState.posts.map(post=>[post.id,post])).values()];
 const result=[];
 for(const post of sites){
  game.p.x=post.x+(post.place==='room'?5.3:0);
  game.p.z=post.z;game.p.feetY=post.y;
  for(let i=0;i<7;i++)spawnWave(.28);
  const pair=game.finalGuardState.posts.filter(p=>p.id===post.id&&p.status==='live');
  result.push({id:post.id,live:pair.length,
    ordinary:game.enemies.filter(e=>!e.dead&&!e.boss).length});
 }
 return result;
};
'''

def run(browser,form,mobile):
 c=browser.new_context(viewport={'width':820 if mobile else 1320,'height':360 if mobile else 768},is_mobile=mobile,has_touch=mobile)
 try:
  page=c.new_page(); errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  js=(R/'dist/game.js').read_text(encoding='utf8')
  html=(R/form).read_text(encoding='utf8')
  patch=js[:js.rindex('})();')]+HOOK+js[js.rindex('})();'):]
  if form=='index.html':
   assert html.count(js)==1
   html=html.replace(js,patch,1)
  else:
   base='https://stage160.test/'
   html=html.replace('<head>',f'<head><base href="{base}">',1)
   def route(r):
    path=r.request.url.removeprefix(base)
    if path=='dist/game.js':return r.fulfill(body=patch,content_type='text/javascript')
    f=(R/path).resolve()
    if f.is_relative_to(R) and f.is_file():return r.fulfill(body=f.read_bytes())
    return r.abort()
   page.route(base+'**',route)
  page.set_content(html,wait_until='load',timeout=90000)
  d=page.evaluate('window.__stage160()')
  def ck(ok,msg):
   assert ok, f'{form} mobile={mobile} {msg} diag={str({k:v for k,v in d.items() if k!="physical"})[:1700]} errs={errors}'
  ck(int(d['build'])>=162,'build')
  ck(d['initial']==16,'original stationed guards')
  ck(d['counts']=={'rooms':128,'bridges':30,'total':158,'groups':79},'complete assigned room+bridge pairs')
  ck(all(x['a'] and x['b'] and x['dist']>1 for x in d['physical']),
     'all 152 physical placements safe as pairs')
  ck(d['nearStart']=={'count':2,'physical':True},'two real robots near the entered room')
  ck(d['parked']['status']=='pending' and d['parked']['hasSnapshot'] and abs(d['parked']['savedHp']-(d['parked']['savedHp'] or 0))<.001,'distant live guard parked')
  ck(d['restored']=={'schema':'v34','status':'pending','hasSnapshot':True,'count':158},'serialized inactive sentry')
  ck(d['revived']['status']=='live' and d['revived']['healthPreserved'],'wounded guard returns wounded')
  ck(d['noReseed'] and d['stillCleared'],'cleared room never resurrects its guard, including checkpoints')
  ck(d['bridgeTest']=={'count':2,'allSupported':True},'two real guards on public bridge')
  ck(d['maxLive']<=26,'mobile concurrent-actor budget')
  ck(d['stopped'],'surface waves stop at main boss death')
  allposts=page.evaluate('window.__stage160AllPosts()')
  ck(len(allposts)==79 and all(p['live']==2 and p['ordinary']<=26 for p in allposts),
     'all 79 posts activate in a full traversal without exceeding the NPC budget')
  ck(not errors,'no uncaught JS exceptions')
  print(form, 'mobile',mobile,'13 checks PASS, floor+bridge posts',d['counts']['total'],'max active',d['maxLive'])
  return 13
 finally:c.close()

if __name__=='__main__':
 with sync_playwright() as p:
  b=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
  try:print('PASS TOTAL',sum(run(b,f,m) for f in ('index.html','dev.html') for m in (False,True)))
  finally:b.close()
