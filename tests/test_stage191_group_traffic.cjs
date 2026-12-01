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
// Opposing queues. Both headings, speeds and update order are varied.
const fpsList=process.env.FPS?[Number(process.env.FPS)]:[30,60,120];
for(const fps of fpsList)for(const reverse of [false,true])for(const n of [2,3]){
 const actors=[...Array.from({length:n},(_,i)=>place(X-.75-i*.75,Z,0,.42)),...Array.from({length:n},(_,i)=>place(X+.75+i*.75,Z,0,.42))];
 actors.forEach((a,i)=>a.id=i+1);const goals=actors.map((a,i)=>({x:X+(i<n?1:-1)*(3.2+(n-1-i%n)*1.0),z:Z,feetY:0,grounded:true}));
 game(actors[0],{x:54.5,z:54.5,feetY:6});c.game.enemies=reverse?[...actors].reverse():actors;
 ok(actors.every(valid),"valid initial poses");ok(goals.every(p=>valid(place(p.x,p.z,0,.42))),"valid destination poses");
 const reached=new Set();let used=false;
 for(let j=0;j<fps*40;j++){
  c.game.t+=1/fps;
  for(const a of c.game.enemies){const i=actors.indexOf(a);if(reached.has(i))continue;const p=goals[i],h=c.enemyHeading(a,p),d=Math.min(1.8/fps,h.cityStep??Infinity);const ax=a.x,az=a.z;c.enemyMove(a,h.dx*d,h.dz*d);ok(valid(a),"valid hull");ok(Math.hypot(a.x-ax,a.z-az)<=d+1e-8,"speed budget");if(Math.hypot(a.x-p.x,a.z-p.z)<.2)reached.add(i);c.actor=a;used ||= !!ev('cityTrafficPair.get(actor)?.group');}
  for(let i=0;i<actors.length;i++)for(let k=i+1;k<actors.length;k++)ok(Math.hypot(actors[i].x-actors[k].x,actors[i].z-actors[k].z)>=c.enemyCrowdRadius(actors[i])+c.enemyCrowdRadius(actors[k])-.006-1e-7,"no crowd overlap");
  if(process.env.DEBUG&&j%Number(process.env.DEBUG)===0){c.actor=actors[0];const g=ev('cityTrafficPair.get(actor)?.group');console.log(j,actors.map(a=>[+(a.x-X).toFixed(2),+(a.z-Z).toFixed(2)]),g&&[g.yielding.map(a=>a.id),g.passing.map(a=>a.id),g.slots.size,g.done.size],[...reached]);}
  if(reached.size===actors.length)break;
 }
 console.log('MULTI',fps,reverse,n,actors.map(a=>[+(a.x-X).toFixed(2),+(a.z-Z).toFixed(2)]),[...reached],used);ok(reached.size===actors.length,'all actors reach their goal');ok(used,'group coordination exercised');
}
// The exact unresolved Stage190 fixture, unchanged coordinates and goals.
{
 const actors=[place(X-1.5,Z,0,.42),place(X-.75,Z,0,.42),place(X+.75,Z,0,.42),place(X+1.5,Z,0,.42)];actors.forEach((a,i)=>a.id=i+1);
 const goals=[3.6,4.4,-4.4,-3.6].map(x=>({x:X+x,z:Z,feetY:0,grounded:true}));
 game(actors[0],{x:54.5,z:54.5,feetY:6});c.game.enemies=actors;const reached=new Set();
 for(let j=0;j<30*40;j++){
  c.game.t+=1/30;
  for(let i=0;i<4;i++){if(reached.has(i))continue;const a=actors[i],p=goals[i],h=c.enemyHeading(a,p),d=Math.min(1.8/30,h.cityStep??Infinity),ax=a.x,az=a.z;c.enemyMove(a,h.dx*d,h.dz*d);ok(valid(a),'original fixture hull');ok(Math.hypot(a.x-ax,a.z-az)<=d+1e-8,'original budget');if(Math.hypot(a.x-p.x,a.z-p.z)<.2)reached.add(i);}
  for(let i=0;i<4;i++)for(let k=i+1;k<4;k++)ok(Math.hypot(actors[i].x-actors[k].x,actors[i].z-actors[k].z)>=c.enemyCrowdRadius(actors[i])+c.enemyCrowdRadius(actors[k])-.006-1e-7,'original crowd');
  if(reached.size===4)break;
 }ok(reached.size===4,'exact Stage190 fixture resolved');console.log('ORIGINAL STAGE190 FIXTURE',reached.size,'PASS');
}
// Real group creation then cancellation of every member's reservation.
for(const cancel of ['dead','removed','stale','turn','floor','world','timeout']){
 const actors=[place(X-.75,Z,0,.42),place(X-1.5,Z,0,.42),place(X+.75,Z,0,.42),place(X+1.5,Z,0,.42)];actors.forEach((a,i)=>a.id=i+1);
 game(actors[0],{x:54.5,z:54.5,feetY:6});c.game.enemies=[...actors];
 const goals=[4.2,3.2,-4.2,-3.2].map(x=>({x:X+x,z:Z,feetY:0,grounded:true}));let group;
 for(let j=0;j<60&&!group;j++){
  c.game.t+=1/60;for(let i=0;i<4;i++){const a=actors[i],h=c.enemyHeading(a,goals[i]);c.enemyMove(a,h.dx*.03,h.dz*.03);}
  c.actor=actors[0];group=ev('cityTrafficPair.get(actor)?.group');
 }ok(group&&group.members.length===4,'group created '+cancel);
 const a=actors[0],b=actors[3];let target=goals[0];
 if(cancel==='dead')b.dead=true;if(cancel==='removed')c.game.enemies.pop();if(cancel==='stale')c.game.t+=.3;
 if(cancel==='turn')target={x:a.x-3,z:a.z,feetY:0};if(cancel==='floor')target={...target,feetY:6};
 if(cancel==='world')c.game.nodesDestroyed++;if(cancel==='timeout')c.game.t+=21;
 c.enemyHeading(a,target);
 for(const e of actors){c.actor=e;ok(!ev('cityTrafficPair.has(actor)'),'group released '+cancel);}
}
// A follower arrives after a head-on pair already exists.
{
 const a=place(X-.34,Z,0,.42),b=place(X+.34,Z,0,.42),f=place(X+1.28,Z,0,.42);a.id=1;b.id=2;f.id=3;
 game(a,{x:54.5,z:54.5,feetY:6});c.game.enemies=[a,b];c.actor=a;for(let j=0;j<20&&!ev('cityTrafficPair.has(actor)');j++){c.game.t+=1/60;c.enemyMove(a,.03,0);c.enemyMove(b,-.03,0);}ok(ev('cityTrafficPair.has(actor)&&!cityTrafficPair.get(actor).group'),'initial pair only');
 c.game.enemies.push(f);const actors=[a,b,f],goals=[4.2,-4.2,-3.2].map(x=>({x:X+x,z:Z,feetY:0,grounded:true}));let promoted=false;const reached=new Set();
 for(let j=0;j<60*30;j++){
  c.game.t+=1/60;for(let i=0;i<3;i++){if(reached.has(i))continue;const e=actors[i],p=goals[i],h=c.enemyHeading(e,p),d=Math.min(.03,h.cityStep??Infinity),ax=e.x,az=e.z;c.enemyMove(e,h.dx*d,h.dz*d);ok(valid(e),'late join hull');ok(Math.hypot(e.x-ax,e.z-az)<=d+1e-8,'late join budget');if(Math.hypot(e.x-p.x,e.z-p.z)<.2)reached.add(i);c.actor=e;promoted ||= !!ev('cityTrafficPair.get(actor)?.group');}
  for(let i=0;i<3;i++)for(let k=i+1;k<3;k++)ok(Math.hypot(actors[i].x-actors[k].x,actors[i].z-actors[k].z)>=c.enemyCrowdRadius(actors[i])+c.enemyCrowdRadius(actors[k])-.006-1e-7,'late join crowd');if(reached.size===3)break;
 }ok(promoted,'late join promoted pair');ok(reached.size===3,'late join all arrive');console.log('LATE JOIN',reached.size,'PASS');
}
console.log('STAGE191',checks,'PASS');
