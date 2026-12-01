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
const goal={x:C+towers[5].dx-2.45,z:C+towers[5].dz+2.45,feetY:0,grounded:true};
const start={x:C+towers[4].dx-2.45,z:C+towers[4].dz+2.45,feetY:0};
const catalogText=read('12-arsenal-and-game.js');const catalog=vm.runInNewContext(catalogText.slice(catalogText.indexOf('const enemies='),catalogText.indexOf('const bossNames='))+';({enemies,enemyBehaviorRole})');
c.enemyBehaviorRole=catalog.enemyBehaviorRole;
const profile=(type,elite)=>({...make(start.x,start.z,0,catalog.enemies[type].radius*(elite?1.13:1)),type,elite});
const mode=process.env.CASE||'all';
if(mode==='all'||mode==='memo'){
 const exact=c.cityNavSweep, cached=c.cityNavSearchSweep;
 let totalOld=0,totalNew=0;
 for(const [type,elite] of [['scout',false],['warden',true],['bastion',true],['brute',true]]){
  const actor=profile(type,elite);game(actor,goal);c.cityNavRefresh();
  function search(useCache){
   let calls=0,peak=0;c.cityNavSweep=(...a)=>{calls++;return exact(...a);};
   if(cached)c.cityNavSearchSweep=useCache?cached:c.cityNavSweep;
   const s=c.cityNavBegin(actor,goal);let work=0;
   try{while(!s.route&&!s.failed){work+=c.cityNavExpand(s,2);peak=Math.max(peak,s.edgeMemo?.size||0);ok(peak<=2048,'memo bounded');}
    ok(!s.edgeMemo?.size,'memo released on completion or failure');
    return {calls,peak,expanded:s.expanded,work,failed:s.failed,route:JSON.stringify(s.route)};
   }finally{c.cityNavSweep=exact;if(cached)c.cityNavSearchSweep=cached;}
  }
  const old=search(false),fresh=search(true);totalOld+=old.calls;totalNew+=fresh.calls;
  ok(old.route===fresh.route&&old.expanded===fresh.expanded&&old.work===fresh.work&&old.failed===fresh.failed,'search result identical');
  ok(!fresh.failed&&fresh.peak>0,'real long path uses bounded memo');
  console.log('MEMO',type,elite,old.calls,fresh.calls,'expanded',fresh.expanded,'peak',fresh.peak,'route',JSON.parse(fresh.route).length);
 }
 console.log('TOTAL',totalOld,totalNew);ok(totalNew<totalOld*.8,'at least 20 percent fewer exact static sweeps');
}
if(mode==='all'||mode==='queue'){
 const target={x,z,feetY:6,grounded:true},actors=Array.from({length:12},(_,i)=>({...make(x,z,0),id:i+1}));
 game(actors[0],target);c.game.enemies=actors.slice();
 for(const a of actors)c.cityLocalHeading(a,target);
 const pending=[...ev('cityNavWaiting')];ok(pending.length>=3,'deferred searches exist');
 const [removed,changed,kept]=pending;const prior=[removed.expanded,changed.expanded,kept.expanded];
 c.game.enemies=c.game.enemies.filter(a=>a!==removed.owner);changed.owner.radius*=1.8;
 c.game.t=1/60;c.cityNavRefresh();
 ok(removed.expanded===prior[0]&&!ev('cityNavWaiting').has(removed),'removed living actor does not consume budget');
 ok(changed.expanded===prior[1]&&!ev('cityNavWaiting').has(changed),'obsolete chassis does not consume budget');
 ok(kept.expanded>prior[2],'valid next actor receives work');
 c.cityLocalHeading(changed.owner,target);c.actor=changed.owner;ok(ev('cityNavStates.get(actor)')!==changed,'changed chassis begins fresh search');
 const seekers=Array.from({length:12},(_,i)=>({...make(x-2,z+1.5,6),id:i+100}));const block=make(x,z,6);
 game(seekers[0],target);c.game.enemies=[...seekers,block];const original=c.cityStandingPose;c.cityStandingPose=()=>false;
 try{for(const a of seekers)c.cityArrivalHeading(a,target);
  const queued=[...ev('cityArrivalQueue').keys()];ok(queued.length>=3,'pending arrival fans');
  const [a,b,d]=queued;c.game.enemies=c.game.enemies.filter(o=>o!==a);b.radius*=1.8;c.game.t=1/60;c.cityNavRefresh();
  ok(!ev('cityArrivalQueue').has(a)&&!ev('cityArrivalReserved').has(a),'removed arrival owner no reservation');
  ok(!ev('cityArrivalQueue').has(b)&&!ev('cityArrivalReserved').has(b),'changed profile no reservation');
  ok(ev('cityArrivalReserved').has(d),'valid fan receives reservation');
 }finally{c.cityStandingPose=original;}
}
// Exact directed identity, including null results and distinct foot levels.
if(mode==='all'||mode==='memo'){
 const actor=profile('scout',false);game(actor,goal);const s=c.cityNavBegin(actor,goal),exact=c.cityNavSweep;
 let calls=0;c.cityNavSweep=(state,a,X,Z)=>{calls++;return a.y===6?null:{feet:a.y,grounded:true};};
 try{
  const a={x:20,z:21,y:0},b={x:20,z:21,y:6};
  ok(c.cityNavSearchSweep(s,a,20.49,21).feet===0,'ground edge');
  ok(c.cityNavSearchSweep(s,a,20.49,21).feet===0&&calls===1,'exact repeated edge reused');
  ok(c.cityNavSearchSweep(s,b,20.49,21)===null&&calls===2,'different floor not aliased');
  ok(c.cityNavSearchSweep(s,b,20.49,21)===null&&calls===2,'failed edge memoized');
  ok(c.cityNavSearchSweep(s,{x:20.49,z:21,y:0},20,21).feet===0&&calls===3,'reverse edge evaluated independently');
  ok(c.cityNavSearchSweep(s,{x:20,z:21,y:0.000001},20.49,21).feet===.000001&&calls===4,'nearby height not rounded');
  const short={...s,long:false};c.cityNavSearchSweep(short,a,20.49,21);c.cityNavSearchSweep(short,a,20.49,21);ok(calls===6,'short search remains uncached');
 }finally{c.cityNavSweep=exact;}
}
if(mode==='all'||mode==='revision'){
 const actor=profile('warden',true);game(actor,goal);c.cityLocalHeading(actor,goal);c.actor=actor;const s=ev('cityNavStates.get(actor)');
 ok(s?.edgeMemo?.size>0,'memo populated');
 c.worldSolidBox([],actor.x+.1,0,actor.z-.4,actor.x+.2,3,actor.z+.4,[1,1,1]);
 c.game.t+=1/60;c.cityNavRefresh();ok(!ev('cityNavStates.has(actor)'),'new solid invalidates route and memo');
 c.cityLocalHeading(actor,goal);const fresh=ev('cityNavStates.get(actor)');ok(fresh!==s,'fresh search after geometry revision');
 c.glReady=false;c.game.t+=1/60;c.cityNavRefresh();ok(!ev('cityNavStates.has(actor)'),'renderer/physics mode transition invalidates search');
}
console.log('STAGE190 SEARCH',checks,'PASS');
