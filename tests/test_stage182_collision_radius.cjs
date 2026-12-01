'use strict';
// Stage182: regression tests for a single consistent robot hull radius.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=process.env.STAGE_SOURCE_ROOT||path.resolve(__dirname,'..');
const src=n=>fs.readFileSync(path.join(root,'src',n),'utf8');
const N=15;let checks=0,draw=[];
const check=(v,label)=>{assert.ok(v,label);checks++;};
const c={Math,Number,console,Set,Map,Float32Array,Int8Array,Int16Array,Int32Array,Uint8Array,
 touchOnly:false,mapSize:N,mapCells:Array.from({length:N},()=>Array(N).fill(0)),glReady:true,
 worldSolidGrid:[],worldSolidCount:0,game:null,mpMatch:null,sectorStyle:14,worldMapBoss:false,SPRINT_ENERGY_DRAIN:1.8,
 TAU:Math.PI*2,hypot:Math.hypot,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),
 save:{settings:{audio:false}},sound:()=>{},toast:()=>{},burst:()=>{},box:(...a)=>draw.push(a),
 input:{},addEventListener:()=>{},useAbility:()=>{},toggleArsenal:()=>{},switchWeapon:()=>{},arsenalOpened:false,navField:null,navClock:0};
vm.createContext(c);
for(const n of ['03-height-and-collision.js','04a-static-world-solids.js',
 '13-enemy-navigation-spawn.js','13a-enemy-world-navigation.js','14-combat-raycast.js','15-mission-system.js','21d-multiplayer-movement.js','21g-multiplayer-flight-abilities.js'])
 vm.runInContext(src(n),c,{filename:n});
const ev=s=>vm.runInContext(s,c);
function reset(){
 c.mapCells=Array.from({length:N},()=>Array(N).fill(0));
 ev(`heightCells=new Float32Array(${N*N});deckCells=new Float32Array(${N*N});
   resetWorldSolids();enemyNavMask=null;navField=null;
   if(typeof groundChassisRevision!=='undefined'){
     groundChassisRevision=null;groundChassisCache.clear();
   }`);
 c.game={nodes:[],devices:[],nodesDestroyed:0,mission:{type:'purge'},enemies:[],
  p:{x:10.5,z:5.5,feetY:0},t:0};draw=[];
}
// The Stage181 controller passed nominal*.45/.50 to enemyMove. A scout with
// radius .48 therefore used .216 rather than the physical .22m circle.
// Use real wall/steel/terrain code, NOT mocked collision predicates.
const steel=(...b)=>c.worldSolidBox([], ...b,[1,1,1]);
const actor=(radius,boss=false,airborne=false)=>({id:1,x:5.5,z:5.5,feetY:airborne?.45:0,
 radius,boss,airborne,type:boss?'boss':airborne?'drone':'scout',maxhp:100,hp:100,orbit:1});
const legal=e=>!c.collide(e.x,e.z,c.enemyBodyRadius(e))&&
 !c.worldSolidBodyCollision(e.x,e.z,c.enemyBodyRadius(e),e.feetY,c.enemyBodyHeight(e));
reset();c.mapCells[5][6]=1;
let e=actor(.48);c.game.enemies=[e];
c.enemyMove(e,.42,0,e.radius*.45);
check(legal(e),'Stage181 regression: full scout circle must stay outside wall');
check(e.x<=6-c.enemyBodyRadius(e)+.0001,'wall face clearance');
reset();steel(6,0,4,6.025,4,7);e=actor(.48);c.game.enemies=[e];
c.enemyMove(e,.42,0,e.radius*.45);
check(legal(e),'Stage181 regression: full scout circle must stay outside steel');
// A narrow route that fits the older boss planning radius (.4635m) but
// not its actual .515m walking radius must not be advertised as traversable.
reset();c.glReady=true;steel(6,0,5.0,8,5.5,5.01);steel(6,0,5.99,8,5.5,6.0);
e=actor(1.03,true);e.x=4.5;c.game.enemies=[e];
check(Math.abs(c.enemyBodyRadius(e)-.515)<1e-12,'boss planning radius equals established walking radius');
check(!c.enemyCanOccupy(e,7,5.5,.4635),'narrow boss position rejected even with stale radius');
check(!c.enemyPathClear(e,9,5.5),'narrow corridor rejects actual boss body');
check(!c.enemyDirectRoute(e,{x:9,z:5.5,feetY:0}),'direct route rejects narrow boss corridor');
// Every profile uses the same footprint in direct checks and live movement;
// even a stale explicit radius, or malformed numeric argument, cannot shrink it.
for(const radius of [.18,.3,.4,.48,.51,.68,.82,1.03,1.31,1.5])for(const boss of [false,true])for(const air of [false,true]){
 const bot=actor(radius,boss,air);const r=c.enemyBodyRadius(bot);
 check(Number.isFinite(r)&&r>=.22,'finite minimum radius');
 check(r>=(air?Math.min(.67,radius*.78):radius*(boss?.5:.45))-1e-10,'preserve legacy full radius');
 check(c.enemyMovementRadius(bot,.01)===r&&c.enemyMovementRadius(bot,NaN)===r&&c.enemyMovementRadius(bot,Infinity)===r,'reject smaller/invalid overrides');
 check(c.enemyMovementRadius(bot,r+.1)===r+.1,'preserve explicit larger clearance');
 if(!air)check(c.upperDeckProfile(bot).radius>=r-1e-10,'rounded graph never smaller');
 for(const gl of [false,true])for(const obstacle of ['wall','steel','corner','crowd']){
  if(!gl&&obstacle!=='wall'&&obstacle!=='crowd')continue;
  reset();c.glReady=gl;
  if(obstacle==='wall')for(let z=3;z<=8;z++)c.mapCells[z][6]=1;
  if(obstacle==='steel')steel(6,0,3,6.018,5,8);
  if(obstacle==='corner')steel(6,0,6,6.018,5,6.018);
  const a=actor(radius,boss,air);a.x=6-r-.15;a.z=obstacle==='corner'?6-r-.15:5.5;
  c.game.enemies=[a];
  if(obstacle==='crowd'){
   const other=actor(.51,false,air);other.id=2;other.x=a.x+c.enemyCrowdRadius(a)+c.enemyCrowdRadius(other)+.12;other.z=a.z;
   c.game.enemies.push(other);
  }
  check(legal(a),'fixture starts with clear full body');
  const x=a.x,z=a.z;
  c.enemyMove(a,NaN,1,.01);c.enemyMove(a,Infinity,0,.01);
  check(a.x===x&&a.z===z,'invalid displacement ignored');
  for(let i=0;i<36;i++){
   c.enemyMove(a,.035,obstacle==='corner'?.035:0,.01);
   check(legal(a),`full physical hull: ${radius}/${boss}/${air}/${gl}/${obstacle}/${i}`);
   if(obstacle==='crowd')check(Math.hypot(a.x-c.game.enemies[1].x,a.z-c.game.enemies[1].z)>=c.enemyCrowdRadius(a)+c.enemyCrowdRadius(c.game.enemies[1])-.00601,'crowd separation retained');
  }
 }
}
// A true passage just wider than the existing scout hull stays traversable;
// the fix must not artificially inflate the body into the crowd radius.
reset();c.glReady=true;steel(3,0,5.27,8,4,5.279);steel(3,0,5.721,8,4,5.73);
e=actor(.48);c.game.enemies=[e];const before=e.x;
for(let i=0;i<20;i++){c.enemyMove(e,.045,0);check(legal(e),'narrow corridor remains legal');}
check(e.x>before+.89,'narrow corridor remains traversable');
console.log('STAGE182 CONSISTENT COLLISION:',checks,'PASS (real wall, steel, corner, crowd, narrow corridor)');
