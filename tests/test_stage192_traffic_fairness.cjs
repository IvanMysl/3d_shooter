'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const ROOT=process.env.STAGE_SOURCE_ROOT||path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(ROOT,'src',f),'utf8');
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
let checks=0;function ok(x,msg){assert.ok(x,msg);checks++;}
c.buildMap(100);
const props=vm.runInContext('finalArenaPropBoxes()',c),towers=vm.runInContext('FINAL_CITY_TOWERS',c),stats=vm.runInContext('worldSolidStats()',c),C=109/2;
const ev=s=>vm.runInContext(s,c);
const make=(x,z,y,radius=.48)=>({id:7,x,z,feetY:y,radius,type:'scout',hp:100,maxhp:100,orbit:1});
const game=(e,p)=>{c.game={sector:100,t:0,p,enemies:[e],nodes:[],devices:[],nodesDestroyed:0,mission:{type:'purge'}};};
const center=towers[0],x=C+center.dx-2.45,z=C+center.dz+2.45;
// Real upper landing, two seekers and a stationary ally occupying the goal.
const goal={x,z,feetY:6,grounded:true};
const place=(X,Z,Y,r=.48,type='scout',boss=false)=>({...make(X,Z,Y,r),type,boss});
const valid=a=>!c.collide(a.x,a.z,c.enemyBodyRadius(a))&&!c.worldSolidBodyCollision(a.x,a.z,c.enemyBodyRadius(a),a.feetY,c.enemyBodyHeight(a))&&Math.abs(c.worldActorGround(a.x,a.z,c.enemyBodyRadius(a),a.feetY)-a.feetY)<.045;


// Physical street scene: a 0.70m-wide corridor with an open bay at each end.
let street=null;
for(let Z=10.5;Z<96&&!street;Z+=3)for(let X=10.5;X<96&&!street;X+=3){
 if([[-4,-2],[-4,2],[4,-2],[4,2],[0,0],[-4,0],[4,0]].every(([dx,dz])=>valid(place(X+dx,Z+dz,0))&&c.worldActorSweepPlan(X,Z,X+dx,Z+dz,.22,0,true,true,1.68)?.feet===0))street={x:X,z:Z};
}
ok(street,'test street');const X=street.x,Z=street.z;
for(const side of [-1,1]){const z1=Z+side*.35,z2=Z+side*.6;c.worldSolidBox([],X-2,0,Math.min(z1,z2),X+2,4,Math.max(z1,z2),[1,1,1]);}
// Repeat a physically identical encounter with the same actors in the same
// run. Repositioning is fixture setup only, not an in-game movement shortcut.
for(const fps of (process.env.FPS?[Number(process.env.FPS)]:[30,60,120]))for(const n of (process.env.GROUP_SIZE?[Number(process.env.GROUP_SIZE)]:[1,2,3]))for(const reverse of (process.env.REVERSE?[process.env.REVERSE==='1']:[false,true])){
 const actors=[...Array.from({length:n},(_,i)=>place(X-.75-i*.75,Z,0,.42)),...Array.from({length:n},(_,i)=>place(X+.75+i*.75,Z,0,.42))];
 actors.forEach((a,i)=>a.id=i+1);game(actors[0],{x:54.5,z:54.5,feetY:6});c.game.enemies=reverse?[...actors].reverse():actors;
 const start=actors.map(a=>[a.x,a.z]),goals=actors.map((a,i)=>({x:X+(i<n?1:-1)*(3.2+(n-1-i%n)),z:Z,feetY:0,grounded:true}));
 const winners=[];
 for(let round=0;round<4;round++){
  c.game.t+=1;actors.forEach((a,i)=>{[a.x,a.z]=start[i];});
  const reached=new Set();let pair=null;
  for(let j=0;j<fps*40;j++){
   c.game.t+=1/fps;
   for(const a of c.game.enemies){const i=actors.indexOf(a);if(reached.has(i))continue;const p=goals[i],h=c.enemyHeading(a,p),d=Math.min(1.8/fps,h.cityStep??Infinity),ax=a.x,az=a.z;c.enemyMove(a,h.dx*d,h.dz*d);
    ok(valid(a),'hull');ok(Math.hypot(a.x-ax,a.z-az)<=d+1e-8,'budget');if(Math.hypot(a.x-p.x,a.z-p.z)<.2)reached.add(i);
    c.actor=a;pair ||= ev('cityTrafficPair.get(actor)');}
   for(let i=0;i<actors.length;i++)for(let k=i+1;k<actors.length;k++)ok(Math.hypot(actors[i].x-actors[k].x,actors[i].z-actors[k].z)>=c.enemyCrowdRadius(actors[i])+c.enemyCrowdRadius(actors[k])-.006-1e-7,'crowd');
   if(reached.size===actors.length)break;
  }
  ok(reached.size===actors.length,'all arrive '+fps+' '+n+' '+round);ok(pair,'pair used');winners.push(actors.indexOf(pair.pass)<n?0:1);
  for(const a of actors){c.actor=a;ok(!ev('cityTrafficPair.has(actor)'),'reservation released');}
 }
 console.log('REPEATED',fps,n,reverse,winners.join(','));ok(winners[0]!==winners[1]&&winners[0]===winners[2]&&winners[1]===winners[3],'alternating successful priorities');
}
// Cancellation and bounded credit, independent of the fixture's navigation.
if(typeof c.cityTrafficCreditOf==='function'){
 const a=place(X-.35,Z,0,.42),b=place(X+.35,Z,0,.42);game(a,goal);c.game.enemies=[a,b];c.actor=a;c.other=b;
 c.game.t=1;
 ev(`{const pair={game,yield:actor,pass:other};cityTrafficRelease(pair,game.t);}`);
 ok(ev('cityTrafficCreditOf(actor,game.t)===0&&cityTrafficCreditOf(other,game.t)===0'),'motionless abort no credit');
 ev(`{const pair={game,yield:actor,pass:other,effort:new Map([[actor,.21]])};cityTrafficRelease(pair,game.t);cityTrafficRelease(pair,game.t);}`);
 ok(ev('cityTrafficCreditOf(actor,game.t)===1&&cityTrafficCreditOf(other,game.t)===-1'),'physical effort recorded once');
 ev(`{for(let i=0;i<20;i++)cityTrafficRelease({game,yield:actor,pass:other},game.t,true);}`);
 ok(ev('cityTrafficCreditOf(actor,game.t)===8&&cityTrafficCreditOf(other,game.t)===-8'),'bounded credit');
 ok(!Object.keys(a).some(k=>k.startsWith('cityTraffic')),'transient credit not saved');
 game(a,goal);c.game.enemies=[a,b];c.game.t=10;
 ok(ev('cityTrafficCreditOf(actor,game.t)===0&&cityTrafficCreditOf(other,game.t)===0'),'new run no credit');
}
console.log('STAGE192',checks,'PASS');
