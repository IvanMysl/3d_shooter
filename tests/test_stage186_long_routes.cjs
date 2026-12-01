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
// These exact X/Z coordinates are the real start and landing of a helical staircase.
const p={x,z,feetY:6,grounded:true};let e=make(x,z,0);game(e,p);
ok(!c.enemyDirectRoute(e,p),'different-floor same-column route cannot shortcut');
e=make(x,z,6);game(e,{x,z,feetY:0,grounded:true});
ok(!c.enemyDirectRoute(e,c.game.p),'upper-to-lower same-column is not a physical shortcut');
const mode=process.env.NAV_TEST||'all';
if(process.env.CANVAS)c.glReady=false;
function follow(e,p,fps=60,seconds=36){
 game(e,p);let count=0;
 for(let i=0;i<fps*seconds;i++){
  c.game.t+=1/fps;
  const h=c.enemyHeading(e,p),x0=e.x,z0=e.z,y0=e.feetY;
  const step=Math.min((Number(process.env.SPEED)||1.8)/fps,h.cityStep??Infinity);
  c.enemyMove(e,h.dx*step,h.dz*step);
  ok(Math.hypot(e.x-x0,e.z-z0)<=step+1e-8,'motion budget');
  ok(!c.collide(e.x,e.z,c.enemyBodyRadius(e))&&!c.worldSolidBodyCollision(e.x,e.z,c.enemyBodyRadius(e),e.feetY,c.enemyBodyHeight(e)),'physical hull');
  ok(Math.abs(e.feetY-y0)<=.24501+1e-8,'legal step');
  ok(ev('cityNavWork')<=24,'weighted search budget');
  ok(Math.abs(c.worldActorGround(e.x,e.z,c.enemyBodyRadius(e),e.feetY)-e.feetY)<.05,'supported feet');
  if(Math.hypot(e.x-p.x,e.z-p.z)<.90&&Math.abs(e.feetY-p.feetY)<.35)return i+1;
  if(i%180===0&&process.env.DEBUG_NAV)console.log(i,e.x,e.z,e.feetY,ev('cityNavWork'),h);
 }
 console.log('UNREACHED',e,p);return 0;
}
// Distant physical goals across the real city. Use the same movement engine.
if(!['scheduler','height'].includes(process.env.NAV_TEST))for(const [i,j,a,b] of [[0,6,0,0],[0,6,0,6],[0,6,6,0],[0,6,6,6],[4,5,0,0],[0,3,0,0],[0,3,6,6],[4,5,12,6],[0,6,12,12],[0,6,0,12]]){
 const A=towers[i],B=towers[j];const e=make(C+A.dx-2.45,C+A.dz+2.45,a),p={x:C+B.dx-2.45,z:C+B.dz+2.45,feetY:b,grounded:true};
 if(process.env.PAIR&&process.env.PAIR!==[i,j,a,b].join(','))continue;
 const n=follow(e,p,60,120);console.log('DISTANT',A.id,B.id,a,b,n);ok(n>0,'distant arrival');
}
if(!['scheduler','height'].includes(process.env.NAV_TEST))console.log('STAGE186 LONG ROUTE',checks,'PASS');

if(!process.env.PAIR){
 if(process.env.NAV_TEST!=='height'){
 // Mixed local and long requests: long pops are weighted three times more.
 const remote={x:C+towers[3].dx-2.45,z:C+towers[3].dz+2.45,feetY:0,grounded:true};
 const actors=Array.from({length:12},(_,i)=>({...make(x,z,0),id:i+1}));
 game(actors[0],remote);c.game.enemies=actors;
 const target=(i)=>i%2===0?remote:{x,z,feetY:6,grounded:true};
 const states=()=>actors.map(a=>{c.actor=a;return ev('cityNavStates.get(actor)');});
 for(let j=0;j<24;j++){
  c.game.t=j/60;actors.forEach((a,i)=>c.cityLocalHeading(a,target(i)));
  ok(ev('cityNavWork')<=24,'mixed budget');
 }
 const result=states();ok(result.every((a,i)=>a&&a.expanded>0&&a.long===(i%2===0)),'all mixed requests served');
 console.log('MIXED EXPANSIONS',result.map(s=>s.expanded));
 // Deferred dead requests are not expanded again.
 const i=result.findIndex(s=>ev('cityNavWaiting').has(s));ok(i>=0,'deferred actor');
 const dead=result[i],expanded=dead.expanded;actors[i].dead=true;c.game.t+=1/60;
 c.cityLocalHeading(actors[(i+1)%actors.length],target((i+1)%actors.length));
 ok(dead.expanded===expanded&&!ev('cityNavWaiting').has(dead),'dead work removed');
 // A genuinely distant observation changing floors inside the same tower
 // does not destroy its unchanged street leg; a changed tower does.
 let e=make(x,z,0);const upper={...remote,feetY:6};game(e,upper);c.actor=e;
 c.cityLocalHeading(e,upper);const leg=ev('cityNavLegs.get(actor)'),state=ev('cityNavStates.get(actor)');
 ok(leg?.kind==='entry'&&state.ty===0,'ground entry portal');c.game.t+=1/60;
 c.cityLocalHeading(e,{...upper,feetY:12});ok(ev('cityNavLegs.get(actor)')===leg&&ev('cityNavStates.get(actor)')===state,'unchanged street leg');
 const dest=towers[2];c.game.t+=1/60;c.cityLocalHeading(e,{x:C+dest.dx-2.45,z:C+dest.dz+2.45,feetY:6,grounded:true});
 ok(ev('cityNavLegs.get(actor)')!==leg,'changed tower cancels entry leg');
 }
 // Gradual stair movement: use actual supported poses from the same sweeper.
 let e=make(x,z,6);game(e,{x,z,feetY:0});c.actor=e;let q={x,z,feetY:0,grounded:true};
 c.cityLocalHeading(e,q);const initial=ev('cityNavStates.get(actor)');let maxY=0;
 for(let j=1;j<=75;j++){
  const nx=x+j*.03,pose=c.worldActorSweepPlan(q.x,q.z,nx,z,.23,q.feetY,true,true,1.68);
  ok(pose,'legal moving stair target');q={x:nx,z,feetY:pose.feet,grounded:true};c.game.t+=1/60;
  c.cityLocalHeading(e,q);maxY=Math.max(maxY,q.feetY);
  if(q.feetY<=.90)ok(ev('cityNavStates.get(actor)')===initial,'gradual stair goal retains bounded snapshot');
  if(q.feetY>.90)break;
 }
 ok(maxY>.35,'vertical drift exercised');c.game.t+=1/60;c.cityLocalHeading(e,{x,z,feetY:12,grounded:true});
 ok(ev('cityNavStates.get(actor)')!==initial,'abrupt storey change resets snapshot');
 console.log('STAGE186 SCHEDULER AND MOVING HEIGHT',checks,'PASS');
}
