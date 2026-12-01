'use strict';
// Exercises the REAL shipping functions and renderer blocks, not replicas.
// Regression: a robot standing on a high deck must never leave its legs,
// shoulder armor or telegraph warnings at absolute y=0.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'../src');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const env=read('06-world-environment.js');
const vis=env.slice(env.indexOf('function enemyVisualFloor('));
assert(vis.startsWith('function enemyVisualFloor('));
const gpu=read('10-first-person-render.js');
const gpuA=gpu.indexOf('for(const enemy of g.enemies){if(enemy.dead)continue;');
const gpuB=gpu.indexOf('// Detached robot armor',gpuA);
assert(gpuA>=0&&gpuB>gpuA);
const gpuBlock=gpu.slice(gpuA,gpuB);
const can=read('11-fallback-render.js');
const canA=can.indexOf('for(const e of g.enemies)if(!e.dead&&e.telegraph>0&&e.lockTarget){');
const canB=can.indexOf('// Third boss phase:',canA);
assert(canA>=0&&canB>canA);
const canBlock=can.slice(canA,canB);
let checks=0;
function check(v,label){assert.ok(v,label);checks++}
function near(a,b,label,eps=1e-7){check(Math.abs(a-b)<eps,`${label}: ${a} vs ${b}`)}
const geom=Object.fromEntries(['orb','bevel','cube','pylon','ring'].map(x=>[x,x]));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const floorHeight=(x,z)=>7.5+x*.01-z*.005; // distinguish fallback from literal zero
function rig(e,{quality=2,p={x:0,z:-4},t=1.9}={}){
 const calls=[],c={Math,Number,save:{settings:{quality}},geom,
 floorHeight, hypot:Math.hypot, draw:(...args)=>calls.push(args)};
 vm.createContext(c);
 vm.runInContext(vis,c,{filename:'06-world-environment.js (actual visual rig)'});
 c.drawEnemyVanguard(e,{t},p);
 return {calls,c};
}
const make=(feetY,extra={})=>({x:2.4,z:3.2,feetY,robotYaw:0.7,radius:.63,
 id:44,elite:false,boss:false,dead:false,airborne:false,megaBoss:false,color:[.5,.8,.9],...extra});
for(let level=1;level<=100;level++){
 const y=[0,4.25,7.6,12,20,37.9][level%6];
 for(const kind of ['shooter','scout','charger','medic','warden','artillery','boss']){
  const boss=kind==='boss',e=make(y,{type:kind,boss});
  const low=rig({...e,feetY:0}).calls,high=rig(e).calls;
  check(low.length===high.length&&high.length>0,`L${level} ${kind} accessory call count`);
  for(let i=0;i<high.length;i++){
   const a=high[i],b=low[i];
   near(a[1],b[1],`L${level} ${kind} x`);
   near(a[2],b[2]+y,`L${level} ${kind} y part${i}`);
   near(a[3],b[3],`L${level} ${kind} z`);
   check(a[2]>y-.01,`L${level} ${kind} no part below deck floor`);
   check(a[2]<y+2.2,`L${level} ${kind} no detached high part`);
  }
 }
}
for(const boss of [false,true]){
 const e=make(17.6,{boss,elite:true}),a=rig(e).calls;
 for(const yaw of [0,Math.PI/3,Math.PI/2,Math.PI,4.6]){
  const b=rig({...e,robotYaw:yaw}).calls;
  for(let i=0;i<a.length;i++){
   const localx=(a[i][1]-e.x),localz=(a[i][3]-e.z),delta=yaw-e.robotYaw;
   near(b[i][1],e.x+localx*Math.cos(delta)+localz*Math.sin(delta),`yaw${yaw} part${i} x`);
   near(b[i][3],e.z-localx*Math.sin(delta)+localz*Math.cos(delta),`yaw${yaw} part${i} z`);
   near(b[i][2],a[i][2],`yaw${yaw} part${i} y`);
  }
 }
}
const missing=make(undefined);check(rig(missing).calls.length>0,'legacy missing feetY still renders');
const expectedFloor=floorHeight(missing.x,missing.z);
for(const a of rig(missing).calls)check(a[2]>=expectedFloor-.01,'legacy floor-height fallback');
for(const special of [{airborne:true},{megaBoss:true},{dead:true}])
 check(rig(make(12,special)).calls.length===0,'airborne/megaboss/dead have no ground rig');
check(rig(make(12),{quality:0}).calls.length===0,'low-quality branch unchanged');
check(rig(make(12),{p:{x:100,z:100}}).calls.length===0,'distance culling unchanged');
function gpuScenario(e,extra={}){
 const calls=[],c={...extra,Math,Number,geom,
 g:{t:1.85,enemies:[e]},p:{x:e.x-.5,z:e.z-.5},save:{settings:{quality:2}},
 enemyVisualFloor:(a)=>Number.isFinite(a.feetY)?a.feetY:floorHeight(a.x,a.z),
 floorHeight,distance:()=>1,hypot:Math.hypot,draw:(...a)=>calls.push(a),
 drawEnemyModel:()=>{},drawEnemyVanguard:()=>{},clamp};
 vm.createContext(c);vm.runInContext(gpuBlock,c,{filename:'10-first-person-render.js (actual enemy loop)'});
 return calls;
}
for(let level=1;level<=100;level++){
 const base=[0,4.25,9.6,23,38][level%5],target=[0,7,12,32][level%4];
 const e=make(base,{telegraph:1,lockTarget:{x:6,z:10,feetY:target},type:'sniper',
 ultWarn:0,elite:true});
 const calls=gpuScenario(e);
 const beam=calls.find(a=>a[0]==='cube'),ring=calls.find(a=>a[0]==='ring'&&Math.abs(a[1]-6)<1e-7);
 check(!!beam&&!!ring,`L${level} GPU warning is rendered`);
 near(beam[2],(base+target)/2+1.02,`L${level} GPU beam follows both floors`);
 near(ring[2],target+.07,`L${level} GPU target marker on correct deck`);
 const horizontal=Math.hypot(6-e.x,10-e.z),dy=target-base;
 near(beam[6],Math.hypot(horizontal,dy),`L${level} GPU beam actual sloped length`);
 near(beam[10],-Math.atan2(dy,horizontal),`L${level} GPU beam slope`);
}
function canvasScenario(e){
 const points=[],ops=[],C={};
 for(const fn of ['save','restore','beginPath','moveTo','lineTo','stroke','arc'])C[fn]=(...args)=>ops.push([fn,...args]);
 const c={Math,Number,C,g:{t:0,enemies:[e]},
 floorHeight,enemyVisualFloor:a=>Number.isFinite(a.feetY)?a.feetY:floorHeight(a.x,a.z),
 proj:p=>(points.push(p),{x:p.x,y:p.y,d:3}),focal:600,TAU:Math.PI*2};
 vm.createContext(c);vm.runInContext(canBlock,c,{filename:'11-fallback-render.js (actual warning loop)'});
 return {points,ops};
}
for(const enemyFloor of [0,4.25,9,20,38])for(const targetFloor of [0,7,18,35]){
 const e=make(enemyFloor,{telegraph:1,lockTarget:{x:4,z:6,feetY:targetFloor}}),o=canvasScenario(e);
 check(o.points.length===2,'Canvas both warning endpoints drawn');
 near(o.points[0].y,enemyFloor+1.1,'Canvas shooter warning at current deck');
 near(o.points[1].y,targetFloor+.13,'Canvas marker at locked player deck');
 check(o.ops.some(x=>x[0]==='stroke'),'Canvas warning real draw calls');
}
for(const feetY of [undefined,NaN]){
 const e=make(feetY,{telegraph:1,lockTarget:{x:4,z:6,feetY}}),o=canvasScenario(e);
 check(o.points.every(x=>Number.isFinite(x.y)),'legacy Canvas warning avoids NaN');
 const gpuCalls=gpuScenario(e);check(gpuCalls.every(x=>Number.isFinite(x[2])),'legacy GPU warning avoids NaN');
}
console.log(`Stage170 elevated robot attachment and telegraph anchors: ${checks} PASS`);
