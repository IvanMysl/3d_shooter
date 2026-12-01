'use strict';
// Stage135: landing dust is driven by actual downward collision speed.
// Both ordinary terrain and physical raised steel have a real contact test.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=process.env.STAGE_SOURCE_ROOT||path.resolve(__dirname,'..');
const src=name=>fs.readFileSync(path.join(root,'src',name),'utf8');
let checks=0;const ok=(v,s)=>{assert.ok(v,s);checks++};
const N=24;
const c={Math,Number,console,performance:{now:()=>1000},Float32Array,Int8Array,Int16Array,Int32Array,Uint8Array,Map,Set,
 mapSize:N,mapCells:Array.from({length:N},()=>Array(N).fill(0)),glReady:true,touchOnly:false,
 game:null,mpMatch:null,sectorStyle:14,worldMapBoss:false,TAU:2*Math.PI,hypot:Math.hypot,
 clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),rand:(a,b)=>a+(b-a)*.48,
 save:{settings:{audio:false,quality:2,flightVertical:1}},
 sound:()=>{},toast:()=>{},input:{keys:{},jumpQueued:false,jumpHeld:false},arsenalOpened:false,
 box:()=>{},SPRINT_ENERGY_DRAIN:1.8,flightSpeedMultiplier:()=>1,normalizeFlightThrottle:()=>1,
 mpCombatEmit:()=>{},addEventListener:()=>{},useAbility:()=>{},toggleArsenal:()=>{},switchWeapon:()=>{}
};
vm.createContext(c);
for(const file of ['03-height-and-collision.js','04a-static-world-solids.js','13-enemy-navigation-spawn.js',
 '13a-enemy-world-navigation.js','21d-multiplayer-movement.js','21g-multiplayer-flight-abilities.js',
 '14-combat-raycast.js'])vm.runInContext(src(file),c,{filename:file});
const ev=s=>vm.runInContext(s,c);
const p=(y=0,vy=0)=>({x:11.5,z:11.5,feetY:y,vy,grounded:false,flying:false,
 flightUnlocked:true,energy:100,maxEnergy:100,hp:100,walk:0,yaw:0,pitch:0,armor:30});
const cmd={mx:0,mz:0,yaw:0,pitch:0,s:false,j:false,u:false,dn:false};
function reset(){
 // Stage162 introduced 4.25m low-deck ceilings. Exercise the legacy
 // high-impact sequence on a real tall atrium (31), not a 2.1m feet cap.
 ev(`stage162Level=31;heightCells=new Float32Array(${N*N});deckCells=new Float32Array(${N*N});resetWorldSolids()`);
 c.game={p:null,enemies:[],particles:[],t:0,nodes:[],devices:[],mission:{type:'purge'}};
 c.touchOnly=false;c.save.settings.quality=2;c.input.keys={};c.input.jumpQueued=false;c.input.jumpHeld=false;
}
function land(y,mode='solo',startVy=0){
 const a=p(y,startVy);c.game.p=a;
 const startY=y;let count=0;
 for(let i=0;i<720&&!a.grounded;i++){
  if(mode==='solo')c.updateVertical(a,1/60);
  else c.mpMatchMove(a,cmd,1/30,[]);
  if(a.grounded)count=c.game.particles.length;
 }
 ok(a.grounded,`actor lands from ${startY} (${mode})`);
 return {a,count,fx:c.game.particles};
}
// All stable ground motion stays clean.
reset();let a=p(0);a.grounded=true;c.game.p=a;
for(let i=0;i<120;i++)c.updateVertical(a,1/60);
ok(c.game.particles.length===0,'no particles on standing or ground movement');
// Larger actual impact -> monotonic larger burst; short height -> none.
const results=[];
for(const h of [.15,.9,2,4,8,14]){
 reset();const r=land(h);results.push(r.count);
 for(const fx of r.fx){
  ok(fx.fxDust&&fx.fxBaseY===fx.y,'dust seeded at true contact surface');
  ok(fx.life>0&&fx.fxSize>.02&&fx.fxSize<.15,'bounded lifetime and size');
 }
 ok(r.fx.length<=40,'impact budget capped');
}
for(let i=1;i<results.length;i++)ok(results[i]>=results[i-1],`burst grows with fall height ${i}`);
ok(results.at(-1)>=results[2]+9,'high fall is visibly denser than a short drop');
// Impact on top of a solid elevated bridge must not burst at y=0.
reset();c.worldSolidBox([],11,2.50,11,12,2.65,12,[.35,.42,.48]);
let r=land(7);
ok(Math.abs(r.a.feetY-2.654)<.025,'lands on real steel top');
ok(r.count>=6,'metal landing emits');
for(const b of r.fx)ok(Math.abs(b.fxBaseY-2.694)<.03,'metal dust at the elevated landing, not terrain');
// FX update runs through shared lifecycle and may never sink into steel.
c.advanceSharedWorldFx(c.game,.6);
ok(c.game.particles.every(b=>b.life>0&&b.y>=b.fxBaseY-.001),'dust dissipates and does not fall through steel');
// No dust when dropping onto a living actor (not a physical floor).
reset();const scout={id:1,type:'scout',x:11.5,z:11.5,feetY:0,radius:.48,
 hp:100,maxhp:100,dead:false,airborne:false};c.game.enemies=[scout];
r=land(3);
ok(Math.abs(r.a.feetY-c.enemyBodyHeight(scout)-.004)<.02,'landing on live robot');
ok(r.count===0,'no false ground dust on a live robot');
// Flying up/down and other non-gravity movement never spawns dust.
reset();a=p(3);a.flying=true;c.game.p=a;c.input.flyDown=true;
for(let i=0;i<60;i++)c.updateVertical(a,1/60);
ok(c.game.particles.length===0,'descending with jetpack makes no impact plume');c.input.flyDown=false;
// PvP and local PvP practice use the same collision and dust emitter.
reset();r=land(10,'mp');ok(r.count>=12,'PvP falling produces the same dust');
reset();c.worldSolidBox([],11,2.50,11,12,2.65,12,[.35,.42,.48]);r=land(8,'mp');
ok(Math.abs(r.a.feetY-2.654)<.025&&r.count>=9,'PvP impact on steel, not floor below');
// Scaling options and budget: low quality/mobile fewer particles, no spam.
reset();const base=c.emitLandingDust({x:11.5,z:11.5,feetY:0},11);
reset();c.touchOnly=true;c.save.settings.quality=0;
const low=c.emitLandingDust({x:11.5,z:11.5,feetY:0},11);
ok(low<base&&low>0,'mobile and low quality particle cap');
reset();c.game.particles=Array.from({length:129},()=>({life:1}));
ok(c.emitLandingDust({x:11.5,z:11.5,feetY:0},20)===1,'never exceeds shared FX budget');
reset();ok(c.emitLandingDust({x:11.5,z:11.5,feetY:0},2.2)===0,'low-speed contacts do not produce dust');
// Remote PvP clients infer another operator's landing from existing snapshots.
// No new network message, no effect on the authoritative movement state.
reset();
ev(`mpRoom={hostPeer:'host'};mpMatchSafeState=data=>data.actors;
 mpMatch={active:true,token:'dust',host:false,self:0,lastSnapshot:-1,lastFromHost:0,
  actors:new Map([[0,{id:0,p:{x:9.5,z:9.5,feetY:0,hp:100,armor:30},samples:[]}],
   [1,{id:1,p:{x:11.5,z:11.5,feetY:3,hp:100,armor:30},samples:[]}]]),
  settings:{equipment:'free'}};`);
const snapshot=(tick,guest)=>({kind:'mp3-state',token:'dust',tick,
 actors:[{id:0,x:9.5,z:9.5,h:0,vy:0,g:1,fl:0,sh:0,cd:[0,0,0,0],hp:100,ar:30,gun:0,rs:0,k:0,d:0,iv:0,e:100},
 {id:1,x:11.5,z:11.5,h:guest.h,vy:guest.vy,g:guest.g?1:0,fl:guest.fl?1:0,sh:0,cd:[0,0,0,0],
  hp:100,ar:30,gun:0,rs:0,k:0,d:0,iv:0,e:100}]});
c.mpMatchFast('host',snapshot(1,{h:3,vy:-9,g:0}));
ok(c.game.particles.length===0,'guest does not invent dust midair');
c.mpMatchFast('host',snapshot(2,{h:0,vy:0,g:1}));
ok(c.game.particles.length>=9,'guest sees remote actor landing');
const remoteCount=c.game.particles.length;
c.mpMatchFast('host',snapshot(3,{h:0,vy:0,g:1}));
ok(c.game.particles.length===remoteCount,'repeated grounded snapshots do not duplicate dust');
ev('mpMatch.actors.get(1).lastLandingSnapshot={g:false,vy:-10,x:11.5,z:11.5,h:3};');
c.mpMatchFast('host',snapshot(4,{h:0,vy:0,g:1,fl:1}));
ok(c.game.particles.length===remoteCount,'jetpack snapshots never create false landing dust');
ev('mpMatch.actors.get(1).lastLandingSnapshot={g:false,vy:-10,x:5,z:5,h:3};');
c.mpMatchFast('host',snapshot(5,{h:0,vy:0,g:1}));
ok(c.game.particles.length===remoteCount,'teleports are not misreported as landings');

console.log(`Stage135 landing dust: ${checks} PASS, count by height ${results.join(',')}, normal ${base}, mobile-low ${low}`);
