#!/usr/bin/env python3
"""Stage151 Chromium game: segmented hab rooms and distributed physical cover."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.__stage151Test=()=>{
 startGame(false,1);enterSector(100);
 const g=game,p=g.p,c=FINAL_ARENA_SIZE/2;
 const specs=FINAL_CITY_TOWERS.map(s=>({...s})),parts=finalArenaPropBoxes();
 const safe=(x,z,y)=>!worldSolidBodyCollision(x,z,.23,y,1.95);
 const tower=specs[0],x=c+tower.dx,z=c+tower.dz;
 const core=Array.from({length:6},(_,i)=>worldSolidBodyCollision(x,z,.23,6*i+.5,1.95));
 const roofs=specs.map(v=>{
  const X=c+v.dx,Z=c+v.dz,top=v.levels*6;
  const cap=worldSolidStandingSupport(X+0.5,Z+2.2,.23,top+.03);
  const hatch=worldSolidStandingSupport(X-2.45,Z+2.45,.23,top+.03);
  return {id:v.id,cap,hatch,free:safe(X+.5,Z+2.2,top+.08)};
 });
 const furniture=parts.filter(v=>['locker','console','cargo','barricade'].includes(v.kind));
 const cover=parts.find(v=>v.group==='ground-combat-cover'&&v.kind==='barricade');
 const b=cover.box,bx=(b[0]+b[3])/2,bz=(b[2]+b[5])/2;
 const horiz=(b[3]-b[0])>(b[5]-b[2]);
 const start={x:bx+(horiz?0:-2.4),y:.91,z:bz+(horiz?-2.4:0)};
 const dir={x:horiz?0:1,y:0,z:horiz?1:0};
 const projectileWall=rayWall(start,dir,6.0);
 const coverHit=projectileWall&&projectileWall.t<3.0;
 const safeSpawn=safe(spawnX,spawnZ,0),safeExit=safe(portal.x,portal.z,0);
 g.waveDelay=0;spawnWave(.02);
 const enemies=g.enemies.map(e=>({mega:!!e.megaBoss,assistant:!!e.megaMinion,
  collide:worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e))}));
 const boss=g.boss;let intersect=0,shots=0,ys=[];
 p.iframes=99999;
 for(let i=0;i<500;i++){
  g.t+=.044;boss.attack=0;
  updateFinalMegaBoss(boss,p,.044);
  intersect+=worldSolidBodyCollision(boss.x,boss.z,enemyBodyRadius(boss),boss.feetY,enemyBodyHeight(boss))?1:0;
  shots+=g.bullets.filter(v=>v.megaBomb).length;
  g.bullets=[];
  if(i%50===0)ys.push(boss.feetY);
 }
 const lo=specs.filter(s=>s.role==='citadel').map(s=>{
  const X=c+s.dx,Z=c+s.dz,forward=s.dz<0?1:-1;
  const zz=Z+forward*(s.d/2+2.2);
  const support=worldSolidStandingSupport(X,zz,.23,18.0);
  const free=safe(X,zz,18.01);
  const O={x:X,y:19.35,z:zz},T={x:c,y:21,z:c};
  const dx=T.x-O.x,dy=T.y-O.y,dz=T.z-O.z,d=Math.hypot(dx,dy,dz);
  const wall=rayWall(O,{x:dx/d,y:dy/d,z:dz/d},d);
  return {support,free,visible:!wall||wall.t>=d-.1};
 });
 const lockers=parts.filter(q=>q.kind==='locker').length,consoles=parts.filter(q=>q.kind==='console').length;
 const bulkheads=parts.filter(q=>q.kind==='bulkhead');
 const habDoorways=specs.flatMap(v=>Array.from({length:v.levels},(_,level)=>{
  const X=c+v.dx,Z=c+v.dz,side=level%2===0?-1:1,y=level*6+.02;
  const roomZ=Z+side*(v.d/2-3.18);
  return {entry:safe(X,roomZ,y),blocked:!safe(X+4.1,roomZ,y),
   room:safe(X,Z+side*(v.d/2-1.40),y)};
 }));
 const pockets=parts.filter(q=>q.group==='ground-tactical-pockets');
 const groundPockets=[];
 for(let i=0;i<pockets.length;i+=3){
  const a=pockets[i].box,X=(a[0]+a[3])/2,Zfront=(a[2]+a[5])/2;
  const sz=Math.sign(Zfront-c),Z=Zfront-sz;
  const hit=rayWall({x:X,y:1.10,z:Z+sz*2.1},{x:0,y:0,z:-sz},4);
  groundPockets.push({free:safe(X,Z,0),shot:!!hit&&hit.t<1.6});
 }

 return {build:GAME_BUILD,size:mapSize,ceiling:ceilingHeight(),towers:specs.length,props:parts.length,lockers,consoles,bulkheads:bulkheads.length,habDoorways,groundPockets,
  cores:core,roofs,spirals:parts.filter(q=>q.group.startsWith('spiral-')&&q.kind==='stair').length,
  groundCover:parts.filter(q=>q.group==='ground-combat-cover').length,
  furniture:furniture.length,coverHit,coverRay:projectileWall&&projectileWall.t,
  safeSpawn,safeExit,enemies,intersect,shots,ys,lookouts:lo,
  stat:worldSolidStats(),flight:p.finalArenaFlight};
};
window.__stage151Preview=()=>{const p=game.p,c=FINAL_ARENA_SIZE/2;
 p.x=c-34+1.2;p.z=c-34-3.90;p.feetY=0;p.grounded=true;p.flying=false;
 p.yaw=3.14159;p.pitch=-.06;game.waveDelay=99999;
 document.getElementById('overlay').classList.add('hidden');
 document.getElementById('hud').classList.add('show');
 dc.splashUntil=0;document.getElementById('missionSplash')?.classList.remove('visible');};
'''

def run(browser,form,mobile,screenshot=False):
    ctx=browser.new_context(viewport={'width':800 if mobile else 1365,'height':360 if mobile else 768},is_mobile=mobile,has_touch=mobile)
    try:
        page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        js=(ROOT/'dist/game.js').read_text(encoding='utf8');html=(ROOT/form).read_text(encoding='utf8')
        inst=js[:js.rindex('})();')]+HOOK+js[js.rindex('})();'):]
        if form=='index.html':
            assert html.count(js)==1
            html=html.replace(js,inst,1)
        else:
            base='https://stage151.test/'
            html=html.replace('<head>',f'<head><base href="{base}">',1)
            def handler(route):
                rel=route.request.url.removeprefix(base)
                if rel=='dist/game.js':return route.fulfill(body=inst,content_type='text/javascript')
                f=(ROOT/rel).resolve()
                if f.is_relative_to(ROOT) and f.is_file():return route.fulfill(body=f.read_bytes())
                return route.abort()
            page.route(base+'**',handler)
        page.set_content(html,wait_until='load',timeout=90000)
        d=page.evaluate('window.__stage151Test()');n=0
        def ok(v,msg):
            nonlocal n
            assert v,f'{form} mobile={mobile} {msg}; diagnostic={d}; errors={errors}'
            n+=1
        ok(d['build']=='151','build')
        ok(d['size']==109 and d['ceiling']==42,'arena bounds')
        ok(d['towers']==10 and d['props']<4500,'ten authored buildings')
        ok(all(d['cores']),'central gap is closed by a real service core')
        ok(all(v['cap'] is not None and abs(v['cap']-30 if v['id'] in ['W','E','NW-DOCK','NE-DOCK','SW-DOCK','SE-DOCK'] else v['cap']-36)<.06 for v in d['roofs']),'real roof caps')
        ok(all(v['hatch'] is not None and v['free'] for v in d['roofs']),'roof stair hatch and accessible top')
        ok(d['spirals']==(4*6+6*5)*28,'all 10 buildings have upper spirals')
        ok(d['bulkheads']==54*3 and len(d['habDoorways'])==54 and all(v['entry'] and v['blocked'] and v['room'] for v in d['habDoorways']),'54 genuinely enclosed and enterable hab rooms')
        ok(len(d['groundPockets'])>=10 and all(v['free'] and v['shot'] for v in d['groundPockets']),'10+ ground tactical pockets block enemy hitscan')
        ok(d['groundCover']>=45 and d['furniture']>=260 and d['lockers']>=80 and d['consoles']>=100,'richer physical ground and interior cover')
        ok(d['coverHit'],'cover stops projectile ray')
        ok(d['safeSpawn'] and d['safeExit'],'player safe at both endpoints')
        ok(len(d['enemies'])==3 and sum(q['mega'] for q in d['enemies'])==1 and sum(q['assistant'] for q in d['enemies'])==2,'all boss actors spawn')
        ok(all(not q['collide'] for q in d['enemies']),'boss spawn safe')
        ok(d['intersect']==0,'Leviathan never intersects buildings')
        ok(d['shots']>35 and max(d['ys'])-min(d['ys'])>3,'Leviathan moves and fires')
        ok(all(v['support'] is not None and abs(v['support']-17.96)<.08 and v['free'] for v in d['lookouts']),'lookout platforms remain usable')
        ok(sum(q['visible'] for q in d['lookouts'])>=2,'usable lines of fire toward boss')
        ok(d['stat']['boxes']<6500 and d['stat']['gridReferences']<63000,'bounded physics index')
        ok(d['flight'],'flight equipment fallback on finale')
        ok(not errors,'no JS exceptions')
        if screenshot:
            page.evaluate('window.__stage151Preview()')
            page.wait_for_timeout(1500)
            page.screenshot(path='/mnt/data/stage151_hab_room_preview.png')
        print(form,'touch' if mobile else 'desktop',n,'PASS', 'meshes',d['stat']['boxes'],'indexed',d['stat']['gridReferences'])
        return n
    finally:ctx.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
        try:
            n=sum(run(browser,f,m,screenshot=f=='index.html' and not m) for f in ('index.html','dev.html') for m in (False,True))
            print('Stage151 browser',n,'PASS')
        finally:browser.close()
