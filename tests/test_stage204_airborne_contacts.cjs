'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const src=n=>fs.readFileSync(path.join(process.env.STAGE_SOURCE_ROOT||path.resolve(__dirname,'..'),'src',n),'utf8');
const N=26,grid=()=>Array.from({length:N},(_,z)=>Array.from({length:N},(_,x)=>x===0||z===0||x===N-1||z===N-1?1:0));
let checks=0;function check(a,m){assert.ok(a,m);checks++;}
const eTypes={scout:{radius:.48,hp:100,speed:2,damage:7,range:9,color:[1,.4,.2],score:1},
 brute:{radius:.76,hp:200,speed:1,damage:12,range:6,color:[.6,.3,.2],score:2},
 drone:{radius:.63,hp:100,speed:2,damage:7,range:9,color:[.3,.7,1],score:2}};
const c={Math,console,Number,Array,Set,Map,Float32Array,Int16Array,Int32Array,Int8Array,Uint8Array,
 mapSize:N,mapCells:grid(),mapRooms:[],glReady:false,touchOnly:false,worldMesh:null,worldChunks:[],mapFeatures:[],
 mapSizeValid:()=>true,TAU:Math.PI*2,sectorStyle:0,portal:{x:23.5,z:23.5},
 hypot:Math.hypot,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),rand:(a,b)=>(a+b)/2,
 pick:v=>v[0],enemies:eTypes,bossNames:['BOSS'],themes:[{accent:[1,.7,.3]}],
 save:{settings:{audio:false}},input:{jumpQueued:false},
 '$':()=>({textContent:'',style:{}}),sound:()=>{},toast:()=>{},
 game:{p:{x:2.5,z:2.5,feetY:0},enemies:[],nodes:[],devices:[],mission:{type:'purge',caches:[]},
  nodesDestroyed:0,sector:7,spawned:0,target:12,idCounter:0,portalReady:false},
 floorHeight:()=>0,floorHeightAtCell:()=>0,deckAtCell:()=>0,deckHeight:()=>0,supportHeight:()=>0,
 balconySpecs:[],midlevelSpecs:[],gallerySpecs:[],skyFeatureSpecs:[]};
vm.createContext(c);
for(const f of ['03-height-and-collision.js','04a-static-world-solids.js','13-enemy-navigation-spawn.js','13a-enemy-world-navigation.js','14-combat-raycast.js'])
 vm.runInContext(src(f),c,{filename:f});

const ev=s=>vm.runInContext(s,c);
const catalog=src('12-arsenal-and-game.js');
const profiles=vm.runInNewContext(catalog.slice(catalog.indexOf('const enemies='),catalog.indexOf('const bossNames='))+';({enemies,enemyBehaviorRole,ENDEMIC_AIR})');
c.enemies=profiles.enemies;c.enemyBehaviorRole=profiles.enemyBehaviorRole;c.ENDEMIC_AIR=profiles.ENDEMIC_AIR;
const ai=src('18-ai-and-abilities.js');vm.runInContext(ai.slice(ai.indexOf('function updateFlyingRobot('),ai.indexOf('function updateEnemies(')),c);
c.box=()=>{};c.ceilingHeight=()=>42;c.enemyCombatClear=()=>false;
const actor=(type,id,x,z,y,elite=false)=>({id,type,x,z,feetY:y,radius:c.enemies[type].radius*(elite?1.13:1),airborne:!!c.enemies[type].airborne||['drone','skyhunter','skyguard','stormray'].includes(type),hp:100,maxhp:100,elite,speed:c.enemies[type].speed,range:12,stun:1,attack:999,orbit:1});
function reset(){c.mapCells=grid();ev(`heightCells=new Float32Array(${N*N});deckCells=new Float32Array(${N*N});resetWorldSolids()`);c.game.enemies=[];c.game.p={x:2.5,z:2.5,feetY:12};c.game.t=0;c.game.sector=25;c.game.spawned=0;}
const steel=(...b)=>c.worldSolidBox([], ...b,[1,1,1]);
const types=['drone','skyhunter','skyguard','stormray',...Object.keys(profiles.ENDEMIC_AIR)];
const legal=e=>!c.collide(e.x,e.z,c.enemyBodyRadius(e))&&!c.worldSolidBodyCollision(e.x,e.z,c.enemyBodyRadius(e),e.feetY,c.enemyBodyHeight(e));
const separate=(a,b)=>a.feetY+c.enemyBodyHeight(a)<=b.feetY+.004||b.feetY+c.enemyBodyHeight(b)<=a.feetY+.004||Math.hypot(a.x-b.x,a.z-b.z)>=Math.max(c.enemyBodyRadius(a),c.enemyCrowdRadius(a))+Math.max(c.enemyBodyRadius(b),c.enemyCrowdRadius(b))-.00601;
const mode=process.env.CASE||'all',run=k=>mode==='all'||mode===k;
if(run('radius'))for(const type of types)for(const elite of [false,true])for(const reverse of [false,true]){
 reset();let a=actor(type,1,9,9,2,elite),b=actor('scout',2,11,9,2);
 if(reverse)[a,b]=[b,a];c.game.enemies=[a,b];
 const ar=c.worldActorBlockers(a,c.enemyBodyRadius(a),false,true)[0].radius,br=c.worldActorBlockers(b,c.enemyBodyRadius(b),false,true)[0].radius;
 check(Math.abs(ar-br)<1e-12,'asymmetric physical blocker '+type);
 for(let i=0;i<60;i++){const dx=Math.sign(b.x-a.x)*.04;c.enemyMove(a,dx,0);check(separate(a,b),'air/ground bodies overlap '+type);check(legal(a),'legal moving hull');}
}
if(run('vertical'))for(const type of types)for(const elite of [false,true])for(const fps of [30,60,120]){
 reset();const a=actor(type,1,9,9,.01,elite),b=actor('scout',2,9,9,a.feetY+c.enemyBodyHeight(a)+.025);c.game.enemies=[a,b];
 for(let i=0;i<20;i++){const y=a.feetY;c.game.t+=1/fps;c.updateFlyingRobot(a,c.game.p,1/fps);check(separate(a,b),'hover minimum crosses overhead actor '+type);check(a.feetY-y<=.15/fps*30+.000001,'bounded low recovery');check(legal(a),'valid static hull');}
 // Once blocker removed, recover towards the nominal hover height without snapping.
 b.dead=true;const y=a.feetY;c.updateFlyingRobot(a,c.game.p,1/fps);check(a.feetY>y,'resume ascent');
 reset();a.feetY=3;a.x=a.z=9;const top=a.feetY+c.enemyBodyHeight(a)+.006;steel(8,top,8,10,top+.1,10);c.game.enemies=[a];
 const before=a.feetY;c.updateFlyingRobot(a,c.game.p,1/fps);check(a.feetY>=before-1e-9,'contact margin must not reverse ascending motion');check(legal(a),'under beam');
}
if(run('mega')){
 reset();const a={...actor('drone',1,13,13,33),megaBoss:true,boss:true,stun:0},b=actor('drone',2,13,13,33-c.enemyBodyHeight(actor('drone',2,13,13,0))-.025);c.game.enemies=[a,b];c.game.p.feetY=12;
 c.updateFinalMegaBoss(a,c.game.p,1/120);check(separate(a,b),'Leviathan clamp must not cross lower aircraft');check(Math.abs(a.feetY-33)<=4.7/120+1e-9,'Leviathan vertical speed');
}
if(run('spawn'))for(const type of types)for(const elite of [false,true]){
 reset();steel(8,4.8,8,10,5,10);steel(8,0,8,10,2.8,10);
 let a=c.spawnEnemy(type,false,elite,{place:{x:9,z:9,feetY:5}});check(a&&a.airborne,'valid elevated spawn '+type);check(Math.abs(a.feetY-5.13)<1e-9,'checked elevation retained '+type);check(legal(a),'elevated hull legal');
 reset();const h=c.enemyBodyHeight(actor(type,1,9,9,0,elite));const id=c.game.idCounter; // ceiling check must reject without consuming an ID
 a=c.spawnEnemy(type,false,elite,{place:{x:9,z:9,feetY:42-h-.08}});check(!a&&c.game.idCounter===id,'out-of-ceiling spawn rejected');
}
console.log('STAGE204 AIRBORNE CONTACT',mode,checks,'PASS');
