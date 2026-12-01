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
// Stage194: a nearby blocked ally is necessary, not sufficient. Test the
// real mover and the final short approach with a verified physical street.
function fixture(){
 const e={...place(X,Z,0,.42),id:1,speed:1.8},o={...place(X-.59,Z,0,.42),id:2,speed:1.8};
 game(e,{x:54.5,z:54.5,feetY:6});c.game.enemies=[e,o];c.game.t=1;c.actor=e;c.other=o;
 c.target={x:X+.60,z:Z,feetY:0,aiMemory:true};
 ev('cityTrafficIntent.set(other,{game,time:1,ux:1,uz:0,blocked:true})');
 ok(valid(e)&&valid(o),'valid fixture');return {e,o,p:c.target};
}
for(const fps of [30,60,120]){
 const {e,o,p}=fixture();let count=0;
 for(let n=0;n<fps;n++){
  c.game.t=1+n/fps;ev('cityTrafficIntent.set(other,{game,time:game.t,ux:1,uz:0,blocked:true})');
  const x=e.x,z=e.z;const did=c.cityTrafficFinishArrival(e,p,1/fps,c.game.t);
  if(did)count++;ok(valid(e),'arrival hull');ok(Math.hypot(e.x-x,e.z-z)<=e.speed/fps+1e-9,'arrival budget');ok(e.x<=p.x+1e-9,'never overshoot');ok(e.x>=x-1e-9,'no retreat');
 }
 ok(count>0&&e.x>X+.1,'relief actually moved');
}
for(const reason of ['not memory','stale','not blocked','direction away','other floor','other dead','other stunned','goal opposite','goal another floor','goal too far','goal reached','guard','boss','airborne','wrong sector','removed ally','wrong game','unrelated wall']){
 const {e,o,p}=fixture();
 switch(reason){
  case 'not memory':p.aiMemory=false;break;
  case 'stale':c.game.t=1.21;break;
  case 'not blocked':ev('cityTrafficIntent.get(other).blocked=false');break;
  case 'direction away':ev('cityTrafficIntent.get(other).ux=-1');break;
  case 'other floor':o.feetY=6;break;
  case 'other dead':o.dead=true;break;
  case 'other stunned':o.stun=1;break;
  case 'goal opposite':p.x=X-.60;break;
  case 'goal another floor':p.feetY=6;break;
  case 'goal too far':p.x=X+.71;break;
  case 'goal reached':p.x=X;break;
  case 'guard':e.guardPostId=1;break;
  case 'boss':e.boss=true;break;
  case 'airborne':e.airborne=true;break;
  case 'wrong sector':c.game.sector=99;break;
  case 'removed ally':c.game.enemies=[e];break;
  case 'wrong game':ev('cityTrafficIntent.get(other).game={}');break;
  case 'unrelated wall':ev('cityTrafficIntent.get(other).ux=0;cityTrafficIntent.get(other).uz=1');break;
 }
 ok(!c.cityTrafficFinishArrival(e,p,1/60,c.game.t),'reject '+reason);ok(e.x===X&&e.z===Z,'no movement '+reason);
}
{
 const {e,o,p}=fixture();c.worldSolidBox([],X+.32,0,Z-.5,X+.36,3,Z+.5,[1,1,1]);
 ok(!c.cityTrafficFinishArrival(e,p,1/60,c.game.t),'blocked static goal');ok(e.x===X,'no motion through wall');
}
console.log('STAGE194 ARRIVAL',checks,'PASS');
