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

// Actual city search queue; leave live requests intact, expire only inactive ones.
const target={x,z,feetY:6,grounded:true};
const actors=Array.from({length:12},(_,i)=>({...make(x,z,0),id:i+1}));
game(actors[0],target);c.game.enemies=actors.slice();
for(const a of actors)c.cityLocalHeading(a,target);
const pending=[...ev('cityNavWaiting')];ok(pending.length>=4,'deferred real requests exist');
const [dead,removed,changed,kept]=pending;
const before=pending.map(s=>s.expanded),budget=ev('cityNavWork'),tick=ev('cityNavTick');
dead.owner.dead=true;removed.owner.hp=100;c.game.enemies=c.game.enemies.filter(a=>a!==removed.owner);changed.owner.radius*=1.8;
c.cityNavEndFrame(c.game);
ok(pending.every((s,i)=>s.expanded===before[i]),'cleanup runs no expansions');
ok(ev('cityNavWork')===budget&&ev('cityNavTick')===tick,'no budget/tick change');
for(const s of [dead,removed,changed]){ok(!ev('cityNavWaiting').has(s)&&s.cancelled,'obsolete queued request released');c.actor=s.owner;ok(!ev('cityNavStates.has(actor)'),'obsolete weak state released');}
ok(ev('cityNavWaiting').has(kept)&&!kept.cancelled,'fresh live request preserved');
c.game.t=.16;c.cityNavEndFrame(c.game);ok(ev('cityNavWaiting.size')===0,'inactive queue released without another heading');
c.actor=kept.owner;ok(ev('cityNavStates.get(actor)')===kept&&!kept.cancelled,'live partial search is resumable');
c.cityLocalHeading(kept.owner,target);ok(ev('cityNavStates.get(actor)')===kept,'renewed request resumes original search');
// Arrival fans use their original per-bucket budget; freeing a removed actor
// must only return unused reserved work, never exceed the global allowance.
const seekers=Array.from({length:12},(_,i)=>({...make(x-2,z+1.5,6),id:i+100})),block=make(x,z,6);
game(seekers[0],target);c.game.enemies=[...seekers,block];const original=c.cityStandingPose;c.cityStandingPose=()=>false;
try{
 for(const a of seekers)c.cityArrivalHeading(a,target);
 ok(ev('cityArrivalQueue.size')>3,'arrival queue fixture');
 c.game.t=1/60;c.cityNavRefresh();const reserved=[...ev('cityArrivalReserved')].filter(([,n])=>n>0);ok(reserved.length>=2,'at least two reserved fans');
 const [a,n]=reserved[0],[b,m]=reserved[1];const pool=ev('cityArrivalUnreserved'),work=ev('cityArrivalWork');a.dead=true;
 c.cityNavEndFrame(c.game);ok(!ev('cityArrivalReserved').has(a),'dead reserved fan released');ok(ev('cityArrivalUnreserved')===pool+n,'only unused slots returned');ok(ev('cityArrivalReserved').get(b)===m,'live reserved fan unchanged');ok(ev('cityArrivalWork')===work,'cleanup performs no fan work');
 c.game.t=.5;c.cityNavEndFrame(c.game);ok(!ev('cityArrivalQueue.size')&&!ev('cityArrivalReserved.size'),'expired arrival queues and reservations released');ok(ev('cityArrivalUnreserved')===24,'all unused slots reclaimed');
 for(const a of seekers.filter(a=>!a.dead))c.cityArrivalHeading(a,target);
 ok(ev('cityArrivalQueue.size')>0,'fresh fan work after expiry');c.cityNavigationLeave();
 ok(!ev('cityNavRevision')&&!ev('cityNavWaiting.size')&&!ev('cityArrivalQueue.size')&&!ev('cityArrivalReserved.size'),'leave resets all pending work and old world reference');
 ok(ev('cityArrivalUnreserved')===24&&ev('cityNavWork')===0&&ev('cityArrivalWork')===0,'new world starts with clean budgets');
}finally{c.cityStandingPose=original;}
console.log('STAGE203 LIFECYCLE',checks,'PASS');
