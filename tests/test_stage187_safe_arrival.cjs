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
const fps=Number(process.env.FPS)||60;
if(!process.env.CASE||process.env.CASE==='crowd'){
const blocker=place(x,z,6);const actors=[place(x-2,z+1.5,6),place(x-3.1,z+1.5,6)];
actors.forEach((a,i)=>a.id=10+i);blocker.id=20;
const all=[...actors,blocker];game(actors[0],{x:54.5,z:54.5,feetY:0});c.game.enemies=all;
for(const a of all)ok(valid(a),'valid initial body '+JSON.stringify(a));
let travel=[0,0];
for(let j=0;j<fps*10;j++){
 c.game.t+=1/fps;
 for(let i=0;i<actors.length;i++){
  const a=actors[i],h=c.enemyHeading(a,goal),ax=a.x,az=a.z,ay=a.feetY,step=Math.min(1.8/fps,h.cityStep??Infinity);
  c.enemyMove(a,h.dx*step,h.dz*step);
  const moved=Math.hypot(a.x-ax,a.z-az);ok(moved<=step+1e-8,'speed');ok(valid(a),'legal hull');ok(Math.abs(a.feetY-ay)<=.24501,'legal step');
  if(j>=fps*8)travel[i]+=moved;
 }
 for(let i=0;i<all.length;i++)for(let k=i+1;k<all.length;k++){
  const a=all[i],b=all[k];if(a.feetY+c.enemyBodyHeight(a)<=b.feetY+.004||b.feetY+c.enemyBodyHeight(b)<=a.feetY+.004)continue;
  ok(Math.hypot(a.x-b.x,a.z-b.z)>=c.enemyCrowdRadius(a)+c.enemyCrowdRadius(b)-.006-1e-7,'no body penetration');
 }
}
console.log('CROWD ARRIVAL',actors.map(a=>[a.x,a.z,a.feetY,Math.hypot(a.x-x,a.z-z)]),travel);
ok(actors.every(a=>Math.hypot(a.x-x,a.z-z)<1.85&&Math.abs(a.feetY-6)<.12),'both reach safe adjacent spots');
ok(travel.every(t=>t<.10),'no cyclic travel near occupied target');
// Removing the blocker immediately restores the ordinary exact heading.
blocker.dead=true;for(const a of actors){c.actor=a;c.game.t+=1/fps;const h=c.enemyHeading(a,goal);ok(h.dx*(x-a.x)+h.dz*(z-a.z)>.5,'released goal restores forward heading');}
}
if(!process.env.CASE||process.env.CASE==='narrow'){
// A small player pose is legal next to a wall, but a boss hull is not.
// Find an actual flat open street, then register a test-only solid strip.
let street=null;
for(let Z=12.5;Z<97&&!street;Z+=3)for(let X=12.5;X<90&&!street;X+=3){
 const a=place(X,Z,0,1.03,'boss',true);
 if(!valid(a))continue;
 if(c.worldActorSweepPlan(X,Z,X+8,Z,c.enemyBodyRadius(a),0,true,true,c.enemyBodyHeight(a))&&
    valid(place(X+7,Z+1,0,1.03,'boss',true))&&valid(place(X+7,Z-1,0,1.03,'boss',true)))street={x:X,z:Z};
}
ok(street,'flat street fixture');
const big=place(street.x,street.z,0,1.03,'boss',true),narrow={x:street.x+6.65,z:street.z,feetY:0,grounded:true};
c.worldSolidBox([],street.x+7,0,street.z-1,street.x+7.5,5,street.z+1,[1,1,1]);
ok(valid(big),'legal large initial body');ok(!valid({...big,x:narrow.x,z:narrow.z}),'narrow target cannot fit boss');
ok(!c.worldSolidBodyCollision(narrow.x,narrow.z,.23,0,1.68),'player-sized target is legal');
game(big,{x:54.5,z:54.5,feetY:0});c.actor=big;
// Exercise the actual incremental search directly, to ensure the distant
// route terminates at a legal nearby pose rather than wasting its frontier.
let reached=false;
for(let j=0;j<fps*20;j++){
 c.game.t+=1/fps;const h=c.cityLocalHeading(big,narrow),ax=big.x,az=big.z;
 ok(h,'route heading');const step=Math.min(1.8/fps,h.cityStep??Infinity);
 c.enemyMove(big,h.dx*step,h.dz*step);ok(valid(big),'large physical hull');
 ok(Math.hypot(big.x-ax,big.z-az)<=step+1e-8,'large bounded movement');
 ok(ev('cityNavWork')<=24,'shared budget');
 if(Math.hypot(big.x-narrow.x,big.z-narrow.z)<.85){reached=true;break;}
}
const state=ev('cityNavStates.get(actor)');
console.log('NARROW GOAL',street,narrow,[big.x,big.z,big.feetY],state?.approachOnly,state?.expanded,reached);
ok(reached&&state?.route&&!state.failed,'distant large chassis can approach legal nearby node');
// Finish via the ordinary caller, then check no motion cycle at the wall.
let endTravel=0;
for(let j=0;j<fps*4;j++){
 c.game.t+=1/fps;const h=c.enemyHeading(big,narrow),ax=big.x,az=big.z,step=Math.min(1.8/fps,h.cityStep??Infinity);
 c.enemyMove(big,h.dx*step,h.dz*step);ok(valid(big),'large final hull');
 if(j>=fps*2)endTravel+=Math.hypot(big.x-ax,big.z-az);
}
ok(endTravel<.10&&Math.hypot(big.x-narrow.x,big.z-narrow.z)<1.85,'large chassis stable nearby arrival');
}
if(!process.env.CASE||process.env.CASE==='dense'){
 // Eight simultaneous arrivals of different sizes, from all directions on
 // a genuinely open flat patch. A stationary ninth robot occupies the goal.
 let hub=null;const specs=[[.42,'scout'],[.69,'brute'],[.47,'charger'],[.68,'warden'],[.53,'raider'],[.61,'artillery'],[.47,'sniper'],[.52,'shooter']];
 for(let Z=8.5;Z<100&&!hub;Z+=2)for(let X=8.5;X<100&&!hub;X+=2){
  const a=place(X,Z,0,.69,'brute');if(!valid(a))continue;
  const positions=specs.map(([r,t],i)=>place(X+3.5*Math.cos(i*Math.PI/4),Z+3.5*Math.sin(i*Math.PI/4),0,r,t));
  if(positions.every(a=>valid(a)&&c.worldActorSweepPlan(X,Z,a.x,a.z,c.enemyBodyRadius(a),0,true,true,c.enemyBodyHeight(a))?.feet===0))hub={x:X,z:Z,feetY:0,grounded:true,positions};
 }
 ok(hub,'open actual street for crowd');const crowd=hub.positions,block=place(hub.x,hub.z,0,.69,'brute');
 const all=[...crowd,block];all.forEach((a,i)=>a.id=100+i);game(crowd[0],{x:54.5,z:54.5,feetY:6});c.game.enemies=all;
 const travel=crowd.map(()=>0);
 for(let j=0;j<fps*14;j++){
  c.game.t+=1/fps;
  for(let i=0;i<crowd.length;i++){
   const a=crowd[i],h=c.enemyHeading(a,hub),X=a.x,Z=a.z,step=Math.min(1.8/fps,h.cityStep??Infinity);c.enemyMove(a,h.dx*step,h.dz*step);
   const moved=Math.hypot(a.x-X,a.z-Z);ok(moved<=step+1e-8,'crowd speed');ok(valid(a),'crowd support and hull');
   if(j>=fps*12)travel[i]+=moved;
   ok(ev('cityArrivalWork')<=24,'global arrival fan budget');
  }
  for(let i=0;i<all.length;i++)for(let k=i+1;k<all.length;k++){
   const a=all[i],b=all[k];ok(Math.hypot(a.x-b.x,a.z-b.z)>=c.enemyCrowdRadius(a)+c.enemyCrowdRadius(b)-.006-1e-7,'dense separation');
  }
 }
 console.log('DENSE',hub.x,hub.z,crowd.map(a=>[a.type,Math.hypot(a.x-hub.x,a.z-hub.z)]),travel);
 ok(crowd.every(a=>Math.hypot(a.x-hub.x,a.z-hub.z)<1.9),'all eight arrive at adjacent poses');
 ok(travel.every(v=>v<.10),'dense crowd stays stable');
 // Independent height / observation checks: an ally directly underneath a
 // valid goal must not be treated as a blocker, and no live player location
 // is consulted by the arrival selector itself.
 const a=place(x-2,z+1.5,6),below=place(x,z,0);game(a,{x:54.5,z:54.5,feetY:0});c.game.enemies=[a,below];
 ok(c.cityArrivalHeading(a,goal)===null,'other storey does not occupy goal');
 below.feetY=6;const h=c.cityArrivalHeading(a,goal);ok(h&&h.cityStep>0,'same storey occupies goal');
 c.game.p={x:x+1,z:z+1,feetY:6};const h2=c.cityArrivalHeading(a,goal);ok(h.dx===h2.dx&&h.dz===h2.dz&&h.cityStep===h2.cityStep,'hidden live player does not steer arrival selector');
 below.dead=true;ok(c.cityArrivalHeading(a,goal)===null,'dead body does not occupy goal');
 // Repeated queries at 120Hz cannot get a second fan budget in the same
 // 60Hz bucket. Exercise many simultaneous candidates without advancing.
 const pending=Array.from({length:32},(_,i)=>place(x-2,z+1.5,6));pending.forEach((v,i)=>v.id=200+i);
 below.dead=false;game(pending[0],{x:54.5,z:54.5,feetY:0});c.game.enemies=[...pending,below];
 for(const v of pending)c.cityArrivalHeading(v,goal);
 const used=ev('cityArrivalWork');ok(used===24,'simultaneous candidates exhaust but never exceed cap');
 c.game.t=1/120;for(const v of pending)c.cityArrivalHeading(v,goal);
 ok(ev('cityArrivalWork')===used,'second call within bucket has no fresh allowance');
 c.game.t=1/60;for(const v of pending)c.cityArrivalHeading(v,goal);
 ok(ev('cityArrivalWork')<=24&&ev('cityArrivalWork')>0,'next bucket resumes candidate work');
}
console.log('STAGE187',checks,'PASS');
