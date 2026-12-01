'use strict';
// Stage183: movement budget and renderer-independent route regressions.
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
const mode=process.env.NAV_TEST||'all';
const run=name=>mode==='all'||mode===name;
const measure=(e,dx,dz)=>{
 const original=c.moveEntity;let distance=0,calls=0;
 // Independent observer: each invocation's actual displacement, including
 // partial movement. This lower bound detects the previous double allowance.
 c.moveEntity=(a,x,z,r,m)=>{const X=a.x,Z=a.z;const result=original(a,x,z,r,m);
  distance+=Math.hypot(a.x-X,a.z-Z);calls++;return result;};
 try{c.enemyMove(e,dx,dz);}finally{c.moveEntity=original;}
 return {distance,calls};
};
if(run('budget')){
 reset();c.glReady=true;steel(6,0,2,6.02,5,12);
 let e=actor(.48);e.x=5.72;c.game.enemies=[e];
 let result=measure(e,.16,.08);
 check(result.calls===2,'fixture exercises partial step plus detour');
 check(result.distance<=Math.hypot(.16,.08)+1e-8,'double movement allowance: '+JSON.stringify(result));
 check(legal(e),'detour retains full hull');
 for(const gl of [false,true])for(const radius of [.42,.48,.69,1.03])for(const delta of [.013,.025,.05,.1,.18,.39]){
  reset();c.glReady=gl;steel(6,0,2,6.02,5,12);
  const e=actor(radius,radius===1.03);e.x=6-c.enemyBodyRadius(e)-.025;c.game.enemies=[e];
  for(let i=0;i<25;i++){
   const dx=delta*Math.cos(i*.17),dz=delta*Math.sin(i*.17);
   const r=measure(e,dx,dz);check(r.distance<=delta+1e-8,'travel bound');check(legal(e),'wall hull');
  }
 }
}
if(run('canvas')){
 reset();c.glReady=false;steel(5.98,0,3,6.02,5,8);
 const e=actor(.48);c.game.enemies=[e];
 const target={x:7.5,z:5.5,feetY:0};
 check(c.enemyPathClear(e,target.x,target.z)===false,'exact route fixture blocked');
 check(c.enemyDirectRoute(e,target)===false,'Canvas cannot shortcut through registered steel');
 check(c.enemyNavEdge(5,5,6,5)===false,'Canvas ground graph cannot traverse registered steel');
 const f=c.groundChassisField(e,target);
 check(f[5*N+5]>2&&f[5*N+5]<32767,'physical ground graph detours around steel');
 // A real upper deck on both sides of a thin tall rail. The legacy Canvas
 // shortcut ignored the registered mesh, although movement was blocked.
 reset();c.glReady=false;ev(`for(let z=3;z<10;z++)for(let x=3;x<10;x++)deckCells[z*mapSize+x]=2.2;`);
 steel(5.98,2.2,3,6.02,5,8);
 check(c.upperDeckEdgeClear(5,5,6,5,2.2)===false,'Canvas upper graph cannot traverse registered rail');
 check(c.upperDeckEdgeClear(5,8,6,8,2.2)===true,'clear upper graph remains passable');
}
if(run('detours')){
 for(const gl of [false,true])for(const fps of [30,60,120])for(const side of [-1,1]){
  reset();c.glReady=gl;steel(5.98,0,3,6.02,5,8);
  const e=actor(.48);e.x=3.5;e.z=5.5;e.orbit=side;c.game.enemies=[e];c.game.p={x:10.5,z:5.5,feetY:0};
  c.rebuildNavigation();let reached=false;
  for(let i=0;i<fps*16;i++){
   const h=c.enemyHeading(e,c.game.p),d=1.8/fps;
   const r=measure(e,h.dx*d,h.dz*d);check(r.distance<=d+1e-8,'detour bound');check(legal(e),'detour hull');c.game.t+=1/fps;
   if(Math.hypot(e.x-c.game.p.x,e.z-c.game.p.z)<1){reached=true;break;}
  }
  check(reached,`steel route reached at ${fps} FPS ${gl} ${side}: ${e.x},${e.z}`);
 }
}
console.log('STAGE183 NAVIGATION:',mode,checks,'PASS');
