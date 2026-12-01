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


// Four-way intersection, narrow arms and open central crossing.
let street=null;
for(let Z=10.5;Z<96&&!street;Z+=3)for(let X=10.5;X<96&&!street;X+=3){
 if([[0,0],[-4,-4],[-4,4],[4,-4],[4,4],[-4,0],[4,0],[0,-4],[0,4]].every(([dx,dz])=>valid(place(X+dx,Z+dz,0))&&c.worldActorSweepPlan(X,Z,X+dx,Z+dz,.22,0,true,true,1.68)?.feet===0))street={x:X,z:Z};
}
ok(street,'intersection fixture');const X=street.x,Z=street.z;
for(const sx of [-1,1])for(const sz of [-1,1]){
 const xs=[X+sx*.5,X+sx*2],zs=[Z+sz*.5,Z+sz*2];c.worldSolidBox([],Math.min(...xs),0,Math.min(...zs),Math.max(...xs),4,Math.max(...zs),[1,1,1]);
}
for(const fps of (process.env.FPS?[Number(process.env.FPS)]:[30,60,120]))for(const reverse of [false,true]){
 const starts=[[-3,0],[3,0],[0,-3],[0,3]],actors=starts.map(([x,z],i)=>({...place(X+x,Z+z,0,.42),id:i+1})),goals=starts.map(([x,z])=>({x:X-x,z:Z-z,feetY:0,grounded:true}));
 game(actors[0],{x:54.5,z:54.5,feetY:6});c.game.enemies=reverse?[...actors].reverse():actors;const reached=new Set();let used=false;
 for(let j=0;j<fps*30;j++){
  c.game.t+=1/fps;
  for(const a of c.game.enemies){const i=actors.indexOf(a);if(reached.has(i))continue;const p=goals[i],h=c.enemyHeading(a,p),d=Math.min(1.8/fps,h.cityStep??Infinity),ax=a.x,az=a.z;c.enemyMove(a,h.dx*d,h.dz*d);ok(valid(a),'intersection hull');ok(Math.hypot(a.x-ax,a.z-az)<=d+1e-8,'intersection budget');if(Math.hypot(a.x-p.x,a.z-p.z)<.2)reached.add(i);}
  for(let i=0;i<4;i++)for(let k=i+1;k<4;k++)ok(Math.hypot(actors[i].x-actors[k].x,actors[i].z-actors[k].z)>=c.enemyCrowdRadius(actors[i])+c.enemyCrowdRadius(actors[k])-.006-1e-7,'intersection crowd');used ||= ev('game.enemies.some(a=>typeof cityCrossWait!=="undefined"&&cityCrossWait.has(a))');if(reached.size===4)break;
 }
 console.log('INTERSECTION',fps,reverse,reached.size,'/4',actors.map(a=>[+(a.x-X).toFixed(2),+(a.z-Z).toFixed(2)]),'protocol',used);ok(reached.size===4,'all four reach goals');if(fps===120&&!reverse)ok(used,'crossing protocol exercised');
}
// Exercise release and invalidation independently of the long scenario.
function attach(){
 const actors=[place(X-.33,Z,0,.42),place(X+.33,Z,0,.42),place(X,Z-.52,0,.42),place(X,Z+.52,0,.42)];
 actors.forEach((a,i)=>a.id=i+1);game(actors[0],{x:54.5,z:54.5,feetY:6});c.game.enemies=actors;c.game.t=1;
 ev(`{const [a,b,c,d]=game.enemies;for(const [o,ux,uz] of [[a,1,0],[b,-1,0],[c,0,1],[d,0,-1]])cityTrafficIntent.set(o,{game,time:1,ux,uz});
 const pair={game,world:worldSolidGrid,count:worldSolidCount,destroyed:0,yield:b,pass:a,ux:-1,uz:0,start:1,distance:0,slot:null,crossing:true};
 cityTrafficPair.set(a,pair);cityTrafficPair.set(b,pair);cityCrossAttach(pair,1);}`);
 ok(ev('game.enemies.slice(2).every(a=>!!cityCrossGet(a,1))'),'two waits attached');return actors;
}
for(const reason of ['release','dead','removed','stale','revision','floor','goal','new game','timeout']){
 const actors=attach();c.actor=actors[2];
 switch(reason){
  case 'release':ev('cityTrafficRelease(cityTrafficPair.get(game.enemies[0]),1)');break;
  case 'dead':actors[0].dead=true;break;
  case 'removed':c.game.enemies=c.game.enemies.slice(1);break;
  case 'stale':c.game.t=1.21;break;
  case 'revision':c.game.nodesDestroyed=1;break;
  case 'floor':actors[2].feetY=6;break;
  case 'goal':c.cityTrafficHeading(actors[2],{x:X,z:Z-3,feetY:0});break;
  case 'new game':game(actors[2],{x:54.5,z:54.5,feetY:6});break;
  case 'timeout':c.game.t=15.1;ev('for(const a of game.enemies.slice(0,2)){const i=cityTrafficIntent.get(a);i.time=game.t;}');break;
 }
 ok(!ev('cityCrossGet(actor,game.t)'),'wait cancelled '+reason);ok(!ev('cityCrossWait.has(actor)'),'no stale wait '+reason);
}
console.log('STAGE193 LIFECYCLE 9 PASS');
console.log('STAGE193 INTERSECTION',checks,'PASS');
