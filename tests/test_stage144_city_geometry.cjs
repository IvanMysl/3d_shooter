'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const ROOT=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(ROOT,'src',f),'utf8');
const c={Math,console,Number,Set,Map,Array,Float32Array,Int8Array,Int16Array,Int32Array,Uint8Array,
 TAU:Math.PI*2,hypot:Math.hypot,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),rand:(a,b)=>a+(b-a)*.51,
 mapSize:0,mapCells:[],mapRooms:[],mapFeatures:[],legacyResumeSector:-1,legacyResumeDivisor:18,
 glReady:true,touchOnly:false,gl:{deleteBuffer(){}},worldMesh:null,worldChunks:[],meshStats:{},
 toMesh:v=>({b:{},n:v.length/10}),box(){},quad(){},rcolor:v=>v,
 save:{settings:{quality:1,audio:false,flightVertical:1}},sound(){},burst(){},toast(){},refreshFlightButtons(){},
 input:{keys:{},jumpHeld:false,jumpQueued:false,flyUp:false},arsenalOpened:false,navField:null,navClock:0,
 flightSpeedMultiplier:()=>1,normalizeFlightThrottle:()=>1,
 themes:Array.from({length:18},()=>({wall:[.25,.29,.32],floor:[.15,.18,.20],accent:[.2,.8,.75]})),
 enemies:{scout:{hp:100,radius:.48,speed:1,damage:5,range:10,color:[1,.5,.2],score:5}},
 bossNames:['boss'],robotPalette(){},game:null,mpMatch:null};
vm.createContext(c);
const loadout=read('12a-loadout-economy.js');
vm.runInContext(loadout.slice(loadout.indexOf('const JETPACK_CATALOG='),loadout.indexOf('const FLIGHT_MOD_MAX_LEVEL=')),c);
for(const f of ['03-height-and-collision.js','04a-static-world-solids.js','04-map-generation.js','05-world-mesh.js',
 '13-enemy-navigation-spawn.js','13a-enemy-world-navigation.js','14-combat-raycast.js'])vm.runInContext(read(f),c,{filename:f});
let n=0;function ok(x,msg){assert.ok(x,msg);n++;}
let old=[];for(const level of [15,35,70,90]){c.buildMap(level);old.push(c.ceilingHeight());}
c.buildMap(100);
const props=vm.runInContext('finalArenaPropBoxes()',c),towers=vm.runInContext('FINAL_CITY_TOWERS',c),stats=vm.runInContext('worldSolidStats()',c);
ok(c.mapSize===109&&c.ceilingHeight()===42,'unique tallest map');
ok(old.every(x=>x<42),'tallest ceiling');
ok(towers.length===10,'ten authored buildings');
ok(towers.filter(v=>v.levels===6).length===4,'four six-storey citadels');
ok(towers.every(v=>v.levels>=5),'all buildings multi-storey');
// Later stages add tested physical staircases and service districts.
ok(props.length>900&&props.length<1950,'bounded authored city');
ok(stats.boxes<4200,'bounded mesh solids');
ok(stats.gridReferences<55000,'bounded broad phase');
ok(props.some(p=>p.kind==='skyway'),'physical elevated bridges');
ok(props.filter(p=>p.kind==='deck'&&p.box[4]>=30).length>=40,'multi-floor roofs');
ok(props.filter(p=>p.kind==='facade').length>=100,'actual hollow facades');
const eps=.0005;
// No two separately drawn TOP faces occupy positive overlapping area at exactly
// the same height. Unlike Stage143 this catches the root of visual flicker.
const byTop=new Map();for(const p of props){const y=p.box[4];let a=byTop.get(y);if(!a)byTop.set(y,a=[]);a.push(p);}
for(const [height,a] of byTop){
 for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){
  const b=a[i].box,d=a[j].box;
  const area=Math.max(0,Math.min(b[3],d[3])-Math.max(b[0],d[0]))*
             Math.max(0,Math.min(b[5],d[5])-Math.max(b[2],d[2]));
  ok(area<eps,`Z-fighting on top surfaces at ${height}: ${a[i].kind}/${a[j].kind}`);
 }
}
const center=109/2;
for(const t of towers){
 const x=center+t.dx,z=center+t.dz;
 for(let level=1;level<=t.levels;level++){
  const y=level*6,ringZ=z+t.d/2-2.2;
  const h=c.worldSolidStandingSupport(x,ringZ,.23,y+.04);
  ok(h!==null&&Math.abs(h-y)<.05,`real landable level ${level}, ${t.id}`);
  ok(!c.worldSolidBodyCollision(x,z,.23,y+.5,1.95),`open lift void ${level}, ${t.id}`);
 }
 for(let offset=-2;offset<2;offset+=.35){
  const direction=t.dz>0?-1:1;const approachZ=z+direction*(t.d/2+.5-offset);
  ok(!c.worldSolidBodyCollision(x,approachZ,.23,0,1.95),`physical open entrance ${t.id}`);
 }
}
// Ground route from player spawn to exit: same collision source as game.
const N=c.mapSize,queue=[18*N+54],mask=new Uint8Array(N*N);mask[queue[0]]=1;
for(let i=0;i<queue.length;i++){
 const k=queue[i],x=k%N,z=(k/N)|0;
 for(const [dx,dz] of [[0,1],[0,-1],[1,0],[-1,0]]){
  const X=x+dx,Z=z+dz,u=Z*N+X;
  if(X<1||Z<1||X>=N-1||Z>=N-1||mask[u]||c.mapCells[Z][X]||c.worldSolidBodyCollision(X+.5,Z+.5,.23,0,1.95))continue;
  mask[u]=1;queue.push(u);
 }
}
ok(mask[96*N+54],'portal ground reachable');ok(mask[54*N+54],'boss arena ground reachable');
const fx=read('10-first-person-render.js'),canvas=read('11-fallback-render.js'),vanguard=read('06-world-environment.js');
ok(vanguard.includes('if(e.megaBoss||e.airborne||save.settings.quality===0||e.dead)return;'), 'ground ring and legs cannot render for airborne boss');
ok(fx.includes('!enemy.megaBoss && !enemy.airborne && enemy.ultWarn>0'),'no WebGL airboss ring');
ok(canvas.includes('!e.megaBoss&&!e.airborne&&e.ultWarn>0'),'no Canvas airboss ring');
console.log(`Stage144 sky-city geometry ${n} PASS; towers=${towers.length} props=${props.length} indexed=${stats.gridReferences} groundTiles=${queue.length}`);
