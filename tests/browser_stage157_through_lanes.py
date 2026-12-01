#!/usr/bin/env python3
"""Stage157 Chromium: 11 real walk-through lower city shortcuts, 11 defense nooks and boss safety."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.__stage157Test=()=>{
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
 // Test the actual player route out of the sheltered station first.
 // For combat stress place the target outside, where the airborne boss
 // has a genuine unobstructed firing opportunity; it should NOT shoot
 // blindly through a station roof at the hidden initial spawn.
 p.z=c-20;p.x=c;p.feetY=0;p.grounded=true;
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
 const terminals=[-1,1].map(s=>{
  const z=c+s*34,st=parts.filter(q=>q.group===(s<0?'transit-N-TRANSIT':'transit-S-TRANSIT'));
  const roof=worldSolidStandingSupport(c,z,.23,8.03),mid=worldSolidStandingSupport(c,z,.23,4.03);
  const clear=()=>!worldSolidBodyCollision(c,z,.23,0,1.95);
  return {parts:st.length,treads:st.filter(q=>q.kind==='stair').length,
   roof,mid,ground:clear(),north:!worldSolidBodyCollision(c,z-6.93,.23,0,1.95),
   south:!worldSolidBodyCollision(c,z+6.93,.23,0,1.95),
   headroom:!worldSolidBodyCollision(c,z,.23,8.02,1.95)};
 });
 const cranes=['crane-north','crane-south'].map(g=>{
   const pp=parts.filter(q=>q.group===g);
   return {count:pp.length,span:Math.max(...pp.map(q=>q.box[3]-q.box[0])),
     height:Math.max(...pp.map(q=>q.box[4]))};
 });
 const links=[-1,1].map(sign=>{
  const id=sign<0?'transit-link-north':'transit-link-south';
  const nodes=parts.filter(q=>q.group===id),z=c+sign*34;
  return {count:nodes.length,treads:nodes.filter(q=>q.kind==='stair').length,
   start:worldSolidStandingSupport(c+1,z+sign*10.72,.23,8.04),
   end:worldSolidStandingSupport(c-1,z+sign*1.3,.23,12.04),
   clear:!worldSolidBodyCollision(c-1,z+sign*1.3,.23,12,1.95)};
 });
 const exchanges=[[-17,9],[17,-7]].map(([dx,dz])=>{
  const id=dx<0?'WEST-EXCHANGE':'EAST-EXCHANGE';
  const nodes=parts.filter(q=>q.group==='exchange-'+id),x=c+dx,z=c+dz;
  return {count:nodes.length,treads:nodes.filter(q=>q.kind==='stair').length,
   top:worldSolidStandingSupport(x,z+3.75,.23,5.03),
   clear:!worldSolidBodyCollision(x,z+3.75,.23,5,1.95)};
 });
 const annexes=[['WEST-REPAIR',-16,-4,6,30],['EAST-CONTROL',24,-5,8,40]].map(([id,dx,dz,top,treads])=>{
  const a=parts.filter(q=>q.group==='annex-'+id),X=c+dx,Z=c+dz;
  return {id,count:a.length,treads:a.filter(q=>q.kind==='stair').length,
   expectedTreads:treads,top,headroom:!worldSolidBodyCollision(X,Z,.23,top,1.95),
   roof:worldSolidStandingSupport(X,Z+.15,.23,top+.04),
   ground:!worldSolidBodyCollision(X,Z,.23,0,1.95)};
 });
 const repairLink=parts.filter(q=>q.group==='repair-sky-link');
 const bridgeFinish=parts.filter(q=>(q.group||'').startsWith('bridge-finish-'));
 const bridgeGroups=new Set(bridgeFinish.map(q=>q.group)).size;
 const spawnCorridor=(()=>{let Z=spawnZ,Y=0,grounded=true;
  for(let i=0;i<300&&Z<c-22;i++){
   const q=worldActorAdvance(c,Z,c,Z+.07,.23,Y,grounded,false,1.95,[]);
   if(!q)return false;Z=q.z;Y=q.feet;grounded=q.grounded;
  }
  return Z>=c-22&&Math.abs(Y)<.06;
 })();
 const lockers=parts.filter(q=>q.kind==='locker').length,consoles=parts.filter(q=>q.kind==='console').length;
 const bulkheads=parts.filter(q=>q.kind==='bulkhead');
 const habDoorways=specs.flatMap(v=>Array.from({length:v.levels},(_,level)=>{
  const X=c+v.dx,Z=c+v.dz,side=level%2===0?-1:1,y=level*6+.02;
  const roomZ=Z+side*(v.d/2-3.18);
  return {entry:safe(X,roomZ,y),blocked:!safe(X+4.1,roomZ,y),
   room:safe(X,Z+side*(v.d/2-1.40),y)};
 }));
 const alleys=finalLowerAlleySitesCached.map(site=>{
  const pp=parts.filter(q=>q.group===site.group);
  const p=site.rotation===0?[0,-2.35]:site.rotation===1?[2.35,0]:site.rotation===2?[0,2.35]:[-2.35,0];
  const px=site.x+p[0],pz=site.z+p[1];
  return {count:pp.length,clear:!worldSolidBodyCollision(px,pz,.23,0,1.95),
    cover:pp.filter(q=>q.kind==='facade').length>=1};
 });
 const through=finalThroughLaneSitesCached.map(site=>{
  const R=(u,v)=>site.rotation===0?[u,v]:site.rotation===1?[-v,u]:site.rotation===2?[-u,-v]:[v,-u];
  const [dx1,dz1]=R(0,-2.08),[dx2,dz2]=R(0,2.08);
  const a={x:site.x+dx1,z:site.z+dz1},b={x:site.x+dx2,z:site.z+dz2};
  const isFree=({x,z})=>!worldSolidBodyCollision(x,z,.23,0,1.95);
  let x=a.x,z=a.z,feet=0,grounded=true;
  for(let i=0;i<110&&Math.hypot(x-b.x,z-b.z)>.025;i++){
   const dist=Math.hypot(b.x-x,b.z-z),speed=Math.min(.058,dist);
   const q=worldActorAdvance(x,z,x+(b.x-x)/dist*speed,z+(b.z-z)/dist*speed,.23,feet,grounded,false,1.95,[]);
   if(!q)break;
   x=q.x;z=q.z;feet=q.feet;grounded=q.grounded;
  }
  return {openA:isFree(a),openB:isFree(b),walked:Math.hypot(x-b.x,z-b.z)<.04 && Math.abs(feet)<.03};
 });
 const pockets=parts.filter(q=>q.group==='ground-tactical-pockets');
 const groundPockets=[];
 for(let i=0;i<pockets.length;i+=3){
  const a=pockets[i].box,X=(a[0]+a[3])/2,Zfront=(a[2]+a[5])/2;
  const sz=Math.sign(Zfront-c),Z=Zfront-sz;
  const hit=rayWall({x:X,y:1.10,z:Z+sz*2.1},{x:0,y:0,z:-sz},4);
  groundPockets.push({free:safe(X,Z,0),shot:!!hit&&hit.t<1.6});
 }

 return {build:GAME_BUILD,size:mapSize,ceiling:ceilingHeight(),towers:specs.length,props:parts.length,lockers,consoles,bulkheads:bulkheads.length,habDoorways,groundPockets,terminals,cranes,links,exchanges,annexes,repairLink:repairLink.length,bridgeFinish:bridgeFinish.length,bridgeGroups,spawnCorridor,
  cores:core,roofs,spirals:parts.filter(q=>q.group.startsWith('spiral-')&&q.kind==='stair').length,
  groundCover:parts.filter(q=>q.group==='ground-combat-cover').length,
  furniture:furniture.length,coverHit,coverRay:projectileWall&&projectileWall.t,
  safeSpawn,safeExit,enemies,intersect,shots,ys,lookouts:lo,
  alleys,through,stat:worldSolidStats(),flight:p.finalArenaFlight};
};
window.__stage157Preview=()=>{const p=game.p,c=FINAL_ARENA_SIZE/2;
 p.x=c-4.5;p.z=c-34;p.feetY=12;p.grounded=true;p.flying=false;
 p.yaw=1.57;p.pitch=-.07;game.waveDelay=99999;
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
            base='https://stage157.test/'
            html=html.replace('<head>',f'<head><base href="{base}">',1)
            def handler(route):
                rel=route.request.url.removeprefix(base)
                if rel=='dist/game.js':return route.fulfill(body=inst,content_type='text/javascript')
                f=(ROOT/rel).resolve()
                if f.is_relative_to(ROOT) and f.is_file():return route.fulfill(body=f.read_bytes())
                return route.abort()
            page.route(base+'**',handler)
        page.set_content(html,wait_until='load',timeout=90000)
        d=page.evaluate('window.__stage157Test()');n=0
        def ok(v,msg):
            nonlocal n
            assert v,f'{form} mobile={mobile} {msg}; diagnostic={d}; errors={errors}'
            n+=1
        ok(d['build']=='157','build')
        ok(d['size']==109 and d['ceiling']==42,'arena bounds')
        ok(d['towers']==10 and d['props']<5250,'ten primary towers plus real lower city props')
        ok(all(d['cores']),'central gap is closed by a real service core')
        ok(all(v['cap'] is not None and abs(v['cap']-30 if v['id'] in ['W','E','NW-DOCK','NE-DOCK','SW-DOCK','SE-DOCK'] else v['cap']-36)<.06 for v in d['roofs']),'real roof caps')
        ok(all(v['hatch'] is not None and v['free'] for v in d['roofs']),'roof stair hatch and accessible top')
        ok(d['spirals']==(4*6+6*5)*28,'all 10 buildings have upper spirals')
        ok(d['bulkheads']==54*3 and len(d['habDoorways'])==54 and all(v['entry'] and v['blocked'] and v['room'] for v in d['habDoorways']),'54 genuinely enclosed and enterable hab rooms')
        ok(len(d['groundPockets'])>=10 and all(v['free'] and v['shot'] for v in d['groundPockets']),'10+ ground tactical pockets block enemy hitscan')
        ok(d['groundCover']>=45 and d['furniture']>=260 and d['lockers']>=80 and d['consoles']>=100,'richer physical ground and interior cover')
        ok(len(d['alleys'])>=20 and all(a['count'] in (5,6) and a['clear'] and a['cover'] for a in d['alleys']),'22 real accessible alley modules')
        ok(len(d['through'])>=10 and all(t['openA'] and t['openB'] and t['walked'] for t in d['through']),'10+ genuine two-entrance street shortcuts')
        ok(d['coverHit'],'cover stops projectile ray')
        ok(d['safeSpawn'] and d['safeExit'],'player safe at both endpoints')
        ok(d['spawnCorridor'],'player can exit north passenger terminal on foot')
        ok(len(d['terminals'])==2 and all(t['parts']>=90 and t['treads']==40 for t in d['terminals']),'two real enterable transit buildings')
        ok(all(abs(t['roof']-8)<.04 and abs(t['mid']-4)<.04 for t in d['terminals']),'terminal mezzanine and roof have real walkable plates')
        ok(all(t['ground'] and t['north'] and t['south'] and t['headroom'] for t in d['terminals']),'real entrance doors, free concourses and roof headroom')
        ok(len(d['cranes'])==2 and all(t['count']>=15 and t['span']>=25 and t['height']>=38 for t in d['cranes']),'two real colossal crane portals')
        ok(len(d['links'])==2 and all(q['treads']==20 and abs(q['start']-8)<.04 and abs(q['end']-12)<.04 and q['clear'] for q in d['links']),'two physical roof-to-sky-street stair links')
        ok(len(d['exchanges'])==2 and all(q['treads']==25 and abs(q['top']-5)<.04 and q['clear'] for q in d['exchanges']),'two enterable rooftop exchanges')
        ok(len(d['annexes'])==2 and all(q['treads']==q['expectedTreads'] and abs(q['roof']-q['top'])<.04 and q['headroom'] and q['ground'] for q in d['annexes']),'two accessible new workshops with physical stairs and rooftops')
        ok(d['repairLink']==3,'walkable real link to shipyard')
        ok(d['bridgeFinish']>=65 and d['bridgeGroups']>=12,'guarded lit bridge districts, without blocking their access')
        ok(len(d['enemies'])==3 and sum(q['mega'] for q in d['enemies'])==1 and sum(q['assistant'] for q in d['enemies'])==2,'all boss actors spawn')
        ok(all(not q['collide'] for q in d['enemies']),'boss spawn safe')
        ok(d['intersect']==0,'Leviathan never intersects buildings')
        ok(d['shots']>35 and max(d['ys'])-min(d['ys'])>3,'Leviathan moves and fires')
        ok(all(v['support'] is not None and abs(v['support']-17.96)<.08 and v['free'] for v in d['lookouts']),'lookout platforms remain usable')
        ok(sum(q['visible'] for q in d['lookouts'])>=2,'usable lines of fire toward boss')
        ok(d['stat']['boxes']<7400 and d['stat']['gridReferences']<76000,'bounded physics index')
        ok(d['flight'],'flight equipment fallback on finale')
        ok(not errors,'no JS exceptions')
        if screenshot:
            page.evaluate('window.__stage157Preview()')
            page.wait_for_timeout(1500)
            page.screenshot(path='/mnt/data/stage157_lower_city_preview.png')
        print(form,'touch' if mobile else 'desktop',n,'PASS', 'meshes',d['stat']['boxes'],'indexed',d['stat']['gridReferences'])
        return n
    finally:ctx.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
        try:
            n=sum(run(browser,f,m,screenshot=f=='index.html' and not m) for f in ('index.html','dev.html') for m in (False,True))
            print('Stage157 browser',n,'PASS')
        finally:browser.close()
