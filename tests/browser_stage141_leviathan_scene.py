"""Finale Stage141: renderer/collision parity and new beast in both page forms."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
JS=r'''
window.__audit141=()=>{
 startGame(false,1);enterSector(100);game.waveDelay=0;spawnWave(.01);
 const props=finalArenaPropBoxes(),boss=game.boss;
 const cargo=props.find(s=>s.kind==='cargo'&&s.box[1]===0);
 const b=cargo.box,x=(b[0]+b[3])/2,z=(b[2]+b[5])/2;
 // Real physical obstacle exists in the software fallback too.
 const solid=worldSolidBodyCollision(x,z,.23,.01,1.95);
 const playerSafe=!worldSolidBodyCollision(game.p.x,game.p.z,.23,
  Number(game.p.feetY)||0,PLAYER_SOLID_HEIGHT);
 // A ray passing through the outer wing must hit an actual wing proxy.
 boss.robotYaw=0;
 const hit=robotAccessoryRay({x:boss.x-6,y:boss.feetY+5.05,z:boss.z-1.1},
  {x:1,y:0,z:0},boss,12,0);
 const cv=document.createElement('canvas');cv.width=480;cv.height=360;
 const cc=cv.getContext('2d');cc.translate(240,180);
 drawFallbackLeviathan(cc,boss,95,game.t);
 const pixels=cc.getImageData(0,0,480,360).data;
 let filled=0,bright=0;
 for(let i=0;i<pixels.length;i+=4){if(pixels[i+3]>0){filled++;
   if(pixels[i]>110||pixels[i+1]>130)bright++;}}
 const old=game.p.x;game.p.x=x;
 const blocked=worldSolidBodyCollision(game.p.x,z,.23,.01,PLAYER_SOLID_HEIGHT);
 game.p.x=old;
 return {build:GAME_BUILD,glReady,solid,blocked,playerSafe,root:game.boss?.megaBoss,
  wingHit:hit?.part||null,bodyHeight:enemyBodyHeight(boss),radius:enemyBodyRadius(boss),
  sky:skyDeckSpecs.length,deck:deckCells.filter(v=>v>0).length,
  props:props.length,solids:worldSolidCount,indexed:worldSolidIndexed,
  pixelCount:filled,brightPixels:bright,bosses:game.enemies.length,
  schema:save.checkpoint?.mapSchema};
};'''
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',
  args=['--no-sandbox','--disable-dev-shm-usage'])
 total=0
 try:
  for name in ('index.html','dev.html'):
   for mobile in (False,True):
    ctx=browser.new_context(viewport={'width':800 if mobile else 1365,
      'height':360 if mobile else 768},is_mobile=mobile,has_touch=mobile)
    try:
     page=ctx.new_page();errors=[]
     page.on('pageerror',lambda e:errors.append(str(e)))
     js=(ROOT/'dist/game.js').read_text();html=(ROOT/name).read_text()
     instrumented=js[:js.rindex('})();')]+JS+js[js.rindex('})();'):]
     if name=='index.html':html=html.replace(js,instrumented,1)
     else:
      url='https://stage141.test/'
      html=html.replace('<head>',f'<head><base href="{url}">',1)
      def route(r):
       rel=r.request.url.removeprefix(url)
       if rel=='dist/game.js':return r.fulfill(body=instrumented,content_type='text/javascript')
       f=(ROOT/rel).resolve()
       return r.fulfill(body=f.read_bytes()) if f.is_relative_to(ROOT) and f.is_file() else r.abort()
      page.route(url+'**',route)
     page.set_content(html,wait_until='load',timeout=60000)
     d=page.evaluate('window.__audit141()')
     checks={
      'build version':int(d['build'])>=141,
      'replaced sky islands':d['sky']==0,
      'old overlapping decks removed':d['deck']==0,
      'many authored setpieces':d['props']>=490,
      'solid collision matches visible prop':d['solid'] and d['blocked'],
      'spawn safe':d['playerSafe'],
      'boss and two aides':d['root'] and d['bosses']==3,
      'larger physical beast':d['bodyHeight']>=8.5 and d['radius']>=5.4,
      'outer wing hittable':d['wingHit'] in ('leftWing','leftTip'),
      'software creature filled':d['pixelCount']>=18000,
      'software creature detailed':d['brightPixels']>=500,
      'solids indexed':d['solids']>=570 and d['indexed']>10000,
      'no JS page errors':not errors,
     }
     for label,result in checks.items():
      assert result,(name,mobile,label,d,errors)
     total+=len(checks)
     print(name,'mobile' if mobile else 'desktop',len(checks),'PASS')
    finally:ctx.close()
 finally:browser.close()
 print('Stage141 actual render/collision:',total,'PASS')
